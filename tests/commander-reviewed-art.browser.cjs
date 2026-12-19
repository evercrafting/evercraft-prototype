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
const unreleased=deck("unreviewed",gisa,pr(wrong,"cc2","2","Other artist"),Date.now()-2000);
const foundations=deck("foundations",gisa,{...pr(fdc,"fdc","6","Miguel Mercado"),
 art:uri("art",fdc)+"?1789752353"},Date.now()-2500);
const wrongFace=deck("wrongface",gisa,{...pr(id,"c14","23","Karla Ortiz"),art:approved.replace("/front/","/back/")},Date.now()-5000);
const custom=deck("custom",gandalf,pr(crossover,"ltr","442","Kieran Yanner"),Date.now()-4000);
custom.cards[gisa]=1;
custom.pr[gisa]=pr(fdc,"fdc","6","untrusted saved artist");
custom.cover={s:gandalf,art:uri("art_crop",crossover),artist:"Kieran Yanner",n:"Stored and held"};
const foil=deck("foil",gisa,{...pr(id,"c14","23","Karla Ortiz"),finish:"foil"},Date.now()-6000);
const held=deck("held",gandalf,pr(crossover,"ltr","442","Kieran Yanner"),Date.now()-3000);
held.cover={art:uri("art_crop",crossover),artist:"Kieran Yanner",n:"Stored cover",x:.18,y:.6,zoom:1.1};

