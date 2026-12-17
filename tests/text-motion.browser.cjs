const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");

const headings={
  home:"#home-title",decks:".deck-library-label",tools:".tools-hero h1",
  cards:".directory-hero h1",new:".magic-original-art h1"
};
async function check(base,engine,width){
  const remote=Boolean(process.env.EVERCRAFT_TEST_URL);
  const proxy=remote&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{};
  const browser=await engine.launch(engine===chromium?{...proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}:proxy);
  try{
    const context=await browser.newContext({...(width<1000?devices[engine===chromium?"Pixel 7":"iPhone 13"]:{hasTouch:true}),
      viewport:{width,height:844},screen:{width,height:844},serviceWorkers:"block",ignoreHTTPSErrors:remote});
    await context.route('**/*',route=>new URL(route.request().url()).origin!==new URL(base).origin||!['GET','HEAD','OPTIONS'].includes(route.request().method())?route.abort():route.continue());
    await useLocalLibrary(context,'Motion QA');
    await context.addInitScript(()=>{
      window.EvercraftAccount={localAccess:()=>true};
      localStorage.setItem("evercraft:move:v1:notice-dismissed",String(Date.now()));
      if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"QA"},decks:{}});
      window.textReveals=[];
      const animate=Element.prototype.animate;
      Element.prototype.animate=function(frames,options){
        const animation=animate.call(this,frames,options);
        if(this.closest(".primary-five-banner")||this.matches(".bar-title"))
          window.textReveals.push({target:this,frames,options,animation});
        return animation;
      };
    });
    const page=await context.newPage();
    const count=()=>page.evaluate(()=>window.textReveals.length);
    const destination=async(route,heading,expected,open)=>{
      const before=await count();
      if(open)await open();
      else await page.evaluate(route=>{location.hash="#/"+route},route);
      await page.waitForFunction(route=>location.hash==="#/"+route,route);
      await page.locator(heading).waitFor();
      if(expected)await page.waitForFunction(n=>window.textReveals.length>=n,before+expected);
      assert.equal(await count(),before+expected,route);
    };
    await page.goto(base+"#/home");
    if(remote)assert((await page.locator('meta[name="evercraft-shell-version"]').getAttribute("content")).endsWith("-illustrated1"));
    await page.waitForFunction(()=>window.textReveals.length===2);
    await destination("decks",headings.decks,2,()=>page.getByRole("link",{name:"Decks",exact:true}).tap());
    const beforeDeckSearch=await count();
    await page.locator("#dq").fill("Gisa");
    assert.equal(await page.locator("#dq").inputValue(),"Gisa");
    await page.locator("#dq").clear();
    await page.locator("#dsort").selectOption("name");
    assert.equal(await count(),beforeDeckSearch,"A fast Library redraw must not replay the title");
    await destination("cards",headings.cards,1,()=>page.getByRole("link",{name:"Cards",exact:true}).tap());
    const beforeSearch=await count();
    await page.locator("#cq").fill("Sol Ring");
    assert.equal(await page.locator("#cq").inputValue(),"Sol Ring");
    await page.locator("#cq").clear();
    await page.getByRole("tab",{name:"New Printings",exact:true}).tap();
    await page.getByRole("tab",{name:"New Printings",selected:true,exact:true}).waitFor();
    await page.getByRole("button",{name:"Advanced filters"}).tap();
    const filters=page.getByRole("dialog",{name:"Advanced filters"});
    await filters.getByRole("button",{name:"Close",exact:true}).tap();
    await filters.waitFor({state:"detached"});
    assert.equal(await count(),beforeSearch,"No title replay on search, filtering or dismissed filter");
    await destination("cards/commanders",headings.cards,1);
    assert.equal(await page.locator("#cq").getAttribute("placeholder"),"Find a commander");
    await page.locator("#cq").fill("Gandalf");
    await page.locator("#cq").clear();
    assert.equal(await count(),beforeSearch+1,"Commander search is not a new page");
    await destination("cards",headings.cards,1);
    const explore=page.getByRole("button",{name:"Explore",exact:true});
    const exploreDialog=page.getByRole("dialog",{name:"Explore",exact:true});
    await explore.tap();
    await destination("new",headings.new,2,()=>exploreDialog.getByRole("link",{name:"New Releases"}).tap());
    await exploreDialog.waitFor({state:"detached"});
    await destination("new/precons",headings.new,0);
    await explore.tap();
    await destination("cards/commanders",headings.cards,1,()=>exploreDialog.getByRole("link",{name:"Commander Discovery"}).tap());
    await exploreDialog.waitFor({state:"detached"});
    await destination("tools",headings.tools,1,()=>page.getByRole("link",{name:"Forge",exact:true}).tap());
    for(const tool of ["scan","ask","stack"])await destination("tools/"+tool,".tool-workspace-"+tool,1);
    await destination("tools",headings.tools,1);
    for(let i=0;i<2;i++){
      await destination("home",headings.home,2,()=>page.getByRole("link",{name:"Home",exact:true}).tap());
      const before=await count();
      await explore.tap();
      await exploreDialog.waitFor();
      await page.keyboard.press("Escape");
      await exploreDialog.waitFor({state:"detached"});
      assert.equal(await count(),before,"Explore × does not replay underlying Home title");
      await destination("cards",headings.cards,1,()=>page.getByRole("link",{name:"Cards",exact:true}).tap());
    }
    await destination("home",headings.home,2);
    const restored=await page.locator("main.home-page").evaluate(el=>{el.scrollTop=150;return el.scrollTop});
    assert(restored>1);
    await destination("cards",headings.cards,1);
    await destination("home",headings.home,0);
    assert.equal(await page.locator("main.home-page").evaluate(el=>el.scrollTop),restored);
    const reveals=await page.evaluate(()=>window.textReveals.map(({target,frames,options,animation})=>({
      target:target.matches("h1,.deck-library-label")?"primary":target.id||target.className,secondary:target.hasAttribute("data-illustrated-subtitle"),
      frames,duration:options.duration,delay:options.delay,fill:options.fill,easing:options.easing,id:animation.id
    })));
    const primaries=reveals.filter(r=>r.target==="primary");
    assert.equal(primaries.length,15);
    assert(primaries.every(r=>r.duration===600&&r.delay===90&&r.fill==="backwards"&&r.easing==="cubic-bezier(.2,.65,.28,1)"&&r.frames[0].opacity===0&&r.frames[0].transform==="translateY(7px)"&&r.frames.at(-1).opacity===1));
    const secondaries=reveals.filter(r=>r.secondary);
    assert.deepEqual([...new Set(secondaries.map(r=>r.target))].sort(),["deck-library-display-name","greet","magic-kicker"]);
    assert(secondaries.every(r=>r.duration===1500&&r.delay===0&&r.fill==="backwards"&&r.easing==="cubic-bezier(.32,0,.32,1)"));
    for(const cue of secondaries)assert.deepEqual(cue.frames,[
      {opacity:0,transform:"translate(-8px,-4px)"},
      {opacity:.55,transform:"translate(-1px,-3px)",offset:.57},
      {opacity:1,transform:"translate(0,0)"}
    ]);
    assert.equal(reveals.filter(r=>r.target==="bar-title").length,3);
    assert(reveals.every(r=>r.id==="evercraft-text-reveal"));
    await destination("tools",headings.tools,1);
    await destination("cards",headings.cards,1);
    const beforeBack=await count();
    await page.goBack();
    await page.locator(headings.tools).waitFor();
    await page.waitForFunction(n=>window.textReveals.length===n,beforeBack+1);
    await destination("new",headings.new,2);
    await page.reload({waitUntil:"load"});
    await page.locator(headings.new).waitFor();
    await page.locator(".primary-five-banner img").evaluate(img=>img.decode());
    await page.waitForTimeout(750);
    assert.equal(await count(),0,"Browser refresh is not a title entrance");
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.waitForFunction(()=>matchMedia("(prefers-reduced-motion: reduce)").matches&&
      document.getAnimations().every(a=>a.id!=="evercraft-text-reveal"));
    await destination("home",headings.home,0);
    await destination("decks",headings.decks,0);
    for(const route of ["tools","cards","cards/commanders","new"])await destination(route,headings[route.split("/")[0]],0);
    assert.equal(await page.locator(headings.new).evaluate(el=>Number(getComputedStyle(el).opacity)),1);
    console.log(engine.name(),width,": one readable normalized entry; real dock, filter, Explore, search and reduced-motion pass.");
  }finally{await browser.close()}
}

async function main(){
  const server=process.env.EVERCRAFT_TEST_URL?null:await serveHomeScreen(()=>process.cwd(),{
    transform:(name,bytes)=>name!=="/index.html"?bytes:Buffer.from(bytes.toString().replace(/<link\b[^>]*\brel=["'](?:preconnect|dns-prefetch)["'][^>]*>/gi,""))
  });
  try{
    for(const engine of [chromium,webkit])if(!process.env.EVERCRAFT_QA_ENGINE||engine.name()===process.env.EVERCRAFT_QA_ENGINE){
      for(const width of process.env.EVERCRAFT_QA_WIDTH?[Number(process.env.EVERCRAFT_QA_WIDTH)]:[320,390,430]){
        await check(process.env.EVERCRAFT_TEST_URL||server.base,engine,width);
      }
    }
  }finally{await server?.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
