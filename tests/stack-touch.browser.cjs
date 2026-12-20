const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
 try {
  const context=await browser.newContext({...devices["iPhone 13"],reducedMotion:"reduce",viewport:{width:390,height:844},serviceWorkers:"block"});
  await context.addInitScript(()=>{
   window.EvercraftAccount={localAccess:()=>true};
   localStorage.setItem("ec5",localStorage.getItem("ec5")||JSON.stringify({session:{name:"QA"}}));
   navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException("Permission denied","NotAllowedError"));
  });
  const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8270/";
  const printings=require("./fixtures/viewer-printings.json");
  const cards=[...printings,{...printings[0],id:"00000000-0000-4000-8000-000000000001",
    name:"Swamp",type_line:"Basic Land — Swamp",oracle_text:"({T}: Add {B}.)"}];
  await context.route(url=>url.origin!==new URL(base).origin&&url.hostname!=="api.scryfall.com",route=>route.abort());
  await context.route("https://api.scryfall.com/cards/**",route=>{
   const u=new URL(route.request().url()),q=u.searchParams.get("q")||"";
   if(u.pathname.endsWith("/search"))return route.fulfill({json:{data:cards.filter(c=>q.startsWith(c.name+" "))}});
   const exact=cards.find(card=>u.pathname.endsWith("/"+card.id));
   return exact?route.fulfill({json:{...exact,oracle_text:exact.oracle_text+"\n{2}: Draw a card."}}):route.abort();
  });
  let page=await context.newPage();
  page.setDefaultTimeout(6500);
  const errors=[]; page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"#/tools");
  await page.getByRole("link",{name:"Rules & Interactions",exact:true}).tap();
  await page.getByRole("link",{name:"Record the stack manually",exact:true}).tap();
  await page.getByRole("button",{name:"Add by name"}).tap();
  assert.equal(await page.locator("#rq").evaluate(el=>el===document.activeElement),true);
  for(const [query,name] of [["Sol Ring","Sol Ring"],["Arcane Signet","Arcane Signet"]]){
   await page.locator("#rq").fill(query);
   await page.locator("#rres [data-a=rpick]").filter({hasText:name}).tap();
   await page.locator("ol.stkl").getByText(name,{exact:false}).first().waitFor();
  }
  let rows=page.locator("ol.stkl > li");
  assert.equal(await rows.count(),2);
  const sol=rows.filter({hasText:"Sol Ring"});
  await sol.locator("option").filter({hasText:"{2}: Draw a card."}).waitFor({state:"attached"});
  const mana=sol.locator("option").filter({hasText:"Mana ability (resolves immediately)"});
  assert.equal(await mana.evaluate(option=>option.disabled),true);
  assert.equal(await sol.locator("option[value=spell]").evaluate(option=>option.disabled),false);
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
  // Keep the real touch assertion independent of the CDP drag target.
  // Reloading that target can leave Chromium suppressing its next synthesized click.
  const stackUrl=page.url();
  await page.close();
  page=await context.newPage();
  page.setDefaultTimeout(6500);
  page.on("pageerror",e=>errors.push(e.message));
  rows=page.locator("ol.stkl > li");
  await page.goto(stackUrl);
  await rows.first().waitFor();
  assert.deepEqual(await order(),["Sol Ring","Arcane Signet"]);
  await page.locator("#rq").fill("Swamp");
  await page.locator("#rres [data-a=rpick]").filter({hasText:"Swamp"}).first().tap();
  await page.getByText(/Playing a land is a special action/).waitFor();
  assert(await page.locator('[data-a="stkres"]').isDisabled());
  await rows.first().getByRole("button",{name:"Remove",exact:true}).click();
  assert.equal(await rows.count(),2);
  await page.evaluate(()=>{
   const saved=JSON.parse(localStorage.ec5);
   const item=(id,n,kind,ctrl,tg)=>({id,n,kind,ctrl,tg,txt:n,det:""});
   saved.stack={players:["You","Opponent 1","Opponent 2"],ap:"You",pend:null,log:[],items:[
    item("bottom","Existing spell","spell","You",null),
    item("late","Second-pass ability","trig","You","triggering"),
    item("early","First-pass ability","trig","Opponent 2","ordinary"),
    item("top","Later response","spell","Opponent 1",null)
   ]};
   localStorage.ec5=JSON.stringify(saved);
  });
  await page.reload();
  const applyOrder=page.getByRole("button",{name:"Use",exact:true});
  await applyOrder.evaluate(button=>button.scrollIntoView({block:"center",behavior:"instant"}));
  await applyOrder.click();
  await page.waitForFunction(()=>[...document.querySelectorAll("ol.stkl > li")].map(row=>row.dataset.sid).join(",")==="top,late,early,bottom");
  await page.getByText("Will it pass the target check?",{exact:true}).click();
  await page.locator("#ri-target-kind").selectOption("instant-sorcery-ability");
  await page.locator("#ri-target-total").fill("2");
  await page.locator("#ri-target-legal").fill("0");
  await page.getByRole("button",{name:"Check targets"}).click();
  await page.getByText("It does not resolve",{exact:true}).waitFor();
  assert.deepEqual(await rows.evaluateAll(items=>items.map(row=>row.dataset.sid)),["top","late","early","bottom"]);
  await page.getByRole("button",{name:"Record without resolving"}).click();
  assert.deepEqual(await rows.evaluateAll(items=>items.map(row=>row.dataset.sid)),["late","early","bottom"]);
  await page.getByText("Reconstruct what happened",{exact:false}).click();
  await page.getByText("Recorded removal without resolving: Later response",{exact:false}).waitFor();
  await page.reload();
  const savedAbility=rows.first().locator("[data-stkab]");
  assert.equal(await savedAbility.inputValue(),"0");
  await savedAbility.selectOption("spell");
  await savedAbility.selectOption("0");
  assert.match(await rows.first().innerText(),/Triggered ability/);
  assert.deepEqual(errors,[]);
  console.log("Stack touch reorder, cancellation, and reload passed.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
