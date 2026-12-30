/* Digital mobile exact CC2 art and full-card proof using independently verified source receipt bytes.
   Set EC_CC2_PROOF_DIR to the directory containing both exact canonical WebPs and normal/large JPEGs. */
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{createHash}=require("node:crypto");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {localDenyProxy,stripNetworkHints}=require("./support/profile-deny-proxy.cjs");
const dir=process.env.EC_CC2_PROOF_DIR;assert(dir);
const info=[
 {deck:"cc2-gisa",slug:"ghoulcaller-gisa",id:"779e3944-4342-4151-9963-87e8d41fd2ff",cn:"2",artist:"Aaron J. Riley",illustration:"e6051299-666b-4e5b-b58c-125235afa370",digest:"af1c487d85065f023618c78ffa6bfb21b0e652116ac7af954e7b0ecbc4b17fc0"},
 {deck:"cc2-liliana",slug:"liliana-heretical-healer",id:"d8b718d8-fca3-4b3e-9448-6067c8656a9a",cn:"1",artist:"Bastien L. Deharme",illustration:"f64241a6-66b1-472f-be34-b0ecaa93d9d9",digest:"1feddf40b42dff4e62f2c87be5ea5bfb86c34609d8e1c26d9217d89a3be23884"}
];
const uri=(kind,id)=>"https://cards.scryfall.io/"+kind+"/front/"+id[0]+"/"+id[1]+"/"+id+(kind==="art"?".webp":".jpg");
for(const x of info){x.art=uri("art",x.id);x.normal=uri("normal",x.id);x.large=uri("large",x.id);assert.equal(createHash("sha256").update(fs.readFileSync(path.join(dir,x.id+"-canonical.webp"))).digest("hex"),x.digest)}
const deck=(x,i)=>({id:x.deck,kind:"import",name:x.deck,cmd:[x.slug],cards:{[x.slug]:1,swamp:98,"sol-ring":1},
 pr:{[x.slug]:{id:x.id,set:"cc2",cn:x.cn,lang:"en",illustration_id:x.illustration,artist:"Untrusted saved credit",art:x.art,normal:x.normal,large:x.large,finish:"foil"}},
 runs:[],notes:[],tests:[],opened:Date.now()-i*1000,created:1,edited:1,status:"complete",newAt:{}});
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const shell=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?stripNetworkHints(bytes.toString("utf8")):bytes});
 const deny=await localDenyProxy();const browser=await (wk?webkit:chromium).launch({proxy:{...deny.proxy,bypass:"127.0.0.1,localhost"},executablePath:wk?process.env.EC_WEBKIT:process.env.EVERCRAFT_QA_CHROMIUM,...(!wk&&{args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]})});
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
  const liliana=info[1];
  const imported={s:liliana.slug,n:"Liliana, Heretical Healer // Liliana, Defiant Necromancer",sid:liliana.id,
    oid:"b96a8ad2-3d86-459b-a34f-19c9dc07c3c4",tl:"Legendary Creature — Human Cleric // Legendary Planeswalker — Liliana",
    mc:"{1}{B}{B}",mv:3,sec:"Creature",ci:["B"],legal:"legal",lang:"en",set:"CC2",cn:"1",fin:["nonfoil","foil"],
    remote:{art:liliana.art,normal:liliana.normal,large:liliana.large}};
  await useLocalLibrary(ctx,"Exact CC2 QA",{decks:Object.fromEntries(info.map((x,i)=>[x.deck,deck(x,i)])),cardDB:{[liliana.slug]:imported}});
  const seen=[];
  await ctx.route(u=>u.origin!==new URL(shell.base).origin,route=>{
   const u=new URL(route.request().url());if(u.hostname!=="cards.scryfall.io")return route.abort();
   seen.push(u.href);
   const x=info.find(x=>u.pathname.includes(x.id));if(x){
    const [,,face]=u.pathname.split("/");
    if(face!=="front")return route.abort();
    const kind=u.pathname.split("/")[1],file=kind==="art"?x.id+"-canonical.webp":kind==="large"?x.id+"-large.jpg":x.id+"-normal.jpg";
    return route.fulfill({path:path.join(dir,file),contentType:kind==="art"?"image/webp":"image/jpeg",headers:{"Access-Control-Allow-Origin":"*","Cache-Control":"no-store"}});
   }
   return route.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#202124"/></svg>'});
  });
  const p=await ctx.newPage();p.setDefaultTimeout(20000);
  const goto=route=>p.goto(shell.base+"#/"+route,{waitUntil:"domcontentloaded"});
  const art=async(loc,x)=>{
   await loc.waitFor({state:"attached"});assert.equal(await loc.getAttribute("src"),x.art);
   await loc.evaluate(img=>img.decode());assert.equal(await loc.evaluate(img=>img.naturalWidth),626);
  };
  const credit=async(loc,x)=>{
   const el=loc.locator("[data-commander-rights]").first();await el.waitFor({state:"attached"});
   assert.equal(await el.textContent(),"Art by "+x.artist);assert.equal(await el.getAttribute("data-full-attribution"),"Art by "+x.artist+" · © Wizards of the Coast LLC");
  };
  await goto("home");await art(p.locator("#dt-cc2-gisa .deck-tile-art img"),info[0]);await credit(p.locator("#dt-cc2-gisa"),info[0]);
  await art(p.locator("#recent-cc2-liliana img[data-commander-rights-image]"),info[1]);await credit(p.locator("#recent-cc2-liliana"),info[1]);
  await goto("decks");
  for(const x of info){
   const tile=p.locator("#dt-"+x.deck);await art(tile.locator(".deck-tile-art img"),x);await credit(tile,x);
  }
  for(const x of info){
   console.log("Validating",x.deck);await goto("deck/"+x.deck);await art(p.locator(".decklist-commander-art img[data-deck-decoration]"),x);await credit(p.locator("#decklist-cover-rights"),x);
   await goto("list/"+x.deck);await art(p.locator(".decklist-commander-art img[data-commander-rights-image]"),x);await credit(p.locator("#decklist-cover-rights"),x);
   const open=p.locator("#sec-Commander .open").first();await open.waitFor().catch(async e=>{console.error(x.deck,await p.locator("body").innerText());throw e});assert.equal(await open.locator("img").getAttribute("src"),x.normal);
   assert.match(await p.locator("#sec-Commander .grid-finish").innerText(),/Foil/i);
   await open.tap();await p.getByRole("dialog",{name:"Card viewer"}).waitFor();
   const exact=p.locator(".viewer img").filter({visible:true});assert(await exact.evaluateAll((images,id)=>images.some(i=>/\/(large|normal)\/front\//.test(i.src)&&i.src.includes(id)),x.id));
   assert.equal(await p.evaluate(({deck,slug})=>JSON.parse(localStorage.ec5).decks[deck].pr[slug].finish,x),"foil");
  }
  console.log((wk?"WebKit":"Chromium")+" PASS exact CC2 Gisa/Liliana Home, Library, Overview, Decklist, full-card viewer and artist-only/full rights; selected foil retained.");
 }finally{await browser.close();await shell.close();await deny.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
