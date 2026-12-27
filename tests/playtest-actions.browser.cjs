const assert=require("node:assert/strict"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",old=process.env.EC_PLAYTEST_ACTIONS_BASELINE==="1";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},reducedMotion:"reduce",serviceWorkers:"block"});
   try{
    await useLocalLibrary(ctx,"Playtest controls QA");
    await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>{
      if(new URL(r.request().url()).hostname==="cards.scryfall.io")return r.fulfill({path:path.join(process.cwd(),"img/sol-ring.webp"),contentType:"image/webp"});
      return r.abort();
    });
    const p=await ctx.newPage(),errors=[],evidence={};
    p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(15000);
    await p.goto(host.base+"#/play/gandalf");
    const action=name=>p.getByRole("button",{name,exact:true});
    const hand=p.locator('.pt-c[data-z="h"]');
    const board=p.locator('.pt-c[data-z="b"]');
    const saved=()=>p.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf);
    const original=await saved();
    async function check(name){
      const button=action(name);await button.waitFor();
      const m=await button.evaluate(el=>{
        const css=getComputedStyle(el),r=el.getBoundingClientRect();
        return {primary:el.classList.contains("ec-action--primary"),width:r.width,height:r.height,bg:css.backgroundColor,fg:css.color,disabled:el.disabled};
      });
      evidence[name]=m;
      if(!old){
        assert(m.primary&&m.width>=44&&m.height>=44,JSON.stringify(m));
        assert.equal(m.bg,"rgb(31, 31, 31)");assert.equal(m.fg,"rgb(243, 239, 231)");
      }
      return button;
    }
    await p.getByRole("heading",{name:"Opening hand"}).waitFor();
    const draw=await check("Draw seven");await draw.focus();await draw.press("Enter");
    await p.waitForFunction(()=>!document.querySelector(".pt-dealing")&&document.querySelectorAll('.pt-c[data-z="h"]').length===7);
    await (await check("Keep 7")).waitFor();
    await action("Free mulligan").tap();await action("Mulligan to 6").tap();
    await (await check("Keep 6")).tap();
    const bottom=await check("Bottom 0 of 1");assert.equal(await bottom.isEnabled(),false);
    await hand.first().tap();await (await check("Bottom 1 of 1")).tap();
    await p.getByRole("heading",{name:"Goldfish table"}).waitFor();
    assert.equal(await hand.count(),6);
    await (await check("Draw for turn 1")).tap();
    await p.waitForFunction(()=>!document.querySelector(".pt-dealing"));
    assert.equal(await hand.count(),7);
    await hand.first().tap();await (await check("Play to battlefield")).tap();
    assert.equal(await board.count(),1);
    await (await check("Next turn · draw")).tap();
    assert.equal(await hand.count(),7);
    await p.getByText("Trial swaps & notes",{exact:true}).tap();
    await p.getByRole("textbox",{name:"Observation"}).fill("Disposable observation");
    await (await check("Save note")).tap();
    await p.getByText("Disposable observation",{exact:true}).waitFor();
    const final=await saved();
    assert.deepEqual(final.cards,original.cards);assert.deepEqual(final.pr,original.pr);
    assert.equal(final.ptnotes.at(-1).text,"Disposable observation");
    assert.deepEqual(errors,[]);console.log(wk?"webkit":"chromium",width,JSON.stringify(evidence));
   }finally{await ctx.close()}
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
