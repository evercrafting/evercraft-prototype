// Browser checks for the #1125 visibility UI module against a synthetic port.
// The port is injected by the test only; production shows nothing unless the
// signed-in account visibility port exists.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const out=process.env.EC_SHOTS||"";
const LONG="The Absolutely Enormous Ghoulcaller Gisa Zombie Tribal Sacrifice Aristocrats Deck With A Very Long Name";
function decks(n){
  const d={};
  for(let i=0;i<n;i++){
    const id="deck"+i;
    d[id]={id,kind:"personal",name:i===1?LONG:"Deck "+(i+1),cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,"sol-ring":1,swamp:20},pr:{},status:"draft",runs:[],notes:[],visibility:"private",audiences:{friends:false,pods:[],discover:false}};
  }
  return d;
}
const profiles=wk?[[320,568],[375,667],[390,844],[430,932]]:[[360,800],[440,956],[1363,900]];
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"]}));
  const moduleSource=fs.readFileSync(path.join(process.cwd(),"deck-visibility/visibility-ui.mjs"),"utf8");
  try{
    for(const [width,height] of profiles){
      const context=await browser.newContext({...(width<1000?devices[wk?"iPhone 13":"Pixel 7"]:{}),viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});
      try{
        await useLocalLibrary(context,"Visibility UI QA",{decks:decks(14)});
        await context.route("**/*",route=>route.request().method()==="GET"&&new URL(route.request().url()).origin===new URL(host.base).origin?route.continue():route.abort());
        const page=await context.newPage();const errors=[];
        page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(15000);
        await page.goto(host.base+"#/decks");
        await page.locator('[data-dmore="deck0"]').first().waitFor();
        // Without a port nothing is added.
        assert.equal(await page.locator("[data-library-select]").count(),0,"no Select without port");
        const before=await page.evaluate(()=>[...document.querySelectorAll("#dlist .library-cover")].map(t=>Math.round(t.getBoundingClientRect().height)));
        await page.evaluate(async source=>{
          const mod=await import(URL.createObjectURL(new Blob([source],{type:"text/javascript"})));
          const state={};
          for(let i=0;i<14;i++)state["deck"+i]={visibility:i%3===0?"public":i%3===1?"private":"friends",active:i%3===0};
          window.__vis={state,calls:[],failBulk:new Set(["deck2"])};
          const port={
            async prepareVisibility(id){const s=state[id];return {visibility:s.visibility,active:s.active,async commit(choice){window.__vis.calls.push([id,choice]);s.visibility=choice;s.active=false;return {visibility:choice,version:2,currentVisibility:choice,currentVersion:2,publication:{status:"not-published",reason:"deck-incomplete"}};}}},
            async prepareVisibilityBulk(ids){
              return {items:ids.map(id=>({deckId:id,...state[id]})), async commit(choice){
                return {choice, results:ids.map(id=>{
                  if(window.__vis.failBulk.has(id)) return {deckId:id,ok:false,currentVisibility:state[id].visibility,error:"conflict"};
                  state[id].visibility=choice; state[id].active=false;
                  return {deckId:id,ok:true,currentVisibility:choice};
                })};
              }};
            },
          };
          const icons={};
          window.__ui=mod.createDeckVisibilityUI({port,host:{icons,closeIcon:"×",
            openSheet:(html)=>{
              // Use the app's own sheet builder so the real glass material and chrome render.
              document.querySelector('[data-dmore="deck0"]').click();
              const sheet=document.querySelector(".sheet.deck-options-sheet:not([data-dismissing])");
              const scroll=sheet.querySelector(".sheet-scroll")||sheet;
              const chrome=scroll.querySelector(".sheet-chrome");
              scroll.innerHTML=html;
              if(chrome)scroll.prepend(chrome);
              return sheet;
            },
            closeSheet:()=>document.querySelector(".sheet [data-a=closesheet]")?.click()||document.querySelectorAll(".sheet,.sheet-bg").forEach(n=>n.remove()),
            deckName:id=>document.querySelector("#dt-"+CSS.escape(id)+" h2")?.textContent||id,
            libraryDecks:()=>[...document.querySelectorAll("#dlist .library-cover")].map(t=>({id:t.id.slice(3)}))
          }});
          window.__ui.start();
        },moduleSource);
        const tag=(wk?"webkit":"chromium")+"-"+width;
        // Library rows unchanged when not selecting.
        const after=await page.evaluate(()=>[...document.querySelectorAll("#dlist .library-cover")].map(t=>Math.round(t.getBoundingClientRect().height)));
        assert.deepEqual(after,before,"row heights unchanged by Select control");
        const select=page.locator("[data-library-select]");
        await select.waitFor();
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"no horizontal overflow");
        if(out)await page.screenshot({path:path.join(out,tag+"-library-select.png")});
        await select.click();
        await page.locator("[data-library-selection-bar]").waitFor();
        assert.equal(await page.locator("[data-library-selection-visibility]").isDisabled(),true);
        await page.locator("#dt-deck0 .dt-hit").click();
        await page.locator("#dt-deck1 .dt-hit").click();
        assert.equal(await page.locator("[data-library-selection-count]").innerText(),"2 selected");
        assert.equal(await page.locator("#dt-deck1 .dt-hit").getAttribute("aria-checked"),"true");
        assert.match(await page.locator("#dt-deck1 .dt-hit").getAttribute("aria-label"),/^Deselect The Absolutely/);
        assert.match(page.url(),/#\/decks$/,"selecting does not open the deck");
        if(out)await page.screenshot({path:path.join(out,tag+"-library-selecting.png")});
        await page.locator("[data-library-select-all]").click();
        const total=await page.locator("#dlist .library-cover").count();
        assert.equal(await page.locator("[data-library-selection-count]").innerText(),total+" selected");
        await page.locator("[data-library-select-clear]").click();
        assert.equal(await page.locator("[data-library-selection-count]").innerText(),"0 selected");
        await page.locator("#dt-deck0 .dt-hit").click();
        await page.locator("#dt-deck2 .dt-hit").click();
        await page.locator("#dt-deck3 .dt-hit").click();
        await page.locator("[data-library-selection-visibility]").click();
        const sheet=page.locator(".sheet.ec-visibility-sheet");
        await sheet.locator("[data-visibility-choice]").first().waitFor();
        assert.equal(await sheet.locator("[data-visibility-choice]").count(),3);
        assert.match(await sheet.locator(".ec-visibility-deck").innerText(),/3 decks selected/);
        await sheet.locator('[data-visibility-choice="private"]').click();
        const confirm=await sheet.locator("[data-visibility-confirm-copy]").innerText();
        assert.match(confirm,/^Set 3 decks to Private\./);
        if(out)await page.screenshot({path:path.join(out,tag+"-bulk-confirm.png")});
        await sheet.locator("[data-visibility-apply]").click();
        await sheet.locator("[data-visibility-bulk-result]").waitFor();
        const result=await sheet.locator("[data-visibility-bulk-result]").innerText();
        assert.equal(result,"2 decks set to Private. 1 deck could not be changed.");
        assert.equal(await sheet.locator(".ec-visibility-failures li").count(),1);
        if(out)await page.screenshot({path:path.join(out,tag+"-bulk-partial.png")});
        await sheet.locator(".acts [data-visibility-close]").click();
        assert.equal(await page.locator("[data-library-selection-count]").innerText(),"1 selected","failed deck stays selected");
        await page.locator("[data-library-select-done]").click();
        assert.equal(await page.locator("[data-library-selection-bar]").count(),0);
        assert.equal(await page.locator("#dt-deck0 .dt-hit").getAttribute("aria-label").then(v=>v.startsWith("Open ")),true);
        // Single sheet
        await page.evaluate(()=>window.__ui.openSingle("deck1",null));
        await sheet.locator("[data-visibility-choice]").first().waitFor();
        assert.equal(await sheet.locator('[aria-checked="true"]').getAttribute("data-visibility-choice"),"private");
        const text=await sheet.innerText();
        for(const bad of ["Pod","Alex Rivera","Simulated","View as","more than one audience"])assert(!text.includes(bad),bad);
        const sizes=await sheet.evaluate(s=>[...s.querySelectorAll("b,small,p")].map(e=>parseFloat(getComputedStyle(e).fontSize)));
        assert(sizes.every(v=>v>=13),"minimum 13pt: "+sizes);
        if(out)await page.screenshot({path:path.join(out,tag+"-single-sheet.png")});
        await sheet.locator('[data-visibility-choice="public"]').click();
        await page.waitForFunction(()=>/Visibility set to Public/.test(document.querySelector("[data-visibility-state]")?.textContent||""));
        assert.match(await sheet.locator("[data-visibility-state]").innerText(),/after a successful analysis/);
        assert.equal(await sheet.locator('[aria-checked="true"]').getAttribute("data-visibility-choice"),"public");
        assert.deepEqual(await page.evaluate(()=>window.__vis.calls),[["deck1","public"]]);
        await page.keyboard.press("Escape").catch(()=>{});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"no horizontal overflow");
        assert.deepEqual(errors,[]);
        console.log(tag,"ok",JSON.stringify({rows:before.length,total}));
      }finally{await context.close()}
    }
  }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
