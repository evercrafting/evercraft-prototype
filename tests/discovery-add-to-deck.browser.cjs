const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const editions=require("./fixtures/card-source-quality.json");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const api={object:"card",lang:"en",games:["paper"],layout:"normal",digital:false,legalities:{commander:"legal"},released_at:"2026-11-30",prices:{usd:"1.25",usd_foil:"3.00"},set_name:"Secret Lair Drop"};
const sol={...api,...editions[0],type_line:"Artifact",cmc:1,mana_cost:"{1}",color_identity:[],oracle_text:"{T}: Add {C}{C}."};
const otherSol={...sol,id:"e6f79ab5-2587-44a2-b5cf-cc7d3c42abe2",set:"sld",collector_number:"7212",finishes:["nonfoil"]};
const baron={...api,name:"Baron Vladimir Harkonnen",id:"90923093-b29e-44d6-8e86-7e7c12dd3c92",oracle_id:"361cbda4-5dd2-4261-bf35-39a45627b027",
  set:"sld",collector_number:"2915",type_line:"Legendary Creature — Human Noble",mana_cost:"{3}{U}{B}{R}",cmc:6,color_identity:["U","B","R"],
  finishes:["nonfoil","foil"],scryfall_uri:"https://scryfall.com/card/sld/2915/baron-vladimir-harkonnen",image_uris:sol.image_uris};
const unknown={...sol,name:"Unverified Card",id:"9cd76789-589c-44ce-af40-51e5ffc53a5e",oracle_id:"9cd76789-589c-44ce-af40-51e5ffc53a5d",legalities:{},color_identity:undefined};
const banned={...unknown,name:"Banned Card",id:"080898dd-4492-42a7-ab41-ec90d28ad3c6",legalities:{commander:"banned"},color_identity:[]};
const rows=[baron,sol,otherSol,unknown,banned];
function deck(id,cmd,cards){return {id,name:"Twin Deck",cmd:[cmd],cards:{[cmd]:1,...cards},pr:{},status:"draft",runs:[],newAt:{},
  notes:[{text:"Private fixture note"}],tests:[{at:15,status:"testing",inn:"Example retained test",out:""}],visibility:"private",audiences:{discover:false,friends:false,pods:[]}};}

