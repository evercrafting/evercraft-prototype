const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const cards=require("./fixtures/viewer-printings.json");
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:320,height:700},serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(ctx,"Forge stack confirmation");
    await ctx.addInitScript(()=>{
      const real=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k==="ec5"&&window.fixtureStackWriteFails)throw new DOMException("fixture blocks save","QuotaExceededError");
        return real.call(this,k,v);
      };
    });
    await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>{
      const u=new URL(r.request().url());
      if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/search")return r.fulfill({json:{data:cards.filter(c=>u.searchParams.get("q")?.startsWith(c.name+" "))}});
      return r.abort();
    });
    const p=await ctx.newPage();p.setDefaultTimeout(10000);
    await p.goto(host.base+"#/utilities");
    await p.getByRole("link",{name:"Rules & Interactions",exact:true}).tap();
    await p.getByRole("link",{name:"Record the stack manually",exact:true}).tap();
    await p.getByRole("button",{name:"Add by name",exact:true}).tap();
    const snapshot=()=>p.evaluate(()=>JSON.parse(localStorage.ec5));
    const add=async name=>{
      await p.locator("#rq").fill(name);
      await p.locator("#rres [data-a=rpick]").filter({hasText:name}).first().tap();
      await p.locator("ol.stkl > li").filter({hasText:name}).waitFor();
    };
    await add("Sol Ring");
    const notice=p.locator(".ec-notice").filter({hasText:/stack|added/i}).last();
    const tone=await notice.getAttribute("data-notice-tone");
    if(process.env.EC_STACK_NOTICE_BASELINE==="1"){
      assert.equal(tone,"info");assert.match(await notice.innerText(),/Change it to a specific ability/);
      console.log("REPRO manual stack add uses the legacy neutral instructional notice");
      return;
    }
    assert.equal(tone,"success");
    assert.match(await notice.getAttribute("class"),/ec-notice-compact-success/);
    assert.equal(await notice.innerText(),"Added to stack");
    const saved=await snapshot();
    assert.equal(saved.stack.items.length,1);
    assert.equal(saved.stack.items[0].n,"Sol Ring");
    await p.evaluate(()=>{window.fixtureStackWriteFails=true});
    await add("Arcane Signet");
    assert.equal(await notice.getAttribute("data-notice-tone"),"error");
    assert.match(await notice.innerText(),/this session only.*save the stack/i);
    assert.equal(await p.locator('.ec-notice[data-notice-tone="success"]').count(),0);
    const retained=await snapshot();
    assert.deepEqual(retained.stack,saved.stack);
    assert.deepEqual(retained.decks,saved.decks);
    console.log("PASS: compact confirmation follows a successful local save; quota failure stays session-only and preserves the saved stack and decks");
  }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
