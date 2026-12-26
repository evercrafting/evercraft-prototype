const assert=require("node:assert/strict"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {useLocalLibrary,serveHomeScreen}=require("./support/local-home-screen.cjs");
const printing=require("./fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring"&&card.set==="fic");
const engine=process.env.EVERCRAFT_QA_ENGINE==="webkit"?webkit:chromium;

(async()=>{
 const server=await serveHomeScreen(()=>process.cwd()),base=new URL(server.base);
 const browser=await engine.launch(engine===webkit?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
 try{
  const profile=engine===webkit?"iPhone 13":"Pixel 7";
  const ctx=await browser.newContext({...devices[profile],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Printing source migration fixture");
  await ctx.route(u=>u.origin!==base.origin,route=>{
   const u=new URL(route.request().url());
   if(u.hostname==="cards.scryfall.io")return route.fulfill({path:path.join(__dirname,"../img/sol-ring.webp"),contentType:"image/webp"});
   return route.abort();
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",error=>errors.push(error.message));
  await page.goto(base.href+"#/list/gandalf",{waitUntil:"domcontentloaded"});
  await page.evaluate(print=>{
   const state=JSON.parse(localStorage.ec5),images=print.image_uris;
   state.decks.gandalf.pr["sol-ring"]={id:print.id,set:print.set,cn:print.collector_number,lang:"en",
    set_name:print.set_name,finish:"foil",normal:images.normal,large:images.large,artist:print.artist};
   localStorage.ec5=JSON.stringify(state);
  },printing);
  await page.reload({waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:/^Sol Ring.*open card detail/i}).tap();
  const viewer=page.getByRole("dialog",{name:"Card viewer"});
  assert.equal(await viewer.locator(".card-panel-attribution a").getAttribute("href"),
   "https://scryfall.com/card/fic/359");
  assert.match(await viewer.locator("img.hi.on").first().getAttribute("src"),new RegExp(printing.id));
  assert.match(await viewer.locator(".card-panel-attribution").innerText(),new RegExp(printing.artist));
  assert.deepEqual(errors,[]);
  console.log(engine.name()+" "+profile+": pre-migration selected printing keeps exact Viewer image, artist and source");
 }finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
