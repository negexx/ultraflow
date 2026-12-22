// A lane belongs to an edge until its destination row. At a join the
// leftmost arriving lane continues, and spare lanes are reused for forks.
function layout(items,ordered=false) {
  const nodes=items.map((item,i)=>({item,i,parents:[],children:[],rank:0}));
  const index=new Map(nodes.map(n=>[n.item.id,n]));
  for (const n of nodes) {
    for (const id of new Set(n.item.after||[])) {
      if (!index.has(id)) {
        const missing={item:{id,title:id,state:"Missing"},i:nodes.length,parents:[],children:[],rank:0};
        nodes.push(missing);
        index.set(id,missing);
      }
      const parent=index.get(id);
      n.parents.push(parent);
      parent.children.push(n);
    }
    n.remaining=n.parents.length;
  }
  const queue=nodes.filter(n=>!n.remaining);
  for (const n of queue) for (const child of n.children) {
    child.rank=Math.max(child.rank,n.rank+1);
    if (!--child.remaining) queue.push(child);
  }
  if (queue.length!==nodes.length) return null;
  const rows=ordered?nodes:queue, lanes=[], edges=[];
  function vacant() {
    const i=lanes.indexOf(null);
    return i<0?lanes.length:i;
  }
  rows.forEach((n,row)=>{
    n.row=row;
    const arriving=n.incoming||[];
    n.lane=arriving.length?Math.min(...arriving):vacant();
    for (const lane of arriving) lanes[lane]=null;
    lanes[n.lane]=null;
    if (ordered) n.children.sort((a,b)=>n.item.parents.indexOf(a.item.id)-n.item.parents.indexOf(b.item.id));
    n.children.forEach((to,i)=>{
      const lane=i?vacant():n.lane;
      lanes[lane]=to;
      (to.incoming??=[]).push(lane);
      edges.push({from:n,to,lane});
    });
  });
  return {nodes,rows,edges,lanes:lanes.length};
}

