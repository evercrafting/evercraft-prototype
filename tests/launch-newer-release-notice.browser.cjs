// An installed worker that still controls the app after a newer release is
// deployed must not report the reachable live site as unavailable. Real outages
// (HTTP 503 or offline) must still show the saved-version notice.
// Loopback only: never fetch owner data or remote services.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const http=require("node:http");
const {spawnSync}=require("node:child_process");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");

const root=path.resolve(__dirname,"..");
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".mjs":"application/javascript",
  ".css":"text/css",".json":"application/json",".webmanifest":"application/manifest+json",".svg":"image/svg+xml",
  ".png":"image/png",".webp":"image/webp",".gif":"image/gif",".woff2":"font/woff2",".bin":"application/octet-stream"};
const NOTICE="#offline-shell-notice";

function exportHead(dir){
  fs.mkdirSync(dir,{recursive:true});
  const tar=path.join(dir,"..","head.tar");
  // Working tree bytes (including uncommitted fixes) become the installed release.
  const files=spawnSync("git",["ls-files","-co","--exclude-standard","-z"],{cwd:root,encoding:"utf8"});
  assert.equal(files.status,0);
  for(const name of files.stdout.split("\0").filter(Boolean)){
    const from=path.join(root,name);
    if(!fs.existsSync(from)||!fs.statSync(from).isFile())continue;
    fs.mkdirSync(path.dirname(path.join(dir,name)),{recursive:true});
    fs.copyFileSync(from,path.join(dir,name));
  }
  fs.rmSync(tar,{force:true});
}
function makeNewerRelease(from,to){
  fs.cpSync(from,to,{recursive:true});
  const sw=fs.readFileSync(path.join(to,"sw.js"),"utf8");
  const version=sw.match(/var V='([^']+)'/)[1];
  const next=version+"-next-fixture";
  fs.writeFileSync(path.join(to,"sw.js"),sw.replace("var V='"+version+"';","var V='"+next+"';"));
  const html=fs.readFileSync(path.join(to,"index.html"),"utf8");
  assert(html.includes('content="'+version+'">'));
  fs.writeFileSync(path.join(to,"index.html"),html.replace('content="'+version+'">','content="'+next+'">')
    .replace("</body>","<!-- newer release fixture --></body>"));
  assert.equal(spawnSync(process.execPath,[path.join(to,"scripts/update-shell-integrity.cjs")],{cwd:to}).status,0);
}

async function run(engineName){
  const engine=engineName==="webkit"?webkit:chromium;
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"ec-launch-notice-"));
  const installed=path.join(tmp,"installed"),newer=path.join(tmp,"newer");
  exportHead(installed);
  makeNewerRelease(installed,newer);
  let serving=installed,mode="ok",delay=0;
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,"http://127.0.0.1");
    const name=decodeURIComponent(url.pathname==="/"?"/index.html":url.pathname);
    const file=path.join(serving,"."+name);
    const launch=name==="/index.html";
    if(launch&&mode==="offline"){req.socket.destroy();return;}
    if(launch&&mode==="503"){res.writeHead(503,{"Content-Type":"text/plain"}).end("Temporarily unavailable");return;}
    fs.readFile(file,(error,bytes)=>{
      if(error){res.writeHead(404).end();return;}
      const send=()=>{res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream","Cache-Control":"no-cache"});res.end(bytes);};
      if(launch&&delay)setTimeout(send,delay);else send();
    });
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const base="http://127.0.0.1:"+server.address().port+"/";
  const browser=await engine.launch(engineName==="chromium"?{args:["--no-sandbox"]}:{});
  const results=[];
  try{
    const context=await browser.newContext({...devices[engineName==="webkit"?"iPhone 13":"Pixel 7"]});
    let page=await context.newPage();
    const notice=async()=>{await page.waitForTimeout(1200);return page.evaluate(sel=>!!document.querySelector(sel),NOTICE);};
    const swState=()=>page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();return {controlled:!!navigator.serviceWorker.controller,waiting:reg?.waiting?.state||null};});
    const record=(step,value,expected)=>results.push({engine:engineName,step,notice:value,expected});

    await page.goto(base,{waitUntil:"load"});
    await page.evaluate(()=>navigator.serviceWorker.ready);
    for(let i=0;i<40&&!(await swState()).controlled;i++)await page.waitForTimeout(250);
    await page.reload({waitUntil:"load"});
    assert.equal((await swState()).controlled,true,"installed release controls the app");
    record("installed release reload",await notice(),false);

    delay=250;
    await page.reload({waitUntil:"load"});
    record("slow (>100 ms) launch response",await notice(),false);
    delay=0;

    mode="503";
    await page.reload({waitUntil:"load"}).catch(()=>{});
    record("HTTP 503 on launch",await notice(),true);
    mode="offline";
    await page.reload({waitUntil:"load"}).catch(()=>{});
    record("offline launch",await notice(),true);
    mode="ok";
    await page.reload({waitUntil:"load"});
    record("recovery after outage",await notice(),false);

    serving=newer;
    await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();await reg.update().catch(e=>console.log("update failed"));});
    await page.waitForTimeout(3000);
    for(let i=1;i<=3;i++){
      await page.reload({waitUntil:"load"});
      const state=await swState();
      record("newer release deployed, reload "+i+" (waiting="+(state.waiting||"none")+")",await notice(),false);
      if(i===1)assert.equal(state.waiting,"installed","newer worker waits while the installed worker controls");
    }
    await page.close();
    page=await context.newPage();
    await page.goto(base+"#/home",{waitUntil:"load"});
    record("newer release, relaunch after close",await notice(),false);
    await page.waitForTimeout(500);
    const version=await page.evaluate(()=>document.querySelector('meta[name="evercraft-shell-version"]')?.content);
    results.push({engine:engineName,step:"relaunch adopts newer release",version});
    assert.match(version||"",/-next-fixture$/,"normal update progression still adopts the newer release");
    await page.reload({waitUntil:"load"});
    record("newer release reload after adoption",await notice(),false);

    mode="503";
    await page.reload({waitUntil:"load"}).catch(()=>{});
    record("HTTP 503 after adoption",await notice(),true);
    mode="ok";
    await page.reload({waitUntil:"load"});
    record("recovery after adoption",await notice(),false);
  }finally{
    await browser.close();
    await new Promise(resolve=>server.close(resolve));
    fs.rmSync(tmp,{recursive:true,force:true});
  }
  return results;
}

(async()=>{
  const engines=(process.env.EVERCRAFT_QA_ENGINE||"webkit,chromium").split(",");
  let failed=false;
  for(const engineName of engines){
    const results=await run(engineName);
    for(const row of results){
      const ok=row.expected===undefined||row.notice===row.expected;
      if(!ok)failed=true;
      console.log((ok?"PASS ":"FAIL ")+JSON.stringify(row));
    }
  }
  if(failed)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});
