const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const [gandalf]=require("./fixtures/commander-export-printings.json");
const fixture={id:"fixture",name:"Sheet QA deck",kind:"personal",cmd:["gandalf-the-white"],
  cards:{"sol-ring":1,"arcane-signet":1,plains:5},pr:{"sol-ring":{set:"fic",cn:"44",finish:"foil"},"arcane-signet":{set:"sld",cn:"1492",finish:"etched"}},
  visibility:"private",opened:1797266700000,edited:1797266700000,created:1797266700000,
  status:"complete",runs:[],notes:[],newAt:{}};
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
  for(const [width,motion] of [[320,"reduce"],[390,"no-preference"]]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:motion});
   const deck=structuredClone(fixture);
   if(width===390)deck.pr["gandalf-the-white"]={id:gandalf.id,set:gandalf.set,cn:gandalf.collector_number,finish:"foil"};
   await useLocalLibrary(ctx,"Deck export QA",{decks:{fixture:deck}});
   await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
   await ctx.addInitScript(()=>{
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
   });
   const p=await ctx.newPage();p.setDefaultTimeout(12000);
   const errors=[];p.on("pageerror",e=>errors.push(e.message));
   const trigger=p.locator('[data-dmore="fixture"]').first();
   const options=p.locator(".deck-options-sheet"),exportSheet=p.locator(".deck-export-sheet");
   const live=exportSheet.getByRole("status"),copy=exportSheet.getByRole("button",{name:"Copy",exact:true}),share=exportSheet.getByRole("button",{name:"Share",exact:true});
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
   async function pull(sheet,dy,cancel=false){
    await sheet.locator(".ec-pull-row").evaluate(async(node,{dy,cancel})=>{
      const r=node.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      const send=(type,point,final)=>{
        const touch={identifier:91,clientX:x,clientY:y+point};
        const e=new Event(type,{bubbles:true,cancelable:true});
        Object.defineProperties(e,{touches:{value:final?[]:[touch]},changedTouches:{value:[touch]}});
        node.dispatchEvent(e);
      };
      send("touchstart",0,false);send("touchmove",dy,false);
      await new Promise(requestAnimationFrame);
      send(cancel?"touchcancel":"touchend",dy,true);
    },{dy,cancel});
   }
   await p.goto(host.base+"#/decks",{waitUntil:"domcontentloaded"});
   await openWithoutFocus();await handoff();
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
   await p.evaluate(()=>finishCopy());
   await p.waitForFunction(()=>document.querySelector(".deck-export-status").textContent==="Decklist copied");
   assert.equal(await p.locator(".toast.success-toast").count(),0);
   const [statusBox,copyBox]=await Promise.all([live.boundingBox(),copy.boundingBox()]);
   assert(statusBox.y+statusBox.height<=copyBox.y,"inline confirmation must not cover actions");
   assert(await copy.evaluate(el=>el===document.activeElement));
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
     assert.equal(await exportSheet.locator("#extext").inputValue(),text);
     await exportSheet.getByRole("button",{name:"Close",exact:true}).click();
     await exportSheet.waitFor({state:"detached"});
     assert(await trigger.evaluate(el=>el===document.activeElement),"closing Export restores the exact unfocused Home opener");
   }else throw Error("Home did not render the shared synthetic deck options trigger");
   await p.goto(host.base+"#/deck/fixture",{waitUntil:"domcontentloaded"});
   const overviewExport=p.getByRole("button",{name:"Export decklist",exact:true});
   await overviewExport.waitFor();
   await overviewExport.evaluate(el=>{
     document.activeElement?.blur();
     el.click();
   });
   await exportSheet.waitFor();
   assert.equal(await exportSheet.locator("#extext").inputValue(),text);
   assert.equal(await p.locator("body > .sheet-bg").count(),1);
   await exportSheet.getByRole("button",{name:"Close",exact:true}).click();
   await exportSheet.waitFor({state:"detached"});
   assert(await overviewExport.evaluate(el=>el===document.activeElement));
   assert.deepEqual(errors,[]);
   console.log(wk?"WebKit":"Chromium",width,motion,"Home/Library, same backdrop, rapid dismiss, exact foil/etched clipboard and share PASS");
   await ctx.close();
  }
 }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
