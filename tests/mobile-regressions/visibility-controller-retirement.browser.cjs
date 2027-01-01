const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const isWebKit=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await(isWebKit?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try {
    for(const width of [320,390,430]){
      const context=await browser.newContext({...devices[isWebKit?"iPhone 13":"Pixel 7"],viewport:{width,height:844},reducedMotion:"reduce",serviceWorkers:"block"});
      try {
        const decks={};
        for(let i=0;i<2;i++){const id="deck"+i;decks[id]={id,kind:"personal",name:"Fixture deck "+i,cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,"sol-ring":1,swamp:20},pr:{},status:"draft",runs:[],notes:[],visibility:"private"};}
        await useLocalLibrary(context,"Visibility retirement QA",{decks});
        await context.route("**/*",route=>route.request().method()==="GET"&&new URL(route.request().url()).origin===new URL(host.base).origin?route.continue():route.abort());
        const page=await context.newPage();page.setDefaultTimeout(15000);
        const errors=[];page.on("pageerror",error=>errors.push(error.message));
        await page.goto(host.base+"#/decks");
        const hit=page.locator("#dt-deck0 .dt-hit");await hit.waitFor();
        const readAttrs=()=>hit.evaluate(node=>Object.fromEntries(["href","role","aria-label","aria-checked","tabindex"].map(name=>[name,node.getAttribute(name)])));
        const baseline=await readAttrs();const storage=await page.evaluate(()=>localStorage.ec5);
        await page.evaluate(async()=>{
          const {createDeckVisibilityUI}=await import(new URL("deck-visibility/visibility-ui.mjs",document.baseURI));
          let scope=true,release;
          const fixture={reads:0,writes:0};
          const controller=createDeckVisibilityUI({port:{prepareVisibility:()=>{fixture.reads++;return new Promise(resolve=>{release=()=>resolve({visibility:"private",active:false,async commit(){fixture.writes++;}})});}},host:{
            accountCurrent:()=>()=>scope,deckName:id=>document.querySelector("#dt-"+CSS.escape(id)+" h2")?.textContent||id,
            libraryDecks:()=>Array.from(document.querySelectorAll("#dlist .library-cover"),node=>({id:node.id.slice(3)})),
            openSheet:html=>{const sheet=document.createElement("div");sheet.className="sheet ec-visibility-sheet";sheet.innerHTML=html;document.body.append(sheet);return sheet},
            closeSheet:()=>document.querySelector(".sheet.ec-visibility-sheet")?.remove()
          }});
          window.__visibilityRetirement={fixture,refresh:()=>controller.syncLibrary(),open:()=>{void controller.openSingle("deck0")},retire:()=>{scope=false;controller.dispose()},resolve:()=>release()};
          controller.start();controller.start();
        });
        const select=page.getByRole("button",{name:"Select",exact:true});await select.waitFor();assert.equal(await select.count(),1);
        await select.tap();await page.getByRole("button",{name:"Cancel",exact:true}).waitFor();
        await hit.tap();await page.getByText("1 selected",{exact:true}).waitFor();
        await page.evaluate(()=>{window.__visibilityRetirement.refresh();window.__visibilityRetirement.refresh()});
        await page.getByRole("button",{name:"Cancel",exact:true}).tap();
        assert.deepEqual(await readAttrs(),baseline,"cancel restores exact link, role, label and keyboard state");
        await select.tap();await hit.tap();
        await page.evaluate(()=>window.__visibilityRetirement.open());
        await page.locator(".sheet.ec-visibility-sheet").waitFor();
        await page.evaluate(()=>{window.__visibilityRetirement.retire();window.__visibilityRetirement.resolve()});
        await page.locator(".sheet.ec-visibility-sheet").waitFor({state:"detached"});
        await select.waitFor({state:"detached"});
        assert.deepEqual(await readAttrs(),baseline,"retired controller restores real Library navigation");
        assert.deepEqual(await page.evaluate(()=>window.__visibilityRetirement.fixture),{reads:1,writes:0});
        assert.equal(await page.evaluate(()=>localStorage.ec5),storage);
        assert.deepEqual(errors,[]);
      } finally {await context.close()}
    }
  } finally {await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
