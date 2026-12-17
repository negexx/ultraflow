// Lay out the longest prerequisite chain horizontally, independent branches vertically.
function layout(items) {
  const nodes = items.map((item,i)=>({item,i,parents:[],children:[],rank:0}));
  const index = new Map(nodes.map(n=>[n.item.id,n]));
  for (const n of nodes) {
    for (const id of n.item.after || []) {
      if (!index.has(id)) {
        const missing = {item:{id,title:id,state:"Missing"},i:nodes.length,parents:[],children:[],rank:0};
        nodes.push(missing);
        index.set(id,missing);
      }
      const parent=index.get(id);
      n.parents.push(parent);
      parent.children.push(n);
    }
    n.remaining=n.parents.length;
  }
  const queue=nodes.filter(n=>!n.remaining), columns=[];
  for (const n of queue) {
    (columns[n.rank] ??= []).push(n);
    for (const child of n.children) {
      child.rank=Math.max(child.rank,n.rank+1);
      if (!--child.remaining) queue.push(child);
    }
  }
  if (queue.length!==nodes.length) return null;
  const height=Math.max(310,...columns.map(col=>col.length*116+60));
  columns.forEach((col,x)=>col.forEach((n,y)=>{
    n.x=28+x*268;
    n.y=(height-col.length*116)/2+y*116+16;
  }));
  return {nodes, width:Math.max(260,columns.length*268-8), height};
}

