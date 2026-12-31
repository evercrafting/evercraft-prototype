const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {localDenyProxy,stripNetworkHints}=require("./support/profile-deny-proxy.cjs");
const gisa="ghoulcaller-gisa",gandalf="gandalf-the-white",id="bbd9aba4-6db6-417b-8515-5617f0acdc9b";
const uri=(kind,id)=>"https://cards.scryfall.io/"+kind+"/front/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const approved=uri("art_crop",id),crossover="61741337-1f9d-42f2-8e79-c7bae436ec59";
const fdc="909e62fa-4585-495e-812b-5df56af24610",wrong="779e3944-4342-4151-9963-87e8d41fd2ff";
const secret="20094a0c-ea67-4c62-811a-5225f70d41f4",fca="0b9579d8-bc8f-4d74-bfc1-dcdd42568f79";
const safeKaalia="https://cards.scryfall.io/art/front/a/0/a0cc9eaf-c8d9-4da2-8fd8-8d423a02a3a8.webp";
const safeAdeline="https://cards.scryfall.io/art/front/1/8/18092f68-b96e-4084-9eba-b240d2195d81.webp";
const sameGisa="44d7906e-8a89-4644-acb5-46fbe97ab39f",sameKaalia="4b71d89b-7ba4-406f-8736-ac62b9864f21";
const sameGiada="d0a98f22-b1ea-4ccb-8782-bf488bcd069b",sameSkithiryx="fb073d70-e289-467a-b754-6a6ee7294e45";
const giada="bae077bd-fc8d-44d7-8c75-8dc8699c168e",skithiryx="ee0d41b3-42ce-4645-96c9-baab109033ef";
const approvedWebp=id=>uri("art",id).replace(".jpg",".webp");
const candidate=p=>({object:"card",name:"Ghoulcaller Gisa",id:p.id,oracle_id:p.oid,set:p.set,set_name:p.set_name,
 collector_number:p.cn,lang:"en",released_at:"2024-11-15",image_uris:{normal:p.normal,large:p.large,art_crop:p.art},
 layout:"normal",type_line:"Legendary Creature — Human Wizard",finishes:["nonfoil"],legalities:{commander:"legal"},
 color_identity:["B"],mana_cost:"{3}{B}{B}",cmc:5,games:["paper"],digital:false,prices:{usd:"1"}});
const pr=(uuid,set,cn,artist)=>({id:uuid,set,cn,artist,art:uri("art_crop",uuid),normal:uri("normal",uuid),large:uri("large",uuid),finish:"nonfoil"});
const deck=(id,slug,printing,opened)=>({id,kind:"import",name:id,cmd:[slug],cards:{[slug]:1,swamp:98,"sol-ring":1},
 pr:{[slug]:printing},runs:[],notes:[],tests:[],opened,created:1,edited:1,status:"complete",newAt:{}});
const reviewed=deck("reviewed",gisa,pr(id,"c14","23","Untrusted stored credit"),Date.now());
const recent=deck("recentqa",gisa,pr(id,"c14","23","Untrusted stored credit"),Date.now()-1000);
const unreleased=deck("unreviewed",gisa,pr(wrong,"cc2","2","Other artist"),Date.now()-2000);
unreleased.pr[gisa].illustration_id="3bf559f0-8cfa-48a1-973c-7a8f3c67d4b0"; // untrusted caller spoof
unreleased.cover={s:gisa,art:approved,artist:"Karla Ortiz"};
const strictAliases={
 "same-gisa":deck("same-gisa",gisa,pr(sameGisa,"cmm","161","Karla Ortiz"),Date.now()-21000),
 "same-kaalia":deck("same-kaalia","kaalia-of-the-vast",pr(sameKaalia,"cmd","206","Michael Komarck"),Date.now()-22000),
 "same-giada":deck("same-giada","giada-font-of-hope",pr(sameGiada,"plst","SNC-14","Eric Deschamps"),Date.now()-23000),
 "same-skithiryx":deck("same-skithiryx","skithiryx-the-blight-dragon",pr(sameSkithiryx,"mul","147","Kekai Kotaki"),Date.now()-24000)
};
const foundations=deck("foundations",gisa,{...pr(fdc,"fdc","6","Miguel Mercado"),
 art:uri("art",fdc)+"?1789752353"},Date.now()-2500);
