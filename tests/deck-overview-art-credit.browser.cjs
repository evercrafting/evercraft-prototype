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
   const bounds=async()=>await page.locator(".lay-card").first().evaluate(b=>{
    const box=b.getBoundingClientRect(),parent=document.querySelector(".lay").getBoundingClientRect();
    return [box.left-parent.left,box.top-parent.top,box.width,box.height].map(x=>Math.round(x*100)/100);
   });
   for(const [id,names] of [["gisa",["Ghoulcaller Gisa"]],["gandalf",["Gandalf the White"]],["partners",["Ghoulcaller Gisa","Gandalf the White"]]]){
    let original, originalArtist;
    if(older){
     await page.goto(older.base+"#/deck/"+id);await page.locator(".lay-card img").first().waitFor();
     original=await bounds(); originalArtist=await page.locator("#herocredit").textContent();
    }
    await page.goto((live||candidate.base)+"#/deck/"+id);
    const art=page.locator(".deck-overview .lay-head"),cards=art.locator(".lay-card");
    await cards.first().waitFor();
    assert.equal(await cards.count(),names.length);
    assert.equal(await art.locator(".overview-commander-link,.credit-chip").count(),0);
    if(original)assert.deepEqual(await bounds(),original,id+" exact previous card geometry");
    for(let i=0;i<names.length;i++){
     assert.match(await cards.nth(i).getAttribute("aria-label"),new RegExp("^Open "+names[i]));
     await cards.nth(i).locator("img").waitFor();
     const shown=await cards.nth(i).locator("img").evaluate(im=>({source:im.currentSrc||im.src,width:im.naturalWidth}));
     assert.match(shown.source,/\.(?:webp|jpg|png)(?:\?|$)/i);assert(shown.width>0,"actual artwork painted");
    }
    const credit=art.locator(".overview-art-credit");await credit.waitFor();
    const geo=await credit.evaluate(c=>{
     const a=c.closest(".overview-hero-identity").getBoundingClientRect(),b=c.getBoundingClientRect(),s=getComputedStyle(c),identity=c.closest(".overview-hero-identity").querySelector(".overview-identity").getBoundingClientRect(),card=c.closest(".lay-head").querySelector(".lay-card").getBoundingClientRect();
     return {right:a.right-b.right,bottom:a.bottom-b.bottom,clear:b.top-Math.max(identity.bottom,card.bottom),bg:s.backgroundColor,filter:s.backdropFilter,size:s.fontSize,text:c.textContent};
    });
    assert(Math.abs(geo.right)<1&&geo.bottom>=0&&geo.bottom<6&&geo.clear>=0,JSON.stringify(geo));
    assert.equal(geo.bg,"rgba(0, 0, 0, 0)");assert.equal(geo.filter,"none");assert.equal(geo.size,"10px");assert.match(geo.text,/^Art by .+/);
    if(originalArtist)assert.equal(geo.text,originalArtist,"preserve real cover artist");
    assert.equal(await page.getByRole("link",{name:"Edit deck",exact:true}).count(),1);
    assert.equal(await page.getByRole("link",{name:"Playtest",exact:true}).count(),1);
    if(id==="gandalf"&&width===390&&process.env.EVERCRAFT_OVERVIEW_SHOTS){
     await page.screenshot({path:process.env.EVERCRAFT_OVERVIEW_SHOTS+"/"+e+"-390-gandalf.png"});
    }
    const index=names.length-1;
    await cards.nth(index).tap();
    await page.locator(".viewer #vname").getByText(names[index],{exact:false}).waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".viewer").waitFor({state:"detached"});
   }
   console.log(e+" "+width+": historical thumbnail geometry, readable right-aligned artist credit and tappable single/paired commanders PASS");
   await context.close();
  }
 }finally{await browser.close();await candidate.close();await older?.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
