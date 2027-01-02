const assert=require("node:assert/strict");
const path=require("node:path");
const layoutTargets=require("./support/responsive-layout-targets.cjs").loadTargets();
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {assertNativeTouchCallout,assertTouchRouteAdmission,assertSharedTapFeedback,assertSharedTapRestored}=require("./support/native-touch-callout.cjs");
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
   for(let i=0;i<5;i++){const id="home-responsive-"+i;state.decks[id]={...template,id,kind:"personal",name:i>=3?"An exceptionally long commander deck title that must remain completely readable":"Home fixture "+i,opened:Date.now()+i,created:i+1,runs:[]};}
   state.pins=["home-responsive-4"];localStorage.ec5=JSON.stringify(state);
  });
  await page.goto(host.base+"?home-responsive#/home");
  const screen=page.locator("main.home-page"),featured=page.locator("#dt-home-responsive-4"),banner=page.locator(".home-original-art img");
  await featured.waitFor();await banner.evaluate(img=>img.decode());await page.evaluate(()=>document.fonts.ready);
  const originalDecks=await page.evaluate(()=>Object.keys(JSON.parse(localStorage.ec5).decks).sort());
  const art=featured.locator(".deck-tile-art img:not([hidden])").first(),originalArt=await art.getAttribute("src");
  assert.match(await banner.getAttribute("src"),/mountain-kingdom-888\.webp$/);
  const geometry=await screen.evaluate(root=>{
   const box=e=>e.getBoundingClientRect(),tile=root.querySelector(".home-resume-tile"),art=box(tile.querySelector(".deck-tile-art")),title=box(tile.querySelector("h2")),menu=box(tile.querySelector(".dt-more")),header=box(root.querySelector(".home-original-art")),workspace=box(root.querySelector(".home-workspace"));
   const range=document.createRange();range.selectNodeContents(tile.querySelector("h2"));const rawTitleText=range.getBoundingClientRect(),meta=box(tile.querySelector(".dt-meta"));
   const titleStyle=getComputedStyle(tile.querySelector("h2"));
   const clamped=titleStyle.webkitLineClamp==="2"&&titleStyle.overflowY==="hidden"&&title.height<=parseFloat(titleStyle.lineHeight)*2+1;
   const titleText=clamped?{left:Math.max(rawTitleText.left,title.left),right:Math.min(rawTitleText.right,title.right),top:Math.max(rawTitleText.top,title.top),bottom:Math.min(rawTitleText.bottom,title.bottom)}:rawTitleText;
   const overlap=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
   return {wide:root.clientWidth,overflow:root.scrollWidth>root.clientWidth+1||tile.scrollWidth>tile.clientWidth+1,artTitleOverlap:overlap(art,title),artWidth:art.width,tileWidth:box(tile).width,artPosition:getComputedStyle(tile.querySelector(".deck-tile-art")).position,gradient:getComputedStyle(tile.querySelector(".deck-tile-art"),"::after").backgroundImage,menuTitleOverlap:overlap(menu,title),titleTextVisible:titleText.bottom<=title.bottom+1&&titleText.top>=title.top-1,titleMetaOverlap:overlap(titleText,meta),validClamp:clamped,titleBoxMetaOverlap:overlap(title,meta),titleClamped:!["", "none"].includes(getComputedStyle(tile.querySelector("h2")).webkitLineClamp),menu:[menu.width,menu.height],header:header.bottom,workspace:workspace.top,headerWidth:header.width,workspaceLeft:workspace.left,headerLeft:header.left,radius:getComputedStyle(tile).borderTopLeftRadius, titleSize:parseFloat(getComputedStyle(tile.querySelector("h2")).fontSize), headingOrder:box(root.querySelector(".home-resume-section")).top<box(root.querySelector(".home-workspace-actions")).top, actionSize:[...root.querySelectorAll(".home-workspace-actions button")].map(el=>box(el).height)};
  });
  assert(!geometry.overflow&&!geometry.menuTitleOverlap&&(!geometry.titleClamped||geometry.validClamp)&&geometry.titleTextVisible&&!geometry.titleMetaOverlap&&!geometry.titleBoxMetaOverlap,JSON.stringify(geometry));assert(geometry.menu.every(n=>n>=44)&&geometry.actionSize.every(n=>n>=44));
  assert(geometry.artTitleOverlap&&geometry.artWidth>=geometry.tileWidth-2&&geometry.artPosition==="absolute"&&geometry.gradient.includes("linear-gradient"),"compact resume retains original cinematic art and fade");
  // Measure the actual dashboard geometry while allowing a long title and metadata to expand it.
  const density=await screen.evaluate(root=>{
    const b=e=>e.getBoundingClientRect(),tile=root.querySelector(".home-resume-tile"),section=root.querySelector(".home-resume-section"),actions=root.querySelector(".home-workspace-actions"),recent=root.querySelector(".home-recent"),rows=[...recent.querySelectorAll(".recent-deck")],heading=recent.querySelector(".vh2");
    const cards=rows.map(row=>{
      const art=row.querySelector(".recent-deck-art"),name=row.querySelector(".recent-deck-name"),title=name.querySelector("b"),range=document.createRange();
      range.selectNodeContents(title);
      const text=range.getBoundingClientRect(),image=art.querySelector("img[data-commander-full-card]:not([hidden])"),when=name.querySelector("time[datetime]"),creditSlot=row.querySelector("[data-home-recent-credit]"),credit=creditSlot?.querySelector("[data-commander-rights]"),status=name.querySelector("[data-commander-cover-caption]");
      return {id:row.id,href:row.getAttribute("href"),x:b(row).left,y:b(row).top,right:b(row).right,bottom:b(row).bottom,width:b(row).width,height:b(row).height,
        artWidth:b(art).width,artHeight:b(art).height,artBottom:b(art).bottom,nameTop:b(name).top,fullyVisible:text.bottom<=b(title).bottom+1&&(text.right<=b(title).right+1||(getComputedStyle(title).whiteSpace==="nowrap"&&getComputedStyle(title).textOverflow==="ellipsis"&&getComputedStyle(title).overflowX==="hidden")),
        rows:Object.fromEntries([["title",title],["commander",name.querySelector(".dt-commander-name")],["pips",name.querySelector(".dt-commander-pips")],["status",status]].map(([key,el])=>[key,el?{top:b(el).top-b(row).top,height:b(el).height,font:getComputedStyle(el).fontSize,weight:getComputedStyle(el).fontWeight,white:getComputedStyle(el).whiteSpace}:null])),
        overflow:row.scrollWidth>row.clientWidth+1||name.scrollWidth>name.clientWidth+1,fullCardFit:image?getComputedStyle(image).objectFit:null,credit:!!creditSlot&&!!status&&!name.querySelector("[data-commander-rights]"),when:!!when,
        hasApprovedArt:!!art.querySelector("img[data-deck-decoration]:not([data-deck-art-failed]):not([hidden])")&&!image,
        creditOverlay:credit&&b(credit).width>0&&b(credit).height>0?{right:b(art).right-b(credit).right,bottom:b(art).bottom-b(credit).bottom,left:b(credit).left-b(art).left,top:b(credit).top-b(art).top,font:getComputedStyle(credit).fontSize,color:getComputedStyle(credit).color,weight:getComputedStyle(credit).fontWeight,background:getComputedStyle(credit).backgroundColor,padding:getComputedStyle(credit).padding,borderRadius:getComputedStyle(credit).borderRadius,white:getComputedStyle(credit).whiteSpace,overflow:credit.scrollWidth>credit.clientWidth+1,full:credit.dataset.fullAttribution,label:credit.getAttribute("aria-label"),text:credit.textContent,pointer:getComputedStyle(creditSlot).pointerEvents}:null,
        timeBadge:when?{top:b(when).top-b(art).top,right:b(art).right-b(when).right,bottom:b(art).bottom-b(when).bottom,left:b(when).left-b(art).left,
          noDot:["none","normal"].includes(getComputedStyle(when,"::before").content),pointer:getComputedStyle(when).pointerEvents,position:getComputedStyle(when).position,text:when.textContent}:null};
    });
    return {inset:b(tile).left-b(section).left,ratio:getComputedStyle(tile,"::before").aspectRatio,actionGap:b(actions).top-b(tile).bottom,actionInset:b(actions).left-b(section).left,sectionGap:b(recent).top-b(actions).bottom,
      cards,heroCredit:(()=>{const e=tile.querySelector('.dt-cr .commander-rights-credit');if(!e)return null;const c=getComputedStyle(e);return {font:c.fontSize,color:c.color,weight:c.fontWeight};})(),headingDelta:Math.abs(b(heading).left-cards[0].x),headingGap:cards[0].y-b(heading).bottom,creditGap:b(tile.querySelector(".dt-cr")).top-b(tile.querySelector(".dt-meta")).bottom};
  });
  assert(Math.abs(density.inset-layoutTargets.homeWorkspaceInset)<=1&&Math.abs(density.actionInset-layoutTargets.homeWorkspaceInset)<=1&&Math.abs(density.actionGap-layoutTargets.homeActionGap)<=1,JSON.stringify(density));
  assert.equal(density.ratio,"16 / 9");assert(density.creditGap>=-1,JSON.stringify(density));
  assert(density.headingDelta<=1&&Math.abs(density.headingGap-layoutTargets.homeRecentHeadingGap)<=1,JSON.stringify(density));
  const cards=density.cards;
  assert.deepEqual(cards.map(card=>card.id),[3,2,1,0].map(i=>"recent-home-responsive-"+i));
  assert.deepEqual(cards.map(card=>card.href),[3,2,1,0].map(i=>"#/list/home-responsive-"+i));
  assert(cards.every(card=>card.height>=44&&card.fullyVisible&&!card.overflow&&card.credit&&card.when&&Math.abs(card.artWidth-card.width)<=1&&
    Math.abs(card.artWidth/card.artHeight-626/457)<.025&&card.nameTop>=card.artBottom+6&&(!card.fullCardFit||card.fullCardFit==="contain")),JSON.stringify(cards));
  assert(cards.every(card=>card.timeBadge&&Math.abs(card.timeBadge.top-layoutTargets.homeRecentTimeTop)<=1&&Math.abs(card.timeBadge.right-layoutTargets.homeRecentTimeRight)<=1&&card.timeBadge.bottom>=0&&card.timeBadge.left>=0&&card.timeBadge.noDot&&card.timeBadge.pointer==="none"&&card.timeBadge.position==="absolute"&&card.timeBadge.text),
    "Recent timestamps are readable at the top right of the artwork without a separator or a separate touch target: "+JSON.stringify(cards));
  // Every Recent Deck uses the same single-line rows, including long names.
  for(const card of cards){
    const r=card.rows;
    assert(r.title&&r.commander&&r.status,"Recent Deck retains its title, commander and fallback status container: "+JSON.stringify(card));
    assert.equal(r.title.font,layoutTargets.homeRecentTitleFontPx+"px");assert.equal(r.title.weight,"600");assert.equal(r.title.white,"nowrap");
    assert.equal(r.commander.font,layoutTargets.homeRecentCommanderFontPx+"px");assert.equal(r.commander.white,"nowrap");
    assert(r.title.top+r.title.height<=r.commander.top+1,JSON.stringify(card));
    if(r.pips)assert(r.commander.top+r.commander.height<=r.pips.top+1,JSON.stringify(card));
    if(r.status.height>0)assert((r.pips?r.pips.top+r.pips.height:r.commander.top+r.commander.height)<=r.status.top+1,JSON.stringify(card));
    if(card.hasApprovedArt)assert(card.creditOverlay,"Approved illustration retains its visible artist credit: "+JSON.stringify(card));
    if(card.creditOverlay){
      const c=card.creditOverlay;
      assert(!card.fullCardFit&&Math.abs(c.right-layoutTargets.homeRecentCreditRight)<=1&&Math.abs(c.bottom-layoutTargets.homeRecentCreditBottom)<=1&&c.left>=5&&c.top>=0&&c.font===layoutTargets.homeRecentCreditFontPx+"px"&&c.weight==="400"&&c.background==="rgba(0, 0, 0, 0)"&&c.padding==="0px"&&c.borderRadius==="0px"&&c.white==="normal"&&!c.overflow&&c.full&&c.label===c.text&&c.pointer==="none","Artist credit is legible at bottom right of art, with full attribution: "+JSON.stringify(card));
      if(density.heroCredit)assert.deepEqual({font:c.font,color:c.color,weight:c.weight},density.heroCredit,"Recent credit uses the same muted regular caption as the hero");
      assert(c.top>=card.timeBadge.top+0&&c.top>=card.artHeight-card.timeBadge.bottom-1,"Credit does not overlap time badge: "+JSON.stringify(card));
    }
  }
  // Exercise real overlay geometry with long co-artist names without altering catalog data.
  const longCredit=await screen.evaluate(root=>{
    const credit=[...root.querySelectorAll(".recent-deck [data-home-recent-credit] [data-commander-rights]")].find(el=>el.getBoundingClientRect().height>0);
    if(!credit)return null;
    const row=credit.closest(".recent-deck"),art=row.querySelector(".recent-deck-art"),time=row.querySelector("time[datetime]"),original=credit.textContent;
    const sample="Art by Alexander Konstantinov & Genevieve de la Fontaine";
    try{
      credit.textContent=sample;
      const c=credit.getBoundingClientRect(),a=art.getBoundingClientRect(),t=time.getBoundingClientRect(),range=document.createRange();
      range.selectNodeContents(credit);
      const lines=[...range.getClientRects()];
      return {text:credit.textContent,inside:c.left>=a.left+5&&c.right<=a.right-5&&c.top>=t.bottom&&c.bottom<=a.bottom-5,
        fits:credit.scrollWidth<=credit.clientWidth+1&&credit.scrollHeight<=credit.clientHeight+1&&lines.every(l=>l.left>=c.left-1&&l.right<=c.right+1&&l.top>=c.top-1&&l.bottom<=c.bottom+1),
        sample,width:a.width,lines:lines.length};
    }finally{credit.textContent=original;}
  });
  assert(longCredit&&longCredit.text===longCredit.sample&&longCredit.inside&&longCredit.fits,"Long co-artist credit fits entirely on the artwork: "+JSON.stringify(longCredit));
  for(const [left,right] of [[cards[0],cards[1]],[cards[2],cards[3]]]){
    assert(Math.abs(left.height-right.height)<=1,"Recent Deck tiles in a row have equal heights: "+JSON.stringify([left,right]));
    for(const key of ["title","commander","pips"]){
      if(left.rows[key]&&right.rows[key])assert(Math.abs(left.rows[key].top-right.rows[key].top)<=1,"Recent Deck "+key+" aligns across columns: "+JSON.stringify([left,right]));
    }
  }
  assert(Math.abs(cards[0].width-cards[1].width)<=1&&Math.abs(cards[0].y-cards[1].y)<=1&&Math.abs(cards[2].y-cards[3].y)<=1&&
    Math.abs(cards[1].x-cards[0].right-layoutTargets.homeRecentColumnGap)<=1&&Math.abs(cards[2].x-cards[0].x)<=1&&Math.abs(cards[3].x-cards[1].x)<=1&&
    Math.abs(cards[2].y-Math.max(cards[0].bottom,cards[1].bottom)-layoutTargets.homeRecentRowGap)<=1,JSON.stringify(cards));
  if(width<650)assert(Math.abs(density.sectionGap-layoutTargets.homeSectionGap)<=1,JSON.stringify(density));
  assert.equal(geometry.radius,layoutTargets.coverRadiusPx+"px");assert(geometry.titleSize>=20&&geometry.headingOrder,"restore the original title size and resume-first hierarchy");
  // The approved shared cinematic header (0be97b1d9bd7) spans both
   // desktop grid tracks. The workspace begins below it, never beside it.
   if(width>=650){
    assert(geometry.wide>=Math.min(width,1120)-3&&geometry.headerWidth>=geometry.wide-3,JSON.stringify(geometry));
    assert(Math.abs(geometry.workspace-geometry.header-layoutTargets.homeDesktopWorkspaceGap)<=1&&Math.abs(geometry.workspaceLeft-geometry.headerLeft)<=1,JSON.stringify(geometry));
   }
  else assert(geometry.workspace>=geometry.header-1);
  // Real Home UI and artwork, including the reported Recent Decks issue.
  // The profile assertion also proves the protection is active on mobile.
  if(width<1024){
    await assertNativeTouchCallout(featured.locator(".dt-hit"),true,"featured deck route");
    await assertNativeTouchCallout(art,true,"featured artwork");
    await assertNativeTouchCallout(screen.locator("#recent-home-responsive-3"),true,"recent deck link");
    await assertNativeTouchCallout(screen.locator("#recent-home-responsive-3 .recent-deck-art img").first(),true,"recent deck artwork");
    await assertNativeTouchCallout(featured.locator(".dt-more"),true,"ordinary options button");
    await assertNativeTouchCallout(page.locator(".evercraft-footer-panel a[href^='https://']").first(),false,"external legal link");
    await assertTouchRouteAdmission(page);
    await page.emulateMedia({reducedMotion:"no-preference"});
    await assertSharedTapFeedback(featured.locator(".dt-hit"),".dtile",{children:[".deck-tile-art",".dt-txt"]});
    await assertSharedTapFeedback(screen.locator("#recent-home-responsive-3"),null,{children:[".recent-deck-art",".recent-deck-name"]});
    await assertSharedTapFeedback(screen.getByRole("button",{name:"New Deck",exact:true}));
    await assertSharedTapFeedback(featured.locator(".dt-more"),null,{excluded:true});
    await page.emulateMedia({reducedMotion:"reduce"});
    await assertSharedTapFeedback(screen.locator("#recent-home-responsive-3"),null,{excluded:true});
  }
  if(process.env.EVERCRAFT_HOME_RESPONSIVE_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_HOME_RESPONSIVE_SCREEN,scale:"css"});
  await page.getByRole("button",{name:"New Deck",exact:true}).click();
  await page.getByRole("button",{name:/Build from scratch/}).waitFor();
  await page.getByRole("button",{name:"Close New Deck"}).click();
  await page.getByRole("button",{name:"Import Deck",exact:true}).click();
  await page.waitForFunction(()=>location.hash.startsWith("#/import"));await page.getByLabel("Paste your decklist",{exact:true}).waitFor();
  if(width<1024)await assertNativeTouchCallout(page.getByLabel("Paste your decklist",{exact:true}),false,"editable import text",{checkSelection:false});
  await page.goBack();await featured.waitFor();
  await featured.getByRole("button",{name:/More for/}).click();
  await page.getByRole("button",{name:/Unpin/}).waitFor();await page.keyboard.press("Escape");
  assert.equal(await featured.locator(".deck-tile-art img:not([hidden])").first().getAttribute("src"),originalArt);
  assert.deepEqual(await page.evaluate(()=>Object.keys(JSON.parse(localStorage.ec5).decks).sort()),originalDecks);
  assert.equal(await page.locator(".home-discover a[aria-label='Explore Commanders']").count(),1);
  assert.equal(await page.locator(".evercraft-footer-panel a").count()>0,true);
  const dock=page.locator("#capnav.tabs");assert.equal(await dock.locator("a,button").count(),5);
  if(width<1024)await assertNativeTouchCallout(dock.locator('a[href="#/decks"]'),true,"dock destination");
  await dock.getByRole("button",{name:"Explore",exact:true}).click();await page.locator("#explore-layer").waitFor();
  assert.match(await page.locator("#explore-layer .explore-art").getAttribute("src"),/uncharted-seas/);
  await page.locator(".explore-exit").click();await page.locator("#explore-layer").waitFor({state:"detached"});
  // A real artwork tap must open that deck (not its duplicate-title neighbor).
  const recentTarget=screen.locator("#recent-home-responsive-3");
  if(width<1024){
    await page.emulateMedia({reducedMotion:"no-preference"});
    await recentTarget.locator(".recent-deck-art").tap();
  }else await recentTarget.locator(".recent-deck-art").click();
  await page.waitForFunction(()=>location.hash==="#/list/home-responsive-3");
  await page.locator("#listmain").waitFor();
  await page.goBack();
  await screen.locator("#dt-home-responsive-3").waitFor();
  assert.equal(await screen.locator("#recent-home-responsive-3").count(),0);
  if(width<1024)await assertSharedTapRestored(screen.locator("#dt-home-responsive-3"));
  await screen.getByRole("link",{name:"All decks",exact:true}).click();
  await page.locator("main.decks-screen").waitFor();
  if(width<1024){
    // Reopen the same recent deck: retain the original last-opened identity
    // assertion while exercising the actual Library gallery and Back.
    const libraryLink=page.locator("main.decks-screen #dt-home-responsive-3 a.dt-hit");
    await assertNativeTouchCallout(libraryLink,true,"Library route");
    await assertSharedTapFeedback(libraryLink,".dtile",{children:[".deck-tile-art",".dt-txt"]});
    const search=page.locator("main.decks-screen input").first();
    await assertNativeTouchCallout(search,false,"Library search input",{checkSelection:false});
    const libraryHref=await libraryLink.getAttribute("href");
    const libraryTile=libraryLink.locator("..");
    const originalId=await libraryTile.getAttribute("id");
    await libraryLink.tap();
    await page.waitForURL(u=>u.hash===libraryHref);
    await page.locator("#listmain").waitFor();
    await page.goBack();await page.locator("main.decks-screen").waitFor();
    await assertSharedTapRestored(page.locator("#"+originalId));
    await page.emulateMedia({reducedMotion:"reduce"});
  }
  await page.goBack();
  await screen.locator("#dt-home-responsive-3").waitFor();
  assert.deepEqual(await page.evaluate(()=>Object.keys(JSON.parse(localStorage.ec5).decks).sort()),originalDecks);
  assert.deepEqual(errors,[]);
  console.log(engine,width,"PASS Home 2.0 exact artwork, compact resume, direct create/import, existing Explore overlay and unchanged local decks");
 }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
