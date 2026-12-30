const assert=require("node:assert/strict");
const fs=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");

// This QA journey needs no speculative connections to third-party services.
const noExternalHints = (name, bytes) => name === "/index.html"
  ? bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi, "")
  : bytes;

(async()=>{
 const e=process.env.EVERCRAFT_QA_ENGINE==="webkit"?"webkit":"chromium";
 const browser=await (e==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 const candidate=await serveHomeScreen(()=>process.cwd(),{transform:noExternalHints});
 const past=process.env.EVERCRAFT_OVERVIEW_PAST;
 const older=past&&await serveHomeScreen(()=>past,{transform:noExternalHints});
 const live=process.env.EVERCRAFT_OVERVIEW_LIVE;
 try{
  for(const width of [320,390,430]){
   const context=await browser.newContext({...devices[e==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   await useLocalLibrary(context,"Overview cover QA",{decks:{partners:{id:"partners",kind:"personal",name:"Synthetic paired-commanders fixture",cmd:["ghoulcaller-gisa","gandalf-the-white"],cards:{"ghoulcaller-gisa":1,"gandalf-the-white":1,swamp:8},pr:{},runs:[],notes:[],status:"draft",newAt:{}}}});
   const assets=new Map();
   await context.route("**/*",async route=>{
    const u=new URL(route.request().url());
    if(u.origin===new URL(candidate.base).origin||older&&u.origin===new URL(older.base).origin)return route.continue();
    if(live&&u.href.startsWith(live)){
     if(!assets.has(u.href))assets.set(u.href,(async()=>{
      const res=await fetch(u,{redirect:"error",signal:AbortSignal.timeout(20000)});
      const body=Buffer.from(await res.arrayBuffer());
      const path=u.pathname.slice(new URL(live).pathname.length)||"index.html";
      if(["index.html","app.js","styles.css"].includes(path))assert(res.ok&&body.equals(fs.readFileSync(path)),"exact served "+path);
      return {status:res.status,contentType:res.headers.get("content-type")||undefined,body:noExternalHints("/"+path,body)};
     })());
     return route.fulfill(await assets.get(u.href));
    }
    if(u.hostname==="cards.scryfall.io")return route.fulfill({path:"img/ghoulcaller-gisa-lg.webp",contentType:"image/webp"});
    return route.fulfill({status:404,headers:{"access-control-allow-origin":"*"},body:"Not used by this fixture"});
   });
   const page=await context.newPage();page.setDefaultTimeout(30000);
   const bounds=async()=>await page.locator("#sec-Commander [data-card]").evaluateAll(cards=>cards.map(card=>{
    const box=card.getBoundingClientRect(),parent=card.closest("#sec-Commander").getBoundingClientRect();
    return [box.left-parent.left,box.top-parent.top,box.width,box.height].map(x=>Math.round(x*100)/100);
   }));
   for(const [id,names] of [["gisa",["Ghoulcaller Gisa"]],["gandalf",["Gandalf the White"]],["partners",["Ghoulcaller Gisa","Gandalf the White"]]]){
    let previousCells,originalArtist;
    if(older){
     await page.goto(older.base+"#/deck/"+id);
     const oldCredit=page.locator("#herocredit [data-commander-rights],#decklist-cover-rights [data-commander-rights]").first();
     await oldCredit.waitFor({state:"attached"});
     originalArtist=await oldCredit.getAttribute("data-full-attribution");
     await page.goto(older.base+"#/list/"+id);
     await page.locator("#sec-Commander [data-card]").first().waitFor();
     previousCells=await bounds();
    }
    await page.goto((live||candidate.base)+"#/deck/"+id);
    const deck=page.locator("#listmain"),cards=deck.locator("#sec-Commander [data-card]");
    await cards.first().waitFor();
    assert.equal(await page.locator("main.deck-overview").count(),0);
    assert.equal(await cards.count(),names.length);
    assert.equal(await deck.locator(".overview-commander-link,.credit-chip").count(),0);
    const aliasGeometry=await bounds();
    if(previousCells)assert.deepEqual(aliasGeometry,previousCells,id+" preserves previous native Deck editor command cell geometry");
    for(let i=0;i<names.length;i++){
     assert.match(await cards.nth(i).getAttribute("aria-label"),new RegExp("^"+names[i]));
     await cards.nth(i).locator("img").evaluate(im=>im.decode());
     const shown=await cards.nth(i).locator("img").evaluate(im=>({source:im.currentSrc||im.src,width:im.naturalWidth}));
     assert.match(shown.source,/\.(?:webp|jpg|png)(?:\?|$)/i);assert(shown.width>0,"actual artwork painted");
    }
    const credit=deck.locator("#decklist-cover-rights [data-commander-rights]");await credit.waitFor();
    assert.equal(await credit.count(),1);
    const geo=await credit.evaluate(c=>{
     const owner=c.closest(".list-chrome>.tools"),a=owner.getBoundingClientRect(),b=c.getBoundingClientRect(),s=getComputedStyle(c),
       stats=owner.querySelector("#decklist-stats").getBoundingClientRect(),
       search=owner.querySelector(".decklist-quick-add>.trow").getBoundingClientRect();
     return {contained:b.left>=a.left-1&&b.right<=a.right+1,clear:b.top>=Math.max(stats.bottom,search.bottom)-1,bg:s.backgroundColor,filter:s.backdropFilter,size:parseFloat(s.fontSize),text:c.textContent,scroll:c.scrollWidth>c.clientWidth+1};
    });
    assert(geo.contained&&geo.clear&&!geo.scroll,JSON.stringify(geo));
    assert.equal(geo.bg,"rgba(0, 0, 0, 0)");assert.equal(geo.filter,"none");assert(geo.size>=10);assert.match(geo.text,/^Art by .+/);
    const full=await credit.getAttribute("data-full-attribution");
    assert(full.startsWith(geo.text+" · ")&&full.length>geo.text.length);
    if(originalArtist)assert.equal(full,originalArtist,"retain the exact previous attribution, including rights");
    assert.equal(await page.getByRole("link",{name:"Edit deck",exact:true}).count(),0);
    assert.equal(await deck.getByRole("link",{name:"Playtest",exact:true}).count(),1);
    await page.goto((live||candidate.base)+"#/list/"+id);
    await cards.first().waitFor();
    assert.deepEqual(await bounds(),aliasGeometry,"legacy and canonical entry are the same editor layout");
    assert.equal(await credit.getAttribute("data-full-attribution"),full);
    if(id==="gandalf"&&width===390&&process.env.EVERCRAFT_OVERVIEW_SHOTS){
     await page.screenshot({path:process.env.EVERCRAFT_OVERVIEW_SHOTS+"/"+e+"-390-gandalf.png"});
    }
    const index=names.length-1;
    await cards.nth(index).tap();
    await page.locator(".viewer #vname").getByText(names[index],{exact:false}).waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".viewer").waitFor({state:"detached"});
   }
   console.log(e+" "+width+": editor geometry and exact visible attribution, canonical and alias routes, tappable single/paired commanders PASS");
   await context.close();
  }
 }finally{await browser.close();await candidate.close();await older?.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
