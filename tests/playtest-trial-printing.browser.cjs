const assert=require("node:assert/strict"), path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const printing=require("./fixtures/viewer-printings.json").find(x=>x.name==="Phyrexian Altar");
const exact={id:printing.id,set:printing.set,cn:printing.collector_number,lang:printing.lang||"en",finish:"foil"};
(async()=>{
  const browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const server=await serveHomeScreen(()=>process.cwd());
  try{
    const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:320,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Playtest QA");
    let seen=0,valid=false;
    await context.route(url=>url.origin!==new URL(server.base).origin,async route=>{
      const url=new URL(route.request().url());
      if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/"+exact.id){
        seen++;
        return route.fulfill({json:{...printing,lang:exact.lang,prices:printing.prices,
          collector_number:valid?printing.collector_number:"unverified"},headers:{"access-control-allow-origin":"*"}});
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
      assert(await page.getByRole("button",{name:"Start trial"}).isDisabled());
      await cut.selectOption("plains");
      await page.getByRole("button",{name:"Start trial"}).tap();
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
    assert.deepEqual(errors,[]);
    console.log(engine+" 320: explicit eligible cut, blocked protected paired trial, exact-print rejection/retry/foil, temporary hand and unchanged saved deck PASS");
  }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
