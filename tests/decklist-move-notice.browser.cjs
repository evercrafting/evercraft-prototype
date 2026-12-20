// Replay the branded/legacy origin contract locally; no browser traffic is forwarded.
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {localDenyProxy,stripNetworkHints}=require("./support/profile-deny-proxy.cjs");
const {useLocalLibrary}=require("./support/local-home-screen.cjs");
const records=require("./fixtures/decklist-graphite-tokens.json");
const producer=records.find(card=>card.name==="Rabble Rousing"),slug="rabble-rousing";
const deck={id:"moveqa",kind:"sample",name:"Migration notice QA",cmd:["gandalf-the-white"],
  cards:{"gandalf-the-white":1,plains:97,[slug]:1,"sol-ring":1},pr:{},newAt:{},
  status:"complete",notes:[],tests:[],runs:[],opened:1,created:1,edited:1,target:3};
const types={".html":"text/html",".js":"application/javascript",".mjs":"application/javascript",
  ".css":"text/css",".json":"application/json",".png":"image/png",".svg":"image/svg+xml",
  ".webmanifest":"application/manifest+json",".webp":"image/webp",".woff2":"font/woff2"};
const roots=path.resolve(process.cwd()),exact=process.env.EC_MOVE_NOTICE_EXACT;
const exactAssets=new Set(["index.html","app.js","styles.css","sw.js"]);
const reproducing=process.env.EC_MOVE_NOTICE_REPRO==="1";
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const dismissKey="evercraft:move:v1:notice-dismissed";
const transferKey="evercraft:move:v1:imported";

