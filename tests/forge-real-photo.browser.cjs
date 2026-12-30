const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const sol=require("./fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring");
// Disposable exact named response fixtures; OCR still reads the actual
// unchanged shipped full-card files. Production proof uses real API data.
const adeline={...sol,id:"84bb21e3-261f-4d28-9941-ab0d21f9e413",oracle_id:"84bb21e3-261f-4d28-9941-ab0d21f9e414",name:"Adeline, Resplendent Cathar",type_line:"Legendary Creature — Human Knight",oracle_text:"Vigilance\nWhenever you attack, for each opponent, create a 1/1 white Human creature token that’s tapped and attacking that player or a planeswalker they control.",collector_number:"99996"};
const procession={...sol,id:"84bb21e3-261f-4d28-9941-ab0d21f9e415",oracle_id:"84bb21e3-261f-4d28-9941-ab0d21f9e416",name:"Anointed Procession",type_line:"Enchantment",oracle_text:"If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead.",collector_number:"99995"};
const cards=[sol,adeline,procession];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:760},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(ctx,"Forge real photo fixture");
   await ctx.route(u=>u.origin!==new URL(host.base).origin,route=>{
    const u=new URL(route.request().url());
    if(u.hostname!=="api.scryfall.com")return route.abort();
    if(u.pathname==="/cards/named"){
      const card=cards.find(c=>c.name.toLowerCase()===u.searchParams.get("exact")?.toLowerCase());
      return card?route.fulfill({json:card}):route.abort();
    }
    if(u.pathname.endsWith("/rulings"))return route.fulfill({json:{data:[]}});
    const card=cards.find(c=>u.pathname==="/cards/"+c.id||u.pathname==="/cards/"+c.set+"/"+c.collector_number);
    if(card)return route.fulfill({json:card});
    return route.abort();
   });
   const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
   p.setDefaultTimeout(25000);
   await p.goto(host.base+"#/utilities");
   await p.getByRole("link",{name:"Rules & Interactions",exact:true}).click();
   await p.locator("#rup").setInputFiles("img/sol-ring.webp");
   const direct=p.locator(".rchip").getByText("Sol Ring",{exact:true});
   const confirmation=p.getByRole("button",{name:"Sol Ring",exact:true});
   await direct.or(confirmation).first().waitFor({timeout:45000});
   const automatic=await direct.isVisible();
   console.log("actual recognition path:",automatic?"automatic":"one title confirmation");
   assert(automatic,"A clear, exact Sol Ring fixture should attach without manual confirmation");
   await direct.waitFor();
   assert.equal(await p.locator(".scan-print-grid").count(),0);
   await p.locator("#rans .forge-card-explanation").waitFor();
   assert.match(await p.locator("#rans").innerText(),/Sol Ring/i);
   assert.match(await p.locator("#rans").innerText(),/\{T\}: Add \{C\}\{C\}\./);
   console.log(wk?"WebKit":"Chromium","REAL bundled Tesseract WebP card image: exact Sol Ring recognized and attached",automatic?"automatically":"after one name confirmation");
   assert.deepEqual(errors,[]);
   console.log("Answer",await p.locator("#rans").innerText());
   await p.getByRole("button",{name:"Remove Sol Ring",exact:true}).click();
   await p.locator("#rqq").fill("");
   await p.locator("#rup").setInputFiles("img/adeline-resplendent-cathar-lg.webp");
   const first=p.getByRole("button",{name:"Remove Adeline, Resplendent Cathar",exact:true});
   const confirm=p.getByRole("button",{name:"Adeline, Resplendent Cathar",exact:true});
   await first.or(confirm).first().waitFor({timeout:50000}).catch(async e=>{console.error("Actual long-title OCR status",await p.locator("#scst").allTextContents(),await p.locator("#sccand").allTextContents());throw e});
   assert(await first.isVisible(),"A clear full long-title card must attach automatically, not need mana-cost crop confirmation");
   await p.locator(".forge-card-explanation").waitFor();
   await p.locator("#rup").setInputFiles("img/anointed-procession-lg.webp");
   await p.getByText("Possible interaction: Two attacking tokens per opponent",{exact:true}).waitFor({timeout:60000}).catch(async e=>{console.error("Actual second OCR status",await p.locator("#scst").allTextContents(),await p.locator("#sccand").allTextContents(),await p.locator("#rans").innerText());throw e});
   assert.deepEqual(await p.locator(".rchip-n").allTextContents(),["Adeline, Resplendent Cathar","Anointed Procession"]);
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Adeline, Resplendent Cathar",exact:true}).count(),1);
   assert.equal(await p.getByRole("link",{name:"Current Oracle · Anointed Procession",exact:true}).count(),1);
   assert.equal(await p.locator(".forge-stack-steps").count(),0);
   assert.deepEqual(errors,[]);
   console.log(wk?"WebKit":"Chromium","REAL sequential full-card photo recognized without confirmation and conditional interaction PASS");
  }finally{await ctx.close()}
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
