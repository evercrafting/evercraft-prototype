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
        const close=sheet.getByRole("button",{name:"Close",exact:true});
        const list=page.locator("#listmain");
        const state=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.quick);
        async function open(tile){
          await tile.evaluate(el=>el.focus({preventScroll:true}));
          await page.keyboard.press("Shift+F10");
          await sheet.waitFor();
        }
        async function pull(start,dy,cancel=false){
          return start.evaluate(async(node,{dy,cancel})=>{
            const b=node.getBoundingClientRect(),point={identifier:24,clientX:b.x+16,clientY:b.y+b.height/2};
            function send(type,y){
              const e=new Event(type,{bubbles:true,cancelable:true});
              const contact={...point,clientY:point.clientY+y};
              Object.defineProperties(e,{touches:{value:type==="touchstart"||type==="touchmove"?[contact]:[]},changedTouches:{value:[contact]}});
              node.dispatchEvent(e);
            }
            const sheet=node.closest(".deck-card-actions"),bg=sheet.previousElementSibling;
            send("touchstart",0);send("touchmove",dy);await new Promise(requestAnimationFrame);
            const result={transform:sheet.style.transform,opacity:bg.style.opacity,drag:sheet.classList.contains("sheet-dragging")};
            send(cancel?"touchcancel":"touchend",dy);
            return result;
          },{dy,cancel});
        }
        await sol.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
        // Allow initial Decklist hydration and the scroll position to settle before recording it.
        await page.waitForTimeout(300);
        await sol.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
        const scroll=await list.evaluate(el=>el.scrollTop);
        await open(sol);
        assert.equal(await sheet.getAttribute("data-sheet-motion"),"notifications");
        const header=sheet.getByRole("heading",{name:"Sol Ring",exact:true});
        await header.waitFor();
        const thumbnail=sheet.locator(".ec-card-quick-heading img");
        assert.equal(await thumbnail.getAttribute("src"),selected.normal);
        assert.equal(await thumbnail.getAttribute("alt"),"");
        assert(await thumbnail.evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
        assert.match(await sheet.locator(".ec-card-quick-identity small").innerText(),new RegExp("#"+selected.cn+" · Foil$"));
        assert.deepEqual(await actions.allTextContents(),["Change printing or finish","Protect card","Remove from deck"]);
        assert.equal(await sheet.getByText(/Test Next|TCGplayer|View card details|Favorite|Binder/).count(),0);
        const geom=await sheet.evaluate(el=>{
          const box=x=>x.getBoundingClientRect().toJSON(),r=box(el),head=box(el.querySelector(".ec-pull-row")),btn=el.querySelector(".ec-sheet-close");
          const rows=Array.from(el.querySelectorAll(".ec-card-quick-action"),button=>{
            const range=document.createRange();range.selectNodeContents(button.lastElementChild);
            return {box:box(button),lines:range.getClientRects().length,color:getComputedStyle(button).color,bg:getComputedStyle(button).backgroundColor};
          });
          return {r,rows,head,close:box(btn),closeBg:getComputedStyle(btn).backgroundColor,closeBorder:getComputedStyle(btn).borderTopWidth,
            radius:getComputedStyle(el).borderTopLeftRadius,tint:getComputedStyle(el,"::before").backgroundColor,
            safe:parseFloat(getComputedStyle(el).paddingBottom),footerRule:getComputedStyle(el.querySelector(".ec-card-quick-danger-zone")).borderTopWidth};
        });
        assert(geom.r.height<275&&geom.r.bottom===height&&geom.r.left>=0&&geom.r.right<=width,JSON.stringify(geom));
        assert(geom.rows.every(row=>row.box.height>=44&&row.box.width>=44&&row.lines===1&&row.bg==="rgba(0, 0, 0, 0)"));
        assert(geom.rows[2].color!==geom.rows[0].color&&geom.footerRule==="1px");
        assert.equal(geom.closeBg,"rgba(25, 28, 31, 0.82)");
        // Transparent browser reset border is visually unboxed.
        assert.equal(geom.closeBorder,"0px");
        assert(geom.close.height>=44&&geom.close.width>=44&&Math.abs(geom.head.left+geom.head.width/2-width/2)<=2);
        assert.equal(geom.radius,"22px");assert.notEqual(geom.tint,"rgba(0, 0, 0, 0)");
        assert.equal(geom.safe,installed?30:8);
        if(process.env.EVERCRAFT_QUICK_SHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_QUICK_SHOTS,(wk?"webkit":"chromium")+"-"+width+".png")});
        assert((await pull(actions.first(),82)).drag===false,"normal finger movement on an action must not pull the sheet");
        const grip=sheet.locator(".ec-pull-row");
        const cancelled=await pull(grip,28,true);
        assert(cancelled.drag);
        if(motion==="reduce")assert(!cancelled.transform&&!cancelled.opacity);
        else assert(cancelled.transform.includes("28px")&&Number(cancelled.opacity)<1);
        await sheet.waitFor();
        if(motion!=="reduce"){
          // Shared real snap-back after a cancelled drag.
          await sheet.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
        }
        await close.focus();
        assert.equal(await close.evaluate(el=>el===document.activeElement),true);
        await page.keyboard.press("Escape");
        await sheet.waitFor({state:"detached"});
        assert.equal(await sol.evaluate(el=>el===document.activeElement),true);
        assert(Math.abs(await list.evaluate(el=>el.scrollTop)-scroll)<=1,"scroll preserved through keyboard open, cancelled pull and Escape: "+JSON.stringify({before:scroll,after:await list.evaluate(el=>el.scrollTop)}));
        await open(sol);
        await pull(grip,84);
        await sheet.waitFor({state:"detached"});
        await open(commander);
        assert.deepEqual(await actions.allTextContents(),["Change commander","Change printing or finish"],"commander cannot be protected or removed");
        await close.tap();await sheet.waitFor({state:"detached"});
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
        assert.equal(await sheet.locator(".ec-card-quick-heading img").getAttribute("src"),selected.normal);
        assert.match(await sheet.locator(".ec-card-quick-identity small").innerText(),new RegExp("#"+selected.cn+" · Non-foil$"));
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
        assert.match(await sheet.locator(".ec-card-quick-identity small").innerText(),new RegExp("#"+selected.cn+" · Foil$"));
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