(async()=>{
 const deny=await localDenyProxy();
 let browser;
 try{
  browser=await (wk?webkit.launch({proxy:deny.proxy,executablePath:process.env.EC_WEBKIT}):
    chromium.launch({proxy:deny.proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-background-networking"]}));
  for(const [brand,width,height] of [["branded",390,844],["legacy",390,844],["branded",320,680]]){
   if(reproducing&&(brand!=="branded"||width!==390))continue;
   const origin=new URL(brand==="legacy"?"https://evercrafting.github.io/evercraft-prototype/":"https://joinevercraft.com/");
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height},serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await ctx.addInitScript(isWK=>{
      if(isWK)Object.defineProperty(navigator,"standalone",{value:true});
      else{const original=matchMedia.bind(window);window.matchMedia=q=>q==="(display-mode: standalone)"?{matches:true}:original(q)}
    },wk);
    await useLocalLibrary(ctx,"Migration notice QA",{decks:{moveqa:deck},cardDB:{
      [slug]:{s:slug,n:producer.name,oid:producer.oracle_id,ot:producer.oracle_text,tl:"Enchantment",mv:5,ci:["W"],legal:"legal"}
    }});
    await ctx.route("**/*",async r=>{
     const u=new URL(r.request().url());
     if(u.origin===origin.origin&&u.pathname.startsWith(origin.pathname)){
      const suffix=u.pathname.slice(origin.pathname.length);
      const name=suffix.endsWith("/")||!suffix?suffix+"index.html":suffix;
      const root=exact&&exactAssets.has(name)?path.resolve(exact):roots;
      const file=path.resolve(root,name);
      if(!file.startsWith(root+path.sep))return r.abort();
      try{
       const bytes=await fs.readFile(file);
       return r.fulfill({body:name==="index.html"?stripNetworkHints(bytes.toString()):bytes,contentType:types[path.extname(file)]||"application/octet-stream"});
      }catch{return r.fulfill({status:404,body:""});}
     }
     if(brand==="legacy"&&u.href==="https://joinevercraft.com/manifest.webmanifest")return r.fulfill({headers:{"Access-Control-Allow-Origin":"*"},json:{name:"EverCraft"}});
     if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/collection"){
      const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"content-type"};
      if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers});
      const ids=r.request().postDataJSON()?.identifiers||[];
      return r.fulfill({json:{data:ids.map(x=>records.find(row=>row.id===(x.id||"n/a")||row.oracle_id===(x.oracle_id||"n/a"))).filter(Boolean),not_found:[]},headers});
     }
     if(u.hostname==="cards.scryfall.io")return r.fulfill({path:path.join(roots,"icon-192.png")});
     return r.abort();
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(15000);
    const notice=page.locator("#ec-move-notice"), token=page.locator("#sec-Tokens .tk").last();
    const snapshot=()=>page.evaluate(([a,b])=>({dismissal:localStorage.getItem(a),imported:localStorage.getItem(b),
      cards:JSON.parse(localStorage.ec5).decks.moveqa.cards}),[dismissKey,transferKey]);
    const edit="#/list/moveqa";
    await page.goto(origin.href+edit,{waitUntil:"domcontentloaded"});
    await page.addStyleTag({content:":root { --sab: 30px; }"});
    const before=await snapshot();
    assert.deepEqual(before,{dismissal:null,imported:null,cards:deck.cards});
    await notice.waitFor({state:"attached"});
    await token.waitFor({state:"visible"});
    const hit=()=>token.evaluate(async el=>{
      const list=document.getElementById("listmain");
      list.scrollTop=list.scrollHeight;
      // Let the existing draft-bar observer settle before sampling the final viewport.
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      list.scrollTop=list.scrollHeight;
      const box=el.getBoundingClientRect(),n=document.getElementById("ec-move-notice"),nb=n.getBoundingClientRect();
      const points=[.25,.5,.75].flatMap(x=>[.25,.5,.75].map(y=>document.elementFromPoint(box.x+box.width*x,box.y+box.height*y)));
      return {notice:getComputedStyle(n).visibility,points:points.map(at=>at?.closest("#ec-move-notice")?.id||
        (el.contains(at)?"token":at?.id||at?.className||null)),overlap:Math.max(box.top,nb.top)<Math.min(box.bottom,nb.bottom),
        atEnd:Math.abs(list.scrollHeight-list.clientHeight-list.scrollTop)<2};
    });
    const clean=await hit();
    await page.locator("#g-sol-ring .open").tap();
    const viewer=page.getByRole("dialog",{name:"Card viewer"});
    await page.locator(".viewer [data-a=card-quick-open]").click();
    await page.locator(".deck-card-actions").getByRole("button",{name:"Remove from deck",exact:true}).tap();
    await viewer.waitFor({state:"detached"});
    await page.locator("#ubsave").waitFor();
    const draft=await hit();
    if(reproducing){
      assert.equal(draft.notice,"visible",JSON.stringify({clean,draft}));
      assert(draft.points.includes("ec-move-notice")||clean.points.includes("ec-move-notice"),JSON.stringify({clean,draft}));
      console.log("REPRO",exact||"baseline",brand,width,JSON.stringify({clean,draft}));
      continue;
    }
    for(const result of [clean,draft]){
      assert.equal(result.notice,"hidden",JSON.stringify(result));
      assert(result.atEnd,JSON.stringify(result));
      assert.equal(result.points[4],"token","the token center must receive the hit: "+JSON.stringify(result));
      assert(!result.points.includes("ec-move-notice"),JSON.stringify(result));
    }
    assert.deepEqual(await snapshot(),before,"hiding a notice or making a local draft must not change saved data or dismissal");
    await page.locator("#ubundo").tap();
    await page.locator("#ubsave").waitFor({state:"hidden"});
    await page.evaluate(()=>location.hash="#/home");
    await notice.waitFor({state:"visible"});
    const entry=notice.getByRole("link",{name:brand==="legacy"?"Move my decks":"Bring my decks"});
    assert.equal(await entry.getAttribute("href"),"move/");
    assert(await entry.evaluate(el=>{
      const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),"migration action remains usable on Home without dismissing or moving anything");
    assert.deepEqual(await snapshot(),before);
    await page.evaluate(()=>location.hash="#/cards");
    await page.getByRole("heading",{name:"Card Directory",exact:true}).waitFor();
    assert.equal(await notice.evaluate(n=>getComputedStyle(n).visibility),"hidden","old address notice must not intercept Card Directory result controls");
    await page.getByRole("tab",{name:"Upcoming Cards",exact:true}).tap();
    assert.equal(await page.getByRole("tab",{name:"Upcoming Cards",exact:true}).getAttribute("aria-selected"),"true");
    await page.evaluate(()=>location.hash="#/home");
    await notice.waitFor({state:"visible"});
    assert.equal(await entry.getAttribute("href"),"move/");
    assert.deepEqual(await snapshot(),before);

    await page.evaluate(edit=>location.hash=edit,edit);
    await page.locator("#listmain").waitFor();
    await notice.waitFor({state:"hidden"});
    assert.equal(await notice.count(),1,"notice is temporarily suppressed, not removed");
    console.log("PASS",wk?"WebKit":"Chromium",brand,width,JSON.stringify({clean,draft}));
   }finally{await ctx.close();}
  }
 }finally{await browser?.close();await deny.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
