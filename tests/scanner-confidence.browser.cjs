const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const cards=require("./fixtures/viewer-printings.json");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
 try {
  const c=await browser.newContext({...devices["iPhone 13"],serviceWorkers:"block",reducedMotion:"reduce"});
  await c.addInitScript(()=>{
   localStorage.setItem("ec5",localStorage.getItem("ec5")||JSON.stringify({session:{name:"QA"}}));
   window.scanReads=[];window.scanFrames=0;
   window.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:async()=>{window.scanFrames++;return {data:window.scanReads.shift()||{text:"",confidence:0}}}})};
   navigator.mediaDevices.getUserMedia=async()=>{
    if(window.denyCamera)throw new DOMException("No access","NotAllowedError");
    const canvas=document.createElement("canvas");canvas.width=1280;canvas.height=720;
    const ctx=canvas.getContext("2d");
    const update=()=>{ctx.fillStyle="#333";ctx.fillRect(0,0,1280,720);ctx.fillStyle="#fff";ctx.fillText(String(Date.now()),20,30)};
    update(); const stream=canvas.captureStream(15);window.testTrack=stream.getVideoTracks()[0];
    const timer=setInterval(()=>{if(window.testTrack?.readyState==="ended")clearInterval(timer);else update()},50);
    return stream;
   };
  });
  await c.route(u=>u.hostname!=="127.0.0.1",r=>{
   const u=new URL(r.request().url());
   if(u.hostname!=="api.scryfall.com")return r.abort();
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
  await p.getByRole("button",{name:"Close scanner"}).tap();
  await p.evaluate(()=>{window.denyCamera=false;window.scanReads=[{text:"Sol Ring",confidence:98}]});
  await start.tap();
  await p.getByText("Confirm the card").waitFor();
  assert.equal(await p.locator(".cdsheet").count(),0);
  const stoppedAt=await p.evaluate(()=>window.scanFrames);
  await p.waitForTimeout(260);
  assert.equal(await p.evaluate(()=>window.scanFrames),stoppedAt);
  await p.evaluate(()=>window.scanReads=[{text:"Sol Rinq",confidence:71},{text:"Sol Rinq",confidence:71}]);
  await p.getByRole("button",{name:"Scan again"}).tap();
  await p.getByText("Check these matches").waitFor();
  assert.equal(await p.locator(".cdsheet").count(),0);
  await p.getByRole("button",{name:"Sol Ring",exact:true}).tap();
  await p.locator(".cdsheet #cdimg").waitFor();
  await p.getByText(/Match the set, collector number, and finish/).waitFor();
  const price=p.locator("#scan-confirmed-price");
  const confirm=p.getByRole("button",{name:"Confirm printing and view price"});
  assert.equal(await price.isVisible(),false);
  assert.equal(await p.locator("#cdfins b").count(),0);
  await confirm.tap();
  await price.waitFor();
  await p.locator("#cdstrip [data-cdp]").filter({hasText:"2X2"}).first().tap();
  assert.equal(await price.isVisible(),false);
  await confirm.tap();
  await price.waitFor();
  assert.equal(await p.evaluate(()=>window.testTrack.readyState),"ended");
  assert.deepEqual(errors,[]);
  console.log("Camera denial and retry, exact first-read confirmation, repeated fuzzy result review, rescan, printing guidance, and camera release passed.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
