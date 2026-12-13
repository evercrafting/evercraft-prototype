const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {useLocalLibrary,serveHomeScreen}=require("./support/local-home-screen.cjs");
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const server=await serveHomeScreen(()=>require("node:path").resolve(__dirname,".."));
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try {
  for(const profile of wk?["iPhone 13"]:["iPhone 13","Pixel 7"]){
   const base=new URL(server.base);
   const context=await browser.newContext({...devices[profile],viewport:{width:320,height:650},serviceWorkers:"block"});
   await useLocalLibrary(context);
   await context.addInitScript(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==="ec5"&&window.testBlockWrites)throw new DOMException("QA only", "QuotaExceededError");
      return write.call(this,key,value);
    };
   });
   await context.route(url=>url.origin!==base.origin,route=>route.abort());
   const page=await context.newPage(),errors=[];
   page.on("pageerror",error=>errors.push(error.message));
   await page.goto(base.href+"#/list/gandalf");
   const basic=page.locator("#g-plains button.open");
   const edit=async()=>{
    await basic.tap();
    const viewer=page.getByRole("dialog",{name:"Card viewer"});
    await viewer.getByRole("button",{name:"Add a copy"}).tap();
    await viewer.getByRole("button",{name:"Close and return"}).tap();
   };
   await edit();
   const note=page.locator(".toast.ec-notice");
   const save=page.locator("#ubsave");
   await page.evaluate(()=>window.testBlockWrites=true);
   await save.tap();
   await note.getByText("Couldn’t save",{exact:true}).waitFor();
   const [box,dock]=await Promise.all([note.boundingBox(),page.locator("#dock").boundingBox()]);
   assert(box.x>=11&&box.x+box.width<=309&&box.y+box.height<dock.y,JSON.stringify({box,dock}));
   await note.evaluate(el=>window.originalToast=el);
   await note.getByRole("button",{name:"Retry",exact:true}).tap();
   assert(await note.evaluate(el=>el===window.originalToast));
   // Keep longer than the former nine-second retry window.
   await page.waitForTimeout(9300);
   assert.equal(await note.getByRole("button",{name:"Retry"}).isVisible(),true);
   const gesture=await note.locator(".ec-notice-title").boundingBox();
   if(!wk){
    const cdp=await context.newCDPSession(page);
    const x=Math.round(gesture.x+8),y=Math.round(gesture.y+6);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y-47}]});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
   }else{
    await note.evaluate(el=>{const target=el.querySelector(".ec-notice-title"),b=target.getBoundingClientRect(),x=b.x+5,y=b.y+3;
      for(const [type,clientY] of [["pointerdown",y],["pointerup",y-48]])target.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,pointerType:"touch",isPrimary:true,button:0,clientX:x,clientY}));
    });
   }
   await note.waitFor({state:"detached",timeout:2000});
   assert.equal(await save.isEnabled(),true,"dismiss never discards unsaved edits");
   await save.press("Enter");
   await note.getByRole("button",{name:"Dismiss notification"}).tap();
   await note.waitFor({state:"detached"});
   await save.press("Enter");
   await page.evaluate(()=>window.testBlockWrites=false);
   await note.getByRole("button",{name:"Retry",exact:true}).tap();
   await note.getByText("Draft saved.",{exact:true}).waitFor();
   assert.equal(await save.isEnabled(),false);
   await note.waitFor({state:"detached",timeout:4500});
   assert.deepEqual(errors,[]);
   console.log(profile,"PASS: scope positioning, dedupe, lasting conflict feedback, swipe, accessible dismissal, Retry and timed success");
   await context.close();
  }
 }finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
