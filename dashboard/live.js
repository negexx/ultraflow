function elapsed(task) {
  const ms=Date.parse(task.startedAt);
  return project.live && Number.isFinite(ms)?'<span class="green" data-start="'+ms+'">'+duration(ms)+'</span> ':"";
}
function duration(ms) {
  const seconds=Math.max(0,Math.floor((Date.now()-ms)/1000));
  return Math.floor(seconds/60)+":"+pad(seconds%60);
}

function refreshDialog() {
  const dialog=$("dialog");
  if (!dialog.open || !opened) return;
  const scroll=dialog.scrollTop;
  if (opened.task) {
    const index=selectedChange(opened.id)?.tasks.findIndex(t=>t.id===opened.task);
    if (index>=0) taskDetails(index,opened.id);
    else dialog.close();
  } else if (opened.path) {
    const doc=docs.find(d=>d.path===opened.path);
    if (doc) showDoc(doc);
    else dialog.close();
  } else if (opened.list) {
    const entry=opened.list[0];
    const list=events.filter(e=>e.id===entry?.id &&
      (opened.title==="Change history" || (e.at===entry.at && e.key===entry.key && e.action===entry.action)));
    if (list.length) history(list,opened.title);
    else dialog.close();
  }
  dialog.scrollTop=scroll;
}

function updateDashboard(data) {
  const scroll=[scrollX,scrollY], queueScroll=$(".queue-list")?.scrollLeft;
  const focused=document.activeElement;
  const anchor=focused.matches(".vertex")?".vertex.picked":focused.id==="scope"?"#scope":
    focused.matches(".queue select")?".queue select":focused.dataset?.view?"nav [aria-current]":
    focused.dataset?.mode?'[data-mode="'+focused.dataset.mode+'"]':focused.hasAttribute("data-trace")?"[data-trace]":null;
  for (const key of ["changes","docs","skipped","github","git","generated"]) if (Object.hasOwn(data,key)) project[key]=data[key];
  indexProject();
  if (graphScope && !selectedChange(graphScope)) graphScope="";
  if (!selectedChange(selected)) selected=(active[0]||changes[0])?.id;
  draw();

  if (queueScroll && $(".queue-list")) $(".queue-list").scrollLeft=queueScroll;
  refreshDialog();
  if (anchor) $(anchor)?.focus({preventScroll:true});
  window.scrollTo(...scroll);
}

draw();
if (project.live && location.protocol==="http:") {
  const indicator=$("#connection");
  indicator.closest(".stamp").classList.add("live");
  const source=new EventSource(location.pathname+"/events");
  function status(text) {
    indicator.textContent=text;
    indicator.closest(".stamp").classList.toggle("offline",text!=="Live");
  }
  status("Connecting");
  source.onerror=()=>status("Reconnecting");
  source.onmessage=e=>{
    const data=JSON.parse(e.data);
    if (data.stale) return status("Stale");
    updateDashboard(data);
    status("Live");
  };
  setInterval(()=>{
    for (const el of document.querySelectorAll("[data-start]")) el.textContent=duration(+el.dataset.start);
  },1000);
}
