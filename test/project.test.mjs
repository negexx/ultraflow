import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { change, runCheck, verify } from "../lib/changes.mjs";
import { discover, profile } from "../lib/project.mjs";
import { gitHistory, render, snapshot } from "../lib/dashboard.mjs";
import { CLI_PATH } from "../lib/session.mjs";
import { runInNewContext } from "node:vm";

function setup(t,settings={}) {
  const root=mkdtempSync(join(tmpdir(),"uf-project-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const write=(path,data)=>writeFileSync(join(root,path),data);
  mkdirSync(join(root,".ultraflow"));
  write(".ultraflow/project.json",JSON.stringify(settings));
  const run=(action,id,...args)=>change([action,id,...args],root);
  const plan=(id,...args)=>{
    run("new",id,"--title",id);
    run("criterion",id,"works","--title","Works",...args);
  };
  const task=(id,key,...args)=>run("task",id,key,"--title",key,"--file",key,"--covers","works","--check","node check.mjs",...args);
  const check=(id,key)=>runCheck([id,key,"--",process.execPath,"check.mjs"],root);
  const finish=(id,key)=>{
    run("start",id,key);
    check(id,key);
    run("done",id,key,"--evidence","integrated "+key);
  };
  write("check.mjs","");
  return {root,write,run,plan,task,check,finish};
}

test("project discovery recognizes labelled plans, Unicode risk terms, ADRs and path boundaries",t=>{
  const {root,write,plan,task}=setup(t,{sources:["guide"],criticalPaths:["src/storage/**"],criticalTerms:["精度","ledger format"]});
  mkdirSync(join(root,"guide/decisions"),{recursive:true});
  write("guide/work.md","# Delivery\n- Milestone 13 [mode:critical]\n- Milestone 3 [mode:standard]\n");
  write("guide/decisions/a.md","# Storage format\nStatus: accepted\n");
  const inspect=text=>discover(root,{text});
  assert.equal(inspect("Implement milestone 3").mode,"standard");
  assert.equal(inspect("Implement milestone 13").mode,"critical");
  assert.equal(inspect("Implement milestone 13").matches[0].line,2);
  assert.equal(inspect("精度").mode,"critical");
  assert.equal(inspect("change Ledger Format").mode,"critical");
  assert.equal(inspect("storage").matches[0].status,"accepted");
  assert.equal(discover(root,{paths:["src/storage-old/read"]}).mode,"standard");
  assert.equal(discover(root,{paths:["src\\Storage\\read"]}).mode,"critical");
  assert.equal(discover(root,{text:"ledger format",override:"standard"}).mode,"standard");
  assert.equal(snapshot(root).docs[0].kind,"ADR");
  plan("data");
  assert.equal(task("data","read","--file","src/storage/io").mode,"critical");
  const result=JSON.parse(execFileSync(process.execPath,[CLI_PATH,"project","--text","milestone 13"],{cwd:root}));
  assert.equal(result.mode,"critical");
  for (const bad of [{jobs:0},{sources:["../private"]},{sources:[".env"]},{commands:["unsafe"]}]) {
    write(".ultraflow/project.json",JSON.stringify(bad));
    assert.throws(()=>profile(root));
  }
});

test("one task may need a checked producer while another waits for release, including stale transitive consumers",t=>{
  const {run,task,plan,finish,root}=setup(t);
  plan("base"); task("base","api");
  plan("ui");
  task("ui","free");
  task("ui","read","--needs","base/api");
  task("ui","ship","--needs","base");
  task("ui","print","--after","read");
  assert.deepEqual(run("batch","ui").selected,["free"]);
  assert.throws(()=>run("start","ui","read"),/Waiting/);
  finish("base","api");
  assert.deepEqual(run("batch","ui").selected,["read","free"]);
  assert.match(JSON.stringify(run("brief","ui","read")),/integrated api/);
  finish("ui","read");
  plan("next"); task("next","use","--needs","ui/read");
  assert.deepEqual(run("batch","next").selected,["use"]);
  run("reopen","base","api","--note","new contract");
  assert.deepEqual(run("batch","next").selected,[]);
  finish("base","api");
  assert.throws(()=>run("start","ui","print"),/unresolved/);
  assert.match(run("status","ui").waitingTasks.read.join(),/Reopen/);
  run("reopen","ui","read","--note","use new data");
  finish("ui","read");
  run("review","base","--evidence","pass");
  run("archive","base","--note","released");
  assert.ok(run("batch","ui").selected.includes("ship"));
  unlinkSync(join(root,".ultraflow/changes/base.json"));
  assert.deepEqual(run("batch","next").selected,[]);
});

test("cycles and waived prerequisites never unlock dependent work",t=>{
  const {plan,task,run}=setup(t);
  plan("a"); plan("b");
  task("a","first","--needs","b");
  assert.throws(()=>task("b","loop","--needs","a/first"),/cycle/i);
  assert.throws(()=>task("a","bad","--needs","b/missing"),/Unknown task/);
  task("b","step");
  run("start","b","step");
  run("done","b","step","--unchecked","manual","--evidence","inspected");
  task("a","other","--needs","b/step");
  assert.deepEqual(run("batch","a").selected,[]);
});

test("decision updates stop active work and only relevant decisions enter briefs",t=>{
  const {plan,task,run,check}=setup(t);
  plan("rules"); plan("app");
  const decide=(state,text)=>run("decision","rules","size","--note",text,"--status",state);
  decide("open","unknown size");
  run("decision","rules","color","--status","accepted","--note","unrelated");
  task("app","render","--decision","rules/size");
  task("app","other");
  assert.deepEqual(run("batch","app").selected,["other"]);
  decide("accepted","max 10");
  const brief=JSON.stringify(run("brief","app","render"));
  assert.match(brief,/max 10/);
  assert.doesNotMatch(brief,/unrelated/);
  run("start","app","render");
  check("app","render");
  decide("accepted","max 20");
  assert.throws(()=>run("done","app","render","--evidence","old","--refill"),/Inputs changed/);
  run("block","app","render","--note","restart");
  run("start","app","render");
  assert.throws(()=>run("done","app","render","--evidence","old"),/passing check/);
  assert.throws(()=>decide("typo","bad"),/Invalid decision/);
});

test("capacity applies to claims, direct starts and refill. Retries promote the affected worker",t=>{
  const {run,plan,task,write,check}=setup(t,{jobs:2,capacity:3,escalateAfter:2});
  plan("batch");
  task("batch","one","--units","2","--complexity","high");
  task("batch","two","--units","2");
  task("batch","three");
  assert.throws(()=>task("batch","huge","--units","4"),/capacity/);
  const claim=run("batch","batch","--apply");
  assert.deepEqual(claim.selected,["one","three"]);
  assert.deepEqual([claim.routes.one.model,claim.routes.one.effort],["opus","medium"]);
  assert.throws(()=>run("start","batch","two"),/capacity/);
  write("check.mjs","process.exit(1)");
  for (let i=0;i<2;i++) assert.throws(()=>check("batch","one"),/failed/);
  assert.equal(run("brief","batch","one").route.model,"opus");
  assert.equal(run("brief","batch","three").route.model,"sonnet");
  const refill=run("block","batch","one","--note","investigate","--refill");
  assert.deepEqual(refill.selected,["two"]);
  run("escalate","batch","one","--note","hard case");
  assert.equal(run("brief","batch","one").route.reason,"hard case");
});

test("counterexamples require a checked regression even on standard work",t=>{
  const {run,plan,task}=setup(t);
  plan("test"); task("test","limit");
  run("challenge","test","--regression","limit","--note","zero items");
  assert.equal(run("brief","test","limit").counterexamples[0].note,"zero items");
  run("start","test","limit");
  assert.throws(()=>run("challenge","test","--regression","limit","--note","late"),/reopen/);
  run("done","test","limit","--evidence","checked manually","--unchecked","manual");
  assert.throws(()=>run("review","test","--evidence","passed"),/Regression/);
});

test("counted verification rejects incomplete, malformed or skipped evidence and restores a pending check",t=>{
  const {root,run,write,plan,task,finish}=setup(t);
  plan("queue","--check","node verify.mjs","--cases","3");
  task("queue","read");
  const attempt=()=>verify(["queue","works","--",process.execPath,"verify.mjs"],root);
  assert.throws(attempt,/Finish/);
  finish("queue","read");
  const state=()=>run("status","queue").acceptance[0];
  assert.equal(state().stage,"implemented");
  assert.throws(()=>verify(["queue","works","--","node","other.mjs"],root),/declared/);
  for (const response of ["bad",{}, {passed:2,failed:0,skipped:1},{passed:2,failed:0,skipped:0},{passed:3,failed:1,skipped:0}]) {
    write("verify.mjs","console.log("+JSON.stringify(JSON.stringify(response))+")");
    assert.throws(attempt,/Acceptance failed/);
    assert.equal(state().check,"failed");
  }
  assert.throws(()=>run("review","queue","--evidence","done"),/Verify criterion/);
  write("verify.mjs",'console.log(JSON.stringify({passed:3,failed:0,skipped:0}))');
  attempt();
  assert.equal(state().stage,"verified");
  run("review","queue","--evidence","reviewed");
  assert.equal(state().stage,"reviewed");
  const file=join(root,".ultraflow/changes/queue.json");
  const data=JSON.parse(readFileSync(file,"utf8"));
  delete data.review;
  data.criteria[0].result.status="pending";
  write(".ultraflow/local/checkpoints/queue.json",JSON.stringify(data));
  unlinkSync(file);
  assert.deepEqual(run("recover","queue","--apply").pendingVerification,["works"]);
  assert.throws(()=>run("review","queue","--evidence","done"),/Verify criterion/);
  attempt();
  run("reopen","queue","read","--note","change");
  assert.equal(state().stage,"planned");
  assert.equal(state().check,undefined);
});

test("acceptance is bound to the code under review, excluding ledger commits",t=>{
  const {root,run,write,plan,task,finish}=setup(t);
  const git=(...args)=>execFileSync("git",args,{cwd:root});
  const commit=()=>{git("add","-A");git("-c","user.name=Test","-c","user.email=test@example.invalid","-c","commit.gpgSign=false","commit","-qm","step");};
  git("init","-q","-b","feature");
  plan("export","--check","node check.mjs");
  task("export","read"); finish("export","read");
  commit();
  const attempt=()=>verify(["export","works","--",process.execPath,"check.mjs"],root);
  attempt();
  commit();
  run("review","export","--evidence","ok");
  write("src.txt","changed");
  assert.equal(run("status","export").stage,"Verifying");
  assert.throws(attempt,/Commit/);
  commit();
  assert.throws(()=>run("review","export","--evidence","ok"),/Stale/);
  attempt();
  assert.equal(run("review","export","--evidence","new review").stage,"Reviewed");
});

test("existing manual criteria can gain a command and changing it invalidates a review",t=>{
  const {root,plan,run,task,finish}=setup(t);
  plan("r"); task("r","one"); finish("r","one");
  assert.equal(run("review","r","--evidence","manual").acceptance[0].stage,"implemented");
  run("contract","r","works","--check","node check.mjs");
  assert.equal(run("status","r").review,undefined);
  assert.throws(()=>run("contract","r","works","--check","node check.mjs","--cases","0"),/positive/);
  verify(["r","works","--",process.execPath,"check.mjs"],root);
  run("review","r","--evidence","checked");
  run("contract","r","works","--check","node integration.mjs");
  assert.equal(run("status","r").stage,"Verifying");
});

test("discovery, dashboard and graph expose decisions and external blockers as escaped data",t=>{
  const {plan,task,run,root}=setup(t);
  plan("source");
  run("decision","source","limits","--status","accepted","--note","<unsafe> rate");
  task("source","data");
  plan("reports","--check","node summary.mjs","--cases","4");
  task("reports","render","--needs","source/data","--decision","source/limits");
  run("challenge","reports","--regression","render","--note","empty table");
  const info=JSON.parse(execFileSync(process.execPath,[CLI_PATH,"project","--text","rate"],{cwd:root}));
  assert.equal(info.decisions[0].ref,"source/limits");
  const asset=name=>readFileSync(new URL("../dashboard/"+name,import.meta.url),"utf8");
  const source=asset("graph.js")+"\n"+asset("app.js")+"\n"+
    'graphScope="reports"; ({content:detail(selectedChange("reports")),cards:decisionRows(changes),map:graph()})';
  const {content,cards,map}=runInNewContext(source,{project:snapshot(root),location:{hash:""},
    elapsed:()=>"",document:{querySelector:()=>({}),addEventListener(){}}});
  assert.match(content,/Cases passed/);
  assert.match(content,/Waiting for source\/data/);
  assert.match(content,/empty table/);
  assert.match(cards,/&lt;unsafe&gt; rate/);
  assert.match(cards,/reports\/render/);
  assert.match(map,/source\/data/);
});

test("stale acceptance runs cannot overwrite a concurrent change to the plan",t=>{
  const {root,plan,task,finish,run,write}=setup(t);
  plan("race","--check","node acceptance.mjs"); task("race","one"); finish("race","one");
  const args=[CLI_PATH,"change","contract","race","works","--check","node acceptance.mjs"];
  write("acceptance.mjs",'import {execFileSync} from "node:child_process";execFileSync(process.execPath,'+JSON.stringify(args)+')');
  assert.throws(()=>verify(["race","works","--",process.execPath,"acceptance.mjs"],root),/Verification changed/);
  assert.equal(run("status","race").acceptance[0].check,undefined);
});

test("Git snapshots keep local subjects and parent IDs, escape markup and omit bodies and email fields",t=>{
  const {root}=setup(t);
  assert.equal(gitHistory(root),null);
  const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
  git("init","-q","-b","main");
  assert.equal(gitHistory(root),null);
  const commit=title=>git("-c","user.name=Tester","-c","user.email=private@example.invalid",
    "-c","commit.gpgSign=false","commit","-q","--allow-empty","-m",title,"-m","OMIT_BODY");
  commit("Base");
  const base=git("rev-parse","HEAD");
  commit("</script><script>unexpected()</script>");
  const data=snapshot(root);
  assert.equal(data.git.branch,"main");
  assert.equal(data.git.commits.length,2);
  assert.deepEqual(data.git.commits[0].parents,[base]);
  assert.equal(data.git.commits[0].author,"Tester");
  const html=render(data);
  assert.doesNotMatch(html,/OMIT_BODY|private@example\.invalid|<script>unexpected/);
  assert.match(html,/SIL OPEN FONT LICENSE/i);
  assert.match(html,/data:font\/woff2/);
  git("checkout","-q","--detach",base);
  assert.equal(gitHistory(root).branch,"Detached HEAD");
  assert.equal(gitHistory(root).commits.length,1);
});

test("task ratings are stored, routed and refused when misspelled",t=>{
  const {run,plan,task}=setup(t);
  plan("rated");
  task("rated","docs","--complexity","trivial","--failure-cost","low");
  task("rated","core","--complexity","medium","--failure-cost","high");
  assert.equal(run("brief","rated","docs").route.model,"haiku");
  assert.equal(run("brief","rated","core").route.model,"opus");
  assert.throws(()=>task("rated","bad","--failure-cost","huge"),/failure-cost/);
  assert.throws(()=>task("rated","bad","--complexity","simple"),/complexity/);
  assert.throws(()=>run("start","rated","docs","--failure-cost","low"),/with task/);
  assert.equal(run("status","rated").tasks.length,2);
});
