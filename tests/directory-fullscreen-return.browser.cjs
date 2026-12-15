const assert=require("node:assert/strict"), path=require("node:path"),fs=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require(path.join(process.cwd(),"tests/support/local-home-screen.cjs"));
const dir=process.env.EC_DIRECTORY_RETURN_BASE||process.cwd(),web=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const cards=[
  ["Gargantos, the Endbringer","MDC","399","60b48730-3590-4c8c-b0e8-6007bb36d6b6"],
  ["Penance Stare","mdd","91","7082199e-318e-4e4e-9102-61e79af8a10c"],
  ["The Darkhold","MDD","92","fca11cb7-0896-4927-8f11-0e9dec2de416"],
  ["Hela, Mistress of Darkness // Dark Tutor","MDD","106","7750d4bb-0463-43fd-bdf3-a14271cace20"],
  ["Hela's Arcanum","MDD","107","738f0bc9-075c-45de-a1c3-7509b8bdb55b"],
];
(async()=>{
 const fixture=JSON.parse(fs.readFileSync(path.join(dir,"feed5.json"),"utf8"));
 // The installed fallback currently omits DFC face metadata. Add it only in
 // this controlled snapshot to exercise exact face restoration without an API.
 const hela=fixture.previews.find(row=>row.card.sid===cards[3][3]).card;
 hela.layout="modal_dfc";
 hela.faces=[{n:"Hela, Mistress of Darkness"},{n:"Dark Tutor"}];
 const server=await serveHomeScreen(()=>dir,{transform:(name,bytes)=>
   name==="/feed5.json"?JSON.stringify(fixture):bytes});
 const browser=await (web?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const context=await browser.newContext({...devices[web?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"no-preference"});
  await useLocalLibrary(context,"Directory return QA");
  await context.route(url=>url.origin!==new URL(server.base).origin,async r=>{
    const u=new URL(r.request().url()),id=u.pathname.match(/([0-9a-f-]{36})\.(?:webp|jpg|png)$/)?.[1];
    if(u.hostname==="cards.scryfall.io"&&id){
      if(id===cards[3][3]&&u.pathname.includes("/back/")){
        return r.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#293d54"/></svg>'});
      }
      const file=path.join(dir,"img/upcoming",id+".webp");
      if(fs.existsSync(file))return r.fulfill({path:file,contentType:"image/webp"});
    }
    return r.abort();
  });
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(30000);
  await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
  await page.getByRole("tab",{name:"Upcoming Cards"}).tap();
  const tile=page.locator('[data-release-group="directory"] [data-cxpick="gargantos-the-endbringer"]').first();
  const cardsScreen=page.locator("main.directory-page");
  const detail=page.locator(".cdsheet"),dialog=page.locator(".lb");
  await tile.scrollIntoViewIfNeeded();
  const scroll=await cardsScreen.evaluate(el=>{window.directoryScreen=el;return el.scrollTop;});
  await tile.tap();
  await detail.getByRole("heading",{name:cards[0][0],exact:true}).waitFor();
  assert.match(await detail.locator("#cdset").innerText(),/399/);
  const factsLayout=()=>detail.locator(".cd-meta").evaluate(panel=>{
    const base=panel.getBoundingClientRect();
    return [base.width,base.height,...[".card-detail-name-row",".cd-legal-group",".cd-price",
     ".cd-detail-extras",".card-preview-face-slot"].map(s=>panel.querySelector(s).getBoundingClientRect().top-base.top)].map(Math.round);
  });
  const initialLayout=await factsLayout();
  async function open(){await detail.getByRole("button",{name:"View full screen"}).tap();await dialog.waitFor();await page.waitForFunction(()=>document.querySelector(".lb.in:not(.is-shared-moving) .lb-img")?.naturalWidth>0);}
  async function select(index,back=false){
    await page.keyboard.press(back?"ArrowLeft":"ArrowRight");
    await dialog.getByRole("img",{name:cards[index][0],exact:true}).waitFor();
    assert.match(await dialog.getByRole("img",{name:cards[index][0],exact:true}).getAttribute("src"),new RegExp(cards[index][3]));
  }
  async function checkCard(index,back=false){
    await dialog.waitFor({state:"detached"});
    const name=await detail.locator(".cd-meta h3").innerText();
    assert.deepEqual(await factsLayout(),initialLayout,"fixed summary lanes even when pricing or Flip changes");
    assert.equal(name,cards[index][0],"Minimize must return to the last eligible exact fullscreen card");
    assert.match(await detail.locator("#cdset").innerText(),new RegExp(cards[index][1]+" #"+cards[index][2]));
    assert.match(await detail.locator("#cdimg img").getAttribute("src"),new RegExp(cards[index][3]));
    assert(await cardsScreen.evaluate((el,scroll)=>el===window.directoryScreen&&Math.abs(el.scrollTop-scroll)<=1,scroll),"Keep Directory grid and exact scroll");
    if(back)assert.match(await detail.locator("#cdimg img").getAttribute("src"),/\/back\//);
    assert.equal(await detail.getByRole("button",{name:"View full screen"}).evaluate(el=>el===document.activeElement),true,"Focus returns to the current detail, not removed first art");
  }
  await open();
  await select(1);await select(2);await select(3);await select(4);
  await dialog.getByRole("button",{name:"Close enlarged card"}).tap();
  await checkCard(4);
  await open();
  await select(3,true);await select(2,true);
  await page.evaluate(()=>history.back());
  await checkCard(2);
  await open();await select(3);
  await dialog.getByRole("button",{name:"Flip card to back face"}).tap();
  const reverseArt=dialog.getByRole("img",{name:"Dark Tutor",exact:true});
  await reverseArt.waitFor();
  await page.waitForFunction(()=>document.querySelector(".lb .lb-img")?.currentSrc.includes("/back/"));
  await dialog.evaluate(lb=>{
   const send=(type,x,y)=>lb.dispatchEvent(new PointerEvent(type,{pointerType:"touch",pointerId:5,isPrimary:true,bubbles:true,cancelable:true,clientX:x,clientY:y}));
   send("pointerdown",178,390);send("pointermove",178,435);send("pointermove",178,535);send("pointerup",178,560);
  });
  await checkCard(3,true);
  const same=await detail.evaluate(el=>{window.currentDetail=el;return el.isConnected;});assert(same);
  await open();
  assert.match(await dialog.locator(".lb-img").getAttribute("src"),/\/back\//);
  await page.keyboard.press("Escape");
  await checkCard(3,true);
  assert(await detail.evaluate(el=>el===window.currentDetail),"Do not replace an unchanged exact card detail");
  await detail.getByRole("button",{name:"Close card detail"}).tap();
  await detail.waitFor({state:"detached"});
  assert(await page.getByRole("tab",{name:"Upcoming Cards",selected:true}).count());
  assert.deepEqual(errors,[]);
  console.log(`${web?"WebKit":"Chromium"} Directory Upcoming exact last-card restore via close/Back/swipe/Escape, continued carousel, same-card sheet, DFC reverse and grid anchor PASS`);
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
