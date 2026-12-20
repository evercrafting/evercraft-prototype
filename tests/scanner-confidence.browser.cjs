const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const cards=require("./fixtures/viewer-printings.json");
const ring=cards.find(card=>card.name==="Sol Ring");
const ringImage="https://cards.scryfall.io/qa/sol-ring.webp";
const otherImage="https://cards.scryfall.io/qa/arcane-signet.webp";
ring.image_uris={normal:ringImage,small:ringImage};
const witness={...ring,name:"Eternal Witness",id:"1c4d18a4-5391-47b8-9081-000000000001",oracle_id:"1c4d18a4-5391-47b8-9081-000000000002",type_line:"Creature — Human Shaman",
  mana_cost:"{1}{G}{G}",oracle_text:"When this creature enters, you may return target card from your graveyard to your hand."};
cards.push(witness);
const crypt={...witness,id:"97ee5329-353d-4524-bae9-000000000001",oracle_id:"97ee5329-353d-4524-bae9-000000000002",name:"Crowded Crypt"};
const offer={...ring,id:"97ee5329-353d-4524-bae9-000000000003",oracle_id:"97ee5329-353d-4524-bae9-000000000004",name:"An Offer You Can't Refuse",prices:{}};
const well={...ring,id:"97ee5329-353d-4524-bae9-000000000006",oracle_id:"97ee5329-353d-4524-bae9-000000000007",name:"Well of Lost Dreams",
  set:"ltc",collector_number:"291",prices:{usd:"3.35",usd_foil:"7.10"}};
cards.push(crypt,offer,well);
const token={...ring,id:"97ee5329-353d-4524-bae9-000000000008",oracle_id:null,name:"Cat Soldier",layout:"token",
  set:"tfic",collector_number:"9",type_line:"Token Creature — Cat Soldier",finishes:["nonfoil"],prices:{usd:"0.38"}};
