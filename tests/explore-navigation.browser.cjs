const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const engine=process.env.ENGINE||'chromium',sizes=(process.env.EVERCRAFT_WIDTHS||'320,390,430').split(',').map(Number);
const stripWarmHints=(name,body)=>name!='/index.html'?body:Buffer.from(body.toString().replace(/<link\b[^>]*\brel=["'](?:preconnect|dns-prefetch)["'][^>]*>/gi,''));
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:stripWarmHints}),origin=new URL(host.base).origin;
 const browser=await (engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']}));
 const pics=process.env.SHOTS;if(pics)await fs.mkdir(pics,{recursive:true});
 try{for(const width of sizes){
   const [height,top,bottom]=width===320?[568,20,0]:width===390?[844,47,34]:[932,59,34];
   const context=await browser.newContext({...devices['iPhone 13'],viewport:{width,height},deviceScaleFactor:1,
     reducedMotion:'no-preference',serviceWorkers:'block'});
   await useLocalLibrary(context,'Explore QA');
   await context.addInitScript(({top,bottom})=>{
     Object.defineProperty(navigator,'standalone',{value:true});
     const visual=new EventTarget();Object.assign(visual,{height:innerHeight,offsetTop:0,scale:1});
     Object.defineProperty(window,'visualViewport',{configurable:true,value:visual});
     document.addEventListener('DOMContentLoaded',()=>{document.documentElement.style.setProperty('--sat',top+'px');document.documentElement.style.setProperty('--sab',bottom+'px');});
   },{top,bottom});
   await context.route(/^https?:\/\//,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   const page=await context.newPage();page.setDefaultTimeout(19000);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const routes=[];
   let track=false,lastRequest=0;page.on('request',r=>{const u=new URL(r.url());lastRequest=Date.now();if(track)routes.push({origin:u.origin,path:u.pathname})});
   const dock=page.locator('#capnav');
   const opener=dock.getByRole('button',{name:'Explore',exact:true});
   const modal=page.getByRole('dialog',{name:'Explore',exact:true});
   const exit=modal.locator('.explore-exit');
   const bg=page.locator('#explore-layer');
   const links=()=>modal.getByRole('link');
   const topOf=()=>page.locator('#app>main').evaluate(e=>e.scrollTop);
   const path=()=>new URL(page.url()).hash;
   const mark=()=>page.evaluate(()=>Boolean(history.state?.ecExplore));
   const back=()=>page.evaluate(()=>history.back());
   const forward=()=>page.evaluate(()=>history.forward());
   await page.goto(host.base+'#/home',{waitUntil:'domcontentloaded'});
   await opener.waitFor();
   await page.locator('.primary-five-banner img').evaluate(e=>e.decode());
   assert.deepEqual(await dock.locator('#capin').locator(':scope > a,:scope > button').allTextContents(),['Home','Decks','Explore','Forge','Cards']);
   const dockRect=await dock.locator('#capin').boundingBox();
   assert(dockRect.height<=64);
   const control=await opener.boundingBox(),compass=await opener.locator(".explore-glyph").boundingBox();assert(control.width>=44&&control.height>=44);
   await page.locator('#app>main').evaluate(e=>e.scrollTop=137);
   const saved=await topOf();assert(saved>=100);
   const topBar='#app > .bar[data-shell-chrome=primary]';
   await page.locator(topBar+'.scrolled').waitFor();
   const barPaint=()=>page.locator(topBar).evaluate(node=>{
     const css=getComputedStyle(node),frost=node.parentElement.querySelector('.primary-header-frost');
     return [css.backgroundColor,frost&&getComputedStyle(frost).display,node.offsetHeight,node.getBoundingClientRect().top];
   });
   const underlyingBar=await barPaint();
   const opens=async()=>{await opener.tap();await modal.waitFor();assert.equal(await mark(),true);};
   // Check the very first and reversing frames, not just the settled screen.
   const beginPaint=await opener.evaluate(op=>{
     op.click();
     const bar=document.querySelector('#app > .bar'),frost=bar.parentElement.querySelector('.primary-header-frost');
     return [getComputedStyle(bar).backgroundColor,frost&&getComputedStyle(frost).display,bar.offsetHeight,bar.getBoundingClientRect().top];
   });
   assert.deepEqual(beginPaint,underlyingBar,'Outside nav never flashes at Explore entry');
   await modal.waitFor();
   const bursts=await page.evaluate(()=>{
     const operations=[],read=Element.prototype.getBoundingClientRect,write=CSSStyleDeclaration.prototype.setProperty;
     Element.prototype.getBoundingClientRect=function(...args){
       if(this.matches('.explore-toggle,.explore-toggle .explore-glyph,.explore-choice-origin'))operations.push('read');
       return read.apply(this,args);
     };
     CSSStyleDeclaration.prototype.setProperty=function(key,...args){
       if(key.startsWith('--explore-'))operations.push('write');
       return write.call(this,key,...args);
     };
     const layer=document.querySelector('#explore-layer');
     layer.style.removeProperty('--explore-origin-x');
     layer.querySelectorAll('.explore-choice-origin').forEach(node=>node.style.removeProperty('--explore-dx'));
     try{visualViewport.dispatchEvent(new Event('resize'))}
     finally{Element.prototype.getBoundingClientRect=read;CSSStyleDeclaration.prototype.setProperty=write}
     return operations.join(' ');
   });
   assert.match(bursts,/^(?:read )+write(?: write)*$/,'Explore reads all choice geometry before dirtying style: '+bursts);
   const closePaint=await exit.evaluate(close=>{
     close.click();
     const bar=document.querySelector('#app > .bar'),frost=bar.parentElement.querySelector('.primary-header-frost');
     return [getComputedStyle(bar).backgroundColor,frost&&getComputedStyle(frost).display,bar.offsetHeight,bar.getBoundingClientRect().top];
   });
   assert.deepEqual(closePaint,underlyingBar,'Outside nav stays steady through Explore exit');
   await bg.waitFor({state:'detached'});
   assert.deepEqual(await barPaint(),underlyingBar);

   const closed=async()=>{await bg.waitFor({state:'detached'});assert.equal(await mark(),false);assert.equal(await topOf(),saved);};
   if(pics)await page.screenshot({path:pics+'/'+width+'-dock.png',scale:'css'});
   await opens();
   const geom=await modal.evaluate(node=>{
     const close=node.querySelector('.explore-exit'),rect=close.getBoundingClientRect();
     const glyph=close.querySelector(".explore-glyph").getBoundingClientRect();
     return {x:rect.x+rect.width/2,y:rect.y+rect.height/2,glyph:[glyph.x+glyph.width/2,glyph.y+glyph.height/2],controls:[...node.querySelectorAll('.explore-choice-origin')].map(p=>{
       const r=p.getBoundingClientRect(),s=getComputedStyle(p);
       return [r.x+r.width/2+parseFloat(s.getPropertyValue('--explore-dx')),r.y+r.height/2+parseFloat(s.getPropertyValue('--explore-dy'))];
     }),dock:document.getElementById('dock').inert,app:document.getElementById('app').inert,
       frost:document.querySelectorAll('#app>.primary-header-frost').length,glass:getComputedStyle(node.querySelector('.explore-material')).pointerEvents,
       blur:getComputedStyle(node.querySelector('.explore-material')).backdropFilter,move:getComputedStyle(node.querySelector('.explore-choice')).transitionDuration,
       count:document.querySelectorAll('#explore-layer').length
     };
   });
   assert(Math.abs(geom.x-(control.x+control.width/2))<.4&&Math.abs(geom.y-(control.y+control.height/2))<.4,'Close glyph tracks the exact original dock center');
   const glyphX=compass.x+compass.width/2,glyphY=compass.y+compass.height/2;
   assert(Math.abs(geom.glyph[0]-glyphX)<.4&&Math.abs(geom.glyph[1]-glyphY)<.4,'Compass and close glyph share the exact coordinates');
   for(const [x,y] of geom.controls)assert(Math.abs(x-glyphX)<.4&&Math.abs(y-glyphY)<.4,'Each tile starts at the exact compass glyph center');
   assert(geom.app&&geom.dock&&geom.count===1&&geom.glass==='none'&&geom.frost===1);
   assert.match(geom.blur,/blur\(16px\)/);
   assert(geom.move.split(', ').every(value=>value==='0.26s'));
   assert.equal(await modal.getByRole('heading',{name:'Explore'}).count(),1);
   assert.deepEqual(await links().allTextContents(),['New Releases','Commander Discovery']);
   // A hermetic layout fixture only: production still exposes its two
   // sanctioned destinations. Simulate future authorized links, not slots.
   const shapes=await modal.evaluate(node=>{
     const grid=node.querySelector('.explore-options'),first=grid.firstElementChild;
     const spans=[];
     try{
       for(let n=2;n<=8;n++){
         const box=grid.getBoundingClientRect(), rowX=(el)=>el.getBoundingClientRect(), cells=[...grid.children].map(rowX);
         const lastTop=cells.at(-1).top, last=cells.filter(r=>Math.abs(r.top-lastTop)<1);
         const centering=(last[0].left+last.at(-1).right)/2-(box.left+box.right)/2;
         spans.push({n,cols:cells.filter(r=>Math.abs(r.top-cells[0].top)<1).length,centering});
         if(n<8){const next=first.cloneNode(true);next.setAttribute('data-qa-layout-probe','');grid.append(next);}
       }
     }finally{for(const el of grid.querySelectorAll('[data-qa-layout-probe]'))el.remove();}
     return spans;
   });
   for(const {n,cols,centering} of shapes){
     assert.equal(cols,Math.min(n,3),'Future Explore displays only available columns');
     assert(Math.abs(centering)<1,'Final Explore row remains centered at '+n+' destinations: '+centering);
   }

   // Exercise the exact approved third-tile art in this guest-only layout fixture.
   // Do not override protected inventory admission or call private routes.
   const grimoireSource=(await fs.readFile('app.js','utf8')).match(/const grimoireExploreDestination=\{href:"([^"]+)",title:"([^"]+)",icon:'([^']+)'\};/);
   assert(grimoireSource);
   const artGeometry=await modal.evaluate(async(node,[href,title,icon])=>{
     const grid=node.querySelector('.explore-options'),first=grid.firstElementChild;
     await Promise.all(first.querySelector('a').getAnimations().map(a=>a.finished.catch(()=>{})));
     const before=first.querySelector('.explore-destination-icon').getBoundingClientRect();
     const extra=first.cloneNode(true),a=extra.querySelector('a');
     a.setAttribute('href',href);a.querySelector('b').textContent=title;
     a.querySelector('.explore-destination-icon').innerHTML=icon;
     grid.append(extra);
     try{
       const image=a.querySelector('img');await image.decode();
       const box=a.querySelector('.explore-destination-icon'),rect=box.getBoundingClientRect(),style=getComputedStyle(box);
       const others=[...grid.children].slice(0,2).map(e=>e.querySelector('.explore-destination-icon').getBoundingClientRect());
       return {before:before.width,width:rect.width,height:rect.height,top:rect.top,others:others.map(r=>({width:r.width,top:r.top})),
         corners:style.borderRadius,originalCorners:getComputedStyle(first.querySelector('.explore-destination-icon')).borderRadius,
         clipping:style.overflow,decoded:image.naturalWidth,href:a.getAttribute('href'),title:a.textContent};
     }finally{extra.remove();}
   },grimoireSource.slice(1));
   assert.equal(artGeometry.title,'Grimoire');
   assert.equal(artGeometry.href,'#/collections');
   assert.equal(artGeometry.decoded,320);
   assert(Math.abs(artGeometry.width-artGeometry.before)<.5&&Math.abs(artGeometry.width-artGeometry.height)<.5);
   assert(artGeometry.others.every(r=>Math.abs(r.width-artGeometry.width)<.5&&Math.abs(r.top-artGeometry.top)<.5));
   assert.equal(artGeometry.corners,artGeometry.originalCorners);
   assert.equal(artGeometry.clipping,'hidden');

   assert.deepEqual(await links().evaluateAll(nodes=>nodes.map(e=>e.getAttribute('href'))),['#/new','#/cards/commanders']);
   await page.keyboard.press('Tab');
   assert.equal(await page.evaluate(()=>document.activeElement.textContent),'New Releases');
   if(pics)await page.screenshot({path:pics+'/'+width+'-open.png',scale:'css',animations:'disabled'});
   await back();await closed();assert.equal(path(),'#/home');
   assert.equal(await opener.evaluate(e=>e===document.activeElement),true);
   await forward();await modal.waitFor();assert.equal(path(),'#/home');assert.equal(await mark(),true);
   await page.keyboard.press('Escape');await closed();
   // Backdrop dismissal must not select the app underneath.
   await opens();await bg.click({position:{x:8,y:top+7}});await closed();assert.equal(path(),'#/home');
   await opens();await modal.getByRole('link',{name:'New Releases'}).tap();
   await page.waitForFunction(()=>location.hash==='#/new');
   await bg.waitFor({state:'detached'});assert.equal(await mark(),false);
   await page.locator('#capnav .explore-toggle[aria-current=page]').waitFor();
   await back();await page.waitForFunction(()=>location.hash==='#/home');
   await page.waitForFunction(s=>document.querySelector('#app>main.home-page')?.scrollTop===s,saved);
   assert.equal(await bg.count(),0,'Back from destination must not visit a phantom Explore');
   // Existing Commander route belongs to Explore; ordinary Cards retains its own role.
   await opens();await modal.getByRole('link',{name:'Commander Discovery'}).tap();
   await page.waitForFunction(()=>location.hash==='#/cards/commanders');
   await opener.waitFor();await page.locator('#capnav .explore-toggle[aria-current=page]').waitFor();
   assert.equal(await dock.getByRole('link',{name:'Cards',exact:true}).getAttribute('aria-current'),null);
   await dock.getByRole('link',{name:'Cards',exact:true}).tap();
   await page.waitForFunction(()=>location.hash==='#/cards');
   await dock.locator('a[href="#/cards"][aria-current=page]').waitFor();
   if(width===390){
     // A second press reverses before the pending same-URL Back settles.
     await page.goto(host.base+'#/home');await opener.waitFor();await opens();
     const reversal=await exit.evaluate(e=>{
       e.click();const retreat=e.getAttribute('aria-label');e.click();
       return [retreat,e.getAttribute('aria-label'),e.closest('[role=dialog]').classList.contains('explore-open')];
     });
     assert.deepEqual(reversal,['Reopen Explore','Close Explore',true]);
     await page.waitForFunction(()=>history.state?.ecExplore&&document.querySelector('#explore-layer.explore-open'));
     await exit.click();await bg.waitFor({state:'detached'});
     await page.emulateMedia({reducedMotion:'reduce'});
     const current=await topOf();
     for(let round=0;round<18;round++){
       await opener.evaluate(e=>e.click());await bg.waitFor();
       if(round===2)assert.equal(await modal.locator('.explore-choice').first().evaluate(e=>getComputedStyle(e).transitionDuration),'0s');
       if(round%3===0)await page.keyboard.press('Escape');else if(round%3===1)await back();else await exit.evaluate(e=>e.click());
       await bg.waitFor({state:'detached'});await page.waitForFunction(()=>!history.state?.ecExplore);
       assert.equal(path(),'#/home');assert.equal(await topOf(),current);
     }
     await page.locator('#app>main').evaluate(e=>e.scrollTop=225);
     const newer=await topOf();
     const tabHistory=await page.evaluate(()=>history.length);
     await dock.getByRole('link',{name:'Cards',exact:true}).tap();
     await page.waitForFunction(()=>location.hash==='#/cards'&&document.querySelector('#app>main.directory-page')&&document.querySelector('#capnav a[href="#/cards"][aria-current="page"]'));
     await dock.getByRole('link',{name:'Home',exact:true}).tap();
     await page.waitForFunction(s=>document.querySelector('#app>main.home-page')?.scrollTop===s,newer);
     assert.equal(await page.evaluate(()=>history.length),tabHistory,'Ordinary tab returns do not grow native history');
     await page.waitForTimeout(200);assert.equal(await topOf(),newer,'A tab return cannot resurrect an older Explore offset');
     assert.equal(await page.evaluate(()=>history.state?.ecExploreOrigin),undefined,'Consumed bookmark cannot override later ordinary Back');
     await page.goto(host.base+'#/cards');
     const field=page.locator('#cq');await field.focus();
     await page.evaluate(()=>{visualViewport.height=document.documentElement.clientHeight-320;visualViewport.offsetTop=19;visualViewport.dispatchEvent(new Event('resize'));});
     await page.waitForFunction(()=>document.documentElement.hasAttribute('data-ec-keyboard-header'));
     await opener.evaluate(e=>e.click());await bg.waitFor();
     assert.equal(await exit.evaluate(e=>document.activeElement===e),true);
     await page.evaluate(()=>{visualViewport.height=document.documentElement.clientHeight;visualViewport.offsetTop=0;visualViewport.dispatchEvent(new Event('resize'));});
     await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-ec-keyboard-header'));
     await exit.evaluate(e=>e.click());await bg.waitFor({state:'detached'});await page.waitForFunction(()=>!history.state?.ecExplore);
     assert.equal(await opener.evaluate(e=>document.activeElement===e),true);
     await page.goto(host.base+'#/tools/scan');await page.locator('.tool-workspace-scan').waitFor();assert.equal(await dock.isVisible(),false);
     await page.goto(host.base+'#/list/gisa');await page.locator('#listmain').waitFor();assert.equal(await opener.count(),0);
     await page.goto(host.base+'#/home');await opener.waitFor();
     await page.waitForTimeout(1250);
     for(let attempts=0;Date.now()-lastRequest<350&&attempts<20;attempts++)await page.waitForTimeout(150);
     await page.evaluate(()=>{
       window.qaExploreFetches=[];
       const originalFetch=window.fetch;
       window.fetch=function(...args){window.qaExploreFetches.push({url:String(args[0]),stack:new Error().stack});return originalFetch.apply(this,args)};
     });
     track=true;
     await opener.evaluate(e=>e.click());await bg.waitFor();await exit.evaluate(e=>e.click());
     await bg.waitFor({state:'detached'});track=false;
     const initiated=await page.evaluate(()=>window.qaExploreFetches.filter(entry=>/exploreReveal|exploreDismiss|exploreMeasure|mountShellOverlay/.test(entry.stack)));
     assert.deepEqual(initiated,[],'No network call originates in the Explore lifecycle');
     // Route interception disables the browser HTTP cache, and the fixture
     // serves no-cache assets. The chooser may request its one responsive
     // illustration; it must not fetch shell JS/CSS or destination content.
     const sameOrigin=routes.filter(r=>r.origin===origin);
     assert(sameOrigin.length<=1&&sameOrigin.every(r=>/^\/img\/primary-3x2\/uncharted-seas-(?:888|1290|1674)\.webp$/.test(r.path)),
       'Explore only requests its original illustration, at most once: '+JSON.stringify(sameOrigin));
     if(routes.length)console.log(engine,'intercepted unrelated existing preload paths',routes.map(r=>r.path));
   }
   assert.deepEqual(errors,[]);
   console.log(engine,width,'five-button geometry, two real routes, exact anchor, backdrop, history, focus and route state PASS');
   await context.close();
 }}finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
