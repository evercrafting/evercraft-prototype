const assert=require("node:assert/strict");
const fs=require("node:fs");
const {stripNetworkHints,localDenyProxy}=require("./support/profile-deny-proxy.cjs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const [gandalf]=require("./fixtures/commander-export-printings.json");
const fixture={id:"fixture",name:"Sheet QA deck",kind:"personal",cmd:["gandalf-the-white"],
  cards:{"sol-ring":1,"arcane-signet":1,plains:5},pr:{"sol-ring":{set:"fic",cn:"44",finish:"foil"},"arcane-signet":{set:"sld",cn:"1492",finish:"etched"}},
  visibility:"private",opened:1797266700000,edited:1797266700000,created:1797266700000,
  status:"complete",runs:[],notes:[],newAt:{}};
(async()=>{
 const liveBase=process.env.EVERCRAFT_EXPORT_LIVE;
 const installed=process.env.EVERCRAFT_EXPORT_INSTALLED==="1";
 const allowed=["https://joinevercraft.com/","https://evercrafting.github.io/evercraft-prototype/"];
 if(liveBase)assert(allowed.includes(liveBase),"release evidence is restricted to the two approved public Pages addresses");
 const host=liveBase?{base:liveBase,close:async()=>{}}:await serveHomeScreen(()=>process.cwd(),{
   transform:(name,bytes)=>!installed&&name==="/index.html"?stripNetworkHints(bytes.toString()):bytes
 });
 const deny=liveBase?null:await localDenyProxy();
 const proxy=deny?{...deny.proxy,bypass:"127.0.0.1,localhost"}:!wk&&process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY}:undefined;
 let browser;
 try{
  browser=await(wk?webkit.launch({executablePath:process.env.WEBKIT_BIN,proxy}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,proxy,args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
  for(const [width,motion] of [[320,"reduce"],[390,"no-preference"]]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:installed?"allow":"block",ignoreHTTPSErrors:!!liveBase,reducedMotion:motion});
   const deck=structuredClone(fixture);
   if(width===390)deck.pr["gandalf-the-white"]={id:gandalf.id,set:gandalf.set,cn:gandalf.collector_number,finish:"foil"};
   await useLocalLibrary(ctx,"Deck export QA",{decks:{fixture:deck},...(!liveBase&&{
     shares:{fixture:{token:"local-test-link",deckId:"fixture",revoked:false}}
   })});
   await ctx.route("**/*",route=>{const req=route.request();return req.method()==="GET"&&new URL(req.url()).origin===new URL(host.base).origin&&new URL(req.url()).pathname.startsWith(new URL(host.base).pathname)?route.continue():route.abort()});
   await ctx.addInitScript(installed=>{
    if(installed){Object.defineProperty(navigator,"standalone",{value:true});document.documentElement?.style.setProperty("--sat","28px");}
    window.calls={copy:[],share:[]};
    Object.defineProperty(navigator,"clipboard",{value:{writeText:text=>{
      calls.copy.push(text);
      return new Promise((resolve,reject)=>{window.finishCopy=()=>resolve();window.failCopy=()=>reject(new Error("Denied"));});
    }}});
    Object.defineProperty(navigator,"share",{value:data=>{
      calls.share.push(data);
      return new Promise((resolve,reject)=>{window.finishShare=resolve;window.cancelShare=()=>reject(new DOMException("Canceled","AbortError"));});
    }});
    document.execCommand=()=>false;
   },installed);
   const p=await ctx.newPage();p.setDefaultTimeout(12000);
   const errors=[];p.on("pageerror",e=>errors.push(e.message));
   const trigger=p.locator('[data-dmore="fixture"]').first();
   const options=p.locator(".deck-options-sheet"),exportSheet=p.locator(".deck-export-sheet");
   const live=exportSheet.locator(".deck-export-status"),copy=exportSheet.getByRole("button",{name:"Copy",exact:true}),share=exportSheet.getByRole("button",{name:"Share",exact:true});
   async function open(){await trigger.click();await options.waitFor()}
   async function openWithoutFocus(){
    await trigger.waitFor();
    assert(await trigger.evaluate(el=>{
      document.activeElement?.blur();
      if(el===document.activeElement)return false;
      el.click();
      return true;
    }));
    await options.waitFor();
   }
   async function handoff(){
    await options.evaluate(el=>{
      window.deckScrim=el.previousElementSibling;
      window.deckSheetStates=[];
      new MutationObserver(()=>deckSheetStates.push([document.querySelectorAll("body > .sheet").length,document.querySelectorAll("body > .sheet-bg").length,document.querySelector("#app").inert]))
        .observe(document.body,{childList:true});
    });
    await options.getByRole("button",{name:/^Export decklist/}).click();
    await exportSheet.waitFor();
    assert(await exportSheet.evaluate(el=>el.previousElementSibling===window.deckScrim));
    assert.deepEqual(await p.evaluate(()=>deckSheetStates.at(-1)),[1,1,true]);
    assert.equal(await options.count(),0);
   }
   async function pull(sheet,dy,cancel=false,target=".ec-pull-row"){
    return sheet.locator(target).first().evaluate(async(node,{dy,cancel})=>{
      const r=node.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      const send=(type,point,final)=>{
        const touch={identifier:91,clientX:x,clientY:y+point};
        const e=new Event(type,{bubbles:true,cancelable:true});
        Object.defineProperties(e,{touches:{value:final?[]:[touch]},changedTouches:{value:[touch]}});
        node.dispatchEvent(e);
      };
      send("touchstart",0,false);send("touchmove",dy,false);
      await new Promise(requestAnimationFrame);
      const scrimOpacity=Number(getComputedStyle(node.closest(".sheet").previousElementSibling).opacity);
      send(cancel?"touchcancel":"touchend",dy,true);
      return scrimOpacity;
    },{dy,cancel});
   }
   async function assertExportScrimSpring(){
    if(motion==="reduce")return;
    const duringPull=await pull(exportSheet,35,true);
    assert(duringPull<.92&&duringPull>.65,"The backdrop must fade with a partial Notifications-style pull; observed "+duringPull);
    await p.waitForFunction(()=>{
      const sheet=document.querySelector(".deck-export-sheet");
      const style=sheet&&getComputedStyle(sheet);
      return sheet&&!sheet.classList.contains("sheet-dragging")&&style.transform==="none"&&style.clipPath==="none"&&
        Number(getComputedStyle(sheet.previousElementSibling).opacity)===1;
    });
   }
   await p.goto(host.base+"#/decks",{waitUntil:"domcontentloaded"});
   if(installed){
     await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
     if(!await p.evaluate(()=>navigator.serviceWorker.controller!==null))await p.reload({waitUntil:"domcontentloaded"});
     await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
     const expected=fs.readFileSync("sw.js","utf8").match(/var V='([^']+)'/)[1];
     const actual=await p.evaluate(()=>new Promise((resolve,reject)=>{
       const channel=new MessageChannel(),timer=setTimeout(()=>reject(new Error("no worker version")),7000);
       channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data)};
       navigator.serviceWorker.controller.postMessage({type:"shell-version"},[channel.port2]);
     }));
     assert.equal(actual,expected,"installed worker must be the exact released build");
     await p.evaluate(()=>document.documentElement.style.setProperty("--sat","28px"));
   }
   await openWithoutFocus();
   if(motion!=="reduce"){
    await pull(options,104,false,".dmore .printbtn");
    assert.equal(await options.getAttribute("data-dismissing"),null,"a swipe starting on a menu item must not dismiss the sheet");
    await options.waitFor();
   }
   await handoff();
   await assertExportScrimSpring();
   const text=await exportSheet.getByRole("textbox",{name:"Decklist text"}).inputValue();
   assert.equal(text,[
     "Commander",width===390?"1 Gandalf the White (LTR) 442 *F*":"1 Gandalf the White","","Deck",
     "1 Arcane Signet (SLD) 1492 *E*","5 Plains (MDD) 292","1 Sol Ring (FIC) 44 *F*"
   ].join("\n"));
   assert(await share.evaluate(el=>el.classList.contains("ec-action--primary")&&!el.classList.contains("pri")));
   await share.evaluate(el=>{el.click();el.click()});
   assert.deepEqual(await p.evaluate(()=>calls.share),[{title:"Decklist",text}]);
   await p.evaluate(()=>cancelShare());
   await p.waitForFunction(()=>document.querySelector(".deck-export-status").textContent==="");
   await copy.focus();
   await copy.evaluate(el=>{el.click();el.click()});
   assert.deepEqual(await p.evaluate(()=>calls.copy),[text]);
   assert.equal(await p.locator(".toast.success-toast").count(),0,"no confirmation before clipboard succeeds");
   const [focusBefore,scrollBefore]=await exportSheet.evaluate(sheet=>[
     document.activeElement.dataset.a,sheet.querySelector(".sheet-scroll").scrollTop]);
   await p.evaluate(()=>finishCopy());
   const toast=p.locator("body > .toast.success-toast.ec-notice-compact-success");
   const spoken=exportSheet.locator("[data-export-copy-announcement]");
   await toast.waitFor();
   await p.waitForFunction(()=>document.querySelector("[data-export-copy-announcement]").textContent==="Decklist copied");
   assert.equal(await toast.textContent(),"Decklist copied");
   assert.equal(await toast.evaluate(node=>{
     const title=node.querySelector(".ec-notice-title");
     const range=document.createRange();range.selectNodeContents(title);
     const style=getComputedStyle(node);
     return node.classList.contains("ec-notice-compact-success")&&range.getClientRects().length===1&&
       style.borderTopWidth==="0px"&&style.outlineStyle==="none";
   }),true,"normal-sized short labels use one line and no outline");
   assert.equal(await live.textContent(),"");
   await p.waitForFunction(()=>Number(getComputedStyle(document.querySelector(".toast.ec-notice-compact-success")).opacity)===1);
   const integration=await toast.evaluate(node=>{
     const b=node.getBoundingClientRect(),sheet=document.querySelector(".deck-export-sheet");
     const prior=node.style.pointerEvents;
     node.style.pointerEvents="auto";
     const hit=node.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
     node.style.pointerEvents=prior;
     const style=getComputedStyle(node),actionBox=sheet.querySelector(".deck-export-actions").getBoundingClientRect();
     const dock=document.querySelector("#dock .cap-in")?.getBoundingClientRect();
     const edge=Math.min(actionBox.top,dock?.height>0?dock.top:Infinity);
     return {gap:edge-b.bottom,center:b.left+b.width/2,viewportCenter:visualViewport.offsetLeft+visualViewport.width/2,hit,ink:style.color,
       icon:getComputedStyle(node.querySelector(".ec-notice-icon")).color,
       action:document.activeElement.dataset.a,scroll:sheet.querySelector(".sheet-scroll").scrollTop,
       reduced:style.animationName==="none",animation:style.animationName,pointer:style.pointerEvents,
       visible:node.offsetWidth>0&&b.bottom<=visualViewport.offsetTop+visualViewport.height};
   });
   assert(integration.hit&&integration.visible,JSON.stringify(integration));
   assert(Math.abs(integration.gap-14)<=2&&Math.abs(integration.center-integration.viewportCenter)<=1,JSON.stringify(integration));
   assert.equal(integration.ink,integration.icon);
   assert.notEqual(integration.ink,"rgb(246, 245, 242)");
   assert.equal(integration.pointer,"auto");
   assert.equal(integration.action,focusBefore);
   assert.equal(integration.scroll,scrollBefore);
   assert.equal(integration.reduced,motion==="reduce");
   if(width===320&&!liveBase){
     await toast.evaluate(node=>{
       document.documentElement.style.fontSize="350%";
     });
     assert(await toast.evaluate(node=>{
       const title=node.querySelector(".ec-notice-title"),range=document.createRange();
       range.selectNodeContents(title);
       const b=node.getBoundingClientRect();
       return range.getClientRects().length>1&&b.left>=11&&b.right<=visualViewport.width-11&&
         node.scrollWidth<=node.clientWidth+1;
     }),"accessibility-enlarged text wraps without horizontal overflow");
     await toast.evaluate(()=>document.documentElement.style.removeProperty("font-size"));
   }
   if(motion!=="reduce")assert.equal(integration.animation,"notice-appear");
   // A second completed Copy refreshes one notice and its announcement, never
   // stacks or steals focus. The native/share controls still receive exact bytes.
   await toast.evaluate(el=>{
     window.originalExportNotice=el;
     document.querySelector(".deck-export-sheet [data-a=excopy]").click();
     window.finishCopy();
   });
   await p.waitForFunction(()=>document.querySelector("[data-export-copy-announcement]").textContent==="Decklist copied");
   assert.equal(await toast.count(),1);
   assert(await toast.evaluate(el=>el===window.originalExportNotice));
   assert.deepEqual(await p.evaluate(()=>calls.copy),[text,text]);
   await toast.waitFor({state:"detached",timeout:3600});
   assert.equal(await spoken.textContent(),"");
   await copy.click();
   await p.evaluate(()=>failCopy());
   await p.waitForFunction(()=>document.querySelector(".deck-export-status").textContent==="Select the text and copy it.");
   assert.equal(await exportSheet.locator('textarea').evaluate(x=>x.selectionEnd-x.selectionStart),text.length);
   await pull(exportSheet,35,true);
   await exportSheet.waitFor();
   await pull(exportSheet,104);
   await exportSheet.waitFor({state:"detached"});
   assert(await trigger.evaluate(el=>el===document.activeElement));
   for(let n=0;n<4;n++){
    await open();await handoff();
    if(n%2===0){
     await copy.click();
     await exportSheet.getByRole("button",{name:"Close",exact:true}).click();
     await exportSheet.waitFor({state:"detached"});
     await p.evaluate(()=>finishCopy());
     assert.equal(await p.locator(".toast.success-toast").count(),0);
    }else{
     await p.keyboard.press("Escape");
     await exportSheet.waitFor({state:"detached"});
    }
    assert.equal(await p.locator("body > .sheet-bg").count(),0);
   }
   await p.goto(host.base+"#/home");
   if(await trigger.count()){
     await openWithoutFocus();
     await options.getByRole("button",{name:"Close",exact:true}).click();
     await options.waitFor({state:"detached"});
     assert(await trigger.evaluate(el=>el===document.activeElement),"closing Options restores the exact unfocused Home opener");
     await openWithoutFocus();await handoff();
     await assertExportScrimSpring();
     assert.equal(await exportSheet.locator("#extext").inputValue(),text);
     await exportSheet.getByRole("button",{name:"Close",exact:true}).click();
     await exportSheet.waitFor({state:"detached"});
     assert(await trigger.evaluate(el=>el===document.activeElement),"closing Export restores the exact unfocused Home opener");
   }else throw Error("Home did not render the shared synthetic deck options trigger");
   if(!liveBase){
     await open();
     await options.getByRole("button",{name:/^Share deck/}).click();
     const shared=p.locator("input#shareurl"),copyLink=p.getByRole("button",{name:"Copy link",exact:true});
     await copyLink.waitFor();
     const link=await shared.inputValue();
     assert.equal(link,host.base+"#/s/local-test-link");
     await copyLink.click();
     await p.evaluate(()=>failCopy());
     await p.locator(".toast").getByText("Select the text and copy it.",{exact:true}).waitFor();
     assert.equal(await p.locator(".toast.success-toast").count(),0);
     assert(await shared.evaluate(field=>field.selectionEnd-field.selectionStart===field.value.length));
     await copyLink.click();
     await p.evaluate(()=>finishCopy());
     await p.locator(".toast.ec-notice-compact-success").getByText("Link copied.",{exact:true}).waitFor();
     assert.equal((await p.evaluate(()=>calls.copy)).at(-1),link);
   }
   // WPE reports service-worker-initiated external fetch refusals as page
   // errors on this deny-by-default harness. Ignore only these known feeds.
   const meaningful=errors.filter(e=>!installed||!wk||
     !/^\/?(?:https:\/\/)?(?:api\.scryfall\.com\/cards\/|raw\.githubusercontent\.com\/evercrafting\/evercraft-prototype\/(?:card|product)-data\/).* due to access control checks\.$/.test(e));
   assert.deepEqual(meaningful,[]);
   console.log(wk?"WebKit":"Chromium",width,motion,installed?"worker-controlled installed":"browser tab",host.base,"Home/Library, same backdrop, rapid dismiss, exact foil/etched clipboard and share PASS");
   await ctx.close();
  }
 }finally{if(browser)await browser.close();await host.close();await deny?.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
