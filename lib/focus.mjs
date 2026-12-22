import { conflict, writePath } from "./parallel.mjs";

// A budget in UTF-8 bytes is reproducible without a model-specific tokenizer.
export function brief(c,t,limit=6000,context={}) {
  const budget=Number(limit);
  if (!Number.isInteger(budget) || budget<1024 || budget>32768) throw Error("--budget must be 1024 to 32768 bytes");
  const result={change:c.id,task:t.id,mode:c.mode,state:t.state,
    plan:"docs/plans/"+c.id+".md",spec:"docs/changes/"+c.id+".md",
    omitted:0,complete:false};
  // Reserve extra digits in case many prerequisite summaries are omitted.
  const fits=()=>Buffer.byteLength(JSON.stringify(result,null,2)+"\n")+6<=budget;
  const add=(field,value)=>{
    if (value==null) return;
    result[field]=value;
    if (!fits()) { delete result[field]; result.omitted++; }
  };
  add("title",t.title);
  add("check",t.check);
  add("route",context.route);
  add("downgrade",c.downgrade);
  add("units",t.units);
  if (context.inputs?.waits.length) add("waiting",context.inputs.waits);
  for (const [i,input] of (context.inputs?.inputs??[]).entries()) add("input/"+i,input);
  const findings=c.challenges?.filter(f=>f.task===t.id);
  if (findings?.length) add("counterexamples",findings);
  add("writes",t.files || []);
  add("inputs",t.inputs || []);
  add("resources",t.resources || []);
  add("after",t.after);
  add("criteria",c.criteria.filter(a=>t.covers.includes(a.id)));
  add("references",t.refs || []);
  add("blocker",t.reason);
  add("lastCheck",t.lastCheck);
  for (const dep of c.tasks) {
    if (!t.after.includes(dep.id)) continue;
    add("requires/"+dep.id,{state:dep.state,evidence:dep.evidence});
  }
  result.complete=!result.omitted;
  return result;
}

// Determine suggested checks only. Paths and commands in records are never executed.
export function impact(c,files) {
  const changed=[...new Set(files.map(writePath))];
  const affected=new Set(), cache=new Map();
  const unknown=[];
  for (const file of changed) {
    let found=false;
    const path={files:[file]};
    for (const t of c.tasks) {
      if (!t.files?.length || !conflict(t,path,cache)) continue;
      found=true;
      affected.add(t.id);
    }
    if (!found) unknown.push(file);
  }
  for (const t of c.tasks) if (t.after.some(id=>affected.has(id))) affected.add(t.id);
  const reason=c.mode==="critical"?"critical change":
    !changed.length?"no paths supplied":unknown.length?"unmapped paths":
    c.tasks.some(t=>!t.files?.length)?"incomplete scopes":
    changed.some(f=>/(^|\/)(?:\.github|\.claude|infra|migrations|config)(\/|$)|(?:lock|\.config\.\w+)$|(?:^|\/)(?:package(?:-lock)?\.json|pnpm-lock\.yaml|bun\.lockb|requirements.*\.txt|tsconfig.*\.json|go\.mod|Cargo\.toml|pyproject\.toml|Dockerfile|Makefile)$/i.test(f))?"shared configuration":null;
  const checks=c.tasks.filter(t=>reason || affected.has(t.id)).map(t=>({id:t.id,check:t.check,state:t.state}));
  return {full:Boolean(reason),reason,unknown,checks};
}
