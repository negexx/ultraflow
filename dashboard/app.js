"use strict";
const $ = selector => document.querySelector(selector);
let changes, docs, github, active, decisions, events;
function indexProject(){
  ({changes, docs, github} = project);
  active = changes.filter(c=>!c.archived);
  decisions = docs.filter(d=>d.kind==="ADR");
  events = changes.flatMap(c=>c.events.map(e=>({...e,id:c.id}))).sort((a,b)=>b.at.localeCompare(a.at));
  $("header time").textContent=date(project.generated)+" · "+time(project.generated);
}
const names = ["Graph","Queue","Plans","Decisions","Docs","GitHub"];
const symbols={
  moon:"M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z",
  sun:"M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  commit:"M1 12h6m10 0h6M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
  merge:"M6 3a2.5 2.5 0 1 0 .1 0M6 16a2.5 2.5 0 1 0 .1 0M18 16a2.5 2.5 0 1 0 .1 0M6 8v8M6 8c0 5 12 3 12 8",
  copy:"M9 8h11v13H9zM15 5V3H4v13h2",
  minus:"M5 12h14",plus:"M5 12h14M12 5v14",
  fit:"M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M9 12h6",
  close:"m6 6 12 12M6 18 18 6",
  panel:"M3 5h18v14H3zM14 5v14",
  path:"M4 5h16M4 19h16M4 12h16M9 9v6m6-6v6",
  clock:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2",
  Graph:"M6 3a3 3 0 1 0 .1 0 M18 3a3 3 0 1 0 .1 0 M6 16a3 3 0 1 0 .1 0 M6 9v7 M18 9q0 4-6 4t-6 3",
  Queue:"M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1",
  Plans:"M4 4h16v16H4zM4 9h16M9 9v11",
  Decisions:"M12 2l10 10-10 10L2 12zM8.5 12l2.5 2.5 5-5",
  Docs:"M4 3h11l5 5v13H4zM14 3v6h6M8 13h8M8 17h5",
  GitHub:"M9 21v-3c-3.5 1-4-1-5-2M15 21v-3c0-1-.4-1.6-1-2 4-.5 7-2 7-7 0-1-.4-2.2-1.4-3 .3-1 .4-2.5-.1-3.5-1.6 0-3 .7-4.1 1.5a15 15 0 0 0-6.8 0C7.5 3.2 6.1 2.5 4.5 2.5 4 3.5 4.1 5 4.4 6 3.4 6.8 3 8 3 9c0 5 3 6.5 7 7-.6.4-1 1-1 2",
  branch:"M6 3v13M6 16a3 3 0 1 0 .1 0M18 3a3 3 0 1 0 .1 0M18 9q0 7-9 10",
  good:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6",
  bad:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v6M12 16v.2",
  running:"M12 3a9 9 0 1 1-9 9M9 12l3 3 5-6",
  idle:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
  next:"M9 5l7 7-7 7"
};
const icon=name=>'<svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="'+symbols[name]+'"/></svg>';
const esc = s => String(s ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const pad = n => String(n).padStart(2,"0");
const time = s => new Date(s).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});
const date = s => new Date(s).toLocaleDateString("en-GB",{month:"short",day:"numeric"});
const stamp = s => new Date(s).toDateString()===new Date(project.generated).toDateString() ? time(s) : date(s);
const empty = text => '<div class="empty">'+esc(text)+'</div>';
const label = text => '<span class="label">'+esc(text)+'</span>';
const tag = text => '<span class="tag">'+esc(text)+'</span>';
const row = (title,sub,end="") => '<span><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></span>'+end;
const button = (attrs,body,cls="row") => '<button class="'+cls+'" '+attrs+'>'+body+'</button>';
const jump = (view,text) => button('data-view="'+view+'"',esc(text)+" ↗","link");
const section = (name,body,view) => '<section><div class="flex">'+label(name)+(view?jump(view,"All"):"")+'</div>'+body+'</section>';
const docsList = list => list.map(d=>button('data-doc="'+docs.indexOf(d)+'"',row(d.title,d.status || d.path,"↗"))).join("") || empty("No documents here yet.");
const external = (url,body) => /^https:\/\/github\.com\/[a-z0-9._/-]+$/i.test(url)
  ? '<a target="_blank" rel="noopener noreferrer" class="row" href="'+esc(url)+'">'+body+'</a>' : "";
