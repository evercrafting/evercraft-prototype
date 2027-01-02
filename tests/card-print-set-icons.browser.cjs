
const assert=require("node:assert/strict");
const fs=require("fs"),path=require("path");
const root=path.resolve(__dirname,"..");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require(root+"/tests/support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const sets={object:"list",has_more:false,data:[
 {code:"hho",name:"Happy Holidays",card_count:23,icon_svg_uri:"https://svgs.scryfall.io/sets/star.svg?1798434000"},
 {code:"cmm",name:"Commander Masters",card_count:700,icon_svg_uri:"https://svgs.scryfall.io/sets/cmm.svg"}
]};
const fixture=JSON.parse(fs.readFileSync(root+"/tests/fixtures/viewer-printings.json"))[0];
(async()=>{
 const server=await serveHomeScreen(()=>root);
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch(process.env.EVERCRAFT_QA_CHROMIUM?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM}:{}));
 try{
 for(const mode of ["success","offline","cached"]){
  const ctx=await browser.newContext({...(engine==="webkit"?devices["iPhone 13"]:devices["Pixel 7"]),serviceWorkers:"block"});
  await useLocalLibrary(ctx,"Icon QA",{prefs:{cxView:"released",cxFits:false}});
  if(mode==="cached")await ctx.addInitScript(data=>{
   if(location.protocol==="http:")localStorage.setItem("ec-directory-sets-v1",JSON.stringify({at:Date.now(),rows:data.map(s=>({code:s.code,name:s.name,count:s.card_count,icon:new URL(s.icon_svg_uri).origin+new URL(s.icon_svg_uri).pathname}))}));
  },sets.data.filter(s=>["hho","cmm","lea"].includes(s.code)));
  const iconRequests=[],errors=[];let indexRequests=0;
  const headers={"access-control-allow-origin":"*"};
  const card={...fixture,object:"card",id:"60b48730-3590-4c8c-b0e8-6007bb36d6b6",name:"Sol Ring",set:"hho",set_name:"Happy Holidays",collector_number:"1",lang:"en",games:["paper"],finishes:["nonfoil"],released_at:"2006-12-31",prices:{usd:"1.00"},legalities:{commander:"legal"}};
  await ctx.route(url=>url.origin!==new URL(server.base).origin,async r=>{
   const u=new URL(r.request().url());
   if(u.hostname==="svgs.scryfall.io"){
    iconRequests.push(u.href);
    const known=sets.data.some(s=>new URL(s.icon_svg_uri).pathname===u.pathname);
    return r.fulfill({status:known?200:404,contentType:known?"image/svg+xml":"text/plain",body:known?'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M0 8L8 0 16 8 8 16Z"/></svg>':"missing",headers});
   }
   if(u.hostname!=="api.scryfall.com")return r.abort();
   if(u.pathname==="/sets"){
    indexRequests++;
    if(mode==="offline")return r.fulfill({status:404,json:{object:"error",details:"offline"},headers});
    await new Promise(resolve=>setTimeout(resolve,400));
    return r.fulfill({json:sets,headers});
   }
   if(u.pathname==="/cards/search")return r.fulfill({json:{object:"list",data:[card],total_cards:1,has_more:false},headers});
   if(u.pathname==="/cards/collection")return r.fulfill({json:{object:"list",data:[card],not_found:[]},headers});
   if(u.pathname.startsWith("/cards/"))return r.fulfill({json:card,headers});
   return r.fulfill({status:404,json:{object:"error"},headers});
  });
  const page=await ctx.newPage();page.setDefaultTimeout(15000);page.on("pageerror",e=>errors.push(e.message));
  await page.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});
  await page.waitForTimeout(1000);
  await page.evaluate(()=>location.hash="#/cards");
  await page.locator("#cq").waitFor();
  await page.locator("#cq").fill("Sol Ring");
  await page.waitForTimeout(2500);
  const searched=await page.evaluate(()=>[...document.querySelectorAll("[data-print-set]")].slice(0,15).map(e=>{const i=e.querySelector(".ec-set-symbol");return {set:e.dataset.printSet,text:e.innerText,icon:i?.outerHTML,bg:i&&getComputedStyle(i).backgroundImage,width:i?.getBoundingClientRect().width}}));
  assert.equal(searched.length,1,mode+" matching card is displayed");
  assert.match(searched[0].text,/HHO · #1/);
  assert.equal(searched[0].width,14,mode+" icon space remains reserved");
  if(mode==="offline"){
   assert.equal(searched[0].bg,"none");
   assert.deepEqual(iconRequests,[]);
  }else{
   assert(searched[0].bg.includes("https://svgs.scryfall.io/sets/star.svg"));
   assert.deepEqual([...new Set(iconRequests)],["https://svgs.scryfall.io/sets/star.svg"]);
  }
  assert(!iconRequests.some(url=>url.includes("/hho.svg")));
  assert.equal(indexRequests,mode==="cached"?0:1);
  assert.deepEqual(errors,[]);
  console.log(engine,mode,"card printing set icon PASS");
  await ctx.close();
 }
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
