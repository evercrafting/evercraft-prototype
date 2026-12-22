const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const origins=["https://joinevercraft.com/","https://evercrafting.github.io/evercraft-prototype/"];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{for(const base of origins){
  const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  const cmd="ghoulcaller-gisa",deck={id:"originqa",name:"Private synthetic deck",kind:"built",cmd:[cmd],pr:{},cards:{[cmd]:1,swamp:99},status:"draft",runs:[],notes:[],tests:[],newAt:{},visibility:"private"};
  await useLocalLibrary(ctx,"QA",{decks:{originqa:deck}});
  await ctx.addInitScript(()=>{
   window.cameraRequests=[];
   Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{enumerateDevices:async()=>[],getUserMedia:async()=>{window.cameraRequests.push(location.origin);throw new DOMException("QA denied","NotAllowedError")}}});
  });
  // Synthetic HTTPS origins; every app read is served from the isolated checkout.
  // No real HTTP request may go to either production origin in this fixture.
  await ctx.route("**/*",async route=>{
   const url=new URL(route.request().url());
   const match=origins.find(value=>url.origin===new URL(value).origin&&url.pathname.startsWith(new URL(value).pathname));
   if(!match||route.request().method()!=="GET")return route.abort();
   const relative=url.pathname.slice(new URL(match).pathname.length)+url.search;
   const response=await fetch(new URL(relative,host.base),{redirect:"manual"});
   const body=Buffer.from(await response.arrayBuffer());
   return route.fulfill({status:response.status,body,headers:{...Object.fromEntries(response.headers),"access-control-allow-origin":"*"}});
  });
  const page=await ctx.newPage();page.setDefaultTimeout(14000);
  await page.goto(base+"#/list/originqa");
  const camera=page.getByRole("button",{name:"Scan cards",exact:true});
  await camera.waitFor();
  const before=await page.evaluate(()=>localStorage.ec5);
  await camera.tap();
  const scanner=page.getByRole("dialog",{name:"Scan a card"});
  await scanner.waitFor();
  assert.equal(await scanner.getByRole("link",{name:"Move to EverCraft"}).count(),0);
  assert.equal(await scanner.getByRole("button",{name:"Continue here"}).count(),0);
  await scanner.getByText("Camera access was blocked.",{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>cameraRequests),[new URL(base).origin]);
  await scanner.getByRole("button",{name:"Close scanner"}).tap();
  await scanner.waitFor({state:"detached"});
  assert.equal(await page.evaluate(()=>localStorage.ec5),before,"no account/deck data migration or save");
  assert.equal(page.url(),base+"#/list/originqa");
  console.log(engine,base,"correct origin behavior, direct camera permission on both domains, denial, unchanged storage PASS");
  await ctx.unrouteAll({behavior:"wait"});
  await ctx.close();
 }}finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
