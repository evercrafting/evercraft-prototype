const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {createHash}=require("node:crypto");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {stripNetworkHints}=require("./support/profile-deny-proxy.cjs");
const registry=require("../data/commander-artwork-rights.json");
const sample=(process.env.EC_FIRST_PARTY_PRINTINGS||"blb/205,fdn/121,mkm/210,woe/219").split(",").map(printing=>{
 const row=registry.reviewedAssets.find(r=>r.printing===printing);
 assert.equal(row.scope,"documented-first-party-cover");
 const batch=registry.firstPartyBatches[printing.split("/")[0]];
 assert((batch.publisherEvidenceUrls||[batch.publisherEvidenceUrl]).includes(row.publisherEvidenceUrl));
 return row;
});
const hero={printing:"fca/1",commanderSlug:"adeline-resplendent-cathar",sourcePrintId:"0b9579d8-bc8f-4d74-bfc1-dcdd42568f79",artist:"Yoshitaka Amano",sourceUrl:"https://cards.scryfall.io/art_crop/front/0/b/0b9579d8-bc8f-4d74-bfc1-dcdd42568f79.jpg"};
const exact=(id,size="normal")=>"https://cards.scryfall.io/"+size+"/front/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const published="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json";
const makeDeck=(r,i)=>{
 const [set,cn]=r.printing.split("/"),slug=r.commanderSlug,id=r.sourcePrintId;
 const printing={id,set,cn,lang:"en",finish:"foil",art:r.sourceUrl,artist:r.artist,normal:exact(id),large:exact(id,"large")};
 return {id:"artbatch-"+set+"-"+r.printing.split("/")[1],kind:"import",name:"Artwork QA "+set,cmd:[slug],cards:{[slug]:1,forest:98,"sol-ring":1},
   pr:{[slug]:printing},runs:[],notes:[],tests:[],opened:Date.now()-i*1000,
   created:1,edited:1,status:"complete",newAt:{}};
};
const [firstSet,firstCollector]=sample[0].printing.split("/"),firstDeck="artbatch-"+firstSet+"-"+firstCollector;
const cases=[...sample,hero];
const decks=Object.fromEntries(cases.map((r,i)=>{const d=makeDeck(r,i);return [d.id,d]}));
const digest=b=>createHash("sha256").update(b).digest("hex");
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({
  executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]}));
 const roots=process.env.EC_FIRST_PARTY_PUBLISHED_ROOT||process.cwd();
 const shell=await serveHomeScreen(()=>roots,{transform:(name,bytes)=>name==="/index.html"?stripNetworkHints(bytes.toString()):bytes});
 try{
  const width=Number(process.env.EC_ART_TEST_WIDTH||390);
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],
    viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  const cardDB=Object.fromEntries(sample.map(r=>[r.commanderSlug,{
    s:r.commanderSlug,sid:r.sourcePrintId,oid:r.oracleId,lang:"en",n:r.name,
    tl:"Legendary Creature",layout:"normal",mv:3,legal:"legal",ci:[],artist:r.artist,
    set:r.printing.split("/")[0],cn:r.printing.split("/")[1],remote:exact(r.sourcePrintId)
  }]));
  await useLocalLibrary(ctx,"Artwork QA",{decks,cardDB});
  const assetsDir=process.env.EC_FIRST_PARTY_FIXTURE_DIR;
  assert(assetsDir,"Provide exact provider captures under img/ and full/.");
  const approvedByURL=new Map(sample.map(r=>[r.sourceUrl,r]));
  for(const row of sample)assert.equal(digest(fs.readFileSync(path.join(assetsDir,"img",row.sourcePrintId+".img"))),row.sha256);
  const artRequests=new Set();
  await ctx.route(u=>u.origin!==new URL(shell.base).origin,async r=>{
    const u=r.request().url();
    if(u===published)return r.abort(); // This smoke test verifies the bundled artwork independently.
    const a=approvedByURL.get(u);
    if(a){artRequests.add(u);return r.fulfill({path:path.join(assetsDir,"img",a.sourcePrintId+".img"),contentType:a.contentType});}
    if(u===hero.sourceUrl)return r.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="626" height="457"><rect width="626" height="457" fill="#282e35"/></svg>'});
    if(u.startsWith("https://cards.scryfall.io/")){
      const id=cases.find(c=>u===exact(c.sourcePrintId)||u===exact(c.sourcePrintId,"large")||u===exact(c.sourcePrintId,"small"))?.sourcePrintId;
      if(id)return r.fulfill({path:path.join(assetsDir,"full",id+".jpg"),contentType:"image/jpeg"});
    }
    return r.abort();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(16000);
  const goto=route=>p.goto(shell.base+"#/"+route,{waitUntil:"domcontentloaded"});
  async function verifyArt(locator,row){
    locator=locator.and(p.locator('img[src="'+row.sourceUrl+'"]'));
    await locator.waitFor({state:"attached"});
    assert.equal(await locator.getAttribute("src"),row.sourceUrl);
    await p.waitForFunction(src=>Array.from(document.images).some(img=>img.src===src&&img.complete&&img.naturalWidth>0),row.sourceUrl);
  }
  async function verifyCredit(locator,row,hidden=false){
    const credit=locator.locator("[data-commander-rights]").first();
    await credit.waitFor({state:hidden?"attached":"visible"});
    const full="Art by "+row.artist+" · © Wizards of the Coast LLC";
    assert.equal(await credit.textContent(),"Art by "+row.artist);
    assert.equal(await credit.getAttribute("title"),null);
    assert.equal(await credit.getAttribute("aria-label"),"Art by "+row.artist);
    assert.equal(await credit.getAttribute("data-full-attribution"),full);
  }
  await goto("home");
  await verifyArt(p.locator("#dt-"+firstDeck+".home-resume-tile .deck-tile-art img"),sample[0]);
  await verifyCredit(p.locator("#dt-"+firstDeck+".home-resume-tile"),sample[0]);
  await goto("decks");
  for(const row of sample){
    const tile=p.locator("#dt-artbatch-"+row.printing.replace("/","-"));
    await p.waitForFunction(({id,source})=>{
      const tile=document.getElementById(id);
      if(!tile||!Array.from(tile.querySelectorAll("img[data-deck-decoration]")).some(i=>i.src===source))return false;
      tile.scrollIntoView({block:"center",behavior:"instant"});
      return true;
    },{id:"dt-artbatch-"+row.printing.replace("/","-"),source:row.sourceUrl});
    await verifyArt(tile.locator("img[data-deck-decoration]"),row);
    await verifyCredit(tile,row);
  }
  const held=p.locator("#dt-artbatch-fca-1");
  await verifyArt(held.locator("img[data-deck-decoration]"),hero);
  assert.match(await held.locator("[data-commander-rights]").getAttribute("data-full-attribution"),/Yoshitaka Amano.*respective rights holders/);
  await goto("deck/"+firstDeck);
  await verifyArt(p.locator(".decklist-commander-art img[data-deck-decoration]"),sample[0]);
  await verifyCredit(p.locator("#decklist-cover-rights"),sample[0],true);
  assert.equal(await p.locator('header.bar [data-a="cover"]').count(),0,"no manual background picture button");
  assert.equal(await p.locator("#decklist-cover-rights [data-commander-rights]").getAttribute("data-full-attribution"),
    "Art by "+sample[0].artist+" · © Wizards of the Coast LLC · Rights");
  await goto("list/"+firstDeck);
  await verifyArt(p.locator(".decklist-commander-art img[data-commander-rights-image]"),sample[0]);
  assert.equal(await p.locator("#decklist-cover-rights").isVisible(),false);
  await p.getByRole("button",{name:"Decklist options",exact:true}).tap();
  await p.getByText("Artwork & credits",{exact:true}).tap();
  // The expanded panel has one visible, complete artist credit, not a second short caption.
  const panel=p.locator(".decklist-credit-panel");
  assert.equal(await panel.locator("[data-commander-rights]").count(),0);
  assert.equal(await panel.locator(".commander-artwork-attribution-full").count(),1);
  const creditColors=await panel.evaluate(node=>{
    const credit=node.querySelector(".commander-artwork-attribution-full"),summary=node.querySelector("summary");
    return {credit:getComputedStyle(credit).color,heading:getComputedStyle(summary).color,
      links:[...node.querySelectorAll("a")].map(link=>getComputedStyle(link).color)};
  });
  assert.equal(creditColors.credit,creditColors.heading,"The complete credit is secondary text");
  assert.ok(creditColors.links.every(color=>color!==creditColors.credit),"Source and legal links retain primary contrast");
  assert.equal(await p.locator(".decklist-credit-panel .commander-artwork-attribution-full").innerText(),
    "Art by "+sample[0].artist+" · © Wizards of the Coast LLC");
  assert.equal(await p.locator(".decklist-credit-panel").getByRole("link",{name:"Exact printing source",exact:true}).getAttribute("href"),
    "https://scryfall.com/card/"+sample[0].printing);
  await p.getByRole("dialog",{name:"Decklist options"}).getByRole("button",{name:"Close",exact:true}).tap();
  const full=p.locator("#sec-Commander button.open img").first();
  await full.waitFor({state:"attached"});
  assert.equal(await full.getAttribute("src"),exact(sample[0].sourcePrintId));
  assert.match(await p.locator("#sec-Commander .grid-finish").innerText(),/Foil/i);
  await full.evaluate(img=>img.decode());
  await p.locator("#sec-Commander button.open").first().tap();
  const viewer=p.getByRole("dialog",{name:"Card viewer"});
  await viewer.waitFor({state:"visible"});
  assert(await viewer.locator("img.hi.on").evaluateAll((images,id)=>images.some(img=>
    img.src.includes(id)&&/\/(?:large|normal)\/front\//.test(img.src)),sample[0].sourcePrintId));
  assert.equal(await viewer.locator(".card-panel-attribution a").getAttribute("href"),
    "https://scryfall.com/card/"+sample[0].printing);
  assert.match(await viewer.locator(".card-panel-attribution").innerText(),new RegExp(sample[0].artist));
  await p.keyboard.press("Escape");
  await viewer.waitFor({state:"detached"});
  assert.equal(artRequests.size,sample.length);
  assert.deepEqual(await p.evaluate(id=>JSON.parse(localStorage.ec5).decks[id].pr,firstDeck),decks[firstDeck].pr);
  if(process.env.EC_FIRST_PARTY_SCREENSHOT)await p.screenshot({path:process.env.EC_FIRST_PARTY_SCREENSHOT});
  console.log((wk?"WebKit":"Chromium")+" "+width+": "+sample.length+" exact first-party renditions decoded; credits, Home, Library, Overview, Decklist, untouched foil/full-card and exact crossover art passed.");
 }finally{await browser.close();await shell.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
