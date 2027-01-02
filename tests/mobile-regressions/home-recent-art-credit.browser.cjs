const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const layoutTargets=require("../support/responsive-layout-targets.cjs").loadTargets();
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";

// Additive style-parity coverage. The existing protected Home responsive
// journey independently checks title geometry, full attribution, long co-artist
// wrapping, artwork bounds, time badge separation, and navigation.
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{browser=await(engine==="webkit"?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));}
 catch(error){await host.close();throw error;}
 try{
  const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
  await useLocalLibrary(context,"Home artist caption style fixture");
  await context.addInitScript(()=>{
   const original=window.fetch.bind(window);
   window.fetch=(input,options)=>{
    const url=new URL(input instanceof Request?input.url:String(input),location.href);
    if(/^https?:$/.test(url.protocol)&&url.origin!==location.origin)return Promise.resolve(new Response("{}",{status:503,headers:{"content-type":"application/json"}}));
    return original(input,options);
   };
  });
  await context.route(url=>url.origin!==new URL(host.base).origin,r=>{
   if(r.request().resourceType()==="image"&&r.request().url().includes("cards.scryfall.io/"))return r.fulfill({status:200,contentType:"image/webp",path:path.join(process.cwd(),"img/ghoulcaller-gisa-art.webp")});
   return r.fulfill({status:503,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:"{}"});
  });
  const page=await context.newPage();page.setDefaultTimeout(18000);
  const errors=[];page.on("pageerror",error=>errors.push(error.message));
  await page.goto(host.base+"#/list/gisa");
  await page.getByRole("button",{name:"Decklist options",exact:true}).waitFor();
  await page.evaluate(()=>{
   const state=JSON.parse(localStorage.ec5),template=state.decks.gisa;
   for(let i=0;i<5;i++){
    const id="home-caption-"+i;
    state.decks[id]={...template,id,kind:"personal",name:"Artist fixture "+i,opened:Date.now()+i,created:i+1,runs:[]};
   }
   state.pins=["home-caption-4"];localStorage.ec5=JSON.stringify(state);
  });
  await page.goto(host.base+"?home-caption-style#/home");
  const screen=page.locator("main.home-page");
  await screen.locator("#dt-home-caption-4 .dt-cr .commander-rights-credit").waitFor();
  await screen.locator("#recent-home-caption-3 [data-home-recent-credit] .commander-rights-credit").waitFor();
  await page.evaluate(()=>document.fonts.ready);
  for(const width of [320,375,390,402,430,440]){
   await page.setViewportSize({width,height:844});
   const result=await screen.evaluate(async root=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const describe=e=>{
     const c=getComputedStyle(e);
     const art=e.closest(".recent-deck-cover")?.querySelector(".recent-deck-art") || e.closest(".home-resume-tile")?.querySelector(".deck-tile-art");
     return {fade:getComputedStyle(art,"::after").backgroundImage,font:c.fontSize,color:c.color,weight:c.fontWeight,background:c.backgroundColor,padding:c.padding,radius:c.borderRadius,shadow:c.textShadow,text:e.textContent};
    };
    const hero=root.querySelector("#dt-home-caption-4 .dt-cr .commander-rights-credit");
    const recent=[...root.querySelectorAll('.recent-deck[id^="recent-home-caption-"] [data-home-recent-credit] .commander-rights-credit')].filter(e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0);
    return {hero:hero?describe(hero):null,recent:recent.map(describe)};
   });
   assert(result.hero&&result.recent.length===4,"all four actual fixture credits and the featured artist credit must be visible: "+JSON.stringify(result));
   for(const credit of result.recent){
    assert.equal(credit.font,layoutTargets.homeRecentCreditFontPx+"px");
    assert.equal(credit.weight,"400");
    assert.equal(credit.background,"rgba(0, 0, 0, 0)");
    assert.equal(credit.padding,"0px");
    assert.equal(credit.radius,"0px");
    assert.equal(credit.shadow,"none");
    assert.match(credit.fade,/linear-gradient/);
    assert.equal(credit.fade,result.hero.fade);
    assert.deepEqual({font:credit.font,color:credit.color,weight:credit.weight},{font:result.hero.font,color:result.hero.color,weight:result.hero.weight});
    assert.match(credit.text,/^Art by /);
   }
   // Exercise the very light and dark artwork backgrounds from the owner's
   // report using the actual production caption selectors, with a full long
   // co-artist label. This is a temporary visual probe, never stored deck data.
   const probe=await screen.evaluate(root=>{
    const cover=document.createElement("div");
    cover.className="recent-deck-cover";
    cover.style.cssText="position:fixed;left:10px;top:100px;width:"+Math.floor((innerWidth-40)/2)+"px;height:115px;z-index:5000";
    const art=document.createElement("span");art.className="recent-deck-art";art.style.cssText="position:absolute;inset:0;height:100%;aspect-ratio:auto";
    const caption=document.createElement("span");caption.setAttribute("data-home-recent-credit","");
    const text=document.createElement("span");text.className="commander-rights-credit";text.textContent="Art by Alexander Konstantinov & Genevieve de la Fontaine";caption.append(text);cover.append(art,caption);root.append(cover);
    try{return ["#fff","#101010"].map(background=>{
     art.style.background=background;const c=getComputedStyle(text),f=cover.getBoundingClientRect(),r=text.getBoundingClientRect();
     return {background,font:c.fontSize,weight:c.fontWeight,color:c.color,fill:c.backgroundColor,shadow:c.textShadow,overflow:c.overflowWrap,within:r.left>=f.left&&r.right<=f.right&&r.top>=f.top&&r.bottom<=f.bottom,text:text.textContent};
    });}finally{cover.remove();}
   });
   for(const item of probe){
    assert(item.within,"full long co-artist text must remain inside bright and dark cover");
    assert.equal(item.text,"Art by Alexander Konstantinov & Genevieve de la Fontaine");
    assert.equal(item.font,result.hero.font);assert.equal(item.color,result.hero.color);assert.equal(item.weight,result.hero.weight);
    assert.equal(item.fill,"rgba(0, 0, 0, 0)");assert.equal(item.overflow,"anywhere");
    assert.equal(item.shadow,result.recent[0].shadow,"consistent unoutlined text on both backgrounds");
   }

   console.log(engine,width,"PASS Recent Decks use the featured artist caption with cinematic fades and readable long co-artist credits");
  }
  // Render the real Home view through the ordinary isolated local-library
  // fixture. The classic app's renderer and fitter are deliberately private;
  // never call them as browser globals or substitute hand-built label markup.
  const cases=[
      {name:"Ghoulcaller Gisa",colors:["B"]},{name:"Kaalia of the Vast",colors:["W","B","R"]},
      {name:"Adeline, Resplendent Cathar",colors:["W"]},{name:"Giada, Font of Hope",colors:["W"]},
      {name:"Atraxa, Grand Unifier",colors:["W","U","B","G"]},{name:"Kenrith, the Returned King",colors:["W","U","B","R","G"]},
      {name:"An extraordinarily lengthy commander name with many elaborate titles and an unreasonably long finalword",colors:["W","U","B","R","G"]}
    ];
  for(const [batchIndex,batch] of [cases.slice(0,4),cases.slice(4)].entries()){
   await page.evaluate(({batch,batchIndex})=>{
    const state=JSON.parse(localStorage.ec5),template=state.decks.gisa;
    state.cardDB||={};
    for(const id of Object.keys(state.decks)){
     if(id.startsWith("home-pip-fixture-"))delete state.decks[id];
     else state.decks[id].opened=0;
    }
    const now=Date.now(),hero=state.decks["home-caption-4"];
    hero.opened=now+100;
    batch.forEach((item,i)=>{
     const id="home-pip-fixture-"+batchIndex+"-"+i,card=id+"-card";
     state.cardDB[card]={s:card,n:item.name,ci:item.colors,tl:"Legendary Creature",mc:"{3}",mv:3};
     const cards={...template.cards};for(const key of template.cmd||[])delete cards[key];cards[card]=1;
     state.decks[id]={...template,id,kind:"personal",name:"Commander layout fixture "+i,cmd:[card],cards,opened:now+i+1,created:now+i,runs:[]};
    });
    state.pins=[hero.id];localStorage.ec5=JSON.stringify(state);
   },{batch,batchIndex});
   await page.goto(host.base+"?home-pip-fixture="+batchIndex+"#/home");
   await screen.locator("#recent-home-pip-fixture-"+batchIndex+"-0 .dt-commander--home").waitFor();
   await page.evaluate(()=>document.fonts.ready);
   for(const width of [320,375,390,402,430,440]){
    await page.setViewportSize({width,height:844});
    const pips=await screen.evaluate(async(root,{batch,batchIndex})=>{
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     return batch.map((item,i)=>{
      const tile=root.querySelector("#recent-home-pip-fixture-"+batchIndex+"-"+i),next=tile.querySelector(".dt-commander--home");
      const label=next.querySelector(".dt-commander-name"),prefix=next.querySelector("[data-home-commander-prefix]"),tail=next.querySelector(".home-commander-tail"),group=next.querySelector(".dt-commander-pips"),last=next.querySelector(".home-commander-last");
      const box=label.getBoundingClientRect(),g=group.getBoundingClientRect(),t=tail.getBoundingClientRect(),l=last.getBoundingClientRect(),title=tile.querySelector(".recent-deck-name>b").getBoundingClientRect();
      const style=getComputedStyle(label),line=parseFloat(style.lineHeight);
      const symbols=[...group.querySelectorAll("svg,.ms")].map(e=>e.getBoundingClientRect());
      const full=document.createRange();full.selectNodeContents(prefix);
      const fullRects=[...full.getClientRects()].filter(r=>r.width>0);
      const canvas=document.createElement("canvas").getContext("2d");
      canvas.font=style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
      const oneLineFits=canvas.measureText(item.name).width+g.width+3<=box.width-3;
      return {name:item.name,colors:item.colors.length,count:symbols.length,full:label.title,visible:prefix.textContent+last.textContent,lines:Math.round(box.height/line),height:box.height,line,gap:box.top-title.bottom,
       groupVisible:g.left>=box.left-1&&g.right<=box.right+1&&g.top>=box.top-1&&g.bottom<=box.bottom+1,
       sameRow:symbols.every(r=>Math.abs(r.top-symbols[0].top)<1&&r.width>0),tailTogether:Math.abs(l.top-t.top)<=5&&g.left>=l.right-1,
       oneLineFits,spanCount:fullRects.length,accessible:next.querySelector('.vh').textContent,font:style.fontSize,prefixFont:getComputedStyle(prefix).fontSize,lastFont:getComputedStyle(last).fontSize,tailHeight:t.height,scrollHeight:label.scrollHeight,clientHeight:label.clientHeight,boxWidth:box.width};
     });
    },{batch,batchIndex});
   for(const item of pips){
    assert.equal(item.full,item.name,"full accessible title retained");
    assert.equal(item.accessible,item.name,"full screen-reader name retained");
    assert.equal(item.count,item.colors,"all actual pips retained");
    assert.equal(item.prefixFont,item.font,"prefix inherits the commander font, not legacy body typography");
    assert.equal(item.lastFont,item.font,"last word inherits the commander font");
    assert(Math.abs(item.tailHeight-item.line)<=1,"atomic tail occupies exactly one subhead line "+JSON.stringify(item));
    assert(item.groupVisible&&item.sameRow&&item.tailTogether,"pips stay together beside final word within tile "+JSON.stringify(item));
    assert(item.height<=item.line*2+1&&item.height>=item.line-1,"at most two lines "+JSON.stringify(item));
    assert(item.gap>=-1&&item.gap<=3,"existing tight title gap "+JSON.stringify(item));
    if(item.oneLineFits)assert.equal(item.lines,1,"names that fit must not wrap "+JSON.stringify(item));
    if(item.name==="Kaalia of the Vast"&&width>=402)assert.equal(item.lines,1,"Kaalia plus its three symbols fits the full-width iPhone tile "+JSON.stringify(item));
    if(item.name==="Ghoulcaller Gisa"||item.name==="Kaalia of the Vast"&&width>=390)assert.equal(item.visible,item.name,"ordinary names must not be shortened at "+width+"px: "+JSON.stringify(item));
   }

    if(batchIndex===1)assert(pips.at(-1).visible.includes("…"),"extreme name uses an ellipsis and retains all five pips");
    console.log(engine,width,"PASS actual Home commander labels and atomic mana pips, fixture group",batchIndex);
   }
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
