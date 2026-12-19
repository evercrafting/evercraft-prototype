const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const gisa="ghoulcaller-gisa",gandalf="gandalf-the-white",id="bbd9aba4-6db6-417b-8515-5617f0acdc9b";
const uri=(kind,id)=>"https://cards.scryfall.io/"+kind+"/front/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const approved=uri("art_crop",id),crossover="61741337-1f9d-42f2-8e79-c7bae436ec59";
const fdc="909e62fa-4585-495e-812b-5df56af24610",wrong="779e3944-4342-4151-9963-87e8d41fd2ff";
const secret="20094a0c-ea67-4c62-811a-5225f70d41f4",fca="0b9579d8-bc8f-4d74-bfc1-dcdd42568f79";
const safeKaalia="https://cards.scryfall.io/art/front/a/0/a0cc9eaf-c8d9-4da2-8fd8-8d423a02a3a8.webp";
const safeAdeline="https://cards.scryfall.io/art/front/1/8/18092f68-b96e-4084-9eba-b240d2195d81.webp";
const pr=(uuid,set,cn,artist)=>({id:uuid,set,cn,artist,art:uri("art_crop",uuid),normal:uri("normal",uuid),large:uri("large",uuid),finish:"nonfoil"});
const deck=(id,slug,printing,opened)=>({id,kind:"import",name:id,cmd:[slug],cards:{[slug]:1,swamp:98,"sol-ring":1},
 pr:{[slug]:printing},runs:[],notes:[],tests:[],opened,created:1,edited:1,status:"complete",newAt:{}});
const reviewed=deck("reviewed",gisa,pr(id,"c14","23","Untrusted stored credit"),Date.now());
const recent=deck("recentqa",gisa,pr(id,"c14","23","Untrusted stored credit"),Date.now()-1000);
const unreleased=deck("unreviewed",gisa,pr(wrong,"cc2","2","Other artist"),Date.now()-2000);
const foundations=deck("foundations",gisa,{...pr(fdc,"fdc","6","Miguel Mercado"),
 art:uri("art",fdc)+"?1789752353"},Date.now()-2500);
