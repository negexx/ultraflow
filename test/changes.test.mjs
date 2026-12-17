import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { spawnSync } from "node:child_process";
import { change } from "../lib/changes.mjs";
import { dashboard, snapshot, serve } from "../lib/dashboard.mjs";
import { sessionContext, CLI_PATH } from "../lib/session.mjs";
import { loadModels } from "../lib/config.mjs";

const waive = (action) => action === "done" ? ["--unchecked","not this test's subject"] : [];
function setup(t) {
  const root = mkdtempSync(join(tmpdir(),"uf-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const run = (action,...args) => change([action,"ir",...args,...waive(action)],root);
  run("new","--title","Lower expressions","--mode","standard");
  run("criterion","a","--title","Emit valid IR");
  const task = (id,...args) => run("task",id,"--title",id,"--check","node check.mjs","--covers","a",...args);
  task("parse");
  task("emit","--after","parse");
  return {root,run,task};
}
test("a dependency gate is atomic and evidence is required", t=>{
  const {run,task} = setup(t);
  assert.throws(()=>task("parse"),/Duplicate/);
  assert.throws(()=>task("bad","--after","bad"),/dependency/);
  assert.throws(()=>run("start","emit"),/Dependency/);
  assert.throws(()=>run("review","--evidence","pass"),/Unfinished/);
  assert.deepEqual(run("status").ready,["parse"]);
  run("start","parse");
  assert.throws(()=>run("done","parse"),/evidence/);
  assert.equal(run("block","parse","--note","ABI decision").stage,"Blocked");
  run("start","parse");
  assert.deepEqual(run("done","parse","--evidence","pass").ready,["emit"]);
});
test("unmapped requirements stop execution", t=>{
  const {run} = setup(t);
  run("criterion","b","--title","Preserve spans");
  assert.throws(()=>run("start","parse"),/Uncovered/);
});
test("reopening invalidates downstream evidence and approval, preserves independent tasks", t=>{
  const {run,task} = setup(t);
  task("link","--after","emit");
  task("docs");
  for (const id of ["parse","emit","link","docs"]) {
    run("start",id);
    run("done",id,"--evidence","pass");
  }
  assert.throws(()=>run("archive","--note","spec"),/Review/);
  run("review","--evidence","independent pass");
  run("reopen","parse","--note","grammar changed");
  const state = run("status");
  assert.equal(state.done,1);
  assert.equal(state.review,undefined);
  assert.equal(state.tasks[2].evidence,undefined);
  assert.equal(state.events.filter(e=>e.action==="done").length,4);
});
test("archived records stay visible and immutable",t=>{
  const {run,root} = setup(t);
  for (const id of ["parse","emit"]) {
    run("start",id);
    run("done",id,"--evidence","pass");
  }
  run("review","--evidence","verified");
  run("archive","--note","docs/specs/ir.md v1");
  assert.throws(()=>run("decision","--note","change"),/immutable/);
  assert.equal(snapshot(root).changes[0].stage,"Archived");
  assert.doesNotMatch(sessionContext(loadModels(),root),/ir Archived/);
});
test("blocks unsafe paths, reserved names, competing writers and linked roots",t=>{
  const {root,run} = setup(t);
  for (const id of ["../oops","C:evil","con","nul","a/b"]) assert.throws(()=>change(["new",id,"--title","Unsafe"],root),/Invalid ID/);
  writeFileSync(join(root,".ultraflow/changes/ir.json.lock"),"");
  assert.throws(()=>run("start","parse"),/Busy/);
  symlinkSync(join(root,".ultraflow"),join(root,"docs"),"junction");
  assert.throws(()=>snapshot(root),/link/);
});
test("CLI resumes across processes without exposing free text in session startup",t=>{
  const {root,run} = setup(t);
  run("start","parse");
  run("decision","--note","untrusted project content");
  const result = spawnSync(process.execPath,[CLI_PATH,"session"],{cwd:root,encoding:"utf8"});
  assert.equal(result.status,0);
  assert.match(result.stdout,/ir In progress 0\/2 next parse/);
  assert.doesNotMatch(result.stdout,/untrusted project content/);
});
test("dashboard indexes plans and ADRs, escapes script terminators and limits document sizes",t=>{
  const {root} = setup(t);
  mkdirSync(join(root,"docs/decisions"),{recursive:true});
  writeFileSync(join(root,"docs/decisions/0002.md"),"# ABI\nStatus: accepted\n</script><script>alert(1)</script>");
  writeFileSync(join(root,".env"),"PRIVATE_VALUE");
  writeFileSync(join(root,"docs/large.md"),"a".repeat(300000));
  const data = snapshot(root);
  assert.equal(data.docs[0].kind,"ADR");
  assert.equal(data.docs[0].status,"accepted");
  assert.deepEqual(data.skipped,["docs/large.md"]);
  const page = readFileSync(dashboard([],root),"utf8");
  assert.doesNotMatch(page,/PRIVATE_VALUE|<script>alert/);
  assert.match(page,/Content-Security-Policy/);
  assert.equal(page.match(/<\/script>/g).length,1);
});
test("loopback server exposes only its exact read-only URL and reloads state",async t=>{
  const {root,run} = setup(t);
  const {server,token} = serve(root);
  t.after(()=>server.close());
  await once(server,"listening");
  const url = "http://127.0.0.1:"+server.address().port;
  assert.equal((await fetch(url+"/")).status,404);
  assert.equal((await fetch(url+token,{method:"POST"})).status,404);
  run("decision","--note","Fresh data");
  assert.match(await (await fetch(url+token)).text(),/Fresh data/);
});

test("failed executable checks block completion until a successful rerun",t=>{
  const {root,run} = setup(t);
  const cmd = (exit)=>{
    writeFileSync(join(root,"check.mjs"),"process.exit("+exit+")");
    return spawnSync(process.execPath,[CLI_PATH,"check","ir","parse","--",process.execPath,"check.mjs"],{cwd:root,encoding:"utf8"});
  };
  run("start","parse");
  assert.equal(cmd(1).status,1);
  assert.throws(()=>run("done","parse","--evidence","false positive"),/Failed check/);
  assert.equal(cmd(0).status,0);
  assert.equal(run("status").tasks[0].lastCheck,"passed");
  assert.equal(run("done","parse","--evidence","verified by reviewer").done,1);
});

test("release prerequisites gate execution while allowing planning and old records",t=>{
  const {root,run} = setup(t);
  const next = (action,...args)=>change([action,"reports",...args],root);
  next("new","--title","Schedule reports","--milestone","reporting","--requires","ir");
  next("criterion","on-time","--title","Delivery within one hour");
  next("task","send","--check","verify","--title","Send it","--covers","on-time");
  assert.deepEqual(next("status").waitingFor,["ir"]);
  assert.deepEqual(next("status").ready,[]);
  assert.equal(snapshot(root).changes.find(c=>c.id==="reports").stage,"Waiting");
  assert.throws(()=>next("start","send"),/Waiting/);
  assert.throws(()=>next("start","send","--milestone","new"),/change new/);
  for (const id of ["parse","emit"]) {
    run("start",id);
    run("done",id,"--evidence","verified");
  }
  run("review","--evidence","reviewed");
  assert.throws(()=>next("start","send"),/Waiting/);
  run("archive","--note","release 1");
  assert.deepEqual(next("status").ready,["send"]);
  assert.equal(next("start","send").milestone,"reporting");
});
test("reject forward or duplicate prerequisites and invalid milestone names",t=>{
  const {root}=setup(t);
  const add=(...args)=>change(["new","next","--title","Later",...args],root);
  assert.throws(()=>add("--requires","next"),/already exist/);
  assert.throws(()=>add("--requires","missing"),/already exist/);
  assert.throws(()=>add("--requires","ir","--requires","ir"),/Duplicate/);
  assert.throws(()=>add("--milestone","../escape"),/Invalid ID/);
});


test("a stale verification result cannot leave a previous pass in effect",t=>{
  const {root,run} = setup(t);
  const verify = code => {
    writeFileSync(join(root,"check.mjs"),code);
    return spawnSync(process.execPath,[CLI_PATH,"check","ir","parse","--",process.execPath,"check.mjs"],{cwd:root,encoding:"utf8"});
  };
  run("start","parse");
  assert.equal(verify("process.exit(0)").status,0);
  const edit = '(await import("node:child_process")).execFileSync(process.execPath,['+JSON.stringify(CLI_PATH)+',"change","decision","ir","--note","New constraint"])';
  const stale=verify(edit);
  assert.match(stale.stderr,/Plan changed/);
  assert.throws(()=>run("done","parse","--evidence","old result"),/incomplete/i);
  assert.equal(verify("process.exit(0)").status,0);
  assert.equal(run("done","parse","--evidence","rerun").done,1);
});
