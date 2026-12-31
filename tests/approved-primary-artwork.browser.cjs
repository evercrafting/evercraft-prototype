const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {PNG}=require(process.env.EVERCRAFT_PNGJS||'pngjs');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const routes={home:['mountain-kingdom','#home-title'],new:['cosmic-vortex-painted','.magic-screen #cards-title'],cards:['forgotten-realm','#cards-title'],decks:['golden-athenaeum','#deck-library-title .deck-library-label'],tools:['dwarven-citadel','.tools-hero h1']};
async function inspect(page,slug,title,width,save){
  await page.locator('.primary-five-banner img').evaluate(im=>im.decode());
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame)});
  const b=await page.evaluate(title=>{
    const q=s=>document.querySelector(s), box=e=>{const p=e.getBoundingClientRect();return [p.x,p.y,p.width,p.height,p.bottom]};
    const image=q('.primary-five-banner img'),screen=q('#app>main'),bar=q('#app>.bar'),frost=q('.primary-header-frost'),style=getComputedStyle(image);
    const heading=q(title), type=getComputedStyle(heading),below=image.parentNode.nextElementSibling;
    return {image:box(image),bar:box(bar),title:box(heading),typography:[type.fontFamily,type.fontSize,type.fontWeight],below:below&&box(below),screen:box(screen),scroll:screen.scrollHeight-screen.clientHeight,
      pictures:screen.querySelectorAll('.primary-five-banner img').length,source:image.currentSrc,fit:style.objectFit,fx:style.filter,
      position:style.position,above:image.parentNode.previousElementSibling&&image.parentNode.previousElementSibling.className,
      glass:frost?getComputedStyle(frost).backdropFilter:null,glassShown:frost?getComputedStyle(frost).display:null,sharp:[...bar.querySelectorAll('.brand,.ib,.avbtn')].every(e=>getComputedStyle(e).filter==='none'&&getComputedStyle(e).backdropFilter==='none'),
      credits:q('.tools-credits')&&box(q('.tools-credits')),homeCredits:!!q('.evercraft-footer-panel a[href]'),tiles:q('.tools-grid')&&box(q('.tools-grid')),
      tools:[...screen.querySelectorAll('.tools-tile')].map(tile=>{const head=getComputedStyle(tile.querySelector('h2')),body=getComputedStyle(tile.querySelector('p'));return [head.fontSize,head.fontWeight,body.fontSize]})};
  },title);
  assert.equal(b.pictures,1);
  assert.equal(b.above,null,'In-flow art is the first ordinary page element');
  assert.equal(b.image[2],width); assert(Math.abs(b.image[3]-Math.max(210,Math.min(360,width*.55)))<1.5);
  assert(Math.abs(b.image[1]-b.bar[4])<=1,'Artwork starts immediately after safe-area navigation');
  assert(b.below&&b.below[1]>=b.image[4]-1,'Controls and content begin below the picture');
  assert(b.title[1]>b.image[1]&&b.image[4]-b.title[4]>=12&&b.image[4]-b.title[4]<=20&&Math.abs(b.title[0]-Math.max(12,Math.min(28,width*.03)))<=1.5,'The route title sits on the shared lower-left artwork baseline');
  assert(b.fit==='cover'&&b.fx==='none'&&b.position==='absolute'&&b.sharp&&(title==='.tools-hero h1'?b.glass===null:b.glass.includes('blur(16px)')&&b.glassShown==='none'));
  assert.match(b.source,new RegExp('/img/primary-3x2/'+slug+'-(888|1290|1674)\\.webp$'));
  if(save){
    const a=PNG.sync.read(await page.screenshot({path:save,scale:'css'}));const sample=[];
    for(let y=Math.ceil(b.image[1])+4;y<b.image[4]-4;y+=8)
      for(let x=4;x<width-4;x+=8){const i=(a.width*y+x)*4; sample.push(.213*a.data[i]+.715*a.data[i+1]+.072*a.data[i+2]);}
    const m=sample.reduce((x,y)=>x+y)/sample.length;
    assert(sample.reduce((a,b)=>a+(b-m)**2,0)/sample.length>150,'Image was actually painted in the screenshot');
  }
  return b;
}
(async()=>{
 // DNS/TLS warm-up hints bypass Playwright request routing. Strip only
 // speculative remote connects from synthetic fixture HTML; artwork, CSS,
 // JS and the rendered content remain the exact candidate bytes.
 const transform=(name,bytes)=>name==='/index.html'?
   bytes.toString('utf8').replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,''):bytes;
 const server=await serveHomeScreen(()=>process.cwd(),{transform}); const origin=new URL(server.base).origin;
 const mode=process.env.ENGINE||'chromium';
 const browser=await (mode==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 const folder=process.env.SHOTS;
 if(folder)await fs.mkdir(folder,{recursive:true});
 try{
 for(const width of (process.env.EVERCRAFT_ARTWORK_WIDTHS||'320,390,430').split(',').map(Number)){
   const {height,top}=width===320?{height:568,top:20}:width===390?{height:844,top:47}:{height:932,top:59};
   const context=await browser.newContext({...devices['iPhone 13'],viewport:{width,height},deviceScaleFactor:Number(process.env.EVERCRAFT_ARTWORK_DPR||1),serviceWorkers:'block',reducedMotion:'reduce'});
   await context.addInitScript(({top})=>{Object.defineProperty(navigator,'standalone',{value:true});window.__EC5_INSTALLED_LOCAL_SHELL=true;document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.setProperty('--sat',top+'px'));},{top});
   await useLocalLibrary(context,'Art QA'); await context.route(u=>u.origin!==origin,r=>r.abort());
   const page=await context.newPage();
   let sharedTypography;
   for(const [route,[slug,title]] of Object.entries(routes)){
     await page.goto(server.base+'#/'+route,{waitUntil:'domcontentloaded'});
     const result=await inspect(page,slug,title,width,folder&&folder+'/'+width+'-'+route+'.png');
     assert(parseFloat(result.typography[1])>=30&&parseFloat(result.typography[1])<=32,
       "Primary headings stay in the compact readable size band");
     assert(Number(result.typography[2])>=650&&Number(result.typography[2])<=700&&/Inter/i.test(result.typography[0]),
       "Use the shared Inter title weight without changing the wordmark");
     if(sharedTypography)assert.deepEqual(result.typography,sharedTypography,"primary headings share size, family and weight");
     else sharedTypography=result.typography;
     console.log(width,route,JSON.stringify(result));
     if(route==='tools'){assert.equal(result.tools.length,0,'Forge contains Analysis, not utility tiles');assert.equal(await page.locator('.forge-analysis-decks').count(),1);}
     if(route==='home')assert(result.homeCredits,"The approved Home legal and credits footer remains reachable");
     if(route==='tools'){
       const chooser=page.locator(".forge-analysis-decks");assert.equal(await chooser.count(),1);
       const reachable=await chooser.locator("a").last().evaluate(el=>{el.scrollIntoView({block:"end"});const rect=el.getBoundingClientRect();return rect.bottom<=document.querySelector("#dock .cap").getBoundingClientRect().top+1});
       assert(reachable,"Small windows can reach the last Forge deck above the dock");
       assert.equal(result.credits,null,"The legal/credits footer stays on Home");
     }
   }
   await page.goto(server.base+'#/utilities');await page.locator('.tools-grid').waitFor();
   const utilityTiles=await page.locator('.tools-tile').evaluateAll(tiles=>tiles.map(tile=>{const h=getComputedStyle(tile.querySelector('h2')),p=getComputedStyle(tile.querySelector('p')),r=tile.getBoundingClientRect();return [parseFloat(h.fontSize),Number(h.fontWeight),parseFloat(p.fontSize),r.height,r.right<=innerWidth+1]}));
   assert.equal(utilityTiles.length,2);assert(utilityTiles.every(([name,weight,copy,height,inside])=>name>=16&&name<=17&&weight===650&&copy>=13&&copy<=15&&height>=44&&inside));
   if(width===390){
     for(const tool of ['scan','ask']){
       await page.locator('.tools-tile-'+tool).click();
       await page.locator('.tool-workspace-'+tool).waitFor();
       assert.equal(await page.locator('.primary-five-banner').count(),0);
       await page.goBack(); await page.locator('.tools-grid').waitFor();
     }
     await page.goto(server.base+'#/new',{waitUntil:'domcontentloaded'});
     // Wait for the SPA destination and installed safe-area layout rather than
     // measuring the outgoing Forge header between hash change and mount.
     await page.locator('.magic-screen').waitFor();
     await page.waitForFunction(expected=>Math.abs(document.querySelector('#app>.bar .bar-row').getBoundingClientRect().top-expected)<=1,top);
     const fixedTop=await page.locator('#app>.bar .bar-row').evaluate(e=>e.getBoundingClientRect().top);
     await page.locator('#app>main').evaluate(e=>{e.scrollTop=370});
     const position=await page.locator('#app>main').evaluate(e=>e.scrollTop);
     assert(position>180);
     const art=await page.locator('.primary-five-banner').evaluate(e=>e.getBoundingClientRect().top);
     assert(art<fixedTop,'Art naturally scrolls behind unchanged fixed chrome');
     assert.equal(await page.locator('#app>.bar .bar-row').evaluate(e=>e.getBoundingClientRect().top),fixedTop);
     await page.goto(server.base+'#/home');await page.locator('#home-title').waitFor();
     await page.goBack();
     await page.locator('.magic-screen').waitFor();
     assert.equal(await page.locator('#app>main').evaluate(e=>e.scrollTop),position,'Discovery route’s existing restoration survives the layout change');
     await page.locator('.notify-bell').click();
     await page.locator('.notification-sheet').waitFor();
     assert.equal(await page.locator('.primary-header-frost:visible').count(),0,'Overlay does not inherit unrelated header frost');
   }
   await context.close();
 }
 }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