(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):
  chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]}));
 const shell=await serveHomeScreen(()=>process.cwd());
 try{
  const width=Number(process.env.EC_ART_TEST_WIDTH||390);
  const ctx=await browser.newContext({...(width<600?devices[wk?"iPhone 13":"Pixel 7"]:{}),viewport:{width,height:844},hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  if(process.env.EC_ART_TEST_WIDTH==="390")await ctx.addInitScript(wk=>{
   if(wk)Object.defineProperty(navigator,"standalone",{value:true});
   else{const mm=matchMedia.bind(window);window.matchMedia=q=>q==="(display-mode: standalone)"?{matches:true}:mm(q)}
  },wk);
  await useLocalLibrary(ctx,"Commander arts QA",{decks:{reviewed,recentqa:recent,unreviewed:unreleased,foundations,held,custom,wrongface:wrongFace,foil}});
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
  await exact(recentRow.locator("img[data-commander-rights-image]"));await credited(recentRow);
  const heldThumb=p.locator("#recent-held .deck-cover-full-card");
  assert.equal(await heldThumb.getAttribute("src"),uri("normal",crossover));
  await heldThumb.evaluate(img=>img.decode());
  await goto("decks");
  await exact(p.locator("#dt-reviewed .deck-tile-art img"));await credited(p.locator("#dt-reviewed"));
  assert.equal(await p.locator("#dt-unreviewed .deck-tile-art img,#dt-held .deck-tile-art img").count(),0);
  const heldCard=p.locator("#dt-held .deck-cover-full-card");
  assert.equal(await heldCard.getAttribute("src"),uri("normal",crossover));
  await heldCard.evaluate(img=>img.decode());
  assert.equal(await heldCard.evaluate(e=>getComputedStyle(e).objectFit),"contain");
  assert.equal(await p.locator("#dt-unreviewed .deck-cover-full-card").getAttribute("src"),uri("normal",wrong));
  const restored=p.locator("#dt-foundations .deck-tile-art img");
  assert.equal(await restored.getAttribute("src"),uri("art_crop",fdc));
  await restored.evaluate(i=>i.decode());
  assert.match(await p.locator("#dt-foundations [data-commander-rights]").textContent(),/^Art by Miguel Mercado · © Wizards of the Coast LLC$/);
  await goto("deck/foundations");
  assert.equal(await p.locator(".lay-art img").getAttribute("src"),uri("art_crop",fdc));
  await goto("list/foundations");
  assert.equal(await p.locator("#sec-Commander .open img").getAttribute("src"),uri("normal",fdc));
  await goto("deck/reviewed");
  await exact(p.locator(".lay-art img"));await credited(p.locator(".lay-head"));
  assert.equal(await p.locator(".lay-card img").getAttribute("src"),uri("normal",id));
  await p.getByRole("button",{name:"Open Ghoulcaller Gisa",exact:true}).tap();
  await p.getByRole("dialog",{name:"Card viewer"}).waitFor();
  assert(await p.locator(".viewer img").evaluateAll(images=>images.some(i=>/\/(large|normal)\/front\//.test(i.src)&&i.src.includes("bbd9aba4"))));
  await p.keyboard.press("Escape");
  await p.getByRole("dialog",{name:"Card viewer"}).waitFor({state:"hidden"});
  await goto("list/reviewed");
  await exact(p.locator(".decklist-commander-art img"));await credited(p.locator("#decklist-cover-rights"));
  const commander=p.locator("#sec-Commander .open");
  assert.equal(await commander.locator("img").getAttribute("src"),uri("normal",id));
  assert.equal(await p.locator("#sec-Commander [data-commander-rights]").count(),0);
  assert(await p.locator("#sec-Commander .ec-card-quick-trigger").isVisible());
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
  assert.equal(await p.locator(".decklist-commander-art img").count(),0);
  assert.equal(await p.locator("#sec-Commander .open img").getAttribute("src"),uri("normal",crossover));
  assert.equal(await p.locator("#decklist-cover-rights [data-commander-rights]").count(),0);
  await goto("list/wrongface");
  await p.locator(".decklist-title-text").filter({hasText:/^wrongface$/}).waitFor();
  assert.equal(await p.locator(".decklist-commander-art img").count(),0);
  assert.equal(await p.locator("#sec-Commander .open img").getAttribute("src"),uri("normal",id));
  await goto("list/foil");
  await p.locator(".decklist-title-text").filter({hasText:/^foil$/}).waitFor();
  assert.equal(await p.locator("#sec-Commander .open img").getAttribute("src"),uri("normal",id));
  assert.match(await p.locator("#sec-Commander .grid-finish").textContent(),/foil/i);
  await goto("deck/custom");
  await p.getByRole("button",{name:"Choose deck artwork"}).tap();
  const sheet=p.locator(".cover-art-sheet");
  assert.equal(await sheet.getByRole("button",{name:/Use commander art/}).isDisabled(),true);
  assert.equal(await sheet.locator("[data-cov]:not([data-cov='ghoulcaller-gisa'])").count(),0);
  const checked=sheet.locator("[data-cov='ghoulcaller-gisa']");
  assert.equal(await checked.locator("img").getAttribute("src"),uri("art_crop",fdc));
  const savedCover=()=>p.evaluate(()=>JSON.parse(localStorage.ec5).decks.custom.cover);
  assert.deepEqual(await savedCover(),custom.cover);
  await p.evaluate(()=>{
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==="ec5")throw Error("disposable storage refusal");
      return set.call(this,key,value);
    };
    window.restoreCoverQAStorage=()=>{Storage.prototype.setItem=set};
  });
  await checked.tap();
  await p.locator(".ec-notice-title").filter({hasText:"Couldn’t save the deck cover. Try again."}).waitFor();
  assert.deepEqual(await savedCover(),custom.cover);
  assert.equal(await p.getByText("Deck cover updated",{exact:true}).count(),0);
  await p.evaluate(()=>window.restoreCoverQAStorage());
  await checked.tap();await sheet.waitFor({state:"hidden"});
  await p.locator(".ec-notice-title").filter({hasText:"Deck cover updated"}).waitFor();
  assert.equal(await p.locator(".lay-art img").getAttribute("src"),uri("art_crop",fdc));
  await goto("decks");
  assert.equal(await p.locator("#dt-custom .deck-tile-art img").getAttribute("src"),uri("art_crop",fdc));
  assert.match(await p.locator("#dt-custom [data-commander-rights]").textContent(),/Miguel Mercado/);
  assert.equal((await savedCover()).art,uri("art_crop",fdc));
  const stored=await p.evaluate(()=>JSON.parse(localStorage.ec5).decks);
  assert.deepEqual(stored.held.cover,held.cover);
  assert.deepEqual(stored.held.pr,held.pr);
  assert.deepEqual(stored.wrongface.pr,wrongFace.pr);
  assert.deepEqual(stored.foil.pr,foil.pr);
  assert.deepEqual(stored.foundations.pr,foundations.pr);
  assert(!seen.includes(uri("art_crop",crossover))&&!seen.includes(uri("art_crop",wrong)));
  await goto("decks");
  await p.getByRole("button",{name:"New Deck"}).tap();
  await p.getByRole("button",{name:/Build from scratch/}).tap();
  await p.locator("#ndname").fill("New cover recovery QA");
  await p.locator("[data-cmdpick='gandalf-the-white']").tap();
  await p.getByRole("button",{name:"Create deck",exact:true}).tap();
  await p.waitForFunction(()=>Object.values(JSON.parse(localStorage.ec5).decks).some(d=>d.name==="New cover recovery QA"));
  const fresh=await p.evaluate(()=>Object.values(JSON.parse(localStorage.ec5).decks).find(d=>d.name==="New cover recovery QA"));
  assert.deepEqual(fresh.cmd,[gandalf]);
  await goto("decks");
  const freshCover=p.locator("#dt-"+fresh.id+" img.deck-cover-full-card");
  await freshCover.waitFor();
  await freshCover.evaluate(image=>image.decode());
  assert.match(await freshCover.getAttribute("src"),/\/normal\/|^img\//);
  await goto("deck/"+fresh.id);
  await p.locator(".lay-card img.cardimg").waitFor();
  broken=true;
  await goto("decks");
  await p.reload({waitUntil:"domcontentloaded"});
  const fallback=p.locator("#dt-reviewed .deck-cover-full-card");
  await fallback.waitFor();
  assert.equal(await fallback.getAttribute("src"),uri("normal",id));
  assert.equal(await p.locator("#dt-reviewed [data-commander-rights]").count(),0);
  await goto("list/reviewed");
  await p.locator("#sec-Commander .open img").waitFor();
  assert.equal(await p.locator("#sec-Commander .open img").getAttribute("src"),uri("normal",id));
  console.log(wk?"WebKit":"Chromium","reviewed cover, all adjacent credits, exact full-card Viewer, rights-neutral fallback and saved selections PASS");
 }finally{await browser.close();await shell.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
