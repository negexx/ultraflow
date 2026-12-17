import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { change } from "../lib/changes.mjs";
import { cached, github } from "../lib/github.mjs";

const repo = "org/service";
const base = "https://github.com/" + repo;
const hash = "a".repeat(40);
function setup(t) {
  const root = mkdtempSync(join(tmpdir(),"uf-gh-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const git0 = (...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",windowsHide:true});
  git0("init","-q","-b","feature/exports");
  git0("config","core.autocrlf","false");
  git0("-c","user.name=Ultraflow Test","-c","user.email=test@example.invalid","-c","commit.gpgSign=false","commit","-qm","Base","--allow-empty");
  const run = (a,...args)=>change([a,"ir",...args],root);
  run("new","--title","Emit IR");
  run("criterion","a","--title","Correct addition");
  run("task","add","--title","Add","--check","cargo test","--covers","a");
  run("start","add");
  run("done","add","--evidence","pass","--unchecked","not this test's subject");
  const calls = [];
  const world = {branch:"feat/ir",origin:base+".git",dirty:"",fail:false,prs:[],issues:[]};
  function git(args) {
    calls.push({type:"git "+args[0],args});
    if (args[0]==="show") return world.committed ?? readFileSync(join(root,".ultraflow/changes/ir.json"),"utf8");
    if (args[0]==="ls-files") return world.tracked ?? "";
    if (args[0]==="diff") return world.changed ?? ".ultraflow/changes/ir.json\n";
    const result = {branch:world.branch,status:world.dirty,remote:world.origin,"rev-parse":hash,push:""}[args[0]];
    assert.notEqual(result,undefined);
    return result;
  }
  function gh(args,input) {
    const type = args.slice(0,2).join(" ");
    calls.push({type,args,input});
    if (args[0] !== "repo" && args[0] !== "project") assert.deepEqual(args.slice(-2),["--repo",repo]);
    switch(type) {
      case "repo view": return JSON.stringify({nameWithOwner:repo,defaultBranchRef:{name:"trunk"}});
      case "project view": return JSON.stringify({title:"Service",url:"https://github.com/orgs/org/projects/7"});
      case "project item-add": if(world.fail)throw Error("project scope missing"); return "";
      case "issue list": return JSON.stringify(world.issues);
      case "issue view": return JSON.stringify(world.issues[0]);
      case "issue create":
        world.issues.push({url:base+"/issues/8",body:input,state:"OPEN"});
        return world.issues[0].url;
      case "pr list": return JSON.stringify(world.prs);
      case "pr create":
        world.prs.push({url:base+"/pull/9",body:input,baseRefName:"trunk",isCrossRepository:false});
        return world.prs[0].url;
      default: throw Error("Unexpected "+type);
    }
  }
  const exec = (action,...args)=>github([action,...(action==="refresh"?[]:["ir"]),"--repo",repo,...args],root,gh,git);
  const ship = ()=>exec("ship","--apply","--verified",hash,"--project","org/7");
  const review = ()=>run("review","--evidence","reviewed, reversible");
  return {root,exec,world,calls,ship,review,gh};
}
test("preview is offline and review is mandatory before PRs",t=>{
  const {exec,calls,ship} = setup(t);
  assert.match(exec("sync").issueBody,/Correct addition/);
  assert.throws(ship,/Review/);
  assert.throws(()=>exec("sync","--project","-o/2"),/project|argument/i);
  assert.equal(calls.length,0);
});
test("GitHub retries use persisted issue, draft PR and project links",t=>{
  const {world,calls,ship,review,root,exec} = setup(t);
  review();
  world.fail = true;
  assert.throws(ship,/scope/);
  assert.equal(cached(root).links.ir.pr,base+"/pull/9");
  world.fail = false;
  ship();
  ship();
  assert.equal(calls.filter(c=>c.type==="issue create").length,1);
  const prs = calls.filter(c=>c.type==="pr create");
  assert.equal(prs.length,1);
  assert.ok(prs[0].args.includes("--draft"));
  assert.match(prs[0].input,/Closes #8/);
  assert.match(prs[0].input,/reviewed, reversible/);
  assert.equal(calls.filter(c=>c.type==="project item-add").length,3);
  assert.deepEqual(calls.find(c=>c.type==="git push").args,["push","origin",hash+":refs/heads/feat/ir"]);
  exec("refresh");
  assert.equal(cached(root).pulls.length,1);
});
test("dirty, mismatched and protected branches or stale evidence cannot ship",t=>{
  const {world,ship,review,calls,exec} = setup(t);
  review();
  for (const branch of ["main","master","trunk",""]) {
    world.branch=branch;
    assert.throws(ship,/feature branch/);
  }
  world.branch="feature";
  world.dirty=" M code";
  assert.throws(ship,/outstanding/);
  world.dirty="";
  assert.throws(()=>exec("ship","--apply","--verified","b".repeat(40)),/verified/);
  world.origin="https://github.com/org/other.git";
  assert.throws(ship,/origin/);
  assert.ok(!calls.some(c=>/create|push/.test(c.type)));
});
test("remote discovery reuses exact markers, stops on unrelated PRs and closed issues",t=>{
  const {exec,world,review,ship,calls} = setup(t);
  review();
  world.issues.push({url:base+"/issues/1",body:"Ultraflow change: uf-ir.",state:"OPEN"});
  exec("sync","--apply");
  assert.ok(!calls.some(c=>c.type==="issue create"));
  world.prs.push({url:base+"/pull/1",body:"another PR",baseRefName:"trunk"});
  assert.throws(ship,/unrelated/);
  world.prs = [];
  world.issues[0].state="CLOSED";
  assert.throws(ship,/closed issue/);
  assert.ok(!calls.some(c=>c.type==="git push"));
});

test("preflight rejects a PR conflict before creating any issue",t=>{
  const {world,calls,ship,review}=setup(t);
  review();
  world.prs.push({body:"someone else's change",baseRefName:"trunk"});
  assert.throws(ship,/unrelated/);
  assert.ok(!calls.some(c=>/create|push|item-add/.test(c.type)));
});


test("preflight reads the actual target without pushing, creating or saving", t=>{
  const {root,review,calls,exec} = setup(t);
  review();
  const result = exec("preflight","--project","org/7");
  assert.equal(result.head,hash);
  assert.equal(result.base,"trunk");
  assert.equal(result.branch,"feat/ir");
  assert.equal(result.issue,null);
  assert.equal(result.pr,null);
  assert.equal(cached(root),null);
  assert.ok(calls.some(c=>c.type==="project view"));
  assert.ok(!calls.some(c=>/create|push|item-add/.test(c.type)));
  assert.throws(()=>exec("preflight","--apply"),/read-only/);
});
test("an existing PR without a matching issue never causes a new issue or push",t=>{
  const {review,ship,world,calls}=setup(t);
  review();
  world.prs.push({url:base+"/pull/2",body:"Ultraflow change: uf-ir.\n\nCloses #1",baseRefName:"trunk"});
  assert.throws(ship,/linked issue/i);
  world.issues.push({url:base+"/issues/2",body:"Ultraflow change: uf-ir.",state:"OPEN"});
  assert.throws(ship,/linked issue/i);
  assert.ok(!calls.some(c=>/create|push/.test(c.type)));
});
test("a quoted marker inside an unrelated issue cannot be reused",t=>{
  const {world,exec,calls}=setup(t);
  world.issues.push({url:base+"/issues/7",body:"Copied text: Ultraflow change: uf-ir.",state:"OPEN"});
  assert.throws(()=>exec("sync","--apply"),/marker/i);
  assert.ok(!calls.some(c=>c.type==="issue create"));
});
test("a changed or uncommitted record and tracked private cache block publishing",t=>{
  const {world,review,ship,calls}=setup(t);
  review();
  world.committed="{}";
  assert.throws(ship,/record/i);
  world.committed=undefined;
  world.tracked=".ultraflow/local/dashboard.html";
  assert.throws(ship,/private/i);
  assert.ok(!calls.some(c=>/create|push/.test(c.type)));
});


test("real Git preflight checks committed records, ignores local exports and catches forced staging",t=>{
  const {root,review,gh,calls}=setup(t);
  const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",windowsHide:true});
  git("remote","add","origin",base+".git");
  review();
  git("add",".ultraflow/changes");
  git("-c","user.name=Ultraflow Test","-c","user.email=test@example.invalid","-c","commit.gpgSign=false","commit","-qm","Record reviewed work");
  const head=git("rev-parse","HEAD").trim();
  const preflight=()=>github(["preflight","ir","--repo",repo],root,gh);
  assert.equal(preflight().head,head);
  github(["refresh","--repo",repo],root,gh);
  assert.equal(git("status","--porcelain"),"");
  assert.equal(preflight().branch,"feature/exports");
  writeFileSync(join(root,"app.js"),"unreviewed");
  git("add","app.js");
  git("-c","user.name=Ultraflow Test","-c","user.email=test@example.invalid","-c","commit.gpgSign=false","commit","-qm","Late change");
  assert.throws(preflight,/changed after the review: app\.js/);
  git("reset","-q","--keep","HEAD~1");
  git("add","-f",".ultraflow/local/github.json");
  assert.throws(preflight,/Private/);
  assert.ok(!calls.some(c=>/create|item-add/.test(c.type)));
});

test("code committed after the review cannot ship", t=>{
  const {world,review,ship,calls}=setup(t);
  review();
  world.changed=".ultraflow/changes/ir.json\nsrc/app.js\n";
  assert.throws(ship,/changed after the review: src\/app\.js/);
  assert.ok(!calls.some(c=>/create|push/.test(c.type)));
});
test("the pull request names a task that no command checked", t=>{
  const {review,ship,calls}=setup(t);
  review();
  ship();
  assert.match(calls.find(c=>c.type==="pr create").input,/No command check: not this test's subject/);
});
