import { spawnSync } from "node:child_process";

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

// An ordinary acceptance command streams its output. A counted check emits
// one small JSON document on stdout and sends human output to stderr.
export function executeAcceptance(a,root,[file,...args]) {
  const r=spawnSync(file,args,{cwd:root,windowsHide:true,encoding:"utf8",
    stdio:a.cases?["inherit","pipe","inherit"]:"inherit",maxBuffer:65536});
  let counts;
  if (a.cases) {
    try {
      const {passed,failed,skipped}=JSON.parse(r.stdout);
      if (validCounts({passed,failed,skipped})) counts={passed,failed,skipped};
    } catch { /* Missing or malformed output fails closed. */ }
  }
  const ok=!r.error && r.status===0 && (!a.cases || conforms(counts,a.cases));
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
