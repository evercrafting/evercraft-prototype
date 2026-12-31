const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit", baseline=process.env.EC_DECK_NEUTRAL_BASELINE==="1";
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const width of [320,390]){
      const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},reducedMotion:"reduce",serviceWorkers:"block"});
      try{
        await useLocalLibrary(context,"Local deck controls QA",{decks:{fixture:{id:"fixture",kind:"personal",name:"Private local deck",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,"sol-ring":1,swamp:24},pr:{},status:"draft",runs:[],notes:[],tests:[],newAt:{},visibility:"private"}}});
        await context.addInitScript(()=>{
          window.temporaryQA={clipboard:[],shares:[]};
          Object.defineProperty(navigator,"clipboard",{value:{writeText(text){temporaryQA.clipboard.push(text);return Promise.resolve();}}});
          Object.defineProperty(navigator,"share",{value(payload){temporaryQA.shares.push(payload);return Promise.resolve();}});
        });
        await context.route("**/*",route=>route.request().method()==="GET"&&new URL(route.request().url()).origin===new URL(host.base).origin?route.continue():route.abort());
        const page=await context.newPage();const errors=[], evidence={};
        page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(15000);
        async function measure(button,key,variant){
          await button.waitFor();
          const facts=await button.evaluate((el,variant)=>{
            const r=el.getBoundingClientRect(),s=getComputedStyle(el);
            return {width:r.width,height:r.height,bg:s.backgroundColor,fg:s.color,shared:el.classList.contains("ec-action--"+variant)};
          },variant);
          evidence[key]=facts;
          if(!baseline&&variant){
            assert(facts.shared&&facts.width>=44&&facts.height>=44,JSON.stringify(facts));
            assert.equal(facts.bg,"rgb(31, 31, 31)");
            assert.equal(facts.fg,"rgb(243, 239, 231)");
          }
        }
        await page.clock.setFixedTime(new Date("2026-12-12T17:00:00Z"));
        await page.goto(host.base+"#/decks");
        const options=page.locator(".deck-options-sheet"), opener=page.locator('[data-dmore="fixture"]').first();
        const read=()=>page.evaluate(()=>JSON.parse(localStorage.ec5));
        const renamed=page.locator(".sheet").filter({has:page.getByRole("heading",{name:"Rename deck",exact:true})});
        const shareSheet=page.locator(".sheet").filter({has:page.getByRole("heading",{name:"Share deck",exact:true})});
        const action=(scope,name)=>scope.getByRole("button",{name,exact:true});
        async function choose(name){await opener.tap();await options.getByRole("button",{name}).tap();}
        await choose(/^Rename deck/);
        const save=action(renamed,"Save"),cancel=action(renamed,"Cancel");
        await measure(save,"renameSave","primary");await measure(cancel,"renameCancel","secondary");
        await renamed.locator("#renamein").fill("Do not save");
        await cancel.tap();await renamed.waitFor({state:"detached"});
        assert.equal((await read()).decks.fixture.name,"Private local deck");
        await choose(/^Rename deck/);
        await renamed.locator("#renamein").fill("Renamed local deck");
        await save.focus();await save.press("Enter");
        await renamed.waitFor({state:"detached"});
        assert.equal((await read()).decks.fixture.name,"Renamed local deck");
        await choose(/^Share deck/);
        const create=action(shareSheet,"Create a read-only link");
        await measure(create,"createLink","primary");await create.tap();
        const copy=action(shareSheet,"Copy link"), nativeShare=action(shareSheet,"Share");
        await measure(copy,"copyLink","secondary");await measure(nativeShare,"shareLink","primary");
        const link=await shareSheet.locator("#shareurl").inputValue();
        assert.equal(new URL(link).origin,new URL(host.base).origin);
        assert.match(new URL(link).hash,/^#\/s\/[a-z0-9]+$/i);assert.equal(Object.values((await read()).shares).length,1);
        await copy.tap();await page.waitForFunction(()=>temporaryQA.clipboard.length===1);
        assert.deepEqual(await page.evaluate(()=>temporaryQA.clipboard),[link]);
        await nativeShare.tap();await page.waitForFunction(()=>temporaryQA.shares.length===1);
        assert.equal(await page.evaluate(()=>temporaryQA.shares[0].url),link);
        assert.equal((await read()).decks.fixture.visibility,"private");
        await page.keyboard.press("Escape");await shareSheet.waitFor({state:"detached"});
        await choose(/^Export decklist/);
        const exportSheet=page.locator(".deck-export-sheet");
        await measure(action(exportSheet,"Copy"),"exportCopy");
        await measure(action(exportSheet,"Share"),"exportShare");
        await action(exportSheet,"Copy").tap();await page.waitForFunction(()=>temporaryQA.clipboard.length===2);
        assert.match(await page.evaluate(()=>temporaryQA.clipboard[1]),/Sol Ring/i);
        await page.keyboard.press("Escape");await exportSheet.waitFor({state:"detached"});
        await page.goto(host.base+"#/new/precons");
        const confirmed=page.locator('[data-release-id="precon:trc:federation-fleet"]');
        const pending=page.locator('[data-release-id="precon:nac:blood-in-the-water"]');
        await pending.locator("summary").tap();
        assert.equal(await action(pending,"Import as new deck").count(),0);
        await confirmed.locator("summary").tap();
        const importBtn=action(confirmed,"Import as new deck");
        await measure(importBtn,"preconImport","primary");
        await measure(action(confirmed,"Analyze"),"preconAnalyze","secondary");
        await measure(action(confirmed,"Find synergies"),"preconUpgrades","secondary");
        const savedDecks=(await read()).decks;
        await importBtn.tap();
        const input=page.locator(".import-route-sheet #ptext");
        await input.waitFor();await page.waitForFunction(()=>document.querySelector("#ptext")?.value.split("\n").length>30);
        assert.match(await input.inputValue(),/Commander\n1 /i);
        assert.deepEqual((await read()).decks,savedDecks,"Import opens review without saving a deck");
        await page.keyboard.press("Escape");await input.waitFor({state:"detached"});
        assert.deepEqual((await read()).decks,savedDecks,"Dismissal leaves saved decks unchanged");
        assert.deepEqual(errors,[]);
        console.log(wk?"webkit":"chromium",width,JSON.stringify(evidence));
      }finally{await context.close()}
    }
  }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
