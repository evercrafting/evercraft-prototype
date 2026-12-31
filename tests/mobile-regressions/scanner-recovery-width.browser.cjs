
// Every camera recovery state must fit inside the scanner panel.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {createHash}=require("node:crypto");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
const desktop=process.env.EVERCRAFT_QA_DESKTOP==="1";
const shots=process.env.EC_SCANNER_SHOTS;
const label=process.env.EC_SCANNER_SHOT_LABEL||"after";
const app=fs.readFileSync(process.cwd()+"/app.js","utf8");
const allStates=[...app.matchAll(/showCameraRetry\(session,"([^"]+)","([^"]+)"(?:,(true))?\)/g)]
 .map(m=>({message:m[1],reason:m[2],permission:!!m[3]}));

(async()=>{
 const original=Buffer.from(app);
 const marker="function showCameraRetry(session,message,reason,permissionBlocked=false){";
 assert(app.includes(marker));
 // Only the isolated test server exposes the shared renderer, to cover every recovery message.
 const instrumented=Buffer.from(app.replace(marker,"window.scannerRecoveryQA=(message,reason,permission)=>showCameraRetry(j,message,reason,permission);\n"+marker));
 const digest=b=>createHash("sha256").update(b).digest("hex");
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,body)=>{
  if(name==="/app.js")return instrumented;
  if(name==="/"||name==="/index.html")return Buffer.from(body.toString().replace(digest(original),digest(instrumented)));
  return body;
 }});
 let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:320,height:568},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(ctx,"Scanner recovery width QA");
   await ctx.addInitScript(()=>{
    window.cameraMode="NotAllowedError";window.cameraRequests=0;window.cameraStreams=[];
    const media={
     enumerateDevices:async()=>[{kind:"videoinput",deviceId:"wide",label:"Back Camera"}],
     getUserMedia:async()=>{
      window.cameraRequests++;
      const mode=window.cameraMode;
      if(mode==="null")return null;
      if(mode==="live"||mode==="ended"){
       // Use a controllable media source: Linux WebKit can crash on native canvas capture streams,
       // including on the unchanged application.
       const track=new EventTarget();
       Object.assign(track,{kind:"video",readyState:"live",muted:false,
        getSettings:()=>({deviceId:"wide"}),getCapabilities:()=>({}),
        stop(){this.readyState="ended"}});
       const stream={getTracks:()=>[track],getVideoTracks:()=>[track]};
       window.cameraStreams.push(stream);
       if(mode==="ended")track.stop();
       return stream;
      }
      throw new DOMException("Camera test failure",mode);
     }
    };
    Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:media});
    // Install the video-side fixture once, before the scanner is opened.
    const cameraFrame=document.createElement("canvas");cameraFrame.width=640;cameraFrame.height=480;
    cameraFrame.getContext("2d").fillRect(0,0,640,480);
    const sources=new WeakMap();
    Object.defineProperty(HTMLMediaElement.prototype,"srcObject",{configurable:true,
      get(){return sources.get(this)||null},set(value){sources.set(this,value)}});
    for(const [key,get] of Object.entries({
      videoWidth:function(){return sources.get(this)?640:0},
      videoHeight:function(){return sources.get(this)?480:0},
      readyState:function(){return sources.get(this)?4:0},
      currentTime:function(){return sources.get(this)?performance.now()/1000:0},
      paused:function(){return !sources.get(this)}
    }))Object.defineProperty(key.startsWith("video")?HTMLVideoElement.prototype:HTMLMediaElement.prototype,key,{configurable:true,get});
    HTMLMediaElement.prototype.play=function(){setTimeout(()=>this.dispatchEvent(new Event("playing")),0);return Promise.resolve()};
    HTMLMediaElement.prototype.pause=function(){};
    HTMLVideoElement.prototype.requestVideoFrameCallback=function(fn){return requestAnimationFrame(fn)};
    HTMLVideoElement.prototype.cancelVideoFrameCallback=function(id){cancelAnimationFrame(id)};
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
      return draw.call(this,source instanceof HTMLVideoElement?cameraFrame:source,...args);
    };
    window.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:async()=>({data:{text:"",confidence:0}}),terminate:async()=>{}})};
   });
   await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(15000);
   const press=l=>desktop?l.click():l.tap();
   await page.goto(host.base+"#/utilities");
   await press(page.getByRole("link",{name:"Card Price Scanner",exact:true}));
   const opener=page.getByRole("button",{name:"Open camera",exact:true});
   const modal=page.getByRole("dialog",{name:"Scan a card"});
   const status=modal.locator("#scst");
   const retry=modal.getByRole("button",{name:"Retry camera",exact:true});
   const close=modal.getByRole("button",{name:"Close scanner",exact:true});
   const sizes=[[320,568],[360,780],[375,667],[390,844],[430,932],[1280,900]];
   await page.evaluate(()=>document.fonts.ready);
   const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const setMode=mode=>page.evaluate(mode=>{window.cameraMode=mode},mode);
   const waitStatus=message=>page.waitForFunction(message=>document.querySelector("#scst")?.textContent===message,message);
   const open=async mode=>{
    await setMode(mode);await opener.focus();await page.keyboard.press("Enter");await modal.waitFor();
   };
   const dismiss=async()=>{await press(close);await modal.waitFor({state:"detached"});};

   async function geometry(name,recovery=true){
    for(const [width,height] of sizes){
     await page.setViewportSize({width,height});await settle();
     const g=await modal.evaluate((dialog,recovery)=>{
      const panel=dialog.querySelector(".sc-panel"),p=panel.getBoundingClientRect(),cs=getComputedStyle(panel);
      const left=p.left+panel.clientLeft+parseFloat(cs.paddingLeft);
      const right=p.left+panel.clientLeft+panel.clientWidth-parseFloat(cs.paddingRight);
      const controls=[...panel.querySelectorAll("#scst,#sccand,.scan-permission-help,.scan-permission-help summary,.racts,button,label")]
       .filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=="hidden"&&!e.closest("[hidden]"));
      return {panel:{left,right,top:p.top,bottom:p.bottom,x:p.x,y:p.y,width:p.width},display:getComputedStyle(panel.querySelector(".racts")).display,
       scroll:panel.scrollWidth-panel.clientWidth,scrollLeft:panel.scrollLeft,recovery,
       items:controls.map(e=>{
        const r=e.getBoundingClientRect(),c=getComputedStyle(e),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);
        return {name:e.id||e.className||e.tagName,text:e.textContent.trim(),control:e.matches("button,label,summary"),
         left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,
         clipped:e.scrollWidth>e.clientWidth+1,fontSize:parseFloat(c.fontSize),hit:!!hit&&(hit===e||e.contains(hit))};
       })};
     },recovery);
     if(shots&&name==="permission-blocked"&&[320,390].includes(width)){
      fs.mkdirSync(shots,{recursive:true});
      await page.screenshot({path:shots+"/"+width+"-"+label+".jpg",type:"jpeg",quality:88});
     }
     const detail=JSON.stringify({name,width,height,g});
     assert(g.panel.x>=-1&&g.panel.x+g.panel.width<=width+1,"panel stays in viewport "+detail);
     if(recovery){
      assert(g.scroll<=1&&g.scrollLeft===0,"recovery panel has no horizontal overflow "+detail);
      for(const item of g.items){
       assert(item.left>=g.panel.left-1&&item.right<=g.panel.right+1,"inside panel content "+detail);
       assert(item.top>=g.panel.top-1&&item.bottom<=g.panel.bottom+1&&item.top>=-1&&item.bottom<=height+1,"fully visible vertically "+detail);
       if(item.control){
        assert(item.height>=43.5&&item.width>=43.5,"44px control "+detail);
        assert(!item.clipped&&item.hit,"control text and center are not clipped "+detail);
       }
       assert([13,15,17,20,22,28,34].includes(item.fontSize),"shared type size "+detail);
      }
     }else{
      assert.equal(await modal.evaluate(e=>e.classList.contains("scan-camera-unavailable")),false);
      assert.equal(g.display,"grid","normal scanner retains its action grid");
     }
    }
    await page.setViewportSize({width:320,height:568});await settle();
   }

   const cases=[
    ["NotAllowedError","Camera access was blocked."],
    ["SecurityError","Camera access was blocked."],
    ["NotFoundError","The main back camera isn’t available. Retry or take a photo."],
    ["OverconstrainedError","The main back camera isn’t available. Retry or take a photo."],
    ["AbortError","The camera didn’t start. Retry or take a photo."],
    ["null","The camera was interrupted. Tap Retry camera when you’re back."],
    ["ended","The camera disconnected. Retry or take a photo."],
    ["api","Camera access is unavailable in this browser."]
   ];
   for(const [mode,message] of cases){
    if(mode==="api"){
     await page.evaluate(()=>Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:undefined}));
    }
    await open(mode==="api"?"NotAllowedError":mode);
    await waitStatus(message);
    await geometry(mode==="NotAllowedError"?"permission-blocked":mode);
    if(["NotAllowedError","NotFoundError"].includes(mode)){
      if(await modal.locator(".scan-permission-help").count()){
        const help=modal.locator(".scan-permission-help > summary");
        await press(help);assert(await modal.locator(".scan-permission-help").evaluate(e=>e.open));
        await geometry("open help");
        await press(help);
      }
      const before=await page.evaluate(()=>window.cameraRequests);
      await setMode("NotAllowedError");await press(retry);
      await waitStatus("Camera access was blocked.");
      assert.equal(await page.evaluate(()=>window.cameraRequests),before+1);
    }
    await dismiss();
   }

   // Restore the simulated API after checking the unsupported-browser state.
   await page.reload();await opener.waitFor();
   await open("NotAllowedError");await waitStatus("Camera access was blocked.");
   assert(allStates.length>=10);
   const checked=new Set(cases.map(([,message])=>message));
   for(const state of allStates){
    if(checked.has(state.message))continue;
    checked.add(state.message);
    await page.evaluate(state=>window.scannerRecoveryQA(state.message,state.reason,state.permission),state);
    await waitStatus(state.message);
    await geometry(state.reason);
   }

   await setMode("live");await retry.focus();await page.keyboard.press("Enter");
   await page.locator(".scanv.scan-preview-ready").waitFor();
   assert.equal(await retry.count(),0);
   await geometry("normal scanner",false);
   await page.evaluate(()=>{
    const track=window.cameraStreams.at(-1).getVideoTracks()[0];
    track.stop();track.dispatchEvent(new Event("ended"));
   });
   await waitStatus("The camera disconnected. Retry or take a photo.");
   await geometry("midstream disconnect");

   const upload=modal.locator("label").filter({has:page.getByLabel("Upload a card photo")});
   const chooserPromise=page.waitForEvent("filechooser");
   await press(upload);
   const chooser=await chooserPromise;
   await chooser.setFiles({name:"card.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAKklEQVR4nGNwSQulKWIYtWDUglELRi0YtWDUglELRi0YtWDUglELhooFAPJ4/C5uadz6AAAAAElFTkSuQmCC","base64")});
   await waitStatus("No readable card name. Try a closer photo or search by name.");
   await geometry("uploaded photo unreadable");
   await dismiss();
   assert(await page.evaluate(()=>window.cameraStreams.every(s=>s.getVideoTracks().every(t=>t.readyState==="ended"))));

   // Native photo input and normal-view upload remain available as well.
   await open("live");await page.locator(".scanv.scan-preview-ready").waitFor();
   for(const name of ["Upload a card photo"]){
    const chosen=page.waitForEvent("filechooser");
    await press(modal.locator("label").filter({has:page.getByLabel(name)}));
    await (await chosen).setFiles({name:"card.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAKklEQVR4nGNwSQulKWIYtWDUglELRi0YtWDUglELRi0YtWDUglELhooFAPJ4/C5uadz6AAAAAElFTkSuQmCC","base64")});
    await waitStatus("No readable card name. Try a closer photo or search by name.");
   }
   await dismiss();

   await open("NotAllowedError");await waitStatus("Camera access was blocked.");
   const native=page.waitForEvent("filechooser");
   await press(modal.locator("label").filter({has:page.getByLabel("Take a card photo")}));
   await (await native).setFiles({name:"card.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAKklEQVR4nGNwSQulKWIYtWDUglELRi0YtWDUglELRi0YtWDUglELhooFAPJ4/C5uadz6AAAAAElFTkSuQmCC","base64")});
   await waitStatus("No readable card name. Try a closer photo or search by name.");
   await dismiss();
   assert.deepEqual(errors,[]);
   console.log(engine+": scanner recovery widths, retries, photo uploads and normal camera PASS ("+allStates.length+" recovery messages)");
  }finally{await ctx.close()}
 }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
