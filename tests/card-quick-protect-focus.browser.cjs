const assert=require("node:assert/strict");
const path=require("node:path");
const fs=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const base=process.env.EVERCRAFT_TEST_URL,checkWorker=process.env.EVERCRAFT_QA_INSTALLED_WORKER==="1";
const fixture={id:"protect",kind:"sample",name:"Quick Protect QA",cmd:["gandalf-the-white"],
  cards:{"gandalf-the-white":1,dispatch:1,"sol-ring":1,plains:97},
  pr:{"sol-ring":{id:"1abcafa9-0f27-482f-95a9-24520f0106b8",set:"fic",cn:"359",finish:"foil",lang:"en"}},
  status:"complete",newAt:{},tests:[],runs:[],notes:[],opened:1,created:1,edited:1,target:3};

(async()=>{
  const host=base?{base,close:async()=>{}}:await serveHomeScreen(()=>process.env.EVERCRAFT_QA_ROOT||path.join(__dirname,".."));
  const origin=new URL(host.base).origin;
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const [width,installed] of [[320,true],[390,false]]){
      const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:740},
        reducedMotion:installed?"reduce":"no-preference",serviceWorkers:checkWorker&&installed?"allow":"block",ignoreHTTPSErrors:!!base});
      try{
        await useLocalLibrary(ctx,"Quick Protect QA",{decks:{protect:fixture}});
        await ctx.addInitScript(installed=>{
          if(installed){
            Object.defineProperty(navigator,"standalone",{value:true});
            document.addEventListener("DOMContentLoaded",()=>document.documentElement.style.setProperty("--sab","30px"));
          }
          const set=Storage.prototype.setItem;
          Storage.prototype.setItem=function(key,value){
            if(window.fixtureBlockedProtectWrite&&key==="ec5")throw new DOMException("Test only","QuotaExceededError");
            return set.call(this,key,value);
          };
        },installed);
        await ctx.route(url=>url.origin!==origin,route=>route.abort());
        const page=await ctx.newPage();
        page.setDefaultTimeout(10000);
        await page.goto(host.base+"#/list/protect",{waitUntil:"domcontentloaded"});
        if(checkWorker&&installed){
          await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
          if(!await page.evaluate(()=>!!navigator.serviceWorker.controller))await page.reload();
          await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
          const expected=fs.readFileSync(path.join(__dirname,"../sw.js"),"utf8").match(/var V='([^']+)'/)[1];
          const actual=await page.evaluate(()=>new Promise(resolve=>{
            const channel=new MessageChannel();
            channel.port1.onmessage=event=>resolve(event.data);
            navigator.serviceWorker.controller.postMessage({type:"shell-version"},[channel.port2]);
          }));
          assert.equal(actual,expected);
        }
        const sol=page.locator("#g-sol-ring > button.open"),list=page.locator("#listmain");
        const modal=page.getByRole("dialog",{name:"Sol Ring",exact:true});
        const toast=page.locator(".toast.ec-notice");
        const disk=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.protect);
        const mounted=await list.elementHandle();
        await sol.evaluate(el=>el.scrollIntoView({block:"center"}));
        const position=()=>list.evaluate(el=>el.scrollTop);
        const before=await position();
        async function openKeyboard(){
          await sol.focus();await page.keyboard.press("Shift+F10");await modal.waitFor();
        }
        async function mustReturn(){
          await modal.waitFor({state:"detached"});
          const focus=await page.evaluate(()=>document.activeElement.outerHTML.slice(0,150));
          assert.equal(await sol.evaluate(el=>document.activeElement===el),true,"expected original card focus, received "+focus);
          assert(await mounted.evaluate(node=>node===document.getElementById("listmain")&&!node.closest("[inert]")));
          assert(Math.abs(await position()-before)<=1);
        }
        await openKeyboard();
        await modal.getByRole("button",{name:"Protect card",exact:true}).press("Enter");
        await mustReturn();
        await toast.getByText("Card protected",{exact:true}).waitFor();
        assert.deepEqual((await disk()).protect,["sol-ring"]);

        // A new keyboard command must work from that restored card without
        // rediscovering the focused tile or changing the decklist scroll.
        await page.keyboard.press("Shift+F10");
        await modal.waitFor();
        assert.equal(await modal.getByText("Remove from deck",{exact:true}).count(),0);
        await modal.getByRole("button",{name:"Unprotect card",exact:true}).press("Enter");
        await mustReturn();
        await toast.getByText("Card unprotected",{exact:true}).waitFor();
        assert.deepEqual((await disk()).protect,[]);

        await page.keyboard.press("Shift+F10");await modal.waitFor();
        const action=modal.getByRole("button",{name:"Protect card",exact:true});
        await page.evaluate(()=>window.fixtureBlockedProtectWrite=true);
        await action.press("Enter");
        await toast.getByText("Couldn’t save card protection.",{exact:true}).waitFor();
        assert.equal(await action.evaluate(el=>document.activeElement===el),true,"failed action must not close the menu or move focus");
        assert.equal(await toast.locator(".success-toast").count(),0);
        assert.equal(await toast.evaluate(node=>node.classList.contains("success-toast")),false);
        assert.deepEqual((await disk()).protect,[]);
        await page.keyboard.press("Escape");await mustReturn();
        assert.deepEqual((await disk()).cards,fixture.cards);
        assert.deepEqual((await disk()).pr,fixture.pr);
        console.log((wk?"WebKit":"Chromium"),width,installed?"installed-style":"browser",
          "Protect/Unprotect restore the same focus and scroll; failed saves keep the menu and data; all exact printings intact.");
      }finally{await ctx.close()}
    }
  }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
