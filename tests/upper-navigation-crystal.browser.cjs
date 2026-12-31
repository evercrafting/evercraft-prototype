/* Local signed-in fixture only; no production mutations or requests. */
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {PNG}=require(process.env.EVERCRAFT_PNGJS||'pngjs');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const scrolling=['home','decks','cards','new'];
const deckRoutes=['deck','list','analysis','upgrades','play'];
const engine=process.env.ENGINE||'chromium';
const widths=(process.env.EVERCRAFT_QA_WIDTHS||'320,390,430').split(',').map(Number);
const raf=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
async function topState(page){
 return page.evaluate(()=>{
   const bar=document.querySelector('#app>.bar,#app .list-chrome>.bar'),row=bar?.querySelector('.bar-row'),glass=document.querySelector('#app>.primary-header-frost');
   const image=document.querySelector('.primary-five-banner > img');
   const bounds=node=>{const b=node?.getBoundingClientRect();return b?[b.x,b.y,b.width,b.height]:null;};
   return {bar:bounds(bar),row:bounds(row),art:bounds(image),route:bar?.dataset.shellChrome,
     filter:bar&&getComputedStyle(bar).backdropFilter,opacity:row&&getComputedStyle(row).opacity,
     transform:row&&getComputedStyle(row).transform,tint:bar&&getComputedStyle(bar).backgroundColor,
     glass:glass&&getComputedStyle(glass).display,blur:glass&&getComputedStyle(glass).backdropFilter,navLayer:bar&&getComputedStyle(bar).zIndex,glassLayer:glass&&getComputedStyle(glass).zIndex,dockLayer:getComputedStyle(document.getElementById('dock')).zIndex,
     count:document.querySelectorAll('.primary-header-frost').length,
     dock:bounds(document.getElementById('dock'))};
 });
}
function contrast(png,x0,x1,y0,y1){
 const rows=[];
 for(let y=y0;y<y1;y++){
   const values=[];
   for(let x=x0;x<x1;x++)values.push(png.data[(png.width*y+x)*4+1]);
   const avg=values.reduce((a,b)=>a+b,0)/values.length;
   rows.push(values.reduce((a,b)=>a+(b-avg)**2,0)/values.length);
 }
 return Math.sqrt(rows.reduce((a,b)=>a+b,0)/rows.length);
}
function whiteCore(png,box){
 const [x0,y0,w,h]=box;const out=new Set();
 for(let y=Math.floor(y0);y<Math.floor(y0+h);y++)for(let x=Math.floor(x0);x<Math.floor(x0+w);x++){
   const k=(png.width*y+x)*4;
   if(png.data[k]>225&&png.data[k+1]>220&&png.data[k+2]>211)out.add(k);
 }
 return out;
}
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd()); const origin=new URL(server.base).origin;
 const browser=await(engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 const prefix=process.env.SHOTS;if(prefix)await fs.mkdir(prefix,{recursive:true});
 try{
 for(const width of widths){
   const [height,safe]=width===320?[568,20]:width===390?[844,47]:[932,59];
   const context=await browser.newContext({...devices['iPhone 13'],viewport:{width,height},deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce'});
   await useLocalLibrary(context,'Chrome QA');await context.route(u=>u.origin!==origin,r=>r.abort());
   await context.addInitScript(top=>{
     Object.defineProperty(navigator,'standalone',{value:true});
     const viewport=new EventTarget();Object.assign(viewport,{height:innerHeight,offsetTop:0,scale:1});
     Object.defineProperty(window,'visualViewport',{configurable:true,value:viewport});
     document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.setProperty('--sat',top+'px'));
   },safe);
   const page=await context.newPage();page.setDefaultTimeout(22000);
   async function visit(route){
     await page.goto(server.base+'#/'+route,{waitUntil:'domcontentloaded'});
     await page.locator('#app>main.screen').waitFor();
   }
   // Real installed-route owners, not just the isolated material fixture.
   await visit('home');
   const dock=page.locator('#dock .cap-in').first();
   const paint=async el=>el.evaluate(e=>{
     const p=getComputedStyle(e,'::before'),fg=getComputedStyle(e);
     return {color:p.backgroundColor,blur:p.backdropFilter||p.webkitBackdropFilter,foreground:fg.backdropFilter||fg.webkitBackdropFilter};
   });
   await dock.waitFor();
   const dockPaint=await paint(dock);
   assert.equal(dockPaint.color,'rgba(16, 18, 20, 0.78)',"real bottom bar uses the historical smoked-glass color");
   assert.match(dockPaint.blur,/blur\(/);assert.equal(dockPaint.foreground,'none');
   await page.getByRole('button',{name:'Open menu',exact:true}).press('Enter');
   const drawer=page.locator('body > .drawer[data-shell-overlay].on');
   await drawer.waitFor();
   const drawerPaint=await paint(drawer);
   assert.equal(drawerPaint.color,'rgba(16, 18, 20, 0.78)',"real sidebar uses the historical smoked-glass color");
   assert.match(drawerPaint.blur,/blur\(/);assert.equal(drawerPaint.foreground,'none');
   await drawer.getByRole('button',{name:'Close menu',exact:true}).press('Enter');await drawer.waitFor({state:'detached'});
   for(const route of [...scrolling,'tools']){
     await visit(route);
     await page.locator('.primary-five-banner img').evaluate(i=>i.decode());
     await page.evaluate(raf);
     const first=await topState(page);
     assert.equal(first.bar[3],safe+55);assert.equal(first.art[1],first.bar[3]);
     assert.equal(first.route,route==='tools'?'context':'primary');
     assert.equal(first.navLayer,'20');assert.equal(first.dockLayer,'45');
     if(route!=='tools')assert.equal(first.glassLayer,'19');
     assert.equal(first.filter,'none');assert.equal(first.tint,'rgb(16, 16, 16)');
     assert.equal(first.transform,'none');assert.equal(first.opacity,'1');
     assert.equal(first.count,route==='tools'?0:1);
     if(route==='tools'){
       const chooser=page.locator('.forge-analysis-decks');await chooser.waitFor();
       const reachable=await chooser.locator('a').last().evaluate(e=>{e.scrollIntoView({block:'end'});return e.getBoundingClientRect().bottom<=document.querySelector('#dock .cap').getBoundingClientRect().top+1});
       assert(reachable,'Forge deck choices remain reachable above the dock');
       await page.goto(server.base+'#/utilities');await page.locator('.tools-grid').waitFor();
       const delta=await page.locator('#app>main').evaluate(e=>e.scrollHeight-e.clientHeight);
       assert(width===320?delta>=0:delta<=1,'Relocated utilities retain compact layout');
       continue;
     }
     assert.equal(first.glass,'none');
     if(prefix)await page.screenshot({path:prefix+'/'+width+'-'+route+'-rest.png',scale:'css'});
     await page.locator('#app>main').evaluate(e=>{e.scrollTop=145});
     await page.waitForFunction(()=>document.querySelector('#app>.bar').classList.contains('scrolled'));
     const move=await topState(page);
     assert.equal(move.glass,'block');
     assert.match(move.blur,/blur\(16px\)/);
     assert.equal(move.tint,'rgba(0, 0, 0, 0)');
     assert.deepEqual(move.bar,first.bar); assert.deepEqual(move.row,first.row);assert.deepEqual(move.dock,first.dock);
     assert.equal(move.transform,'none');assert.equal(move.filter,'none');
     if(prefix)await page.screenshot({path:prefix+'/'+width+'-'+route+'-scroll.png',scale:'css'});
   }
   for(const r of deckRoutes){
     await visit(r+'/gisa');
     const top=await topState(page);
     assert.equal(top.route,'deck',r);assert(top.bar[3]<=safe+49,r+' '+JSON.stringify(top));
     assert.equal(top.count,0);assert.equal(top.filter,'none');
   }
   if(width===320){
     await visit('home');
     await page.locator('.notify-bell').press('Enter');
     const sheet=page.locator('.notification-sheet');
     await sheet.waitFor();
     await page.addStyleTag({content:'html{-webkit-text-size-adjust:200%;text-size-adjust:200%}'});
     const fit=await sheet.evaluate(e=>{
       const pane=e.getBoundingClientRect(),header=e.querySelector('.notify-header'),title=header.querySelector('h3');
       const r=document.createRange();r.selectNodeContents(title);
       return {viewport:pane.width,scroll:e.scrollWidth,title:[...r.getClientRects()].map(b=>b.right),
         actions:[...header.querySelectorAll('button')].map(b=>b.getBoundingClientRect().right),
         controls:[...e.querySelectorAll('.notify-actions button')].map(b=>b.getBoundingClientRect().right)};
     });
     assert(fit.scroll<=fit.viewport+1&&[...fit.title,...fit.actions,...fit.controls].every(x=>x<=fit.viewport+1),JSON.stringify(fit));
     if(prefix)await page.screenshot({path:prefix+'/320-notifications-large-type.png',scale:'css'});
     await page.keyboard.press('Escape');
     await sheet.waitFor({state:'detached'});
   }
   if(width===390){
     await visit('cards');
     const input=page.locator('#cq');
     await input.focus();
     const original=await topState(page);
     await page.evaluate(async()=>{
       visualViewport.height=document.documentElement.clientHeight-330;visualViewport.offsetTop=23;visualViewport.dispatchEvent(new Event('resize'));
       await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     });
     const keyboard=await topState(page);
     assert.deepEqual(keyboard.row,original.row);
     assert.notEqual(keyboard.transform,'none','Temporary keyboard plane works even while glass is hidden at rest');
     assert.equal(keyboard.filter,'none');
     assert.equal(await input.evaluate(e=>e===document.activeElement),true);
     await input.blur();await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-ec-keyboard-header'));
     await visit('home');
     await page.locator('#app>main').evaluate(e=>{e.scrollTop=145});
     await page.waitForFunction(()=>document.querySelector('#app>.bar').classList.contains('scrolled'));
     // Known-frequency pattern behind the real bar to measure actual paint, not
     // only its property. Compare the same frame with the filter temporarily off.
     await page.evaluate(()=>{
       const s=document.createElement('div');s.id='qa-crystal-patch';
       s.style.cssText='position:fixed;top:0;left:0;right:0;height:105px;background:repeating-linear-gradient(90deg,#101010 0px 3px,#e4eef6 3px 6px);pointer-events:none;';
       document.querySelector('#app>main').append(s);
     });
     const sampled=PNG.sync.read(await page.screenshot({scale:'css'}));
     const layer=page.locator('.primary-header-frost');
     await layer.evaluate(e=>e.style.setProperty('backdrop-filter','none','important'));
     const control=PNG.sync.read(await page.screenshot({scale:'css'}));
     const pixFiltered=contrast(sampled,18,220,14,35),pixControl=contrast(control,18,220,14,35);
     assert(pixControl>=12&&pixControl<28,JSON.stringify({pixFiltered,pixControl}));
     if(pixFiltered>=pixControl*.55){
       // WPE's virtual compositor can advertise the CSS property without
       // rasterizing it. Independently reproduce that before accepting tint.
       const probe=await context.newPage();
       await probe.setContent('<body style="margin:0;background:repeating-linear-gradient(90deg,#101010 0px 3px,#e4eef6 3px 6px)"><div style="position:fixed;inset:0 0 auto;height:100px;backdrop-filter:blur(16px);background:#101010b8"></div>');
       const ref=PNG.sync.read(await probe.screenshot({scale:'css'}));
       const independent=contrast(ref,18,220,14,35);
       assert(independent>=20&&pixFiltered<=pixControl+2,JSON.stringify({pixFiltered,pixControl,independent}));
       console.log('Engine reference also cannot raster backdrop blur; dark fallback checked',independent);
       await probe.close(); await page.bringToFront();
     }
     const brand=await page.locator('#app>.bar .brand .w').boundingBox();
     const core1=whiteCore(sampled,[brand.x,brand.y,brand.width,brand.height]);
     const core2=whiteCore(control,[brand.x,brand.y,brand.width,brand.height]);
     assert(core1.size>=20&&[...core1].filter(x=>core2.has(x)).length/core1.size>.97,'Wordmark actual white core pixels do not blur with background');
     await page.locator('#qa-crystal-patch').evaluate(e=>e.remove());
     await layer.evaluate(e=>e.style.removeProperty('backdrop-filter'));
     if(prefix)await fs.writeFile(prefix+'/390-filtered-pattern.png',PNG.sync.write(sampled));
     const bell=page.locator('.notify-bell');await bell.press('Enter');
     const notify=page.locator('body > .notification-sheet[data-shell-overlay]');await notify.waitFor();
     assert.equal(await page.locator('#app>.primary-header-frost').count(),0);
     const material=await notify.evaluate(e=>{
       const style=getComputedStyle(e),bg=getComputedStyle(e,'::before'),g=getComputedStyle(e.querySelector('.grab'),'::before');
       return {opacity:style.opacity,glass:style.backdropFilter,decoration:bg.backdropFilter,grip:g.opacity,hit:bg.pointerEvents,layer:style.zIndex,scrim:getComputedStyle(e.previousElementSibling).zIndex};
     });
     assert.deepEqual(material,{opacity:'1',glass:'none',decoration:'blur(8px) saturate(1.14)',grip:'1',hit:'none',layer:'71',scrim:'70'});
     const bgBlank=PNG.sync.read(await page.screenshot({scale:'css'}));
     await page.evaluate(()=>{
       const s=document.createElement('div');s.id='qa-notification-underlay';
       s.style.cssText='position:fixed;inset:0;background:repeating-linear-gradient(90deg,#000 0px 16px,#fff 16px 32px);pointer-events:none;';
       document.querySelector('#app>main').append(s);
     });
     const bgPattern=PNG.sync.read(await page.screenshot({scale:'css'}));
     let peakLeak=0;
     for(let y=202;y<316;y+=3)for(let x=5;x<380;x+=3){
       const at=(y*bgBlank.width+x)*4;
       peakLeak=Math.max(peakLeak,Math.abs(bgBlank.data[at+1]-bgPattern.data[at+1]));
     }
     // The owner explicitly restored translucent glass. A high-frequency
     // probe must be attenuated, not erased by two nearly opaque layers.
     assert(peakLeak<=35,'Notification glass limits underlying detail; max channel leak '+peakLeak);
     // A broad color change must remain perceptible even after diffusion.
     await page.locator('#qa-notification-underlay').evaluate(e=>e.style.background='#d07828');
     const warm=PNG.sync.read(await page.screenshot({scale:'css'}));
     await page.locator('#qa-notification-underlay').evaluate(e=>e.style.background='#2878d0');
     const cool=PNG.sync.read(await page.screenshot({scale:'css'}));
     let materialDelta=0;
     for(let y=360;y<640;y+=8)for(let x=15;x<375;x+=8){
       const at=(y*warm.width+x)*4;
       materialDelta=Math.max(materialDelta,Math.abs(warm.data[at]-cool.data[at]),Math.abs(warm.data[at+2]-cool.data[at+2]));
     }
     assert(materialDelta>=8&&materialDelta<=30,'Notification paint must visibly sample underlying color without losing foreground contrast: '+materialDelta);
     if(prefix)await fs.writeFile(prefix+'/390-notifications.png',PNG.sync.write(bgBlank));
     await page.locator('#qa-notification-underlay').evaluate(e=>e.remove());
     await notify.evaluate(e=>e.classList.add('sheet-dragging'));
     assert.equal(await notify.evaluate(e=>getComputedStyle(e,'::before').backdropFilter),'none');
     assert.equal(await notify.evaluate(e=>getComputedStyle(e.querySelector('.grab'),'::before').opacity),'1');
     await notify.evaluate(e=>e.classList.remove('sheet-dragging'));
     await page.keyboard.press('Escape');await notify.waitFor({state:'detached'});
     assert.equal(await bell.evaluate(e=>document.activeElement===e),true);
     assert.equal((await topState(page)).glass,'block');
     await page.setViewportSize({width:390,height:700});
     await page.evaluate(raf); assert.equal((await topState(page)).row[1],safe);
     console.log('Painted background RMS contrast',pixFiltered,pixControl,'unchanged foreground core',core1.size);
   }
   console.log(engine,width,'primary dark/rest/scroll geometry, Tools, compact deck routes and foreground PASS');
   await context.close();
 }
 }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
