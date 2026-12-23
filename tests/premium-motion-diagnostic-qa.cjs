/* QA-only: actual input events and rAF scheduling on an exact local fixture.
 * This measures main-thread frame opportunities, not physical display scanout.
 * No production accounts, network writes, telemetry, or runtime modification. */
const assert=require('node:assert/strict'), path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require(path.join(process.cwd(),'tests/support/local-home-screen.cjs'));
const web=process.env.EVERCRAFT_QA_ENGINE==='webkit';
const engine=web?webkit:chromium;
const repeat=Number(process.env.EC_MOTION_REPEAT||3);
const width=Number(process.env.EC_MOTION_WIDTH||390);
const fixture='gisa';
function quantile(values,q){const a=[...values].sort((a,b)=>a-b);return a.length?a[Math.min(a.length-1,Math.ceil(a.length*q)-1)]:null}
function summarize(r){
 const ms=r.frames.slice(1).map((x,i)=>x-r.frames[i]);
 const round=x=>x===null?null:Math.round(x*100)/100;
 return {label:r.label,sample:r.sample,frames:ms.length,median:round(quantile(ms,.5)),p95:round(quantile(ms,.95)),max:round(ms.length?Math.max(...ms):null),gaps25:ms.filter(v=>v>25).length,gaps50:ms.filter(v=>v>50).length,firstRAF:round(r.firstRAF),stateMs:round(r.stateMs),duration:round(r.duration),longTasks:r.longTasks,hidden:r.hidden,valid:r.valid};
}
const install=()=>{
 const perf=performance;
 const state={current:null};
 function matches(spec){if(!spec)return true;if(spec.any)return spec.any.some(matches);const n=spec.selector?document.querySelector(spec.selector):null;
  if(spec.hash&&location.hash!==spec.hash)return false;if(spec.heading&&![...document.querySelectorAll('h1,h2,h3,[role=heading]')].some(el=>el.textContent.trim()===spec.heading))return false;
  if(spec.selector){if(spec.absent)return !n;if(!n)return false;if(spec.text&&n.textContent.trim()!==spec.text)return false;if(spec.attr&&n.getAttribute(spec.attr)!==spec.value)return false;}
  return true;
 }
 function stop(r){if(r.done)return;r.done=true;r.duration=performance.now()-r.start;r.valid=!r.hidden&&r.frames.length>=10&&r.stateMs!==null;r.observer?.disconnect();clearTimeout(r.timer);}
 function begin(r){if(r.start!==null)return;r.start=perf.now();r.stateMs=matches(r.spec)?0:null;
  if(typeof PerformanceObserver!=='undefined'&&PerformanceObserver.supportedEntryTypes?.includes('longtask')){try{r.observer=new PerformanceObserver(l=>{r.longTasks+=l.getEntries().filter(e=>e.startTime>=r.start).length});r.observer.observe({type:'longtask'});}catch{}}
  const tick=t=>{if(r.done)return;const now=perf.now();if(document.hidden)r.hidden=true;if(r.firstRAF===null)r.firstRAF=now-r.start;r.frames.push(t);if(r.stateMs===null&&matches(r.spec))r.stateMs=now-r.start;if(now-r.start>=r.window){stop(r);return;}requestAnimationFrame(tick);};
  r.timer=setTimeout(()=>stop(r),r.window+3000);requestAnimationFrame(tick);
 }
 const onInput=()=>{const r=state.current;if(r&&!r.done&&r.start===null)begin(r);};
 for(const e of ['pointerdown','touchstart','click','keydown'])addEventListener(e,onInput,{capture:true,passive:true});
 window.__ecMotionTimingQA={
  arm(label,spec,sample,duration=750,idle=false){if(state.current&&!state.current.done)throw Error('prior sample active');if(!idle&&matches(spec))throw Error('expected state already present '+label);const r={label,sample,spec,window:duration,frames:[],firstRAF:null,stateMs:null,start:null,done:false,hidden:document.hidden,longTasks:0,valid:false};state.current=r;if(idle)begin(r);},
  done(){return !!state.current?.done},
  get(){const {label,sample,frames,firstRAF,stateMs,duration,longTasks,hidden,valid,start}=state.current;return {label,sample,frames,firstRAF,stateMs,duration,longTasks,hidden,valid,start};}
 };
};

