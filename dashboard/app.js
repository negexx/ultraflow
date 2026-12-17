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
const names = ["Queue","Graph","Plans","Decisions","Docs","GitHub"];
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
indexProject();
let view = location.hash==="#graph" || graphScope ? "Graph" : "Queue", filter = "", selected = (active.find(c=>c.active.length) || active[0] || changes[0])?.id;

function describe(e) {
  const change = selectedChange(e.id);
  const target = change.tasks.find(t=>t.id===e.key)?.title || change.criteria.find(a=>a.id===e.key)?.text || change.title;
  const verb = {scope:"Scoped",new:"Opened",start:"Started",done:"Completed",task:"Planned",criterion:"Defined",block:"Blocked",reopen:"Reopened",review:"Reviewed",check:"Checked",archive:"Archived"};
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
function detail(c){
  const failed = c.tasks.filter(t=>t.lastCheck==="failed");
  const blocked = c.tasks.filter(t=>t.state==="blocked");
  const current = c.tasks.find(t=>t.id===(c.active[0]||c.nextBatch[0]));
  const [status,reason] = c.waitingFor.length ? ["Waiting for release",c.waitingFor.join(", ")] :
    c.unmapped.length ? ["Missing coverage",c.unmapped.join(", ")] :
    failed.length ? ["Check failed",failed[0].title] :
    blocked.length ? [blocked.length+" blocked",blocked[0].reason] :
    current ? [c.active.length?"In progress":"Next task",current.title] :
    c.archived ? ["Archived",c.archived] : c.review ? ["Reviewed","Ready for delivery"] :
    c.total ? ["Review pending","Verify integrated behavior"] : ["Planning","Define the first task"];
  const head = '<div class="flex">'+label(c.milestone || "Change plan")+tag(c.mode)+'</div><h1>'+esc(c.title)+'</h1><p>'+esc(c.id)+' · '+c.criteria.length+(c.criteria.length===1?" acceptance criterion · ":" acceptance criteria · ")+esc(c.stage)+'</p>';
  const score = '<div class="score"><div>'+label("Tasks done")+'<b>'+c.done+'/'+c.total+'</b></div><div class="message">'+label(status)+esc(reason)+'</div></div>';
  const steps = c.tasks.map((t,i)=>{
    const state = t.state==="active" && t.lastCheck==="pending" ? "Checking" : t.lastCheck==="failed"?"failed":t.state;
    const pending = t.after.filter(dep=>c.tasks.find(x=>x.id===dep)?.state!=="done");
    const waits = [...c.waitingFor,...pending];
    const hint = t.reason || t.evidence || c.deferred.find(d=>d.id===t.id)?.reason || (waits.length ? "Waiting for "+waits.join(", ") : t.check);
    const badge = state==="todo" ? (c.nextBatch.includes(t.id)?"Next":c.ready.includes(t.id)?"Deferred":"Pending") : state;
    const alert = ["blocked","failed"].includes(state)?'<span class="alert">Inspect '+(state==="failed"?"check":"blocker")+' →</span>':"";
    return button('data-task="'+i+'"','<span class="stepnum">'+pad(i+1)+'</span><span class="box"><span class="flex"><strong>'+esc(t.title)+'</strong>'+tag(badge)+'</span><small>'+elapsed(t)+esc(hint)+'</small>'+alert+'</span>',"task "+state);
  }).join("");
  const prereqs = (c.requires || []).map(id=>selectedChange(id)?changeList([selectedChange(id)]):empty("Missing record · "+id)).join("");
  const links = github?.links?.[c.id];
  const refs = [links?.issue,links?.pr].filter(Boolean).map(url=>external(url,row(url.includes("/pull/")?"Pull request":"Issue",url,"↗"))).join("");
  const criteria = c.criteria.map(a=>{
    const tasks = c.tasks.filter(t=>t.covers.includes(a.id));
    return '<div class="row">'+row(a.text,a.id+" → "+(tasks.map(t=>t.id).join(", ")||"Unmapped"),tag(tasks.filter(t=>t.state==="done").length+"/"+tasks.length))+'</div>';
  }).join("");
  return head+score+(prereqs?section("Prerequisites",prereqs):"")+
    '<div class="flex">'+label("Execution plan")+button('data-scope="'+esc(c.id)+'"',"Graph →","link")+button("data-history","Full history ↗","link")+'</div><div class="steps">'+(steps||empty("No tasks yet."))+'</div>'+
    section("Acceptance criteria",criteria||empty("No criteria yet."))+(c.review?section("Review","<pre>"+esc(c.review)+"</pre>"):"")+refs;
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
  $("nav").innerHTML=names.map((name,i)=>button('data-view="'+name+'" '+(view===name&&!q?'aria-current="page"':''),'<b>'+pad(i+1)+'</b>'+name,'nav-item')).join("");
  let body;
  if(q) body=section("Changes",changeList(changes.filter(x=>matches(x,q))))+section("Documents",docsList(docs.filter(x=>matches(x,q))))+(github?remote(q):"");
  else if(view==="Plans") body=section("All changes",changeList(changes))+section("Plans and specifications",docsList(docs.filter(x=>["Plan","Spec"].includes(x.kind)||x.path==="docs/roadmap.md")));
  else if(view==="Decisions") body=section("Architecture records",docsList(decisions))+section("Decision log",timeline(events.filter(e=>e.action==="decision")));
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
  const b=e.target.closest("button,.vertex");
  if(!b) return;
  const d=b.dataset;
  if(d.node!==undefined) return inspect(+d.node);
  if(d.zoom) return zoom(d.zoom);
  if(d.detail!==undefined) return taskDetails(+d.detail,graphScope);
  if(d.scope!==undefined) { graphScope=d.scope; view="Graph"; draw(); $("#scope").focus(); return; }
  if(d.view==="Graph" && view!=="Graph") graphScope="";
  if(d.view || d.id) {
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
      const current=$('[aria-pressed="true"]');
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
    $("select").focus({preventScroll:true});
  }
});
$("input").oninput=draw;
document.addEventListener("keydown",e=>{
  if(e.key==="/"&&!$("dialog").open&&e.target!==$("input")){ e.preventDefault(); $("input").focus(); }
});