const secretDeck=deck("secret-cover","kaalia-of-the-vast",pr(secret,"sld","1563","Abigail Larson"),Date.now()-17000);
const crossoverDeck=deck("crossover-cover","adeline-resplendent-cathar",pr(fca,"fca","1","Existing exact printing"),Date.now()-18000);
const wrongFace=deck("wrongface",gisa,{...pr(id,"c14","23","Karla Ortiz"),art:approved.replace("/front/","/back/")},Date.now()-5000);
const heldBrimaz="f54eb705-6326-4bac-bf0e-68d42db7a270",heldBrimazBlight="f0d31ae7-8580-402a-a917-3d626a9e1f49",heldAntiVenom="560384fe-7be0-4b93-a515-2fe687ab2492";
const namedHeld={
 "brimaz":deck("brimaz","brimaz-king-of-oreskos",pr(heldBrimaz,"bng","5","Peter Mohrbacher"),Date.now()-25000),
 "brimaz-blight":deck("brimaz-blight","brimaz-blight-of-oreskos",pr(heldBrimazBlight,"moc","2","Uriah Voth"),Date.now()-26000),
 "anti-venom":deck("anti-venom","anti-venom-horrifying-healer",pr(heldAntiVenom,"spm","1","Néstor Ossandón Leal"),Date.now()-27000)
};
crossoverDeck.name="Hero of the Light";
const missingID="b4a2c10f-c210-4984-9225-4d2eddb69051";
const missingDeck=deck("missing-exact",gisa,pr(missingID,"qa","1","Synthetic unavailable"),1);

const custom=deck("custom",gandalf,pr(crossover,"ltr","442","Kieran Yanner"),Date.now()-4000);
custom.cards[gisa]=1;
custom.pr[gisa]=pr(fdc,"fdc","6","untrusted saved artist");
custom.cover={s:gandalf,art:uri("art_crop",crossover),artist:"Kieran Yanner",n:"Stored and held"};
const foil=deck("foil",gisa,{...pr(id,"c14","23","Karla Ortiz"),finish:"foil"},Date.now()-6000);
const held=deck("held",gandalf,pr(crossover,"ltr","442","Kieran Yanner"),Date.now()-3000);
held.cover={art:uri("art_crop",crossover),artist:"Kieran Yanner",n:"Stored cover",x:.18,y:.6,zoom:1.1};