let graphScope=location.hash.match(/^#graph\/([a-z][a-z0-9-]*)$/)?.[1] || "", graphData;
function taskNode(c,t) {
  const reason=c.deferred.find(d=>d.id===t.id)?.reason;
  const state=t.lastCheck==="failed"?"Failed":t.state!=="todo"?t.state:
    c.nextBatch.includes(t.id)?"Next":reason?"Deferred":"Waiting";
  const note=t.reason || reason || (c.waitingFor.length?"Awaiting release of "+c.waitingFor.join(", "):
    c.unmapped.length?"Unmapped criteria · "+c.unmapped.join(", "):t.evidence || t.check);
  return {...t,state,note,priority:c.priority?.[t.id]};
}
function connector(a,b) {
  const x=a.x+204, y=a.y+42, u=b.x-8, v=b.y+42;
  // Route edges that skip ranks outside the intervening cards.
  const path=b.rank===a.rank+1 ? 'C'+(x+32)+' '+y+' '+(u-32)+' '+v+' '+u+' '+v :
    'h21 V20 H'+(u-18)+' V'+v+' H'+u;
  return '<g class="edge" data-from="'+a.i+'" data-to="'+b.i+'"><path d="M'+x+' '+y+' '+path+'"/><path d="M'+(u-3)+' '+(v-4)+' l5 4 -5 4"/></g>';
}
function graphNode({item:t,i,x,y}) {
  const clip=(s,n)=>[...s].length>n?[...s].slice(0,n-1).join("")+"…":s;
  const tone=["Next","active","Ready","In progress"].includes(t.state)?"go":
    ["Failed","Missing","blocked","Blocked"].includes(t.state)?"stop":"";
  const text=esc(t.title+" · "+t.state);
  return '<g transform="translate('+x+' '+y+')" class="vertex '+tone+'" role="button" tabindex="0" aria-label="'+text+'" data-node="'+i+'">'+
    '<title>'+text+'</title><rect width="204" height="84" rx="8"/><text x="14" y="24">'+pad(i+1)+'</text>'+
    '<text x="190" y="24" text-anchor="end">'+esc(t.state.toUpperCase())+'</text>'+
    '<text x="14" y="55" class="node-title">'+esc(clip(t.title,22))+'</text></g>';
}
function graph() {
  const c=selectedChange(graphScope);
  const items=c ? c.tasks.map(t=>taskNode(c,t)) : changes.map(p=>({
    id:p.id,title:p.title,after:p.requires||[],state:p.stage,
    note:[p.milestone,p.done+"/"+p.total+" tasks complete"].filter(Boolean).join(" · ")
  }));
  const menu='<select id="scope" aria-label="Dependency scope"><option value="">All changes</option>'+
    changes.map(p=>'<option value="'+esc(p.id)+'" '+(p===c?"selected":"")+'>'+esc(p.title)+'</option>').join("")+'</select>';
  const top='<div class="flex map-title"><div>'+label(c?"Task dependencies":"Project dependencies")+'<h1>'+esc(c?.title||"All changes")+'</h1></div>'+menu+'</div>';
  if (!items.length) return top+empty(c?"No tasks in this plan yet.":"Create a change to see its dependencies.");
  graphData=layout(items);
  if (!graphData) return top+empty("Dependency cycle detected. Review the plan before execution.");
  const {nodes,width,height}=graphData;
  const edges=nodes.flatMap(n=>n.parents.map(p=>connector(p,n)));
  const map='<div class="canvas" tabindex="0" aria-label="Scrollable dependency graph"><svg width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'">'+
    edges.join("")+nodes.map(graphNode).join("")+'</svg></div>';
  const stats=nodes.length+(c?" tasks":" changes")+" · "+edges.length+" links";
  const tools='<div class="flex map-tools">'+label(stats)+'<div>'+button('data-zoom="out" aria-label="Zoom out"',"−","zoom")+
    button('data-zoom="fit"',"Fit","zoom")+button('data-zoom="in" aria-label="Zoom in"',"+","zoom")+'</div></div>';
  const batch=c ? '<section class="batch"><div class="flex">'+label("Next batch")+tag(c.nextBatch.length+" next · "+c.active.length+" active")+'</div>'+
    (c.nextBatch.map(id=>nodes.find(n=>n.item.id===id)).map(n=>button('data-node="'+n.i+'"',pad(n.i+1)+"  "+esc(n.item.title),"pick")).join("") ||
    '<p>No additional tasks can start in this snapshot.</p>')+'</section>':"";
  return top+'<div class="map-grid"><div>'+tools+map+batch+'</div><aside id="inspector" aria-live="polite"></aside></div>';
}
function zoom(mode) {
  const svg=$(".canvas svg"), {width,height}=graphData;
  const fit=Math.min(1,(svg.parentElement.clientWidth-1)/width,(svg.parentElement.clientHeight-1)/height);
  const scale=mode==="fit"?fit:Math.max(.15,Math.min(2,+svg.getAttribute("width")/width*(mode==="in"?1.25:.8)));
  svg.setAttribute("width",width*scale);
  svg.setAttribute("height",height*scale);
  const current=$('.vertex[aria-pressed="true"]');
  if (current) inspect(+current.dataset.node,false);
}
function inspect(i,focus=true) {
  const {item,parents,children}=graphData.nodes[i];
  const c=selectedChange(graphScope);
  const links=list=>list.map(n=>button('data-node="'+n.i+'"',row(n.item.title,n.item.state,"→"))).join("")||'<p>None</p>';
  const action=item.state==="Missing"?"" : c ? button('data-detail="'+i+'"',"Task details ↗","link") :
    button('data-scope="'+esc(item.id)+'"',"View tasks →","link");
  $("#inspector").innerHTML='<div class="flex">'+label((c?"Task ":"Change ")+pad(i+1))+tag(item.state)+'</div><h2>'+esc(item.title)+'</h2><small>'+esc(item.id)+'</small><p>'+
    elapsed(item)+esc(item.note || "Record unavailable")+'</p>'+(item.priority?'<p>Remaining path cost · '+esc(item.priority)+'</p>':"")+action+section("Depends on",links(parents))+section("Unblocks",links(children));
  for (const el of document.querySelectorAll(".edge")) el.classList.toggle("lit",+el.dataset.from===i || +el.dataset.to===i);
  for (const el of document.querySelectorAll(".vertex")) el.setAttribute("aria-pressed",+el.dataset.node===i);
  const node=$('.vertex[aria-pressed="true"]');
  if (focus) node.focus({preventScroll:true});
  const box=node.getBoundingClientRect(), canvas=$(".canvas"), viewport=canvas.getBoundingClientRect();
  if (box.left<viewport.left || box.right>viewport.right || box.top<viewport.top || box.bottom>viewport.bottom) {
    canvas.scrollBy(box.left-viewport.left+(box.width-viewport.width)/2,box.top-viewport.top+(box.height-viewport.height)/2);
  }
}
function initGraph() {
  if (!$(".canvas")) return;
  for (const title of document.querySelectorAll(".node-title")) {
    if (title.getComputedTextLength()>175) {
      title.setAttribute("textLength",175);
      title.setAttribute("lengthAdjust","spacingAndGlyphs");
    }
  }
  if (graphData.width <= $(".canvas").clientWidth*1.35 && graphData.height <= $(".canvas").clientHeight*1.35) zoom("fit");
  const c=selectedChange(graphScope);
  const target=c?.nextBatch[0] || c?.active[0] || c?.blocked[0] || selected;
  inspect(Math.max(0,graphData.nodes.findIndex(n=>n.item.id===target)),false);
}
document.addEventListener("keydown",e=>{
  if (e.target.matches(".vertex") && ["Enter"," "].includes(e.key)) {
    e.preventDefault();
    inspect(+e.target.dataset.node);
  }
});