const graphState=new Map();
let graphScope=location.hash.match(/^#graph\/([a-z][a-z0-9-]*)$/)?.[1] || "";
let graphMode=location.hash==="#git"?"git":location.hash==="#graph"?"changes":"tasks";
let graphData, currentGraph;
function taskNode(c,t) {
  const waits=c.waitingTasks?.[t.id]?.join?.(", ");
  const reason=waits || c.deferred.find(d=>d.id===t.id)?.reason;
  const approval=c.mode==="critical" && !c.approved && t.state==="todo";
  const state=t.lastCheck==="failed"?"Failed":t.state==="blocked"?"Blocked":t.lastCheck==="pending"?"Checking":
    waits?"Waiting":t.state!=="todo"?t.state:approval?"Waiting":c.nextBatch.includes(t.id)?"Next":reason?"Deferred":"Waiting";
  const note=t.reason || reason || (c.waitingFor.length?"Awaiting release of "+c.waitingFor.join(", "):
    c.unmapped.length?"Unmapped criteria · "+c.unmapped.join(", "):approval?"Plan approval required":t.evidence);
  return {...t,state,note,priority:c.priority?.[t.id]};
}
function graphItems(c) {
  if (graphMode==="git") {
    const list=project.git?.commits||[];
    const children=new Map(list.map(t=>[t.id,[]]));
    for (const t of list) for (const id of t.parents) children.get(id)?.push(t.id);
    return list.map((t,i)=>({...t,after:children.get(t.id),state:i===0?"HEAD":t.parents.length>1?"Merge":"Commit"}));
  }
  if (!c) return changes.map(p=>({id:p.id,title:p.title,after:p.requires||[],state:p.stage,
    note:[p.milestone,p.done+"/"+p.total+" tasks complete"].filter(Boolean).join(" · ")}));
  const items=c.tasks.map(t=>({...taskNode(c,t),after:[...t.after,...(t.needs??[]).map(key=>"@"+key)]}));
  for (const key of new Set(c.tasks.flatMap(t=>t.needs||[]))) {
    const [owner,id]=key.split("/"), source=selectedChange(owner);
    const task=source?.tasks.find(t=>t.id===id);
    const ready=id?task?.state==="done" && task.lastCheck==="passed" && !Object.hasOwn(source.waitingTasks,id):source?.archived;
    items.push({id:"@"+key,title:task?.title || source?.title || key,owner:source?.id,state:ready?"Ready":source?"Waiting":"Missing",
      note:task?.evidence || source?.title || "Missing external dependency"});
  }
  return items;
}
// The list keeps Git's newest-first order. The map runs from past to present.
function rails(data,width,zoom,git) {
  const {rows,edges,lanes}=data;
  const count=rows.length-1, fit=zoom===0;
  const margin=width<600?44:78;
  const spread=Math.max(1,width-2*margin)/Math.max(count,1);
  const minimum=width<600 && spread>=40?spread:96;
  const gap=fit?spread:Math.max(spread,minimum*zoom,spread*zoom);
  const w=Math.round(Math.max(width,count*gap+2*margin));
  const padX=(w-count*gap)/2;
  const x=n=>Math.round(padX+(git?count-n.row:n.row)*gap);
  // On a two-lane history give consecutive side branches opposite sides of the trunk.
  const sides=new Map();
  if (git && lanes===2) {
    let side=1;
    for (const e of edges) if (e.lane===1) {
      if (!e.from.lane) side=-side;
      sides.set(e,side);
      if (e.to.lane) sides.set(e.to,side);
    }
  }
  const track=(node,lane)=>sides.get(node)??lane;
  const levels=[0,...sides.values(),sides.size?0:lanes-1];
  const low=Math.min(...levels), high=Math.max(...levels);
  const step=fit?Math.max(32,Math.min(68,144/Math.max(1,high-low))):high-low===1?86:66;
  const height=Math.max(194,112+(high-low)*step);
  const y=(node,lane=node.lane)=>Math.round(height/2+(track(node,lane)-(low+high)/2)*step);
  const color=node=>"lane"+((track(node,node.lane)<0?2:node.lane)%6);
  const paths=edges.map(edge=>{
    const {from,to}=edge, a=x(from), b=x(to), top=y(from), bottom=y(to), rail=y(edge);
    const bend=Math.sign(b-a)*Math.min(112,Math.abs(b-a)/(rail!==top&&rail!==bottom?2:1));
    let path="M"+a+" "+top;
    if (rail!==top) path+=" c"+bend*.54+" 0 "+bend*.46+" "+(rail-top)+" "+bend+" "+(rail-top);
    if (rail!==bottom) path+=" H"+(b-bend)+" c"+bend*.54+" 0 "+bend*.46+" "+(bottom-rail)+" "+bend+" "+(bottom-rail);
    else path+=" H"+b;
    return '<path class="edge '+color(edge)+'" data-from="'+from.i+'" data-to="'+to.i+'" d="'+path+'"/>';
  });
  const marks=rows.map(n=>{
    const t=n.item, head=git && !n.row, merge=git && t.parents.length>1;
    const id=git?t.id.slice(0,7):t.id.replace(/^@/,"");
    const limit=Math.min(margin===44?10:18,Math.floor(gap/8)-1);
    const caption=id.length>limit?id.slice(0,limit-1)+"…":id;
    const ref=head?"HEAD":merge?t.title.match(/#\d+/)?.[0]||"Merge":"";
    const above=track(n,n.lane)<0 || (!git && !n.lane && lanes>1);
    const tag=ref && !above && (gap>70 || head && gap>=36)?'<rect x="-25" y="-47" width="50" height="22" rx="6"/><text y="-32" class="ref">'+esc(ref)+'</text>':"";
    const label=gap<68||step<52?"":'<text class="caption" y="'+(above?-23:34)+'">'+esc(caption)+'</text>';
    const r=Math.max(1,Math.min(7,gap/3));
    const state=git?"":({done:"complete",Ready:"complete",active:"working",Blocked:"blocked",Failed:"blocked",Missing:"blocked"})[t.state]||"";
    return '<g data-point="'+n.i+'" class="mark '+state+' '+color(n)+(head?" head":"")+'" transform="translate('+x(n)+' '+y(n)+')">'+
      '<title>'+esc(t.title+(git?"":" · "+t.state))+'</title><circle class="target" r="'+Math.min(24,gap/2)+'"/><circle class="halo" r="13"/>'+
      '<circle class="node" r="'+r+'"/>'+(merge && gap>=24?'<circle r="3"/>':"")+
      (gap<24?"":state==="complete"?'<path class="tick" d="M-3 0l2 2 4-4"/>':state==="blocked"?'<path class="tick" d="M0 -3v3 M0 3v.1"/>':state==="working"?'<circle r="3"/>':"")+tag+label+'</g>';
  });
  return '<svg class="rails" aria-hidden="true" width="'+w+'" height="'+height+'">'+paths.join("")+marks.join("")+'</svg>';
}
function author(name) {
  const words=name.trim().split(/\s+/);
  const initials=(words.length>1?words[0][0]+words[1][0]:name.slice(0,2)).toUpperCase();
  return '<span class="person"><span class="avatar'+(name.charCodeAt(0)%3?"":" alt")+'" aria-hidden="true">'+esc(initials)+'</span><span>'+esc(name)+'</span></span>';
}
function graphRow(n,c) {
  const t=n.item,git=graphMode==="git",merge=git && t.parents.length>1;
  const id=git?t.id.slice(0,7):t.id.replace(/^@/,"");
  const who=git?author(t.author):esc(t.owner?"External input":c?routeLabel(c,t):t.note);
  const badge=git && !n.row?'<span class="head-ref">HEAD</span>':"";
  const end=git?'<span class="date">'+esc(date(t.at))+'</span>':statusLabel(t.state);
  return button('data-node="'+n.i+'" tabindex="-1" aria-pressed="false" title="'+esc(t.title)+'"',
    '<span class="subject">'+icon(git?merge?"merge":"commit":c?"Queue":"branch")+'<strong>'+esc(t.title)+'</strong>'+badge+'</span>'+
    '<span class="who">'+who+elapsed(t)+'</span><code>'+esc(id)+'</code>'+end,"vertex");
}
function statusLabel(s) {
  const text=({done:"Done",active:"Active",blocked:"Blocked",todo:"Pending"})[s]||s;
  const tone=["Done","Reviewed","Ready","Archived"].includes(text)?"good":
    ["Blocked","Failed","Missing"].includes(text)?"bad":["Active","In progress","Checking","Next","Verifying"].includes(text)?"running":"idle";
  return '<span class="status '+tone+'">'+icon(tone)+esc(text)+'</span>';
}
function graph() {
  if (graphMode==="tasks" && !selectedChange(graphScope)) graphScope=selected||"";
  if (graphMode==="tasks" && !graphScope) graphMode=project.git?"git":"changes";
  const c=graphMode==="tasks"?selectedChange(graphScope):null;
  const git=graphMode==="git", items=graphItems(c);
  const scope=git?'<span class="branch">'+icon("branch")+esc(project.git?.branch||"Detached HEAD")+'</span>':
    c?'<select id="scope" aria-label="Change">'+changes.map(p=>'<option value="'+esc(p.id)+'" '+(p===c?"selected":"")+'>'+esc(p.title)+'</option>').join("")+'</select>':"";
  const name=git?"Git history":c?"Task graph":"Change graph";
  const tabs=[["tasks","Tasks"],["changes","Changes"],["git","Git history"]];
  const menu='<div class="switches">'+tabs.map(([id,text])=>button('data-mode="'+id+'" aria-pressed="'+(graphMode===id)+'"'+
    (id==="tasks"&&!changes.length?' disabled':""),text,"switch")).join("")+'</div>';
  const top='<div class="map-title flex"><h1 class="ts-title">'+name+'</h1>'+menu+'</div>';
  graphData=layout(items,git);
  if (!graphData || !items.length) return top+empty(!graphData?"Dependency cycle detected. Review the plan before execution.":
    git?"No local commits available for this checkout.":c?"This change has no planned tasks.":"Run /ultraflow:start in Claude Code to plan a change.");
  const key=c?"tasks/"+c.id:graphMode;
  if (!graphState.has(key)) graphState.set(key,{scroll:0,trace:false,zoom:1});
  currentGraph=graphState.get(key);
  const issues=graphData.rows.filter(n=>["Failed","Blocked","Missing","blocked"].includes(n.item.state) ||
    (c && c.waitingTasks[n.item.id]?.length && n.item.state==="Waiting"));
  graphData.issues=issues;
  const first=issues[0]?.item.id || (c?(c.active[0] || c.nextBatch[0]):git?items[0].id:selected);
  const target=graphData.nodes.find(n=>n.item.id===currentGraph.id) || graphData.nodes.find(n=>n.item.id===first) || graphData.rows[0];
  currentGraph.id=target.item.id;
  const merges=git && items.filter(t=>t.parents.length>1).length;
  const detail=git?items.length+(project.git?.truncated?" latest":"")+(items.length===1?" commit":" commits")+" · "+merges+(merges===1?" merge":" merges"):
    c?c.done+" of "+c.total+" complete · "+c.active.length+" active":items.length+(items.length===1?" change":" changes");
  const jump=issues.length?button('data-issue title="Go to the next blocked or waiting item"',icon("bad")+issues.length+" to check","attention"):"";
  const trace=button('data-trace aria-pressed="'+currentGraph.trace+'" title="Highlight the selected path"',icon("Graph")+"Trace path","trace");
  const zoom=[["minus","Zoom out"],["fit","Fit graph"],["plus","Zoom in"]].map(([key,title])=>
    button('data-zoom="'+key+'" title="'+title+'" aria-label="'+title+'"',icon(key),"icon-btn")).join("");
  const plot='<div class="plot"><div class="plot-tools"><div class="scope">'+scope+'<span>'+esc(detail)+'</span></div>'+trace+
    '<div class="zoom">'+zoom+'</div></div><div class="map-scroll" tabindex="0" role="region" aria-label="Scrollable graph"></div></div>';
  const title=git?"Commits":c?"Tasks":"Changes";
  const inputs=c?graphData.rows.length-c.total:0;
  const count=inputs?c.total+" + "+inputs+(inputs===1?" input":" inputs"):graphData.rows.length;
  const head='<div class="list-head"><span>'+(git?"Message":c?"Task":"Change")+'</span><span class="who">'+(git?"Author":c?"Worker":"Progress")+
    '</span><span>'+(git?"Hash":"ID")+'</span><span>'+(git?"Date":"State")+'</span></div>';
  const list='<div class="log-list"><div class="list-title flex"><h2>'+title+' <span class="count">'+count+'</span></h2>'+jump+'</div>'+head+
    '<div class="canvas" role="group" aria-label="Use arrow keys to navigate rows">'+graphData.rows.map(n=>graphRow(n,c)).join("")+'</div></div>';
  const next=c?.nextBatch.map(id=>graphData.nodes.find(n=>n.item.id===id)).map(n=>button('data-node="'+n.i+'"',esc(n.item.title),"pick")).join("");
  return top+plot+'<div class="map-grid"><div class="log-wrap">'+list+
    (next?'<section class="batch">'+label(c.mode==="critical"&&!c.approved?"Pending approval":"Next batch")+next+'</section>':"")+
    '</div><aside id="inspector" aria-live="polite"></aside></div>';
}
function relatives(n,key) {
  const seen=new Set([n.i]), list=[n];
  for (const at of list) for (const link of at[key]) if (!seen.has(link.i)) {
    seen.add(link.i); list.push(link);
  }
  return seen;
}
function highlight(n) {
  const ancestors=relatives(n,"parents"), downstream=relatives(n,"children");
  const dim=id=>currentGraph.trace && !ancestors.has(id) && !downstream.has(id);
  for (const el of document.querySelectorAll(".edge")) {
    const a=+el.dataset.from,b=+el.dataset.to;
    // Both endpoints must belong to the same half of a path through n.
    const connected=ancestors.has(a)&&ancestors.has(b) || downstream.has(a)&&downstream.has(b);
    el.classList.toggle("dim",currentGraph.trace && !connected);
  }
  for (const el of document.querySelectorAll(".vertex,.mark")) {
    const id=+(el.dataset.node??el.dataset.point), on=id===n.i;
    el.classList.toggle("dim",dim(id));
    el.classList.toggle("picked",on);
    if (el.dataset.node!==undefined) {
      el.tabIndex=on?0:-1;
      el.setAttribute("aria-pressed",on);
    }
  }
}
function placeInspector() {
  const panel=$("#inspector"), row=$(".vertex.picked");
  const inline=matchMedia("(max-width: 860px)").matches && currentGraph.open;
  panel.classList.toggle("inline-open",!!inline);
  if (inline) row.after(panel);
  else $(".map-grid").append(panel);
}
function closeInline() {
  currentGraph.open=false;
  placeInspector();
  $(".vertex.picked").focus();
}
function renderMap() {
  const plot=$(".map-scroll");
  plot.innerHTML=rails(graphData,plot.clientWidth,currentGraph.zoom,graphMode==="git");
  $('[data-zoom="minus"]').disabled=plot.scrollWidth<=plot.clientWidth;
  $('[data-zoom="plus"]').disabled=currentGraph.zoom>=2;
  highlight(graphData.nodes.find(n=>n.item.id===currentGraph.id));
}
function centerPoint() {
  const plot=$(".map-scroll"), point=$(".mark.picked").transform.baseVal.getItem(0).matrix;
  plot.scrollLeft=point.e-plot.clientWidth/2;
  plot.scrollTop=point.f-plot.clientHeight/2;
}
function zoomMap(action) {
  const levels=[0,.75,1,1.5,2];
  let index=levels.indexOf(currentGraph.zoom);
  const plot=$(".map-scroll"), oldWidth=plot.scrollWidth;
  // Skip redundant scales when even the default spacing fits in the viewport.
  do {
    index=action==="fit"?0:index+(action==="plus"?1:-1);
    currentGraph.zoom=levels[index]??1;
    renderMap();
  } while (action==="plus" && index<levels.length-1 && plot.scrollWidth===oldWidth);
  centerPoint();
}
function inspect(i,focus=true,openMobile=false,fromMap=false) {
  const n=graphData?.nodes[i];
  if (!n) return;
  const {item,parents,children}=n, git=graphMode==="git";
  const c=graphMode==="tasks"?selectedChange(graphScope):null;
  currentGraph.id=item.id;
  if (openMobile && matchMedia("(max-width: 860px)").matches) currentGraph.open=true;
  highlight(n);
  const links=(title,list,missing=[])=>{
    if (!list.length && !missing.length) return "";
    const entries=list.map(x=>button('data-node="'+x.i+'" title="'+esc(x.item.title)+'"',
      git?icon("commit")+esc(x.item.id.slice(0,7)):esc(x.item.title)+icon("next"),"pick")).join("");
    return '<div class="relations">'+label(title)+'<div>'+entries+missing.map(id=>'<code>'+esc(id.slice(0,7))+' (outside snapshot)</code>').join("")+'</div></div>';
  };
  const field=(title,text)=>text?'<div class="fact">'+label(title)+'<div>'+esc(text)+'</div></div>':"";
  const when=git?new Date(item.at).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"}):"";
  const action=item.state==="Missing"?"" : item.owner?button('data-scope="'+esc(item.owner)+'"',"Open prerequisite","action"):
    c?button('data-detail="'+i+'"',"Inspect task"+icon("next"),"action"):git?"":button('data-scope="'+esc(item.id)+'"',"View tasks","action");
  const info=git?'<div class="fact">'+label("Author")+author(item.author)+'</div>'+field("Committed",when)+
    '<div class="fact">'+label("Commit ID")+button('data-copy="'+esc(item.id)+'" aria-label="Copy full commit ID" title="'+esc(item.id)+'"',
      '<code>'+esc(item.id.slice(0,7))+'</code>'+icon("copy"),"copy")+'</div>':
    field("ID",item.id.replace(/^@/,""))+field("Worker",c&&routeLabel(c,item))+
    field("Check",item.check)+field("Last result",item.lastCheck)+
    (item.decisions||[]).map(ref=>{
      const [owner,key]=ref.split("/");
      const decision=selectedChange(owner)?.decisions?.find(d=>d.id===key);
      return decision?field("Decision · "+decision.status,decision.note):"";
    }).join("");
  const title=git?"Commit details":item.owner?"Prerequisite":c?"Task details":"Change details";
  const missing=git?item.parents.filter(id=>!children.some(p=>p.item.id===id)):[];
  const body='<div class="panel-top">'+icon("panel")+title+(git?"":statusLabel(item.state))+
    button('data-collapse aria-label="Close details"',icon("close"),"icon-btn")+'</div><h2>'+esc(item.title)+'</h2>'+
    (item.note?'<p class="note">'+esc(item.note)+'</p>':"")+info+
    links(git?"Parents":"Depends on",git?children:parents,missing)+links(git?"Children":"Unblocks",git?parents:children)+action;
  $("#inspector").innerHTML=body;
  placeInspector();
  $("#inspector").scrollTop=0;
  const el=$(".vertex.picked"),canvas=$(".canvas");
  if (focus) {
    el.focus({preventScroll:true});
    if (fromMap && !$(".inline-open")) canvas.scrollTop=el.offsetTop-canvas.clientHeight/2;
    else el.scrollIntoView({block:"nearest",inline:"nearest"});
    if (!fromMap) centerPoint();
    if ($(".inline-open") && el.getBoundingClientRect().bottom>innerHeight-180) el.scrollIntoView({block:"start"});
  }
}
function initGraph() {
  const canvas=$(".canvas");
  if (!canvas) return;
  const state=currentGraph;
  const n=graphData.nodes.find(n=>n.item.id===state.id);
  renderMap();
  inspect(n.i,false);
  const plot=$(".map-scroll");
  if (state.left===undefined) {
    centerPoint();
    const row=$(".vertex.picked");
    if (row.offsetTop+row.clientHeight>canvas.clientHeight) canvas.scrollTop=row.offsetTop-canvas.clientHeight/2;
  } else {
    plot.scrollLeft=state.left;
    plot.scrollTop=state.top;
    canvas.scrollTop=state.scroll;
  }
  canvas.onscroll=()=>{ state.scroll=canvas.scrollTop; };
  plot.onscroll=()=>{ state.left=plot.scrollLeft; state.top=plot.scrollTop; };
  plot.onscroll();
}
document.defaultView?.addEventListener("resize",()=>{
  if (!$(".map-scroll")) return;
  renderMap();
  centerPoint();
  placeInspector();
});
document.addEventListener("keydown",e=>{
  if (!e.target.matches(".vertex")) return;
  const row=graphData.nodes[+e.target.dataset.node].row;
  const dest={ArrowUp:row-1,ArrowDown:row+1,Home:0,End:graphData.rows.length-1}[e.key];
  if (dest!==undefined) {
    e.preventDefault();
    const next=graphData.rows[dest];
    if (next) inspect(next.i);
  }
});
