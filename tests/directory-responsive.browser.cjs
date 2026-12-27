const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit',width=Number(process.env.EVERCRAFT_QA_WIDTH||390);
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await(wk?webkit.launch():chromium.launch({args:['--no-sandbox'],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));
 try{
  const ctx=await browser.newContext({...width<1024?devices[wk?'iPhone 13':'Pixel 7']:{},viewport:{width,height:width>=650?950:844},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
  if(process.env.EVERCRAFT_NAV_INSTALLED==='1')await ctx.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
  await useLocalLibrary(ctx,'Directory responsive QA',{prefs:{cxView:"released"}});
  await ctx.addInitScript(()=>{const orig=window.fetch.bind(window);window.fetch=(input,options)=>{const url=new URL(input instanceof Request?input.url:String(input),location.href);return /^https?:$/.test(url.protocol)&&url.origin!==location.origin?Promise.resolve(new Response('{}',{status:503,headers:{'content-type':'application/json'}})):orig(input,options);};});
  await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>{const id=/([a-f0-9-]{36})\.[a-z]+(?:$|\?)/i.exec(r.request().url())?.[1],file=id&&path.join(process.cwd(),'img/upcoming',id+'.webp');return file&&fs.existsSync(file)?r.fulfill({path:file,contentType:'image/webp'}):r.abort();});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(20000);
  await page.clock.setFixedTime(new Date('2026-12-20T18:00:00Z'));
  await page.goto(host.base+'#/cards');
  const screen=page.locator('.directory-page');await screen.getByRole('heading',{name:'Card Directory',exact:true}).waitFor();
  const archive=await screen.evaluate(e=>e.classList.contains('directory-archive'));
  if(process.env.EVERCRAFT_DIRECTORY_VARIANT==='editorial')assert(archive);
  if(archive)assert.equal(await screen.locator('#cq').count(),1);
  const titleVisible=async()=>{
    if(!archive)return;
    const b=await screen.evaluate(root=>{
      const banner=root.querySelector('.primary-five-banner').getBoundingClientRect(),h=root.querySelector('h1'),r=h.getBoundingClientRect();
      return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,artTop:banner.top,artBottom:banner.bottom,artLeft:banner.left,artRight:banner.right,text:h.textContent};
    });
    assert(b.top>=b.artTop&&b.bottom<=b.artBottom&&b.left>=b.artLeft&&b.right<=b.artRight,JSON.stringify(b));
  };
  await titleVisible();
  const banner=screen.locator('.primary-five-banner img');await banner.evaluate(i=>i.decode());assert.match(await banner.getAttribute('src'),/forgotten-realm-888\.webp$/);
  await screen.getByRole('tab',{name:'Upcoming Cards'}).click();
  const grid=screen.locator('.directory-results.directory-grid').first();await grid.waitFor();
  const columns=await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
  assert(columns>=1);
  const exactGrid=async grid=>{
    const geometry=await grid.evaluate(root=>{
      const rect=e=>e.getBoundingClientRect(),frames=[...root.querySelectorAll('.directory-card-art')].slice(0,12).map(e=>{const r=rect(e),img=e.querySelector('img');return {w:r.width,h:r.height,fit:img?getComputedStyle(img).objectFit:null};});
      return {cols:getComputedStyle(root).gridTemplateColumns.split(' ').length,frames,overflow:root.scrollWidth>root.clientWidth+1};
    });
    const expected=width<360?2:width<650?3:width<1000?4:5;
    assert.equal(geometry.cols,expected,JSON.stringify(geometry));assert(!geometry.overflow);
    assert(geometry.frames.length>1);const first=geometry.frames[0];
    for(const f of geometry.frames){assert(Math.abs(f.w-first.w)<1.5&&Math.abs(f.h-first.h)<1.5,JSON.stringify(geometry));assert(Math.abs(f.w/f.h-146/204)<.025,JSON.stringify(f));if(f.fit)assert.equal(f.fit,'contain');}
  };
  if(archive)await exactGrid(grid);
  const signature=async(root,selectors)=>root.evaluate((node,selectors)=>Object.fromEntries(selectors.map(sel=>{
    const e=node.querySelector(sel),s=getComputedStyle(e),b=e.getBoundingClientRect();
    return [sel,{style:Object.fromEntries(["display","gridTemplateColumns","gap","padding","borderTopWidth","borderTopStyle","borderTopLeftRadius","backgroundColor","color","fontSize","fontWeight","objectFit"].map(k=>[k,s[k]])),size:[Math.round(b.width*10)/10,Math.round(b.height*10)/10]}];
   })),selectors);
  assert.equal(await screen.locator('.discovery-route-nav, .directory-discovery-modes, a[href="#/cards/commanders"]').count(),0,"Card Directory omits Commander Discovery");
  const visual={cards:await signature(screen,[".primary-five-banner",".directory-masthead",".directory-search",".directory-results.directory-grid",".directory-card-art"]),columns};
  const geometry=await screen.evaluate(root=>{const r=e=>e.getBoundingClientRect(),art=r(root.querySelector('.primary-five-banner')),controls=r(root.querySelector('.directory-masthead')),search=r(root.querySelector('#cq')),filter=r(root.querySelector('.directory-filter-button'));return {width:root.clientWidth,over:root.scrollWidth>root.clientWidth+1,side:controls.left>=art.right-1,below:controls.top>=art.bottom-1,search:search.height,searchTarget:r(root.querySelector('.directory-search label')).height,filter:[filter.width,filter.height]};});
  assert(!geometry.over&&geometry.searchTarget>=44&&geometry.filter.every(n=>n>=44),JSON.stringify(geometry));visual.cardPlacement={side:geometry.side,below:geometry.below};
  // Original category/control layout may scroll horizontally; never equate a
  // newer desktop split or column count with a required behavior.
  if(process.env.EVERCRAFT_DIRECTORY_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_DIRECTORY_SCREEN+'-cards.png',scale:'css'});
  await screen.getByRole('button',{name:'Advanced filters'}).click();await page.locator('.directory-filter-sheet').waitFor();await page.keyboard.press('Escape');await page.locator('.directory-filter-sheet').waitFor({state:'hidden'});
  assert.equal(await screen.locator('.discovery-route-nav, .directory-discovery-modes').count(),0,"Card Directory has no Discovery mode switcher");
  await page.evaluate(()=>{location.hash='#/cards/commanders'});
  await screen.getByRole('heading',{name:archive||process.env.EVERCRAFT_DIRECTORY_VARIANT==='before'?'Commander Discovery':'Card Directory',exact:true}).waitFor();assert.match(page.url(),/#\/cards\/commanders/);await titleVisible();
  await screen.locator("[data-commander-tab=all]").click();
  await screen.locator('.commander-cards [data-key]').first().waitFor();
  const history=await page.evaluate(()=>history.length);await screen.getByRole('button',{name:'Focused',exact:true}).click();await screen.getByRole('heading',{name:'Focused mechanics',exact:true}).waitFor();
  await screen.getByRole('button',{name:'Build-around',exact:true}).click();await screen.getByRole('heading',{name:'Build-around commanders',exact:true}).waitFor();assert.equal(await page.evaluate(()=>history.length),history);
  const list=screen.getByRole('button',{name:'List view',exact:true});await list.click();await screen.locator('.commander-cards.directory-list').first().waitFor();await screen.getByRole('button',{name:'Grid view',exact:true}).click();await screen.locator('.commander-cards.directory-grid').first().waitFor();assert.equal(await page.evaluate(()=>history.length),history);
  const commanderGeometry=await screen.evaluate(root=>{
    const grid=root.querySelector('.commander-cards.directory-grid'),section=grid.closest('.directory-section'),toolbar=root.querySelector('.commander-tabs');
    const bounds=e=>e.getBoundingClientRect(),last=toolbar.lastElementChild;
    return {grid:bounds(grid).width,results:bounds(root.querySelector('#cres')).width,section:section?bounds(section).width:0,clipped:bounds(last).right>bounds(toolbar).right+1};
  });
  assert(commanderGeometry.grid<=commanderGeometry.results+1,JSON.stringify(commanderGeometry));
  if(archive){
    await exactGrid(screen.locator('.commander-cards.directory-grid').first());
    const controlGeometry=await screen.evaluate(root=>[...root.querySelectorAll('.discovery-route-nav a,.commander-tabs button,.archive-result-heading .directory-layout button,.directory-filter-button')].map(e=>{
      const r=e.getBoundingClientRect();return {label:e.textContent||e.getAttribute('aria-label'),w:r.width,h:r.height,left:r.left,right:r.right};
    }));
    for(const control of controlGeometry){assert(control.h>=44&&control.w>=44&&control.left>=-1&&control.right<=width+1,JSON.stringify(control));}
    assert.equal(await screen.locator('#cq').count(),1);
    const labels=await screen.locator('.commander-tabs').evaluate(el=>[...el.querySelectorAll('button')].map(b=>{const box=b.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(b);return {box:[box.left,box.right],text:[...r.getClientRects()].map(x=>[x.left,x.right])};}));
    for(const l of labels)for(const x of l.text)assert(x[0]>=l.box[0]-1&&x[1]<=l.box[1]+1,JSON.stringify(l));
  }
  const categoryLast=screen.locator(".commander-tabs").locator("button").last();
  await categoryLast.scrollIntoViewIfNeeded();
  assert(await categoryLast.evaluate(e=>{const r=e.getBoundingClientRect(),rail=e.parentElement.getBoundingClientRect();return r.right<=rail.right+1&&r.left>=rail.left-1;}),"Trailing category must be reachable in the rail");
  visual.commanders=await signature(screen,[".primary-five-banner",".directory-masthead",".commander-tabs",".commander-cards.directory-grid",".directory-card-art"]);
  if(process.env.EVERCRAFT_DIRECTORY_RECORD)fs.writeFileSync(process.env.EVERCRAFT_DIRECTORY_RECORD,JSON.stringify(visual,null,2));
  if(process.env.EVERCRAFT_DIRECTORY_REFERENCE)assert.deepEqual(visual,JSON.parse(fs.readFileSync(process.env.EVERCRAFT_DIRECTORY_REFERENCE,"utf8")),"Directory/Commander presentation must match precalculated approved-source rendering");
  if(process.env.EVERCRAFT_DIRECTORY_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_DIRECTORY_SCREEN+'-commanders.png',scale:'css'});
  if(archive){
    await page.evaluate(()=>document.documentElement.style.fontSize='125%');
    assert(await screen.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'125% text must not overflow the archive');
  }
  assert.equal(await screen.getByRole('button',{name:'Popular',exact:true}).count(),0);assert.equal(await screen.getByRole('button',{name:'Trending',exact:true}).count(),0);
  assert.deepEqual(errors,[]);console.log(wk?'webkit':'chromium',width,'PASS distinct Cards/Commander discovery, exact cinematic image, adaptive grids, filters, curated groups and layout toggles without history entries');
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
