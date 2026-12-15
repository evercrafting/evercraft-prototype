
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT);
const {useLocalLibrary}=require("./support/local-home-screen.cjs");
const cards=require("./fixtures/viewer-printings.json");
const base=process.env.EVERCRAFT_TEST_URL;
(async()=>{
 const engine=process.env.EVERCRAFT_DIRECTORY_ENGINE==="webkit"?webkit:chromium;
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}:{});
 try{
  const context=await browser.newContext({...devices[engine===chromium?"Pixel 7":"iPhone 13"],serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(context,"Directory invalid metadata QA",{prefs:{cxLayout:"list"}});
  const card=cards.find(item=>item.name==="Sol Ring");
  await context.route(url=>url.origin!==new URL(base).origin,route=>{
    const url=new URL(route.request().url());
    if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"){
      return route.fulfill({json:{data:[
        {...card,id:"c7aa7938-c496-41f0-9dad-fb3d885bc94b",name:"Invalid metadata sample",set:"",set_name:"null",collector_number:"undefined",lang:"nan",released_at:"NaN",legalities:{commander:"pending_release"},prices:{usd:"NaN"}},
        {...card,id:"59fb4a38-cc9c-4f5c-a7fe-da5383a02e82",name:"Unknown legality sample",legalities:{},set:"sld",set_name:"Secret Lair",collector_number:"0",prices:{usd:"7.20",usd_foil:null}},
      ]}});
    }
    if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/autocomplete")return route.fulfill({json:{data:[]}});
    return route.abort();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(30000);
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(base+"#/cards",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Card Directory",exact:true}).waitFor();
  await page.getByRole("searchbox").fill("metadata sample");
  const invalid=page.getByRole("button",{name:/Invalid metadata sample/});
  const exact=page.getByRole("button",{name:/Unknown legality sample/});
  await invalid.waitFor();
  assert.equal(await page.locator(".directory-list").count(),1);
  assert.match(await invalid.innerText(),/Not yet legal/);
  assert.doesNotMatch(await invalid.innerText(),/\b(?:NaN|undefined|null|invalid date|infinity)\b/i);
  assert.match(await exact.innerText(),/Secret Lair · #0 · Legality unverified/);
  assert.match(await exact.innerText(),/\$7\.20/);
  await page.getByRole("button",{name:"Grid view",exact:true}).tap();
  assert.equal(await page.locator(".directory-grid").count(),1);
  assert.doesNotMatch(await invalid.innerText(),/\b(?:NaN|undefined|null|invalid date|infinity)\b/i);
  assert.match(await exact.innerText(),/\$7\.20/);
  assert.deepEqual(errors,[]);
  console.log(engine.name()+": corrupt date/price/printing metadata stays honest; exact printing can still show collector #0 and $7.20");
 }finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
