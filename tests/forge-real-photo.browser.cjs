const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const sol=require("./fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring");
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
    if(u.pathname==="/cards/named"&&u.searchParams.get("exact")?.toLowerCase()==="sol ring")return route.fulfill({json:sol});
    if(u.pathname.endsWith("/rulings"))return route.fulfill({json:{data:[]}});
    if(u.pathname==="/cards/"+sol.id||u.pathname==="/cards/"+sol.set+"/"+sol.collector_number)return route.fulfill({json:sol});
    return route.abort();
   });
   const p=await ctx.newPage();p.on("pageerror",e=>console.log("PAGEERROR",e.message));p.on("console",m=>{if(m.type()==="error")console.log("CONSOLE",m.text().slice(0,120))});
   p.setDefaultTimeout(25000);
   await p.goto(host.base+"#/tools");
   await p.getByRole("link",{name:"Rules & Interactions",exact:true}).click();
   await p.locator("#rup").setInputFiles("img/sol-ring.webp");
   const direct=p.locator(".rchip").getByText("Sol Ring",{exact:true});
   const confirmation=p.getByRole("button",{name:"Sol Ring",exact:true});
   await direct.or(confirmation).first().waitFor({timeout:45000});
   const automatic=await direct.isVisible();
   console.log("actual recognition path:",automatic?"automatic":"one title confirmation");
   if(!automatic)await confirmation.click();
   await direct.waitFor();
   assert.equal(await p.locator(".scan-print-grid").count(),0);
   await p.locator("#rans .forge-card-explanation").waitFor();
   assert.match(await p.locator("#rans").innerText(),/Sol Ring/i);
   assert.match(await p.locator("#rans").innerText(),/\{T\}: Add \{C\}\{C\}\./);
   console.log(wk?"WebKit":"Chromium","REAL bundled Tesseract WebP card image: exact Sol Ring recognized and attached",automatic?"automatically":"after one name confirmation");
   console.log("Answer",await p.locator("#rans").innerText());
  }finally{await ctx.close()}
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
