const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright")
const assert=require('node:assert/strict')
let injected=0;
const path=require("node:path");
const cards=require("./fixtures/viewer-printings.json");
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8205/";
const image=path.resolve(__dirname,"../img/ghoulcaller-gisa-lg.webp");
const artworkIds=new Set(["9008e94a-cfec-473f-ae75-57586e45098d","b334e4c6-d316-4141-8889-f95afcc04701","3c0f7157-a375-499c-92c7-d47d2e95dbad",...cards.map(card=>card.id)]);
const artworkId=url=>url.pathname.split("/").at(-1).replace(/\.jpg$/,"");
const srcId=cards[0].id;
const sphereId="3eec33e2-7a9a-4cb9-bd50-ccccccc00205";
const sphere={...cards[0],id:sphereId,name:"Commander's Sphere",type_line:"Artifact",
  mana_cost:"{3}",cmc:3,color_identity:[],oracle_text:"{T}: Add one mana of any color in your commander's color identity.\nSacrifice this artifact: Draw a card.",
  image_uris:Object.fromEntries(["small","normal","large"].map(size=>[size,`https://cards.scryfall.io/${size}/front/3/e/${sphereId}.jpg`]))};
artworkIds.add(sphereId);
let releaseSphere;
const sphereMetadata=new Promise(resolve=>{releaseSphere=resolve});
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']})
 try {
 const context=await browser.newContext({...devices[process.env.EVERCRAFT_TEST_DEVICE||'iPhone 13'],serviceWorkers:'block'})
 await context.addInitScript(()=>{
   window.EvercraftAccount={localAccess:()=>true};
   if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'Preview',at:Date.now()}});
 });
 const warmed=[];
 await context.route(url=>url.origin!==new URL(base).origin,async route=>{
   const url=new URL(route.request().url());
   if(url.hostname==="api.scryfall.com"){
     if(url.pathname==="/cards/"+srcId)return route.fulfill({json:cards[0]});
     if(url.pathname.endsWith("/cards/named")){
       if(url.searchParams.get("exact")===sphere.name){
         await sphereMetadata;
         const retailerUnavailable=process.argv.includes("--no-retailer");
         return route.fulfill({json:retailerUnavailable?{...sphere,tcgplayer_id:null,purchase_uris:{}}:sphere});
       }
       const card=cards.find(card=>card.name===url.searchParams.get("exact"));
       return card?route.fulfill({json:card}):route.abort();
     }
     if(url.pathname.endsWith("/cards/collection"))return route.fulfill({json:{data:cards.filter(card=>route.request().postDataJSON().identifiers.some(item=>item.name===card.name))}});
   }
   if(!artworkIds.has(artworkId(url)))return route.abort();
   warmed.push(artworkId(url));
   await new Promise(resolve=>setTimeout(resolve,350));
   if(artworkId(url)===srcId&&url.pathname.startsWith("/large/")&&injected++===0)return route.abort();
   return route.fulfill({path:image,contentType:"image/webp"});
 });
 const page=await context.newPage(); const t0=Date.now()
 await page.goto(base+'#/analysis/gisa')
 const analysis=page.getByRole('button',{name:'Analyze deck'}); await analysis.waitFor(); const initial=Date.now()-t0; const t1=Date.now(); await analysis.click()
 await page.locator('#anrating').waitFor({timeout:35000})
 const scoreVisible=Date.now()-t1; await page.getByRole('status').filter({hasText:'Analysis ready'}).first().waitFor({timeout:30000}); const analysisDone=Date.now()-t1; const beforeUpgrades=warmed.length; assert(beforeUpgrades>0,"art should start while Analysis is open"); await page.getByRole('link',{name:'Find Upgrades'}).click(); console.log({initial,scoreVisible,analysisDone,beforeUpgrades})
 async function checkSwapFirstFrame(){
  const cut=await page.locator(".swap-remove figcaption b").first().innerText();
  await page.evaluate(({sphere,cut})=>{
    const state=JSON.parse(localStorage.ec5);
    const run=state.decks.gisa.runs.at(-1);
    run.engine.synergyCandidates=[{name:sphere.name,cut,delta:1,afterScore:run.score+1,afterBracket:run.bracket,
      oracle:sphere.oracle_text,card:{tl:sphere.type_line,mc:sphere.mana_cost,mv:sphere.cmc,ot:sphere.oracle_text,ci:[]}}];
    localStorage.ec5=JSON.stringify(state);
  },{sphere,cut});
  await page.reload();
  const swapCard=page.locator(".swap-add").getByRole("button",{name:"Open "+sphere.name,exact:true});
  const tileUrl=await swapCard.evaluate(async (button,name)=>{
    // The recommendation tile has already painted a thumbnail, but the matching
    // full artwork is still waiting for printing metadata.
    const thumbnail=new Image();
    thumbnail.className="cardimg";
    thumbnail.alt=name;
    thumbnail.src="img/sol-ring.webp";
    await thumbnail.decode();
    button.replaceChildren(thumbnail);
    return thumbnail.currentSrc;
  },sphere.name);
  await swapCard.tap();
  await page.getByRole("dialog",{name:"Card viewer"}).waitFor();
  const opened=await page.locator(".viewer .slot:not(.side) .hi").evaluate(photo=>({
    src:photo.currentSrc, painted:photo.complete&&photo.naturalWidth>0&&photo.classList.contains("on")
  }));
  assert.deepEqual(opened,{src:tileUrl,painted:true},"the first viewer frame should reuse the visible tile");
  const search=page.getByRole("link",{name:"Search TCGplayer for "+sphere.name});
  assert(await search.isVisible(),"cart should be visible while printing metadata is blocked");
  const fallback=new URL(await search.getAttribute("href"));
  assert.equal(fallback.origin,"https://www.tcgplayer.com");
  assert.equal(fallback.searchParams.get("productName"),sphere.name);
  releaseSphere();
  await page.waitForFunction(id=>{
    const photo=document.querySelector(".viewer .slot:not(.side) .hi");
    return photo?.naturalWidth===672&&photo.src.includes(id)&&photo.classList.contains("on");
  },sphereId,{timeout:10000});
  if(process.argv.includes("--no-retailer")){
    assert(await search.isVisible(),"cart should remain available when the printing has no listing");
    assert.equal(await search.getAttribute("href"),fallback.href);
    console.log("The retailer search remains available when the printing has no product link.");
    return;
  }
  const exact=await page.getByRole("link",{name:"View this printing on TCGplayer"}).getAttribute("href");
  assert.equal(new URL(exact).pathname,"/product/"+sphere.tcgplayer_id);
  assert.equal(new URL(exact).searchParams.get("Printing"),"Normal");
  console.log("The swap viewer shows an immediate retailer search and upgrades to the exact product.");
 }
 if(process.argv.includes("--first-frame")){await checkSwapFirstFrame();return}
 await page.locator('.synergy-candidates summary').tap()
 const rows=page.locator('.synergy-candidates [data-synergy-name]')
 const more=page.getByRole("button",{name:/Show more/});
 const named=name=>page.locator('.synergy-candidates [data-synergy-name="'+name+'"]');
 for(let step=0;step<30&&await more.count()&&(!await named("Phyrexian Altar").count()||!await named("Cemetery Reaper").count());step++)await more.click();
 const names=await rows.evaluateAll(rows=>rows.map(row=>row.dataset.synergyName))
 assert(names.length>=5)
 const selected=names.indexOf('Phyrexian Altar')
 assert(selected>0&&selected<names.length-1)
 await rows.nth(selected).scrollIntoViewIfNeeded(); const startScroll=await page.evaluate(()=>document.querySelector('#app > main.screen').scrollTop); const coldStart=Date.now(); await rows.nth(selected).tap()
 const current=page.locator('#vname')
 await current.waitFor();
 await page.waitForFunction(()=>document.querySelector('.viewer .slot:not(.side) img.hi')?.naturalWidth>0,null,{timeout:10000});
 console.log('cold art',Date.now()-coldStart);
 await page.waitForFunction(()=>{const i=document.querySelector('.viewer .slot:not(.side) img.hi');return i?.naturalWidth===672&&i.src.includes('95d9f93c')},null,{timeout:10000});
 assert.match(await page.locator('#vinfo').innerText(),/Non-foil/);
 assert.equal(await current.textContent(),names[selected])
 assert.equal((await page.locator('#vcount').textContent()).replace(/\s/g,'').split('/')[0],String(selected+1))
 const cdp=await context.newCDPSession(page)
 async function swipe(direction,enlarged=false){
  const card=await page.locator(enlarged?'.lb-img:not([aria-hidden])':'.viewer .slot:not(.side) .slide').boundingBox()
  const cx=await page.evaluate(()=>innerWidth/2),cy=card.y+card.height/2
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx+direction*48,y:cy}]})
  for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx+direction*(48-96*i/8),y:cy}]})
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
 }
 assert.match(await page.locator('#vinfo').innerText(),/sacrifice outlet|Ramp/i);
 await page.locator('#vtcg[href*="276325"][href*="Printing=Normal"]').waitFor();
 assert.match(await page.locator('#vinfo').innerText(),/2X2 #311/);
 await page.locator('.viewer .slot:not(.side) .slide').tap();
 const enlarged=page.locator('.lb');
 await enlarged.waitFor();
 await swipe(1,true);
 await page.waitForFunction(name=>document.querySelector('.lb')?.getAttribute('aria-label')==='Enlarged card: '+name,names[selected+1]);
 await swipe(-1,true);
 await page.waitForFunction(name=>document.querySelector('.lb')?.getAttribute('aria-label')==='Enlarged card: '+name,names[selected]);
 await enlarged.locator('.lb-img:not([aria-hidden])').evaluate(image=>Promise.allSettled(image.getAnimations().map(animation=>animation.finished)));
 const enlargedCard=await enlarged.locator('.lb-img:not([aria-hidden])').boundingBox();
 const start={x:enlargedCard.x+enlargedCard.width/2,y:enlargedCard.y+enlargedCard.height/2};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
 for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x,y:start.y+i*15}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await enlarged.waitFor({state:'detached'});
 await swipe(1)
 assert.equal(await current.textContent(),names[selected+1])
 await swipe(-1)
 assert.equal(await current.textContent(),names[selected])
 await swipe(-1)
 assert.equal(await current.textContent(),names[selected-1])
 await page.getByRole('button',{name:'Next card'}).tap()
 assert.equal(await current.textContent(),names[selected])
 const openArt=await page.locator('.viewer .slot:not(.side) .slide').boundingBox()
 const x=await page.evaluate(()=>innerWidth/2),y=openArt.y+openArt.height/2
 await page.waitForTimeout(400);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
 for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+i*22}]})
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
 await page.locator('.viewer').waitFor({state:'detached',timeout:4000}); assert(startScroll>0); assert.equal(await page.evaluate(()=>document.querySelector('#app > main.screen').scrollTop),startScroll);
 console.log('Complete ranked list, touch swipes in both directions, arrows, row art recovery passed')
 for(const name of ['Cemetery Reaper','Phyrexian Altar']){
  const row=page.locator('.synergy-candidates button').filter({has:page.getByText(name,{exact:true})})
  await row.scrollIntoViewIfNeeded(); const scroll=await page.evaluate(()=>document.querySelector('#app > main.screen').scrollTop); const artStart=Date.now(); await row.tap()
  const art=page.locator('.viewer .slot:not(.side) img.hi.on').and(page.getByAltText(name,{exact:true}));
  await art.waitFor({state:'visible',timeout:4500});
  await page.waitForFunction(name=>[...document.querySelectorAll('.viewer .slot:not(.side) img.hi.on')].some(img=>img.alt===name&&img.naturalWidth===672),name,{timeout:8000});
  console.log(name,Date.now()-artStart,await art.evaluate(i=>({src:i.src.slice(0,115),width:i.naturalWidth})));
  await page.getByRole('button',{name:'Close and return'}).tap()
  await page.locator('.viewer').waitFor({state:'detached',timeout:4000})
  assert.equal(await page.locator('.synergy-candidates').getAttribute('open'),''); console.log('return', scroll, await page.evaluate(()=>document.querySelector('#app > main.screen').scrollTop)); assert(Math.abs(await page.evaluate(()=>document.querySelector('#app > main.screen').scrollTop)-scroll)<5)
 }
 assert(injected>0,'fixture must inject an image failure');
 await checkSwapFirstFrame();
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
