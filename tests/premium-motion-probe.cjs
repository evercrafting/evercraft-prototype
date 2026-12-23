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
  get(){const {label,sample,frames,firstRAF,stateMs,duration,longTasks,hidden,valid}=state.current;return {label,sample,frames,firstRAF,stateMs,duration,longTasks,hidden,valid};}
 };
};
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const b=await engine.launch(web?{headless:process.env.EC_QA_HEADED!=='1'}:{args:['--no-sandbox']});
 const all=[];
 try{
  const calibration=await b.newContext();await calibration.addInitScript(install);
  const cp=await calibration.newPage();await cp.goto('data:text/html,<title>Frame calibration</title><p>Control page</p>');await cp.bringToFront();await cp.waitForTimeout(500);
  await cp.evaluate(()=>window.__ecMotionTimingQA.arm('runner.blank-control',null,0,1000,true));
  await cp.waitForFunction(()=>window.__ecMotionTimingQA?.done(),{},{timeout:6500,polling:100});
  const control=summarize(await cp.evaluate(()=>window.__ecMotionTimingQA.get()));console.log('MOTION_CONTROL',JSON.stringify(control));
  await calibration.close();
  const ctx=await b.newContext({...devices[web?'iPhone 13':'Pixel 7'],viewport:{width,height:844},reducedMotion:'no-preference',serviceWorkers:'block'});
  const now=Date.now();await useLocalLibrary(ctx,'Motion timing fixture',{decks:{[fixture]:{id:fixture,name:'Motion fixture',kind:'built',cmd:['ghoulcaller-gisa'],cards:{'ghoulcaller-gisa':1,'sol-ring':1,'mana-vault':1,'cryptbreaker':1,swamp:24},pr:{},status:'draft',runs:[],notes:[],tests:[],created:now,edited:now,visibility:'private'}}});
  await ctx.addInitScript(install);
  if(process.env.EC_ARTWORK_PROOF==='1')await ctx.addInitScript(()=>{
   window.__artWorkerProof={created:0,validated:0,refreshes:0,errors:0};
   const Native=window.Worker;
   window.Worker=class extends Native{
    constructor(url,options){super(url,options);if(String(url).startsWith('blob:')){
     window.__artWorkerProof.created++;
     let header=null;this.addEventListener('message',event=>{const d=event.data;if(d?.header){header=d.header;return}if(d?.rows)return;if(d?.complete&&header){if(header.registry?.assets?.count&&header.bundle?.printings?.count)window.__artWorkerProof.validated++;else if(Object.hasOwn(header,'verified'))window.__artWorkerProof.refreshes++;else window.__artWorkerProof.errors++;return}window.__artWorkerProof.errors++});
     this.addEventListener('error',()=>window.__artWorkerProof.errors++);
    }}
   }
  });
  await ctx.route('**/*',async r=>{const req=r.request(),u=new URL(req.url()),cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'*'};if(u.origin===new URL(host.base).origin)return r.continue();if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});if(u.hostname==='cards.scryfall.io')return r.fulfill({path:path.join(process.cwd(),'img/sol-ring.webp'),contentType:'image/webp',headers:cors});if(u.pathname.endsWith('/commander-artwork.json'))return r.fulfill({path:path.join(process.cwd(),'data/commander-artwork.json'),contentType:'application/json',headers:cors});if(u.hostname==='api.scryfall.com'&&u.pathname==='/cards/collection'){const v=req.postDataJSON();return r.fulfill({json:{object:'list',data:[],not_found:v.identifiers||[]},headers:cors});}return r.fulfill({status:503,body:'{}',headers:cors});});
  const p=await ctx.newPage();await p.bringToFront();p.setDefaultTimeout(15000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const profileSession=(!web&&process.env.EC_MOTION_PROFILE==='1')?await ctx.newCDPSession(p):null;
  if(profileSession){await profileSession.send('Profiler.enable');await profileSession.send('Profiler.setSamplingInterval',{interval:1000});}
  async function sample(label,spec,n,act){
    const profile=profileSession&&['primary.home-to-decks','releases.secret-lair-to-previews'].includes(label);
    if(profile)await profileSession.send('Profiler.start');
    await p.evaluate(({label,spec,n,idle})=>window.__ecMotionTimingQA.arm(label,spec,n,idle?1000:750,idle),{label,spec,n,idle:!act});
    if(act)await act();
    await p.waitForFunction(()=>window.__ecMotionTimingQA?.done(),{},{timeout:6500,polling:100});
    if(profile){const {profile:cpu}=await profileSession.send('Profiler.stop');const counts=new Map(),nodes=new Map(cpu.nodes.map(node=>[node.id,node]));for(let i=0;i<(cpu.samples||[]).length;i++){const frame=nodes.get(cpu.samples[i])?.callFrame;if(!frame||!frame.url.includes('/app.js'))continue;const key=frame.functionName+'@'+(frame.lineNumber+1)+':'+(frame.columnNumber+1);counts.set(key,(counts.get(key)||0)+(cpu.timeDeltas?.[i]||1000)/1000);}console.log('MOTION_CPU_PROFILE',JSON.stringify({label,sample:n,top:[...counts].sort((a,b)=>b[1]-a[1]).slice(0,20)}));}
    const r=summarize(await p.evaluate(()=>window.__ecMotionTimingQA.get()));all.push(r);console.log('MOTION_SAMPLE',JSON.stringify(r));assert(r.stateMs!==null&&!r.hidden,'missing expected state or foreground: '+JSON.stringify(r));if(!r.valid)console.log('MOTION_UNDER_SAMPLED',JSON.stringify(r));
  }
  async function tap(label,loc,spec,n,force=false){await loc.waitFor({state:'visible'});await loc.scrollIntoViewIfNeeded();await sample(label,spec,n,()=>loc.tap({force}));}
  const q=s=>p.locator(s).first();
  await p.goto(host.base+'#/home',{waitUntil:'domcontentloaded'});await p.getByRole('heading',{name:'Home',exact:true}).waitFor();await p.waitForTimeout(600);
  await sample('home.startup-idle',null,0,null);await p.waitForTimeout(1500);await sample('home.warm-idle',null,0,null);
  for(let n=0;n<repeat;n++){
   await tap('home.notifications.open',q('.notify-bell'),{selector:'.notification-sheet'},n);
   await tap('home.notifications.close',q('.notification-sheet button[data-a="closesheet"]'),{any:[{selector:'.notification-sheet[data-dismissing="true"]'},{selector:'.notification-sheet',absent:true}]},n);await q('.notification-sheet').waitFor({state:'detached'});
   await tap('primary.home-to-decks',q('#dock .cap.tabs a[href="#/decks"]'),{selector:'main.decks-screen'},n);
   await tap('library.deck-menu.open',q('[data-dmore="gisa"]'),{selector:'.deck-options-sheet'},n);
   await tap('library.deck-menu.close',p.locator('.deck-options-sheet').getByRole('button',{name:'Close',exact:true}),{any:[{selector:'.deck-options-sheet[data-dismissing="true"]'},{selector:'.deck-options-sheet',absent:true}]},n);await q('.deck-options-sheet').waitFor({state:'detached'});
   await tap('primary.decks-to-cards',q('#dock .cap.tabs a[href="#/cards"]'),{selector:'main.directory-page'},n);
   await tap('primary.cards-to-forge',p.getByRole('link',{name:'Forge',exact:true}),{hash:'#/tools'},n);
   await tap('primary.forge-to-home',q('#dock .cap.tabs a[href="#/home"]'),{selector:'main.home-page'},n);
  }
  await p.goto(host.base+'#/new/previews');await q('.magic-tabs .ec-seg-indicator[data-ready="1"]').waitFor({state:'attached'});await p.waitForTimeout(500);
  const tab=(name)=>p.locator('.magic-tabs').getByText(name,{exact:true});
  for(let n=0;n<repeat;n++){
    await tap('releases.previews-to-precons',tab('Commander Precons'),{selector:'.magic-tabs :is(.on,[aria-selected="true"],[aria-pressed="true"])',text:'Commander Precons'},n);
    await tap('releases.precons-to-secret-lair',tab('Secret Lair'),{selector:'.magic-tabs :is(.on,[aria-selected="true"],[aria-pressed="true"])',text:'Secret Lair'},n);
    await tap('releases.secret-lair-to-previews',tab('Card Previews'),{selector:'.magic-tabs :is(.on,[aria-selected="true"],[aria-pressed="true"])',text:'Card Previews'},n);
  }
  await p.goto(host.base+'#/list/gisa');await q('#listmain').waitFor();await p.waitForTimeout(500);
  const original=await p.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.cards);
  const deckOptions=p.getByRole('button',{name:'Decklist options',exact:true});
  for(let n=0;n<repeat;n++){
    await tap('decklist.options.open',deckOptions,{selector:'.decklist-option-sheet'},n);
    await tap('decklist.options.close',p.getByRole('dialog',{name:'Decklist options'}).getByRole('button',{name:'Close',exact:true}),{any:[{selector:'.decklist-option-sheet[data-dismissing="true"]'},{selector:'.decklist-option-sheet',absent:true}]},n);await q('.decklist-option-sheet').waitFor({state:'detached'});
    await tap('decklist.viewer.open',p.getByRole('button',{name:/^Sol Ring.*open card detail/i}),{selector:'.viewer'},n,true);
    await tap('viewer.fullscreen.open',q('.viewer .slot:not(.side) .slide'),{selector:'.lb'},n,true);
    await tap('viewer.fullscreen.return',p.getByRole('button',{name:'Close enlarged card',exact:true}),{selector:'.lb',absent:true},n);await q('.lb').waitFor({state:'detached'});
    await tap('decklist.viewer.return',p.getByRole('button',{name:'Close and return',exact:true}),{selector:'.viewer',absent:true},n);await q('.viewer').waitFor({state:'detached'});
  }
  if(process.env.EC_EXTENDED==='1'){
   await p.goto(host.base+'#/home');await p.getByRole('heading',{name:'Home',exact:true}).waitFor();
   for(let n=0;n<repeat;n++){
    await tap('explore.open',p.locator('#capnav').getByRole('button',{name:'Explore',exact:true}),{selector:'#explore-layer'},n);
    await tap('explore.close',q('#explore-layer .explore-exit'),{selector:'#explore-layer',absent:true},n);await q('#explore-layer').waitFor({state:'detached'});
   }
   await tap('drawer.open',p.getByRole('button',{name:'Open menu',exact:true}).first(),{selector:'.drawer'},0);
   await tap('drawer.settings',p.locator('.drawer').getByRole('link',{name:'Settings',exact:true}),{hash:'#/settings'},0);
   await p.getByRole('heading',{name:'Deck Preferences',exact:true}).waitFor();
   await tap('settings.deck-analysis',p.getByRole('link',{name:/Deck analysis & recommendations/}),{hash:'#/settings/deck'},0);
   await p.goto(host.base+'#/decks');await q('main.decks-screen').waitFor();
   await tap('library.new-deck.open',p.getByRole('button',{name:'New Deck',exact:true}),{selector:'.sheet'},0);
   await tap('library.new-deck.scratch',p.getByRole('button',{name:/^Build from scratch/}),{selector:'.scratch-builder'},0);
   await tap('library.new-deck.scratch.close',q('.scratch-builder [data-a="closesheet"]'),{any:[{selector:'.scratch-builder[data-dismissing="true"]'},{selector:'.scratch-builder',absent:true}]},0);await q('.scratch-builder').waitFor({state:'detached'});
   await p.goto(host.base+'#/list/gisa');await q('#listmain').waitFor();
   for(let n=0;n<repeat;n++){
    await tap('decklist.card-menu.open',p.getByRole('button',{name:'Card actions for Sol Ring',exact:true}),{selector:'.deck-card-actions'},n);
    await sample('decklist.card-menu.close',{any:[{selector:'.deck-card-actions[data-dismissing="true"]'},{selector:'.deck-card-actions',absent:true}]},n,()=>p.mouse.click(width/2,100));
    await q('.deck-card-actions').waitFor({state:'detached'});
   }
   await p.goto(host.base+'#/play/gisa');await p.getByRole('heading',{name:'Opening hand',exact:true}).waitFor();
   await tap('playtest.draw-seven',p.getByRole('button',{name:'Draw seven',exact:true}),{any:[{selector:'.pt-dealing'},{selector:'.pt-c[data-z="h"]'}]},0);
   await p.getByRole('button',{name:'Keep 7',exact:true}).waitFor();await q('.pt-dealing').waitFor({state:'detached'});
   await tap('playtest.keep-seven',p.getByRole('button',{name:'Keep 7',exact:true}),{hash:'#/play/gisa',heading:'Goldfish table'},0);
  }
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.cards),original);
  assert.deepEqual(errors,[]);
  if(process.env.EC_ARTWORK_PROOF==='1'){const result=await p.evaluate(()=>window.__artWorkerProof);console.log('ARTWORK_WORKER_PROOF',JSON.stringify(result));assert(result.created>=2&&result.validated>=1&&result.refreshes>=1&&!result.errors,'worker did not validate bundled and refreshed catalog');}
  const valid=all.filter(r=>r.valid),issues=valid.filter(r=>r.p95>25||r.gaps50>0||r.firstRAF>50);
  console.log('MOTION_SUMMARY',JSON.stringify({engine:engine.name(),width,repeat,samples:valid.length,totalSamples:all.length,control,underSampled:all.filter(r=>!r.valid).map(r=>({label:r.label,sample:r.sample,frames:r.frames,firstRAF:r.firstRAF})),flags:issues.map(r=>({label:r.label,sample:r.sample,p95:r.p95,gaps50:r.gaps50,firstRAF:r.firstRAF})),method:process.env.EC_MOTION_PROFILE==='1'?'CPU diagnostic + virtual frame opportunities; profiled samples are not acceptance timings':'virtual frame opportunities, not physical display FPS'}));
  await ctx.close();
 }finally{await b.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
