const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const folder=process.env.EVERCRAFT_BANNER_SHOTS;
async function check(engine,device,width,offlineLarge=false) {
  const server=await serveHomeScreen(()=>process.cwd());
  let browser;
  try {
    browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}:{});
    const context=await browser.newContext({...devices[device],viewport:{width,height:844},deviceScaleFactor:offlineLarge?3:devices[device].deviceScaleFactor,reducedMotion:"reduce",serviceWorkers:"block"});
    await useLocalLibrary(context,"Artwork QA",{decks:{qa:{id:"qa",name:"Kept deck",cmd:["gandalf-the-white"],cards:{plains:17,"sol-ring":1},pr:{},runs:[],status:"draft",newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}}}});
    await context.route("**/*",r=>{
      const url=new URL(r.request().url());
      if(url.origin!==new URL(server.base).origin)return r.abort();
      if(offlineLarge&&/evercraft-(directory|library|magic)-banner-1672\.webp$/.test(url.pathname))return r.abort();
      return r.continue();
    });
    const page=await context.newPage(),errors=[];
    page.setDefaultTimeout(42000);
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});
    if(engine===webkit)await page.evaluate(()=>{document.documentElement.classList.add("ios-home-screen");document.documentElement.style.setProperty("--sat","47px")});
    await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
    assert.match(await page.locator(".primary-artwork-image").getAttribute("src"),/home-citadel/);
    const before=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.qa.cards);
    for(const [hash,slug,asset] of [["home","home","home-citadel"],["cards","directory","evercraft-directory"],["decks","library","evercraft-library"],["new","magic","evercraft-magic"],["tools","tools","deck-library"]]) {
      await page.evaluate(hash=>{location.hash="#/"+hash},hash);
      const img=page.locator('img.primary-artwork-image[src*="'+asset+'"]');
      await img.waitFor();
      await page.waitForFunction(()=>document.querySelector(".primary-artwork-image")?.naturalWidth>0);
      const layout=await img.evaluate(async el=>{
        await el.decode();
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const box=el.getBoundingClientRect(), s=getComputedStyle(el), f=document.querySelector(".primary-header-frost");
        return {top:box.top,bottom:box.bottom,source:el.currentSrc,fit:s.objectFit,filter:s.filter,ratio:box.width/box.height,intrinsic:el.naturalWidth/el.naturalHeight,width:box.width,viewport:innerWidth,frost:f&&getComputedStyle(f).backdropFilter,sharp:[...document.querySelectorAll(".bar :is(.bar-row,.brand,img,button)")].every(node=>getComputedStyle(node).filter==="none")};
      });
      assert.match(layout.source,new RegExp(asset));
      if(offlineLarge&&["directory","library","magic"].includes(slug))assert.match(layout.source,/-896\.webp$/);
      assert.equal(layout.fit,"cover");assert.equal(layout.filter,"none");
      assert.equal(layout.sharp,true);assert.match(layout.frost,/blur\(10px\)/);
      assert(Math.abs(layout.width-layout.viewport)<2,JSON.stringify(layout));
      if(slug==="home")assert(layout.ratio/layout.intrinsic>=.79,JSON.stringify(layout)); else if(slug!=="tools")assert(Math.abs(layout.ratio-layout.intrinsic)<.025,JSON.stringify(layout));
      assert(Math.abs(layout.top)<=3,JSON.stringify({slug,...layout}));
      assert(layout.bottom<340,JSON.stringify({slug,...layout}));
      if(slug==="library") {
        await page.locator("#deck-library-title").getByText("Library",{exact:true}).waitFor();
        await page.getByText("Kept deck",{exact:true}).first().waitFor();
        await page.locator("#dsort").selectOption("name");
        await page.getByText("Kept deck",{exact:true}).first().waitFor();
      }
      if(folder&&!offlineLarge) {
        await fs.mkdir(folder,{recursive:true});
        await page.screenshot({path:path.join(folder,engine.name()+"-"+width+"-"+slug+".png")});
      }
    }
    await page.getByRole("link",{name:"Card Price Scanner",exact:true}).waitFor();
    await page.evaluate(()=>{location.hash="#/tools/ask"});
    await page.waitForFunction(()=>!document.querySelector(".primary-artwork-image")&&!document.querySelector(".primary-header-frost"));
    const after=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.qa.cards);
    assert.deepEqual(after,before);assert.deepEqual(errors,[]);
    console.log(engine.name(),width,offlineLarge?"high-density request failed; cached-size rendition available":"five sharp primary routes; unchanged Home and Tools assets and unrelated route","PASS");
  } finally {await browser?.close();await server.close()}
}
(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  if(wk){await check(webkit,"iPhone 13",320);await check(webkit,"iPhone 13",390);}
  else {await check(chromium,"Pixel 7",412);await check(chromium,"Pixel 7",412,true);}
})().catch(e=>{console.error(e);process.exitCode=1});
