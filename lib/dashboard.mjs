import { watch, existsSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { spawnSync } from "node:child_process";
import { changes, summary } from "./changes.mjs";
import { cached } from "./github.mjs";
import { inside, atomic, protectLocal } from "./store.mjs";
import { inventory } from "./project.mjs";
const documents=(root,observe)=>inventory(root,observe,true);

const planData=root=>changes(root).map(c=>({...c,...summary(c,root)}));

// Read the current checkout only. Keep the offline snapshot small and omit
// commit bodies, email fields, diffs, paths and remote URLs.
export function gitHistory(root) {
  if (!existsSync(inside(root,".git"))) return null;
  const git=(...args)=>{
    const r=spawnSync("git",["--no-pager","--no-optional-locks",...args],{
      cwd:root,windowsHide:true,encoding:"utf8",timeout:3000,maxBuffer:2**20,
      env:{...process.env,GIT_NO_LAZY_FETCH:"1",GIT_TERMINAL_PROMPT:"0"}
    });
    return r.status===0?r.stdout.trimEnd():"";
  };
  const log=git("log","-121","--topo-order","--no-show-signature","--no-notes",
    "--format=%H%x00%P%x00%cI%x00%an%x00%s","HEAD","--");
  if (!log) return null;
  const lines=log.split("\n");
  const commits=lines.slice(0,120).map(line=>{
    const [id,parents,at,author,title]=line.split("\0");
    if (title===undefined || !/^[a-f0-9]{40,64}$/.test(id)) return null;
    return {id,parents:parents.split(" ").filter(Boolean),at,author:author.slice(0,96),title:title.slice(0,360)};
  }).filter(Boolean);
  if (!commits.length) return null;
  return {branch:git("symbolic-ref","--short","-q","HEAD") || "Detached HEAD",commits,truncated:lines.length>120};
}

export function snapshot(root,observe) {
  return {name:basename(root), generated:new Date().toISOString(), ...documents(root,observe),
    changes:planData(root), git:gitHistory(root), github:cached(root)};
}

const asset = name => readFileSync(new URL("../dashboard/" + name,import.meta.url),"utf8");
export function render(data) {
  const nonce = randomBytes(18).toString("base64");
  const payload = JSON.stringify(data).replaceAll("<","\\u003c");
  return asset("index.html").replaceAll("NONCE",nonce)
    .replace("/* styles */",()=>"/* "+asset("OFL.txt")+" */\n"+asset("font.css")+"\n"+asset("style.css"))
    .replace("/* app */",()=>asset("graph.js")+"\n"+asset("app.js")+"\n"+asset("live.js"))
    .replace("/* data */",()=>payload);
}

// One debounced file watcher set per dashboard, only while a tab is connected.
function stream(root) {
  const clients=new Set(), watchers=new Map();
  let timer, poll, previous={}, stale=false;
  const dirty=new Set();
  function invalidate(path) {
    if (path==="") dirty.add("all");
    else if (path.startsWith("docs")) dirty.add("docs");
    else if (path===".ultraflow/local") dirty.add("github");
    else if (path===".ultraflow/changes") dirty.add("changes");
    else dirty.add("all");
    timer ??= setTimeout(()=>{timer=undefined; refresh();},100);
  }
  function observe(path) {
    if (watchers.has(path)) return;
    try {
      const file=path?inside(root,path):root;
      if (!existsSync(file)) return;
      const watcher=watch(file,{persistent:false},(event,name)=>{
        if (!name || (path==="" ? /^(README\.md|docs|\.ultraflow)$/i.test(name) :
          path===".ultraflow" ? /^(changes|local|project\.json)$/.test(name) :
          path===".ultraflow/local" ? name==="github.json" :
          path===".ultraflow/changes" ? /\.json$/.test(name) : true)) invalidate(path);
      });
      watchers.set(path,watcher);
      watcher.on("error",()=>{watcher.close();watchers.delete(path);});
    } catch { /* The reconciliation timer also handles unavailable watchers. */ }
  }
  function reset() {
    for (const watcher of watchers.values()) watcher.close();
    watchers.clear();
  }
  function send(res,message) {
    if (res.writableNeedDrain) res.destroy(); // reconnect with a fresh snapshot
    else res.write("data: "+JSON.stringify(message)+"\n\n");
  }
  function refresh(initial) {
    if (!clients.size) return;
    try {
      for (const path of ["",".ultraflow",".ultraflow/changes",".ultraflow/local"]) observe(path);
      const all=initial || stale || !dirty.size || dirty.has("all");
      const data=all?snapshot(root,observe):{generated:new Date().toISOString()};
      if (!all) {
        if (dirty.has("docs")) Object.assign(data,documents(root,observe));
        if (dirty.has("github")) data.github=cached(root);
        if (dirty.has("changes")) data.changes=planData(root);
      }
      dirty.clear();
      const delta={}, next={...previous};
      for (const key of ["changes","docs","skipped","github","git"]) {
        if (!Object.hasOwn(data,key)) continue;
        next[key]=JSON.stringify(data[key]);
        if (next[key]!==previous[key]) delta[key]=data[key];
      }
      const changed=stale || Object.keys(delta).length;
      previous=next;
      stale=false;
      for (const client of clients) {
        if (client===initial) send(client,data);
        else if (changed) send(client,{...delta,generated:data.generated});
      }
    } catch {
      stale=true;
      for (const client of clients) send(client,{stale:true});
    }
  }
  return res=>{
    res.writeHead(200,{"Content-Type":"text/event-stream; charset=utf-8","Connection":"keep-alive"});
    res.write("retry: 1500\n\n");
    clients.add(res);
    refresh(res);
    poll ??= setInterval(()=>{
      for (const client of clients) client.write(": heartbeat\n\n");
      reset();
      dirty.add("all");
      refresh();
    },20000);
    res.on("close",()=>{
      clients.delete(res);
      if (clients.size) return;
      reset();
      clearTimeout(timer);
      clearInterval(poll);
      timer=poll=undefined;
      dirty.clear();
      previous={};
    });
  };
}

export function serve(root) {
  const token = "/" + randomBytes(20).toString("hex");
  const subscribe=stream(root);
  const server = createServer((req,res)=>{
    res.setHeader("Cache-Control","no-store");
    res.setHeader("X-Frame-Options","DENY");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","no-referrer");
    const host = "127.0.0.1:" + server.address().port;
    if (req.method !== "GET" || req.headers.host !== host ||
        (req.headers.origin && req.headers.origin!=="http://"+host) ||
        ![token,token+"/events"].includes(req.url)) {
      res.writeHead(404).end();
      return;
    }
    if (req.url===token+"/events") return subscribe(res);
    try {
      const page = render({...snapshot(root),live:true});
      res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"}).end(page);
    } catch { res.writeHead(500,{"Content-Type":"text/plain; charset=utf-8"}).end("Cannot read project. Check local records and retry."); }
  });
  server.listen(0,"127.0.0.1",()=>console.log("http://127.0.0.1:" + server.address().port + token));
  return {server,token};
}

export function dashboard(args,root=process.cwd()) {
  const {values} = parseArgs({args,options:{serve:{type:"boolean"}}});
  if (values.serve) {
    serve(root);
    return "Live dashboard. Keep this process running. Stop with Ctrl+C.";
  }
  const file = inside(root,".ultraflow/local/dashboard.html");
  const page = render(snapshot(root));
  protectLocal(root);
  atomic(file,page);
  return file;
}