const selectedChange = id => changes.find(c=>c.id===id);
function theme(dark) {
  document.documentElement.dataset.theme=dark?"dark":"light";
  $("#theme").setAttribute("aria-pressed",dark);
  $("#theme").innerHTML=icon(dark?"sun":"moon");
}
if (document.documentElement) {
  let dark=false;
  try { dark=localStorage.getItem("ultraflow.theme")==="dark"; } catch {}
  theme(dark);
  $("#theme").onclick=()=>{
    theme(document.documentElement.dataset.theme!=="dark");
    try { localStorage.setItem("ultraflow.theme",document.documentElement.dataset.theme); } catch {}
  };
}
let feedbackTimer;
async function copyValue(value){
  try {
    await navigator.clipboard.writeText(value);
    $("#feedback").textContent="Copied "+value.slice(0,8);
    clearTimeout(feedbackTimer);
    feedbackTimer=setTimeout(()=>$("#feedback").textContent="",2000);
  } catch {
    show("Copy manually","Commit ID","<pre>"+esc(value)+"</pre>");
  }
}
indexProject();
let view = location.hash==="#queue"?"Queue":"Graph", filter = "", selected = (active.find(c=>c.active.length) || active[0] || changes[0])?.id;
if (!graphScope && !active.length && project.git && !location.hash) graphMode="git";

