const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",base=process.env.EVERCRAFT_TEST_URL;
const fixture={id:"toast",kind:"sample",name:"Toast QA",cmd:["gandalf-the-white"],cards:{
  "gandalf-the-white":1,dispatch:1,plains:98},pr:{},newAt:{},status:"complete",notes:[],tests:[],runs:[],opened:1,created:1,edited:1,target:3};
(async()=>{
  const host=base?{base,close:async()=>{}}:await serveHomeScreen(()=>path.join(__dirname,".."));
  const origin=new URL(host.base).origin;
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const [width,motion,installed] of [[320,"reduce",true],[390,"no-preference",false]]){
      const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:800},
        serviceWorkers:"block",reducedMotion:motion});
      try{
        await useLocalLibrary(ctx,"Toast QA",{decks:{toast:fixture}});
        await ctx.addInitScript(installed=>{
          if(installed){
            Object.defineProperty(navigator,"standalone",{value:true});
            document.addEventListener("DOMContentLoaded",()=>document.documentElement.style.setProperty("--sab","30px"));
          }
          const set=Storage.prototype.setItem;
          Storage.prototype.setItem=function(key,contents){
            if(window.blockToastWrite&&key==="ec5")throw new DOMException("QA fixture","QuotaExceededError");
            return set.call(this,key,contents);
          };
        },installed);
        await ctx.route(url=>url.origin!==origin,route=>route.abort());
        const page=await ctx.newPage(),errors=[];
        page.on("pageerror",error=>errors.push(error.message));
        page.setDefaultTimeout(12000);
        await page.goto(host.base+"#/list/toast");
        if(installed)assert(await page.evaluate(()=>document.documentElement.classList.contains("ios-home-screen")));
        const viewer=page.getByRole("dialog",{name:"Card viewer"}),draft=page.locator("#ub"),undo=draft.locator("#ubundo");
        const toast=page.locator(".toast.ec-notice"),copy=toast.locator(".ec-notice-title");
        const disk=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.toast.cards);
        async function metrics(label,anchor){
          await toast.getByText(label,{exact:true}).waitFor();
          await page.waitForFunction(()=>getComputedStyle(document.querySelector(".toast.ec-notice")).opacity==="1");
          const g=await toast.evaluate((node,selector)=>{
            const s=getComputedStyle(node),b=node.getBoundingClientRect(), icon=node.querySelector(".ec-notice-icon");
            const r=document.createRange();r.selectNodeContents(node.querySelector(".ec-notice-title"));
            const edge=document.querySelector(selector).getBoundingClientRect();
            return {gap:edge.top-b.bottom,left:b.left,right:b.right,center:b.left+b.width/2,
              safe:b.top>=0,lines:r.getClientRects().length,ink:s.color,mark:getComputedStyle(icon).color,
              decorative:icon.getAttribute("aria-hidden"),border:s.borderWidth,background:s.backgroundColor,
              material:getComputedStyle(node,"::before").backgroundColor,animation:s.animationName};
          },anchor);
          assert(Math.abs(g.gap-14)<=1&&Math.abs(g.center-width/2)<=1&&g.left>=11&&g.right<=width-11&&g.safe,JSON.stringify(g));
          assert.equal(g.lines,1);assert.equal(g.ink,"rgb(76, 201, 154)");assert.equal(g.mark,g.ink);
          assert.equal(g.decorative,"true");assert.equal(g.border,"0px");
          assert.equal(g.background,"rgba(0, 0, 0, 0)");assert.notEqual(g.material,g.background);
          assert.equal(g.animation,motion==="reduce"?"none":"notice-appear");
          return g;
        }
        await page.locator("#g-plains button.open").tap();
        await viewer.getByRole("button",{name:"Add a copy"}).tap();
        await viewer.getByRole("button",{name:"Close and return"}).tap();
        await viewer.waitFor({state:"detached"});
        const add=await metrics("Card added","#ub:not([hidden])");
        const optional=toast.getByRole("button",{name:"Undo",exact:true});
        const target=await optional.boundingBox();
        assert(target.width>=44&&target.height>=44);
        await page.locator("#g-dispatch button.open").tap();
        await page.locator(".viewer [data-a=card-quick-open]").click();
        await page.locator(".deck-card-actions").getByRole("button",{name:"Remove from deck",exact:true}).tap();
        await viewer.waitFor({state:"detached"});
        assert.equal(await page.locator("#g-dispatch").count(),0);
        await undo.tap();
        await page.locator("#g-dispatch").waitFor();
        assert.equal((await disk()).dispatch,1);
        assert.equal((await disk()).plains,98,"restoring Dispatch must not save the Plains draft");
        assert.equal(await draft.locator("#ubn").innerText(),"1 unsaved change");
        const dispatch=await metrics("Dispatch restored","#ub:not([hidden])");
        await page.waitForFunction(()=>document.getElementById("success-announcement").textContent==="Dispatch restored");
        if(process.env.EVERCRAFT_SUCCESS_SHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_SUCCESS_SHOTS,(wk?"webkit":"chromium")+"-"+width+".png")});
        if(width===320){
          if(!wk){
            const b=await copy.boundingBox(),cdp=await ctx.newCDPSession(page),x=Math.round(b.x+4),y=Math.round(b.y+4);
            await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
            await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y-46}]});
            await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
          }else await copy.evaluate(node=>{
            const {x,y}=node.getBoundingClientRect();
            for(const [type,dy] of [["pointerdown",3],["pointerup",-43]])node.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,pointerType:"touch",isPrimary:true,button:0,clientX:x+3,clientY:y+dy}));
          });
        }
        await toast.waitFor({state:"detached",timeout:width===320?1200:3300});
        assert.equal(await page.locator("#success-announcement").innerText(),"");
        await page.evaluate(()=>window.blockToastWrite=true);
        await draft.locator("#ubsave").press("Enter");
        await toast.getByText("Couldn’t save",{exact:true}).waitFor();
        assert.equal(await toast.getAttribute("data-notice-tone"),"error");
        assert.equal(await copy.evaluate(node=>getComputedStyle(node).color),"rgb(240, 113, 120)");
        assert.equal(await draft.locator("#ubsave").isEnabled(),true);
        await toast.getByRole("button",{name:"Dismiss notification"}).tap();
        await toast.waitFor({state:"detached"});
        await page.evaluate(()=>window.blockToastWrite=false);
        await undo.tap();
        await draft.waitFor({state:"hidden"});
        const generic=await metrics("Changes undone","#dock .cap-in");
        await page.locator("#g-dispatch button.open").tap();
        await page.locator(".viewer [data-a=card-quick-open]").click();
        await page.locator(".deck-card-actions").getByRole("button",{name:"Remove from deck",exact:true}).tap();
        await viewer.waitFor({state:"detached"});
        await draft.locator("#ubsave").tap();
        await metrics("Draft saved.","#dock .cap-in");
        assert.equal((await disk()).dispatch,undefined);
        if(width===390){
          // Exercise the native-dialog top layer with a synthetic settings
          // announcer, without signing in or touching real account data.
          assert(await page.evaluate(()=>{
            const dialog=document.createElement("dialog");
            dialog.id="notice-native-qa";
            dialog.style.cssText="position:fixed;inset:auto 24px 120px;margin:0;width:calc(100% - 48px);height:250px;overflow:visible";
            dialog.innerHTML='<header>Native test surface</header><footer style="position:absolute;bottom:6px;left:12px"><button autofocus>Native control</button></footer><p class="vh" data-account-setting="status" role="status"></p>';
            document.body.append(dialog);
            dialog.showModal();
            return window.EvercraftSuccessNotice.settingsSaved(dialog.querySelector("[data-account-setting]"));
          }));
          const native=page.locator("#notice-native-qa .toast.ec-notice");
          await native.getByText("Settings saved",{exact:true}).waitFor();
          await page.waitForFunction(()=>getComputedStyle(document.querySelector("#notice-native-qa .toast")).opacity==="1");
          const m=await native.evaluate(n=>{
            const dialog=n.closest("dialog"),b=n.getBoundingClientRect();
            const footer=dialog.querySelector("footer").getBoundingClientRect();
            return {topLayer:dialog.matches(":modal"),fit:b.top>=dialog.getBoundingClientRect().top,
              center:b.left+b.width/2,gap:footer.top-b.bottom,
              hit:n.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)),
              focus:document.activeElement===dialog.querySelector("button")};
          });
          assert(m.topLayer&&m.fit&&m.hit&&m.focus&&Math.abs(m.center-width/2)<=1&&Math.abs(m.gap-14)<=1,JSON.stringify(m));
          await page.locator("#notice-native-qa").evaluate(dialog=>{dialog.close();dialog.remove()});
          await native.waitFor({state:"detached"});
        }
        assert.deepEqual(errors,[]);
        console.log(JSON.stringify({engine:wk?"WebKit":"Chromium",width,installed,add,dispatch,generic}));
      }finally{await ctx.close()}
    }
  }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
