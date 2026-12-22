// Optional, declarative project configuration. Never load code from a project.
import { existsSync, lstatSync, readdirSync } from "node:fs";
import { inside, read } from "./store.mjs";
import { writePath } from "./parallel.mjs";
import { classify } from "./modes.mjs";

export const defaults = {
  sources: ["docs/roadmap.md","docs/backlog.md","docs/architecture.md","docs/specs","docs/plans","docs/changes","docs/decisions","docs/adr"],
  criticalPaths: [], criticalTerms: [], jobs: 3, capacity: 16, escalateAfter: 2
};

export function profile(root) {
  const file=inside(root,".ultraflow/project.json");
  if (!existsSync(file)) return defaults;
  const data=JSON.parse(read(file,65536));
  const invalid=key=>{ throw Error("Invalid .ultraflow/project.json field: "+key); };
  if (!data || typeof data!=="object" || Array.isArray(data)) invalid("profile");
  for (const key of Object.keys(data)) if (!Object.hasOwn(defaults,key)) invalid(key);
  const p={...defaults,...data};
  for (const key of ["jobs","capacity","escalateAfter"]) {
    if (!Number.isInteger(p[key]) || p[key]<1 || p[key]>(key==="jobs"?16:1000)) invalid(key);
  }
  for (const key of ["sources","criticalPaths","criticalTerms"]) {
    if (!Array.isArray(p[key]) || p[key].length>100) invalid(key);
    p[key]=p[key].map(value=>{
      if (typeof value!=="string" || !value.trim() || /[\x00-\x1f]/.test(value)) invalid(key);
      if (key==="criticalTerms") {
        if (!normalize(value)) invalid(key);
        return value.trim();
      }
      const path=writePath(value.replace(/\/(?:\*\*)?$/,""));
      if (key==="sources" && /(^|\/)(?:\.|node_modules(?:\/|$))/.test(path)) invalid(key);
      return path;
    });
  }
  return p;
}

const normalize=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const phrase=(text,term)=>(" "+normalize(text)+" ").includes(" "+normalize(term)+" ");
export function risk(p,text,paths=[]) {
  const term=p.criticalTerms.find(t=>phrase(text,t));
  if (term) return "Project risk term: "+term;
  for (const raw of paths) {
    const path=raw.replaceAll("\\","/").replace(/^\.\//,"").toLowerCase();
    for (const key of p.criticalPaths) {
      const prefix=key.toLowerCase();
      if (path===prefix || path.startsWith(prefix+"/") || prefix.startsWith(path+"/")) return "Project risk path: "+key;
    }
  }
}

// Reuse the same bounded Markdown inventory for discovery and the dashboard.
export function inventory(root,observe,all=false) {
  const p=profile(root), docs=[], skipped=[], seen=new Set();
  let budget=4*1024*1024, remaining=2048;
  function visit(path,depth=0) {
    if (seen.has(path) || remaining<=0) return;
    seen.add(path);
    const file=inside(root,path);
    try {
      const stat=lstatSync(file,{throwIfNoEntry:false});
      if (!stat) return;
      if (--remaining<=0 || depth>16 || budget<=0) { skipped.push(path); return; }
      if (stat.isDirectory()) {
        observe?.(path);
        for (const e of readdirSync(file,{withFileTypes:true})) {
          if (remaining<=0) break;
          if (!e.name.startsWith(".") && e.name!=="node_modules" && !e.isSymbolicLink() &&
              (e.isDirectory() || /\.md$/i.test(e.name))) visit(path+"/"+e.name,depth+1);
        }
      } else if (stat.isFile() && /\.md$/i.test(path) && !path.endsWith("0001-template.md")) {
        const body=read(file,Math.min(budget,256*1024));
        budget-=Buffer.byteLength(body);
        const title=body.match(/^#\s+(.+)$/m)?.[1]?.trim() || path.split("/").pop();
        const kind=/(^|\/)(decisions|adr)\//i.test(path)?"ADR":/(^|\/)plans\//i.test(path)?"Plan":
          /(^|\/)(specs|changes)\//i.test(path)?"Spec":"Guide";
        const status=body.match(/^(?:- )?Status:\s*(.+)$/im)?.[1]?.trim() ||
          body.match(/^\*{0,2}(accepted|deferred|proposed|superseded|open)\b/im)?.[1];
        docs.push({path,title,body,kind,status});
      }
    } catch { skipped.push(path); }
  }
  for (const path of all?[...p.sources,"docs","README.md"]:p.sources) visit(path);
  return {docs,skipped};
}

export function discover(root,{text="",paths=[],override}={},records=[]) {
  const p=profile(root), {docs,skipped}=inventory(root);
  const query=normalize(text).split(" ").filter(t=>t && !["the","a","implement","build","start","please","of","for"].includes(t));
  const matches=[], signals=new Set(), decisions=[], related=[];
  const relevant=value=>!query.length || query.some(q=>phrase(value,q));
  for (const c of records) {
    const hit=relevant(c.id+" "+c.title);
    if (hit) related.push({id:c.id,title:c.title,mode:c.mode,released:Boolean(c.archived)});
    for (const d of c.decisions??[]) {
      if (hit || relevant(d.id+" "+d.note)) decisions.push({...d,ref:c.id+"/"+d.id});
    }
  }
  const projectRisk=risk(p,text,paths);
  if (projectRisk) signals.add(projectRisk);
  const labelled=[];
  for (const d of docs) {
    const {body,...meta}=d;
    let best;
    const lines=body.split(/\r?\n/);
    for (const [i,line] of lines.entries()) {
      if (!line.trim()) continue;
      if (/\bmode:\s*critical\b/i.test(line)) labelled.push(line);
      const words=new Set(normalize(line).split(" "));
      const hits=query.filter(q=>words.has(q)).length;
      const exact=query.length && hits===query.length;
      const marked=exact && /\bmode:\s*critical\b/i.test(line);
      if (marked) signals.add("Critical label in "+d.path+":"+(i+1));
      const score=hits+(exact?5:0)+(marked?10:0);
      if ((!query.length || hits) && (!best || score>best.score))
        best={...meta,line:i+1,snippet:line.trim().slice(0,320),score};
    }
    if (best) matches.push(best);
  }
  const classification=classify({text,paths,override:override??(signals.size?"critical":undefined)});
  if (signals.size && !override) classification.reasons=[...signals];
  // A label that names the same keyword makes it a project rule, however the request is worded.
  const named=classification.advisory && classification.reasons.map(r=>r.match(/^risk signal: (.+)/)?.[1])
    .find(word=>word && labelled.some(line=>phrase(line,word)));
  if (named) {
    delete classification.advisory;
    classification.reasons.push("Critical label names "+named);
  }
  return {...classification,profile:p,matches:matches.sort((a,b)=>b.score-a.score).slice(0,16),
    decisions:decisions.slice(0,20),related:related.slice(0,12),skipped};
}
