import { createHash } from "node:crypto";

// Cross-change edges point at a release, a checked task, or a named decision.
// A consumer keeps the input versions it actually started with.
export function dependencies(change,read) {
  const records=new Map([[change.id,change]]), memo=new Map(), stack=new Set();
  function get(id) {
    if (!records.has(id)) records.set(id,read(id));
    return records.get(id);
  }
  function visit(key) {
    if (memo.has(key)) return memo.get(key);
    if (stack.has(key)) throw Error("Dependency cycle at "+key);
    stack.add(key);
    const [id,name]=key.split("/");
    const c=get(id);
    const t=c?.tasks.find(x=>x.id===name);
    const inputs=[], waits=[];
    if (!c || (name && !t)) waits.push("Missing "+key);
    else {
      const needs=t?[...t.after.map(dep=>id+"/"+dep),...(t.needs??[]),...(c.requires??[])]:
        [...(c.requires??[]),...c.tasks.map(task=>id+"/"+task.id)];
      for (const dep of needs) {
        const source=visit(dep);
        const [owner,item]=dep.split("/");
        const producer=get(owner);
        const task=producer?.tasks.find(x=>x.id===item);
        const external=id!==owner;
        if (external && (!producer || (item ? task?.state!=="done" || task.lastCheck!=="passed" : !producer.archived)))
          waits.push("Waiting for "+dep);
        else if (source.waits.length) waits.push(dep+" has unresolved inputs");
        if (t && external && t.needs?.includes(dep)) inputs.push({key:dep,version:task?.revision || producer?.archived,
          evidence:task?.evidence || producer?.archived});
      }
      for (const ref of t?.decisions??[]) {
        const [owner,decision]=ref.split("/");
        const d=get(owner)?.decisions?.find(x=>x.id===decision);
        if (!d || d.status!=="accepted") waits.push("Decision "+ref+" "+(d?.status??"missing"));
        inputs.push({key:ref,decision:d});
      }
    }
    const version=inputs.length?createHash("sha256").update(JSON.stringify(inputs)).digest("hex"):undefined;
    if (t && ["active","done"].includes(t.state) && version!==t.inputVersion)
      waits.push("Inputs changed. "+(t.state==="done"?"Reopen ":"Block and restart ")+key);
    const result={waits,inputs,version};
    stack.delete(key);
    memo.set(key,result);
    return result;
  }
  visit(change.id);
  return new Map(change.tasks.map(t=>[t.id,visit(change.id+"/"+t.id)]));
}

// Records written before the five levels used normal and high.
const LEGACY = { normal: "medium", high: "hard" };

export function routing(t,p,table) {
  const route=(model,reason)=>({model,effort:table.efforts[model],reason});
  const repeated=(t.failures??0)>=p.escalateAfter;
  if (t.escalation || repeated) return route("opus",t.escalation || t.failures+" failed checks");
  const complexity=LEGACY[t.complexity] ?? t.complexity ?? "medium";
  const cost=t.failureCost ?? "medium";
  return route(table.matrix[complexity][cost],complexity+" complexity, "+cost+" failure cost");
}
