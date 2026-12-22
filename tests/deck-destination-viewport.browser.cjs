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
 const server=await serveHomeScreen(()=>process.cwd());
 const browser=await(engine==="webkit"?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const [width,height,installed] of [[667,270,true],[754,342,false],[320,568,false],[1440,900,false]]){
  const context=await browser.newContext({...((width>1000)?{hasTouch:true}:devices[engine==="webkit"?"iPhone 13":"Pixel 7"]),viewport:{width,height},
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
  if(installed)await context.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
  await page.goto(server.base+"#/home");
  if(installed)await page.evaluate(()=>{document.documentElement.style.setProperty("--sat","15px");document.documentElement.style.setProperty("--sab","21px");});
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
  async function assertGraphite(button){
    await button.waitFor();
    const got=await button.evaluate(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();
      return {fill:s.backgroundColor,ink:s.color,border:s.borderTopColor,height:r.height,legacy:e.classList.contains("pri")};
    });
    assert.deepEqual([got.fill,got.ink,got.border,got.legacy],["rgb(31, 31, 31)","rgb(243, 239, 231)","rgb(71, 71, 71)",false],JSON.stringify(got));
    assert(got.height>=44,JSON.stringify(got));
  }
  // Exercise the Universal Viewer opened by Inspect inside Add Cards,
  // not just the visually similar Card Directory entry.
  await page.goto(server.base+"#/list/room");
  await page.getByRole("button",{name:"Decklist options",exact:true}).tap();
    await page.getByRole("button",{name:"Advanced Search",exact:true}).tap();
  const viewerBefore=await stash();
  const adder=page.getByRole("dialog",{name:"Add cards",exact:true});
  await adder.getByRole("searchbox").fill("Sol Ring");
  await adder.getByRole("button",{name:"Inspect Sol Ring",exact:true}).tap();
  await detail.getByRole("heading",{name:"Sol Ring",exact:true}).waitFor();
  await detail.locator("#cdstrip [data-cdp]").first().tap();
  const mountedDetail=await detail.elementHandle();
  await assertGraphite(launch);
  await launch.tap();
  const pending=selector.locator("footer button");
  assert(await pending.isDisabled());
  await selector.getByRole("button",{name:/Gandalf the White.*100 \/ 100.*Draft only/}).tap();
  await assertGraphite(pending);
  await selector.getByRole("button",{name:"Close deck selection",exact:true}).tap();
  await selector.waitFor({state:"detached"});
  assert(await mountedDetail.evaluate(e=>e.isConnected));
  assert.deepEqual(await stash(),viewerBefore);
  await closeDetail();await detail.waitFor({state:"detached"});
  await adder.getByRole("button",{name:"Back to decklist",exact:true}).tap();
  await adder.waitFor({state:"detached"});
  await page.goto(server.base+"#/cards");
  await card(sol.name);
  await assertGraphite(launch);
  await detail.locator("#cdstrip [data-cdp]").first().waitFor();
  await launch.tap();
  const before=await stash(),add=selector.getByRole("button",{name:"Add to Draft",exact:true});
  await selector.getByRole("button",{name:/Gandalf the White.*100 \/ 100.*Draft only/}).tap();
  await selector.getByText(/makes 101 \/ 100 cards/).waitFor();
  const geom=()=>add.evaluate(e=>{
    const r=e.getBoundingClientRect(),d=e.closest("dialog").getBoundingClientRect(),v=visualViewport;
    const vis=Math.min(r.bottom,d.bottom,v.offsetTop+v.height)-Math.max(r.top,d.top,v.offsetTop);
    const wide=Math.min(r.right,d.right,v.offsetLeft+v.width)-Math.max(r.left,d.left,v.offsetLeft);
    return {vis,wide,width:r.width,height:r.height,top:r.top,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
  });
  const start=await geom();
  assert(start.hit && start.vis>=43.5 && start.wide>=start.width-.5 && start.height>=44,JSON.stringify(start));
  const movement=await selector.locator(".discovery-selector-scroll").evaluate(async e=>{
    const box=e.closest("dialog"),h=box.querySelector("header");
    const a=[box.scrollTop,h.getBoundingClientRect().top,e.scrollTop];e.scrollTop=e.scrollHeight;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    return [a,[box.scrollTop,h.getBoundingClientRect().top,e.scrollTop],e.scrollHeight-e.clientHeight];
  });
  assert.deepEqual(movement[0].slice(0,2),movement[1].slice(0,2));
  if(height<400)assert(movement[2]>0&&movement[1][2]>0,JSON.stringify(movement));
  assert(Math.abs((await geom()).top-start.top)<1);
  assert.deepEqual(await stash(),before);
  await add.tap();await selector.waitFor({state:"detached"});
  const after=await stash();
  assert.equal(after.full.cards["sol-ring"],1);
  assert.equal(after.full.pr["sol-ring"].id,sol.id);
  assert.equal(after.full.pr["sol-ring"].finish,"foil");
  assert.equal(after.full.status,"draft");
  for(const other of ["room","duplicate","invalid","noCopies"]) assert.deepEqual(after[other],before[other]);
  await detail.getByRole("button",{name:"Undo",exact:true}).tap();
  assert.deepEqual(await stash(),before);
  assert.deepEqual(errors,[]);
  console.log(engine,width,height,installed?"installed model":"browser",JSON.stringify(start));
  await context.close();
  }
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