// Each cold sample is a new context; warm release-tab samples follow only
// after the package and publisher finish. Synthetic public catalog only.
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const b=await engine.launch(web?{headless:process.env.EC_QA_HEADED!=='1'}:{args:['--no-sandbox']});
 const results=[];
 const raw=JSON.parse(require('node:fs').readFileSync('data/commander-artwork.json','utf8'));
 raw.source={kind:'scryfall-default-cards',updatedAt:new Date(Math.max(Date.now(),Date.parse(raw.source.updatedAt)+1000)).toISOString()};
 try{
  const calibration=await b.newContext();await calibration.addInitScript(install);
  const cp=await calibration.newPage();await cp.goto('data:text/html,<title>Frame calibration</title><p>Control page</p>');await cp.bringToFront();await cp.waitForTimeout(500);
  await cp.evaluate(()=>window.__ecMotionTimingQA.arm('runner.blank-control',null,0,1000,true));
  await cp.waitForFunction(()=>window.__ecMotionTimingQA?.done(),{},{timeout:6500,polling:100});
  const control=summarize(await cp.evaluate(()=>window.__ecMotionTimingQA.get()));console.log('FOCUSED_CONTROL',JSON.stringify(control));await calibration.close();
  if(process.env.EC_MOTION_STRICT==='1')assert(control.valid&&control.p95<=20&&!control.gaps50,'runner control exceeds 60Hz target; this is not an acceptance run');
  for(let iteration=0;iteration<3;iteration++){
   const ctx=await b.newContext({...devices[web?'iPhone 13':'Pixel 7'],viewport:{width,height:844},reducedMotion:'no-preference',serviceWorkers:'block'});
   const now=Date.now(),cards={'ghoulcaller-gisa':1,'sol-ring':1,'mana-vault':1,'cryptbreaker':1,swamp:24};
   await useLocalLibrary(ctx,'Motion timing fixture',{decks:{[fixture]:{id:fixture,name:'Motion fixture',kind:'built',cmd:['ghoulcaller-gisa'],cards,pr:{},status:'draft',runs:[],notes:[],tests:[],created:now,edited:now,visibility:'private'}}});
   await ctx.addInitScript(install);
   await ctx.addInitScript(()=>{
    window.__work={posts:[],receives:[],completes:0,invalid:0};
    const Native=window.Worker;
    window.Worker=class extends Native{
     constructor(url,options){super(url,options);if(String(url).startsWith('blob:')){
      this.addEventListener('message',e=>{if(e.data?.complete)window.__work.completes++;if(e.data?.invalid)window.__work.invalid++});
     }}
     set onmessage(fn){
      if(typeof fn!=='function'){super.onmessage=fn;return}
      const self=this;super.onmessage=function(e){const start=performance.now();try{return fn.call(self,e)}finally{const end=performance.now();if(String(e.data?.section||'')||e.data?.header||e.data?.complete)window.__work.receives.push({start,end,section:e.data?.section,field:e.data?.field,count:e.data?.rows?.length,header:!!e.data?.header,complete:!!e.data?.complete})}};
     }
     get onmessage(){return super.onmessage}
     postMessage(data,...args){const t=performance.now();super.postMessage(data,...args);window.__work.posts.push({kind:data?.kind,bootstrap:!!data?.bootstrap,t,duration:performance.now()-t});}
    }
   });
   await ctx.route('**/*',async r=>{const req=r.request(),u=new URL(req.url()),cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'*'};if(u.origin===new URL(host.base).origin)return r.continue();if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});if(u.hostname==='cards.scryfall.io')return r.fulfill({path:path.join(process.cwd(),'img/sol-ring.webp'),contentType:'image/webp',headers:cors});if(u.pathname.endsWith('/commander-artwork.json'))return r.fulfill({json:raw,headers:cors});if(u.hostname==='api.scryfall.com'&&u.pathname==='/cards/collection')return r.fulfill({json:{object:'list',data:[],not_found:req.postDataJSON()?.identifiers||[]},headers:cors});return r.fulfill({status:503,body:'{}',headers:cors});});
   const p=await ctx.newPage();await p.bringToFront();p.setDefaultTimeout(18000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
   async function tap(label,loc,spec,n){
    await loc.waitFor({state:'visible'});await loc.scrollIntoViewIfNeeded();
    await p.evaluate(({label,spec,n})=>window.__ecMotionTimingQA.arm(label,spec,n),{label,spec,n});
    await loc.tap();
    await p.waitForFunction(()=>window.__ecMotionTimingQA?.done(),{},{timeout:6500,polling:100});
    const raw=await p.evaluate(()=>window.__ecMotionTimingQA.get());const r=summarize(raw);results.push(r);console.log('FOCUSED_SAMPLE',JSON.stringify(r));assert(r.valid,'invalid timing sample');
    if(label==='cold.home-to-library'){
      const trace=await p.evaluate(()=>({work:window.__work,resources:performance.getEntriesByType('resource').filter(e=>e.name.includes('commander-artwork')).map(e=>({name:new URL(e.name).pathname,start:e.startTime,end:e.responseEnd,duration:e.duration}))}));
      const long=raw.frames.slice(1).map((end,i)=>({start:raw.frames[i],end,gap:end-raw.frames[i]})).filter(g=>g.gap>25);
      const phases=trace.work.posts.filter(p=>p.kind!=='pull');
      console.log('COLD_DIAGNOSTIC',JSON.stringify({iteration:n,start:raw.start,frames:long.map(g=>({...g,received:trace.work.receives.filter(e=>e.start>=g.start&&e.start<=g.end).length,rxMs:trace.work.receives.filter(e=>e.start>=g.start&&e.start<=g.end).reduce((t,e)=>t+e.end-e.start,0)})),phases,resources:trace.resources,receives:trace.work.receives.length}));
    }
   }
   const q=s=>p.locator(s).first();
   await p.goto(host.base+'#/home',{waitUntil:'domcontentloaded'});await p.getByRole('heading',{name:'Home',exact:true}).waitFor();await p.waitForTimeout(3000);
   await tap('cold.home-to-library',q('#dock .cap.tabs a[href="#/decks"]'),{selector:'main.decks-screen'},iteration);
   // Wait for this build's exact Library artwork, not a particular worker implementation.
   await p.waitForFunction(()=>{const tile=document.querySelector('[data-commander-cover-deck="gisa"][data-commander-cover-surface="tile"]');return !!tile?.dataset.commanderCoverPresentation?.endsWith('|ready')},{},{timeout:30000});
   const work=await p.evaluate(()=>window.__work);console.log('FOCUSED_WORKER',JSON.stringify({iteration,posts:work.posts.filter(p=>p.kind!=='pull'),received:work.receives.length,completes:work.completes,invalid:work.invalid}));assert.equal(work.invalid,0);
   await tap('warm.library-to-home',q('#dock .cap.tabs a[href="#/home"]'),{selector:'main.home-page'},iteration);
   await tap('warm.home-to-library',q('#dock .cap.tabs a[href="#/decks"]'),{selector:'main.decks-screen'},iteration);
   if(iteration===2){
    await p.goto(host.base+'#/new/previews');await q('.magic-tabs .ec-seg-indicator[data-ready="1"]').waitFor({state:'attached'});await p.waitForTimeout(500);
    const tab=name=>p.locator('.magic-tabs').getByText(name,{exact:true});
    for(let n=0;n<5;n++){
     await tap('previews-to-precons',tab('Commander Precons'),{selector:'.magic-tabs :is(.on,[aria-selected="true"],[aria-pressed="true"])',text:'Commander Precons'},n);
     await tap('precons-to-secret-lair',tab('Secret Lair'),{selector:'.magic-tabs :is(.on,[aria-selected="true"],[aria-pressed="true"])',text:'Secret Lair'},n);
     await tap('secret-lair-to-previews',tab('Card Previews'),{selector:'.magic-tabs :is(.on,[aria-selected="true"],[aria-pressed="true"])',text:'Card Previews'},n);
    }
   }
   assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.cards),cards);assert.deepEqual(errors,[]);await ctx.close();
  }
  const flags=results.filter(r=>r.p95>20||r.gaps50>0||r.firstRAF>50);console.log('FOCUSED_SUMMARY',JSON.stringify({engine:engine.name(),samples:results.length,flags,method:'virtual foreground frames, not physical display FPS'}));
  if(process.env.EC_MOTION_STRICT==='1')assert.deepEqual(flags,[],'motion acceptance target missed');
 }finally{await b.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
