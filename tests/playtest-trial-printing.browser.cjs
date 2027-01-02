const assert=require("node:assert/strict"), path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const width=+(process.env.EC_TRIAL_VIEWPORT||320);
const printing=require("./fixtures/viewer-printings.json").find(x=>x.name==="Phyrexian Altar");
const exact={id:printing.id,set:printing.set,cn:printing.collector_number,lang:printing.lang||"en",finish:"foil"};
(async()=>{
  const browser=await (engine==="webkit"?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const server=await serveHomeScreen(()=>process.cwd());
  try{
    const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Playtest QA");
    const plainsOracle="bc71ebf6-2056-41f7-be35-b2e5c34afa99";
    const original={id:"1fed32ce-59df-4bbd-b117-c1ba764bec17",set:"qa1",cn:"20",lang:"en",finish:"nonfoil"};
    const alternate={id:"853b96cc-bd10-4b00-99b5-bd867badb7ff",set:"qa2",cn:"21",lang:"en",finish:"foil"};
    let seen=0,valid=false,releaseFixture=null;
    await context.route(url=>url.origin!==new URL(server.base).origin,async route=>{
      const url=new URL(route.request().url());
      const plains=[original,alternate].find(entry=>url.pathname==="/cards/"+entry.id);
      if(url.hostname==="api.scryfall.com"&&plains){
        const row={...printing,...plains,name:"Plains",oracle_id:plainsOracle,type_line:"Basic Land — Plains",
          collector_number:plains.cn,legalities:{commander:"legal"},released_at:"2025-01-01",finishes:["nonfoil","foil"]};
        return route.fulfill({json:row,headers:{"access-control-allow-origin":"*"}});
      }
      if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/"+exact.id){
        seen++;
        return route.fulfill({json:{...printing,lang:exact.lang,prices:printing.prices,
          collector_number:valid?printing.collector_number:"unverified",...releaseFixture},headers:{"access-control-allow-origin":"*"}});
      }
      if(url.hostname==="cards.scryfall.io")return route.fulfill({path:path.join(__dirname,"../img/sol-ring-lg.webp")});
      return route.abort();
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(30000);
    await page.goto(server.base+"#/play/gandalf",{waitUntil:"domcontentloaded"});
    await page.getByRole("heading",{name:"Opening hand",exact:true}).waitFor().catch(async e=>{console.log(page.url(),errors,(await page.locator("body").innerText()).slice(0,400));throw e;});
    const saved=await page.evaluate(({printing,exact})=>{
      const state=JSON.parse(localStorage.ec5), deck=state.decks.gandalf;
      const incoming="phyrexian-altar";
      delete deck.cards[incoming];
      state.cardDB[incoming]={s:incoming,n:printing.name,tl:printing.type_line,ci:[],legal:"legal",oid:printing.oracle_id,sid:printing.id,set:"2X2",cn:"311",fin:["nonfoil","foil"]};
      deck.protect=["Sol Ring"];
      deck.tests=[
        {out:"Sol Ring",inn:printing.name,status:"testing",why:"Protected paired fixture"},
        {out:"",inn:printing.name,status:"testing",why:"A chosen test only.",printing:exact}
      ];
      localStorage.ec5=JSON.stringify(state);
      return {cards:deck.cards,pr:deck.pr,tests:deck.tests,protect:deck.protect};
    },{printing,exact});
    await page.reload({waitUntil:"domcontentloaded"});
    await page.getByText("Trial swaps & notes",{exact:true}).tap();
    assert.equal(await page.getByText("Protected paired fixture",{exact:true}).count(),0);
    const choose=page.getByRole("button",{name:/Phyrexian Altar.*Choose a card to replace/});
    const cut=page.getByLabel("Card to take out");
    async function begin(){
      await choose.tap();
      assert.equal(await cut.locator('option[value="sol-ring"],option[value="gandalf-the-white"]').count(),0);
      const start=page.getByRole("button",{name:"Start trial",exact:true});
      const style=()=>start.evaluate(button=>{
        const css=getComputedStyle(button),r=button.getBoundingClientRect();
        return {bg:css.backgroundColor,fg:css.color,h:r.height,w:r.width,left:r.left,right:r.right,max:innerWidth,
          disabled:button.disabled,shared:button.classList.contains("ec-action--primary")};
      });
      assert(await start.isDisabled());
      const before=await style();
      assert.equal(before.disabled,true);
      const prior=seen;
      await cut.selectOption("plains");
      assert(await start.isEnabled());
      const after=await style();
      assert.equal(seen,prior,"selecting a cut does not start a comparison or lookup");
      assert.equal(after.disabled,false);
      if(process.env.EC_TRIAL_STYLE_BASELINE!=="1"){
        for(const m of [before,after]){
          assert(m.shared&&m.h>=44&&m.w>=44&&m.left>=0&&m.right<=m.max,JSON.stringify(m));
          assert.equal(m.bg,"rgb(31, 31, 31)");assert.equal(m.fg,"rgb(243, 239, 231)");
        }
      }
      console.log("Start trial",JSON.stringify({before,after}));
      await start.focus();await start.press("Enter");
    }
    await begin();
    await page.locator(".ec-notice-title").filter({hasText: /Couldn’t verify that printing/}).waitFor().catch(async e=>{console.log("seen",seen,"errors",errors,(await page.locator("body").innerText()).slice(-900));throw e;});
    assert.equal(await page.locator(".pt-active-trial").count(),0);
    valid=true;await begin();
    const trial=page.locator(".pt-active-trial");
    await trial.getByText(/2X2 #311 · Foil/).waitFor();
    assert.match(await trial.locator("img").last().getAttribute("src"),new RegExp(exact.id));
    assert.match(await trial.innerText(),/In for Plains · Trial only/);
    await page.getByRole("button",{name:"Draw seven",exact:true}).tap();
    await page.waitForFunction(()=>!document.querySelector(".pt-dealing"));
    assert.equal(await page.locator(".pt-stats div").nth(1).locator("dd").innerText(),"7");
    await page.getByRole("button",{name:"Keep 7",exact:true}).tap();
    await page.evaluate(()=>{
      const first=document.querySelector('[data-a="ptdraw1"]');
      first.click();
      document.querySelector('[data-a="ptdraw1"]')?.click();
      document.querySelector('[data-a="ptnext"]')?.click();
    });
    await page.waitForFunction(()=>!document.querySelector(".pt-dealing"));
    assert.equal(await page.locator(".pt-stats div").nth(1).locator("dd").innerText(),"8");
    assert.equal(await page.locator(".pt-stats div").nth(2).locator("dd").innerText(),"1");

    await page.getByRole("button",{name:"End trial"}).tap();
    assert.equal(await page.locator(".pt-active-trial").count(),0);
    assert.deepEqual(await page.evaluate(()=>{
      const {cards,pr,tests,protect}=JSON.parse(localStorage.ec5).decks.gandalf;return {cards,pr,tests,protect};
    }),saved);
    assert.equal(seen,2);
    const mixedBefore=await page.evaluate(({incoming,original,alternate})=>{
      const state=JSON.parse(localStorage.ec5),deck=state.decks.gandalf;
      deck.cards={"gandalf-the-white":1,plains:2,"sol-ring":1,"arcane-signet":1,"cosmos-elixir":1,"horn-of-gondor":1,"idol-of-oblivion":1};
      deck.pr={plains:{...original,set_name:"Original Plains"}};
      deck.protect=[];
      deck.tests=[
        {out:"Arcane Signet",inn:"Plains",status:"testing",why:"Mixed-print trial fixture",printing:alternate},
        {out:"Sol Ring",inn:"Plains",status:"testing",why:"Same-print trial fixture",printing:original},
        {out:"Cosmos Elixir",inn:"Phyrexian Altar",status:"testing",why:"Release verification fixture",printing:incoming}
      ];
      localStorage.ec5=JSON.stringify(state);
      return {cards:deck.cards,pr:deck.pr,tests:deck.tests};
    },{incoming:exact,original,alternate});
    await page.goto(server.base+"#/deck/gandalf");
    await page.reload({waitUntil:"domcontentloaded"});
    assert.equal(await page.getByRole("link",{name:"Playtest",exact:true}).count(),0);
    await page.locator("#capin").getByRole("link",{name:"Analysis",exact:true}).tap();
     await page.locator("main.analysis-screen .deck-locked").waitFor();
     await page.getByRole("button",{name:"Open menu",exact:true}).tap();
     await page.locator(".drawer").getByRole("link",{name:"Playtest",exact:true}).tap();
    await page.getByRole("button",{name:"Draw seven",exact:true}).tap();
    await page.waitForFunction(()=>!document.querySelector(".pt-dealing"));
    const hand=()=>page.locator(".pt-hand .pt-c").evaluateAll(entries=>entries.map(el=>({text:el.innerText,art:el.querySelector("img")?.getAttribute("src")})));
    const originalHand=await hand();
    const plainsArtwork=()=>page.locator(".pt-hand img[alt='Plains']").evaluateAll(images=>images.map(image=>image.getAttribute("src")));
    assert.equal((await plainsArtwork()).length,2,"both original Plains should be in the hand");
    assert((await plainsArtwork()).every(url=>url.includes(original.id)));
    await page.getByText("Trial swaps & notes",{exact:true}).tap();
    const mixed=page.getByRole("button",{name:/Mixed-print trial fixture/});
    await mixed.tap();
    await page.locator(".ec-notice-title").filter({hasText:/can’t mix printings or finishes/}).waitFor();
    assert.equal(await trial.count(),0);
    assert.deepEqual(await hand(),originalHand,"reject mixed printing without replacing or resetting either copy");
    const gated=page.getByRole("button",{name:/Release verification fixture/});
    for(const override of [{released_at:"2099-04-09"},{legalities:{}}]){
      releaseFixture=override;
      await gated.tap();
      await page.locator(".ec-notice-title").filter({hasText:/Release or Commander legality isn’t verified/}).waitFor();
      assert.equal(await trial.count(),0);
      assert.deepEqual(await hand(),originalHand);
    }
    await page.getByRole("button",{name:/Same-print trial fixture/}).tap();
    await trial.getByText(/QA1 #20 · Non-foil/).waitFor();
    await page.getByRole("button",{name:"Draw seven",exact:true}).tap();
    await page.waitForFunction(()=>!document.querySelector(".pt-dealing"));
    assert.equal((await plainsArtwork()).length,3,"allowed basic-land trial adds one third copy");
    assert((await plainsArtwork()).every(url=>url.includes(original.id)));
    assert.deepEqual(await page.evaluate(()=>{
      const {cards,pr,tests}=JSON.parse(localStorage.ec5).decks.gandalf;return {cards,pr,tests};
    }),mixedBefore,"every trial path leaves both saved originals and Test Next unchanged");

    assert.deepEqual(errors,[]);
    console.log(engine+" "+width+": explicit eligible cut, blocked protected paired trial, exact-print rejection/retry/foil, temporary hand and unchanged saved deck PASS");
  }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
