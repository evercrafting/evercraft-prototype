const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";

(async()=>{
  const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?
    bytes.toString().replace(/<link\b[^>]*rel="(?:preconnect|dns-prefetch)"[^>]*>/g,""):bytes});
  const proxy={server:"http://127.0.0.1:0",bypass:"127.0.0.1,localhost"};
  const browser=await(wk?webkit.launch({proxy,executablePath:process.env.EC_WEBKIT}):chromium.launch({
    proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:760},serviceWorkers:"block",reducedMotion:"reduce"});
    try{
      await useLocalLibrary(ctx,"Hold QA");
      await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
      await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
      const page=await ctx.newPage();
      page.setDefaultTimeout(12000);
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      await page.goto(host.base+"#/list/gandalf");
      await page.getByRole("button",{name:"Decklist options",exact:true}).tap();
      await page.getByRole("button",{name:"List",exact:true}).tap();
      const main=page.locator("#listmain");
      const card=main.locator("#g-suture-priest .open");
      const text=card.locator(".decklist-row-copy b");
      const img=card.locator("img").first();
      const menu=page.locator(".deck-card-actions");
      const viewer=page.getByRole("dialog",{name:"Card viewer",exact:true});
      await text.scrollIntoViewIfNeeded();
      const raw=await page.evaluate(()=>{window.qaList=document.querySelector("#listmain");return localStorage.ec5;});
      const point={pointerId:33,pointerType:"touch",isPrimary:true,button:0,clientX:90,clientY:340};
      for(const region of [text,img]){
        assert.equal(await region.evaluate(node=>getComputedStyle(node).userSelect),"none");
        assert.equal(await region.evaluate(node=>getComputedStyle(node).getPropertyValue("-webkit-touch-callout")||"none"),"none");
        assert.equal(await region.evaluate(node=>node.dispatchEvent(new Event("selectstart",{bubbles:true,cancelable:true}))),false);
        assert.equal(await region.evaluate(node=>node.dispatchEvent(new Event("dragstart",{bubbles:true,cancelable:true}))),false);
      }
      const search=main.getByRole("searchbox",{name:"Find in Deck"});
      assert(await search.evaluate(node=>node.dispatchEvent(new Event("selectstart",{bubbles:true,cancelable:true}))));
      assert(await search.evaluate(node=>node.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,button:2}))));
      // Native contextmenu may precede our hold deadline: it must not open
      // anything early (or expose Copy/Translate).
      await text.dispatchEvent("pointerdown",point);
      const blocked=await text.evaluate(node=>!node.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,button:0})));
      assert(blocked);
      assert.equal(await menu.count(),0);
      await menu.waitFor();
      assert.equal((await menu.locator("h3,h2").first().innerText()).trim(),"Suture Priest");
      const open=menu.locator("[data-print]");
      const picker=page.locator(".exact-printing-picker");
      await open.dispatchEvent("pointerup",point);
      assert.equal(await open.evaluate(node=>{
        const release=new Event("touchend",{bubbles:true,cancelable:true});
        Object.defineProperties(release,{touches:{value:[]},changedTouches:{value:[{identifier:33,clientX:90,clientY:340}]}});
        return node.dispatchEvent(release);
      }),false,"release has no native compatibility click");
      assert.equal(await open.evaluate(node=>node.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,detail:1}))),false,"retargeted release click must be blocked on the new sheet");
      assert.equal(await viewer.count(),0);
      assert.equal(await picker.count(),0);
      const held=await main.evaluate(node=>({same:window.qaList===node,top:node.scrollTop}));
      assert(held.same&&held.top>0);
      await open.tap();
      await picker.waitFor();
      await page.keyboard.press("Escape");
      await picker.waitFor({state:"detached"});
      await card.tap();
      await viewer.waitFor();
      assert.equal((await viewer.locator("#vname").innerText()).trim(),"Suture Priest");
      await page.keyboard.press("Escape");
      await viewer.waitFor({state:"detached"});
      assert(await main.evaluate(node=>window.qaList===node));
      assert(Math.abs(await main.evaluate(node=>node.scrollTop)-held.top)<=1);
      // Cancel gestures on drag/scroll/another finger/OS pointer cancel.
      const cancelers=[
        ()=>text.dispatchEvent("pointermove",{...point,clientY:355}),
        ()=>main.dispatchEvent("scroll"),
        ()=>text.dispatchEvent("pointerdown",{...point,pointerId:34,isPrimary:false}),
        ()=>text.dispatchEvent("pointercancel",point)
      ];
      for(const cancel of cancelers){
        await text.dispatchEvent("pointerdown",point);
        await cancel();
        await page.waitForTimeout(525);
        assert.equal(await menu.count(),0);
      }
      await card.tap();
      await viewer.waitFor();
      await page.keyboard.press("Escape");
      await viewer.waitFor({state:"detached"});
      await card.focus();
      await page.keyboard.press("Shift+F10");
      await menu.waitFor();
      await menu.locator("[data-print]").press("Enter");
      await picker.waitFor();
      await page.keyboard.press("Escape");
      await picker.waitFor({state:"detached"});
      assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf.cards),JSON.parse(raw).decks.gandalf.cards);
      assert.deepEqual(errors,[]);
      console.log((wk?"WebKit":"Chromium")+": card text/art native selection prevented; hold release cannot activate new sheet; fresh tap and keyboard work; mounted Decklist/position and deck preserved.");
    }finally{await ctx.close()}
  }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
