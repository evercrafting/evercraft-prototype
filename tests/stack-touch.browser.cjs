const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
 try {
  const context=await browser.newContext({...devices["iPhone 13"],reducedMotion:"reduce",viewport:{width:390,height:844},serviceWorkers:"block"});
  await context.addInitScript(()=>{
   localStorage.setItem("ec5",localStorage.getItem("ec5")||JSON.stringify({session:{name:"QA"}}));
   navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException("Permission denied","NotAllowedError"));
  });
  const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8270/";
  const cards=require("./fixtures/viewer-printings.json");
  await context.route("https://api.scryfall.com/cards/**",route=>{const u=new URL(route.request().url());const q=u.searchParams.get("q")||"";return route.fulfill({json:{data:u.pathname.endsWith("/search")?cards.filter(c=>q.startsWith(c.name+" ")):[]}})});
  const page=await context.newPage();
  page.setDefaultTimeout(6500);
  const errors=[]; page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"#/stack");
  await page.getByRole("button",{name:"Add by name"}).tap();
  assert.equal(await page.locator("#rq").evaluate(el=>el===document.activeElement),true);
  for(const [query,name] of [["Sol Ring","Sol Ring"],["Arcane Signet","Arcane Signet"]]){
   await page.locator("#rq").fill(query);
   await page.locator("#rres [data-a=rpick]").filter({hasText:name}).tap();
   await page.locator("ol.stkl").getByText(name,{exact:false}).first().waitFor();
  }
  const rows=page.locator("ol.stkl > li");
  assert.equal(await rows.count(),2);
  async function order(){return rows.evaluateAll(items=>items.map(row=>row.innerText.includes("Arcane Signet")?"Arcane Signet":"Sol Ring"))}
  assert.deepEqual(await order(),["Arcane Signet","Sol Ring"]);
  const cdp=await context.newCDPSession(page);
  async function drag(end){
   const handle=rows.first().locator("[data-stkdrag]");
   await handle.evaluate(e=>{e.style.scrollMarginTop="115px";e.scrollIntoView({block:"start",behavior:"instant"})});
   const a=await handle.boundingBox(), target=await rows.last().boundingBox();
   const x=Math.round(a.x+a.width/2),y=Math.round(a.y+a.height/2),dest=Math.round(target.y+target.height*.57);
   await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
   for(let i=1;i<=10;i++)await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y+(dest-y)*i/10}]});
   await cdp.send("Input.dispatchTouchEvent",{type:end,touchPoints:[]});
  }
  await drag("touchCancel");
  assert.deepEqual(await order(),["Arcane Signet","Sol Ring"]);
  await drag("touchEnd");
  assert.deepEqual(await order(),["Sol Ring","Arcane Signet"]);
  await page.reload();
  await rows.first().waitFor();
  assert.deepEqual(await order(),["Sol Ring","Arcane Signet"]);
  assert.deepEqual(errors,[]);
  console.log("Stack touch reorder, cancellation, and reload passed.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
