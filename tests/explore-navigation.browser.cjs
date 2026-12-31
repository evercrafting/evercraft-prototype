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
   // A touch/mouse open may inherit native :focus-visible from a previous
   // keyboard/search interaction when the modal programmatically focuses Close.
   // Keep native focus and the approved thin border; only suppress the
   // additional focus outline for pointer modality, including history restore.
   const ring=control=>control.evaluate(e=>{
     const s=getComputedStyle(e);return {outline:s.outlineStyle,border:s.borderTopColor,active:e===document.activeElement};
   });
   await opener.focus();await page.keyboard.press('Tab');await opener.focus();
   assert.equal((await ring(opener)).outline,'solid','Keyboard dock focus remains visible');
   // Dispatch the pointer modality event without changing the browser's
   // native keyboard-focus heuristic: reproduce stale :focus-visible.
   const inherited=await opener.evaluate(e=>{
     const visible=e.matches(':focus-visible');
     e.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',isPrimary:true,button:0,bubbles:true}));
     e.click();
     return visible;
   });
   assert.equal(inherited,true,'Keyboard focus established before pointer activation');
   await modal.waitFor();
   const closeRing=await ring(exit);
   assert.equal(closeRing.active,true,'Touch open retains close-button focus');
   assert.equal(closeRing.outline,'none','Pointer focus never draws the extra white Explore outline');
   assert.equal(closeRing.border,'rgba(255, 255, 255, 0.15)','Approved glass border remains unchanged');
   await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab');
   assert.equal((await ring(exit)).outline,'solid','Tab navigation restores visible keyboard focus');
   await exit.tap();await closed();
   assert.equal((await ring(opener)).active,true,'Touch dismissal restores focus');
   assert.equal((await ring(opener)).outline,'none','Touch dismissal never restores the white ring');
   await opens();
   assert.equal((await ring(exit)).outline,'none','Repeated real tap remains unoutlined');
   await back();await closed();
   assert.equal((await ring(opener)).outline,'none','Touch history restoration remains unoutlined');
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
   assert.deepEqual(await links().allTextContents(),['New Releases','Commander Discovery','Grimoire','Inbox','Tools']);
   // The third visible destination is a non-navigating preview until admitted.
   // A hermetic layout fixture checks future larger grids too.
   const shapes=await modal.evaluate(node=>{
     const grid=node.querySelector('.explore-options'),first=grid.firstElementChild;
     const spans=[],extra=[...grid.children].slice(3);extra.forEach(tile=>tile.remove());
     try{
       for(let n=3;n<=8;n++){
         const box=grid.getBoundingClientRect(), rowX=(el)=>el.getBoundingClientRect(), cells=[...grid.children].map(rowX);
         const lastTop=cells.at(-1).top, last=cells.filter(r=>Math.abs(r.top-lastTop)<1);
         const centering=(last[0].left+last.at(-1).right)/2-(box.left+box.right)/2;
         spans.push({n,cols:cells.filter(r=>Math.abs(r.top-cells[0].top)<1).length,centering});
         if(n<8){const next=first.cloneNode(true);next.setAttribute('data-qa-layout-probe','');grid.append(next);}
       }
     }finally{for(const el of grid.querySelectorAll('[data-qa-layout-probe]'))el.remove();grid.append(...extra);}
     return spans;
   });
   for(const {n,cols,centering} of shapes){
     assert.equal(cols,Math.min(n,3),'Future Explore displays only available columns');
     assert(Math.abs(centering)<1,'Final Explore row remains centered at '+n+' destinations: '+centering);
   }

   assert.deepEqual(await links().evaluateAll(nodes=>nodes.map(e=>e.getAttribute('href'))),['#/new','#/cards/commanders',null,null,'#/utilities']);
   const preview=modal.getByRole('link',{name:'Grimoire',exact:true});
   assert.equal(await preview.getAttribute('aria-disabled'),'true');
   assert.equal(await preview.getAttribute('href'),null);
   const artGeometry=await modal.evaluate(async node=>{
     const tiles=[...node.querySelectorAll('.explore-choice')];
     await Promise.all(tiles.flatMap(a=>a.getAnimations()).map(a=>a.finished.catch(()=>{})));
     const imgs=tiles.map(t=>t.querySelector('.explore-destination-art'));await Promise.all(imgs.map(i=>i.decode()));
     return {decoded:imgs.map(i=>i.naturalWidth),tiles:tiles.map(a=>{const box=a.querySelector('.explore-destination-icon'),r=box.getBoundingClientRect(),c=getComputedStyle(box);return {x:r.x,y:r.y,w:r.width,h:r.height,radius:c.borderRadius}})};
   });
   assert.deepEqual(artGeometry.decoded,[320,320,320,320,320]);
   assert(artGeometry.tiles.every((r,i)=>Math.abs(r.w-artGeometry.tiles[0].w)<.5&&Math.abs(r.w-r.h)<.5&&(i<3?Math.abs(r.y-artGeometry.tiles[0].y)<.5:r.y>=artGeometry.tiles[0].y+artGeometry.tiles[0].h)&&r.radius===artGeometry.tiles[0].radius));
   const inbox=modal.getByRole('link',{name:'Inbox',exact:true});
   assert.equal(await inbox.getAttribute('href'),null);assert.equal(await inbox.getAttribute('aria-disabled'),'true');
   // Native image/link gestures must not escape the locally controlled chooser.
   const tilePolicy=await modal.evaluate(node=>[...node.querySelectorAll('.explore-choice')].map(tile=>{
     const art=tile.querySelector('img'),c=getComputedStyle(tile),a=getComputedStyle(art);
     const cancelled=['contextmenu','dragstart','selectstart','auxclick'].map(type=>{
       const e=new MouseEvent(type,{bubbles:true,cancelable:true,button:2});
       art.dispatchEvent(e);return e.defaultPrevented;
     });
     return {linkDrag:tile.draggable,artDrag:art.draggable,select:c.getPropertyValue("user-select")||c.getPropertyValue("-webkit-user-select"),
       calloutSupported:CSS.supports('-webkit-touch-callout','none'),callout:c.getPropertyValue('-webkit-touch-callout'),artCallout:a.getPropertyValue('-webkit-touch-callout'),
       hit:a.pointerEvents,cancelled};
   }));
   for(const policy of tilePolicy){
     assert.equal(policy.linkDrag,false);assert.equal(policy.artDrag,false);
     assert.equal(policy.select,'none');assert.equal(policy.hit,'none');
     if(policy.calloutSupported){assert.equal(policy.callout,'none');assert.equal(policy.artCallout,'none');}
     assert.deepEqual(policy.cancelled,[true,true,true,true]);
   }
   if(width===390){
     const interactionState=()=>page.evaluate(()=>({length:history.length,state:history.state,hash:location.hash}));
     const before=await interactionState();
     // Synthetic touch holds exercise the actual activation handler in both
     // engines, not physical Safari's operating-system callout UI.
     const held=await modal.evaluate(async node=>{
       const result=[];
       for(const [i,tile] of [...node.querySelectorAll('.explore-choice')].entries()){
         const send=type=>tile.dispatchEvent(new PointerEvent(type,{pointerId:41+i,pointerType:'touch',isPrimary:true,button:0,clientX:20,clientY:20,bubbles:true,cancelable:true}));
         send('pointerdown');
         const pressed=tile.classList.contains('explore-pressed');
         await new Promise(r=>setTimeout(r,525));
         send('pointerup');
         const click=new MouseEvent('click',{detail:1,bubbles:true,cancelable:true});
         tile.dispatchEvent(click);
         result.push({pressed,cancelled:click.defaultPrevented,reset:!tile.classList.contains('explore-pressed'),connected:tile.isConnected});
       }
       return result;
     });
     assert.deepEqual(held,Array.from({length:5},()=>({pressed:true,cancelled:true,reset:true,connected:true})));
     assert.deepEqual(await interactionState(),before,'Holding any tile never changes page or history');
     const cancelGesture=await modal.evaluate(node=>{
       const tile=node.querySelector('.explore-choice');
       const send=(type,x)=>tile.dispatchEvent(new PointerEvent(type,{pointerId:61,pointerType:'touch',isPrimary:true,button:0,clientX:x,clientY:20,bubbles:true,cancelable:true}));
       const click=()=>{const e=new MouseEvent('click',{bubbles:true,cancelable:true,detail:1});tile.dispatchEvent(e);return e.defaultPrevented};
       send('pointerdown',20);send('pointermove',55);
       const moved=!tile.classList.contains('explore-pressed');send('pointerup',55);
       const movedClick=click();
       send('pointerdown',20);send('pointercancel',20);
       const cancelled=!tile.classList.contains('explore-pressed'),cancelClick=click();
       const modified=new MouseEvent('click',{bubbles:true,cancelable:true,detail:1,ctrlKey:true});tile.dispatchEvent(modified);
       return [moved,movedClick,cancelled,cancelClick,modified.defaultPrevented];
     });
     assert.deepEqual(cancelGesture,[true,true,true,true,true]);
     assert.deepEqual(await interactionState(),before,'Cancelled/alternate gestures never navigate');
     // Native mouse input and foreground animation samples: compress only
     // the artwork, never the outer hit target or surrounding layout.
     const pressArt=inbox.locator('.explore-destination-icon'),outer=await inbox.boundingBox(),inner=await pressArt.boundingBox();
     await page.mouse.move(inner.x+inner.width/2,inner.y+inner.height/2);
     await page.mouse.down();
     await page.waitForFunction(()=>document.querySelector('.explore-choice.explore-pressed'));
     const sample=await pressArt.evaluate(async icon=>{
       const samples=[],start=performance.now();
       for(let i=0;i<9;i++){
         await new Promise(requestAnimationFrame);
         const t=performance.now()-start,s=Number(getComputedStyle(icon).transform.match(/^matrix\(([^,]+)/)?.[1]||1);
         samples.push([Math.round(t),s]);
       }
       return samples;
     });
     assert(sample.some(([,scale])=>scale<.99),'Press produces visible feedback: '+JSON.stringify(sample));
     assert(Math.abs(sample.at(-1)[1]-.97)<.012,'Press settles at intended scale: '+JSON.stringify(sample));
     assert.deepEqual(await inbox.boundingBox(),outer,'Press never shrinks the tap target');
     await page.mouse.up();
     await page.waitForFunction(()=>!document.querySelector('.explore-pressed'));
     await pressArt.evaluate(async icon=>{await Promise.all(icon.getAnimations().map(a=>a.finished.catch(()=>{})));});
     assert(Math.abs((await pressArt.boundingBox()).width-inner.width)<.2,'Released tile returns to identical size');
     assert.deepEqual(await interactionState(),before,'Press feedback does not activate unavailable Inbox');
     console.log(engine+' Explore press samples (virtual timing only): '+JSON.stringify(sample));
     await page.emulateMedia({reducedMotion:'reduce'});
     const reduced=await inbox.evaluate(tile=>{
       tile.dispatchEvent(new PointerEvent('pointerdown',{pointerId:71,pointerType:'touch',isPrimary:true,bubbles:true,button:0}));
       const css=getComputedStyle(tile.querySelector('.explore-destination-icon'));
       const result=[css.transform,css.transitionDuration,Number(css.opacity)];
       tile.dispatchEvent(new PointerEvent('pointercancel',{pointerId:71,pointerType:'touch',isPrimary:true,bubbles:true}));
       return result;
     });
     assert.equal(reduced[0],'none');assert(reduced[1].split(', ').every(value=>value==='0s'));assert(reduced[2]<1);
     await page.emulateMedia({reducedMotion:'no-preference'});
   }
   const inboxBox=await inbox.boundingBox();
   const toolsBox=await modal.getByRole('link',{name:'Tools',exact:true}).boundingBox();
    assert(Math.abs((inboxBox.x+toolsBox.x+toolsBox.width)/2-width/2)<1,'Inbox and Tools are centered together');
   const previewBox=await preview.boundingBox();
   const previewHistory=await page.evaluate(()=>({length:history.length,state:history.state,hash:location.hash}));
   await page.touchscreen.tap(inboxBox.x+inboxBox.width/2,inboxBox.y+inboxBox.height/3);
   assert(await modal.isVisible());assert.deepEqual(await page.evaluate(()=>({length:history.length,state:history.state,hash:location.hash})),previewHistory);
   await page.touchscreen.tap(previewBox.x+previewBox.width/2,previewBox.y+previewBox.height/3);
   assert.equal(await modal.isVisible(),true,'Preview remains open instead of navigating');
   assert.deepEqual(await page.evaluate(()=>({length:history.length,state:history.state,hash:location.hash})),previewHistory);
   assert.equal(await page.locator('#collections-preview').count(),0);
   await exit.focus();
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
     // serves no-cache assets. The chooser may request its responsive
     // hero and five compact vector tiles; never shell JS/CSS or private content.
     const sameOrigin=routes.filter(r=>r.origin===origin);
     assert(sameOrigin.length<=6&&sameOrigin.every(r=>/^\/img\/primary-3x2\/uncharted-seas-(?:888|1290|1674)\.webp$/.test(r.path)||/^\/img\/explore\/(?:champagne-new-releases-v1|champagne-commander-discovery-v1|champagne-grimoire-v1|champagne-inbox-v1|silver-tools-v1)\.svg$/.test(r.path)),
       'Explore requests only its hero and compact original vector icons: '+JSON.stringify(sameOrigin));
     for(const art of ["uncharted-seas","champagne-new-releases-v1","champagne-commander-discovery-v1","champagne-grimoire-v1","champagne-inbox-v1","silver-tools-v1"])assert(sameOrigin.filter(r=>r.path.includes(art)).length<=1);
     if(routes.length)console.log(engine,'intercepted unrelated existing preload paths',routes.map(r=>r.path));
   }
   assert.deepEqual(errors,[]);
   console.log(engine,width,'five-button geometry, two real routes, exact anchor, backdrop, history, focus and route state PASS');
   await context.close();
 }}finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
