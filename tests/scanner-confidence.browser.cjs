const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const cards=require("./fixtures/viewer-printings.json");
const witness={...cards.find(card=>card.name==="Sol Ring"),name:"Eternal Witness",id:"fixture-witness",type_line:"Creature — Human Shaman",
  mana_cost:"{1}{G}{G}",oracle_text:"When this creature enters, you may return target card from your graveyard to your hand."};
cards.push(witness);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
 try {
  const c=await browser.newContext({...devices[process.env.EVERCRAFT_SCANNER_PROFILE||"iPhone 13"],serviceWorkers:"block",reducedMotion:"reduce"});
  await c.addInitScript(()=>{
   localStorage.setItem("ec5",localStorage.getItem("ec5")||JSON.stringify({session:{name:"QA"}}));
   window.scanReads=[];window.scanFrames=0;
   const requestFrame=HTMLVideoElement.prototype.requestVideoFrameCallback;
   HTMLVideoElement.prototype.requestVideoFrameCallback=function(callback){
    return requestFrame.call(this,(...args)=>{
     if(window.holdPreview)window.releasePreview=()=>callback(...args);
     else callback(...args);
    });
   };
   window.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:async()=>{window.scanFrames++;return {data:window.scanReads.shift()||{text:"",confidence:0}}}})};
   navigator.mediaDevices.getUserMedia=async constraints=>{
    window.lastCameraConstraints=constraints.video;
    if(window.denyCamera)throw new DOMException("No access","NotAllowedError");
    if(window.holdCamera)await new Promise(resolve=>{window.releaseCamera=resolve});
    const canvas=document.createElement("canvas");canvas.width=1280;canvas.height=720;
    const ctx=canvas.getContext("2d");
    const update=()=>{
     ctx.fillStyle="#333";ctx.fillRect(0,0,canvas.width,canvas.height);
     ctx.fillStyle="#fff";ctx.fillRect(canvas.width/2-14,canvas.height/2-14,28,28);
     ctx.fillText(String(Date.now()),20,30);
    };
    window.resizeTestCamera=(width,height)=>{canvas.width=width;canvas.height=height;update()};
    update(); const stream=canvas.captureStream(15);window.testTrack=stream.getVideoTracks()[0];
    window.testTrack.getCapabilities=()=>({torch:true});
    window.testTrack.applyConstraints=async constraints=>{window.testTorch=constraints.advanced[0].torch};
    const timer=setInterval(()=>{if(window.testTrack?.readyState==="ended")clearInterval(timer);else update()},50);
    return stream;
   };
  });
  await c.route(u=>u.hostname!=="127.0.0.1",r=>{
   const u=new URL(r.request().url());
   if(u.hostname!=="api.scryfall.com")return r.abort();
   if(u.pathname==="/cards/fic/359")return r.fulfill({json:cards.find(x=>x.name==="Sol Ring")});
   if(u.pathname==="/cards/named")return r.fulfill({json:cards.find(x=>x.name===u.searchParams.get("exact"))||{}});
   if(u.pathname==="/cards/search"){const sol=cards.find(x=>x.name==="Sol Ring");return r.fulfill({json:{data:[sol,{...sol,id:"sol-ring-second-printing",set:"2x2",collector_number:"421"}]}})}
   return r.abort();
  });
  const p=await c.newPage();p.setDefaultTimeout(9000);
  const errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.goto((process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8270/")+"#/scan");
  const start=p.getByRole("button",{name:"Open camera"});
  await p.evaluate(()=>window.denyCamera=true);
  await start.tap();
  await p.getByText(/Camera access was blocked/).waitFor();
  await p.evaluate(()=>{window.denyCamera=false;window.scanReads=[{text:"Sol Ring",confidence:98}]});
  await p.getByRole("button",{name:"Retry camera"}).tap();
  await p.getByRole("button",{name:"Turn light on"}).tap();
  assert.equal(await p.evaluate(()=>window.testTorch),true);
  await p.getByRole("button",{name:"Turn light off"}).tap();
  assert.equal(await p.evaluate(()=>window.testTorch),false);
  await p.evaluate(()=>window.testTrack.dispatchEvent(new Event("ended")));
  await p.getByText(/camera disconnected/).waitFor();
  assert.equal(await p.evaluate(()=>window.testTrack.readyState),"ended");
  await p.getByRole("button",{name:"Close scanner"}).tap();
  await p.evaluate(()=>{window.denyCamera=false;window.scanReads=[{text:"Sol Ring",confidence:98}]});
  const framing=()=>p.locator("#scvid").evaluate(preview=>{
    const rect=element=>{const {x,y,width,height}=element.getBoundingClientRect();return [x,y,width,height]};
    return {preview:rect(preview),viewport:rect(preview.parentElement),guide:rect(document.getElementById("scguide"))};
  });
  const preview=p.locator("#scvid");
  const assertViewport=async()=>{
    const {video,width,height}=await preview.evaluate(element=>{
      const {x,y,width,height}=element.getBoundingClientRect();
      return {video:[x,y,width,height],width:innerWidth,height:innerHeight};
    });
    assert.deepEqual(video,[0,0,width,height],"the actual video occupies the entire viewport");
  };
  await p.evaluate(()=>{window.scanReads=[];window.holdPreview=true;window.holdCamera=true});
  await start.tap();
  await p.waitForFunction(()=>window.releaseCamera);
  await assertViewport();
  const beforePermission=await framing();
  const presentation=()=>preview.evaluate(video=>({
    cover:getComputedStyle(video.parentElement,"::after").visibility,
    guide:getComputedStyle(document.getElementById("scguide")).visibility,
    shadow:getComputedStyle(document.getElementById("scguide")).boxShadow,
    video:getComputedStyle(video).opacity,
  }));
  assert.deepEqual(await presentation(),{cover:"visible",guide:"hidden",shadow:"none",video:"1"});
  await p.evaluate(()=>{window.holdCamera=false;window.releaseCamera()});
  await p.waitForFunction(()=>window.releasePreview);
  assert.equal(await p.evaluate(()=>window.lastCameraConstraints.height),undefined);
  const fittedBeforeReveal=await framing();
  assert.deepEqual(await presentation(),{cover:"visible",guide:"hidden",shadow:"none",video:"1"});
  assert.deepEqual(fittedBeforeReveal,beforePermission,"permission grant must not resize the preview");
  await p.evaluate(()=>{window.holdPreview=false;window.releasePreview()});
  await p.locator(".scan-preview-ready").waitFor();
  assert.deepEqual(await framing(),fittedBeforeReveal,"first frame keeps the full preview and guide geometry");
  assert.deepEqual(fittedBeforeReveal.preview,fittedBeforeReveal.viewport);
  assert.deepEqual(await presentation(),{cover:"hidden",guide:"visible",shadow:"none",video:"1"});
  async function assertFullPreview(){
    const {corner,center}=await preview.evaluate(video=>{
      const canvas=document.createElement("canvas"),box=video.getBoundingClientRect();
      canvas.width=box.width;canvas.height=box.height;
      const context=canvas.getContext("2d");
      const scale=Math.max(box.width/video.videoWidth,box.height/video.videoHeight);
      const width=box.width/scale,height=box.height/scale;
      context.drawImage(video,(video.videoWidth-width)/2,(video.videoHeight-height)/2,width,height,0,0,canvas.width,canvas.height);
      return {corner:context.getImageData(2,2,1,1).data[0],
        center:context.getImageData(Math.floor(canvas.width/2),Math.floor(canvas.height/2),1,1).data[0]};
    });
    assert.ok(corner>32&&corner<80,"camera pixels reach the viewport edge");
    assert.ok(center>210,"camera crop stays centered");
  }
  await assertFullPreview();
  await p.evaluate(()=>window.resizeTestCamera(720,1280));
  await p.waitForFunction(()=>document.querySelector("#scvid").videoWidth===720);
  await p.locator("#scvid").evaluate(video=>new Promise(resolve=>video.requestVideoFrameCallback(()=>resolve())));
  await assertFullPreview();
  assert.deepEqual(await framing(),fittedBeforeReveal,"changing source aspect ratio must not resize or move the preview");
  const startupFrame=await framing();
  await p.evaluate(()=>window.scanReads=[{text:"Sol Ring",confidence:98}]);
  await p.getByText("Confirm the card").waitFor();
  assert.deepEqual(await framing(),startupFrame,"confirmation must not recrop the camera");
  assert.equal(await preview.evaluate(canvas=>getComputedStyle(canvas).opacity),"1");
  assert.equal(await preview.evaluate(video=>getComputedStyle(video).objectFit),"cover");
  assert.equal(await p.locator(".sc-preview").count(),0);
  assert.equal(await p.locator(".cdsheet").count(),0);
  await p.waitForTimeout(120);
  const stoppedAt=await p.evaluate(()=>window.scanFrames);
  await p.waitForTimeout(260);
  assert.equal(await p.evaluate(()=>window.scanFrames),stoppedAt);
  await p.evaluate(()=>window.scanReads=[{text:"Sol Rinq",confidence:71},{text:"Sol Rinq",confidence:71}]);
  await p.getByRole("button",{name:"Scan again"}).tap();
  await p.getByText("Check these matches").waitFor();
  assert.deepEqual(await framing(),startupFrame,"multi-match results must not recrop the camera");
  assert.equal(await p.locator(".cdsheet").count(),0);
  await p.getByRole("button",{name:"Sol Ring",exact:true}).tap();
  await p.locator(".cdsheet #cdimg").waitFor();
  await p.getByText(/Select the artwork on your card/).waitFor();
  const price=p.locator("#scan-confirmed-price");
  const confirm=p.getByRole("button",{name:"Confirm printing and view price"});
  assert.equal(await price.isVisible(),false);
  assert.equal(await p.locator("#cdfins b").count(),0);
  assert.equal(await confirm.isEnabled(),false);
  await p.locator("#cdstrip [data-cdp]").filter({hasText:"FIC"}).first().tap();
  await confirm.tap();
  await price.waitFor();
  await p.locator("#cdstrip [data-cdp]").filter({hasText:"2X2"}).first().tap();
  assert.equal(await price.isVisible(),false);
  await confirm.tap();
  await price.waitFor();
  assert.equal(await p.evaluate(()=>window.testTrack.readyState),"ended");
  assert.deepEqual(errors,[]);
  await p.getByRole("button",{name:"Close card detail"}).tap();
  await p.evaluate(()=>window.scanReads=[{text:"Sol Ring",confidence:98},{text:"U 0359\nFIC • EN",confidence:98}]);
  await start.tap();
  await p.getByText("Confirm the artwork and printing").waitFor();
  const matched=p.getByRole("button",{name:"Sol Ring",exact:true});
  assert.match(await matched.innerText(),/FIC #359/);
  assert.equal(await matched.locator('img[alt="Matched printing"]').count(),1);
  await matched.tap();
  await p.getByRole("button",{name:"Confirm printing and view price"}).waitFor();
  await p.getByRole("button",{name:"Confirm printing and view price"}).tap();
  await p.locator("#scan-confirmed-price").waitFor();
  assert.match(await p.locator("#cdset").innerText(),/FIC #359/);
  await p.getByRole("button",{name:"Close card detail"}).tap();
  await p.evaluate(()=>{window.holdPreview=true;window.releasePreview=null});
  await start.tap();
  await p.waitForFunction(()=>window.releasePreview);
  await p.locator(".scan-preview-ready").waitFor();
  await assertFullPreview();
  await p.getByRole("button",{name:"Close scanner"}).tap();
  assert.equal(await p.evaluate(()=>window.testTrack.readyState),"ended");
  await p.evaluate(()=>{window.holdPreview=false;window.releasePreview();window.releasePreview=null});
  assert.equal(await p.locator(".scanv").count(),0);
  await p.goto((process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8270/")+"#/tools/ask");
  await p.evaluate(()=>window.scanReads=[{text:"Sol Ring",confidence:98}]);
  await p.getByRole("button",{name:"Scan Card",exact:true}).tap();
  await assertViewport();
  await p.getByText("Confirm the card").waitFor();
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
  await p.evaluate(()=>window.scanReads=[{text:"Eternal Witness",confidence:98}]);
  await p.getByRole("button",{name:"Scan to the stack"}).tap();
  await assertViewport();
  await p.getByText("Confirm the card").waitFor();
  assert.equal(await p.locator("ol.stkl>li").count(),0);
  await p.getByRole("button",{name:"Eternal Witness",exact:true}).tap();
  await p.getByRole("button",{name:"Use card name only",exact:true}).tap();
  await p.getByText("Eternal Witness added to the stack.").waitFor();
  assert.match(await p.locator(".next").innerText(),/Eternal Witness is next to check: spell/);
  for(const name of ["Sol Ring","Arcane Signet"]){
    await p.evaluate(text=>window.scanReads=[{text,confidence:98}],name);
    await p.getByRole("button",{name:"Scan another card"}).tap();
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
    await p.evaluate(()=>window.scanReads=[{text:"Eternal Witness",confidence:98}]);
    if(i)await p.getByRole("button",{name:"Scan another card"}).tap();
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
  await p.locator("#rup").setInputFiles("img/sol-ring.webp");
  await p.getByRole("dialog",{name:"Scan a card"}).getByRole("button",{name:"Sol Ring",exact:true}).tap();
  await p.getByText(/Select the artwork on your card/).waitFor();
  assert.equal(await p.locator("#scan-confirmed-price").isVisible(),false);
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
  await p.getByRole("button",{name:"Add Cards",exact:true}).tap();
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
  await overlay.getByLabel("Upload a card photo").setInputFiles("img/sol-ring.webp");
  await overlay.getByRole("button",{name:"Sol Ring",exact:true}).waitFor();
  assert.equal(await adder.locator("#adcount").innerText(),initialCount);
  await overlay.getByRole("button",{name:"Sol Ring",exact:true}).tap();
  await overlay.getByRole("button",{name:"2X2 #421",exact:true}).tap();
  await overlay.waitFor({state:"detached"});
  assert.equal(await adder.locator("#adcount").innerText(),"2 / 100");
  await adder.getByRole("heading",{name:"Added this session"}).waitFor();
  await adder.getByText("Sol Ring",{exact:true}).waitFor();
  await adder.getByRole("button",{name:"Back to decklist"}).tap();
  await adder.waitFor({state:"detached"});
  await p.locator("#ubsave").tap();
  const deckId=new URL(p.url()).hash.split("/")[2];
  const savedPrinting=await p.evaluate(id=>JSON.parse(localStorage.ec5).decks[id].pr["sol-ring"],deckId);
  assert.equal(savedPrinting.set,"2x2");
  assert.equal(savedPrinting.cn,"421");
  console.log("Rules and three-item Stack camera confirmation, spell default, priority, and photo price confirmation passed.");
  console.log("Camera denial and retry, exact first-read confirmation, repeated fuzzy result review, rescan, printing guidance, and camera release passed.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
