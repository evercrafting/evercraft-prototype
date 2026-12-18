const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const [foil]=require("./fixtures/viewer-printings.json").filter(card=>card.name==="Sol Ring");
const selected={id:foil.id,set:foil.set,cn:foil.collector_number,lang:"en",finish:"foil",normal:foil.image_uris.normal,large:foil.image_uris.large};
const fixture={id:"dots",kind:"sample",name:"Card Actions QA",cmd:["gandalf-the-white"],
  cards:{"gandalf-the-white":1,"sol-ring":1,dispatch:1,plains:97},pr:{"sol-ring":selected},
  status:"complete",newAt:{},tests:[],runs:[],notes:[],created:1,edited:1,opened:1,target:3};
(async()=>{
  const root=process.env.EVERCRAFT_QA_ROOT||path.join(__dirname,"..");
  const host=await serveHomeScreen(()=>root),origin=new URL(host.base).origin;
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const [width,installed] of [[320,true],[390,false]]){
      const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:780},serviceWorkers:"block",
        reducedMotion:installed?"reduce":"no-preference"});
      try{
        await useLocalLibrary(ctx,"Dots QA",{decks:{dots:fixture}});
        await ctx.addInitScript(installed=>{
          if(installed){
            Object.defineProperty(navigator,"standalone",{value:true});
            document.addEventListener("DOMContentLoaded",()=>document.documentElement.style.setProperty("--sab","30px"));
          }
        },installed);
        await ctx.route(url=>url.origin!==origin,route=>{
          const u=new URL(route.request().url()),headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type"};
          if(u.hostname==="api.scryfall.com"){
            if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
            if(u.pathname==="/cards/search"&&(u.searchParams.get("q")||"").includes(foil.oracle_id))return route.fulfill({json:{data:[foil],has_more:false},headers});
            if(u.pathname.endsWith("/"+foil.id)||u.pathname.endsWith("/"+foil.set+"/"+foil.collector_number))return route.fulfill({json:foil,headers});
          }
          if(u.hostname==="cards.scryfall.io")return route.fulfill({path:path.join(root,"img/sol-ring-lg.webp"),contentType:"image/webp",headers});
          return route.abort();
        });
        const page=await ctx.newPage(),errors=[];
        page.setDefaultTimeout(12000);
        page.on("pageerror",error=>errors.push(error.message));
        await page.goto(host.base+"#/list/dots");
        const list=page.locator("#listmain"),sol=list.locator("#g-sol-ring"),card=sol.locator("button.open"),dot=sol.getByRole("button",{name:"Card actions for Sol Ring",exact:true});
        const actions=page.locator(".deck-card-actions"),viewer=page.locator(".viewer");
        const closeAction=actions.getByRole("button",{name:"Close",exact:true});
        const disk=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.dots);
        const closeViewer=async()=>{await viewer.getByRole("button",{name:"Close and return"}).tap();await viewer.waitFor({state:"detached"});await page.waitForURL(/#\/list\/dots$/)};
        const verifyDot=async control=>{
          await control.scrollIntoViewIfNeeded();
          const layout=await control.evaluate(el=>{
            const rect=el.getBoundingClientRect(),glyph=el.querySelector("svg").getBoundingClientRect();
            const chip=getComputedStyle(el,"::before");
            return {width:rect.width,height:rect.height,glyph:glyph.width,
              chipWidth:rect.width-parseFloat(chip.left)-parseFloat(chip.right),
              chipColor:chip.backgroundColor,outerColor:getComputedStyle(el).backgroundColor,
              cornerHit:el.contains(document.elementFromPoint(rect.x+5,rect.y+rect.height/2))};
          });
          assert(layout.width>=44&&layout.height>=44,JSON.stringify(layout));
          assert(layout.chipWidth<=30&&layout.glyph<=15&&layout.outerColor==="rgba(0, 0, 0, 0)"
            &&layout.chipColor!=="rgba(0, 0, 0, 0)"&&layout.cornerHit,JSON.stringify(layout));
        };
        await card.evaluate(el=>el.scrollIntoView({block:"center"}));
        const savedScroll=await list.evaluate(el=>el.scrollTop);
        const holdTarget=card.locator("img");
        await holdTarget.evaluate(async el=>{
          const r=el.getBoundingClientRect(),x=r.x+20,y=r.y+20;
          el.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,cancelable:true,pointerId:79,pointerType:"touch",isPrimary:true,button:0,clientX:x,clientY:y}));
          const normal=el.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,button:0}));
          if(normal)throw Error("native card callout not suppressed");
          await new Promise(resolve=>setTimeout(resolve,620));
          el.dispatchEvent(new PointerEvent("pointerup",{bubbles:true,pointerId:79,pointerType:"touch",isPrimary:true,button:0,clientX:x,clientY:y}));
        });
        assert.equal(await actions.count(),0,"holding card art must not open actions");
        const box=await dot.boundingBox();assert(box.width>=44&&box.height>=44);
        assert((await sol.locator(".grid-finish").boundingBox())?.y+16<=box.y,"foil text remains above and clear of the new action");
        assert(await dot.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}));
        await verifyDot(dot);
        await dot.tap();await actions.getByRole("heading",{name:"Sol Ring"}).waitFor();
        assert.equal(await viewer.count(),0);
        assert.match(await actions.locator(".ec-card-quick-identity small").innerText(),/#359 · Foil/);
        await page.keyboard.press("Escape");await actions.waitFor({state:"detached"});
        assert(await dot.evaluate(el=>el===document.activeElement),"Escape restores exact dots");
        await dot.press("Enter");await actions.getByRole("button",{name:"Protect card",exact:true}).press("Enter");
        await actions.waitFor({state:"detached"});
        assert(await dot.evaluate(el=>el===document.activeElement),"successful Protect restores exact dots");
        assert.deepEqual((await disk()).protect,["sol-ring"]);

        await card.tap();await viewer.waitFor();await viewer.locator("#vname").getByText("Sol Ring").waitFor();
        const initialViewer=await viewer.elementHandle();
        const initialScroll=await viewer.locator(".v-body").evaluate(el=>el.scrollTop);
        const viewerDot=viewer.getByRole("button",{name:"Card actions for Sol Ring",exact:true});
        await verifyDot(viewerDot);
        await viewerDot.tap();await actions.getByRole("heading",{name:"Sol Ring"}).waitFor();
        assert.equal(await actions.getByText("Remove from deck",{exact:true}).count(),0,"protection guard follows card to viewer");
        await closeAction.tap();await actions.waitFor({state:"detached"});
        assert(await viewerDot.evaluate(el=>el===document.activeElement));
        assert(await initialViewer.evaluate(el=>el===document.querySelector(".viewer")&&!el.inert));
        assert.equal(await viewer.locator(".v-body").evaluate(el=>el.scrollTop),initialScroll);
        // Handoff must keep exactly the same scrim at the same effective paint.
        await viewerDot.tap();await actions.waitFor();
        await actions.evaluate(el=>{
          window.qaScrim=el.previousElementSibling;
          window.qaPaint=getComputedStyle(qaScrim).backgroundColor;
          window.qaSamples=[];
          const track=new MutationObserver(()=>{
            const scrim=document.querySelector("body > .sheet-bg");
            window.qaSamples.push([document.querySelectorAll("body > .sheet").length,document.querySelectorAll("body > .sheet-bg").length,
              scrim===qaScrim,document.querySelector(".viewer").inert,getComputedStyle(qaScrim).backgroundColor,getComputedStyle(qaScrim).opacity]);
          });
          track.observe(document.body,{childList:true});window.qaMotionObserver=track;
        });
        await actions.getByRole("button",{name:"Change printing or finish",exact:true}).tap();
        await page.getByRole("dialog",{name:"Choose a printing"}).waitFor();
        const samples=await page.evaluate(()=>{qaMotionObserver.disconnect();return {paint:qaPaint,rows:qaSamples};});
        assert(samples.rows.length&&samples.rows.every(r=>r[0]===1&&r[1]===1&&r[2]&&r[3]&&r[4]===samples.paint&&r[5]==="1"),JSON.stringify(samples));
        await page.goBack().catch(()=>null);
        await page.getByRole("dialog",{name:"Choose a printing"}).waitFor({state:"detached"});
        await viewerDot.waitFor();
        assert(await initialViewer.evaluate(el=>el===document.querySelector(".viewer")));
        assert(await viewerDot.evaluate(el=>el===document.activeElement),"Back from printer restores current viewer dots");
        await viewer.locator('.v-arrow[data-a="next"]').tap();
        await page.waitForFunction(()=>document.getElementById("vname")?.textContent!=="Sol Ring");
        const next=await viewer.locator("#vname").innerText();
        await viewer.getByRole("button",{name:"Card actions for "+next,exact:true}).tap();
        await actions.getByRole("heading",{name:next,exact:true}).waitFor();
        await page.keyboard.press("Escape");await actions.waitFor({state:"detached"});
        await closeViewer();
        assert(Math.abs(await list.evaluate(el=>el.scrollTop)-savedScroll)<=1);

        const layout=page.getByRole("button",{name:"Decklist options",exact:true});
        await layout.tap();await page.getByRole("dialog",{name:"Decklist options"}).getByRole("button",{name:"List",exact:true}).tap();
        await list.locator('xpath=self::*[@data-decklist-layout="list"]').waitFor();
        await verifyDot(dot);
        await dot.tap();await actions.getByRole("button",{name:"Unprotect card",exact:true}).tap();
        await actions.waitFor({state:"detached"});
        await list.getByRole("button",{name:"Add Cards",exact:true}).tap();
        const adder=page.getByRole("dialog",{name:"Add cards"});
        await adder.getByRole("searchbox").fill("Sol Ring");
        const adderDot=adder.getByRole("button",{name:"Card actions for Sol Ring",exact:true});
        await verifyDot(adderDot);
        await adderDot.tap();await actions.waitFor();
        assert(await actions.getByRole("button",{name:"Protect card",exact:true}).isVisible(),"Adder resolves same in-deck Oracle card");
        await closeAction.tap();await actions.waitFor({state:"detached"});
        assert(await adderDot.evaluate(el=>el===document.activeElement),"Adder stays mounted and restores row dots");
        await adder.getByRole("group",{name:"Card result view"}).getByRole("button",{name:"Grid"}).tap();
        await verifyDot(adderDot);
        assert.deepEqual((await disk()).cards,fixture.cards);
        assert.deepEqual((await disk()).pr,fixture.pr);
        assert.deepEqual(errors,[]);
        console.log(wk?"WebKit":"Chromium",width,installed?"installed-style":"browser",
          "visible grid/list/Adder/viewer dots, disabled hold, guarded actions, no flashing handoff, nested Back and current card passed");
      }finally{await ctx.close()}
    }
  }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
