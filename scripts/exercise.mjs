#!/usr/bin/env node
// Exercise an isolated, disposable Git project. No generated program is executed.
import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { CLI_PATH } from "../lib/session.mjs";

const {values:{live=false,runs="1"}}=parseArgs({options:{live:{type:"boolean"},runs:{type:"string"}}});
if (!/^(?:[1-9]|10)$/.test(runs) || (live && runs!=="1")) throw Error("Use 1 to 10 runs, one for live agents");
const plugin=fileURLToPath(new URL("../",import.meta.url));
const names=["email","print"];
const checkSource=`import {readFileSync} from "node:fs";
const names=process.argv.slice(2);
const passed=names.filter(name=>JSON.parse(readFileSync(name+".json","utf8")).enabled===true).length;
console.log(JSON.stringify({passed,failed:names.length-passed,skipped:0}));
if (passed!==names.length) process.exitCode=1;`;

async function exercise(jobs) {
  const temp=mkdtempSync(join(tmpdir(),"uf-e2e-"));
  const root=join(temp,"project");
  const started=performance.now();
  const opts={cwd:root,windowsHide:true,encoding:"utf8",stdio:["ignore","pipe","pipe"]};
  const git=(...args)=>execFileSync("git",args,opts).trim();
  const cli=(...args)=>execFileSync(process.execPath,[CLI_PATH,...args],opts);
  const run=(action,...args)=>JSON.parse(cli("change",action,"formats",...args));
  const commit=()=>{
    git("add","-A");
    git("-c","user.name=Test","-c","user.email=test@example.invalid","-c","commit.gpgSign=false","commit","-qm","fixture");
  };
  try {
    execFileSync("git",["init","-q","-b","feature","project"],{...opts,cwd:temp});
    git("config","core.autocrlf","false");
    writeFileSync(join(root,"check.mjs"),checkSource);
    for (const name of names) writeFileSync(join(root,name+".json"),'{"enabled":false}\n');
    run("new","--title","Enable both formats");
    run("criterion","all","--title","Both enabled","--check","node check.mjs email print","--cases","2");
    for (const name of names) run("task",name,"--file",name+".json","--title","Enable "+name,
      "--check","node check.mjs "+name,"--covers","all");
    commit();
    const base=git("rev-parse","HEAD");
    for (const name of names) git("worktree","add","-q","--detach",join(temp,name),base);
    const batches=[];
    async function worker(name) {
      const cwd=join(temp,name), file=name+".json";
      const before=spawnSync(process.execPath,["check.mjs",name],{...opts,cwd});
      assert.equal(before.status,1);
      const brief=run("brief",name);
      assert.equal(brief.complete,true);
      if (live) {
        const prompt="Isolated test fixture. The coordinator ran the declared check and observed exit 1. "+
          "Edit only "+file+" so enabled is true. Do not commit. The coordinator verifies the change. "+
          "No command execution. Task brief "+JSON.stringify(brief);
        const session=promisify(execFile)("claude",["-p",prompt,"--plugin-dir",plugin,"--agent","ultraflow:implementer",
          "--model",brief.route.model,"--restricted","--tools","Read,Edit","--allowedTools","Read","Edit(./"+file+")",
          "--disallowedTools","mcp__*","--max-turns","6"],{cwd,windowsHide:true,timeout:180000});
        session.child.stdin.end();
        await session;
      } else {
        await promisify(execFile)(process.execPath,["-e",
          'require("node:fs").writeFileSync(process.argv[1],JSON.stringify({enabled:true})+"\\n")',file],{cwd,windowsHide:true});
      }
      assert.equal(git("-C",cwd,"rev-parse","HEAD"),base);
      assert.equal(git("-C",cwd,"status","--porcelain"),"M "+file);
      const result=JSON.parse(readFileSync(join(cwd,file),"utf8"));
      assert.deepEqual(result,{enabled:true});
      return result;
    }
    for (;;) {
      const {selected}=run("batch","--jobs",String(jobs),"--apply");
      if (!selected.length) break;
      batches.push(selected);
      const results=await Promise.allSettled(selected.map(worker));
      for (const [i,name] of selected.entries()) {
        if (results[i].status==="rejected") throw results[i].reason;
        writeFileSync(join(root,name+".json"),JSON.stringify(results[i].value)+"\n");
        cli("check","formats",name,"--",process.execPath,"check.mjs",name);
        run("done",name,"--evidence","Validated fixture and checked integrated output");
      }
    }
    assert.equal(batches.length,jobs===1?2:1);
    // Simulate loss of the test project's ledger after integration.
    unlinkSync(join(root,".ultraflow/changes/formats.json"));
    assert.equal(run("recover","--apply").status,"missing");
    commit();
    cli("verify","formats","all","--",process.execPath,"check.mjs","email","print");
    run("review","--evidence","Fixture outputs matched both expectations");
    const {acceptance}=run("status");
    assert.equal(acceptance[0].stage,"reviewed");
    assert.match(readFileSync(cli("dashboard").trim(),"utf8"),/Both enabled/);
    return {jobs,batches,passed:acceptance[0].counts.passed,ms:Math.round(performance.now()-started)};
  } finally { rmSync(temp,{recursive:true,force:true}); }
}

const results=[];
for (let i=0;i<Number(runs);i++) {
  for (const jobs of live?[2]:i%2?[2,1]:[1,2]) results.push(await exercise(jobs));
}
console.log(JSON.stringify({workers:live?"Claude Code":"local fixture processes",node:process.version,platform:process.platform,results},null,2));
