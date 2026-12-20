const assert=require("node:assert/strict"),{chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",desktop=process.env.EC_DESKTOP==="1";
const id="7787f5bf-7ed0-4653-9e51-4fb2c357ec37",slug="ancient-tomb",url="https://cards.scryfall.io/normal/front/7/7/"+id+".jpg";
const card={s:slug,n:"Ancient Tomb",sid:id,oid:"bcbf7308-38d3-4a47-8c49-e83a84fcff94",tl:"Land",mc:"",mv:0,set:"uma",setName:"Ultimate Masters",cn:"236",fin:["nonfoil","foil","etched"],legal:"legal",sec:"Land",ci:[],remote:{normal:url,large:url},artist:"Jenn Ravenna Tran",lang:"en",gc:true};
const banned={...card,s:"rail-banned",n:"Rail Fixture",legal:"banned"};
const deck={id:"badge-qa",name:"Badges QA",kind:"built",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,"swamp":96,[slug]:2,[banned.s]:2,"sol-ring":1},pr:{[slug]:{id,set:"uma",set_name:"Ultimate Masters",cn:"236",normal:url,large:url,finish:"etched"}},runs:[],notes:[],tests:[],newAt:{[slug]:Date.now()-1000,[banned.s]:Date.now()-1000},opened:1,created:1,edited:1,status:"draft",visibility:"private"};
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd());
 const br=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-gpu"]}));
 try{
  const ctx=await br.newContext({...(desktop?{}:devices[wk?"iPhone 13":"Pixel 7"]),viewport:{width:desktop?1280:wk?390:320,height:844},hasTouch:!desktop,serviceWorkers:"block"});
  if(!desktop)await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  await useLocalLibrary(ctx,"Badge QA",{cardDB:{[slug]:card,[banned.s]:banned},decks:{"badge-qa":deck}});
  await ctx.route(u=>u.origin!==new URL(server.base).origin,r=>{
   const target=new URL(r.request().url());
   if(target.hostname==="cards.scryfall.io")return r.fulfill({path:process.cwd()+"/img/sol-ring-lg.webp",contentType:"image/webp"});
   if(target.hostname==="api.scryfall.com"&&target.pathname==="/cards/search"){
    const term=target.searchParams.get("q")||"", oracle=term.match(/oracleid:([a-f0-9-]+)/i)?.[1]; const singleton=!oracle&&!term.includes("!");
    const printing={object:"card",name:card.n,id,oracle_id:oracle||card.oid,set:card.set,set_name:card.setName,collector_number:card.cn,lang:"en",released_at:"2018-12-07",image_uris:{normal:url,large:url,small:url},layout:"normal",type_line:"Land",finishes:singleton?["foil"]:card.fin,legalities:{commander:"legal"},color_identity:[],mana_cost:"",cmc:0,games:["paper"],digital:false,prices:{usd:"50",usd_foil:"70",usd_etched:"80"}};
    return r.fulfill({json:{object:"list",data:[printing],has_more:false,total_cards:1},headers:{"access-control-allow-origin":"*"}});
   }
   return r.abort();
  });
  const page=await ctx.newPage();await page.goto(server.base+"#/list/badge-qa",{waitUntil:"domcontentloaded"});
  const tile=page.locator("#g-"+slug),art=tile.locator(".open>.cardimg"),row=tile.locator(".deck-card-indicators"),fresh=tile.locator(".newtag");
  await art.waitFor();
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks["badge-qa"]);
  const before=await saved();
  assert.equal(await row.locator(".ec-card-grid-gc").getAttribute("title"),"Game Changer");
  assert.equal(await row.locator("[data-card-grid-finish]").getAttribute("title"),"Etched");
  assert.equal(await art.getAttribute("src"),url);
  assert.equal(await row.locator(":scope > .grid-finish").innerText(),"Etched");
  const dots=tile.getByRole("button",{name:/Card actions/});
  const [i,r,b,n]=await Promise.all([art.boundingBox(),row.boundingBox(),dots.boundingBox(),fresh.boundingBox()]);
  assert(i&&r&&b&&n);
  assert(r.y>=i.y+i.height-1&&r.y+r.height<=i.y+i.height+21,"one compact status rail below the complete card");
  assert(b.x>=i.x+i.width-45&&b.y+b.height<=i.y+i.height&&i.y+i.height-b.y-b.height<=4,"dots anchored within the lower-right card corner");
  assert(n.y+n.height<=i.y+1&&Math.abs(n.x-i.x)<2,"NEW fits the top-left outside the printed name");
  const warningTile=page.locator("#g-"+banned.s);
  const warningCount=warningTile.locator(".qb.bad"),legality=warningTile.locator(".flag");
  assert.match(await warningCount.getAttribute("title"),/has 2 copies/);
  assert.equal(await legality.getAttribute("title"),"Banned in Commander");
  const [wi,wn,wq,wf]=await Promise.all([
    warningTile.locator(".open>.cardimg").boundingBox(),warningTile.locator(".newtag").boundingBox(),
    warningCount.boundingBox(),legality.boundingBox()
  ]);
  assert(wi&&wn&&wq&&wf);
  assert(wn.x+wn.width<=wq.x&&wq.x+wq.width<=wi.x+wi.width+1,"NEW and quantity fit on opposite sides");
  assert(Math.max(wn.y+wn.height,wq.y+wq.height)<=wf.y+1,"separate lane for legality warning");
  assert(wf.y+wf.height<=wi.y&&wf.x+wf.width<=wi.x+wi.width+1,"legality label fits above complete card");
  assert(Math.abs(i.y-wi.y)<2,"neighboring land tiles keep their artwork aligned");
  assert(b.width>=44&&b.height>=44&&r.y>=b.y+b.height,"separate touch and badge geometry");
  const painted=await dots.evaluate(el=>getComputedStyle(el,"::before").inset);assert.equal(painted,"10px");
  assert.equal(await dots.evaluate(el=>getComputedStyle(el.querySelector("svg")).width),"14px");
  assert.match(await dots.evaluate(el=>getComputedStyle(el,"::before").borderRadius),/50%/);
  await dots.click();const menu=page.locator(".deck-card-actions");await menu.waitFor();
  await menu.getByText(/Ultimate Masters.*#236.*Etched/).waitFor();
  await menu.getByRole("button",{name:"Change printing or finish",exact:true}).click();
  const picker=page.locator(".exact-printing-picker");await picker.waitFor();
  await picker.locator("[data-fin=foil]").click({timeout:9000}).catch(async error=>{console.error(await picker.innerText());throw error});
  await picker.getByRole("button",{name:/Use this printing/}).click();
  await row.locator('[data-card-grid-finish="foil"]').waitFor();
  assert.equal(await row.locator('[data-card-grid-finish]').getAttribute("title"),"Foil");
  await page.locator("#ubundo").click();
  await row.locator('[data-card-grid-finish="etched"]').waitFor();
  assert.deepEqual(await saved(),before);
  const adderBtn=page.getByRole("button",{name:"Add Cards",exact:true});
  await adderBtn.click();const adder=page.getByRole("dialog",{name:"Add cards"});
  await adder.getByRole("searchbox").fill("ancient tomb");
  const match=adder.locator('[data-adder-row="ancient-tomb"]');await match.waitFor();
  const adderGrid=adder.getByRole("button",{name:/Grid view|Grid/,exact:true});
  if(await adderGrid.count())await adderGrid.first().click();
  if(await adder.evaluate(el=>el.dataset.adLayout==="grid")){
    const [aa,ab,add]=await Promise.all([match.locator(".ad-inspect>img").boundingBox(),match.locator(".ec-card-quick-trigger").boundingBox(),match.locator(".ad-result-add").boundingBox()]);
    assert(aa&&ab&&add&&ab.width>=44&&ab.height>=44);
    assert(ab.x>=aa.x+aa.width-45&&ab.y+ab.height<=aa.y+aa.height+1&&aa.y+aa.height-ab.y-ab.height<=4&&add.y>ab.y+ab.height);
    const adDots=match.locator(".ec-card-quick-trigger");
    assert.equal(await adDots.evaluate(el=>getComputedStyle(el,"::before").inset),"10px");
    assert.equal(await adDots.evaluate(el=>getComputedStyle(el.querySelector("svg")).width),"14px");
    assert(await match.locator(".ec-card-grid-gc").isVisible());
  }
  const adderClose=adder.locator('[data-a="closesheet"],[data-a="closeadder"]').first();await adderClose.click();await adder.waitFor({state:"hidden"});
  await page.getByRole("button",{name:/Decklist options/}).click();
  const list=page.locator('[data-a="decklist-layout"][data-v="list"]');await list.click();
  assert.match(await tile.locator(".decklist-row-copy").innerText(),/236.*Etched/);
  assert.deepEqual(await saved(),before);
  await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
  await page.locator("#cq").fill("Ancient Tomb");
  const result=page.locator(".directory-grid .directory-card").filter({hasText:"Ancient Tomb"}).first();
  await result.waitFor({timeout:12000});
  await result.locator('.ec-card-grid-gc').waitFor();
  await result.locator('.ec-card-print-sparkle[data-card-grid-finish="foil"]').waitFor();
  const [ci,cb]=await Promise.all([result.locator(".directory-card-art").boundingBox(),result.locator(".ec-card-grid-indicators").boundingBox()]);
  assert(ci&&cb&&cb.y>=ci.y+ci.height-1);
  console.log(wk?"WebKit":desktop?"Desktop Chromium":"Android Chromium","PASS separate badge/touch geometry, exact full card, accessible Etched, title-safe warnings, paint-only compact dots over card, card actions and saved data.");
 }finally{await br.close();await server.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