const secretDeck=deck("secret-cover","kaalia-of-the-vast",pr(secret,"sld","1563","Abigail Larson"),Date.now()-17000);
const crossoverDeck=deck("crossover-cover","adeline-resplendent-cathar",pr(fca,"fca","1","Existing exact printing"),Date.now()-18000);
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
  await useLocalLibrary(ctx,"Commander arts QA",{decks:{reviewed,recentqa:recent,unreviewed:unreleased,foundations,held,custom,wrongface:wrongFace,foil,"secret-cover":secretDeck,"crossover-cover":crossoverDeck}});
  let broken=false,retryWorks=false,reconnectWorks=false,seen=[];
  await ctx.route(u=>u.origin!==new URL(shell.base).origin,r=>{
   const url=new URL(r.request().url());
   if(url.hostname!=="cards.scryfall.io")return r.abort();
   seen.push(url.href);
   if([crossover,wrong,fca,secret].some(blocked=>url.pathname.includes(blocked))&&/\/art(?:_crop)?\//.test(url.pathname)){
    console.error("UNREVIEWED_PATH",url.pathname,r.request().frame().url());
   }
   const providerDir=process.env.EC_ART_PROVIDER_DIR;
   const known=url.href===safeKaalia?"kaalia":url.href===safeAdeline?"adeline":"";
   if(providerDir&&known)return r.fulfill({path:providerDir+"/"+known+".webp",contentType:"image/webp",headers:{"Access-Control-Allow-Origin":"*"}});
   if(broken&&url.href===approved)return r.fulfill({status:404,headers:{"Access-Control-Allow-Origin":"*","Cache-Control":"no-store"},body:"Missing art"});
   if(url.href===approved+"?ec_art_retry=1"){
     if(!retryWorks)return r.fulfill({status:503,headers:{"Access-Control-Allow-Origin":"*","Cache-Control":"no-store"},body:"Unavailable"});
     const path=process.env.EC_CURRENT_GISA_ART;
     if(path)return r.fulfill({path,contentType:"image/jpeg",headers:{"Access-Control-Allow-Origin":"*","Cache-Control":"no-store"}});
   }
   if(url.href===approved+"?ec_art_retry=2"&&!reconnectWorks)return r.fulfill({status:503,headers:{"Access-Control-Allow-Origin":"*","Cache-Control":"no-store"},body:"Unavailable after reconnect"});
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
  const paintedFallback=async box=>{
   await box.waitFor();
   assert.equal(await box.locator("img").count(),0);
   const paint=await box.evaluate(el=>{const o=getComputedStyle(el);return {background:o.backgroundImage,height:el.getBoundingClientRect().height,style:el.getAttribute("style")}});
   assert(paint.background!=="none"&&paint.height>0,JSON.stringify(paint));
  };
  await paintedFallback(p.locator("#recent-held .deck-artwork-backdrop"));
  await goto("decks");
  await exact(p.locator("#dt-reviewed .deck-tile-art img"));await credited(p.locator("#dt-reviewed"));
  await paintedFallback(p.locator("#dt-held .deck-artwork-backdrop"));
  assert.equal(await p.locator("#dt-unreviewed img[data-deck-decoration]").getAttribute("src"),approved);
  assert.match(await p.locator("#dt-unreviewed [data-commander-rights]").textContent(),/Alternate illustration/);
  for(const [id,source,artist] of [["secret-cover",safeKaalia,"Michael Komarck"],["crossover-cover",safeAdeline,"Bryan Sola"]]){
   const cover=p.locator("#dt-"+id+" img[data-deck-decoration]");
   await cover.scrollIntoViewIfNeeded();
   assert.equal(await cover.getAttribute("src"),source);
   await p.waitForFunction(id=>{const d=document.querySelector("#dt-"+id+" img[data-deck-decoration]");return d?.complete&&d.naturalWidth>0},id);
   const credit=await p.locator("#dt-"+id+" [data-commander-rights]").textContent();
   assert(credit.includes(artist)&&credit.includes("Alternate illustration"));
  }
  assert.equal(await p.locator(".deck-cover-full-card,.deck-cover-unavailable").count(),0);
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
  await paintedFallback(p.locator(".decklist-commander-art"));
  assert.equal(await p.locator("#sec-Commander .open img").getAttribute("src"),uri("normal",crossover));
  assert.equal(await p.locator("#decklist-cover-rights [data-commander-rights]").count(),0);
  await goto("list/wrongface");
  await p.locator(".decklist-title-text").filter({hasText:/^wrongface$/}).waitFor();
  assert.equal(await p.locator(".decklist-commander-art img").getAttribute("src"),approved);
  assert.match(await p.locator("#decklist-cover-rights").textContent(),/Alternate illustration/);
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
  assert.deepEqual(stored["secret-cover"].pr,secretDeck.pr);
  assert.deepEqual(stored["crossover-cover"].pr,crossoverDeck.pr);
  for(const blocked of [crossover,wrong,fca,secret]){const unexpected=seen.filter(src=>src.includes(blocked)&&/\/art(?:_crop)?\//.test(src));assert.deepEqual(unexpected,[],"Unreviewed decorative requests");}
  await goto("decks");
  await p.getByRole("button",{name:"New Deck"}).tap();
  await p.getByRole("button",{name:/Build from scratch/}).tap();
  await p.locator("#ndname").fill("New cover recovery QA");
  await p.locator("[data-cmdpick='gandalf-the-white']").tap();
  await p.getByRole("button",{name:"Create deck",exact:true}).tap();
  await p.waitForFunction(()=>Object.values(JSON.parse(localStorage.ec5).decks).some(d=>d.name==="New cover recovery QA"));
  const fresh=await p.evaluate(()=>Object.values(JSON.parse(localStorage.ec5).decks).find(d=>d.name==="New cover recovery QA"));
  assert.deepEqual(fresh.cmd,[gandalf]);
  await p.waitForURL("**/#/list/"+fresh.id,{waitUntil:"domcontentloaded"});
  await p.locator("#sec-Commander .open img").waitFor();
  await goto("decks");await paintedFallback(p.locator("#dt-"+fresh.id+" .deck-artwork-backdrop"));
  await goto("deck/"+fresh.id);
  await paintedFallback(p.locator(".lay-art"));
  await p.locator(".lay-card img.cardimg").waitFor();

  broken=true;retryWorks=true;
  await goto("deck/reviewed");await p.getByRole("button",{name:"Open Ghoulcaller Gisa",exact:true}).waitFor();
  await p.reload({waitUntil:"domcontentloaded"});
  const hero=p.locator(".lay-art img[data-deck-decoration]");
  await hero.waitFor({state:"attached"});
  await p.waitForFunction(()=>document.querySelector(".lay-art img")?.complete&&document.querySelector(".lay-art img")?.naturalWidth>0).catch(async err=>{
   console.error("Hero retry observation",await hero.evaluate(i=>({src:i.getAttribute("src"),w:i.naturalWidth,c:i.complete,d:{...i.dataset},online:navigator.onLine})),seen.filter(u=>u.includes(id)).slice(-12));throw err;
  });
  assert.equal(await hero.getAttribute("src"),approved+"?ec_art_retry=1");
  assert.equal(await hero.getAttribute("data-deck-art-failed"),null);
  await credited(p.locator(".lay-head"));
  retryWorks=false;
  await p.reload({waitUntil:"domcontentloaded"});
  await p.locator(".lay-art img[data-deck-art-failed][data-deck-retried]").waitFor({state:"attached"}).catch(async e=>{console.error(await hero.evaluate(i=>[i.src,i.complete,i.naturalWidth,{...i.dataset}]),seen.filter(x=>x.includes(id)).slice(-18));throw e});
  assert.equal(await hero.evaluate(img=>getComputedStyle(img).visibility),"hidden");
  assert(await p.locator(".lay-art").evaluate(el=>getComputedStyle(el).backgroundImage!=="none"));
  assert.equal(await p.locator(".lay-card img").getAttribute("src"),uri("normal",id));
  const reconnectSource=approved+"?ec_art_retry=2";
  const retryCount=()=>seen.filter(source=>source===reconnectSource).length;
  async function reconnect(){
    await ctx.setOffline(true);
    await p.waitForFunction(()=>!navigator.onLine);
    await ctx.setOffline(false);
    await p.waitForFunction(()=>navigator.onLine);
  }
  await p.locator(".lay-art img[data-deck-art-retry-settled]").waitFor({state:"attached"});
  await p.evaluate(()=>{window.__reconnectProof={hero:document.querySelector(".lay-art img")};window.dispatchEvent(new Event("online"));document.dispatchEvent(new Event("visibilitychange"));});
  assert.equal(await hero.getAttribute("data-deck-retried"),"1","ordinary callbacks cannot retry when the connection never dropped");
  assert.equal(retryCount(),0);
  reconnectWorks=true;
  await p.evaluate(()=>Object.defineProperty(document,"hidden",{configurable:true,value:true}));
  await reconnect();
  assert.equal(await hero.getAttribute("data-deck-retried"),"1","background reconnect waits until the app is visible");
  await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event("visibilitychange"));});
  await p.waitForFunction(()=>document.querySelector(".lay-art img[data-deck-retried='2']")?.naturalWidth>0);
  assert.equal(await hero.getAttribute("src"),reconnectSource);
  assert.equal(await hero.getAttribute("data-deck-art-failed"),null);
  assert(await p.evaluate(()=>window.__reconnectProof.hero===document.querySelector(".lay-art img")),"no shell reload or redraw");
  assert.equal(retryCount(),1);
  await credited(p.locator(".lay-head"));
  assert.equal(await p.locator(".lay-card img").getAttribute("src"),uri("normal",id));
  reconnectWorks=false;
  await p.reload({waitUntil:"domcontentloaded"});
  await p.locator(".lay-art img[data-deck-art-retry-settled][data-deck-retried='1']").waitFor({state:"attached"});
  await reconnect();
  await p.locator(".lay-art img[data-deck-art-retry-settled][data-deck-retried='2']").waitFor({state:"attached"});
  assert.equal(await hero.evaluate(img=>getComputedStyle(img).visibility),"hidden");
  assert(await p.locator(".lay-art").evaluate(el=>getComputedStyle(el).backgroundImage!=="none"));
  const exhausted=retryCount();
  await reconnect();
  await p.evaluate(()=>{window.dispatchEvent(new Event("online"));document.dispatchEvent(new Event("visibilitychange"));});
  assert.equal(await hero.getAttribute("data-deck-retried"),"2","no retry budget after the second failure");
  assert.equal(retryCount(),exhausted);
  await goto("list/reviewed");
  assert.equal(await p.locator("#sec-Commander .open img").getAttribute("src"),uri("normal",id));
  console.log(wk?"WebKit":"Chromium","reviewed cover, all adjacent credits, exact full-card Viewer, rights-neutral fallback and saved selections PASS");
 }finally{await browser.close();await shell.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
