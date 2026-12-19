const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const gisa="ghoulcaller-gisa",gandalf="gandalf-the-white",id="bbd9aba4-6db6-417b-8515-5617f0acdc9b";
const uri=(kind,id)=>"https://cards.scryfall.io/"+kind+"/front/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const approved=uri("art_crop",id),crossover="61741337-1f9d-42f2-8e79-c7bae436ec59";
const fdc="909e62fa-4585-495e-812b-5df56af24610",wrong="779e3944-4342-4151-9963-87e8d41fd2ff";
const pr=(uuid,set,cn,artist)=>({id:uuid,set,cn,artist,art:uri("art_crop",uuid),normal:uri("normal",uuid),large:uri("large",uuid),finish:"nonfoil"});
const deck=(id,slug,printing,opened)=>({id,kind:"import",name:id,cmd:[slug],cards:{[slug]:1,swamp:98,"sol-ring":1},
 pr:{[slug]:printing},runs:[],notes:[],tests:[],opened,created:1,edited:1,status:"complete",newAt:{}});
const reviewed=deck("reviewed",gisa,pr(id,"c14","23","Untrusted stored credit"),Date.now());
const recent=deck("recentqa",gisa,pr(id,"c14","23","Untrusted stored credit"),Date.now()-1000);
const unreleased=deck("unreviewed",gisa,pr(wrong,"fdc","6","Other artist"),Date.now()-2000);
const foundations=deck("foundations",gisa,{...pr(fdc,"fdc","6","Miguel Mercado"),
 art:uri("art",fdc)+"?1789752353"},Date.now()-2500);
const wrongFace=deck("wrongface",gisa,{...pr(id,"c14","23","Karla Ortiz"),art:approved.replace("/front/","/back/")},Date.now()-5000);
const foil=deck("foil",gisa,{...pr(id,"c14","23","Karla Ortiz"),finish:"foil"},Date.now()-6000);
const held=deck("held",gandalf,pr(crossover,"ltr","442","Kieran Yanner"),Date.now()-3000);
held.cover={art:uri("art_crop",crossover),artist:"Kieran Yanner",n:"Stored cover",x:.18,y:.6,zoom:1.1};