(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const deny=await localDenyProxy();
 const proxy={...deny.proxy,bypass:"127.0.0.1,localhost"};
 const browser=await(wk?webkit.launch({proxy,executablePath:process.env.EC_WEBKIT}):
  chromium.launch({proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]}));
 const shell=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?stripNetworkHints(bytes.toString("utf8")):bytes});
 try{
  const width=Number(process.env.EC_ART_TEST_WIDTH||390);
  const ctx=await browser.newContext({...(width<600?devices[wk?"iPhone 13":"Pixel 7"]:{}),viewport:{width,height:844},hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
  if(process.env.EC_ART_TEST_WIDTH==="390")await ctx.addInitScript(wk=>{
   if(wk)Object.defineProperty(navigator,"standalone",{value:true});
   else{const mm=matchMedia.bind(window);window.matchMedia=q=>q==="(display-mode: standalone)"?{matches:true}:mm(q)}
  },wk);
  await useLocalLibrary(ctx,"Commander arts QA",{decks:{reviewed,recentqa:recent,unreviewed:unreleased,foundations,held,custom,wrongface:wrongFace,foil,"missing-exact":missingDeck,"secret-cover":secretDeck,"crossover-cover":crossoverDeck,...strictAliases,...namedHeld}});
  let broken=false,retryWorks=false,reconnectWorks=false,seen=[];
  await ctx.route(u=>u.origin!==new URL(shell.base).origin,r=>{
   const url=new URL(r.request().url());
   if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"){
    const oid=(url.searchParams.get("q")||"").match(/oracleid:([a-f0-9-]+)/i)?.[1];
    if(oid){
      const rows=[candidate({...pr(id,"c14","23","Karla Ortiz"),oid,set_name:"Commander 2014"}),
                  candidate({...pr(fdc,"fdc","6","Miguel Mercado"),oid,set_name:"Foundations Commander"})];
      return r.fulfill({json:{object:"list",data:rows,has_more:false,total_cards:2},headers:{"Access-Control-Allow-Origin":"*"}});
    }
   }
   if(url.hostname!=="cards.scryfall.io")return r.abort();
   seen.push(url.href);
   if([wrong,heldBrimaz,heldBrimazBlight].some(blocked=>url.pathname.includes(blocked))&&/\/art(?:_crop)?\//.test(url.pathname)){
    console.error("UNREVIEWED_PATH",url.pathname,r.request().frame().url());
   }
   const providerDir=process.env.EC_ART_PROVIDER_DIR;
   if(url.pathname.includes(missingID)&&/\/(?:small|normal|large|png)\//.test(url.pathname))
     return r.fulfill({status:404,headers:{"Cache-Control":"no-store"},body:"Exact card unavailable"});
   const intact=url.pathname.match(/^\/normal\/front\/[a-f0-9]\/[a-f0-9]\/([a-f0-9-]+\.jpg)$/i)?.[1];
   if(providerDir&&intact&&[fca,crossover,heldAntiVenom].some(id=>intact===id+".jpg"))
     return r.fulfill({path:providerDir+"/"+intact,contentType:"image/jpeg",headers:{"Access-Control-Allow-Origin":"*","Cache-Control":"no-store"}});
   const known=url.href===safeKaalia?"kaalia":url.href===safeAdeline?"adeline":
       url.href===approvedWebp(giada)?"giada":url.href===approvedWebp(skithiryx)?"skithiryx":"";
   if(!broken&&url.href===approved&&process.env.EC_CURRENT_GISA_ART)return r.fulfill({path:process.env.EC_CURRENT_GISA_ART,contentType:"image/jpeg",headers:{"Access-Control-Allow-Origin":"*","Cache-Control":"no-store"}});
   if(url.href===uri("art_crop",fdc)&&process.env.EC_FDC_GISA_ART)return r.fulfill({path:process.env.EC_FDC_GISA_ART,contentType:"image/jpeg",headers:{"Access-Control-Allow-Origin":"*","Cache-Control":"no-store"}});
   if(url.href===approved+"?ec_art_retry=2"&&reconnectWorks&&process.env.EC_CURRENT_GISA_ART)return r.fulfill({path:process.env.EC_CURRENT_GISA_ART,contentType:"image/jpeg",headers:{"Access-Control-Allow-Origin":"*","Cache-Control":"no-store"}});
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
   const credit=loc.locator("[data-commander-rights]").first();
   assert.equal(await credit.textContent(),"Art by Karla Ortiz");
   assert.equal(await credit.getAttribute("title"),null);
   assert.equal(await credit.getAttribute("aria-label"),"Art by Karla Ortiz");
   assert.equal(await credit.getAttribute("data-full-attribution"),"Art by Karla Ortiz · © Wizards of the Coast LLC");
   assert.equal(await loc.locator("[data-full-card-caption]:visible,[data-deck-load-status]:visible").count(),0,"no full-card or failure caption alongside loaded exact art");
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
  const paintedFallback=async (box,id)=>{
   await box.waitFor();
   assert.equal(await box.locator("img[data-commander-rights-image]").count(),0);
   if(id){
     const full=box.locator("img[data-commander-full-card]");
     await full.scrollIntoViewIfNeeded();
     await box.locator("img[data-commander-full-card][data-full-card-ready]").waitFor();
     assert.equal(await full.getAttribute("src"),uri((await box.getAttribute("data-commander-cover-surface"))==="recent"?"small":"normal",id));
     assert(await full.evaluate(i=>{
       const c=getComputedStyle(i), b=i.getBoundingClientRect(), p=i.parentElement.getBoundingClientRect();
       return c.objectFit==="contain"&&c.filter==="none"&&c.clipPath==="none"&&!i.hasAttribute("data-commander-frame")
         &&b.left>=p.left-1&&b.right<=p.right+1&&b.top>=p.top-1&&b.bottom<=p.bottom+1;
     }));
   }
   const paint=await box.evaluate(el=>{const o=getComputedStyle(el);return {background:o.backgroundImage,height:el.getBoundingClientRect().height,style:el.getAttribute("style")}});
   assert(paint.height>0&&(paint.background!=="none"||await box.locator("img[data-commander-full-card]:visible").count()===1),JSON.stringify(paint));
  };
  const temporary=async(box,id,artist)=>{
   const img=box.locator("img[data-deck-decoration]");
   await img.waitFor({state:"attached"});assert.equal(await img.getAttribute("src"),uri("art_crop",id));
   await img.evaluate(i=>i.decode());
   assert.match(await box.locator("[data-commander-rights]").getAttribute("data-full-attribution"),/respective rights holders/);
   assert.equal(await box.locator("[data-commander-rights]").textContent(),"Art by "+artist);
   assert.equal(await box.locator("[data-full-card-caption]:visible").count(),0);
  };
  await temporary(p.locator("#recent-held"),crossover,"Kieran Yanner");
  await goto("decks");
  await exact(p.locator("#dt-reviewed .deck-tile-art img"));await credited(p.locator("#dt-reviewed"));
  await temporary(p.locator("#dt-held"),crossover,"Kieran Yanner");
  assert.equal(await p.locator("#dt-unreviewed img[data-deck-decoration]").count(),0);
  assert.equal(await p.locator("#dt-unreviewed [data-commander-rights]").count(),0);
  for(const key of ["unreviewed","brimaz","brimaz-blight"]){
   const tile=p.locator("#dt-"+key);
   await tile.scrollIntoViewIfNeeded();
   const expected={"unreviewed":wrong,"secret-cover":secret,"crossover-cover":fca,held:crossover,brimaz:heldBrimaz,"brimaz-blight":heldBrimazBlight,"anti-venom":heldAntiVenom};
   await paintedFallback(tile.locator(".deck-artwork-backdrop"),expected[key]);
   await tile.getByText("Selected printing · full card",{exact:true}).waitFor();
   assert.equal(await tile.locator("[data-commander-rights]").count(),0);
  }
  await temporary(p.locator("#dt-crossover-cover"),fca,"Yoshitaka Amano");
  await temporary(p.locator("#dt-anti-venom"),heldAntiVenom,"Néstor Ossandón Leal");
  const exactSecret=p.locator("#dt-secret-cover");
  await exactSecret.scrollIntoViewIfNeeded();
  const secretArt=exactSecret.locator("img[data-deck-decoration]");
  assert.equal(await secretArt.getAttribute("src"),uri("art_crop",secret));
  await secretArt.evaluate(i=>i.decode());
  assert.equal(await exactSecret.locator("[data-commander-rights]").textContent(),"Art by Abigail Larson");
  assert.equal(await exactSecret.locator("[data-full-card-caption]:visible").count(),0);
  for(const [key,source,artist] of [["same-gisa",approved,"Karla Ortiz"],["same-kaalia",safeKaalia,"Michael Komarck"],
    ["same-giada",approvedWebp(giada),"Eric Deschamps"],["same-skithiryx",approvedWebp(skithiryx),"Kekai Kotaki"]]){
   const tile=p.locator("#dt-"+key),cover=tile.locator("img[data-deck-decoration]");
   await tile.scrollIntoViewIfNeeded();
   assert.equal(await cover.getAttribute("src"),source);
   await cover.evaluate(i=>i.decode());
   assert.match(await tile.locator("[data-commander-rights]").textContent(),new RegExp(artist));
  }
  await goto("deck/missing-exact"); await p.locator(".decklist-commander-art").waitFor({state:"attached"});
  await p.locator("#decklist-cover-rights [data-deck-cover-fallback]").waitFor({state:"attached"});
  assert(await p.locator(".decklist-commander-art").evaluate(el=>getComputedStyle(el).backgroundImage!=="none"));
  await goto("decks");
  assert.equal(await p.locator(".deck-cover-full-card,.deck-cover-unavailable").count(),0);
  const restored=p.locator("#dt-foundations .deck-tile-art img");
  assert.equal(await restored.getAttribute("src"),uri("art_crop",fdc));
  await restored.evaluate(i=>i.decode());
  assert.equal(await p.locator("#dt-foundations [data-commander-rights]").textContent(),"Art by Miguel Mercado");
  assert.equal(await p.locator("#dt-foundations [data-commander-rights]").getAttribute("data-full-attribution"),"Art by Miguel Mercado · © Wizards of the Coast LLC");
  await goto("deck/foundations");
  assert.equal(await p.locator(".decklist-commander-art img[data-deck-decoration]").getAttribute("src"),uri("art_crop",fdc));
  await goto("list/foundations");
  assert.equal(await p.locator("#sec-Commander .open img").getAttribute("src"),uri("normal",fdc));
  await goto("deck/reviewed");
  await exact(p.locator(".decklist-commander-art img[data-deck-decoration]"));await credited(p.locator("#decklist-cover-rights"));
  assert.equal(await p.locator("#listmain #sec-Commander [data-card] img").getAttribute("src"),uri("normal",id));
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
  assert.equal(await p.locator(".decklist-commander-art img[data-deck-decoration]").getAttribute("src"),uri("art_crop",crossover));
  assert.equal(await p.locator("#sec-Commander .open img").getAttribute("src"),uri("normal",crossover));
  assert.match(await p.locator("#decklist-cover-rights [data-commander-rights]").getAttribute("data-full-attribution"),/respective rights holders/);
  await goto("list/wrongface");
  await p.locator(".decklist-title-text").filter({hasText:/^wrongface$/}).waitFor();
  await paintedFallback(p.locator(".decklist-commander-art"));
  await p.locator("#decklist-cover-rights [data-full-card-caption]").waitFor({state:"attached"});
  assert.equal(await p.locator("#decklist-cover-rights [data-commander-rights]").count(),0);
  assert.equal(await p.locator("#sec-Commander .open img").getAttribute("src"),uri("normal",id));
  await goto("list/foil");
  await p.locator(".decklist-title-text").filter({hasText:/^foil$/}).waitFor();
  assert.equal(await p.locator("#sec-Commander .open img").getAttribute("src"),uri("normal",id));
  assert.match(await p.locator("#sec-Commander .grid-finish").textContent(),/foil/i);
  await goto("deck/custom");
  await temporary(p.locator("#decklist-cover-rights"),crossover,"Kieran Yanner");
  assert.equal(await p.locator(".decklist-commander-art img[data-commander-full-card]").count(),0);
  assert.equal(await p.locator("#listmain #sec-Commander [data-card] img").getAttribute("src"),uri("normal",crossover));
  await p.locator("#decklist-cover-rights [data-commander-rights]").waitFor({state:"attached"});
  assert.equal(await p.locator('header.bar [data-a="cover"], .cover-art-sheet').count(),0,
    "no manual background picture button or Commander artwork sheet");
  const savedCover=()=>p.evaluate(()=>JSON.parse(localStorage.ec5).decks.custom.cover);
  assert.deepEqual(await savedCover(),custom.cover);
  await goto("list/reviewed");
  await p.locator("#sec-Commander .ec-card-quick-trigger").tap();
  await p.getByRole("button",{name:"Change printing or finish",exact:true}).tap();
  const picker=p.locator(".exact-printing-picker");
  await picker.locator('[data-pid="'+fdc+'"]').tap().catch(async err=>{console.error(await picker.innerText());throw err});
  await picker.getByRole("button",{name:/Use this printing/}).tap();
  await p.waitForFunction(source=>document.querySelector(".decklist-commander-art img")?.getAttribute("src")===source,uri("art_crop",fdc));
  assert.match(await p.locator("#decklist-cover-rights [data-commander-rights]").textContent(),/Miguel Mercado/);
  await p.evaluate(()=>window.__strictArtSwitchToken="same-shell");
  const changed=async (scope,prefix="")=>{
   const layer=scope.locator(prefix+'img[data-deck-decoration]');
   await layer.waitFor({state:"attached"});
   assert.equal(await layer.getAttribute("src"),uri("art_crop",fdc));
   await layer.evaluate(img=>img.decode());
   assert.equal(await scope.locator("[data-full-card-caption]:visible,[data-deck-load-status]:visible").count(),0);
  };
  await goto("deck/reviewed");
  await changed(p.locator(".decklist-commander-art"));
  assert.equal(await p.locator("#listmain #sec-Commander [data-card] img").getAttribute("src"),uri("normal",fdc));
  await goto("decks");
  await changed(p.locator("#dt-reviewed"));
  await goto("home");
  await changed(p.getByRole("region",{name:"Last Opened"}).locator("#dt-reviewed"));
  await goto("deck/recentqa");
  await p.locator("#listmain .decklist-title-text").filter({hasText:/^recentqa$/}).waitFor();
  await goto("home");
  await changed(p.locator("#recent-reviewed"));
  assert.equal(await p.evaluate(()=>window.__strictArtSwitchToken),"same-shell");
  const savedDraftPlate=await p.evaluate(()=>JSON.parse(localStorage.ec5).decks.reviewed.pr);
  assert.deepEqual(savedDraftPlate,reviewed.pr);
  await goto("list/reviewed");
  await p.locator("#ubundo").tap();
  await p.waitForFunction(source=>document.querySelector(".decklist-commander-art img")?.getAttribute("src")===source,approved);
  const stored=await p.evaluate(()=>JSON.parse(localStorage.ec5).decks);
  assert.deepEqual(stored.reviewed.pr,reviewed.pr);
  assert.deepEqual(stored.custom.cover,custom.cover);
  assert.deepEqual(stored.unreviewed.cover,unreleased.cover);
  assert.deepEqual(stored.held.cover,held.cover);
  assert.deepEqual(stored.held.pr,held.pr);
  assert.deepEqual(stored.wrongface.pr,wrongFace.pr);
  assert.deepEqual(stored.foil.pr,foil.pr);
  assert.deepEqual(stored.foundations.pr,foundations.pr);
  assert.deepEqual(stored["secret-cover"].pr,secretDeck.pr);
  assert.deepEqual(stored["crossover-cover"].pr,crossoverDeck.pr);
  for(const blocked of [wrong,heldBrimaz,heldBrimazBlight]){const unexpected=seen.filter(src=>src.includes(blocked)&&/\/art(?:_crop)?\//.test(src));assert.deepEqual(unexpected,[],"Unreviewed decorative requests");}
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
  await goto("decks");await p.locator("#dt-"+fresh.id).waitFor();
  await goto("deck/"+fresh.id);
  await p.locator("#listmain #sec-Commander [data-card] img.cardimg").waitFor();

  // The owner's exact FCA printing now shows its own licensed crop across
  // every decorative surface, retaining its complete playable card in Overview.
  await p.evaluate(()=>{
    const state=JSON.parse(localStorage.ec5);
    state.decks["crossover-cover"].opened=Date.now()+50000;
    localStorage.ec5=JSON.stringify(state);
  });
  const nextScene=async hash=>{
    await p.goto(shell.base+"#/"+hash,{waitUntil:"domcontentloaded"});
    await p.reload({waitUntil:"domcontentloaded"});
  };
  await nextScene("home");await temporary(p.locator("#dt-crossover-cover.home-resume-tile"),fca,"Yoshitaka Amano");
  await nextScene("decks");await temporary(p.locator("#dt-crossover-cover.library-cover"),fca,"Yoshitaka Amano");
  await nextScene("deck/crossover-cover");await temporary(p.locator("#decklist-cover-rights"),fca,"Yoshitaka Amano");
  const heroFull=p.locator("#listmain #sec-Commander [data-card] img");
  await heroFull.waitFor();
  assert.equal(await heroFull.getAttribute("src"),uri("normal",fca));
  if(process.env.EC_ART_OBSERVATIONS)await p.screenshot({path:process.env.EC_ART_OBSERVATIONS+"/restored-fca-overview-"+(wk?"webkit":"chromium")+"-"+width+".png"});

  broken=true;retryWorks=true;
  await goto("deck/reviewed");await p.getByRole("button",{name:"Open Ghoulcaller Gisa",exact:true}).waitFor();
  await p.reload({waitUntil:"domcontentloaded"});
  const hero=p.locator(".decklist-commander-art img[data-deck-decoration]");
  await hero.waitFor({state:"attached"});
  await p.waitForFunction(()=>document.querySelector(".decklist-commander-art img[data-deck-decoration]")?.complete&&document.querySelector(".decklist-commander-art img[data-deck-decoration]")?.naturalWidth>0).catch(async err=>{
   console.error("Hero retry observation",await hero.evaluate(i=>({src:i.getAttribute("src"),w:i.naturalWidth,c:i.complete,d:{...i.dataset},online:navigator.onLine})),seen.filter(u=>u.includes(id)).slice(-12));throw err;
  });
  assert.equal(await hero.getAttribute("src"),approved+"?ec_art_retry=1");
  assert.equal(await hero.getAttribute("data-deck-art-failed"),null);
  await credited(p.locator("#decklist-cover-rights"));
  retryWorks=false;
  await p.reload({waitUntil:"domcontentloaded"});
  await p.locator(".decklist-commander-art img[data-deck-decoration][data-deck-art-failed][data-deck-retried]").waitFor({state:"attached"}).catch(async e=>{console.error(await hero.evaluate(i=>[i.src,i.complete,i.naturalWidth,{...i.dataset}]),seen.filter(x=>x.includes(id)).slice(-18));throw e});
  assert.equal(await hero.evaluate(img=>getComputedStyle(img).visibility),"hidden");
  assert(await p.locator(".decklist-commander-art").evaluate(el=>getComputedStyle(el).backgroundImage!=="none"));
  assert.equal(await p.locator("#listmain #sec-Commander [data-card] img").getAttribute("src"),uri("normal",id));
  const reconnectSource=approved+"?ec_art_retry=2";
  const retryCount=()=>seen.filter(source=>source===reconnectSource).length;
  async function reconnect(){
    await ctx.setOffline(true);
    await p.waitForFunction(()=>!navigator.onLine);
    await ctx.setOffline(false);
    await p.waitForFunction(()=>navigator.onLine);
  }
  await p.locator(".decklist-commander-art img[data-deck-decoration][data-deck-art-retry-settled]").waitFor({state:"attached"});
  await p.evaluate(()=>{window.__reconnectProof={hero:document.querySelector(".decklist-commander-art img[data-deck-decoration]")};window.dispatchEvent(new Event("online"));document.dispatchEvent(new Event("visibilitychange"));});
  assert.equal(await hero.getAttribute("data-deck-retried"),"1","ordinary callbacks cannot retry when the connection never dropped");
  assert.equal(retryCount(),0);
  reconnectWorks=true;
  await p.evaluate(()=>Object.defineProperty(document,"hidden",{configurable:true,value:true}));
  await reconnect();
  assert.equal(await hero.getAttribute("data-deck-retried"),"1","background reconnect waits until the app is visible");
  await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event("visibilitychange"));});
  await p.waitForFunction(()=>document.querySelector(".decklist-commander-art img[data-deck-decoration][data-deck-retried='2']")?.naturalWidth>0);
  assert.equal(await hero.getAttribute("src"),reconnectSource);
  assert.equal(await hero.getAttribute("data-deck-art-failed"),null);
  assert(await p.evaluate(()=>window.__reconnectProof.hero===document.querySelector(".decklist-commander-art img[data-deck-decoration]")),"no shell reload or redraw");
  assert.equal(retryCount(),1);
  await credited(p.locator("#decklist-cover-rights"));
  assert.equal(await p.locator("#listmain #sec-Commander [data-card] img").getAttribute("src"),uri("normal",id));
  reconnectWorks=false;
  await p.reload({waitUntil:"domcontentloaded"});
  await p.locator(".decklist-commander-art img[data-deck-decoration][data-deck-art-retry-settled][data-deck-retried='1']").waitFor({state:"attached"});
  await reconnect();
  await p.locator(".decklist-commander-art img[data-deck-decoration][data-deck-art-retry-settled][data-deck-retried='2']").waitFor({state:"attached"});
  assert.equal(await hero.evaluate(img=>getComputedStyle(img).visibility),"hidden");
  assert(await p.locator(".decklist-commander-art").evaluate(el=>getComputedStyle(el).backgroundImage!=="none"));
  const exhausted=retryCount();
  await reconnect();
  await p.evaluate(()=>{window.dispatchEvent(new Event("online"));document.dispatchEvent(new Event("visibilitychange"));});
  assert.equal(await hero.getAttribute("data-deck-retried"),"2","no retry budget after the second failure");
  assert.equal(retryCount(),exhausted);
  await goto("list/reviewed");
  assert.equal(await p.locator("#sec-Commander .open img").getAttribute("src"),uri("normal",id));
  console.log(wk?"WebKit":"Chromium","reviewed cover, all adjacent credits, exact full-card Viewer, rights-neutral fallback and saved selections PASS");
 }finally{await browser.close();await shell.close();await deny.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
