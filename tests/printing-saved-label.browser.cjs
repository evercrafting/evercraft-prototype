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
  const ctx=await browser.newContext({...devices[profile],viewport:{width:320,height:680},serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Printing toast fixture");
  await ctx.route(u=>u.origin!==base.origin,route=>{
   const u=new URL(route.request().url());
   if(u.hostname==="cards.scryfall.io")return route.fulfill({path:path.join(__dirname,"../img/sol-ring.webp"),contentType:"image/webp"});
   if(u.hostname==="api.scryfall.com"){
    if(u.pathname.endsWith("/search"))return route.fulfill({json:{data:[printing],has_more:false}});
    if(u.pathname.endsWith("/fic/359"))return route.fulfill({json:printing});
   }
   return route.abort();
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base.href+"#/list/gandalf",{waitUntil:"domcontentloaded"});
  const viewer=page.getByRole("dialog",{name:"Card viewer"});
  await page.getByRole("button",{name:/^Sol Ring.*open card detail/i}).tap();
  await viewer.getByRole("button",{name:/Change printing/i}).tap();
  await page.locator('#pkgrid [data-pid="'+printing.id+'"]').tap();
  await page.locator('#pkprev [data-fin="foil"]').tap();
  await page.getByRole("button",{name:"Use this printing",exact:true}).tap();
  const source=viewer.locator(".card-panel-attribution a");
  assert.equal(await source.getAttribute("href"),printing.scryfall_uri.split("?")[0]);
  await viewer.getByRole("button",{name:"Close and return"}).tap();
  await viewer.waitFor({state:"hidden"});
  // Scale typography for the saved pill alone so all editing controls remain unchanged.
  await page.addStyleTag({content:".toast.ec-notice.success-toast{font-size:1.25rem}"});
  await page.locator("#ubsave").tap();
  const pill=page.locator(".toast.ec-notice.success-toast"),label=pill.getByText("Saved",{exact:true});
  await label.waitFor();
  const read=await label.evaluate(el=>{
    const copy=el.parentElement,pill=copy.parentElement,range=document.createRange();
    range.selectNodeContents(el);
    const a=pill.getBoundingClientRect(),b=range.getBoundingClientRect(),c=pill.querySelector("svg").getBoundingClientRect();
    return {breaks:range.getClientRects().length,wrap:getComputedStyle(el).whiteSpace,inside:a.left>=0&&a.right<=innerWidth&&b.right<a.right&&b.left>c.right};
  });
  assert.deepEqual(read,{breaks:1,wrap:"nowrap",inside:true});
  await page.getByRole("status").filter({hasText:"Saved"}).first().waitFor({state:"attached"});
  const saved=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf.pr["sol-ring"]);
  assert.equal(saved.id,printing.id);assert.equal(saved.finish,"foil");
  assert.equal(saved.uri,printing.scryfall_uri.split("?")[0]);
  assert.deepEqual(errors,[]);
  console.log(engine.name()+" "+profile+" 320px: one-line Saved after real printing save, exact foil persisted");
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
