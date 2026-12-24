/* Diagnostic-only, script-free renderer A/B on the same CI runner.
 * All destructive CSS variants apply exclusively to frozen loopback QA copies.
 * These are not acceptance samples, production changes, or physical scanout. */
const assert=require('node:assert/strict');
const os=require('node:os');
const {webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const {summarize,calibrate,evaluate}=require('./support/scroll-pacing-metrics.cjs');
const {recentPrintingFeed}=require('./support/scroll-pacing-fixture.cjs');
const width=390,height=650,headed=process.env.EC_QA_HEADED==='1';
const mode=headed?'virtual-display':'headless';
const phase=process.env.EC_RENDER_ATTRIBUTION_PHASE==='chrome'?'chrome':'general';
const routes=phase==='chrome'?['#/home','#/new']:['#/home','#/new','#/deck/gisa'];
const selector='#app > main.screen';
const variants=[
  ['shell-hidden','body>#dock,body>#dock *,#app>:not(main.screen),#app>:not(main.screen) *{visibility:hidden!important;pointer-events:none!important}'],
  ['content-hidden',`${selector}>*,${selector}>* *{visibility:hidden!important;pointer-events:none!important}`],
  ['decorations-off','*,*::before,*::after{box-shadow:none!important;text-shadow:none!important;filter:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;mask-image:none!important;-webkit-mask-image:none!important}'],
  ['css-animation-paused','*,*::before,*::after{animation-play-state:paused!important}'],
  ['scrollport-promoted',`${selector}{transform:translateZ(0)!important;will-change:scroll-position!important}`],
  ['bounded-paint','[data-ec-qa-paint-bound]{contain:paint!important}']
];
const chromeVariants=[
  ['dock-hidden','body>#dock,body>#dock *{visibility:hidden!important;pointer-events:none!important}'],
  ['header-hidden','#app>:not(main.screen),#app>:not(main.screen) *{visibility:hidden!important;pointer-events:none!important}'],
  ['dock-filter-off','#dock,#dock *,#dock *::before,#dock *::after{filter:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}'],
  ['dock-shadow-off','#dock,#dock *,#dock *::before,#dock *::after{box-shadow:none!important;text-shadow:none!important}'],
  ['header-effects-off','#app>:not(main.screen),#app>:not(main.screen) *,#app>:not(main.screen) *::before,#app>:not(main.screen) *::after{box-shadow:none!important;text-shadow:none!important;filter:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}'],
  ['content-shadow-off',`${selector},${selector} *,${selector} *::before,${selector} *::after{box-shadow:none!important;text-shadow:none!important}`],
  ['dock-promoted','#dock{transform:translateZ(0)!important}'],
  ['header-promoted','#app>.bar,#app>.primary-header-frost,#app>.ec-fg-paint-plane{transform:translateZ(0)!important}']
];
const promoteScroll=`${selector}{transform:translateZ(0)!important;will-change:scroll-position!important}`;
const promoteSticky='.magic-preview-set-tabs{transform:translateZ(0)!important;will-change:scroll-position!important}';
function variantsFor(route){
 if(phase==='general')return variants;
 return route==='#/new'?[...chromeVariants,
  ['sticky-hidden','.magic-preview-set-tabs,.magic-preview-set-tabs *{visibility:hidden!important;pointer-events:none!important}'],
  ['scrollport-promoted',promoteScroll],
  ['scrollport-plus-dock',promoteScroll+'#dock{transform:translateZ(0)!important}'],
  ['scrollport-plus-sticky',promoteScroll+promoteSticky]
 ]:chromeVariants;
}
const intendedVisualParity=new Set(['scrollport-promoted','bounded-paint','dock-promoted','header-promoted','scrollport-plus-dock','scrollport-plus-sticky']);
const log=(event,detail)=>console.log(event,JSON.stringify({mode,phase,width,...detail}));
const geometry=async pane=>pane.evaluate(el=>{const r=el.getBoundingClientRect();return {range:el.scrollHeight-el.clientHeight,left:r.left,top:r.top,width:r.width,height:r.height,scrollWidth:el.scrollWidth}});
const sameGeometry=(a,b)=>Object.keys(a).every(k=>Math.abs(a[k]-b[k])<=1);
const settle=async(page,pane)=>{await pane.evaluate(el=>{el.scrollTop=0});await page.waitForTimeout(260)};
async function sample(page,pane,amount=320){
 await settle(page,pane);
 const g=await geometry(pane);
 assert(g.range>=25,'native measurement requires actual scroll room');
 await page.mouse.move(Math.round(g.left+g.width/2),Math.round(g.top+g.height*.5));
 await page.evaluate(ms=>{
  const timestamps=[],first=performance.now();let hidden=document.hidden;
  window.__qaRenderFrames=null;
  function tick(t){hidden=hidden||document.hidden;timestamps.push(t);if(performance.now()-first>=ms)window.__qaRenderFrames={timestamps,hidden};else requestAnimationFrame(tick)}
  requestAnimationFrame(tick);
 },700);
 await page.mouse.wheel(0,Math.min(amount,g.range));
 await page.waitForFunction(()=>Array.isArray(window.__qaRenderFrames?.timestamps),{},{timeout:10000,polling:100});
 const raw=await page.evaluate(()=>window.__qaRenderFrames);
 const moved=await pane.evaluate(el=>el.scrollTop);
 assert(moved>5,'native wheel did not move measured scrollport');
 return {...summarize(raw),moved,geometry:g};
}
async function idleSample(page){
 const raw=await page.evaluate(()=>new Promise(resolve=>{
  const ts=[],start=performance.now();let hidden=document.hidden;
  function tick(t){ts.push(t);hidden=hidden||document.hidden;if(performance.now()-start>=700)resolve({timestamps:ts,hidden});else requestAnimationFrame(tick)}requestAnimationFrame(tick);
 }));return summarize(raw);
}
async function settleVisibleAssets(page){
 await page.evaluate(async()=>{
  const timeout=new Promise(resolve=>setTimeout(resolve,900));
  const visible=[...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.width&&r.height&&r.bottom>0&&r.top<innerHeight+400});
  await Promise.race([Promise.allSettled([document.fonts?.ready,...visible.map(i=>i.decode())]),timeout]);
 });
}
async function screenshotAt(page,pane,y){
 await pane.evaluate((el,y)=>{el.scrollTop=y},y);await page.waitForTimeout(150);
 return page.screenshot({animations:'disabled',caret:'hide'});
}
async function pixelDiff(page,a,b){
 return page.evaluate(async ([a,b])=>{
  const read=async url=>{const i=new Image();i.src=url;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);return x.getImageData(0,0,i.width,i.height).data};
  const l=await read(a),r=await read(b);if(l.length!==r.length)throw Error('screenshot size mismatch');
  let sum=0,bad=0,max=0;for(let i=0;i<l.length;i+=4){let d=0;for(let c=0;c<3;c++){let v=Math.abs(l[i+c]-r[i+c]);sum+=v;d=Math.max(d,v)}if(d>3)bad++;max=Math.max(max,d)}
  return {mean:sum/(l.length/4*3),pctOver3:bad/(l.length/4)*100,max};
 },['data:image/png;base64,'+a.toString('base64'),'data:image/png;base64,'+b.toString('base64')]);
}
async function inventory(page){
 return page.evaluate(()=>{
  const main=document.querySelector('#app > main.screen');const out={elements:0,images:0,incompleteImages:0,sticky:0,fixed:0,filters:0,backdrop:0,shadows:0,transforms:0,willChange:0,animated:0,paintBounds:0,scrollports:0,classes:[]};
  for(const el of document.querySelectorAll('body *')){
   const s=getComputedStyle(el),r=el.getBoundingClientRect();if(s.display==='none'||!r.width||!r.height)continue;out.elements++;
   if(el.tagName==='IMG'){out.images++;if(!el.complete||!el.naturalWidth)out.incompleteImages++}
   if(s.position==='sticky')out.sticky++;if(s.position==='fixed')out.fixed++;
   if(s.filter!=='none')out.filters++;if((s.backdropFilter||s.webkitBackdropFilter||'none')!=='none')out.backdrop++;
   if(s.boxShadow!=='none'||s.textShadow!=='none')out.shadows++;
   if(s.transform!=='none')out.transforms++;if(s.willChange!=='auto')out.willChange++;if(s.animationName!=='none')out.animated++;
   if((/(auto|scroll)/.test(s.overflowX)&&el.scrollWidth>el.clientWidth+2)||(/(auto|scroll)/.test(s.overflowY)&&el.scrollHeight>el.clientHeight+2))out.scrollports++;
   // Probe containment only on already-clipped, existing positioned boxes;
   // never main, a scrollport, sticky/fixed chrome, or a video/card viewer.
   if(main?.contains(el)&&el!==main&&s.position==='relative'&&s.overflowX==='hidden'&&s.overflowY==='hidden'&&r.width>=80&&r.height>=60&&el.childElementCount&&out.paintBounds<24){
    el.setAttribute('data-ec-qa-paint-bound','');out.paintBounds++;out.classes.push(typeof el.className==='string'?el.className.slice(0,90):el.tagName);
   }
  }return out;
 });
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await webkit.launch({headless:!headed});
 try{
  const context=await browser.newContext({...devices['Desktop Safari'],viewport:{width,height},serviceWorkers:'block',reducedMotion:'no-preference'});
  await useLocalLibrary(context,'Renderer attribution QA');
  // Same deterministic offline feed fixture as the authoritative motion test.
  const publishers=new Set(['https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/releases.json','https://raw.githubusercontent.com/evercrafting/evercraft-prototype/product-data/products.json']);
  await context.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
  await context.route(u=>publishers.has(u.href)||recentPrintingFeed(u),r=>r.fulfill({status:r.request().method()==='OPTIONS'?204:503,headers:{'access-control-allow-origin':new URL(host.base).origin,'access-control-allow-credentials':'true','vary':'Origin','access-control-allow-methods':'GET, OPTIONS','access-control-allow-headers':'cache-control, pragma','cache-control':'no-store','content-type':'application/json'},body:r.request().method()==='OPTIONS'?'':'{}'}));
  const control=await context.newPage();await control.goto('about:blank');await control.bringToFront();await control.waitForTimeout(250);
  const idle=await idleSample(control);
  await control.setContent('<style>html,body{margin:0;height:100%;overflow:hidden;background:#101010}main{height:100%;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}div{height:249px;border-bottom:1px solid #272727}</style><main>'+('<div></div>'.repeat(24))+'</main>');
  const native=[];for(let i=0;i<2;i++)native.push(await sample(control,control.locator('main')));
  const calibration=calibrate(idle,native);
  const backend=await control.evaluate(()=>{
   const c=document.createElement('canvas');const gl=c.getContext('webgl');let renderer=null,vendor=null;
   if(gl){const ext=gl.getExtension('WEBGL_debug_renderer_info');renderer=gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL||gl.RENDERER);vendor=gl.getParameter(ext?.UNMASKED_VENDOR_WEBGL||gl.VENDOR);gl.getExtension('WEBGL_lose_context')?.loseContext()}
   return {renderer,vendor,ua:navigator.userAgent,dpr:devicePixelRatio,screen:{width:screen.width,height:screen.height}};
  });
  log('RENDER_DEEP_CONTROL',{calibration,idle,native,backend,runner:{platform:os.platform(),logicalCPUs:os.cpus().length,release:os.release()}});
  await control.close();
  const live=await context.newPage();
  for(const route of routes){
   await live.goto(host.base+route);await live.bringToFront();const livePane=live.locator(selector);await livePane.waitFor();await settleVisibleAssets(live);
   const liveSample=await sample(live,livePane);log('RENDER_DEEP_LIVE',{route,...liveSample,...evaluate(liveSample,calibration)});
   const html=await live.evaluate(()=>{
    const root=document.documentElement.cloneNode(true);
    for(const e of root.querySelectorAll('script,iframe,object,embed,link[rel=modulepreload],link[rel=preload][as=script]'))e.remove();
    for(const e of root.querySelectorAll('*'))for(const a of [...e.attributes])if(/^on/i.test(a.name))e.removeAttribute(a.name);
    return '<!doctype html>'+root.outerHTML;
   });
   const url=new URL('__qa_webkit_renderer_'+routes.indexOf(route),host.base).href;
   const handler=r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html});await context.route(url,handler);
   const frozen=await context.newPage();
   try{
    await frozen.goto(url);await frozen.bringToFront();const pane=frozen.locator(selector);await pane.waitFor();await settleVisibleAssets(frozen);
    const inv=await inventory(frozen),ref=await geometry(pane);
    const comparable=sameGeometry(ref,liveSample.geometry);log('RENDER_DEEP_INVENTORY',{route,comparable,live:liveSample.geometry,frozen:ref,...inv});
    // Every run uses original scroll geometry, real wheel movement and the same
    // foreground host. Reversed second pass and three original samples reveal drift.
    const tested=variantsFor(route);
    const sequence=[['original',null],...tested,['original',null],...tested.slice().reverse(),['original',null]];
    const result=[];let trial=0;
    for(const [variant,css] of sequence){
     const patch=css?await frozen.addStyleTag({content:css}):null;
     try{
      const raw=await sample(frozen,pane),row={route,variant,trial:++trial,comparable:comparable&&sameGeometry(ref,raw.geometry)&&Math.abs(raw.moved-liveSample.moved)<=2,...raw,...evaluate(raw,calibration)};
      result.push(row);log('RENDER_DEEP_SAMPLE',row);
     }finally{if(patch)await patch.evaluate(el=>el.remove())}
    }
    // Pixel-level comparison is kept outside timing windows. It establishes only
    // frozen-layout parity; real gesture/visual contracts still govern promotion.
    const base0=await screenshotAt(frozen,pane,0),base320=await screenshotAt(frozen,pane,320);
    for(const [variant,css] of tested.filter(v=>intendedVisualParity.has(v[0]))){
     const patch=await frozen.addStyleTag({content:css});
     try{
      const a=await screenshotAt(frozen,pane,0),b=await screenshotAt(frozen,pane,320);
      log('RENDER_DEEP_VISUAL',{route,variant,matchedGeometry:sameGeometry(ref,await geometry(pane)),start:await pixelDiff(frozen,base0,a),scrolled:await pixelDiff(frozen,base320,b)});
     }finally{await patch.evaluate(el=>el.remove())}
    }
    const restored=await screenshotAt(frozen,pane,0);log('RENDER_DEEP_VISUAL_CONTROL',{route,restored:await pixelDiff(frozen,base0,restored)});
   }finally{await frozen.close();await context.unroute(url,handler);await live.bringToFront()}
  }
  await context.close();log('RENDER_DEEP_DONE',{routes,acceptance:false});
 }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
