import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runInNewContext } from "node:vm";
import { spawn } from "node:child_process";
import { change } from "../lib/changes.mjs";
import { CLI_PATH } from "../lib/session.mjs";
import { snapshot } from "../lib/dashboard.mjs";

const waive = (action) => action === "done" ? ["--unchecked","not this test's subject"] : [];
function setup(t) {
  const root = mkdtempSync(join(tmpdir(),"uf-parallel-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const run = (action,...args)=>change([action,"release",...args,...waive(action)],root);
  run("new","--title","Release");
  run("criterion","a","--title","Ready to ship");
  const task = (id,...args)=>run("task",id,"--title",id,"--check","node --test","--covers","a",...args);
  return {root,run,task};
}
test("a fork and join reserve only ready independent tasks, then unlock the merge",t=>{
  const {root,run,task}=setup(t);
  task("base","--file","api/contract");
  for (const id of ["web","mobile"]) task(id,"--file",id,"--after","base");
  task("rollout","--file","deploy","--after","web","--after","mobile");
  const path=join(root,".ultraflow/changes/release.json");
  const before=readFileSync(path,"utf8");
  assert.deepEqual(run("batch").selected,["base"]);
  assert.equal(readFileSync(path,"utf8"),before);
  run("batch","--apply");
  run("done","base","--evidence","pass");
  assert.deepEqual(snapshot(root).changes[0].nextBatch,["web","mobile"]);
  const batch=run("batch","--apply");
  assert.deepEqual(batch.selected,["web","mobile"]);
  assert.deepEqual(run("status").active,batch.selected);
  assert.deepEqual(run("batch","--apply").selected,[]);
  run("done","mobile","--evidence","pass");
  assert.deepEqual(run("batch").selected,[]);
  run("done","web","--evidence","pass");
  assert.deepEqual(run("batch").selected,["rollout"]);
});
test("conflicting files, directory trees, resource names and unknown scope serialize",t=>{
  const {run,task}=setup(t);
  task("legacy");
  task("ui","--file","zzz","--file","UI\\Nav","--file","aaa","--resource","database");
  task("nav","--file","ui/nav/header.ts","--file","src/z");
  task("api","--file","src/service","--resource","database");
  task("docs","--file","ui/navigation");
  run("start","ui");
  assert.deepEqual(run("batch").selected,["docs"]);
  for(const key of ["nav","api","legacy"]) assert.throws(()=>run("start",key),/conflict/i);
  run("scope","legacy","--file","scripts");
  assert.deepEqual(run("batch").selected,["legacy","docs"]);
  assert.throws(()=>run("scope","ui","--file","elsewhere"),/scope/i);
});
test("job caps account for active work, prefer concurrent tasks and respect eligibility",t=>{
  const {run,task}=setup(t);
  task("broad","--file","src");
  task("a","--file","src/a");
  task("b","--file","src/b");
  assert.deepEqual(run("batch","--jobs","2").selected,["a","b"]);
  run("start","a");
  assert.deepEqual(run("batch","--jobs","1").selected,[]);
  assert.deepEqual(run("batch","--jobs","2").selected,["b"]);
  run("criterion","missing","--title","Unmapped");
  assert.deepEqual(run("batch","--apply").selected,[]);
  for (const n of ["-1","1.5","0","99"]) assert.throws(()=>run("batch","--jobs="+n));
});
test("unscoped plans have a safe fallback and unsafe paths are rejected",t=>{
  const {run,task}=setup(t);
  task("a");task("b");
  assert.deepEqual(run("batch").selected,["a"]);
  for (const path of [".","../a","/root","D:/root","x/*.js",".git/index",".ultraflow/changes/x.json","a//b"]) {
    assert.throws(()=>run("scope","a","--file",path),/path/i);
  }
  run("batch","--apply");
  run("block","a","--note","Waiting");
  assert.deepEqual(run("batch").selected,["b"]);
});
function invoke(root,args) {
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[CLI_PATH,...args],{cwd:root,windowsHide:true});
    let out="",err="";
    child.stdout.on("data",b=>out+=b);
    child.stderr.on("data",b=>err+=b);
    child.on("error",reject);
    child.on("close",code=>code===0?resolve(out):reject(Error(err)));
  });
}
test("two coordinators cannot claim the same tasks and simultaneous checks preserve both results",async t=>{
  const {root,task,run}=setup(t);
  task("left","--file","src/left","--check","node left.mjs");
  task("right","--file","src/right","--check","node right.mjs");
  const claim=()=>invoke(root,["change","batch","release","--apply"]).then(JSON.parse);
  const claims=await Promise.all([claim(),claim()]);
  assert.deepEqual(claims.flatMap(r=>r.selected),["left","right"]);
  // Both children must actually overlap to cross this barrier.
  const check=(id,other)=>{
    writeFileSync(join(root,id+".mjs"),'import fs from "node:fs";fs.writeFileSync("'+id+'","ok");const limit=Date.now()+5000;while(!fs.existsSync("'+other+'")){if(Date.now()>limit) process.exit(2);Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,10)}');
    return invoke(root,["check","release",id,"--",process.execPath,id+".mjs"]);
  };
  await Promise.all([check("left","right"),check("right","left")]);
  assert.deepEqual(run("status").tasks.map(t=>t.lastCheck),["passed","passed"]);
  assert.equal(run("status").events.filter(e=>e.action==="check").length,2);
});


