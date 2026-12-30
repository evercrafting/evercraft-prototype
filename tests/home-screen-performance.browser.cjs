// Run with EVERCRAFT_QA_CHROMIUM and Playwright. For a comparison run, point
// EVERCRAFT_PERF_ROOT at the published checkout and set EVERCRAFT_PERF_BASELINE=1.
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const fs=require("node:fs"), path=require("node:path"), assert=require("node:assert/strict");
const root=path.resolve(process.env.EVERCRAFT_PERF_ROOT||path.join(__dirname,".."));
const baseline=process.env.EVERCRAFT_PERF_BASELINE==="1";
const origin="http://127.0.0.1:8338";
const mime={".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".html":"text/html",".json":"application/json",".webp":"image/webp",".svg":"image/svg+xml",".woff2":"font/woff2",".bin":"application/octet-stream"};
const median=a=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)];
const round=x=>Math.round(x*10)/10;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
 try{
 for(const device of ["iPhone 13","Pixel 7"]){
  const context=await browser.newContext({...devices[device],serviceWorkers:"block"});
  await context.addInitScript(()=>{
   window.EvercraftAccount={localAccess:()=>true};
   localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
   window.perf={long:[],inputs:[],frames:[]};
   new PerformanceObserver(list=>perf.long.push(...list.getEntries().map(e=>e.duration))).observe({type:"longtask",buffered:true});
   const parse=JSON.parse;
   perf.libraryReads=[];
   JSON.parse=function(raw,...options){
    if(typeof raw!=="string"||!raw.includes('"performanceFixture"'))return parse.call(this,raw,...options);
    const start=performance.now();
    try{return parse.call(this,raw,...options)}finally{perf.libraryReads.push(performance.now()-start)}
   };
   const archive={performanceFixture:true,session:{name:"Performance QA"},cardDB:{}};
   for(let i=0;i<3500;i++)archive.cardDB["fixture-"+i]={s:"fixture-"+i,n:"Fixture card "+i,tl:"Creature",ot:"Draw a card. Then discard a card.",legal:"legal",ci:["U"]};
   if(!localStorage.getItem("ec5"))localStorage.setItem("ec5",JSON.stringify(archive));
  });
  const requests=[];
  await context.route("**/*",async route=>{
   const url=new URL(route.request().url());
   requests.push(url.origin===origin?url.pathname:url.hostname+url.pathname);
   if(url.origin!==origin)return route.abort();
   const file=path.resolve(root,"."+url.pathname);
   const target=file===root?path.join(root,"index.html"):file;
   if(!target.startsWith(root+"/")||!fs.existsSync(target)||!fs.statSync(target).isFile())return route.fulfill({status:404});
   return route.fulfill({path:target,contentType:mime[path.extname(target)]||"application/octet-stream"});
  });
  const page=await context.newPage();
  const cdp=await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
  await page.goto(origin+"/#/home",{waitUntil:"domcontentloaded"});
  await page.locator("#home-title").waitFor();
  const startup=await page.evaluate(()=>performance.now());
  await page.waitForTimeout(1200);
  const launch={startup:round(startup),requests:requests.length,libraryReads:(await page.evaluate(()=>perf.libraryReads)).map(round),long:(await page.evaluate(()=>perf.long.slice())).map(round)};
  const nav=[];
  for(let i=0;i<2;i++)for(const [hash,selector] of [["decks","#deck-library-title"],["cards",".cards-page"],["tools",".tools-hub"],["home","#home-title"]]){
   const t=Date.now(); await page.locator('a[href="#/'+hash+'"]').first().tap();
   await page.locator(selector).waitFor();nav.push(Date.now()-t);
  }
  const hubIndexRequests=requests.filter(url=>url==="/names5.json").length;
  await page.goto(origin+"/#/list/gisa",{waitUntil:"domcontentloaded"});
  await page.locator("#listmain .grid .cardimg").first().waitFor();
  await page.locator("#deck-search-mode").selectOption("find");
  const input=page.locator("#deck-quick-query");
  await input.focus();
  await cdp.send("HeapProfiler.collectGarbage");
  const memoryBefore=await cdp.send("Memory.getDOMCounters");
  for(let i=0;i<10;i++)for(const value of ["s","swamp","zz no card",""]){
   await input.evaluate((element,value)=>{
    const started=performance.now(), screen=document.querySelector("#listmain");
    element.value=value;
    element.dispatchEvent(new InputEvent("input",{bubbles:true,inputType:"insertText",data:value}));
    perf.inputs.push({ms:performance.now()-started,screen:screen===document.querySelector("#listmain"),input:element===document.activeElement});
    requestAnimationFrame(()=>requestAnimationFrame(()=>perf.frames.push(performance.now()-started)));
   },value);
   assert.equal(await input.inputValue(),value);
  }
  await page.waitForTimeout(600);
  assert(await page.locator("#g-swamp").count(),"clearing the query restores the saved deck");
  assert(await page.locator(".decklist-commander-art img").count(),"Commander art remains mounted");
  const data=await page.evaluate(()=>window.perf);
  assert.equal(data.inputs.length,40);

  await cdp.send("HeapProfiler.collectGarbage");
  const memoryAfter=await cdp.send("Memory.getDOMCounters");
  console.log(JSON.stringify({device,launch,nav,hubIndexRequests,inputs:data.inputs.length,searchMedian:round(median(data.inputs.map(x=>x.ms))),searchMax:round(Math.max(...data.inputs.map(x=>x.ms))),twoFrame:round(median(data.frames)),replaced:data.inputs.filter(x=>!x.screen).length,focusLost:data.inputs.filter(x=>!x.input).length,longAfterList:data.long.map(round),memoryBefore,memoryAfter}));
  if(!baseline){
   assert(data.inputs.every(entry=>entry.screen&&entry.input),"typing must preserve the screen and focused input");
   assert.equal(launch.libraryReads.length,1,"launch must parse an unchanged saved library only once");
   assert.equal(hubIndexRequests,0,"tab browsing must not request the scanner index");
   await input.press("Escape");
   await page.locator('#jump [data-jump="Land"]').tap();
   assert.equal(await page.locator('#jump [data-jump="Land"]').getAttribute("aria-current"),"true");
   await page.locator('a[href="#/decks"]').first().tap();
   await page.locator('a[href="#/tools"]').first().tap();
   await page.getByRole("button",{name:"Explore",exact:true}).tap();
    await page.getByRole("dialog",{name:"Explore"}).getByRole("link",{name:"Tools",exact:true}).tap();
    const scannerIndex=page.waitForRequest(url=>new URL(url.url()).pathname==="/names5.json");
   await page.getByRole("link",{name:"Card Price Scanner"}).tap();
   await scannerIndex;
  }
  await context.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
