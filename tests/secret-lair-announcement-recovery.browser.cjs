const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const bundled=require("../feed5.json");
const doom="secret_lair:doomsdrop";
const june="secret_lair:fixture:earlier";
const july="secret_lair:fixture:later";
const exact=bundled.sl.find(row=>row.id===doom);
const dune=bundled.sl.find(row=>row.id.includes("balance-of-power"));
const before="https://magic.wizards.com/en/news/announcements/secret-lair-my-arrakis-my-superdrop";
const external={schema:1,precons:[],sl:[{...dune,source:before}]};
const generated=(day,sl)=>({...bundled,generated:"2026-12-"+day+"T18:00:00Z",sl});
const available=generated("13",[
  {...exact,id:june,title:"Zebra announcement",superdrop:"Studio one",announcedAt:"2026-12-10"},
  {...exact,id:july,title:"Yarrow announcement",superdrop:"Studio two",announcedAt:"2026-12-12T19:00:00Z"},
  exact,dune
]);
const names=["Yarrow announcement","Zebra announcement","Doomsdrop"];
const fetchMarker="Gn(),markLocalShell()";
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd());
 // The fixture server has no proxy/CONNECT handler. This is defense in
 // depth over Playwright routing: no provider or third-party network traffic.
 const proxy={server:new URL(server.base).origin,bypass:"127.0.0.1,localhost"};
 const browser=await (wk?webkit.launch({proxy}):chromium.launch({proxy,
   executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce",timezoneId:"America/Chicago"});
  await useLocalLibrary(ctx,"Announcement recovery QA",{feed:{alerts:{[doom]:true}}});
  let requests=0,mode="recover",releaseRepair;
  const gate=new Promise(resolve=>{releaseRepair=resolve});
  await ctx.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.origin===new URL(server.base).origin){
      if(url.pathname==="/app.js"){
        const response=await route.fetch(),body=await response.text();
        assert.equal(body.split(fetchMarker).length,2);
        // Only explicit timer advancement for later snapshot cases uses the test hook.
        return route.fulfill({response,body:body.replace(fetchMarker,
          "window.releaseCatalogQA={refresh:()=>{lastBundledReleaseCheck=0;return refreshSharedReleases(true,true)}};"+fetchMarker)});
      }
      if(url.pathname==="/feed5.json"){
        requests++;
        if(mode==="recover"){
          if(requests<=2)return route.fulfill({status:503,body:"Temporary catalog error"});
          await gate;
          return route.fulfill({json:available});
        }
        if(mode==="stale")return route.fulfill({json:generated("10",[dune])});
        if(mode==="reduced")return route.fulfill({json:generated("14",[dune])});
        return route.fulfill({json:generated("15",[
          {...exact,status:"cancelled"},dune
        ])});
      }
      return route.continue();
    }
    if(url.pathname.endsWith("/card-data/releases.json"))return route.fulfill({
      json:{schema:1,asOf:"2026-12-13",previews:[],prints:[]},headers:{"access-control-allow-origin":"*"}
    });
    if(url.pathname.endsWith("/product-data/products.json"))return route.fulfill({
      json:external,headers:{"access-control-allow-origin":"*"}
    });
    return route.abort();
  });
  const page=await ctx.newPage(), errors=[];
  page.on("pageerror",error=>errors.push(error.message));page.setDefaultTimeout(30000);
  await page.clock.setFixedTime(new Date("2026-12-13T19:30:00Z"));
  await page.goto(server.base+"#/new/sl",{waitUntil:"domcontentloaded"});
  const announcements=page.locator(".magic-lair-state").filter({has:page.getByRole("heading",{name:"Drop announcements",exact:true})});
  const teaser=page.locator('[data-release-id="'+doom+'"]');
  const historic=page.getByRole("heading",{name:"Recent drops",exact:true});
  try{
    await historic.waitFor();
    assert.equal(await teaser.count(),0,"replicate the partial feed before the retry returns");
  }finally{releaseRepair()}
  await teaser.waitFor();
  assert.ok(requests>=3,"immediate repair and bounded retry must run without a reload");
  assert.deepEqual(await announcements.locator(".release-card h3").allTextContents(),names);
  assert.equal(await announcements.evaluate(node=>node.nextElementSibling.querySelector("h2").textContent),"Recent drops");
  const bell=teaser.getByRole("checkbox",{name:"Remind me at release: Doomsdrop"});
  assert.equal(await bell.isChecked(),true,"the original reminder key and state are retained");
  assert.equal(await teaser.locator("time,[data-magic-lair-countdown]").count(),0,"don't infer a sale date, time, or countdown");
  for(const stage of ["stale","reduced"]){
    mode=stage;
    await page.evaluate(()=>window.releaseCatalogQA.refresh());
    assert.deepEqual(await announcements.locator(".release-card h3").allTextContents(),names,stage);
    assert.equal(await bell.isChecked(),true,stage);
  }
  mode="cancelled";
  await page.evaluate(()=>window.releaseCatalogQA.refresh());
  await teaser.waitFor({state:"detached"});
  assert.equal(await page.evaluate(id=>JSON.parse(localStorage.ec5).feed.alerts[id],doom),true,"never silently delete the saved user's choice");
  assert.deepEqual(errors,[]);
  console.log((wk?"WebKit":"Chromium")+": recovered original Doomsdrop via bounded retry; newest verified announcements first; stale/reduced feeds and explicit cancellation PASS; reminder preserved");
 }finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1;});
