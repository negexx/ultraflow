// The same conservative selection drives the dashboard, preview and atomic claim.
export const DEFAULT_JOBS = 3;

export function writePath(value) {
  const path = typeof value === "string" ? value.replaceAll("\\","/").normalize("NFC") : "";
  if (path.length > 500 || /[\0-\x1f:*?"<>|\[\]]/.test(path) ||
      path.split("/").some(part => !part || /[. ]$/.test(part) || /^\.(?:git|ultraflow)$/i.test(part))) {
    throw Error("Use a literal project-relative file or directory path");
  }
  return path;
}

// Sorted paths with a trailing slash make a directory and its descendants adjacent.
// A cache belongs to one scheduling pass, so a later scope edit cannot reuse stale paths.
function paths(task,cache) {
  if (!cache.has(task.files)) {
    const list=task.files.map(file=>({file,key:writePath(file).toLowerCase()+"/"}));
    cache.set(task.files,list.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0));
  }
  return cache.get(task.files);
}

export function conflict(a,b,cache=new Map()) {
  if (!a.files?.length || !b.files?.length) return "undeclared files";
  const shared = a.resources?.find(key => b.resources?.includes(key));
  if (shared) return "resource " + shared;
  return intersection(a,b,cache) || (a.inputs?.length && intersection({files:a.inputs},b,cache)) ||
    (b.inputs?.length && intersection(a,{files:b.inputs},cache)) || null;
}

function intersection(a,b,cache) {
  const left=paths(a,cache), right=paths(b,cache);
  let i=0, j=0;
  while (i<left.length && j<right.length) {
    const x=left[i], y=right[j];
    if (x.key.startsWith(y.key) || y.key.startsWith(x.key)) return "overlapping paths " + x.file + " / " + y.file;
    if (x.key<y.key) i++;
    else j++;
  }
  return null;
}

// Records are topologically ordered. Count remaining work on the longest
// downstream path, including the task itself. A join counts once per path.
export function priorities(tasks) {
  const scores = new Map(tasks.map(t=>[t.id,0]));
  for (let i=tasks.length-1;i>=0;i--) {
    const task=tasks[i];
    if (task.state==="done") { scores.set(task.id,0); continue; }
    const score=scores.get(task.id)+(task.cost ?? 1);
    scores.set(task.id,score);
    for (const id of task.after) scores.set(id,Math.max(scores.get(id),score));
  }
  return Object.fromEntries(scores);
}

export function schedule(tasks,ready,jobs=DEFAULT_JOBS,capacity=Infinity) {
  if (!Number.isInteger(jobs) || jobs < 1 || jobs > 16) throw Error("--jobs must be an integer from 1 to 16");
  const cache=new Map();
  const overlaps=(a,b)=>conflict(a,b,cache);
  const active = tasks.filter(t => t.state === "active");
  const ids = new Set(ready);
  const candidates = tasks.filter(t => ids.has(t.id));
  const free = candidates.filter(t => !active.some(a => overlaps(a,t)));
  const slots = Math.max(0,jobs-active.length);
  let available=capacity-active.reduce((sum,t)=>sum+(t.units??1),0);
  const picked = [];
  const priority=priorities(tasks);
  if (slots && free.length > 1) {
    // Defer broad scopes that would crowd out independent work. Bound the cost for large plans.
    const weights = new Map(free.map(t => [t,!t.files?.length ? Infinity :
      free.length > 96 ? t.files.length : free.filter(x=>x!==t && overlaps(x,t)).length]));
    free.sort((a,b)=>priority[b.id]-priority[a.id] || weights.get(a)-weights.get(b));
  }
  for (const task of free) {
    if (picked.length >= slots) break;
    if ((task.units??1)<=available && !picked.some(other => overlaps(task,other))) {
      picked.push(task);
      available-=task.units??1;
    }
  }
  const selected = picked.map(t=>t.id);
  const reserved = [...active,...picked];
  const deferred = candidates.filter(t => !picked.includes(t)).map(t => {
    const other = reserved.find(a => overlaps(a,t));
    return {id:t.id, reason:other ? other.id + " · " + overlaps(other,t) : (t.units??1)>available?"capacity limit":"worker limit"};
  });
  return {jobs,priority,active:active.map(t=>t.id),selected,deferred};
}
