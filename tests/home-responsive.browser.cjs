const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium",width=Number(process.env.EVERCRAFT_QA_WIDTH||390);
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{browser=await(engine==="webkit"?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));}
 catch(error){await host.close();throw error;}
 try{
  const context=await browser.newContext({...width<1024?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{},viewport:{width,height:width>=650?950:844},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
  if(process.env.EVERCRAFT_NAV_INSTALLED==="1")await context.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  await useLocalLibrary(context,"Home responsive fixture");
  await context.addInitScript(()=>{
   const fetchOriginal=window.fetch.bind(window);
   window.fetch=(input,options)=>{
    const url=new URL(input instanceof Request?input.url:String(input),location.href);
    if(/^https?:$/.test(url.protocol)&&url.origin!==location.origin)return Promise.resolve(new Response("{}",{status:503,headers:{"content-type":"application/json"}}));
    return fetchOriginal(input,options);
   };
  });
  await context.route(url=>url.origin!==new URL(host.base).origin,r=>{
   if(r.request().resourceType()==="image"&&r.request().url().includes("cards.scryfall.io/"))return r.fulfill({status:200,contentType:"image/webp",path:path.join(process.cwd(),"img/ghoulcaller-gisa-art.webp")});
   return r.fulfill({status:503,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:"{}"});
  });
  const page=await context.newPage();page.setDefaultTimeout(18000);
  const errors=[];page.on("pageerror",error=>errors.push(error.message));
  await page.goto(host.base+"#/list/gisa");await page.getByRole("button",{name:"Decklist options",exact:true}).waitFor();
  await page.evaluate(()=>{
   const state=JSON.parse(localStorage.ec5),template=state.decks.gisa;
   for(let i=0;i<4;i++){const id="home-responsive-"+i;state.decks[id]={...template,id,kind:"personal",name:i===3?"An exceptionally long commander deck title that must remain completely readable":"Home fixture "+i,opened:Date.now()+i,created:i+1,runs:[]};}
   state.pins=["home-responsive-3"];localStorage.ec5=JSON.stringify(state);
  });
  await page.goto(host.base+"?home-responsive#/home");
  const screen=page.locator("main.home-page"),featured=page.locator("#dt-home-responsive-3"),banner=page.locator(".home-original-art img");
  await featured.waitFor();await banner.evaluate(img=>img.decode());await page.evaluate(()=>document.fonts.ready);
  const originalDecks=await page.evaluate(()=>Object.keys(JSON.parse(localStorage.ec5).decks).sort());
  const art=featured.locator(".deck-tile-art img:not([hidden])").first(),originalArt=await art.getAttribute("src");
  assert.match(await banner.getAttribute("src"),/mountain-kingdom-888\.webp$/);
  const geometry=await screen.evaluate(root=>{
   const box=e=>e.getBoundingClientRect(),tile=root.querySelector(".home-resume-tile"),art=box(tile.querySelector(".deck-tile-art")),title=box(tile.querySelector("h2")),menu=box(tile.querySelector(".dt-more")),header=box(root.querySelector(".home-original-art")),workspace=box(root.querySelector(".home-workspace"));
   const range=document.createRange();range.selectNodeContents(tile.querySelector("h2"));const titleText=range.getBoundingClientRect(),meta=box(tile.querySelector(".dt-meta"));
   const overlap=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
   return {wide:root.clientWidth,overflow:root.scrollWidth>root.clientWidth+1||tile.scrollWidth>tile.clientWidth+1,artTitleOverlap:overlap(art,title),artWidth:art.width,tileWidth:box(tile).width,artPosition:getComputedStyle(tile.querySelector(".deck-tile-art")).position,gradient:getComputedStyle(tile.querySelector(".deck-tile-art"),"::after").backgroundImage,menuTitleOverlap:overlap(menu,title),titleTextVisible:titleText.bottom<=title.bottom+1&&titleText.top>=title.top-1,titleMetaOverlap:overlap(titleText,meta),titleClamped:!["", "none"].includes(getComputedStyle(tile.querySelector("h2")).webkitLineClamp),menu:[menu.width,menu.height],header:header.bottom,workspace:workspace.top,headerWidth:header.width,workspaceLeft:workspace.left,headerLeft:header.left,radius:getComputedStyle(tile).borderTopLeftRadius, titleSize:parseFloat(getComputedStyle(tile.querySelector("h2")).fontSize), headingOrder:box(root.querySelector(".home-resume-section")).top<box(root.querySelector(".home-workspace-actions")).top, actionSize:[...root.querySelectorAll(".home-workspace-actions button")].map(el=>box(el).height)};
  });
  assert(!geometry.overflow&&!geometry.menuTitleOverlap&&!geometry.titleClamped&&geometry.titleTextVisible&&!geometry.titleMetaOverlap,JSON.stringify(geometry));assert(geometry.menu.every(n=>n>=44)&&geometry.actionSize.every(n=>n>=44));
  assert(geometry.artTitleOverlap&&geometry.artWidth>=geometry.tileWidth-2&&geometry.artPosition==="absolute"&&geometry.gradient.includes("linear-gradient"),"compact resume retains original cinematic art and fade");
  // Measure the actual dashboard geometry while allowing a long title and metadata to expand it.
  const density=await screen.evaluate(root=>{
    const b=e=>e.getBoundingClientRect(),tile=root.querySelector(".home-resume-tile"),section=root.querySelector(".home-resume-section"),actions=root.querySelector(".home-workspace-actions"),recent=root.querySelector(".home-recent"),row=recent.querySelector(".recent-deck"),thumb=row.querySelector(".recent-deck-art"),heading=recent.querySelector(".vh2");
    return {inset:b(tile).left-b(section).left,ratio:getComputedStyle(tile,"::before").aspectRatio,actionGap:b(actions).top-b(tile).bottom,actionInset:b(actions).left-b(section).left,sectionGap:b(recent).top-b(actions).bottom,rowHeight:b(row).height,thumbWidth:b(thumb).width,headingDelta:Math.abs(b(heading).left-b(row).left),headingGap:b(row).top-b(heading).bottom,creditGap:b(tile.querySelector(".dt-cr")).top-b(tile.querySelector(".dt-meta")).bottom};
  });
  assert(Math.abs(density.inset-16)<=1&&Math.abs(density.actionInset-16)<=1&&Math.abs(density.actionGap-12)<=1,JSON.stringify(density));
  assert.equal(density.ratio,"16 / 9");assert(density.creditGap>=-1,JSON.stringify(density));
  assert(density.rowHeight>=64&&density.thumbWidth>=63&&density.thumbWidth<=81&&density.headingDelta<=1,JSON.stringify(density));
  if(width<650)assert(Math.abs(density.sectionGap-24)<=1&&Math.abs(density.headingGap-12)<=1,JSON.stringify(density));
  assert.equal(geometry.radius,"20px");assert(geometry.titleSize>=20&&geometry.headingOrder,"restore the original title size and resume-first hierarchy");
  // The approved shared cinematic header (0be97b1d9bd7) spans both
   // desktop grid tracks. The workspace begins below it, never beside it.
   if(width>=650){
    assert(geometry.wide>=Math.min(width,1120)-3&&geometry.headerWidth>=geometry.wide-3,JSON.stringify(geometry));
    assert(Math.abs(geometry.workspace-geometry.header-24)<=1&&Math.abs(geometry.workspaceLeft-geometry.headerLeft)<=1,JSON.stringify(geometry));
   }
  else assert(geometry.workspace>=geometry.header-1);
  if(process.env.EVERCRAFT_HOME_RESPONSIVE_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_HOME_RESPONSIVE_SCREEN,scale:"css"});
  await page.getByRole("button",{name:"New Deck",exact:true}).click();
  await page.getByRole("button",{name:/Build from scratch/}).waitFor();
  await page.getByRole("button",{name:"Close New Deck"}).click();
  await page.getByRole("button",{name:"Import Deck",exact:true}).click();
  await page.waitForFunction(()=>location.hash.startsWith("#/import"));await page.getByLabel("Paste your decklist",{exact:true}).waitFor();
  await page.goBack();await featured.waitFor();
  await featured.getByRole("button",{name:/More for/}).click();
  await page.getByRole("button",{name:/Unpin/}).waitFor();await page.keyboard.press("Escape");
  assert.equal(await featured.locator(".deck-tile-art img:not([hidden])").first().getAttribute("src"),originalArt);
  assert.deepEqual(await page.evaluate(()=>Object.keys(JSON.parse(localStorage.ec5).decks).sort()),originalDecks);
  assert.equal(await page.locator(".home-discover a[aria-label='Explore Commanders']").count(),1);
  assert.equal(await page.locator(".evercraft-footer-panel a").count()>0,true);
  const dock=page.locator("#capnav.tabs");assert.equal(await dock.locator("a,button").count(),5);
  await dock.getByRole("button",{name:"Explore",exact:true}).click();await page.locator("#explore-layer").waitFor();
  assert.match(await page.locator("#explore-layer .explore-art").getAttribute("src"),/uncharted-seas/);
  await page.locator(".explore-exit").click();await page.locator("#explore-layer").waitFor({state:"detached"});
  assert.deepEqual(errors,[]);
  console.log(engine,width,"PASS Home 2.0 exact artwork, compact resume, direct create/import, existing Explore overlay and unchanged local decks");
 }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