(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):
  chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]}));
 const shell=await serveHomeScreen(()=>process.cwd());
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:Number(process.env.EC_ART_TEST_WIDTH||390),height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  if(process.env.EC_ART_TEST_WIDTH==="390")await ctx.addInitScript(wk=>{
   if(wk)Object.defineProperty(navigator,"standalone",{value:true});
   else{const mm=matchMedia.bind(window);window.matchMedia=q=>q==="(display-mode: standalone)"?{matches:true}:mm(q)}
  },wk);
  await useLocalLibrary(ctx,"Commander arts QA",{decks:{reviewed,recentqa:recent,unreviewed:unreleased,foundations,held,wrongface:wrongFace,foil}});
  let broken=false,seen=[];
  await ctx.route(u=>u.origin!==new URL(shell.base).origin,r=>{
   const url=new URL(r.request().url());
   if(url.hostname!=="cards.scryfall.io")return r.abort();
   seen.push(url.href);
   if(broken&&url.href===approved)return r.fulfill({status:404,body:"Missing artwork"});
   return r.fulfill({contentType:"image/svg+xml",headers:{"Access-Control-Allow-Origin":"*","Cache-Control":"no-store"},
     body:'<svg xmlns="http://www.w3.org/2000/svg" width="626" height="457"><rect width="626" height="457" fill="#282e35"/></svg>'});
  });
  const p=await ctx.newPage();p.setDefaultTimeout(14000);
  const goto=route=>p.goto(shell.base+"#/"+route,{waitUntil:"domcontentloaded"});
  const credited=async loc=>{
   assert.match(await loc.locator("[data-commander-rights]").first().textContent(),/^Art by Karla Ortiz · © Wizards of the Coast LLC$/);
  };
  const exact=async loc=>{
   await loc.waitFor();
   assert.equal(await loc.getAttribute("src"),approved);
   await loc.evaluate(img=>img.decode());
   assert(await loc.evaluate(img=>{
    const frame=img.parentElement.getBoundingClientRect();
    const box=img.getBoundingClientRect(),css=getComputedStyle(img);
    return frame.width>0&&frame.height>0&&frame.left>=-1&&frame.right<=innerWidth+1&&
      box.left<=frame.right&&box.right>=frame.left&&box.top<=frame.bottom&&box.bottom>=frame.top&&css.filter==="none";
   }),"art paints within a responsive unfiltered frame");
   assert.ok(await loc.evaluate(img=>img.getAttribute("data-commander-frame")==="front:"+img.src.match(/[a-f0-9-]{36}\.jpg/)[0].slice(0,-4)));
  };
  await goto("home");
  const recentRow=p.locator("#recent-recentqa");
  await exact(p.locator("#dt-reviewed .deck-tile-art img"));await credited(p.locator("#dt-reviewed"));
  await exact(recentRow.locator("img"));await credited(recentRow);
  assert.equal(await p.locator("#recent-held img").count(),0);
  await goto("decks");
  await exact(p.locator("#dt-reviewed .deck-tile-art img"));await credited(p.locator("#dt-reviewed"));
  assert.equal(await p.locator("#dt-unreviewed .deck-tile-art img,#dt-held .deck-tile-art img").count(),0);
  await p.locator("#dt-unreviewed,#dt-held").getByText("Cover art unavailable").first().waitFor();
  const restored=p.locator("#dt-foundations .deck-tile-art img");
  assert.equal(await restored.getAttribute("src"),uri("art_crop",fdc));
  await restored.evaluate(i=>i.decode());
  assert.match(await p.locator("#dt-foundations [data-commander-rights]").textContent(),/^Art by Miguel Mercado · © Wizards of the Coast LLC$/);
  await goto("deck/foundations");
  assert.equal(await p.locator(".lay-art img").getAttribute("src"),uri("art_crop",fdc));
  await goto("list/foundations");
  assert.equal(await p.locator("#sec-Commander .open img").getAttribute("src"),uri("art_crop",fdc));
  await goto("deck/reviewed");
  await exact(p.locator(".lay-art img"));await credited(p.locator(".lay-head"));
  await exact(p.locator(".lay-card img"));
  await p.getByRole("button",{name:"Open Ghoulcaller Gisa",exact:true}).tap();
  await p.getByRole("dialog",{name:"Card viewer"}).waitFor();
  assert(await p.locator(".viewer img").evaluateAll(images=>images.some(i=>/\/(large|normal)\/front\//.test(i.src)&&i.src.includes("bbd9aba4"))));
  await p.keyboard.press("Escape");
  await p.getByRole("dialog",{name:"Card viewer"}).waitFor({state:"hidden"});
  await goto("list/reviewed");
  await exact(p.locator(".decklist-commander-art img"));await credited(p.locator("#decklist-cover-rights"));
  const commander=p.locator("#sec-Commander .open");
  await exact(commander.locator("img"));await credited(p.locator("#sec-Commander"));
  assert(await p.locator("#sec-Commander").evaluate(section=>{
   const credit=section.querySelector(".decklist-command-zone-credit").getBoundingClientRect();
   const dots=section.querySelector(".ec-card-quick-trigger").getBoundingClientRect();
   return credit.top>=dots.bottom-1&&credit.right<=innerWidth;
  }),"art credit cannot overlap the existing 44px card action trigger");
  if(process.env.EC_ART_OBSERVATIONS){
   await commander.scrollIntoViewIfNeeded();
   await p.screenshot({path:process.env.EC_ART_OBSERVATIONS+"/"+(wk?"webkit":"chromium")+"-"+(process.env.EC_ART_TEST_WIDTH||390)+".png"});
  }
  assert.equal(await p.locator("#sec-Artifact .open img").count(),1);
  await commander.tap();
  await p.getByRole("dialog",{name:"Card viewer"}).waitFor();
  assert(await p.locator(".viewer img").evaluateAll(images=>images.some(i=>/\/(large|normal)\/front\//.test(i.src)&&i.src.includes("bbd9aba4"))));
  await goto("list/held");
  await p.locator(".decklist-title-text").filter({hasText:/^held$/}).waitFor();
  assert.equal(await p.locator(".decklist-commander-art img,#sec-Commander .open img").count(),0);
  await p.locator("#sec-Commander").getByText("Illustration unavailable",{exact:true}).waitFor();
  assert.equal(await p.locator("#decklist-cover-rights [data-commander-rights]").count(),0);
  await goto("list/wrongface");
  await p.locator(".decklist-title-text").filter({hasText:/^wrongface$/}).waitFor();
  assert.equal(await p.locator(".decklist-commander-art img,#sec-Commander .open img").count(),0);
  await p.locator("#sec-Commander").getByText("Illustration unavailable",{exact:true}).waitFor();
  await goto("list/foil");
  await p.locator(".decklist-title-text").filter({hasText:/^foil$/}).waitFor();
  await exact(p.locator("#sec-Commander .open img"));
  await credited(p.locator("#sec-Commander"));
  const stored=await p.evaluate(()=>JSON.parse(localStorage.ec5).decks);
  assert.deepEqual(stored.held.cover,held.cover);
  assert.deepEqual(stored.held.pr,held.pr);
  assert.deepEqual(stored.wrongface.pr,wrongFace.pr);
  assert.deepEqual(stored.foil.pr,foil.pr);
  assert.deepEqual(stored.foundations.pr,foundations.pr);
  assert(!seen.includes(uri("art_crop",crossover))&&!seen.includes(uri("art_crop",wrong)));
  broken=true;
  await goto("decks");
  await p.reload({waitUntil:"domcontentloaded"});
  await p.locator("#dt-reviewed").getByText("Cover art unavailable").waitFor();
  assert.equal(await p.locator("#dt-reviewed [data-commander-rights]").count(),0);
  await goto("list/reviewed");
  await p.reload({waitUntil:"domcontentloaded"});
  await p.locator("#sec-Commander").getByText("Illustration unavailable",{exact:true}).waitFor();
  assert.equal(await p.locator("#sec-Commander .open img").count(),0);
  console.log(wk?"WebKit":"Chromium","reviewed cover, all adjacent credits, exact full-card Viewer, rights-neutral fallback and saved selections PASS");
 }finally{await browser.close();await shell.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