(async()=>{
 const server=await serveHomeScreen(()=>process.env.EVERCRAFT_DISCOVERY_BASELINE||process.cwd());
 const browser=await(engine==="webkit"?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:320,height:760},
    serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(context,"Discovery safety QA",{
    decks:{full:deck("full","gandalf-the-white",{plains:99}),
      room:deck("room","ghoulcaller-gisa",{swamp:98}), duplicate:deck("duplicate","gandalf-the-white",{plains:97,"sol-ring":1}),
      invalid:deck("invalid","plains",{plains:1}), noCopies:deck("noCopies","gandalf-the-white",{plains:1})}
  });
  await context.route(url=>url.origin!==new URL(server.base).origin,async route=>{
    const url=new URL(route.request().url());
    if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"){
      const query=url.searchParams.get("q").toLowerCase();
      const oracle=query.match(/oracleid:([\w-]+)/)?.[1];
      let data=oracle?rows.filter(row=>row.oracle_id===oracle):rows.filter(row=>query.includes(row.name.toLowerCase()));
      if(!oracle&&data.includes(sol))data=data.filter(row=>row!==otherSol);
      return route.fulfill({json:{object:"list",total_cards:data.length,has_more:false,data},headers:{"access-control-allow-origin":"*"}});
    }
    return route.abort();
  });
  const page=await context.newPage(),errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.setDefaultTimeout(18000);
  await page.clock.setFixedTime(new Date("2026-12-13T19:00:00Z"));
  await page.goto(server.base+"#/home");
  await page.locator('a[href="#/cards"]').first().tap();
  const search=page.locator("#cq"),detail=page.locator(".cdsheet");
  const selector=page.getByRole("dialog",{name:"Add to Deck",exact:true});
  const launch=detail.getByRole("button",{name:"Add to Deck",exact:true});
  const save=()=>page.evaluate(()=>JSON.parse(localStorage.ec5));
  const stash=()=>save().then(state=>Object.fromEntries(["full","room","duplicate","invalid","noCopies"].map(id=>[id,state.decks[id]])));
  async function card(name){
    await search.fill(name);
    await page.locator(".directory-card").filter({hasText:name}).first().tap();
    await detail.getByRole("heading",{name,exact:true}).waitFor();
  }
  async function closeDetail(){await detail.getByRole("button",{name:"Close card detail"}).tap();}
  await card(baron.name);
  const before=await stash();
  if(process.env.EVERCRAFT_DISCOVERY_BASELINE){
    await detail.getByRole("button",{name:"Add to deck",exact:true}).tap();
    await detail.locator('[data-a="cdadd"][data-d="full"]').tap();
    await page.getByRole("link",{name:"Open Decklist",exact:true}).tap();
    await page.locator("#listmain").waitFor();
    assert.match(await page.locator("#listmain").innerText(),/101 \/ 100/);
    await page.getByRole("button",{name:"Save",exact:true}).tap();
    assert.equal((await stash()).full.cards["baron-vladimir-harkonnen"],1);
    assert.equal((await stash()).full.status,"draft");
    console.log(engine+": baseline reproduces off-color Baron staged as 101/100 by the exact Directory add action and persisted by Save");
    return;
  }
  await launch.tap();
  await selector.getByText("Outside commander color identity").first().waitFor();
  const deckSearch=selector.getByRole("searchbox",{name:"Search decks"});
  const material=await selector.evaluate(panel=>{
    const chrome=panel.querySelector(".ec-sheet-chrome"),grip=chrome.querySelector(".ec-pull-row"),title=chrome.querySelector("h2");
    const g=grip.getBoundingClientRect(),h=chrome.getBoundingClientRect();
    return {center:Math.abs(g.x+g.width/2-h.x-h.width/2),top:title.getBoundingClientRect().top,
      gripBottom:g.bottom,paint:getComputedStyle(panel,"::before").backdropFilter,
      hit:getComputedStyle(panel,"::before").pointerEvents,foreground:getComputedStyle(panel).backdropFilter};
  });
  assert(material.center<1&&material.gripBottom<=material.top&&material.foreground==="none"&&material.hit==="none"&&/blur\(12px\)/.test(material.paint),JSON.stringify(material));
  await selector.locator(".ec-pull-row").evaluate(el=>{
    const fire=(type,y)=>{
      const touch={identifier:3,clientX:110,clientY:y};
      const event=new Event(type,{bubbles:true,cancelable:true});
      Object.defineProperties(event,{touches:{value:type==="touchend"?[]:[touch]},changedTouches:{value:[touch]}});
      el.dispatchEvent(event);
    };
    fire("touchstart",120);fire("touchmove",159);fire("touchmove",237);fire("touchend",237);
  });
  await selector.waitFor({state:"detached"});
  assert(await launch.evaluate(button=>button===document.activeElement));
  assert.deepEqual(await stash(),before,"Swipe cancellation of deck selection must not touch the library");
  await launch.tap();
  await selector.getByText("Outside commander color identity").first().waitFor();
  const size=await deckSearch.boundingBox();
  await deckSearch.tap();
  assert(await deckSearch.evaluate(input=>input===document.activeElement&&getComputedStyle(input.closest(".search")).outlineStyle==="none"),"One touch activates destination search without a second outline");
  assert.deepEqual(await deckSearch.boundingBox(),size,"Destination search focus leaves the field stationary");
  await deckSearch.fill("Gandalf");
  await selector.getByRole("button",{name:/Twin Deck Gandalf the White Outside/}).first().waitFor();
  await deckSearch.fill("");
  const gandalf=selector.getByRole("button",{name:/Twin Deck Gandalf the White Outside/}).first();
  assert.ok(await gandalf.isDisabled());
  assert.ok(await selector.locator("footer button").isDisabled());
  assert.deepEqual(await stash(),before);
  await page.keyboard.press("Escape");
  await selector.waitFor({state:"detached"});
  assert.ok(await launch.evaluate(button=>button===document.activeElement));
  await closeDetail();
  await card(unknown.name);
  assert.equal(await launch.count(),0);
  assert.match(await detail.locator("#cdleg").innerText(),/Legality unverified/);
  await closeDetail();
  await card(banned.name);
  assert.equal(await launch.count(),0);
  await closeDetail();
  await card(sol.name);
  await detail.locator("#cdstrip [data-cdp]").first().waitFor();
  const scroll=detail.locator(".sheet-scroll");
  const initialScroll=await scroll.evaluate(el=>el.scrollTop);
  await launch.tap();
  assert.ok(await selector.locator("header").isVisible());
  await selector.getByRole("searchbox").fill("Gisa");
  assert.equal(await selector.getByRole("button",{name:/Twin Deck Ghoulcaller Gisa/}).count(),1);
  assert.match(await selector.innerText(),/Ghoulcaller Gisa/);
  await selector.getByRole("searchbox").fill("");
  assert.ok(await selector.getByRole("button",{name:/Twin Deck.*Already in this deck/}).isDisabled());
  assert.ok(await selector.getByRole("button",{name:/Twin Deck Plains.*Fix the commander configuration first/}).isDisabled());
  assert(await selector.locator(".discovery-deck-thumb img").count()>=2);
  await selector.getByRole("button",{name:/Gandalf the White.*100 \/ 100.*Draft only/}).tap();
  await selector.getByText(/makes 101 \/ 100 cards/).waitFor();
  assert.deepEqual(await stash(),before);
  await selector.getByRole("button",{name:"Close deck selection"}).tap();
  await selector.waitFor({state:"detached"});
  assert.ok(await launch.evaluate(button=>button===document.activeElement));
  assert.equal(await scroll.evaluate(el=>el.scrollTop),initialScroll);
  await launch.tap();
  await selector.getByRole("button",{name:/Gandalf the White.*100 \/ 100.*Draft only/}).tap();
  if(process.env.EVERCRAFT_DISCOVERY_SHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_DISCOVERY_SHOTS,engine+"-deck-selector.png")});
  await selector.getByRole("button",{name:"Add to Draft",exact:true}).tap();
  await selector.waitFor({state:"detached"});
  const after=await stash();
  assert.equal(after.full.cards["sol-ring"],1);
  assert.equal(after.full.pr["sol-ring"].id,sol.id);
  assert.equal(after.full.pr["sol-ring"].finish,"foil");
  assert.equal(after.full.status,"draft");
  assert.deepEqual(after.full.tests,before.full.tests);
  assert.deepEqual(after.room,before.room);
  const confirmation=detail.locator(".toast.ec-notice.success-toast");
  await confirmation.waitFor();
  const contained=await confirmation.evaluate(el=>{
    const r=el.getBoundingClientRect(),host=el.parentElement.getBoundingClientRect();
    const undo=el.querySelector("button"),a=undo.getBoundingClientRect(),link=el.querySelector("a"),b=link.getBoundingClientRect();
    const hits=[document.elementFromPoint(a.x+a.width/2,a.y+a.height/2),document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)];
    const title=document.createRange();title.selectNodeContents(el.querySelector(".ec-notice-title"));
    return {inBounds:r.top>=Math.max(0,host.top)-1&&r.bottom<=Math.min(visualViewport.height,host.bottom)+1,
      reachable:undo.contains(hits[0])&&link.contains(hits[1]),
      touchSized:[a,b].every(rect=>rect.width>=44&&rect.height>=44),
      oneLine:new Set([...title.getClientRects()].map(box=>Math.round(box.top))).size<=1};
  });
  assert.deepEqual(contained,{inBounds:true,reachable:true,touchSized:true,oneLine:true});
  await page.getByRole("button",{name:"Undo",exact:true}).tap();
  assert.deepEqual(await stash(),before);
  await launch.tap();
  await selector.getByRole("button",{name:/Twin Deck Ghoulcaller Gisa.*99 \/ 100/}).tap();
  await selector.getByRole("button",{name:"Add to Deck",exact:true}).tap();
  await selector.waitFor({state:"detached"});
  assert.equal((await stash()).room.status,"complete");
  assert.equal((await stash()).room.cards["sol-ring"],1);
  await launch.tap();
  assert.ok(await selector.getByRole("button",{name:/Twin Deck Ghoulcaller Gisa.*Already in this deck/}).isDisabled());
  await selector.getByRole("button",{name:/Gandalf the White.*100 \/ 100.*Draft only/}).tap();
  await page.evaluate(()=>{
    const state=JSON.parse(localStorage.ec5);
    state.decks.full.cmd=["ghoulcaller-gisa"];
    localStorage.ec5=JSON.stringify(state);
  });
  await selector.getByRole("button",{name:"Add to Draft",exact:true}).tap();
  await selector.getByText(/saved deck changed/i).waitFor();
  assert.equal((await stash()).full.cards["sol-ring"],undefined);
  assert.deepEqual((await stash()).full.cmd,["ghoulcaller-gisa"]);
  await selector.getByRole("button",{name:"Close deck selection"}).tap();
  await closeDetail();
  await page.reload();
  assert.equal((await stash()).room.cards["sol-ring"],1);
  assert.deepEqual((await stash()).room.tests,before.room.tests);
  assert.deepEqual(errors,[]);
  console.log(engine+": wrong-color Baron, unknown/banned/release checks, same-name deck search, copy limits, explicit draft, exact foil, cancel/focus, stale writes, Undo and persisted changes PASS");
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
