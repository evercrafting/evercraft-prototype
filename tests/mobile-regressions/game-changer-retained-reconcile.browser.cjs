// A verified Commander policy may finish while a card viewer is already
// open on a retained deck. Update the mounted badge without closing the card
// or recreating its underlying Library/deck tiles. Isolated QA fixture only.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium",wk=engine==="webkit";
assert(["webkit","chromium"].includes(engine));
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser,releasePolicy;
 const hold=new Promise(resolve=>{releasePolicy=resolve});
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
  // Exact nonfoil extended-art printing from the reported retained-card view.
  // The bundled card is oracle-identical but has the default IKO #11 print.
  const drannithPrint={id:"adaf8f6a-9559-4b47-8e67-2c4c3d6d8c60",set:"iko",set_name:"Ikoria: Lair of Behemoths",cn:"314",finish:"nonfoil",lang:"en",layout:"normal",artist:"Kieran Yanner",uri:"https://scryfall.com/card/iko/314/drannith-magistrate",tcg:212235};
  const deck={id:"gandalf",name:"Retained policy QA",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,plains:95,"drannith-magistrate":1,"the-one-ring":1,"sol-ring":1,"soul-warden":1},pr:{"drannith-magistrate":drannithPrint},created:1,edited:1,status:"draft",notes:[],tests:[],runs:[]};
  await useLocalLibrary(ctx,"Policy QA",{decks:{gandalf:deck}});
  const fixture=await commanderBrowserFixture(),origin=new URL(host.base).origin;
  let signalPolicyRequest;
  const policyRequest=new Promise(resolve=>{signalPolicyRequest=resolve});
  await ctx.route("**/*",async route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.origin===origin)return route.continue();
   const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":request.headers()["access-control-request-headers"]||"accept,content-type,cache-control,pragma"};
   if(request.method()==="OPTIONS")return route.fulfill({status:204,headers});
   const body=fixture.routes.get(url.href);
   if(body){signalPolicyRequest();await hold;return route.fulfill({body,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers});}
   return route.fulfill({status:404,contentType:"application/json",headers,body:'{"object":"error","code":"not_found","status":404}'});
  });
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(host.base+"#/list/gandalf",{waitUntil:"domcontentloaded"});
  const tile=page.locator("#g-drannith-magistrate"),button=tile.locator("button.open");
  await button.waitFor();
  assert.equal(await tile.locator(".ec-card-grid-gc").count(),0,"before verified receipt no fabricated badge");
  await button.click();
  const viewer=page.locator(".viewer"),card=page.locator("#vinfo .card-panel-name");
  await card.waitFor();assert.equal(await card.textContent(),"Drannith Magistrate");
  const printing=page.locator("#vprint");
  assert.match(await printing.textContent(),/Ikoria: Lair of Behemoths.*#314.*Non-foil/i,"actual selected printing matches the reported card");
  assert.equal(await page.locator("#vinfo .gcword").count(),0,"viewer begins without unverified badge");
  let deadline;try{await Promise.race([policyRequest,new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error("actual boot never requested protected policy")),5000)})]);}finally{clearTimeout(deadline);}
  await page.evaluate(()=>{window.__gcQaNodes={tile:document.querySelector("#g-drannith-magistrate"),viewer:document.querySelector(".viewer"),market:document.querySelector("#vinfo .card-panel-market")};});
  releasePolicy();
  const pill=page.locator("#vinfo .gcword");
  await pill.waitFor({state:"visible",timeout:30000});
  assert.equal(await pill.innerText(),"Game Changer");
  assert.match(await printing.textContent(),/Ikoria: Lair of Behemoths.*#314.*Non-foil/i,"policy update retains exact selected printing");
  assert.equal(await tile.locator(".ec-card-grid-gc").count(),1,"same mounted tile gets exactly one badge");
  assert.equal(await page.locator("#g-the-one-ring .ec-card-grid-gc").count(),1);
  assert.equal(await page.locator("#g-sol-ring .ec-card-grid-gc").count(),0,"negative control not branded");
  assert(await page.evaluate(()=>{const n=window.__gcQaNodes;return n.tile===document.querySelector("#g-drannith-magistrate")&&n.viewer===document.querySelector(".viewer")&&n.market===document.querySelector("#vinfo .card-panel-market");}),"no tile/viewer/market remount");
  assert.match(await button.getAttribute("aria-label"),/Game Changer/);
  await page.getByRole("button",{name:"Close and return"}).click();
  await viewer.waitFor({state:"detached"});
  await tile.locator(".ec-card-grid-gc").waitFor({state:"visible"});
  assert.equal(await tile.locator(".ec-card-grid-gc").count(),1);
  assert.deepEqual(errors,[]);
  await ctx.close();console.log(engine,"late protected policy updates mounted deck and viewer, no false positive or remount PASS");
 }finally{releasePolicy();await browser?.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
