const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const id="secret_lair:doomsdrop";
const source="https://magic.wizards.com/en/news/announcements/secret-lair-announces-doomsdrop";
const release={id,title:"Doomsdrop",status:"announced",start:"2026-12-16",
 url:"https://secretlair.wizards.com/us/#doomsdrop",source,updateSource:source};
const official=process.env.EVERCRAFT_DOOMSDROP_FIXTURE
 ?require(process.env.EVERCRAFT_DOOMSDROP_FIXTURE):{schema:1,precons:[],sl:[release]};
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,
  args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",
    reducedMotion:"reduce",timezoneId:"America/Chicago"});
  await useLocalLibrary(ctx,"Doomsdrop date QA",{feed:{alerts:{[id]:true}}});
  await ctx.route("**/*",route=>{
   const u=new URL(route.request().url());
   if(u.origin===new URL(host.base).origin)return route.continue();
   if(u.pathname.endsWith("/product-data/products.json"))return route.fulfill({json:official,headers:{"access-control-allow-origin":"*"}});
   return route.abort();
  });
  const page=await ctx.newPage();
  await page.clock.setFixedTime(new Date("2026-12-16T08:01:00Z"));
  await page.goto(host.base+"#/new/sl?release="+encodeURIComponent(id));
  const tile=page.locator('[data-release-id="'+id+'"]');
  await tile.getByText("Sale time not listed",{exact:true}).waitFor();
  assert.equal(await tile.count(),1);
  assert.equal(await tile.locator("time").getAttribute("datetime"),"2026-12-16");
  assert.equal(await tile.locator("[data-magic-lair-countdown]").count(),0);
  assert(await tile.getByRole("checkbox",{name:"Remind me at release: Doomsdrop"}).isChecked());
  const store="https://secretlair.wizards.com/us/doomsdrop";
  assert.equal(await tile.locator("h3 a").getAttribute("href"),store);
  assert.equal(await tile.getByRole("link",{name:"View Doomsdrop on the official Secret Lair store"}).getAttribute("href"),store);
  assert.equal(await tile.locator(".release-drop-attribution a").getAttribute("href"),store);
  assert.equal(await tile.locator('a[href*="#doomsdrop"]').count(),0);
  assert.equal(await tile.locator('a[href="'+source+'"]').count(),1);
  assert.equal(await page.evaluate(k=>!!JSON.parse(localStorage.ec5).feed.inboxReleases?.[k],id),false);
  await ctx.close();
  console.log((wk?"WebKit":"Chromium")+" preserved the exact saved Doomsdrop destination and date with no midnight alert.");
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
