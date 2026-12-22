import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { change, runCheck } from "../lib/changes.mjs";
import { serve, snapshot } from "../lib/dashboard.mjs";
import { sessionContext, CLI_PATH } from "../lib/session.mjs";
import { loadModels } from "../lib/config.mjs";

const waive = (action) => action === "done" ? ["--unchecked","not this test's subject"] : [];
function setup(t,mode="standard"){
  const root=mkdtempSync(join(tmpdir(),"uf-flow-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const run=(action,...args)=>change([action,"ship",...args,...waive(action)],root);
  run("new","--title","Release","--mode",mode);
  run("criterion","a","--title","Success");
  const task=(id,...args)=>run("task",id,"--title",id,"--file","src/"+id,"--check","verify "+id,"--covers","a",...args);
  const file=join(root,".ultraflow/changes/ship.json");
  return {root,run,task,file};
}

test("critical path ranks a later task ahead of unrelated work and refills without a wave barrier",t=>{
  const {root,run,task}=setup(t);
  task("small"); task("start"); task("next","--after","start"); task("last","--after","next","--cost","4");
  assert.deepEqual(run("batch","--jobs","1").selected,["start"]);
  assert.equal(snapshot(root).changes[0].priority.start,6);
  assert.deepEqual(run("batch","--jobs","2","--apply").selected,["start","small"]);
  const filled=run("done","start","--refill","--jobs","2","--evidence","verified");
  assert.equal(filled.priority.start,0);
  assert.deepEqual(filled.active,["small"]);
  assert.deepEqual(filled.selected,["next"]);
  assert.deepEqual(run("status").active,["small","next"]);
  assert.throws(()=>run("done","start","--evidence","again","--refill"));
  assert.deepEqual(run("block","next","--note","needs context","--refill").selected,[]);
  assert.deepEqual(run("status").blocked,["next"]);
});

test("refill validates all gates before committing and respects resource locks",t=>{
  const {run,task,file}=setup(t);
  task("one","--resource","store");task("two","--resource","store");
  assert.deepEqual(run("batch","--apply").selected,["one"]);
  const before=readFileSync(file,"utf8");
  assert.throws(()=>run("done","one","--refill","--jobs","0","--evidence","pass"));
  assert.throws(()=>run("done","one","--refill"),/evidence/);
  assert.equal(readFileSync(file,"utf8"),before);
  assert.deepEqual(run("block","one","--note","waiting","--refill").selected,["two"]);
  assert.throws(()=>task("bad","--cost","0"),/cost/);
  assert.throws(()=>task("bad","--ref","../secret.md"));
});

test("a sibling can finish and refill while a check runs",t=>{
  const {root,run,task}=setup(t);
  task("a","--check","node verify.mjs");task("b");task("c","--after","b");
  run("batch","--apply","--jobs","2");
  const args=[CLI_PATH,"change","done","ship","b","--evidence","pass","--refill","--jobs","2","--unchecked","sibling"];
  writeFileSync(join(root,"verify.mjs"),
    'import {execFileSync} from "node:child_process";execFileSync(process.execPath,'+JSON.stringify(args)+')');
  runCheck(["ship","a","--",process.execPath,"verify.mjs"],root);
  assert.deepEqual(run("status").active,["a","c"]);
  assert.equal(run("status").tasks[0].lastCheck,"passed");
});

test("scoped impact follows inputs and descendants, preserves shared reads and falls back conservatively",t=>{
  const {run,task}=setup(t);
  task("web","--input","api","--input","shared");
  task("server","--file","api/contract");
  task("docs","--input","shared");
  task("e2e","--after","web");
  run("start","web");
  assert.deepEqual(run("batch").selected,["docs"]);
  const impact=run("impact","--file","api/contract");
  assert.equal(impact.full,false);
  assert.deepEqual(impact.checks.map(x=>x.id),["web","server","e2e"]);
  assert.ok(run("impact","--file","unknown").full);
  assert.ok(run("impact","--file","src/web/package.json").full);
  assert.ok(run("impact").full);
  run("task","unscoped","--title","Legacy","--check","test","--covers","a");
  assert.ok(run("impact","--file","src/web").full);
  const other=setup(t,"critical");
  other.task("web");
  assert.ok(other.run("impact","--file","src/web").full);
});

test("brief is byte-bounded, identifies omissions and never includes unrelated history",t=>{
  const {run,task}=setup(t);
  task("web","--ref","docs/decisions/api.md");
  run("decision","--note","UNRELATED");
  assert.deepEqual(run("brief","web").references,["docs/decisions/api.md"]);
  const files=Array.from({length:50},(_,i)=>["--file","src/large-path-"+i]).flat();
  run("scope","web",...files);
  const packet=run("brief","web","--budget","1024");
  assert.equal(packet.complete,false);
  assert.ok(packet.omitted);
  assert.ok(Buffer.byteLength(JSON.stringify(packet,null,2)+"\n")<=1024);
  assert.doesNotMatch(JSON.stringify(packet),/UNRELATED/);
  assert.throws(()=>run("brief","web","--budget","100"),/budget/);
});

test("checkpoints survive damage, keep original bytes and cannot replace valid work",t=>{
  const {run,task,root,file}=setup(t);
  task("web");
  run("batch","--apply");
  const saved=readFileSync(file,"utf8");
  assert.throws(()=>run("recover","--apply"),/valid change/);
  writeFileSync(file,"{broken");
  assert.match(sessionContext(loadModels(),root),/change recover ship/);
  assert.equal(run("recover").status,"damaged");
  assert.equal(readFileSync(file,"utf8"),"{broken");
  const recovery=run("recover","--apply");
  assert.equal(readFileSync(join(root,recovery.preserved),"utf8"),"{broken");
  assert.equal(readFileSync(file,"utf8"),saved);
  rmSync(file);
  assert.equal(run("recover").status,"missing");
  run("recover","--apply");
  assert.deepEqual(run("status").active,["web"]);
  assert.match(sessionContext(loadModels(),root),/reconcile/);
  assert.deepEqual(loadModels().roles.planner,{route:"native",model:"opus",effort:"medium"});
});

test("live endpoint restricts origins and streams changes, errors, repairs and new docs", {timeout:14000},async t=>{
  const {root,run,file,task}=setup(t);
  task("web");
  const {server,token}=serve(root);
  await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port+token+"/events";
  const controller=new AbortController();
  t.after(()=>{controller.abort();server.closeAllConnections();server.close();});
  assert.equal((await fetch(url,{headers:{Origin:"https://other.invalid"}})).status,404);
  assert.equal((await fetch(url+"x")).status,404);
  const response=await fetch(url,{signal:controller.signal});
  assert.match(response.headers.get("content-type"),/event-stream/);
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer="";
  async function next(){
    for (;;) {
      const end=buffer.indexOf("\n\n");
      if (end>=0) {
        const part=buffer.slice(0,end);
        buffer=buffer.slice(end+2);
        if (part.startsWith("data: ")) return JSON.parse(part.slice(6));
      } else {
        const data=await reader.read();
        if (data.done) throw Error("Unexpected disconnect");
        buffer+=data.value;
      }
    }
  }
  assert.equal((await next()).changes[0].done,0);
  run("start","web");
  const update=await next();
  assert.equal(update.docs,undefined);
  assert.deepEqual(update.changes[0].active,["web"]);
  writeFileSync(file,"{broken");
  assert.ok((await next()).stale);
  run("recover","--apply");
  assert.ok((await next()).generated);
  mkdirSync(join(root,"docs/decisions"),{recursive:true});
  writeFileSync(join(root,"docs/decisions/adr.md"),"# Release plan");
  assert.equal((await next()).docs[0].title,"Release plan");
});


test("compact recovery identifies active workers privately and drops stale handles on retry",t=>{
  const {root,run,file,task}=setup(t);
  task("web");
  const claim=run("batch","--compact","--apply");
  assert.deepEqual(claim.selected,["web"]);
  assert.equal(claim.tasks,undefined);
  assert.throws(()=>run("worker","web","--handle","abc","--base","short"),/FULL_SHA/);
  const base="f".repeat(40);
  run("worker","web","--handle","agent-456","--base",base);
  const status=run("status","--compact");
  assert.deepEqual(status.workers,[{id:"web",handle:"agent-456",base}]);
  assert.ok(!status.events && !status.tasks);
  assert.doesNotMatch(readFileSync(file,"utf8"),/agent-456/);
  assert.doesNotMatch(JSON.stringify(snapshot(root)),/agent-456/);
  run("block","web","--note","interrupted");
  run("start","web");
  assert.deepEqual(run("status").workers,[]);
});
