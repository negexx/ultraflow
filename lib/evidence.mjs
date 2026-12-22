import { spawnSync } from "node:child_process";
import { closeSync, fstatSync, mkdirSync, openSync, readSync, writeSync } from "node:fs";
import { dirname } from "node:path";
import { inside, protectLocal } from "./store.mjs";

const TAIL_BYTES=8192;

// Output goes to a private log. Only its tail reaches the terminal, and so the model's context.
export function runLogged(root,name,file,args,pipeStdout=false) {
  protectLocal(root);
  const log=".ultraflow/local/logs/"+name+".log";
  const path=inside(root,log);
  mkdirSync(dirname(path),{recursive:true});
  const fd=openSync(path,"w+",0o600);
  // Said first, so an interrupted run still shows where its output is.
  process.stderr.write("Log: "+log+"\n");
  let result, end="";
  try {
    result=spawnSync(file,args,{cwd:root,windowsHide:true,encoding:"utf8",stdio:["inherit",pipeStdout?"pipe":fd,fd],maxBuffer:65536});
    if (pipeStdout && result.stdout) writeSync(fd,result.stdout,fstatSync(fd).size);
    const {size}=fstatSync(fd), buffer=Buffer.alloc(Math.min(size,TAIL_BYTES));
    readSync(fd,buffer,0,buffer.length,size-buffer.length);
    end=buffer.toString("utf8").trimEnd();
  } finally { closeSync(fd); }
  const show=passed=>{
    const text=end.split(/\r?\n/).slice(passed?-5:-60).join("\n");
    if (text) process.stderr.write(text+"\n");
  };
  return {result,show};
}

const count=value=>Number.isSafeInteger(value) && value>=0;
export function validateCriterion(a,line) {
  if (a.check!==undefined) a.check=line(a.check,"acceptance check");
  if (a.cases!==undefined && (!a.check || !count(a.cases) || !a.cases))
    throw Error("--cases needs a positive case count and --check");
  const r=a.result;
  if (r===undefined) return;
  if (!a.check || !["pending","failed","passed"].includes(r?.status)) throw Error("Invalid acceptance result");
  line(r.at,"verification time");
  line(r.run,"verification run");
  if (r.commit!==undefined && !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(r.commit)) throw Error("Invalid verification revision");
  if (r.counts!==undefined && !validCounts(r.counts)) throw Error("Invalid case counts");
  if (r.status==="passed" && (r.exit!==0 || (a.cases && !conforms(r.counts,a.cases)))) throw Error("Incomplete acceptance evidence");
}
const validCounts=x=>x && count(x.passed) && count(x.failed) && count(x.skipped);
const conforms=(x,total)=>validCounts(x) && x.passed===total && !x.failed && !x.skipped;

// A counted check emits one small JSON document on stdout and sends human output to stderr.
export function executeAcceptance(a,root,[file,...args],name) {
  const {result:r,show}=runLogged(root,name,file,args,Boolean(a.cases));
  let counts;
  if (a.cases) {
    try {
      const {passed,failed,skipped}=JSON.parse(r.stdout);
      if (validCounts({passed,failed,skipped})) counts={passed,failed,skipped};
    } catch { /* Missing or malformed output fails closed. */ }
  }
  const ok=!r.error && r.status===0 && (!a.cases || conforms(counts,a.cases));
  show(ok);
  return {status:ok?"passed":"failed",exit:r.status,counts,
    error:r.error?.code || r.signal || (a.cases && !conforms(counts,a.cases)?"Expected "+a.cases+" passes, zero failures and zero skips":undefined)};
}

export function acceptance(c,waiting=[],stale=new Set()) {
  return c.criteria.map(a=>{
    const tasks=c.tasks.filter(t=>t.covers.includes(a.id));
    const implemented=tasks.length && tasks.every(t=>t.state==="done");
    const changed=stale.has(a.id) || tasks.some(t=>waiting.includes(t.id));
    const verified=implemented && a.result?.status==="passed" && !changed;
    const stage=verified?(c.review?"reviewed":"verified"):implemented?"implemented":"planned";
    return {id:a.id,stage,check:changed && a.result?"stale":a.result?.status,expected:a.cases,counts:a.result?.counts};
  });
}
