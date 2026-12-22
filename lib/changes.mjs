import { brief, impact } from "./focus.mjs";
import { profile, risk, discover } from "./project.mjs";
import { addsRisk } from "./modes.mjs";
import { loadModels, COMPLEXITIES, FAILURE_COSTS } from "./config.mjs";
import { dependencies, routing } from "./dependencies.mjs";
import { acceptance, executeAcceptance, runLogged, validateCriterion } from "./evidence.mjs";
import { existsSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { conflict, schedule, writePath } from "./parallel.mjs";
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
const COMMIT = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
// The output of a git command, or null when it fails, as it does outside a repository.
function git(root, ...args) {
  const r = spawnSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true });
  return r.status === 0 ? r.stdout.trim() : null;
}

const SHELL = /^(sh|bash|zsh|dash|pwsh|powershell|cmd)$/i;
// Shell flags that may precede -c without stopping the command from running, as -n or --version would.
const HARMLESS = /^(-[eluxo]+|pipefail|--noprofile|--norc|-noprofile|-nologo|-noninteractive|-executionpolicy|bypass|\/\/?[ds])$/i;
const programName = path => path.split(/[\\/]/).pop().replace(/\.(exe|cmd|bat)$/i, "");
// Quoting differs between the recorded text and an argument list, so compare without quotes.
const unquoted = text => text.replace(/["']/g, "").replace(/\s+/g, " ").trim();
export function matchesCheck(declared, [executable, ...args]) {
  const want = unquoted(declared);
  // A check says "node" while the caller may give its full path. A check with a path means that path.
  const program = /^\S*[\\/]/.test(want) ? executable : programName(executable);
  if (unquoted([program, ...args].join(" ")) === want) return true;
  // A compound check needs a shell, and a .cmd tool on Windows needs cmd /c.
  // Git Bash turns /c into a path, so there it is written //c.
  const flag = args.findIndex(a => /^(-[eluxo]*c|-command|\/\/?c)$/i.test(a));
  return SHELL.test(programName(executable)) && flag >= 0 && args.slice(0, flag).every(a => HARMLESS.test(a)) &&
    unquoted(args.slice(flag + 1).join(" ")) === want;
}

function onFeatureBranch(root) {
  const branch = git(root, "symbolic-ref", "--short", "-q", "HEAD");
  const remoteDefault = git(root, "symbolic-ref", "--short", "-q", "refs/remotes/origin/HEAD")?.replace("origin/", "");
  check(!["main", "master", remoteDefault].includes(branch ?? false), "Critical work needs a worktree or feature branch, not " + branch);
}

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
  if (c.mode==="critical") for (const task of c.tasks) check(!task.unchecked,"Reopen unchecked task "+task.id+" for critical review");
  for (const a of c.criteria) if (a.check) check(a.result?.status==="passed","Verify criterion "+a.id+" before review");
  for (const d of c.decisions??[]) check(d.status!=="open","Open decision "+d.id);
  for (const finding of c.challenges??[]) check(find(c,finding.task).lastCheck==="passed","Regression check required for "+finding.task);
}

function reference(value,local=false) {
  const [id,key,...extra]=line(value,"reference").split("/");
  check(!extra.length && (!local || key),"Expected change/key");
  slug(id);
  if (key!==undefined) slug(key);
  return value;
}

function links(root,c) {
  return dependencies(c,id=>existsSync(location(root,id))?loadChange(root,id):null);
}

function readyInputs(root,c,key) {
  const inputs=links(root,c);
  for (const [id,info] of inputs) {
    if (!key || key===id) check(!info.waits.length,id+": "+info.waits.join(", "));
  }
  return inputs.get(key);
}

const codePaths=["--",".",":(exclude).ultraflow/changes",":(exclude).ultraflow/local"];
function revision(root) {
  const head=git(root,"rev-parse","--verify","-q","HEAD");
  if (!head) return undefined;
  return git(root,"status","--porcelain","--untracked-files=normal",...codePaths)===""?head:null;
}
function staleProofs(root,c) {
  const runs=c.criteria.filter(a=>a.result?.status==="passed");
  const stale=new Set();
  if (!runs.length || c.archived) return stale;
  const head=revision(root);
  for (const {id,result} of runs) {
    if (head!==result.commit && (!head || !result.commit || git(root,"diff","--quiet",result.commit,head,...codePaths)!=="")) stale.add(id);
  }
  return stale;
}
function invalidate(c) {
  delete c.review; delete c.reviewedCommit; delete c.branchReview; delete c.counterexamples;
  for (const a of c.criteria) delete a.result;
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
  check(Array.isArray(c.decisions??[]) && Array.isArray(c.challenges??[]),"Invalid decisions or challenges");
  if (c.challengeRequired!==undefined) check(c.challengeRequired===true,"Invalid review policy");
  const named=new Set();
  for (const d of c.decisions??[]) {
    check(!named.has(slug(d.id)) && ["accepted","open","deferred","superseded"].includes(d.status),"Invalid decision");
    line(d.note,"decision");
    named.add(d.id);
  }
  for (const f of c.challenges??[]) {
    line(f.note,"counterexample");
    find(c,slug(f.task));
  }
  if (c.counterexamples!==undefined) line(c.counterexamples,"counterexample review");
  for (const a of c.criteria) {
    line(a.text, "criterion");
    validateCriterion(a,line);
    check(!criteria.has(slug(a.id)), "Duplicate criterion");
    criteria.add(a.id);
  }
  // Dependencies must precede their dependents. This also excludes cycles.
  const seen = new Map();
  for (const t of c.tasks) {
    check(!seen.has(slug(t.id)), "Duplicate task");
    line(t.title, "title");
    line(t.check, "check");
    check(Array.isArray(t.needs??[]) && Array.isArray(t.decisions??[]),"Invalid dependencies");
    if (t.inputVersion!==undefined) check(/^[a-f0-9]{64}$/.test(t.inputVersion),"Invalid input version");
    if (t.units!==undefined) check(Number.isInteger(t.units) && t.units>=1 && t.units<=1000,"Invalid --units");
    if (t.escalation!==undefined) line(t.escalation,"escalation");
    if (t.failures!==undefined) check(Number.isSafeInteger(t.failures) && t.failures>=0,"Invalid failure count");
    check([undefined,"normal",...COMPLEXITIES,"high"].includes(t.complexity),"Use --complexity "+COMPLEXITIES.join(", "));
    check([undefined,...FAILURE_COSTS].includes(t.failureCost),"Use --failure-cost "+FAILURE_COSTS.join(", "));
    for (const dep of t.needs??[]) check(reference(dep).split("/")[0]!==id,"Use --after within a change");
    for (const d of t.decisions??[]) reference(d,true);
    if (t.unchecked !== undefined) line(t.unchecked, "unchecked reason");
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
      for (const ref of t.refs) check(/^(?!\.).+\.md$/i.test(writePath(ref)),"Use --ref docs/...md");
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
  if (c.approved !== undefined) line(c.approved, "approval");
  if (c.review !== undefined) { complete(c); line(c.review, "review"); }
  if (c.review && c.mode==="critical" && c.challengeRequired)
    check(c.approved && c.branchReview && c.counterexamples,"Missing critical review evidence");
  if (c.downgrade !== undefined) line(c.downgrade,"downgrade reason");
  if (c.reviewedCommit !== undefined) check(c.review && COMMIT.test(c.reviewedCommit), "Invalid reviewed commit");
  if (c.branchReview !== undefined) { check(c.review, "Missing review"); line(c.branchReview, "branch review"); }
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
  const p=profile(root);
  const table=loadModels().routing;
  const inputs=links(root,c);
  const waitingTasks=Object.fromEntries([...inputs].filter(([,info])=>info.waits.length).map(([id,info])=>[id,info.waits]));
  const routes=Object.fromEntries(c.tasks.map(t=>[t.id,routing(t,p,table)]));
  const waiting = waitingFor(c,root);
  const done = new Set(c.tasks.filter(t => t.state === "done").map(t => t.id));
  const mapped = new Set(c.tasks.flatMap(t => t.covers));
  const unmapped = c.criteria.filter(a => !mapped.has(a.id)).map(a => a.id);
  const ready = waiting.length || unmapped.length ? [] : c.tasks.filter(t => t.state === "todo" && !Object.hasOwn(waitingTasks,t.id) && t.after.every(id => done.has(id))).map(t => t.id);
  const active = c.tasks.filter(t => t.state === "active").map(t => t.id);
  const blocked = c.tasks.filter(t => t.state === "blocked").map(t => t.id);
  const stalled=Object.keys(waitingTasks);
  const results=acceptance(c,stalled,staleProofs(root,c));
  const pendingVerification=results.some((r,i)=>c.criteria[i].check && !["verified","reviewed"].includes(r.stage));
  const stage = c.archived ? "Archived" : waiting.length || (stalled.length && !active.length && !ready.length) ? "Waiting" :
    c.review && !pendingVerification ? "Reviewed" : !c.tasks.length || unmapped.length ? "Planning" :
    done.size===c.tasks.length && pendingVerification ? "Verifying" :
    done.size === c.tasks.length ? "Review" : active.length ? "In progress" : ready.length ? "Ready" : "Blocked";
  const {selected:nextBatch,deferred,priority} = schedule(c.tasks,ready,jobs??p.jobs,p.capacity);
  return { id:c.id, title:c.title, mode:c.mode, milestone:c.milestone, waitingFor:waiting, stage, done:done.size, total:c.tasks.length, active, ready, blocked, unmapped, nextBatch, deferred, priority,
    waitingTasks, routes, acceptance:results, capacity:p.capacity, openDecisions:(c.decisions??[]).filter(d=>d.status==="open").map(d=>d.id) };
}

function transition(root, c, action, key, v) {
  check(!c.archived, "Archived change is immutable");
  const title = () => line(v.title, "--title");
  const evidence = () => line(v.evidence, "--evidence");
  const scope = () => ({
    ...(v.units!==undefined?{units:Number(v.units)}:{}),
    ...(v.cost!==undefined?{cost:Number(v.cost)}:{}),
    inputs:[...new Set(v.input.map(writePath))], refs:[...new Set(v.ref.map(writePath))],
    files:[...new Set(v.file.map(writePath))], resources:[...new Set(v.resource.map(slug))]});
  // A changed record needs a new review. A changed plan also needs a new approval.
  const unreview = () => invalidate(c);
  const replan = () => { unreview(); delete c.approved; };
  let note;
  switch (action) {
    case "new": note = c.downgrade; break;
    case "criterion":
      c.criteria.push({id:slug(key), text:title(),check:v.check,...(v.cases!==undefined?{cases:Number(v.cases)}:{})});
      replan();
      break;
    case "contract": {
      const criterion=c.criteria.find(a=>a.id===key);
      check(criterion,"Unknown criterion "+key);
      criterion.check=line(v.check,"--check");
      if (v.cases!==undefined) criterion.cases=Number(v.cases);
      replan();
      break;
    }
    case "task": {
      const task={id:slug(key), title:title(), check:line(v.check,"--check"), after:v.after, covers:v.covers, ...scope(), state:"todo",
        needs:[...new Set(v.needs)],decisions:[...new Set(v.decision)],complexity:v.complexity,failureCost:v["failure-cost"]};
      c.tasks.push(task);
      for (const dep of task.needs) {
        const [owner,item]=reference(dep).split("/");
        check(owner!==c.id,"Use --after within a change");
        const source=loadChange(root,owner);
        if (item) find(source,item);
      }
      for (const dep of task.decisions) {
        const [owner,item]=reference(dep,true).split("/");
        const source=owner===c.id?c:loadChange(root,owner);
        check(source.decisions?.some(d=>d.id===item),"Unknown decision "+dep);
      }
      replan();
      validate(c,c.id);
      links(root,c);
      const p=profile(root);
      check((task.units??1)<=p.capacity,"Task exceeds project capacity");
      if (risk(p,task.title,task.files) || (c.downgrade && addsRisk(c.title,task.title,task.files))) c.mode="critical";
      break;
    }
    case "scope": {
      const task = find(c,key);
      check(["todo","blocked"].includes(task.state), "Only change scope on pending or blocked tasks");
      check(v.file.length || v.check !== undefined, "Declare at least one --file path, or a new --check");
      if (v.file.length) {
        Object.assign(task,scope());
        const p=profile(root);
        check((task.units??1)<=p.capacity,"Task exceeds project capacity");
        if (risk(p,task.title,task.files) || (c.downgrade && addsRisk(c.title,task.title,task.files))) c.mode="critical";
        replan();
      }
      else check(!(v.input.length || v.ref.length || v.resource.length || v.cost !== undefined || v.units!==undefined), "Declare --file with the rest of the scope");
      if (v.check !== undefined) {
        task.check = note = line(v.check,"--check");
        // A failure stays until a check passes, or correcting the text would waive it.
        if (task.lastCheck === "passed") delete task.lastCheck;
        replan();
      }
      break;
    }
    case "decision": {
      note=line(v.note,"--note");
      if (key) {
        const decision={id:slug(key),status:line(v.status,"--status"),note};
        const list=c.decisions??=[];
        const prior=list.find(d=>d.id===key);
        if (prior) Object.assign(prior,decision);
        else list.push(decision);
        replan();
      } else unreview();
      break;
    }
    case "challenge": {
      const task=find(c,v.regression);
      check(task.state==="todo","Add or reopen a regression task before recording the counterexample");
      note=line(v.note,"--note");
      (c.challenges??=[]).push({task:task.id,note});
      replan();
      break;
    }
    case "escalate": {
      const task=find(c,key);
      check(["todo","blocked"].includes(task.state),"Stop the worker and block or reopen the task first");
      task.escalation=note=line(v.note,"--note");
      break;
    }
    case "approve":
      covered(c);
      check(!c.decisions?.some(d=>d.status==="open"),"Resolve open decisions before approval");
      c.approved = note = line(v.note,"--note (who approved the plan)");
      break;
    case "review": {
      complete(c);
      readyInputs(root,c);
      check(!staleProofs(root,c).size,"Stale acceptance evidence. Verify again");
      if (c.mode === "critical") {
        check(c.approved, "Critical work needs an approved plan before review: change approve ID --note WHO");
        check(v["branch-review"] !== undefined, "Critical work needs --branch-review with the independent reviewer's verdict");
        c.branchReview = line(v["branch-review"],"--branch-review");
        if (c.challengeRequired) check(v.counterexamples,"Critical work needs --counterexamples with independent review evidence");
      }
      if (v.counterexamples!==undefined) c.counterexamples=line(v.counterexamples,"--counterexamples");
      const head = git(root,"rev-parse","--verify","-q","HEAD");
      if (head) {
        const dirty = git(root,"status","--porcelain","--untracked-files=normal",...codePaths);
        check(dirty === "", "Commit the work before recording its review. Uncommitted: " +
          (dirty?.split("\n").slice(0,5).map(entry => entry.trim().replace(/^\S+\s+/,"")).join(", ") ?? "git status failed"));
        c.reviewedCommit = head;
      }
      c.review = note = evidence();
      break;
    }
    case "archive":
      check(c.review, "Review required");
      readyInputs(root,c);
      check(!staleProofs(root,c).size,"Stale acceptance evidence");
      c.archived = note = line(v.note,"--note (canonical spec and release reference)");
      break;
    case "start": {
      covered(c);
      const task = find(c,key);
      check(["todo","blocked"].includes(task.state), "Task already started or done");
      const p=profile(root);
      const used=c.tasks.reduce((n,t)=>n+(t.state==="active"?(t.units??1):0),0);
      check(used+(task.units??1)<=p.capacity,"Project capacity exceeded");
      task.inputVersion=readyInputs(root,c,key).version;
      if (c.mode === "critical") {
        check(c.approved, "Critical work needs an approved plan. Show it to the user, then: change approve ID --note WHO");
        onFeatureBranch(root);
      }
      // Code may change from here on, so an earlier pass no longer counts.
      if (task.lastCheck === "passed") delete task.lastCheck;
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
      if (action === "done") {
        readyInputs(root,c,key);
        task.revision=randomUUID();
        task.evidence = note = evidence();
        delete task.unchecked;
        // validate() refuses a failed or unfinished check. This refuses a check that never ran.
        if (task.lastCheck === undefined) {
          const critical = c.mode === "critical";
          check(!critical || v.unchecked === undefined, "Critical work takes no unchecked task");
          check(v.unchecked !== undefined, "Done needs a passing check: check ID TASK -- command" + (critical ? "" : ", or --unchecked WHY"));
          task.unchecked = line(v.unchecked,"--unchecked");
        }
      } else task.reason = note = line(v.note,"--note");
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
        delete t.inputVersion;
        delete t.revision;
        delete t.startedAt;
        delete t.unchecked;
      }
      unreview();
      break;
    }
    default: throw Error("Unknown change action");
  }
  c.events.push({ at:new Date().toISOString(), action, key, note,
    ...(action==="decision" && key?{status:v.status}:{}),...(action==="challenge"?{key:v.regression}:{}) });
}

function create(root,id,{title,mode,reason,milestone,requires=[]}) {
  const asked=mode;
  mode??="standard";
  const c={schema:1,id,title:line(title,"title"),mode,criteria:[],tasks:[],events:[]};
  check(["standard","critical"].includes(c.mode),"Invalid change mode");
  // Project risk rules force critical. A built-in keyword only suggests it.
  const found=discover(root,{text:c.title});
  const suggested=found.mode==="critical" && found.advisory;
  if (reason !== undefined) {
    check(found.mode!=="critical" || suggested,"A project risk rule makes this critical. It cannot be downgraded");
    check(suggested && c.mode==="standard","Use a reason only when keeping a suggested-critical change standard");
    c.downgrade=line(reason,"reason");
  } else if (found.mode==="critical") {
    check(!(suggested && asked==="standard"),"The title suggests critical ("+found.reasons[0]+"). Use --mode critical, or --mode standard --reason WHY");
    c.mode="critical";
  }
  c.challengeRequired=true;
  if (milestone !== undefined) c.milestone = slug(milestone);
  if (requires.length) {
    c.requires = requires;
    for (const dep of c.requires) {
      check(dep !== id && existsSync(location(root,dep)), "Prerequisite must already exist: " + dep);
      loadChange(root,dep);
    }
  }
  return c;
}

const CHANGE_FIELDS = ["title","mode","reason","milestone","requires"];
const CRITERION_FIELDS = ["id","title","check","cases"];
const TASK_LISTS = ["covers","after","files","inputs","refs","resources","needs","decisions"];
const TASK_FIELDS = ["id","title","check","cost","units","complexity","failureCost",...TASK_LISTS];

function fields(value,allowed) {
  check(value && typeof value==="object" && !Array.isArray(value),"Expected an object");
  for (const key of Object.keys(value)) check(allowed.includes(key),"Unknown field "+key);
}
function list(value,field) {
  check(value===undefined || (Array.isArray(value) && value.every(x=>typeof x==="string")),field+" must be an array of strings");
  return value ?? [];
}

// A whole plan in one call: the same transitions as the single commands, saved once or not at all.
function apply(root,id,input) {
  const text=input.replace(/^\uFEFF/,"").trim();
  check(text,"apply needs JSON on stdin");
  const doc=JSON.parse(text);
  fields(doc,[...CHANGE_FIELDS,"criteria","tasks"]);
  const file=location(root,id);
  return locked(file,()=>{
    const fresh=!existsSync(file);
    check(fresh || CHANGE_FIELDS.every(k=>doc[k]===undefined),"Set "+CHANGE_FIELDS.join(", ")+" only for a new change");
    const c=fresh ? create(root,id,{...doc,requires:list(doc.requires,"requires")}) : loadChange(root,id);
    if (fresh) transition(root,c,"new",undefined,{});
    const each=(name,run)=>{
      check(doc[name]===undefined || Array.isArray(doc[name]),name+" must be an array");
      for (const [i,entry] of (doc[name]??[]).entries()) {
        try { run(entry); validate(c,id); }
        catch (error) { throw Error(name+"["+i+"]: "+error.message); }
      }
    };
    each("criteria",a=>{
      fields(a,CRITERION_FIELDS);
      transition(root,c,"criterion",a.id,a);
    });
    each("tasks",t=>{
      fields(t,TASK_FIELDS);
      const [covers,after,file,input,ref,resource,needs,decision]=TASK_LISTS.map(k=>list(t[k],k));
      transition(root,c,"task",t.id,{title:t.title,check:t.check,cost:t.cost,units:t.units,complexity:t.complexity,
        "failure-cost":t.failureCost,covers,after,file,input,ref,resource,needs,decision});
    });
    save(root,c);
    return summary(c,root);
  },1500);
}

export function change(args, root = process.cwd(), input = () => "", meta = {}) {
  const { positionals:[action,id,key,...extra], values:v } = parseArgs({
    args, allowPositionals:true, options:{
      ...Object.fromEntries(["title","check","mode","note","evidence","milestone","reason","unchecked","branch-review","complexity","failure-cost","cases","units","status","regression","counterexamples"].map(k=>[k,{type:"string"}])),
      needs:{type:"string",multiple:true,default:[]}, decision:{type:"string",multiple:true,default:[]},
      file:{type:"string",multiple:true,default:[]}, resource:{type:"string",multiple:true,default:[]},
      input:{type:"string",multiple:true,default:[]}, ref:{type:"string",multiple:true,default:[]},
      jobs:{type:"string"}, apply:{type:"boolean"}, refill:{type:"boolean"},
      cost:{type:"string"}, budget:{type:"string"}, compact:{type:"boolean"},
      handle:{type:"string"}, base:{type:"string"},
      requires:{type:"string",multiple:true,default:[]},
      after:{type:"string",multiple:true,default:[]}, covers:{type:"string",multiple:true,default:[]}
    }
  });
  Object.assign(meta,{action,refill:v.refill});
  check(action === "new" || (v.milestone === undefined && !v.requires.length), "Set milestone and prerequisites on change new");
  check(action==="task" || !(v.needs.length || v.decision.length || v.complexity!==undefined || v["failure-cost"]!==undefined),"Use --needs, --decision, --complexity and --failure-cost with task");
  check(["criterion","contract"].includes(action) || v.cases===undefined,"Use --cases with criterion or contract");
  check(action==="new" || v.reason===undefined,"Use --reason on change new");
  check(action==="review" || v.counterexamples===undefined,"Use --counterexamples with review");
  check(action==="challenge" || v.regression===undefined,"Use --regression with challenge");
  check(action==="decision" && key || v.status===undefined,"Use --status with a named decision");
  check(["task","scope"].includes(action) || v.units===undefined,"Use --units with task or scope");
  check(["task","scope"].includes(action) || !(v.input.length || v.resource.length || v.ref.length || v.cost!==undefined),"Set inputs, cost and resources on task or scope");
  check(["task","scope","impact"].includes(action) || !v.file.length,"Use --file on task, scope or impact");
  check(!v.refill || ["done","block"].includes(action),"Use --refill with done or block");
  check(!v.apply || ["batch","recover"].includes(action),"Use --apply on batch or recover");
  check(v.jobs===undefined || action==="batch" || v.refill,"Use --jobs on batch or with --refill");
  check(v.budget===undefined || action==="brief","Use --budget with brief");
  check(!v.compact || v.refill || ["batch","status"].includes(action),"Use --compact on status, batch or refill");
  check(action==="worker" || (v.handle===undefined && v.base===undefined),"Use --handle and --base with worker");
  check(action==="done" || v.unchecked===undefined,"Use --unchecked with done");
  check(action==="review" || v["branch-review"]===undefined,"Use --branch-review with review");
  const keyed = ["worker","brief","scope","criterion","contract","task","start","done","block","reopen","escalate"].includes(action) || (action==="decision" && Boolean(key));
  check(!extra.length && Boolean(key) === keyed, "Check task or criterion ID");
  if (action === "apply") {
    check(Object.values(v).every(x=>x===undefined || x.length===0),"apply takes no options. Put them in the JSON");
    return apply(root,id,input());
  }
  if (action === "status") {
    const report=c=>{
      const state=summary(c,root);
      const workers=id?workerHints(root,c):[];
      if (!v.compact) return id?{...c,...state,workers}:state;
      const {priority,ready,deferred,routes,acceptance:results,...short}=state;
      short.verified=results.filter(a=>["verified","reviewed"].includes(a.stage)).length;
      short.criteriaCount=results.length;
      short.pendingVerification=results.filter(a=>a.check==="pending").map(a=>a.id);
      return {...short,workers,deferredCount:deferred.length,pending:c.tasks.filter(t=>t.lastCheck==="pending").map(t=>t.id)};
    };
    return id?report(loadChange(root,id)):changes(root).map(report);
  }
  const file = location(root,id);
  if (action==="worker") return locked(file,()=>worker(root,loadChange(root,id),key,v),1500);
  if (action==="brief") {
    const c=loadChange(root,id), t=find(c,key);
    return brief(c,t,v.budget,{inputs:links(root,c).get(key),route:routing(t,profile(root),loadModels().routing)});
  }
  if (action==="impact") return impact(loadChange(root,id),v.file);
  if (action==="recover") return recover(root,id,v.apply);
  if (action === "batch" || v.refill) {
    const jobs = v.jobs === undefined ? profile(root).jobs : Number(v.jobs);
    function select() {
      const c = loadChange(root,id);
      if (v.refill) {
        check(action!=="done" || !waitingFor(c,root).length,"Missing prerequisite release");
        transition(root,c,action,key,v);
        validate(c,id);
      }
      const {active,nextBatch,deferred,waitingFor:waiting,waitingTasks,unmapped,priority,routes} = summary(c,root,jobs);
      // A plan that changed during a refill must not lose the result being recorded.
      const needsApproval = Boolean(v.refill && c.mode === "critical" && !c.approved);
      const selected = needsApproval ? [] : nextBatch;
      const tasks = selected.map(id=>find(c,id));
      const applied=Boolean(v.refill || (v.apply && selected.length));
      if (applied) {
        for (const key of selected) transition(root,c,"start",key,v);
        save(root,c);
      }
      const response={id,jobs,applied,active,selected,waitingFor:waiting,waitingTasks,unmapped,
        routes:Object.fromEntries(selected.map(task=>[task,routes[task]])),...(needsApproval && {needsApproval})};
      if (v.compact) return {...response,deferredCount:deferred.length};
      return {...response,tasks,deferred,priority};
    }
    return (v.apply || v.refill) ? locked(file,select,1500) : select();
  }
  return locked(file, () => {
    const fresh = action === "new";
    if (fresh) check(!existsSync(file), "Change already exists");
    const c = fresh ? create(root,id,v) : loadChange(root,id);
    if (["start","done","review","archive"].includes(action)) {
      const waiting = waitingFor(c,root);
      check(!waiting.length, "Waiting for release of " + waiting.join(", "));
    }
    transition(root,c,action,key,v);
    save(root,c);
    return summary(c,root);
  },1500);
}

// Independent workers can finish and refill while a check runs. Keep the
// checked task, all plan definitions and all decisions in the stale check.
function checkContext(c,key) {
  const tasks = c.tasks.map(t => {
    if (t.id === key) return t;
    const {checkId,lastCheck,state,evidence,unchecked,reason,startedAt,inputVersion,failures,revision,...rest} = t;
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
    check(matchesCheck(task.check,[executable,...args]), "Run the task's declared check: " + task.check +
      " (to correct it: block the task, then change scope ID TASK --check CMD; in Git Bash write cmd //c)");
    check(!waitingFor(record,root).length, "Missing prerequisite release");
    readyInputs(root,record,key);
    task.lastCheck = "pending";
    task.checkId = randomUUID();
    save(root,record);
    return record;
  },1500);
  const {result,show} = runLogged(root,id+"."+key,executable,args);
  const passed = !result.error && result.status === 0;
  show(passed);
  const note = passed ? "passed (exit 0)" : "failed (" + (result.error?.code || result.signal || "exit " + result.status) + ")";
  locked(file, () => {
    const current = loadChange(root,id);
    readyInputs(root,current,key);
    check(checkContext(c,key) === checkContext(current,key), "Plan changed during check. Run again");
    const task = find(current,key);
    delete task.checkId;
    task.lastCheck = passed ? "passed" : "failed";
    task.failures=passed?0:(task.failures??0)+1;
    current.events.push({action:"check",at:new Date().toISOString(),key,note});
    save(root,current);
  },1500);
  check(passed, "Task check " + note);
  return note;
}

// Verification is independent of task checks. Invalidate the previous result
// before spawning, and allow distinct criteria to finish concurrently.
export function verify([id,key,separator,executable,...args],root=process.cwd()) {
  check(separator==="--" && executable,"verify ID CRITERION -- executable [args...]");
  const file=location(root,id);
  const inspect=()=>{
    const c=loadChange(root,id);
    check(!c.archived,"Archived change is immutable");
    const a=c.criteria.find(x=>x.id===key);
    check(a?.check,"Declare an acceptance check on criterion "+key);
    check(matchesCheck(a.check,[executable,...args]),"Run the criterion's declared check: "+a.check);
    covered(c);
    check(c.tasks.every(t=>t.state==="done"),"Finish all tasks before integrated verification");
    readyInputs(root,c);
    const commit=revision(root);
    check(commit!==null,"Commit project changes before integrated verification");
    return {c,a,commit};
  };
  const before=locked(file,()=>{
    const {c,a,commit}=inspect();
    delete c.review; delete c.reviewedCommit; delete c.branchReview; delete c.counterexamples;
    a.result={status:"pending",at:new Date().toISOString(),run:randomUUID(),commit};
    save(root,c);
    return a;
  },1500);
  const result=executeAcceptance(before,root,[executable,...args],id+"."+key+".verify");
  const record=locked(file,()=>{
    const {c,a,commit}=inspect();
    check(a.result?.run===before.result.run && commit===before.result.commit,"Verification changed. Run again");
    Object.assign(a.result,result,{at:new Date().toISOString()});
    c.events.push({action:"verify",key,at:a.result.at,note:result.status});
    save(root,c);
    return a.result;
  },1500);
  check(result.status==="passed","Acceptance failed: "+(result.error??"exit "+result.exit));
  return record;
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
      pending:saved.tasks.filter(t=>t.lastCheck==="pending").map(t=>t.id),
      pendingVerification:saved.criteria.filter(a=>a.result?.status==="pending").map(a=>a.id),applied:apply};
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
