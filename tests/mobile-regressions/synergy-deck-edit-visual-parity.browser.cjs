const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const {commanderBrowserFixture}=require('../support/commander-policy-browser.cjs');
const {readFileSync}=require('node:fs');
const {gunzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
// The actual ranked catalogue deliberately ships without all printing art.
// Supply synthetic printing transport for exact names, not synthetic ranking
// or injected DOM state. Missing metadata must not leave the tested face hidden.
const oracleByName=new Map(Array.from({length:6},(_,i)=>JSON.parse(gunzipSync(readFileSync(`upgrade-catalog-${i}.bin`)))).flat().map(card=>[card.name.toLowerCase(),card]));
const printingById=new Map();
function printingFor(name){
 const card=oracleByName.get(String(name||'').toLowerCase());
 if(!card)return null;
 const hex=createHash('sha256').update('synergy-visual-parity-printing:'+card.oracle_id).digest('hex');
 const id=`${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-8${hex.slice(17,20)}-${hex.slice(20,32)}`;
 if(printingById.has(id))return printingById.get(id);
 const image_uris=Object.fromEntries(['small','normal','large','png'].map(size=>[size,`https://cards.scryfall.io/${size}/front/${id[0]}/${id[1]}/${id}.${size==='png'?'png':'jpg'}`]));
 const row={...card,id,image_uris,object:'card',games:['paper'],finishes:['nonfoil'],set:'fdn',set_type:'core',lang:'en',collector_number:'1',digital:false,border_color:'black',released_at:'2024-11-15',legalities:{commander:card.legal_commander},prices:{usd:String(card.price??'')}};
 printingById.set(id,row);
 return row;
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,''):bytes});
 const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  const ctx=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'no-preference'});
  await useLocalLibrary(ctx,'Synergy visual parity QA');
  const fixture=await commanderBrowserFixture();
  await ctx.route('**/*',route=>{
   const url=new URL(route.request().url()),payload=fixture.routes.get(url.href);
   if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith('/index.html')?'text/html':'application/json',headers:{'access-control-allow-origin':'*'}});
   if(url.origin===new URL(host.base).origin)return route.continue();
   if(url.hostname==='api.scryfall.com'){
    const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type,accept'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(url.pathname==='/cards/collection'){
     const identifiers=route.request().postDataJSON().identifiers;
     const rows=identifiers.map(item=>item.name?printingFor(item.name):printingById.get(item.id));
     return route.fulfill({json:{object:'list',data:rows.filter(Boolean),not_found:identifiers.filter((_,i)=>!rows[i])},headers});
    }
    const row=url.pathname==='/cards/named'?printingFor(url.searchParams.get('exact')):printingById.get(url.pathname.split('/')[2]);
    if(row)return route.fulfill({json:row,headers});
   }
   // Use a decoded raster, just like the real printing transport and the
   // shared flight's canvas source. Do not make SVG decoding a test variable.
   if(route.request().resourceType()==='image')return route.fulfill({path:'img/ghoulcaller-gisa-lg.webp',contentType:'image/webp',headers:{'access-control-allow-origin':'*'}});
   return route.fulfill({status:404,contentType:'application/json',body:'{}',headers:{'access-control-allow-origin':'*'}});
  });
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  const viewer=p.locator('.viewer'),full=p.locator('.lb[role=dialog]');
  // The initial deck route can replace its first result while shell hydration
  // resolves. Reacquire only a detached setup tile, never retry a failed tap,
  // artwork assertion or animation. The real visible decoded face is required.
  async function prepareCard(tile,selector){
   for(let attempt=0;;attempt++){
    try{
     await tile.waitFor({state:'visible',timeout:30000});
     await tile.scrollIntoViewIfNeeded();
     await tile.locator(selector).waitFor({state:'visible',timeout:30000});
     await tile.locator(selector).evaluate(async img=>{await img.decode();if(!img.isConnected)throw Error('Setup artwork is not attached to the DOM');});
     return;
    }catch(error){
     if(attempt>=3||!/not attached to the DOM|not connected|Element is detached/.test(error.message))throw error;
     await p.evaluate(()=>new Promise(requestAnimationFrame));
    }
   }
  }
  const waitSettled=()=>p.waitForFunction(()=>{const v=document.querySelector('.viewer'),im=v?.querySelector('.slot:not(.side)[aria-hidden="false"] img.hi.on');return im?.complete&&im.naturalWidth>0&&!v.querySelector('.decklist-shared-flight')&&!v.classList.contains('decklist-shared-transition')});
  const material=()=>viewer.evaluate(v=>{
   const style=(n,pseudo)=>getComputedStyle(n,pseudo),panel=v.querySelector('.card-detail-panel'),slide=v.querySelector('.slot:not(.side)[aria-hidden="false"] .slide'),scrim=v.querySelector('.scrim');
   const m=style(panel,'::before'),s=style(scrim),a=style(slide);
   return {marked:v.classList.contains('decklist-card-viewer'),shared:v.classList.contains('decklist-shared-viewer'),
     panel:[m.backgroundColor,m.backdropFilter||m.webkitBackdropFilter,m.borderRadius],scrim:[s.backgroundColor,s.backdropFilter||s.webkitBackdropFilter],
     frame:[a.boxShadow,a.borderRadius,a.overflow],art:[...slide.querySelectorAll('img')].map(i=>style(i).boxShadow),
     side:style(v.querySelector('.slot.side .slide'),'::before').backgroundColor};
  });
  const crisp=shadow=>{
   assert.match(shadow,/rgba\(255,\s*255,\s*255,\s*0\.22\)/,'keep the approved single fine rim');
   assert.doesNotMatch(shadow,/(?:rgba|rgb)\(0,\s*0,\s*0(?:,|\))/,'no dark cast shadow or black feather');
  };
  // Native touch image lift snapshots the real image node. The owner
  // requested no white rim flash in that snapshot: mobile fullscreen has
  // no app-painted hairline throughout entry, hold, and return, while the
  // ordinary detail frame keeps the approved rim and glass unchanged.
  const touchLift=await p.evaluate(()=>matchMedia('(any-pointer:coarse)').matches);
  const enlargedRim=shadow=>touchLift?assert.equal(shadow,'none','native enlarged image has no painted rim during return'):crisp(shadow);
  // Pause the real nested return and sample its material during the artwork flight.
  // Do not test only a settled screenshot: the old Synergy glass changed precisely
  // at the fullscreen-to-detail handoff.
  async function cycle(expected){
   const before=await material();assert.deepEqual(before,expected);
   const face=viewer.locator('.slot:not(.side)[aria-hidden="false"] .slide');
   await face.tap();
   await full.waitFor();
   await p.waitForFunction(()=>document.querySelector('.lb.in:not(.is-shared-moving) .lb-img')?.naturalWidth);
   assert.equal(await full.getAttribute('data-shared-decklist'),'');
   assert.deepEqual((await material()).panel,before.panel,'covered detail keeps its existing glass, not a different blur');
   enlargedRim(await full.locator('.lb-img').evaluate(el=>getComputedStyle(el).boxShadow));
   await p.evaluate(()=>{
    const native=Element.prototype.animate;
    window.heldReturn=[];
    Element.prototype.animate=function(...args){
     const animation=native.apply(this,args);
     if(this.closest('.lb.is-shared-moving')||this.matches('.viewer.lb-source-fading .v-content')){
      animation.pause();animation.currentTime=0;window.heldReturn.push(animation);
     }
     return animation;
    };
    window.restoreReturn=()=>{Element.prototype.animate=native;};
   });
   await full.getByRole('button',{name:'Close enlarged card'}).tap();
   const samples=await p.evaluate(async()=>{
    const v=document.querySelector('.viewer'),lb=document.querySelector('.lb'),img=lb.querySelector('.lb-img');
    const art=img.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform));
    if(!art)throw Error('Missing held shared return');
    const frames=[];
    for(const progress of [0,.25,.5,.75,.95]){
     for(const a of window.heldReturn)a.currentTime=art.effect.getTiming().duration*progress;
     await new Promise(requestAnimationFrame);
     const s=getComputedStyle(v.querySelector('.card-detail-panel'),'::before');
     frames.push({glass:[s.backgroundColor,s.backdropFilter||s.webkitBackdropFilter,s.borderRadius],
      rim:getComputedStyle(img).boxShadow,opacity:+getComputedStyle(v.querySelector('.v-content')).opacity});
    }
    window.restoreReturn();for(const a of window.heldReturn)a.play();return frames;
   });
   for(const f of samples){assert.deepEqual(f.glass,before.panel,'glass paint must not switch or fade in independently');enlargedRim(f.rim);}
   assert(samples[0].opacity<=.02&&samples.at(-1).opacity>.9,'detail reveals on the artwork clock before landing');
   await full.waitFor({state:'detached'});
   assert.deepEqual(await material(),before,'no material or frame snap on final handoff');
   assert.equal(await viewer.locator('.decklist-shared-flight,.lb-shared-source-hidden').count(),0);
  }
  await p.goto(host.base+'#/list/gisa',{waitUntil:'domcontentloaded'});
  const edit=p.locator('#g-sol-ring > .open');await prepareCard(edit,'img.cardimg');await edit.tap();
  await waitSettled();
  const expected=await material();assert(expected.marked&&expected.shared);crisp(expected.frame[0]);assert(expected.art.every(s=>s==='none'));
  await cycle(expected);
  await viewer.getByRole('button',{name:'Close and return'}).tap();await viewer.waitFor({state:'detached'});
  await p.goto(host.base+'#/analysis/gisa',{waitUntil:'domcontentloaded'});
  await p.getByRole('button',{name:'Analyze deck',exact:true}).tap();
  await p.getByText('Analysis ready',{exact:false}).first().waitFor({timeout:60000});
  await p.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).tap();
  const screen=p.locator('main.synergy-screen'),tiles=p.locator('.synergy-results [data-synergy-name]');
  await tiles.nth(1).waitFor({timeout:60000});
  const tile=tiles.nth(1);await prepareCard(tile,'.directory-card-art img');
  const source=tile.locator('.directory-card-art img');await source.scrollIntoViewIfNeeded();
  const selected=await tile.getAttribute('data-card'),sourceState=await source.evaluate(img=>{const r=img.getBoundingClientRect();return {ready:img.complete&&img.naturalWidth>0&&!img.hidden,visible:r.width>2&&r.height>2&&r.bottom>0&&r.top<innerHeight,width:r.width,height:r.height};});
  assert(sourceState.ready&&sourceState.visible,'the exact decoded artwork is visibly positioned for the tap');
  const start=await screen.evaluate(el=>el.scrollTop);
  // Observe the first mounted shared flight, before it could retire.
  await p.evaluate(()=>{
   window.sawSynergyFlight=false;
   const ob=new MutationObserver(()=>{if(document.querySelector('.viewer > .decklist-shared-flight')){window.sawSynergyFlight=true;ob.disconnect();}});
   ob.observe(document.body,{subtree:true,childList:true});
  });
  await source.tap();await waitSettled();
  assert.equal(await viewer.locator('.slot:not(.side)[aria-hidden="false"]').getAttribute('data-s'),selected,'the tapped card owns the viewer');
  assert(await p.evaluate(()=>window.sawSynergyFlight),'Synergy uses the actual Deck Edit tile-to-detail artwork flight: '+JSON.stringify({selected,sourceState,viewer:await viewer.getAttribute('class'),route:p.url()}));
  assert.equal(await viewer.locator('[data-inc],[data-dec],[data-print],[data-a=remove],[data-a=keepone]').count(),0,'the viewer stays read-only');
  for(let i=0;i<2;i++)await cycle(expected);
  await viewer.getByRole('button',{name:'Close and return'}).tap();await viewer.waitFor({state:'detached'});
  assert(Math.abs(await screen.evaluate(el=>el.scrollTop)-start)<4);
  assert.equal(await p.locator('.decklist-shared-source-hidden,.decklist-shared-flight,.lb').count(),0);
  assert.deepEqual(errors,[]);
  await ctx.close();
 }finally{await browser.close();await host.close()}
 console.log('Synergy and Deck Edit: identical glass/face paint, shared flight, no black feather or late glass reveal PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
