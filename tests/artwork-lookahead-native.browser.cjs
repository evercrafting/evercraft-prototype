'use strict';
// Diagnostic only: actual app artwork pool and visibility code + actual
// browser native IO and wheel input, synthetic loopback card art. Never a
// replacement for application browser tests or physical display acceptance.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const {webkit,chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {createBoundedArtworkLookahead}=require('./support/bounded-artwork-lookahead.cjs');
const {summarize}=require('./support/scroll-pacing-metrics.cjs');
const engine=process.env.EC_RENDER_ATTRIBUTION_ENGINE==='chromium'?'chromium':'webkit';
const headed=process.env.EC_QA_HEADED==='1';
const source=fs.readFileSync('app.js','utf8');
const poolStart=source.indexOf('function Ps(url)'),poolEnd=source.indexOf('function Qn(',poolStart);
const observerStart=source.indexOf('var cardArtObserver='),ownedStart=source.lastIndexOf('const pendingCardArtTargets=new Set();',observerStart);
const observerEnd=source.indexOf('function enlargedArtwork(',observerStart);
assert(poolStart>=0&&poolEnd>poolStart&&observerStart>=0&&observerEnd>observerStart);
const exactPool='var Ye={},Xa=[],vn=0,js=4,readyArtwork=new Map();\n'+source.slice(poolStart,poolEnd);
const exactObserver=source.slice(ownedStart>=0?ownedStart:observerStart,observerEnd);
const width=390,height=650;
const log=(event,detail)=>console.log(event,JSON.stringify({engine,headed,...detail}));
function svg(id){
 const hue=(id*73)%360;
 return '<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><defs><linearGradient id="g"><stop stop-color="hsl('+hue+',75%,45%)"/><stop offset="1" stop-color="#111"/></linearGradient></defs><rect width="488" height="680" fill="url(#g)"/>'+Array.from({length:28},(_,i)=>'<rect x="'+(i*41%420)+'" y="'+(i*67%600)+'" width="60" height="60" rx="4" fill="none" stroke="#ddd" opacity=".5"/>').join('')+'</svg>';
}
(async()=>{
 const requests=new Map();
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.pathname==='/fixture'){
   const trial=url.searchParams.get('trial');
   res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});
   res.end('<!doctype html><style>html,body{margin:0;height:100%;overflow:hidden;background:#111}main{height:100%;overflow:auto;overscroll-behavior:contain;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-content:start}img{display:block;width:100%;height:245px;object-fit:cover;background:#222}</style><main class="screen">'+Array.from({length:48},(_,i)=>'<img class="cardimg" loading="lazy" decoding="async" width="488" height="680" data-id="'+i+'" src="/art/'+i+'.svg?trial='+trial+'">').join('')+'</main>');return;
  }
  const m=/^\/art\/(\d+)\.svg$/.exec(url.pathname);
  if(!m){res.writeHead(404).end();return}
  const trial=url.searchParams.get('trial'),list=requests.get(trial)||[];list.push(Number(m[1]));requests.set(trial,list);
  setTimeout(()=>{if(!res.destroyed){res.writeHead(200,{'content-type':'image/svg+xml','cache-control':'public,max-age=600'});res.end(svg(Number(m[1]))) }},180);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await(engine==='webkit'?webkit.launch({headless:!headed}):chromium.launch({headless:!headed,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 const results=[];
 try{
  for(const pattern of ['long','short'])for(const [variant,serial] of [['original',0],['candidate',1],['candidate',2],['original',3]]){
   const trial=pattern+serial;
   const ctx=await browser.newContext({...devices[engine==='webkit'?'Desktop Safari':'Pixel 7'],viewport:{width,height},serviceWorkers:'block',reducedMotion:'no-preference'});
   try{
    await ctx.route(u=>u.origin!==origin,r=>r.abort());
    const page=await ctx.newPage();await page.goto(origin+'/fixture?trial='+trial);await page.bringToFront();
    await page.addScriptTag({content:exactPool+'\n'+exactObserver+'\nwindow.__lookaheadFactory='+createBoundedArtworkLookahead.toString()+';'});
    const supported=await page.evaluate(({variant})=>{
     const root=document.querySelector('main'),images=[...root.querySelectorAll('img')],seen=new Set(),entered=[],requests=[],offsets=[];
     let armed=false,quietUntil=0,candidate;
     const nativeZn=Zn;
     Zn=(urls,urgent)=>{requests.push({urls:[...urls],urgent:!!urgent,at:performance.now()});return nativeZn(urls,urgent)};
     const visible=new IntersectionObserver(entries=>{
      for(const entry of entries){
       if(!entry.isIntersecting)continue;
       const img=entry.target;
       if(seen.has(img))continue;
       seen.add(img);
       if(armed)entered.push({id:Number(img.dataset.id),ready:!!(img.complete&&img.naturalWidth),cached:readyArtwork.has(img.currentSrc||img.src)});
       candidate?.retire(img);
      }
     },{root,threshold:.1});
     warmVisibleCardArt(root);
     if(variant==='candidate')candidate=window.__lookaheadFactory({
      Observer:IntersectionObserver,requestIdle:window.requestIdleCallback?.bind(window),cancelIdle:window.cancelIdleCallback?.bind(window),
      isPaused:()=>document.hidden||performance.now()<quietUntil,
      warm:url=>Zn([url],false)
     });
     images.forEach(img=>{visible.observe(img);candidate?.observe(img)});
     // Diagnostic input activity only; product implementation must reuse its
     // existing quiet-input hook rather than add a new scroll loop.
     const note=()=>{quietUntil=performance.now()+220};
     root.addEventListener('wheel',note,{passive:true});root.addEventListener('scroll',()=>{note();if(armed)offsets.push(root.scrollTop)},{passive:true});
     window.__qaArt={
      start(){armed=true;const timestamps=[],start=performance.now();let peak=0;
       function tick(t){timestamps.push(t);peak=Math.max(peak,Xa.length);if(performance.now()-start>=1250)window.__artFrames={timestamps,hidden:document.hidden,peak};else requestAnimationFrame(tick)}
       requestAnimationFrame(tick)},
      read(){return {entered,requests,offsets,stats:candidate?.stats(),frames:window.__artFrames,exact:images.every(img=>img.getAttribute('src').startsWith('/art/'+img.dataset.id+'.svg?')),moved:root.scrollTop}},
      dispose(){candidate?.dispose();visible.disconnect()}
     };
     return {scrollMargin:'scrollMargin'in IntersectionObserver.prototype,idle:typeof window.requestIdleCallback==='function',candidate:!!candidate};
    },{variant});
    await page.waitForTimeout(450);
    await page.mouse.move(width/2,height/2);
    await page.evaluate(()=>window.__qaArt.start());
    if(pattern==='long')await page.mouse.wheel(0,1250);
    else for(const delta of [180,-60,180,-60,220,-80]){await page.mouse.wheel(0,delta);await page.waitForTimeout(110)}
    await page.waitForFunction(()=>!!window.__artFrames,{},{timeout:10000,polling:100});
    const record=await page.evaluate(()=>window.__qaArt.read());
    const sample=summarize(record.frames),traffic=requests.get(trial)||[];
    assert(record.moved>5&&record.entered.length>0,'native input must expose new artwork: '+JSON.stringify({trial,moved:record.moved,entered:record.entered.length}));
    assert(record.exact,'all exact displayed source identities must survive');
    const low=record.requests.filter(x=>!x.urgent);
    assert(variant==='original'?low.length===0:low.length<=6,'candidate prefetch is bounded');
    const directions=record.offsets.slice(1).map((x,i)=>Math.sign(x-record.offsets[i])).filter(Boolean);
    const reversals=directions.slice(1).filter((x,i)=>x!==directions[i]).length;
    const row={pattern,variant,serial,supported,moved:record.moved,entered:record.entered.map(x=>x.id).sort((a,b)=>a-b),reversals,patternValid:pattern==='long'||reversals>=2,
     readiness:record.entered.filter(x=>x.ready).length/record.entered.length,
     cacheBeforeView:record.entered.filter(x=>x.cached).length/record.entered.length,
     lowCalls:low.length,urgentCalls:record.requests.filter(x=>x.urgent).length,networkRequests:traffic.length,
     distinctRequests:new Set(traffic).size,pendingPeak:record.frames.peak,...sample};
    results.push(row);log('ART_LOOKAHEAD_NATIVE_SAMPLE',row);
    await page.evaluate(()=>window.__qaArt.dispose());
   }finally{await ctx.close()}
  }
  // Diagnostic admission only: same movement and visible artwork identity,
  // improved readiness on both repeats, no pacing or urgent-request penalty.
  const eligibility=['long','short'].every(pattern=>{
   const rows=results.filter(x=>x.pattern===pattern),control=rows.filter(x=>x.variant==='original'),trial=rows.filter(x=>x.variant==='candidate');
   return rows.every(x=>x.patternValid&&x.valid&&x.frames>=20&&Math.abs(x.moved-control[0].moved)<=3&&JSON.stringify(x.entered)===JSON.stringify(control[0].entered))&&
     trial.every(x=>x.supported.candidate&&x.readiness>=Math.max(...control.map(y=>y.readiness))+.10&&x.p95<=Math.max(...control.map(y=>y.p95))+1&&x.max<=Math.max(...control.map(y=>y.max))+1&&
       x.urgentCalls<=Math.max(...control.map(y=>y.urgentCalls))&&x.networkRequests<=Math.max(...control.map(y=>y.networkRequests))+6);
  });
  log('ART_LOOKAHEAD_NATIVE_RESULT',{eligibility,acceptance:false,rows:results.length});
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error);process.exitCode=1});