test("graph ranks unsorted dependencies, represents missing releases and rejects cycles",()=>{
  const source=readFileSync(new URL("../dashboard/graph.js",import.meta.url),"utf8");
  const {layout,taskNode}=runInNewContext(source+"\n;({layout,taskNode})",{
    location:{hash:""},document:{addEventListener(){}}
  });
  const result=layout([{id:"join",after:["a","b"]},{id:"b",after:["base"]},{id:"a",after:["base"]}]);
  const [joinNode,b,a,base]=result.nodes;
  assert.equal(base.item.state,"Missing");
  assert.equal(base.children.length,2);
  assert.equal(a.rank,b.rank);
  assert.notEqual(a.lane,b.lane);
  assert.ok(base.row<a.row && b.row<joinNode.row);
  assert.equal(base.lane,joinNode.lane);
  assert.equal(result.edges.length,4);
  assert.equal(joinNode.parents.length,2);
  assert.equal(layout([{id:"x",after:["y"]},{id:"y",after:["x"]}]),null);
  const c={nextBatch:["a"],deferred:[{id:"b",reason:"resource db"}],waitingFor:[],unmapped:[]};
  assert.equal(taskNode(c,{id:"a",state:"todo"}).state,"Next");
  assert.equal(taskNode(c,{id:"b",state:"todo"}).note,"resource db");
});

test("the lane graph preserves commit order, prioritizes first parents and reuses joined lanes",()=>{
  const source=readFileSync(new URL("../dashboard/graph.js",import.meta.url),"utf8");
  const {layout,graphItems,relatives}=runInNewContext(source+"\n;({layout,graphItems,relatives})",{
    location:{hash:"#git"},document:{addEventListener(){}},
    project:{git:{commits:[
      {id:"head",parents:["base","a","b"]},{id:"b",parents:["base"]},
      {id:"a",parents:["base"]},{id:"base",parents:["old","fix"]},
      {id:"fix",parents:["old"]},{id:"old",parents:[]}
    ]}}
  });
  const data=layout(graphItems(),true);
  assert.deepEqual(Array.from(data.rows,n=>n.item.id),["head","b","a","base","fix","old"]);
  assert.deepEqual(Array.from(data.rows,n=>n.lane),[0,2,1,0,1,0]);
  assert.equal(data.lanes,3);
  const path=relatives(data.rows[1],"children");
  assert.ok(path.has(3) && path.has(5) && !path.has(2));
  for (const e of data.edges) {
    assert.ok(e.from.row<e.to.row);
    for (const n of data.rows.slice(e.from.row+1,e.to.row)) assert.notEqual(n.lane,e.lane);
  }
});

test("the horizontal map keeps HEAD on the right, fits narrow screens and escapes SVG labels",()=>{
  const asset=name=>readFileSync(new URL("../dashboard/"+name,import.meta.url),"utf8");
  const commits=[
    ["head",["base","fix"]],["fix",["base"]],["base",["start","feature"]],
    ["feature",["start"]],["start",[]]
  ].map(([id,parents])=>({id,parents,title:"</title><script>unsafe</script>"}));
  const project={git:{commits},changes:[],docs:[],generated:"2026-01-01"};
  const {layout,graphItems,rails}=runInNewContext(asset("graph.js")+"\n"+asset("app.js")+"\n;({layout,graphItems,rails})",{
    project,location:{hash:"#git"},document:{addEventListener(){},querySelector:()=>({})}
  });
  const git=layout(graphItems(),true);
  const map=rails(git,320,0,true);
  assert.match(map,/width="320"/);
  assert.doesNotMatch(map,/<script>|NaN/);
  assert.match(map,/&lt;script&gt;/);
  const points=svg=>Array.from(svg.matchAll(/translate\((\d+) (\d+)\)/g),m=>[+m[1],+m[2]]);
  const coords=points(map);
  assert.equal(coords.length,commits.length);
  assert.ok(coords.every(([x],i)=>!i || x<coords[i-1][0]));
  assert.ok(coords[1][1]<coords[0][1] && coords[3][1]>coords[0][1]);
  const tasks=layout([{id:"first"},{id:"second",after:["first"]}]);
  const [a,b]=points(rails(tasks,800,1,false));
  assert.ok(a[0]<b[0]);
});

test("an unreleased prerequisite blocks claims and a failed sibling leaves independent results intact",async t=>{
  const {root,task,run}=setup(t);
  task("a","--file","one","--check","node -e process.exit(1)");
  task("b","--file","two","--check","node -e process.exit(0)");
  const next=(action,...args)=>change([action,"next",...args],root);
  next("new","--title","Downstream","--requires","release");
  next("criterion","a","--title","Ready");
  next("task","consume","--title","Consume","--check","test","--covers","a","--file","app");
  assert.deepEqual(next("batch","--apply").selected,[]);
  run("batch","--apply");
  const check=(id,code)=>invoke(root,["check","release",id,"--",process.execPath,"-e","process.exit("+code+")"]);
  const results=await Promise.allSettled([check("a",1),check("b",0)]);
  assert.deepEqual(results.map(r=>r.status),["rejected","fulfilled"]);
  assert.deepEqual(run("status").tasks.map(t=>t.lastCheck),["failed","passed"]);
  assert.throws(()=>run("done","a","--evidence","wrong"),/Failed check/);
  run("done","b","--evidence","passed");
  run("block","a","--note","investigate");
  assert.deepEqual(run("status").blocked,["a"]);
});
