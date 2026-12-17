import { brief, impact } from "./focus.mjs";
import { existsSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { DEFAULT_JOBS, conflict, schedule, writePath } from "./parallel.mjs";
import { parseArgs } from "node:util";
import { inside, read, atomic, locked, protectLocal } from "./store.mjs";

export function slug(value) {
  if (typeof value !== "string" || !/^[a-z][a-z0-9-]{0,62}$/.test(value) ||
      /^(con|prn|aux|nul|com\d|lpt\d)$/.test(value)) throw Error("Invalid ID. Use a short lower-case slug");
  return value;
}
function line(value, field) {
  if (typeof value !== "string" || !value.trim() || value.length > 1000 || /[\0-\x1f]/.test(value))
    throw Error("Expected one line for " + field);
  return value.trim();
}
function check(ok, message) { if (!ok) throw Error(message); }
const location = (root, id) => inside(root, ".ultraflow/changes/" + slug(id) + ".json");
const find = (c, id) => {
  const item = c.tasks.find(t => t.id === id);
  check(item, "Unknown task " + id);
  return item;
};
function covered(c) {
  check(c.criteria.length && c.tasks.length, "Define criteria and tasks first");
  const mapped = new Set(c.tasks.flatMap(t => t.covers));
  for (const item of c.criteria) check(mapped.has(item.id), "Uncovered criterion " + item.id);
}
function complete(c) {
  covered(c);
  check(c.tasks.every(t => t.state === "done"), "Unfinished tasks");
}

export function validate(c, id) {
  check(c.schema === 1 && c.id === slug(id) && ["standard","critical"].includes(c.mode), "Invalid change " + id);
  line(c.title, "title");
  if (c.milestone !== undefined) slug(c.milestone);
  if (c.requires !== undefined) {
    check(Array.isArray(c.requires) && new Set(c.requires).size === c.requires.length, "Duplicate or invalid prerequisites");
    for (const dep of c.requires) check(slug(dep) !== c.id, "A change cannot require itself");
  }
  if (c.archived !== undefined) line(c.archived, "release reference");
  check(Array.isArray(c.events) && c.events.length && Array.isArray(c.criteria) && Array.isArray(c.tasks), "Invalid collections");
  const criteria = new Set();
  for (const a of c.criteria) {
    line(a.text, "criterion");
    check(!criteria.has(slug(a.id)), "Duplicate criterion");
    criteria.add(a.id);
  }
  // Dependencies must precede their dependents. This also excludes cycles.
  const seen = new Map();
  for (const t of c.tasks) {
    check(!seen.has(slug(t.id)), "Duplicate task");
    line(t.title, "title");
    line(t.check, "check");
    if (t.files !== undefined) {
      check(Array.isArray(t.files), "Invalid file paths");
      t.files.forEach(writePath);
    }
    if (t.cost !== undefined) check(Number.isInteger(t.cost) && t.cost>=1 && t.cost<=1000,"Invalid --cost (1 to 1000)");
    if (t.inputs !== undefined) {
      check(Array.isArray(t.inputs),"Invalid inputs");
      t.inputs.forEach(writePath);
    }
    if (t.refs !== undefined) {
      check(Array.isArray(t.refs),"Invalid references");
      for (const ref of t.refs) check(/^docs\/.+\.md$/i.test(writePath(ref)),"Use --ref docs/...md");
    }
    if (t.resources !== undefined) {
      check(Array.isArray(t.resources), "Invalid resources");
      t.resources.forEach(slug);
    }
    check(Array.isArray(t.covers) && t.covers.length && t.covers.every(key => criteria.has(key)), "Unknown or missing criterion");
    check(Array.isArray(t.after) && t.after.every(dep => seen.has(dep)), "Missing or out-of-order dependency");
    check(["todo","active","blocked","done"].includes(t.state), "Invalid state");
    if (t.state !== "todo") check(t.after.every(dep => seen.get(dep) === "done"), "Dependency incomplete");
    check([undefined,"passed","failed","pending"].includes(t.lastCheck), "Invalid check status");
    if (t.state === "done") {
      line(t.evidence, "evidence");
      check(t.lastCheck !== "pending", "Check incomplete. Rerun it before completion");
      check(t.lastCheck !== "failed", "Failed check must pass before completion");
    }
    if (t.state === "blocked") line(t.reason, "reason");
    seen.set(t.id, t.state);
  }
  for (const e of c.events) {
    line(e.action, "action");
    line(e.at, "time");
    if (e.key !== undefined) slug(e.key);
    if (e.note) line(e.note, "note");
  }
  if (c.review !== undefined) { complete(c); line(c.review, "review"); }
  if (c.archived) check(c.review, "Missing review");
  return c;
}

export function loadChange(root, id) {
  return validate(JSON.parse(read(location(root, id))), id);
}
export function changes(root) {
  const dir = inside(root, ".ultraflow/changes");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(n => n.endsWith(".json")).map(n => loadChange(root, n.slice(0,-5)))
    .sort((a,b) => b.events.at(-1)?.at.localeCompare(a.events.at(-1)?.at));
}
export function waitingFor(c,root) {
  return (c.requires ?? []).filter(id => !existsSync(location(root,id)) || !loadChange(root,id).archived);
}

export function summary(c,root,jobs) {
  const waiting = waitingFor(c,root);
  const done = new Set(c.tasks.filter(t => t.state === "done").map(t => t.id));
  const mapped = new Set(c.tasks.flatMap(t => t.covers));
  const unmapped = c.criteria.filter(a => !mapped.has(a.id)).map(a => a.id);
  const ready = waiting.length || unmapped.length ? [] : c.tasks.filter(t => t.state === "todo" && t.after.every(id => done.has(id))).map(t => t.id);
  const active = c.tasks.filter(t => t.state === "active").map(t => t.id);
  const blocked = c.tasks.filter(t => t.state === "blocked").map(t => t.id);
  const stage = c.archived ? "Archived" : waiting.length ? "Waiting" : c.review ? "Reviewed" : !c.tasks.length || unmapped.length ? "Planning" :
    done.size === c.tasks.length ? "Review" : active.length ? "In progress" : ready.length ? "Ready" : "Blocked";
  const {selected:nextBatch,deferred,priority} = schedule(c.tasks,ready,jobs);
  return { id:c.id, title:c.title, mode:c.mode, milestone:c.milestone, waitingFor:waiting, stage, done:done.size, total:c.tasks.length, active, ready, blocked, unmapped, nextBatch, deferred, priority };
}

function transition(c, action, key, v) {
  check(!c.archived, "Archived change is immutable");
  const title = () => line(v.title, "--title");
  const evidence = () => line(v.evidence, "--evidence");
  const scope = () => ({
    ...(v.cost!==undefined?{cost:Number(v.cost)}:{}),
    inputs:[...new Set(v.input.map(writePath))], refs:[...new Set(v.ref.map(writePath))],
    files:[...new Set(v.file.map(writePath))], resources:[...new Set(v.resource.map(slug))]});
  let note;
  switch (action) {
    case "new": break;
    case "criterion":
      c.criteria.push({id:slug(key), text:title()});
      delete c.review;
      break;
    case "task":
      c.tasks.push({id:slug(key), title:title(), check:line(v.check,"--check"), after:v.after, covers:v.covers, ...scope(), state:"todo"});
      delete c.review;
      break;
    case "scope": {
      const task = find(c,key);
      check(["todo","blocked"].includes(task.state), "Only change scope on pending or blocked tasks");
      check(v.file.length, "Declare at least one --file path");
      Object.assign(task,scope());
      break;
    }
    case "decision": note = line(v.note,"--note"); delete c.review; break;
    case "review": complete(c); c.review = note = evidence(); break;
    case "archive":
      check(c.review, "Review required");
      c.archived = note = line(v.note,"--note (canonical spec and release reference)");
      break;
    case "start": {
      covered(c);
      const task = find(c,key);
      check(["todo","blocked"].includes(task.state), "Task already started or done");
      for (const active of c.tasks.filter(t => t.state === "active")) {
        const reason = conflict(task,active);
        check(!reason, "Task conflicts with " + active.id + ": " + reason);
      }
      task.state = "active";
      task.startedAt = new Date().toISOString();
      delete task.reason;
      break;
    }
    case "block":
    case "done": {
      const task = find(c,key);
      check(task.state === "active", "Start task first");
      if (action === "done") task.evidence = note = evidence();
      else task.reason = note = line(v.note,"--note");
      delete task.startedAt;
      task.state = action === "done" ? "done" : "blocked";
      break;
    }
    case "reopen": {
      check(find(c,key).state === "done", "Only completed tasks can reopen");
      note = line(v.note,"--note");
      const reset = new Set([key]);
      for (const t of c.tasks) {
        if (t.after.some(dep => reset.has(dep))) reset.add(t.id);
        if (!reset.has(t.id)) continue;
        t.state = "todo";
        delete t.evidence;
        delete t.reason;
        delete t.lastCheck;
        delete t.checkId;
      }
      delete c.review;
      break;
    }
    default: throw Error("Unknown change action");
  }
  c.events.push({ at:new Date().toISOString(), action, key, note });
}

export function change(args, root = process.cwd()) {
  const { positionals:[action,id,key,...extra], values:v } = parseArgs({
    args, allowPositionals:true, options:{
      ...Object.fromEntries(["title","check","mode","note","evidence","milestone"].map(k=>[k,{type:"string"}])),
      file:{type:"string",multiple:true,default:[]}, resource:{type:"string",multiple:true,default:[]},
      input:{type:"string",multiple:true,default:[]}, ref:{type:"string",multiple:true,default:[]},
      jobs:{type:"string"}, apply:{type:"boolean"}, refill:{type:"boolean"},
      cost:{type:"string"}, budget:{type:"string"}, compact:{type:"boolean"},
      handle:{type:"string"}, base:{type:"string"},
      requires:{type:"string",multiple:true,default:[]},
      after:{type:"string",multiple:true,default:[]}, covers:{type:"string",multiple:true,default:[]}
    }
  });
  check(action === "new" || (v.milestone === undefined && !v.requires.length), "Set milestone and prerequisites on change new");
  check(["task","scope"].includes(action) || !(v.input.length || v.resource.length || v.ref.length || v.cost!==undefined),"Set inputs, cost and resources on task or scope");
  check(["task","scope","impact"].includes(action) || !v.file.length,"Use --file on task, scope or impact");
  check(!v.refill || ["done","block"].includes(action),"Use --refill with done or block");
  check(!v.apply || ["batch","recover"].includes(action),"Use --apply on batch or recover");
  check(v.jobs===undefined || action==="batch" || v.refill,"Use --jobs on batch or with --refill");
  check(v.budget===undefined || action==="brief","Use --budget with brief");
  check(!v.compact || v.refill || ["batch","status"].includes(action),"Use --compact on status, batch or refill");
  check(action==="worker" || (v.handle===undefined && v.base===undefined),"Use --handle and --base with worker");
  const keyed = ["worker","brief","scope","criterion","task","start","done","block","reopen"].includes(action);
  check(!extra.length && Boolean(key) === keyed, "Check task or criterion ID");
  if (action === "status") {
    const report=c=>{
      const state=summary(c,root);
      const workers=id?workerHints(root,c):[];
      if (!v.compact) return id?{...c,...state,workers}:state;
      const {priority,ready,deferred,...short}=state;
      return {...short,workers,deferredCount:deferred.length,pending:c.tasks.filter(t=>t.lastCheck==="pending").map(t=>t.id)};
    };
    return id?report(loadChange(root,id)):changes(root).map(report);
  }
  const file = location(root,id);
  if (action==="worker") return locked(file,()=>worker(root,loadChange(root,id),key,v),1500);
  if (action==="brief") {
    const c=loadChange(root,id);
    return brief(c,find(c,key),v.budget);
  }
  if (action==="impact") return impact(loadChange(root,id),v.file);
  if (action==="recover") return recover(root,id,v.apply);
  if (action === "batch" || v.refill) {
    const jobs = v.jobs === undefined ? DEFAULT_JOBS : Number(v.jobs);
    function select() {
      const c = loadChange(root,id);
      if (v.refill) {
        check(action!=="done" || !waitingFor(c,root).length,"Missing prerequisite release");
        transition(c,action,key,v);
        validate(c,id);
      }
      const {active,nextBatch,deferred,waitingFor:waiting,unmapped,priority} = summary(c,root,jobs);
      const tasks = nextBatch.map(id=>find(c,id));
      const applied=Boolean(v.refill || (v.apply && nextBatch.length));
      if (applied) {
        for (const key of nextBatch) transition(c,"start",key,v);
        save(root,c);
      }
      const response={id,jobs,applied,active,selected:nextBatch,waitingFor:waiting,unmapped};
      if (v.compact) return {...response,deferredCount:deferred.length};
      return {...response,tasks,deferred,priority};
    }
    return (v.apply || v.refill) ? locked(file,select,1500) : select();
  }
  return locked(file, () => {
    const fresh = action === "new";
    if (fresh) check(!existsSync(file), "Change already exists");
    const c = fresh ? {schema:1,id,title:line(v.title,"--title"),mode:v.mode ?? "standard",criteria:[],tasks:[],events:[]} : loadChange(root,id);
    if (fresh) {
      if (v.milestone !== undefined) c.milestone = slug(v.milestone);
      if (v.requires.length) {
        c.requires = v.requires;
        for (const dep of c.requires) {
          check(dep !== id && existsSync(location(root,dep)), "Prerequisite must already exist: " + dep);
          loadChange(root,dep);
        }
      }
    }
    if (["start","done","review","archive"].includes(action)) {
      const waiting = waitingFor(c,root);
      check(!waiting.length, "Waiting for release of " + waiting.join(", "));
    }
    transition(c,action,key,v);
    save(root,c);
    return summary(c,root);
  },1500);
}

// Independent workers can finish and refill while a check runs. Keep the
// checked task, all plan definitions and all decisions in the stale check.
function checkContext(c,key) {
  const tasks = c.tasks.map(t => {
    if (t.id === key) return t;
    const {checkId,lastCheck,state,evidence,reason,startedAt,...rest} = t;
    return rest;
  });
  const events = c.events.filter(e => !["check","done","start","block"].includes(e.action) || e.key === key);
  return JSON.stringify({...c,tasks,events});
}

// Only the caller's explicit arguments run. Check descriptions remain plain text.
export function runCheck([id,key,separator,executable,...args],root=process.cwd()) {
  check(separator === "--" && executable, "check ID TASK -- executable [args...]");
  const file = location(root,id);
  // Invalidate a previous pass before starting. Never hold a file lock across a user command.
  const c = locked(file, () => {
    const record = loadChange(root,id);
    const task = find(record,key);
    check(task.state === "active", "Start task first");
    check(!waitingFor(record,root).length, "Missing prerequisite release");
    task.lastCheck = "pending";
    task.checkId = randomUUID();
    save(root,record);
    return record;
  },1500);
  const result = spawnSync(executable,args,{cwd:root,stdio:"inherit",windowsHide:true});
  const passed = !result.error && result.status === 0;
  const note = passed ? "passed (exit 0)" : "failed (" + (result.error?.code || result.signal || "exit " + result.status) + ")";
  locked(file, () => {
    const current = loadChange(root,id);
    check(checkContext(c,key) === checkContext(current,key), "Plan changed during check. Run again");
    const task = find(current,key);
    delete task.checkId;
    task.lastCheck = passed ? "passed" : "failed";
    current.events.push({action:"check",at:new Date().toISOString(),key,note});
    save(root,current);
  },1500);
  check(passed, "Task check " + note);
  return note;
}

function save(root,c) {
  const data = JSON.stringify(validate(c,c.id),null,2) + "\n";
  check(Buffer.byteLength(data) <= 2 ** 20, "Change too large. Split into milestones");
  atomic(location(root,c.id),data);
  // A failure in the private mirror must never make a committed claim look retryable.
  try {
    protectLocal(root);
    atomic(checkpoint(root,c.id),data);
  } catch { process.stderr.write("Warning: local checkpoint unavailable for "+c.id+"\n"); }
}


const checkpoint=(root,id)=>inside(root,".ultraflow/local/checkpoints/"+slug(id)+".json");

export function recoveryHints(root,known) {
  const dir=inside(root,".ultraflow/local/checkpoints");
  if (!existsSync(dir)) return [];
  const found=[];
  for (const name of readdirSync(dir)) {
    if (!/^[a-z][a-z0-9-]{0,62}\.json$/.test(name)) continue;
    const id=name.slice(0,-5);
    if (known?.has(id)) continue;
    try { loadChange(root,id); }
    catch { found.push(id); }
    if (found.length===4) break;
  }
  return found;
}

function recover(root,id,apply=false) {
  const file=location(root,id);
  function restore() {
    const saved=validate(JSON.parse(read(checkpoint(root,id))),id);
    let status="missing";
    if (existsSync(file)) {
      const current=read(file);
      try { validate(JSON.parse(current),id); status="valid"; }
      catch { status="damaged"; }
    }
    const result={id,status,at:saved.events.at(-1).at,active:saved.tasks.filter(t=>t.state==="active").map(t=>t.id),
      pending:saved.tasks.filter(t=>t.lastCheck==="pending").map(t=>t.id),applied:apply};
    if (!apply) return result;
    check(status!=="valid","Refusing to overwrite a valid change");
    if (status==="damaged") {
      const path=".ultraflow/local/checkpoints/"+id+"."+randomUUID()+".damaged";
      atomic(inside(root,path),read(file));
      result.preserved=path;
    }
    save(root,saved);
    return result;
  }
  return apply ? locked(file,restore,1500) : restore();
}


// Keep Claude handles outside the tracked plan. Bind them to one start event,
// so an interrupted or retried task never inherits a previous worker.
const workerPath=(root,id,key)=>inside(root,".ultraflow/local/workers/"+slug(id)+"/"+slug(key)+".json");
function validWorker({handle,base}) {
  return typeof handle==="string" && /^[a-z0-9][a-z0-9._-]{0,127}$/i.test(handle) &&
    typeof base==="string" && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(base);
}
function worker(root,c,key,{handle,base}) {
  const task=find(c,key);
  check(task.state==="active" && task.startedAt,"Worker requires an active claim");
  check(validWorker({handle,base}),"Supply --handle AGENT_ID and --base FULL_SHA");
  const entry={id:key,handle,base,startedAt:task.startedAt,start:c.events.findLastIndex(e=>e.action==="start" && e.key===key)};
  protectLocal(root);
  atomic(workerPath(root,c.id,key),JSON.stringify(entry)+"\n");
  return entry;
}
function workerHints(root,c) {
  const hints=[];
  for (const task of c.tasks) {
    if (task.state!=="active" || !task.startedAt) continue;
    try {
      const file=workerPath(root,c.id,task.id);
      if (!existsSync(file)) continue;
      const entry=JSON.parse(read(file,1024));
      if (validWorker(entry) && entry.id===task.id && entry.startedAt===task.startedAt &&
          entry.start===c.events.findLastIndex(e=>e.action==="start" && e.key===task.id))
        hints.push({id:task.id,handle:entry.handle,base:entry.base});
    } catch { /* Corrupt local metadata cannot make the authoritative plan unreadable. */ }
  }
  return hints;
}
