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
  const viewer=page.locator(".viewer.browse-card-viewer");
  await tile.scrollIntoViewIfNeeded();
  const scroll=await cardsScreen.evaluate(el=>{window.directoryScreen=el;return el.scrollTop;});
  async function openTile(){
    await tile.tap();
    await viewer.waitFor();
    await page.waitForFunction(()=>document.querySelector(".viewer.browse-card-viewer .slot[aria-hidden='false'] .slide img.hi.on")?.naturalWidth>0);
  }
  async function step(index,back=false){
    await page.keyboard.press(back?"ArrowLeft":"ArrowRight");
    await page.waitForFunction(([name,sid])=>{
      const h=document.querySelector(".viewer.browse-card-viewer #vinfo h2")?.textContent?.trim();
      const img=document.querySelector(".viewer.browse-card-viewer .slot[aria-hidden='false'] .slide img.hi");
      return h===name&&(img?.dataset.releaseSid===sid||img?.src?.includes(sid)||img?.currentSrc?.includes(sid));
    },[cards[index][0],cards[index][3]]);
  }
  await openTile();
  assert.match(await viewer.locator("#vinfo").innerText(),/399/);
  await step(1);await step(2);await step(3);await step(4);
  await viewer.getByRole("button",{name:"Close and return"}).tap();
  await viewer.waitFor({state:"detached"});
  assert(await cardsScreen.evaluate((el,s)=>el===window.directoryScreen&&Math.abs(el.scrollTop-s)<=1,scroll),"Keep Directory grid and exact scroll");
  await openTile();
  await step(1);await step(2);await step(3);
  await viewer.getByRole("button",{name:"Flip card to back face"}).tap();
  await page.waitForFunction(()=>document.querySelector(".viewer.browse-card-viewer .slot[aria-hidden='false'] .slide img.hi")?.currentSrc.includes("/back/"));
  await page.keyboard.press("Escape");
  await viewer.waitFor({state:"detached"});
  assert(await cardsScreen.evaluate((el,s)=>el===window.directoryScreen&&Math.abs(el.scrollTop-s)<=1,scroll),"Keep Directory grid and exact scroll after Escape");
  assert(await page.getByRole("tab",{name:"Upcoming Cards",selected:true}).count());
  assert.deepEqual(errors,[]);
  console.log(`${web?"WebKit":"Chromium"} Directory Upcoming unified viewer carousel, DFC reverse, Escape & close grid anchor PASS`);
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
