// Isolated browser DOM exercise of the actual production Home publication
// and shelf render functions. No synthetic receipt is sent to production.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
const app=fs.readFileSync(path.join(__dirname,"../../app.js"),"utf8");
const extract=(from,to)=>{const i=app.indexOf(from),j=app.indexOf(to,i);assert(i>=0&&j>i);return app.slice(i,j)};
const script=`
const Bt=document.querySelector("#app"),M={base:"home"};
let staticSource="static",eligible=true,ready=true,controls=0,refreshes=0;
const owner={state:"ready",primary:"home",primaryHash:location.hash,guard:()=>ready};
let accountShellDocument=owner;
const gs={home:()=>staticSource};
function Xd(){return eligible?'<section class="home-fits"><button data-cxpick="card">Verified fit</button></section>':""}
function homeComingSoon(){return "<p>Coming soon</p>"}
function replaceBrowseMarkupPreservingArtwork(region,markup){region.innerHTML=markup}
function Qa(){} function refreshHomeReleases(){refreshes++} function restrictMountedAccountControls(){controls++}
`+extract("function updateHomeCardFeed(){","const commanderBrowse=")+"\n"+extract("function retainMountedHomePublication(","function renderMountedAccountLibrary(")+`
const home=Bt.querySelector("main"),hero=home.querySelector("header");
const retired=document.querySelector("#retired"),old=retired.querySelector("#home-new-cards");
home.renderedHomeSource=staticSource;
updateHomeCardFeed();const card=home.querySelector("[data-cxpick]");
window.qa={
 refresh:()=>retainMountedHomePublication(owner,{base:"home"},true),
 inspect:()=>({sameHome:Bt.querySelector("main")===home,sameHero:home.querySelector("header")===hero,sameCard:home.querySelector("[data-cxpick]")===card,focused:document.activeElement===card,hasFit:!!home.querySelector(".home-fits"),retired:old.textContent,controls,refreshes}),
 invalidate(){eligible=false;return this.refresh()},
 recover(){eligible=true;return this.refresh()},
 changed(){staticSource="different static";return this.refresh()},
 switchAccount(){staticSource="static";accountShellDocument={...owner};return this.refresh()},
 expired(){accountShellDocument=owner;ready=false;eligible=false;updateHomeCardFeed();return this.refresh()}
};
`;
(async()=>{
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390,430]){
   const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block"});
   try{
    const page=await ctx.newPage(),errors=[];page.on("pageerror",error=>errors.push(error.message));
    await page.setContent('<main id="retired" class="home-page"><div id="home-new-cards">Retired untouched</div><div id="home-coming-soon"></div></main><div id="app"><main class="home-page"><header>Home</header><div id="home-new-cards"></div><div id="home-coming-soon"></div></main></div>');
    await page.addScriptTag({content:script});
    await page.locator("#app [data-cxpick]").focus();
    assert.equal(await page.evaluate(()=>window.qa.refresh()),true);
    assert.deepEqual(await page.evaluate(()=>window.qa.inspect()),{sameHome:true,sameHero:true,sameCard:true,focused:true,hasFit:true,retired:"Retired untouched",controls:1,refreshes:1});
    assert.equal(await page.evaluate(()=>window.qa.invalidate()),true);
    assert.equal(await page.locator("#app .home-fits").count(),0);
    assert.equal(await page.evaluate(()=>window.qa.recover()),true);
    assert.equal(await page.locator("#app .home-fits").count(),1);
    assert.equal(await page.evaluate(()=>window.qa.changed()),false);
    assert.equal(await page.evaluate(()=>window.qa.switchAccount()),false);
    assert.equal(await page.evaluate(()=>window.qa.expired()),false);
    assert.equal(await page.locator("#app .home-fits").count(),1,"expired callback cannot mutate the mounted projection");
    assert.equal(await page.locator("#retired #home-new-cards").textContent(),"Retired untouched");
    assert.deepEqual(errors,[]);
   }finally{await ctx.close()}
  }
  console.log(engine+" exact Home publication preserves nodes/focus and fences obsolete scopes PASS");
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