const treasure={...token,id:"97ee5329-353d-4524-bae9-000000000010",name:"Treasure",type_line:"Token Artifact — Treasure"};
const cat={...token,id:"97ee5329-353d-4524-bae9-000000000011",name:"Cat",set:"tdmr",collector_number:"3",prices:{usd:"0.33"}};
const ox={...token,id:"97ee5329-353d-4524-bae9-000000000012",name:"Ox",prices:{usd:"0.41"}};
const unindexedToken={...token,id:"97ee5329-353d-4524-bae9-000000000013",name:"Uncatalogued Test Token"};
cards.push(cat,treasure,ox);
(async()=>{
 const browser=await (process.env.EVERCRAFT_QA_ENGINE==="webkit"
   ?webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT})
   :chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try {
  const c=await browser.newContext({...devices[process.env.EVERCRAFT_SCANNER_PROFILE||"iPhone 13"],serviceWorkers:"block",reducedMotion:"reduce"});
  await c.addInitScript(()=>{
   window.__EC5_LOCAL_DECK_MODE=true;
   localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
   window.EvercraftAccount={localAccess:()=>true};
   localStorage.setItem("ec5",localStorage.getItem("ec5")||JSON.stringify({session:{name:"QA"}}));
   window.scanReads=[];window.scanFrames=0;window.titleReads=0;
   const setTimeoutNative=window.setTimeout;
   window.setTimeout=(callback,delay,...args)=>
     setTimeoutNative(callback,
       window.fastCameraTimeout&&delay===12000||window.fastReaderTimeout&&delay===10000?600:delay,...args);
   const camera={};
   Object.defineProperty(navigator,"mediaDevices",{value:camera});
   camera.enumerateDevices=async()=>window.hideCameraLabels?[{kind:"videoinput",deviceId:"",label:""}]:[
    {kind:"videoinput",deviceId:"virtual",label:"Back Triple Camera"},
    {kind:"videoinput",deviceId:"wide",label:"Back Camera"},
    {kind:"videoinput",deviceId:"macro",label:"Back Ultra Wide Camera"}
   ];
   const requestFrame=HTMLVideoElement.prototype.requestVideoFrameCallback;
   HTMLVideoElement.prototype.requestVideoFrameCallback=function(callback){
    return requestFrame.call(this,(...args)=>{
     if(window.holdPreview)window.releasePreview=()=>callback(...args);
     else callback(...args);
    });
   };
   window.Tesseract={createWorker:async()=>{
    window.readerStarts=(window.readerStarts||0)+1;
    let mode;
    return {
     setParameters:async options=>{mode=options.tessedit_pageseg_mode},
     recognize:async()=>{
      window.scanFrames++;
      if(mode!=="6"){
       window.titleReads++;
       if(window.hangTitleReader)return new Promise(()=>{});
      }
      const next=mode==="6"?window.scanFooter?.shift():window.scanReads.shift()||window.heldScanTitle;
      if(mode==="6"&&window.holdFooter)await new Promise(resolve=>{window.releaseFooter=resolve});
      return {data:next||{text:"",confidence:0}};
     }
    };
   }};
   camera.getUserMedia=async constraints=>{
    window.cameraStarts=(window.cameraStarts||0)+1;
    window.lastCameraConstraints=constraints.video;
    if(window.mainUnavailable&&constraints.video.deviceId?.exact==="wide")
     throw new DOMException("Main sensor unavailable","OverconstrainedError");
    if(window.rejectFacingMode&&constraints.video.facingMode?.exact==="environment"){
      window.facingModeRetried=true;
      throw new DOMException("Exact facing constraint unavailable","OverconstrainedError");
    }
    if(window.denyCamera)throw new DOMException("No access","NotAllowedError");
    if(window.holdCamera)await new Promise(resolve=>{window.releaseCamera=resolve});
    const canvas=document.createElement("canvas");canvas.width=1280;canvas.height=720;
    const ctx=canvas.getContext("2d");
    const update=()=>{
     ctx.fillStyle=window.previewTone||"#333";ctx.fillRect(0,0,canvas.width,canvas.height);
     // Isolate the name-only path from incidental matches against synthetic artwork.
     ctx.fillStyle=window.nameOnlyScanFrame?"#343434":"#fff";
     ctx.fillRect(canvas.width/2-14,canvas.height/2-14,28,28);
     ctx.fillText(String(Date.now()),20,30);
    };
    window.resizeTestCamera=(width,height)=>{canvas.width=width;canvas.height=height;update()};
    update(); const stream=canvas.captureStream(15);window.testTrack=stream.getVideoTracks()[0];
    const deviceId=constraints.video.deviceId?.exact||"virtual";
    window.testTrack.getSettings=()=>({deviceId});
    if(deviceId==="virtual"){
      window.permissionTrack=window.testTrack;
      window.hideCameraLabels=false;
    }else if(window.permissionTrack){
      window.releasedBeforeMain=window.permissionTrack.readyState==="ended";
    }
    Object.defineProperty(window.testTrack,"muted",{get:()=>Boolean(window.testMuted)});
    window.testTrack.getCapabilities=()=>({torch:true});
    window.testTrack.applyConstraints=async constraints=>{window.testTorch=constraints.advanced[0].torch};
    const timer=setInterval(()=>{if(window.testTrack?.readyState==="ended")clearInterval(timer);else update()},50);
    return stream;
   };
  });
  let freshRingPrice="1.48";
  const pricedRing=()=>({...ring,prices:{...ring.prices,usd:freshRingPrice}});
  let releaseCrypt;
  const cryptGate=new Promise(resolve=>{releaseCrypt=resolve});
  let releaseTreasure;
  let treasureSearches=0;
  const treasureGate=new Promise(resolve=>{releaseTreasure=resolve});
  await c.route(u=>u.hostname!=="127.0.0.1",async r=>{
   const u=new URL(r.request().url());
   if(u.hostname==="cards.scryfall.io"&&u.pathname.startsWith("/qa/")&&[ringImage,otherImage].includes(u.href)){
    return r.fulfill({path:"img/"+u.pathname.split("/").pop(),headers:{"access-control-allow-origin":"*","content-type":"image/webp"}});
   }
   if(u.hostname!=="api.scryfall.com")return r.abort();
   if(u.pathname==="/cards/fic/359")return r.fulfill({json:pricedRing()});
   if(u.pathname==="/cards/2x2/421")return r.fulfill({json:{...ring,id:"97ee5329-353d-4524-bae9-000000000014",
     set:"2x2",collector_number:"421",finishes:["nonfoil"],prices:{usd:"4.23"}}});
   if(u.pathname==="/cards/named"){
    const name=u.searchParams.get("exact");
    if(name==="Crowded Crypt")await cryptGate;
    if(name==="Treasure")await treasureGate;
    if(name==="Cat Soldier"&&process.env.EVERCRAFT_SCANNER_BASELINE!=="1")
      return r.fulfill({json:{...token,id:"97ee5329-353d-4524-bae9-000000000009",games:["arena"],prices:{usd:"99"}}});
    return r.fulfill({json:cards.find(x=>x.name===name)||{}});
   }
   if(u.pathname==="/cards/search"){
    const q=u.searchParams.get("q")||"";
    if(q==='!"Treasure" game:paper'){
      treasureSearches++;
      return r.fulfill({json:{data:[treasure]}});
    }
    if(q==='!"Uncatalogued Test Token" game:paper')return r.fulfill({json:{data:[unindexedToken]}});
    if(q==='!"Cat Soldier" game:paper'){
     assert.equal(u.searchParams.get("include_extras"),"true");
     return r.fulfill({json:{data:[token,{...token,prices:{usd:"99"}}]}});
    }
    if(q==="oracleid:"+offer.oracle_id+" game:paper")
     return r.fulfill({json:{data:[offer,{...offer,id:"97ee5329-353d-4524-bae9-000000000005",set:"snc",collector_number:"51",prices:{usd:"1.25"}}]}});
    if(/sol ring/i.test(q))return r.fulfill({json:{data:[pricedRing()]}});
    if(q!=="oracleid:"+ring.oracle_id+" game:paper")return r.fulfill({json:{data:[]}});
    return r.fulfill({json:{data:[pricedRing(),{...ring,id:"97ee5329-353d-4524-bae9-000000000014",
      set:"2x2",collector_number:"421",image_uris:{normal:otherImage,small:otherImage},prices:{usd:"4.23",usd_foil:"8.50"}}]}});
   }
   return r.abort();
  });
  const p=await c.newPage();p.setDefaultTimeout(9000);
  const errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.goto((process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8270/")+"#/scan");
  await p.waitForFunction(()=>window.readerStarts===1);
  assert.equal(await p.evaluate(()=>window.cameraStarts||0),0,"direct scanner entry warms the reader before opening the camera");
  const start=p.getByRole("button",{name:"Open camera"});
  async function scannerActionStyle(button,label){
    const m=await button.evaluate(el=>{
      const r=el.getBoundingClientRect(),s=getComputedStyle(el);
      return {shared:el.classList.contains("ec-action--primary"),bg:s.backgroundColor,fg:s.color,h:r.height,w:r.width,
        left:r.left,right:r.right,viewport:innerWidth};
    });
    console.log(label,JSON.stringify(m));
    if(process.env.EC_SCANNER_ACTION_BASELINE==="1")return;
    assert(m.shared&&m.h>=44&&m.w>=44&&m.left>=0&&m.right<=m.viewport,JSON.stringify(m));
    assert.equal(m.bg,"rgb(36, 41, 46)");
    assert.equal(m.fg,"rgb(243, 239, 231)");
  }
  await scannerActionStyle(start,"Open camera");
  async function verifySavedPriceNotice(announcer){
    const shared=p.locator(".ec-notice.ec-notice-compact-success").filter({hasText:"Price check saved"});
    await shared.waitFor();
    await p.waitForFunction(id=>document.querySelector(id)?.textContent==="Price check saved",announcer);
    assert.equal(await shared.count(),1,"one shared success toast per confirmed save");
    assert.equal(await p.getByText("Saved to recent price checks.",{exact:true}).count(),0,"no duplicate inline success");
    assert.equal(await shared.getAttribute("aria-hidden"),"true","modal-safe success is announced only once");
  }
  async function verifyNamedPriceActions(){
    await p.goto((process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8270/")+"#/scan");
    const scanStartsBeforeSearch=await p.evaluate(()=>window.cameraStarts);
    const savedPriceBeforeSearch=await p.evaluate(()=>JSON.parse(localStorage.ec5).priceChecks);
    await p.getByPlaceholder("Search a card name").fill("Sol Ring");
    await p.locator("#rres").getByRole("button",{name:/Sol Ring/}).first().tap();
    const detail=p.locator(".cd");
    await detail.locator("#cdstrip button").filter({hasText:"2X2 #421"}).tap();
    await detail.getByRole("radio",{name:/^Foil/}).tap();
    const save=detail.getByRole("button",{name:"Save price check",exact:true});
    assert.equal(await save.isEnabled(),true);
    await scannerActionStyle(save,"Save exact price check");
    assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).priceChecks),savedPriceBeforeSearch,
      "choosing an exact printing and finish does not silently save the price check");
    await save.focus();await save.press("Enter");
    await verifySavedPriceNotice("#scan-price-success");
    const history=await p.evaluate(()=>JSON.parse(localStorage.ec5).priceChecks);
    assert.equal(history[0].id,"97ee5329-353d-4524-bae9-000000000014");
    assert.equal(history[0].set,"2x2");
    assert.equal(history[0].cn,"421");
    assert.equal(history[0].finish,"foil");
    const duplicate=history.filter(row=>row.id===history[0].id&&row.finish==="foil");
    assert.equal(duplicate.length,1,"saving the same exact printing and finish does not duplicate it");
    assert.equal(await p.evaluate(()=>window.cameraStarts),scanStartsBeforeSearch,"price search does not start a camera");
  }
  await p.evaluate(()=>window.mainUnavailable=true);
  await start.tap();
  await p.getByText(/main back camera isn’t available/).waitFor();
  assert.equal(await p.evaluate(()=>window.cameraStarts),1,"main camera failure never falls back");
  await p.getByRole("button",{name:"Close scanner"}).tap();
  await p.evaluate(()=>{window.mainUnavailable=false;window.hideCameraLabels=true;window.rejectFacingMode=true});
  await start.tap();
  await p.locator(".scan-preview-ready").waitFor();
  assert.equal(await p.evaluate(()=>window.facingModeRetried),true,"retry the permission probe with an ideal rear-facing constraint");
  assert.equal(await p.evaluate(()=>window.releasedBeforeMain),true,"release the permission stream before opening the main lens");
  assert.deepEqual(await p.evaluate(()=>window.lastCameraConstraints.deviceId),{exact:"wide"});
  await p.getByRole("button",{name:"Close scanner"}).tap();
  const beforeReopen=await p.evaluate(()=>{
   window.hideCameraLabels=true;
   return window.cameraStarts;
  });
  await start.tap();
  await p.locator(".scan-preview-ready").waitFor();
  assert.equal(await p.evaluate(()=>window.cameraStarts),beforeReopen+1,"reopen the verified lens with one request");
  assert.deepEqual(await p.evaluate(()=>window.lastCameraConstraints.deviceId),{exact:"wide"});
  await p.getByRole("button",{name:"Close scanner"}).tap();
  assert.equal(await p.evaluate(()=>window.testTrack.readyState),"ended","closing releases the camera");
  const beforePending=await p.evaluate(()=>{
    window.holdCamera=true;
    window.releaseCamera=null;
    return window.cameraStarts;
  });
  await start.tap();
  await p.waitForFunction(()=>typeof window.releaseCamera==="function");
  await p.getByRole("button",{name:"Close scanner"}).tap();
  await start.tap();
  await p.getByText("Opening camera…",{exact:true}).waitFor();
  await p.evaluate(()=>{
    window.holdCamera=false;
    window.releaseCamera();
  });
  await p.locator(".scan-preview-ready").waitFor();
  assert.equal(await p.evaluate(()=>window.cameraStarts),beforePending+1,"reopening shares the outstanding permission request");
  await p.getByRole("button",{name:"Close scanner"}).tap();
  assert.equal(await p.evaluate(()=>window.testTrack.readyState),"ended");
  await p.evaluate(()=>window.denyCamera=true);
  await start.tap();
  await p.getByText(/Camera access was blocked/).waitFor();
  assert.equal(await p.evaluate(()=>window.cameraStarts),beforePending+2,"denial does not trigger a second request");
  const recovery=p.locator(".scan-camera-unavailable");
  await recovery.getByText("How to allow camera access",{exact:true}).tap();
  await recovery.getByText(/site settings|Website Settings/).waitFor();
  assert.equal(await recovery.getByLabel("Take a card photo").getAttribute("capture"),"environment");
  const bounds=await recovery.locator(".sc-panel").boundingBox();
  assert(bounds.y<p.viewportSize().height/2&&bounds.y+bounds.height>p.viewportSize().height/2);
  await scannerActionStyle(p.getByRole("button",{name:"Retry camera",exact:true}),"Permission retry");
  await recovery.evaluate(el=>el.dataset.retryCheck="same");
  await p.evaluate(()=>{window.denyCamera=false;window.scanReads=[{text:"Sol Ring",confidence:98}]});
  await p.getByRole("button",{name:"Retry camera"}).tap();
  await p.getByRole("button",{name:"Turn light on"}).click();
  assert.equal(await p.locator(".scanv").getAttribute("data-retry-check"),"same");
  await p.waitForFunction(()=>window.testTorch===true);
  await p.getByRole("button",{name:"Turn light off"}).click();
  await p.waitForFunction(()=>window.testTorch===false);
  await p.evaluate(()=>window.testTrack.dispatchEvent(new Event("ended")));
  await p.getByText(/camera disconnected/).waitFor();
  assert.equal(await p.evaluate(()=>window.testTrack.readyState),"ended");
  await p.getByRole("button",{name:"Close scanner"}).tap();
  if(process.env.EC_SCANNER_ACTIONS_ONLY==="1"){await verifyNamedPriceActions();assert.deepEqual(errors,[]);return}
  await p.evaluate(()=>{window.denyCamera=false;window.scanReads=[{text:"Sol Ring",confidence:98}]});
  const framing=()=>p.locator(".sc-surface").evaluate(preview=>{
    const rect=element=>{const {x,y,width,height}=element.getBoundingClientRect();return [x,y,width,height]};
    return {preview:rect(preview),viewport:rect(preview.parentElement),guide:rect(document.getElementById("scguide"))};
  });
  const preview=p.locator(".sc-surface");
  const video=p.locator("#scvid");
  const assertViewport=async()=>{
    const {preview:bounds,width,height}=await preview.evaluate(element=>{
      const {x,y,width,height}=element.getBoundingClientRect();
      return {preview:[x,y,width,height],width:innerWidth,height:innerHeight};
    });
    assert.deepEqual(bounds,[0,0,width,height],"the visible camera surface occupies the entire viewport");
  };
  await p.evaluate(()=>{window.scanReads=[];window.holdPreview=true;window.holdCamera=true});
  await start.tap();
  await p.waitForFunction(()=>window.releaseCamera);
  await assertViewport();
  const beforePermission=await framing();
  const presentation=()=>preview.evaluate(canvas=>({
    surface:getComputedStyle(canvas).visibility,
    guide:getComputedStyle(document.getElementById("scguide")).visibility,
    decoder:getComputedStyle(document.getElementById("scvid")).opacity,
  }));
  assert.deepEqual(await presentation(),{surface:"hidden",guide:"hidden",decoder:"0"});
  // Recreate the phone's native preview being placed in an undersized box.
  await video.evaluate(element=>{
    Object.assign(element.style,{top:"20%",left:"16%",width:"68%",height:"55%"});
    Object.defineProperty(element,"readyState",{configurable:true,get:()=>1});
  });
  await p.evaluate(()=>{window.holdCamera=false;window.releaseCamera()});
  await p.waitForFunction(()=>window.releasePreview);
  assert.equal(await p.evaluate(()=>window.lastCameraConstraints.height),undefined);
  assert.deepEqual(await p.evaluate(()=>window.lastCameraConstraints.deviceId),{exact:"wide"});
  const fittedBeforeReveal=await framing();
  assert.deepEqual(await presentation(),{surface:"hidden",guide:"hidden",decoder:"0"});
  assert.deepEqual(fittedBeforeReveal,beforePermission,"permission grant must not resize the preview");
  await video.evaluate(element=>{delete element.readyState;window.holdPreview=false;window.releasePreview()});
  await p.locator(".scan-preview-ready").waitFor();
  assert.deepEqual(await framing(),fittedBeforeReveal,"first frame keeps the full preview and guide geometry");
  assert.deepEqual(fittedBeforeReveal.preview,fittedBeforeReveal.viewport);
  assert.deepEqual(await presentation(),{surface:"visible",guide:"visible",decoder:"0"});
  async function assertFullPreview(){
    const {corners,center}=await preview.evaluate(canvas=>{
      const context=canvas.getContext("2d");
      const points=[[2,2],[canvas.width-3,2],[2,canvas.height-3],[canvas.width-3,canvas.height-3]];
      return {
        corners:points.map(([x,y])=>context.getImageData(x,y,1,1).data[0]),
        center:context.getImageData(Math.floor(canvas.width/2),Math.floor(canvas.height/2),1,1).data[0],
      };
    });
    assert.ok(corners.every(value=>value>32&&value<80),"the rendered camera image reaches all four viewport corners");
    assert.ok(center>210,"camera crop stays centered");
  }
  await assertFullPreview();
  await p.evaluate(()=>window.resizeTestCamera(720,1280));
  await p.waitForFunction(()=>document.querySelector("#scvid").videoWidth===720);
  await p.locator("#scvid").evaluate(video=>new Promise(resolve=>video.requestVideoFrameCallback(()=>resolve())));
  await assertFullPreview();
  assert.deepEqual(await framing(),fittedBeforeReveal,"changing source aspect ratio must not resize or move the preview");
  const startupFrame=await framing();
  const price=p.locator(".scan-price-result");
  const cameraStarts=await p.evaluate(()=>window.cameraStarts);
  await p.evaluate(()=>window.scanReads=[{text:"Sol Rinq",confidence:71},{text:"Sol Rinq",confidence:71}]);
  await p.waitForFunction(()=>window.scanReads.length===0);
  assert.equal(await p.getByText("Check these matches").count(),0,"the live camera must keep reading without asking");
  assert.equal(await price.count(),0,"a fuzzy read cannot attach a price automatically");
  assert.deepEqual(await framing(),startupFrame);
  await p.evaluate(()=>window.scanReads=[{text:"Crowded Crypt",confidence:68}]);
  await p.waitForFunction(()=>window.scanReads.length===0);
  assert.equal(await p.getByText("Confirm the card",{exact:true}).count(),0);
  assert.equal(await price.count(),0,"one lower-confidence title must wait for another read");
  await p.evaluate(()=>{
    window.scanReads=[{text:"Sol Ring",confidence:98}];
    window.scanFooter=[{text:"U 0359\nFIC • EN",confidence:98}];
  });
  await p.getByText("Estimated price · finish may vary",{exact:true}).waitFor();
  assert.match(await price.innerText(),/Sol Ring[\s\S]*FIC #359/);
  await price.getByText("$1.48",{exact:true}).waitFor();
  assert.match(await price.innerText(),/FIC #359 · Non-foil/);
  assert.equal(await p.getByRole("button",{name:"Save price check"}).count(),0,"a displayed finish price does not select the finish");
  await p.getByRole("button",{name:"View finishes"}).tap();
  await p.getByRole("button",{name:"Non-foil · $1.48",exact:true}).tap();
  await price.getByText("$1.48",{exact:true}).waitFor();
  assert.deepEqual(await framing(),startupFrame,"repricing must not recrop the preview");
  await p.getByRole("button",{name:"Change printing"}).tap();
  await p.getByRole("button",{name:"Foil · $8.50",exact:true}).waitFor();
  await p.getByRole("button",{name:"Foil · $8.50",exact:true}).tap();
  assert.match(await price.innerText(),/2X2 #421 · Foil[\s\S]*\$8\.50/);
  const priceBeforeSave=await p.evaluate(()=>JSON.parse(localStorage.ec5).priceChecks);
  const savePrice=p.getByRole("button",{name:"Save price check"});
  // Fail the critical persistence call only; an existing saved price check and
  // the selected scan finish must remain intact after the unsuccessful attempt.
  await p.evaluate(()=>{
    const original=Storage.prototype.setItem;
    window.restorePriceSave=()=>{Storage.prototype.setItem=original};
    Storage.prototype.setItem=function(key,value){
      if(key==="ec5")throw new DOMException("Synthetic local quota failure","QuotaExceededError");
      return original.call(this,key,value);
    };
  });
  await savePrice.tap();
  await p.getByText("Price check couldn’t be saved.",{exact:true}).waitFor();
  assert.equal(await p.locator(".ec-notice.ec-notice-compact-success").count(),0);
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).priceChecks),priceBeforeSave);
  await p.evaluate(()=>window.restorePriceSave());
  await savePrice.tap();
  await verifySavedPriceNotice("#sc-price-success");
  assert.equal(await p.getByText("Price check couldn’t be saved.",{exact:true}).count(),0);
  const scannedPrice=await p.evaluate(()=>JSON.parse(localStorage.ec5).priceChecks[0]);
  assert.deepEqual([scannedPrice.set,scannedPrice.cn,scannedPrice.finish],["2x2","421","foil"]);
  if(process.env.EC_SCANNER_NOTICE_ONLY==="1"){
    await p.getByRole("button",{name:"Close scanner"}).tap();
    assert.equal(await p.evaluate(()=>window.testTrack.readyState),"ended");
    await verifyNamedPriceActions();
    assert.deepEqual(errors,[]);
    return;
  }
  await p.evaluate(()=>window.scanReads=[{text:"Eternal Witness",confidence:98},{text:"Eternal Witness",confidence:97}]);
  await p.getByText("Eternal Witness",{exact:true}).waitFor();
  await p.getByText("Estimated price · edition may vary",{exact:true}).waitFor();
  await price.getByText("$1.48",{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>window.cameraStarts),cameraStarts,"successive cards use the same camera stream");
  assert.equal(await p.evaluate(()=>window.testTrack.readyState),"live");
  assert.equal(await p.getByRole("button",{name:"Save price check"}).count(),0);
  const cryptResult=price.getByText("Crowded Crypt",{exact:true});
  const offerResult=price.getByText(offer.name,{exact:true});
  await p.evaluate(()=>{
    window.holdFooter=true;
    window.scanReads=[{text:"Crowded Crypt",confidence:98}];
  });
  await cryptResult.waitFor();
  await p.waitForFunction(()=>typeof window.releaseFooter==="function");
  await p.evaluate(text=>window.scanReads=[{text,confidence:96}],offer.name);
  await offerResult.waitFor({timeout:3000});
  await price.getByText("$1.25",{exact:true}).waitFor();
  await p.getByText("Estimated price · edition may vary",{exact:true}).waitFor();
  await p.evaluate(()=>{
    window.holdFooter=false;
    window.releaseFooter();
  });
  await p.evaluate(()=>window.scanReads=[{text:"Crowded Crypt",confidence:73}]);
  await p.waitForFunction(()=>window.scanReads.length===0);
  await offerResult.waitFor();
  assert.equal(await cryptResult.count(),0,"one moderate read must not overwrite the current price");
  await p.evaluate(()=>window.scanReads=[
    {text:"Crowded Crypl",confidence:74},{text:"",confidence:0},{text:"Crowded Crypt",confidence:75}
  ]);
  await cryptResult.waitFor();
  await p.evaluate(text=>window.scanReads=[{text,confidence:98}],offer.name);
  await offerResult.waitFor();
  await p.evaluate(()=>window.scanReads=[{text:"Sol Ring",confidence:98}]);
  await price.getByText("Sol Ring",{exact:true}).waitFor();
  releaseCrypt();
  await p.getByText("Estimated price · edition may vary",{exact:true}).waitFor();
  assert.match(await price.innerText(),/Sol Ring/);
  assert.equal(await p.evaluate(()=>window.cameraStarts),cameraStarts);
  assert.equal(await p.getByRole("button",{name:"Scan next",exact:true}).count(),0);
  await p.evaluate(()=>{
    window.seenScanTitles=[];
    new MutationObserver(()=>{
      const title=document.querySelector(".scan-price-result b")?.textContent;
      if(title)window.seenScanTitles.push(title);
    }).observe(document.querySelector("#sccand"),{childList:true,subtree:true});
    window.scanReads=[{text:"Cat",confidence:98},{text:"Cat Soldier",confidence:97}];
  });
  await price.getByText("Cat Soldier",{exact:true}).waitFor();
  await price.getByText("$0.38",{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>window.seenScanTitles.includes("Cat")),false,"one clipped word never replaces the last card");
  assert.equal(await p.evaluate(()=>window.cameraStarts),cameraStarts,"tokens use the same camera stream");
  await p.getByRole("button",{name:"View printings"}).tap();
  await p.getByText("Non-foil · $0.38",{exact:true}).waitFor();
  assert.equal(await p.locator('[data-id="97ee5329-353d-4524-bae9-000000000008"]').count(),1,"only one exact paper token row");
  assert.equal(await p.locator('[data-id="97ee5329-353d-4524-bae9-000000000009"]').count(),0);
  await p.getByRole("button",{name:"Back to price"}).tap();
  await p.evaluate(()=>window.scanReads=[{text:"Cat",confidence:98},{text:"Cat",confidence:97}]);
  await price.getByText("Cat",{exact:true}).waitFor();
  await price.getByText("$0.33",{exact:true}).waitFor();
  await p.evaluate(()=>window.scanReads=[{text:"Cat Soldier",confidence:97}]);
  await price.getByText("Cat Soldier",{exact:true}).waitFor();
  assert.equal(await p.getByText("Confirm the card",{exact:true}).count(),0,"short and long token titles swap without a confirmation");
  await p.getByRole("button",{name:"Read again",exact:true}).tap();
  await price.waitFor({state:"detached"});
  assert.equal(await p.evaluate(()=>window.cameraStarts),cameraStarts,"the optional reset keeps the current camera stream");
  await p.evaluate(()=>window.scanReads=[{text:"Cat Soldier",confidence:97}]);
  await price.getByText("Cat Soldier",{exact:true}).waitFor();
  await p.evaluate(()=>window.scanReads=[{text:"Well of Lost Dream",confidence:93}]);
  await p.waitForFunction(()=>window.scanReads.length===0);
  assert.equal(await price.getByText("Well of Lost Dreams",{exact:true}).count(),0,"one near-match cannot replace the price");
  await p.evaluate(()=>window.scanReads=[{text:"Well of Lost Dream",confidence:93},{text:"Well of Lost Dream",confidence:92}]);
  await price.getByText("Well of Lost Dreams",{exact:true}).waitFor();
  await p.getByText("Possible card match · estimated price",{exact:true}).waitFor();
  assert.equal(await p.getByRole("button",{name:"Save price check"}).count(),0);
  await p.evaluate(()=>window.scanReads=[{text:"Well of Lost Dreams",confidence:98}]);
  await p.getByText("Estimated price · edition may vary",{exact:true}).waitFor();
  await p.evaluate(()=>{
    window.heldScanTitle={text:"Sol Ring",confidence:98};
    window.scanFooter=[{text:"U 0359\nFIC • EN",confidence:98}];
  });
  await p.getByText("Estimated price · finish may vary",{exact:true}).waitFor();
  assert.match(await price.innerText(),/FIC #359/);
  await p.evaluate(()=>{
    window.scanFooter=[{text:"U 0421\n2X2 • EN",confidence:98}];
  });
  await p.waitForFunction(()=>window.scanFooter.length===0);
  assert.match(await price.innerText(),/FIC #359/,"one alternate footer cannot replace the current edition");
  await p.evaluate(()=>window.scanFooter=[{text:"U 0421\n2X2 • EN",confidence:98}]);
  await price.getByText("$4.23",{exact:true}).waitFor();
  assert.match(await price.innerText(),/2X2 #421/);
  await p.evaluate(()=>{window.heldScanTitle=null;window.scanReads=[{text:"Treasure",confidence:98}]});
  await price.getByText("Treasure",{exact:true}).waitFor();
  assert.equal(treasureSearches,0,"an indexed token can appear before any catalog response or second OCR result");
  releaseTreasure();
  await price.getByText("$0.38",{exact:true}).waitFor();
  await p.evaluate(()=>window.scanReads=[{text:"Ox",confidence:98}]);
  await p.waitForFunction(()=>window.scanReads.length===0);
  assert.equal(await price.getByText("Ox",{exact:true}).count(),0,"a first short title is still provisional");
  await p.evaluate(()=>{window.heldScanTitle={text:"Ox",confidence:98}});
  await price.getByText("Ox",{exact:true}).waitFor();
  await price.getByText("$0.41",{exact:true}).waitFor();
  await p.evaluate(()=>{window.heldScanTitle={text:"Uncatalogued Test Token",confidence:98}});
  await price.getByText("Uncatalogued Test Token",{exact:true}).waitFor();
  await p.evaluate(()=>{window.heldScanTitle=null});
  assert.equal(await p.evaluate(()=>window.cameraStarts),cameraStarts);
  await p.getByRole("button",{name:"Close scanner"}).tap();
  assert.equal(await p.evaluate(()=>window.testTrack.readyState),"ended");
  assert.deepEqual(errors,[]);
  await p.evaluate(()=>{window.holdPreview=true;window.releasePreview=null});
  await start.tap();
  await p.locator(".scan-preview-ready").waitFor();
  await assertFullPreview();
  await p.evaluate(()=>{window.previewTone="#975757"});
  await p.waitForFunction(()=>{
    const surface=document.querySelector(".sc-surface");
    return surface.getContext("2d").getImageData(2,2,1,1).data[0]>120;
  });
  const cameraBeforeMute=await p.evaluate(()=>window.cameraStarts);
  const readsBeforeMute=await p.evaluate(()=>{
    window.testMuted=true;
    window.testTrack.dispatchEvent(new Event("mute"));
    window.scanReads=[{text:"Sol Ring",confidence:98}];
    return window.titleReads;
  });
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(()=>window.titleReads),readsBeforeMute,"paused track stops title OCR");
  await p.evaluate(()=>{
    window.holdFooter=true;
    window.releaseFooter=null;
    window.scanFooter=[{text:"U 0359\nFIC • EN",confidence:98}];
    window.testMuted=false;
    window.testTrack.dispatchEvent(new Event("unmute"));
  });
  await p.locator(".scan-price-result").getByText("Sol Ring",{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>window.cameraStarts),cameraBeforeMute,"temporary interruption resumes on the same stream");
  await p.waitForFunction(()=>typeof window.releaseFooter==="function");
  await p.evaluate(()=>{
    window.testMuted=true;
    window.testTrack.dispatchEvent(new Event("mute"));
    window.holdFooter=false;
    window.releaseFooter();
  });
  await p.waitForTimeout(950);
  const pausedPrice=await p.locator("#scst").innerText();
  await p.waitForTimeout(4700);
  const pausedTrack=await p.evaluate(()=>window.testTrack.readyState);
  console.log(JSON.stringify({pausedPrice,pausedTrack}));
  if(process.env.EVERCRAFT_SCANNER_BASELINE==="1")return;
  assert.equal(pausedPrice,"Estimated price · edition may vary","a footer from before mute cannot confirm an edition");
  assert.equal(pausedTrack,"live","a muted stream is not a failed preview");
  await p.evaluate(()=>{
    window.testMuted=false;
    window.scanReads=[{text:"Eternal Witness",confidence:98}];
    window.testTrack.dispatchEvent(new Event("unmute"));
  });
  await price.getByText("Eternal Witness",{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>window.cameraStarts),cameraBeforeMute,"a longer interruption keeps the verified stream");
  await p.getByRole("button",{name:"Close scanner"}).focus();
  await p.keyboard.press("Escape");
  assert.equal(await p.evaluate(()=>window.testTrack.readyState),"ended");
  await p.evaluate(()=>{window.holdPreview=false;window.releasePreview?.();window.releasePreview=null;window.previewTone=null});
  await p.locator(".scanv").waitFor({state:"detached"});
  await p.evaluate(()=>{window.holdCamera=true;window.releaseCamera=null;window.fastCameraTimeout=true});
  await start.focus();
  await start.press("Enter");
  await p.waitForFunction(()=>window.releaseCamera);
  await p.getByText(/camera hasn’t responded/).waitFor();
  await p.evaluate(()=>{
    window.beforeLateTrack=window.testTrack;
    window.releaseCamera();
  });
  await p.waitForFunction(()=>window.testTrack!==window.beforeLateTrack&&window.testTrack?.readyState==="ended");
  await p.getByRole("button",{name:"Close scanner"}).focus();
  await p.keyboard.press("Escape");
  assert.equal(await start.evaluate(button=>button===document.activeElement),true);
  await p.evaluate(()=>{window.fastCameraTimeout=false;window.holdCamera=false;window.hangTitleReader=true;window.fastReaderTimeout=true});
  const beforeReaderHang=await p.evaluate(()=>window.readerStarts);
  await start.tap();
  await p.getByText(/card reader stopped responding/).waitFor();
  assert.equal(await p.evaluate(()=>window.testTrack.readyState),"ended");
  await p.evaluate(()=>{window.hangTitleReader=false;window.fastReaderTimeout=false;window.scanReads=[{text:"Sol Ring",confidence:98}]});
  await p.getByRole("button",{name:"Retry camera"}).tap();
  await p.locator(".scan-price-result").getByText("Sol Ring",{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>window.readerStarts),beforeReaderHang+1);
  await p.getByRole("button",{name:"Close scanner"}).tap();
  await p.goto((process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8270/")+"#/tools/ask");
  await p.evaluate(()=>{window.nameOnlyScanFrame=true;window.scanReads=[{text:"Sol Ring",confidence:98}]});
  await p.getByRole("button",{name:"Scan Card",exact:true}).tap();
  await assertViewport();
  await p.getByRole("dialog",{name:"Scan a card"}).getByRole("button",{name:"Sol Ring",exact:true}).waitFor();
  assert.equal(await p.locator(".rchip").count(),0);
  await p.getByRole("button",{name:"Sol Ring",exact:true}).tap();
  await p.getByRole("button",{name:"Use card name only",exact:true}).tap();
  await p.getByText("Sol Ring attached to the question.").waitFor();
  assert.equal(await p.locator(".rchip").count(),1);
  await p.getByRole("button",{name:"Close scanner"}).tap();
  await p.locator("#rqq").fill("How does ascend work?");
  await p.locator('[data-a="rask"]').tap();
  await p.getByText(/702\.131/).first().waitFor();
  await p.goto((process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8270/")+"#/tools/stack");
  await p.evaluate(()=>{window.nameOnlyScanFrame=true;window.scanReads=[{text:"Eternal Witness",confidence:98}]});
  await p.getByRole("button",{name:"Scan to the stack"}).tap();
  await assertViewport();
  await p.getByRole("dialog",{name:"Scan a card"}).getByRole("button",{name:"Eternal Witness",exact:true}).waitFor();
  assert.equal(await p.locator("ol.stkl>li").count(),0);
  await p.getByRole("button",{name:"Eternal Witness",exact:true}).tap();
  await p.getByRole("button",{name:"Use card name only",exact:true}).tap();
  await p.getByText("Eternal Witness added to the stack.").waitFor();
  assert.match(await p.locator(".next").innerText(),/Eternal Witness is next to check: spell/);
  for(const name of ["Sol Ring","Arcane Signet"]){
    await p.evaluate(text=>window.scanReads=[{text,confidence:98}],name);
    await p.getByRole("dialog",{name:"Scan a card"}).getByRole("button",{name,exact:true}).tap();
    await p.getByRole("button",{name:"Use card name only",exact:true}).tap();
    await p.getByText(name+" added to the stack.").waitFor();
  }
  await p.getByRole("button",{name:"Close scanner"}).tap();
  assert.equal(await p.locator("ol.stkl>li").count(),3);
  assert.match(await p.locator(".next").innerText(),/Arcane Signet is next to check/);
  await p.locator('[data-a="stkres"]').tap();
  assert.ok(await p.locator('[data-a="stkres"]').isDisabled());
  await p.getByRole("button",{name:"Continue to priority"}).tap();
  assert.match(await p.locator(".next").innerText(),/Sol Ring is next to check/);
  await p.locator('[data-a="stkres"]').tap();
  await p.getByRole("button",{name:"Continue to priority"}).tap();
  assert.match(await p.locator(".next").innerText(),/Eternal Witness is next to check/);
  await p.getByRole("button",{name:"Scan to the stack"}).tap();
  for(let i=0;i<2;i++){
    if(i)await p.getByRole("button",{name:"Scan another card"}).tap();
    await p.evaluate(()=>window.scanReads=[{text:"Eternal Witness",confidence:98}]);
    await p.getByRole("dialog",{name:"Scan a card"}).getByRole("button",{name:"Eternal Witness",exact:true}).tap();
    await p.getByRole("button",{name:"Use card name only",exact:true}).tap();
    await p.getByText("Eternal Witness added to the stack.").waitFor();
  }
  await p.getByRole("button",{name:"Close scanner"}).tap();
  await p.locator("#stkap").selectOption("Opponent 2");
  for(const [index,controller] of ["You","Opponent 1","Opponent 2"].entries()){
    const row=p.locator("ol.stkl>li").nth(index);
    assert.ok(await row.locator("[data-stktg]").isDisabled());
    await row.locator("[data-stkab]").selectOption("0");
    await row.locator("[data-stkctrl]").selectOption(controller);
    await row.locator("[data-stktg]").check();
    await row.locator("[data-stkgroup]").selectOption("ordinary");
  }
  const top=p.locator("ol.stkl>li").first();
  await top.locator("[data-stkab]").selectOption("spell");
  assert.equal(await p.locator("[data-stktg]:checked").count(),2);
  await top.locator("[data-stkab]").selectOption("0");
  await top.locator("[data-stktg]").check();
  await top.locator("[data-stkgroup]").selectOption("ordinary");
  assert.match(await p.locator(".ords").innerText(),/Opponent 2 puts 1 on the stack, then You puts 1 on the stack, then Opponent 1 puts 1 on the stack/);
  await p.getByRole("button",{name:"Use",exact:true}).tap();
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem("ec5")).stack.items.map(item=>item.ctrl)),["Opponent 2","You","Opponent 1"]);
  await p.goto((process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8270/")+"#/scan");
  await p.evaluate(()=>window.scanReads=[{text:"Sol Ring",confidence:98,lines:[{text:"Sol Ring",bbox:{x0:10,y0:10,x1:120,y1:30}},{text:"Artifact",bbox:{x0:10,y0:90,x1:95,y1:107}}]}]);
  await p.evaluate(()=>{window.nameOnlyScanFrame=false});
  freshRingPrice="1.79";
  await p.evaluate(()=>window.scanFooter=[{text:"U 0359\nFIC • EN",confidence:98}]);
  await p.locator("#rup").setInputFiles("img/sol-ring.webp");
  await p.getByText("Estimated price · finish may vary",{exact:true}).waitFor();
  assert.match(await p.locator(".scan-price-result").innerText(),/FIC #359 · Non-foil[\s\S]*\$1\.79/);
  await p.getByRole("button",{name:"View finishes"}).tap();
  await p.getByRole("button",{name:"Non-foil · $1.79",exact:true}).tap();
  await p.locator(".scan-price-result").getByText("$1.79",{exact:true}).waitFor();
  await p.getByRole("button",{name:"Close scanner"}).tap();
  await p.evaluate(()=>window.scanReads=[{text:"Cat Soldier",confidence:97},{text:"Cat Soldier",confidence:96}]);
  await p.locator("#rup").setInputFiles("img/sol-ring.webp");
  await p.locator(".scan-price-result").getByText("Cat Soldier",{exact:true}).waitFor();
  await p.locator(".scan-price-result").getByText("$0.38",{exact:true}).waitFor();
  await p.getByRole("button",{name:"Close scanner"}).tap();
  await p.goto((process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8270/")+"#/tools/ask");
  await p.getByRole("button",{name:"Scan Card",exact:true}).tap();
  await p.locator("#scvid").evaluate(video=>new Promise(resolve=>{
    if(video.srcObject)return resolve();
    video.addEventListener("loadedmetadata",resolve,{once:true});
  }));
  await p.evaluate(()=>location.hash="#/tools/stack");
  await p.getByRole("dialog",{name:"Scan a card"}).waitFor({state:"detached"});
  assert.equal(await p.evaluate(()=>window.testTrack.readyState),"ended");
  assert.deepEqual(errors,[]);
  await p.goto((process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8270/")+"#/decks");
  await p.getByRole("button",{name:"New Deck",exact:true}).tap();
  await p.getByRole("button",{name:/Build from scratch/}).tap();
  const builder=p.getByRole("dialog",{name:"Build from scratch"});
  await builder.getByRole("searchbox").fill("Gandalf");
  await builder.getByRole("button",{name:/Gandalf the White/}).tap();
  await builder.getByRole("button",{name:"Create deck"}).tap();
  await p.getByRole("button",{name:"Decklist options",exact:true}).tap();
    await p.getByRole("button",{name:"Advanced Search",exact:true}).tap();
  const adder=p.getByRole("dialog",{name:"Add cards"});
  const initialCount=await adder.locator("#adcount").innerText();
  await p.evaluate(()=>{window.denyCamera=true;window.scanReads=[{text:"Sol Ring",confidence:98,lines:[
    {text:"Sol Ring",bbox:{x0:10,y0:10,x1:140,y1:30}},
    {text:"Artifact",bbox:{x0:10,y0:90,x1:180,y1:107}}
  ]}]});
  await adder.getByRole("button",{name:"Scan into this deck"}).tap();
  await assertViewport();
  await p.getByText(/Camera access was blocked/).waitFor();
  const overlay=p.getByRole("dialog",{name:"Scan a card"});
  const cameraPhoto=overlay.getByLabel("Take a card photo");
  const savedScanReads=await p.evaluate(()=>{
    const reads=window.scanReads;
    window.scanReads=[{text:"Cat Soldier",confidence:98}];
    return reads;
  });
  await cameraPhoto.setInputFiles("img/sol-ring.webp");
  await overlay.getByText("Tokens can only be scanned in Price Scanner.",{exact:true}).waitFor();
  assert.equal(await adder.locator("#adcount").innerText(),initialCount);
  await p.evaluate(reads=>{window.scanReads=reads},savedScanReads);
  await cameraPhoto.setInputFiles("img/sol-ring.webp");
  await overlay.getByRole("button",{name:"Sol Ring",exact:true}).waitFor();
  assert.equal(await adder.locator("#adcount").innerText(),initialCount);
  await overlay.getByRole("button",{name:"Change printing",exact:true}).tap();
  await overlay.getByRole("button",{name:"2X2 #421",exact:true}).tap();
  await overlay.waitFor({state:"detached"});
  const confirmPrinting=p.getByRole("button",{name:"Add printing",exact:true});
  await confirmPrinting.waitFor();
  assert.equal(await adder.locator("#adcount").innerText(),initialCount,
    "choosing scanner artwork opens confirmation without silently mutating a deck");
  await confirmPrinting.tap();
  await confirmPrinting.waitFor({state:"detached"});
  assert.equal(await adder.locator("#adcount").innerText(),"2 / 100");
  await adder.locator("#ad-feedback").getByRole("status").getByText("Sol Ring added to draft",{exact:true}).waitFor();
  const adderSearch=adder.getByRole("searchbox",{name:"Search cards"});
  await adderSearch.fill("Sol");
  await adderSearch.fill("");
  await adder.getByRole("heading",{name:"Added this session"}).waitFor();
  await adder.getByText("Sol Ring",{exact:true}).waitFor();
  await adder.getByRole("button",{name:"Back to decklist"}).tap();
  await adder.waitFor({state:"detached"});
  await p.locator("#ubsave").tap();
  const deckId=new URL(p.url()).hash.split("/")[2];
  const savedPrinting=await p.evaluate(id=>JSON.parse(localStorage.ec5).decks[id].pr["sol-ring"],deckId);
  assert.equal(savedPrinting.set,"2x2");
  assert.equal(savedPrinting.cn,"421");
  await verifyNamedPriceActions();
  console.log("Rules and three-item Stack camera confirmation, spell default, priority, and photo pricing passed.");
  console.log("Camera denial and retry, automatic matched price, continuous camera, fuzzy review, alternative finish pricing, and camera release passed.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
