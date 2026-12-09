const assert=require("node:assert/strict"), path=require("node:path"),fs=require("node:fs");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const card=require("./fixtures/viewer-printings.json").find(c=>c.set==="fic");
const base="http://127.0.0.1:8219/",root=process.cwd();
const types={".js":"application/javascript",".mjs":"application/javascript",".html":"text/html",".css":"text/css",".json":"application/json",".webp":"image/webp"};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
 try{
  for(const profile of ["iPhone 13","Pixel 7"]){
   const ctx=await browser.newContext({...devices[profile],serviceWorkers:"block"});
   await ctx.addInitScript(record=>{
    localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
    window.__EC5_LOCAL_DECK_MODE=true;
    window.EvercraftAccount={localAccess:()=>true};
    localStorage.ec5=JSON.stringify({session:{name:"QA"},priceChecks:[record]});
   },{slug:"sol-ring",name:"Sol Ring",id:card.id,set:card.set,cn:card.collector_number,finish:"foil"});
   let resolve;
   const gate=new Promise(r=>resolve=r);
   await ctx.route("**/*",async r=>{
    const url=new URL(r.request().url());
    if(url.origin===new URL(base).origin){
     const file=path.resolve(root,url.pathname.slice(1)||"index.html");
     if(!file.startsWith(root+"/")||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404});
     return r.fulfill({path:file,contentType:types[path.extname(file)]||"application/octet-stream"});
    }
    if(url.hostname==="api.scryfall.com"){
     if(url.pathname==="/cards/fic/359"){await gate;return r.fulfill({json:card});}
     if(url.pathname==="/cards/search"){await gate;return r.fulfill({json:{data:[card]}});}
    }
    if(url.hostname==="cards.scryfall.io")return r.fulfill({path:path.join(root,"img/ghoulcaller-gisa-lg.webp"),contentType:"image/webp"});
    return r.abort();
   });
   const page=await ctx.newPage();
   page.setDefaultTimeout(6000);
   page.on("pageerror",e=>console.log("PAGE",e.message));
   await page.goto(base+"#/tools/scan",{waitUntil:"domcontentloaded"});
   await page.locator("#price-history").getByRole("button",{name:/Sol Ring/}).tap().catch(async e=>{console.log("FAIL URL",page.url(),(await page.locator("body").innerText()).slice(0,800));throw e;});
   const link=page.locator("#cd-scryfall");
   if(process.env.EVERCRAFT_EXPECT_STALE_LINK==="1"){
    const pending=await link.getAttribute("href");
    assert(pending&&!pending.includes("/fic/359/"),"Baseline must expose a different edition before lookup");
   }else assert.equal(await link.getAttribute("href"),null,"A pending exact lookup must not expose the wrong Scryfall link");
   resolve();
   await page.waitForFunction(()=>document.querySelector("#cd-scryfall")?.getAttribute("href")?.includes("/fic/359/"));
   assert.match(await page.locator("#cdfin").innerText(),/Foil · FIC #359/);
   await page.locator("#cdtcg").waitFor();
   assert.match(await page.locator("#cdtcg").getAttribute("href"),/Printing=Foil/);
   console.log(profile+": saved printing link, foil and exact cart passed.");
   await ctx.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