function describe(e) {
  const change = selectedChange(e.id);
  const target = change.tasks.find(t=>t.id===e.key)?.title || change.criteria.find(a=>a.id===e.key)?.text || change.title;
  const verb = {scope:"Scoped",new:"Opened",start:"Started",done:"Completed",task:"Planned",criterion:"Defined",block:"Blocked",reopen:"Reopened",review:"Reviewed",check:"Checked",archive:"Archived",verify:"Verified",challenge:"Counterexample",escalate:"Escalated",approve:"Approved",contract:"Updated check"};
  return e.action==="decision" ? e.note : (verb[e.action] || e.action)+" · "+target;
}
function timeline(list){
  return '<div class="log">'+(list.map(e=>button('data-event="'+events.indexOf(e)+'"','<time>'+esc(stamp(e.at))+'</time><span>'+esc(describe(e))+'</span>')).join("") || empty("No entries recorded."))+'</div>';
}
function changeList(list,queue=false) {
  return list.map(c=>button('data-id="'+esc(c.id)+'"'+(queue?' aria-pressed="'+(c.id===selected)+'"':""),
    row(c.title,[c.stage,c.milestone].filter(Boolean).join(" · "),'<span class="counter">'+c.done+'/'+c.total+'</span>'))).join("") || empty("No matching plans.");
}
function queue() {
  const milestones = [...new Set(changes.map(c=>c.milestone).filter(Boolean))].sort();
  const options = [["","Open changes"],["*","All changes"],["#","Archive"],...milestones.map(m=>[m,m])];
  const list = filter==="*" ? changes : filter==="#" ? changes.filter(c=>c.archived) : filter ? changes.filter(c=>c.milestone===filter) : active;
  if (!list.some(c=>c.id===selected)) selected=list[0]?.id;
  const c = selectedChange(selected);
  const totals = [["Changes",list.length],["Tasks completed",list.reduce((n,x)=>n+x.done,0)],["Blocked tasks",list.reduce((n,x)=>n+x.blocked.length,0)],["Waiting for release",list.filter(x=>x.waitingFor.length).length]];
  const menu = '<select aria-label="Filter by milestone or status">'+options.map(([id,text])=>'<option value="'+esc(id)+'" '+(id===filter?"selected":"")+'>'+esc(text)+'</option>').join("")+'</select>';
  const left = '<aside class="queue"><div class="inset"><h2>Work queue</h2>'+menu+'</div><div class="queue-list">'+(list.length?changeList(list,true):"")+'</div><div class="totals">'+label("Queue totals")+totals.map(([key,n])=>'<div class="flex"><small>'+key+'</small><b>'+n+'</b></div>').join("")+'</div></aside>';
  const history=events.filter(e=>e.id===selected);
  const related=docs.filter(d=>c && (d.path.includes("/"+c.id+".") || d.path.endsWith("-"+c.id+".md")));
  const right='<aside class="side">'+section("Decision log",timeline(history.filter(e=>e.action==="decision").slice(0,4)),"Decisions")+
    section(related.length?"Related files":"Project files",docsList((related.length?related:docs).slice(0,4)),"Docs")+
    section("Activity",timeline(history.slice(0,5)))+'</aside>';
  const center = c ? detail(c) : label("Workspace")+'<h1>No open changes</h1>'+empty("Start a change in Claude Code with /ultraflow:start or choose another queue filter.")+section("Architecture decisions",docsList(decisions),"Decisions");
  return '<div class="workspace">'+left+'<div class="detail">'+center+'</div>'+right+'</div>';
}
function decisionRows(list) {
  return list.flatMap(c=>(c.decisions||[]).map(d=>{
    const ref=c.id+"/"+d.id;
    const uses=changes.flatMap(x=>x.tasks.filter(t=>t.decisions?.includes(ref)).map(t=>x.id+"/"+t.id));
    return button('data-id="'+esc(c.id)+'"',row(d.note,ref+(uses.length?" → "+uses.join(", "):""),tag(d.status)));
  })).join("");
}
function routeLabel(c,t) {
  const route=c.routes?.[t.id];
  return [route?.model,route?.effort].filter(Boolean).join(" ");
}
function progress(c) {
  const verified=c.acceptance.filter(a=>["verified","reviewed"].includes(a.stage)).length;
  const reviewed=c.acceptance.filter(a=>a.stage==="reviewed").length;
  const counted=c.acceptance.filter(a=>a.expected);
  const total=counted.reduce((n,a)=>n+a.expected,0);
  const passed=counted.reduce((n,a)=>n+(!["stale","pending"].includes(a.check)?Math.min(a.counts?.passed||0,a.expected):0),0);
  const metrics=[["Verified",verified,c.criteria.length],["Reviewed",reviewed,c.criteria.length]];
  if (total) metrics.push(["Cases passed",passed,total]);
  return '<div class="metrics">'+metrics.map(([name,value,max])=>'<div>'+label(name)+'<strong>'+value+'/'+max+
    '</strong><progress aria-label="'+name+'" value="'+value+'" max="'+Math.max(1,max)+'"></progress></div>').join("")+'</div>';
}
function detail(c){
  const failed = c.tasks.filter(t=>t.lastCheck==="failed");
  const blocked = c.tasks.filter(t=>t.state==="blocked");
  const current = c.tasks.find(t=>t.id===(c.active[0]||c.nextBatch[0]));
  const gaps=Object.values(c.waitingTasks).flat();
  const [status,reason] = c.archived ? ["Archived",c.archived] :
    c.waitingFor.length ? ["Waiting for release",c.waitingFor.join(", ")] :
    c.unmapped.length ? ["Missing coverage",c.unmapped.join(", ")] :
    failed.length ? ["Check failed",failed[0].title] :
    blocked.length ? [blocked.length+" blocked",blocked[0].reason] :
    c.openDecisions.length ? ["Open decisions",c.openDecisions.join(", ")] :
    c.mode==="critical" && !c.approved ? ["Plan approval pending","Resolve design questions before dispatch"] :
    current ? [c.active.length?"In progress":"Next task",current.title] :
    gaps.length ? ["Waiting for inputs",gaps[0]] :
    c.stage==="Verifying" ? ["Verify acceptance","Check the integrated criteria below"] :
    c.review ? ["Reviewed","Ready for delivery"] :
    c.total ? ["Review pending","Verify integrated behavior"] : ["Planning","Define the first task"];
  const head = '<div class="flex">'+label(c.milestone || "Change plan")+tag(c.mode)+'</div><h1>'+esc(c.title)+'</h1><p>'+esc(c.id)+' · '+c.criteria.length+(c.criteria.length===1?" acceptance criterion · ":" acceptance criteria · ")+esc(c.stage)+'</p>';
  const score = '<div class="score"><div>'+label("Tasks done")+'<b>'+c.done+'/'+c.total+'</b></div><div class="message">'+label(status)+esc(reason)+'</div></div>';
  const steps = c.tasks.map((t,i)=>{
    const state = t.state==="active" && t.lastCheck==="pending" ? "Checking" : t.lastCheck==="failed"?"failed":t.state;
    const pending = t.after.filter(dep=>c.tasks.find(x=>x.id===dep)?.state!=="done");
    const waits = [...c.waitingFor,...pending];
    const info = t.reason || c.waitingTasks[t.id]?.join?.(", ") || t.evidence || c.deferred.find(d=>d.id===t.id)?.reason || (waits.length ? "Waiting for "+waits.join(", ") : t.check);
    const hint = [state!=="done" && routeLabel(c,t),info].filter(Boolean).join(" · ");
    const badge = state==="todo" ? (c.nextBatch.includes(t.id)?"Next":c.ready.includes(t.id)?"Deferred":"Pending") : state;
    const alert = ["blocked","failed"].includes(state)?'<span class="alert">Inspect '+(state==="failed"?"check":"blocker")+' →</span>':"";
    return button('data-task="'+i+'"','<span class="stepnum">'+pad(i+1)+'</span><span class="box"><span class="flex"><strong>'+esc(t.title)+'</strong>'+tag(badge)+'</span><small>'+elapsed(t)+esc(hint)+'</small>'+alert+'</span>',"task "+state);
  }).join("");
  const prereqs = (c.requires || []).map(id=>selectedChange(id)?changeList([selectedChange(id)]):empty("Missing record · "+id)).join("");
  const links = github?.links?.[c.id];
  const refs = [links?.issue,links?.pr].filter(Boolean).map(url=>external(url,row(url.includes("/pull/")?"Pull request":"Issue",url,"↗"))).join("");
  const criteria = c.criteria.map((a,i)=>{
    const tasks = c.tasks.filter(t=>t.covers.includes(a.id));
    const r=c.acceptance[i], n=r.counts;
    const lines=[a.id+" → "+(tasks.map(t=>t.id).join(", ")||"Unmapped"),a.check || "No independent acceptance check",
      n && (n.passed+"/"+a.cases+" passed · "+n.failed+" failed · "+n.skipped+" skipped"),a.result?.error,
      a.result?.commit?.slice(0,10)].filter(Boolean);
    const error=["failed","pending","stale"].includes(r.check);
    return '<div class="row criterion'+(error?" warning":"")+'">'+row(a.text,lines.join("\n"),tag(error?r.check:r.stage))+'</div>';
  }).join("");
  const register=decisionRows([c]);
  const challenges=(c.challenges||[]).map(f=>button('data-task="'+c.tasks.findIndex(t=>t.id===f.task)+'"',row(f.note,"Regression · "+f.task,"↗"))).join("");
  return head+score+progress(c)+(prereqs?section("Prerequisites",prereqs):"")+
    '<div class="flex">'+label("Execution plan")+button('data-scope="'+esc(c.id)+'"',"Graph →","link")+button("data-history","Full history ↗","link")+'</div><div class="steps">'+(steps||empty("No tasks yet."))+'</div>'+
    section("Acceptance criteria",criteria||empty("No criteria yet."))+
    (register?section("Decisions",register,"Decisions"):"")+
    (challenges||c.counterexamples?section("Counterexamples",challenges+"<pre>"+esc(c.counterexamples)+"</pre>"):"")+
    (c.review?section("Review","<pre>"+esc([c.review,c.branchReview].filter(Boolean).join("\n"))+"</pre>"):"")+refs;
}
function remote(q) {
  if (!github) return empty("Use /ultraflow:github refresh to load issues and pull requests.");
  const items = list => list.filter(x=>matches(x,q)).map(x=>external(x.url,row(x.title,"#"+x.number+" · "+(x.reviewDecision || (x.isDraft?"Draft":"GitHub")),tag(x.state)))).join("") || empty("No matching items.");
  const links = Object.entries(github.links).filter(x=>matches(x,q)).map(([id,l])=>[l.issue,l.pr].filter(Boolean).map(url=>external(url,row(id,url,"↗"))).join("")).join("");
  return section(github.repo,(github.project ? external(github.project.url,row(github.project.name,"Project "+github.project.id,"↗")):"")+links+
    '<div class="row muted">'+(github.refreshed?"Latest 100 per list · "+esc(new Date(github.refreshed).toLocaleString()):"Refresh to load repository status.")+'</div>')+section("Pull requests",items(github.pulls))+section("Issues",items(github.issues));
}
const matches = (obj,q) => JSON.stringify(obj).toLowerCase().includes(q);
function draw(){
  const q = $("input").value.trim().toLowerCase();
  $("nav").innerHTML=names.map(name=>button('data-view="'+name+'" '+(view===name&&!q?'aria-current="page"':''),icon(name)+'<span>'+name+'</span>','nav-item')).join("");
  let body;
  if(q) {
    const commits=(project.git?.commits||[]).filter(x=>matches(x,q)).map(t=>button('data-commit="'+esc(t.id)+'"',row(t.title,t.id.slice(0,8)+" · "+t.author))).join("");
    body=section("Changes",changeList(changes.filter(x=>matches(x,q))))+(commits?section("Commits",commits):"")+section("Documents",docsList(docs.filter(x=>matches(x,q))))+(github?remote(q):"");
  }
  else if(view==="Plans") body=section("All changes",changeList(changes))+section("Plans and specifications",docsList(docs.filter(x=>["Plan","Spec"].includes(x.kind)||x.path==="docs/roadmap.md")));
  else if(view==="Decisions") body=section("Decision register",decisionRows(changes)||empty("No named decisions yet."))+section("Architecture records",docsList(decisions))+section("Decision log",timeline(events.filter(e=>e.action==="decision")));
  else if(view==="Docs") body=section("Project library",docsList(docs));
  else if(view==="GitHub") body=remote("");
  $("#page").innerHTML=(!q && view==="Graph"?'<div class="map">'+graph()+'</div>':body===undefined?queue():'<div class="library"><h1>'+(q?"Search results":view)+'</h1>'+body+'</div>')+
    (project.skipped.length?empty("Skipped oversized or unreadable files · "+project.skipped.join(", ")):"");
  initGraph();
}
let opened;
function show(context,title,html,ref) {
  opened=ref;
  $("#context").textContent=context;
  $("article").innerHTML='<h2 id="heading">'+esc(title)+'</h2>'+html;
  if (!$("dialog").open) $("dialog").showModal();
  $("dialog").scrollTop=0;
}
function taskDetails(i,id=selected){
  const c=selectedChange(id), t=c.tasks[i];
  const evidence = [["State",t.state],["Remaining path cost",c.priority?.[t.id]],["Read inputs",t.inputs?.join("\n")],["References",t.refs?.join("\n")],["Deferred by",c.deferred.find(d=>d.id===t.id)?.reason],["Write scope",t.files?.join("\n")||"Undeclared · run alone"],["Exclusive resources",t.resources?.join(", ")],["Check",t.check],["Last check",t.lastCheck],["Blocker",t.reason],["Evidence",t.evidence],["Depends on",t.after.join(", ")||"None"],["Criteria",c.criteria.filter(a=>t.covers.includes(a.id)).map(a=>a.text).join("\n")]];
  evidence.push(["Suggested worker",[routeLabel(c,t),c.routes[t.id]?.reason].filter(Boolean).join(" · ")],
    ["Capacity",(t.units??1)+" of "+c.capacity],["External dependencies",t.needs?.join("\n")],
    ["Decisions",t.decisions?.join("\n")],["Waiting for",c.waitingTasks[t.id]?.join?.("\n")]);
  show(c.id+" / "+t.id,t.title,evidence.filter(([,v])=>v).map(([k,v])=>"<h3>"+k+"</h3><pre>"+esc(v)+"</pre>").join(""),{task:t.id,id});
}
function showDoc(doc) {
  show(doc.path,doc.title,"<pre>"+esc(doc.body.replace(/^# .+\r?\n/,""))+"</pre>",{path:doc.path});
}
function history(list,title) {
  show(list[0]?.id || "Activity",title,list.map(e=>'<div class="row">'+row(describe(e),[new Date(e.at).toLocaleString(),e.action==="decision"?"":e.note].filter(Boolean).join(" · "))+'</div>').join(""),{list,title});
}
document.title=project.name+" · Ultraflow";
$("#repo").textContent=project.name;
$("#close").onclick=()=>$("dialog").close();
document.addEventListener("click",e=>{
  const b=e.target.closest("button,[data-point]");
  if(!b) return;
  const d=b.dataset;
  if(d.copy) return copyValue(d.copy);
  if(d.zoom) return zoomMap(d.zoom);
  if(d.collapse!==undefined) return closeInline();
  if(d.point!==undefined) return inspect(+d.point,true,true,true);
  if(d.issue!==undefined) {
    const list=graphData.issues;
    const current=list.findIndex(n=>n.item.id===currentGraph.id);
    return inspect(list[(current+1)%list.length].i,true,true);
  }
  if(d.node!==undefined) {
    if ($("dialog").open) $("dialog").close();
    return inspect(+d.node,true,true);
  }
  if(d.trace!==undefined) {
    currentGraph.trace=!currentGraph.trace;
    b.setAttribute("aria-pressed",currentGraph.trace);
    highlight(graphData.nodes.find(n=>n.item.id===currentGraph.id));
    return;
  }
  if(d.detail!==undefined) return taskDetails(+d.detail,graphScope);
  if(d.scope!==undefined || d.mode || d.commit) {
    if ($("dialog").open) $("dialog").close();
    if (d.scope!==undefined) graphScope=d.scope;
    graphMode=d.commit?"git":d.mode || "tasks";
    view="Graph";
    $("input").value="";
    draw();
    if (d.commit) inspect(graphData.nodes.find(n=>n.item.id===d.commit).i,true,true);
    else if (d.mode) $('[data-mode="'+d.mode+'"]').focus({preventScroll:true});
    else $("#scope")?.focus();
    return;
  }
  if(d.view || d.id) {
    if (d.view==="Graph" && view==="Queue" && selected) { graphScope=selected; graphMode="tasks"; }
    const keep = d.id && b.hasAttribute("aria-pressed");
    const scroll = $(".queue-list")?.scrollLeft || 0;
    if(d.id) {
      selected=d.id;
      if(!keep) filter=selectedChange(selected).archived?"#":"";
    }
    view=d.view||"Queue";
    $("input").value="";
    draw();
    if(keep) $(".queue-list").scrollLeft=scroll;
    if(d.id) {
      const current=$('.queue [aria-pressed="true"]');
      current?.focus({preventScroll:true});
      if(!keep) current?.scrollIntoView({block:"nearest",inline:"nearest"});
    } else $('[aria-current="page"]')?.focus({preventScroll:true});
    window.scrollTo(0,0);
  } else if(d.doc!==undefined){
    const doc=docs[+d.doc];
    showDoc(doc);
  } else if(d.task!==undefined) taskDetails(+d.task);
  else if(d.event!==undefined) history([events[+d.event]],"Activity");
  else if(d.history!==undefined) history(events.filter(x=>x.id===selected),"Change history");
});
document.addEventListener("change",e=>{
  if(e.target.matches("#scope")){
    graphScope=e.target.value;
    draw();
    $("#scope").focus({preventScroll:true});
  } else if(e.target.matches(".queue select")){
    filter=e.target.value;
    draw();
    $(".queue select").focus({preventScroll:true});
  }
});
$("input").oninput=draw;
document.addEventListener("keydown",e=>{
  if(e.key==="Escape" && $(".inline-open") && !$("dialog").open && !$("input").value) closeInline();
  if(e.key==="Escape" && !$("dialog").open && $("input").value) { $("input").value=""; draw(); $("input").focus(); }
  if(e.key==="/"&&!$("dialog").open&&e.target!==$("input")){ e.preventDefault(); $("input").focus(); }
});
