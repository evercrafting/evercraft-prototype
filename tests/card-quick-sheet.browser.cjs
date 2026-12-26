const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const print=require("./fixtures/viewer-printings.json").find(p=>p.name==="Sol Ring");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const selected={id:print.id,set:print.set,cn:print.collector_number,lang:print.lang||"en",finish:"foil",normal:print.image_uris.normal,large:print.image_uris.large};
const saved={id:"quick",kind:"sample",name:"Quick sheet QA",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,"sol-ring":1,dispatch:1,plains:97},
  pr:{"sol-ring":selected},status:"complete",newAt:{},tests:[],runs:[],notes:[],opened:1,created:1,edited:1,target:3};
const base=process.env.EVERCRAFT_TEST_URL;
(async()=>{
  const host=base?{base,close:async()=>{}}:await serveHomeScreen(()=>path.join(__dirname,".."));
  const origin=new URL(host.base).origin;
  const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const [width,installed,motion] of [[320,true,"reduce"],[390,false,"no-preference"]]){
      const height=740;
      const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height},
        serviceWorkers:"block",reducedMotion:motion});
      try{
        await useLocalLibrary(ctx,"Quick sheet QA",{decks:{quick:saved}});
        await ctx.addInitScript(installed=>{
          if(!installed)return;
          Object.defineProperty(navigator,"standalone",{value:true});
          document.addEventListener("DOMContentLoaded",()=>document.documentElement.style.setProperty("--sab","30px"));
        },installed);
        await ctx.route(url=>url.origin!==origin,route=>{
          const url=new URL(route.request().url());
          const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type"};
          if(url.hostname==="api.scryfall.com"){
            if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
            if(url.pathname==="/cards/search")return route.fulfill({json:{data:[print],has_more:false},headers});
            const hit=[print].find(card=>url.pathname.endsWith("/"+card.id)||url.pathname.endsWith("/"+card.set+"/"+card.collector_number));
            if(hit)return route.fulfill({json:hit,headers});
          }
          if(url.hostname==="cards.scryfall.io")return route.fulfill({path:path.join(__dirname,"../img/sol-ring-lg.webp"),contentType:"image/webp",headers});
          return route.abort();
        });
        const page=await ctx.newPage(),errors=[];
        page.on("pageerror",error=>errors.push(error.message));
        page.setDefaultTimeout(12000);
        await page.goto(host.base+"#/list/quick");
        const sol=page.locator("#g-sol-ring>.open"),commander=page.locator("#g-gandalf-the-white>.open");
        const sheet=page.locator(".deck-card-actions"),actions=sheet.locator(".ec-card-quick-action");
        const list=page.locator("#listmain");
        const state=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.quick);
        async function open(tile){
          await tile.evaluate(el=>el.focus({preventScroll:true}));
          await page.keyboard.press("Shift+F10");
          await sheet.waitFor();
        }
        await sol.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
        // Allow initial Decklist hydration and the scroll position to settle before recording it.
        await page.waitForTimeout(300);
        await sol.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
        const scroll=await list.evaluate(el=>el.scrollTop);
        await open(sol);
        // Decklist card actions are the restored compact context menu with a fixed viewport anchor.
        assert(await sheet.evaluate(el=>el.classList.contains("deck-card-menu")));
        assert.equal(await sheet.getAttribute("aria-label"),"Sol Ring");
        assert.equal(await sheet.locator(".ec-card-quick-heading,.ec-sheet-close,.ec-pull-row").count(),0,"the menu is sized to its options");
        assert.deepEqual(await actions.allTextContents(),["Change printing or finish","Protect card","Remove from deck"]);
        assert.equal(await sheet.getByText(/Test Next|TCGplayer|View card details|Favorite|Binder/).count(),0);
        await sheet.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
        const geom=await sheet.evaluate(el=>{
          const box=x=>x.getBoundingClientRect().toJSON(),r=box(el),dock=document.getElementById("dock").getBoundingClientRect();
          const rows=Array.from(el.querySelectorAll(".ec-card-quick-action"),button=>{
            const range=document.createRange();range.selectNodeContents(button.lastElementChild);
            return {box:box(button),lines:range.getClientRects().length,color:getComputedStyle(button).color,bg:getComputedStyle(button).backgroundColor};
          });
          return {r,dock,rows,radius:getComputedStyle(el).borderTopLeftRadius,tint:getComputedStyle(el,"::before").backgroundColor,
            scrim:getComputedStyle(el.previousElementSibling).backgroundColor,
            footerRule:getComputedStyle(el.querySelector(".ec-card-quick-danger-zone")).borderTopWidth};
        });
        assert(geom.r.height<200&&geom.r.width<width*0.8,JSON.stringify(geom));
        assert(geom.r.left>=0&&geom.r.right<=width&&geom.r.top>=0&&geom.r.bottom<=height,JSON.stringify(geom));
        assert(Math.abs(geom.r.bottom-(geom.dock.top-8))<=1,"compact menu fixed above dock: "+JSON.stringify(geom));
        assert(Math.abs(geom.r.left+geom.r.width/2-width/2)<=1);
        assert(/^rgba\(.*0\.[0-4]\d*\)$/.test(geom.scrim),"Decklist stays visible behind a slight dim: "+geom.scrim);
        assert.equal(geom.radius,"22px");
        assert(geom.rows.every(row=>row.box.height>=44&&row.box.width>=44&&row.lines===1&&row.bg==="rgba(0, 0, 0, 0)"));
        assert(geom.rows[2].color!==geom.rows[0].color&&geom.footerRule==="1px");
        assert.notEqual(geom.tint,"rgba(0, 0, 0, 0)");
        if(process.env.EVERCRAFT_QUICK_SHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_QUICK_SHOTS,(wk?"webkit":"chromium")+"-"+width+".png")});
        assert.equal(await actions.first().evaluate(el=>el===document.activeElement),true,"the menu opens with its first option focused");
        await page.keyboard.press("Escape");
        await sheet.waitFor({state:"detached"});
        assert.equal(await sol.evaluate(el=>el===document.activeElement),true);
        assert(Math.abs(await list.evaluate(el=>el.scrollTop)-scroll)<=1);
        await open(sol);
        // Tap the center of the exposed scrim, not the OS edge-swipe gesture region.
        await sheet.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
        const outside={x:width/2,y:height/3};
        assert(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.classList.contains("deck-card-menu-scrim"),outside),"outside touch hits the scrim");
        await page.touchscreen.tap(outside.x,outside.y);
        await sheet.waitFor({state:"detached"});
        await open(commander);
        assert.deepEqual(await actions.allTextContents(),["Change commander","Change printing or finish"],"commander cannot be protected or removed");
        await page.keyboard.press("Escape");await sheet.waitFor({state:"detached"});
        await open(sol);
        await sheet.getByRole("button",{name:"Change printing or finish"}).tap();
        const picker=page.getByRole("dialog",{name:"Choose a printing"});
        await picker.waitFor();
        await page.keyboard.press("Escape");await picker.waitFor({state:"detached"});
        assert.deepEqual((await state()).pr["sol-ring"],selected,"opening a picker and cancelling doesn't change the saved printing");
        await open(sol);
        await sheet.getByRole("button",{name:"Change printing or finish"}).tap();
        await picker.locator('#pkgrid [data-pid="'+print.id+'"]').tap();
        await picker.locator('#pkprev [data-fin="nonfoil"]').tap();
        const use=picker.locator("#pkuse");
        await use.tap();await picker.waitFor({state:"detached"});
        await open(sol);
        assert.equal(await page.locator("#g-sol-ring [data-card-grid-finish=foil]").count(),0,"working printing changed to nonfoil");
        assert.equal((await state()).pr["sol-ring"].finish,"nonfoil","confirmed printing change autosaves");
        assert.equal((await state()).pr["sol-ring"].id,selected.id,"printing identity is retained");
        await page.keyboard.press("Escape");await sheet.waitFor({state:"detached"});
        // The existing installed autosave flow restores a printing by selecting it again.
        await open(sol);
        await sheet.getByRole("button",{name:"Change printing or finish"}).tap();
        await picker.locator('#pkgrid [data-pid="'+print.id+'"]').tap();
        await picker.locator('#pkprev [data-fin="foil"]').tap();
        await picker.locator("#pkuse").tap();await picker.waitFor({state:"detached"});
        await open(sol);
        assert.equal((await state()).pr["sol-ring"].finish,"foil","foil finish restored");
        await sheet.getByRole("button",{name:"Protect card",exact:true}).tap();
        await sheet.waitFor({state:"detached"});
        assert((await state()).protect.includes("sol-ring"));
        await open(sol);
        assert.deepEqual(await actions.allTextContents(),["Change printing or finish","Unprotect card"],"a protected card cannot be removed here");
        await sheet.getByRole("button",{name:"Unprotect card",exact:true}).tap();
        await sheet.waitFor({state:"detached"});
        await open(sol);
        await sheet.getByRole("button",{name:"Remove from deck",exact:true}).tap();
        await sol.waitFor({state:"detached"});
        assert.equal((await state()).cards["sol-ring"]||0,0,"Remove autosaves");
        await page.locator(".ec-notice").getByRole("button",{name:"Undo",exact:true}).tap();await sol.waitFor();
        assert.equal((await state()).cards["sol-ring"],1,"Undo restores the saved card");
        assert.equal((await state()).pr["sol-ring"].id,selected.id,"Undo restores exact printing identity");
        assert.equal((await state()).pr["sol-ring"].finish,"foil","Undo retains foil finish");
        assert.equal(await page.locator(".viewer").count(),0);
        assert.deepEqual(errors,[]);
        console.log(JSON.stringify({engine:wk?"WebKit":"Chromium",width,motion,installed,height:geom.r.height,rows:geom.rows.map(r=>r.box.height),thumbnail:selected.id}));
      }finally{await ctx.close()}
    }
  }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
