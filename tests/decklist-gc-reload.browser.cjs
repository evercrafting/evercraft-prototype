// Reload directly on a Decklist with Game Changers; badges must appear once the Commander policy loads.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("./support/commander-policy-browser.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
// Game Changers in the isolated policy fixture: Drannith Magistrate (creature), The One Ring (artifact).
const GC=["drannith-magistrate","the-one-ring"], PLAIN=["ainok-strike-leader","soul-warden"];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const cards={"gandalf-the-white":1,plains:80}; for(const s of [...GC,...PLAIN,"lightning-greaves","sol-ring","swords-to-plowshares","path-to-exile"])cards[s]=1; cards.plains=92;
  const deck={id:"gandalf",name:"Gandalf and the Fellowship",cmd:["gandalf-the-white"],cards,pr:{},created:1,edited:1,status:"draft",notes:[],tests:[],runs:[],
   newAt:{"drannith-magistrate":Date.now()}};
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"GC reload QA",{decks:{gandalf:deck}});
  const fixture=await commanderBrowserFixture();
  let release; const gate=new Promise(r=>release=r);
  await ctx.route("**/*",async route=>{
   const url=new URL(route.request().url());
   const body=fixture.routes.get(url.href);
   if(body){await gate;return route.fulfill({body,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers:{"access-control-allow-origin":"*"}});}
   if(url.protocol==="https:"&&url.origin!==new URL(host.base).origin){try{const res=await fetch(url.href,{headers:{"user-agent":"EverCraftQA/1.0"}});return route.fulfill({status:res.status,headers:{"content-type":res.headers.get("content-type")||"application/octet-stream","access-control-allow-origin":"*"},body:Buffer.from(await res.arrayBuffer())});}catch(e){return route.abort();}}
   return route.continue();
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>{if(!/access control checks/.test(e.message))errors.push(e.message)});
  await page.goto(host.base+"#/list/gandalf",{waitUntil:"domcontentloaded"});
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator("#decklist-results .gc .cardimg").first().waitFor({timeout:30000});
  await page.waitForTimeout(1500);
  assert.equal(await page.locator("#decklist-results .ec-card-grid-gc").count(),0,"no badges before the policy loads");
  const snap=()=>page.evaluate(()=>{const m=document.querySelector('#app > main.screen');return {closed:[...document.querySelectorAll('.dsec.closed')].map(e=>e.id),scroll:m?m.scrollTop:window.scrollY};});
  await page.evaluate(()=>{const h=document.querySelector('#sec-Instant button.dsec-h');if(h)h.click();const m=document.querySelector('#app > main.screen');if(m&&m.scrollHeight>m.clientHeight+200)m.scrollTop=200;else window.scrollTo(0,200);});
  await page.waitForTimeout(500);
  const before=await snap();
  release();
  await page.locator("#decklist-results .ec-card-grid-gc").first().waitFor({state:"attached",timeout:20000});
  await page.waitForTimeout(800);
  const after=await snap();
  const badged=await page.evaluate(()=>[...document.querySelectorAll('#decklist-results .gc')].filter(g=>g.querySelector('.ec-card-grid-gc')).map(g=>g.id.replace('g-','')));
  for(const s of GC)assert.ok(badged.includes(s),"Game Changer badge on "+s+" after policy load: "+JSON.stringify(badged));
  for(const s of PLAIN)assert.ok(!badged.includes(s),"non Game Changer has no badge: "+s);
  assert.deepEqual(after.closed,before.closed,"collapsed sections preserved");
  assert.ok(before.closed.length>0,"a section was collapsed before the rerender");
  assert.ok(Math.abs(after.scroll-before.scroll)<3,"scroll preserved "+before.scroll+" -> "+after.scroll);
  // The badge is the one-line card-viewer-style full-word Game Changer pill, fully inside its card tile at 320, 390 and 430 and on desktop at 1024 and 1280.
  for (const width of [320,375,390,430,440,1024,1280]) {
   await page.setViewportSize({width,height:844});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const pills=await page.evaluate(()=>[...document.querySelectorAll('#decklist-results .gc .ec-card-grid-gc')].map(b=>{
    const tile=(b.closest('.gc').querySelector(':scope > .open')||b.closest('.gc')).getBoundingClientRect(), r=b.getBoundingClientRect();
    const full=b.querySelector('.ec-gc-full'), cs=getComputedStyle(b);
    const menu=b.closest('.gc').querySelector(':scope > button:not(.open)');
    const mr=menu?.getBoundingClientRect();
    const card=b.closest('.gc').querySelector(':scope > .open :is(.cardimg,.img-fallback)')||b.closest('.gc').querySelector(':scope > .open');
    const cr=card.getBoundingClientRect();
    const nw=b.closest('.gc').querySelector(':scope > .newtag'),nr=nw?.getBoundingClientRect();
    return {background:cs.backgroundColor,backgroundImage:cs.backgroundImage,radius:cs.borderRadius,border:[cs.borderTopWidth,cs.borderRightWidth,cs.borderBottomWidth,cs.borderLeftWidth],outline:cs.outlineStyle,family:cs.fontFamily,
     cardInside:r.left>=cr.left-0.5&&r.right<=cr.right+0.5&&r.top>=cr.top-0.5&&r.bottom<=cr.bottom+0.5,
     belowTitle:r.top>=cr.top+cr.height*.15,
     left:(r.left-cr.left),bottom:cr.bottom-r.bottom,
     newClear:!nr||!nr.width||r.left>=nr.right-.5||r.right<=nr.left+.5||r.top>=nr.bottom-.5||r.bottom<=nr.top+.5,
     id:b.closest('.gc').id,text:full&&getComputedStyle(full).display!=='none'?full.textContent:'',font:parseFloat(cs.fontSize),color:cs.color, accessible:b.title, height:r.height, menuClear:!!mr&&(r.right<=mr.left+10-3||r.bottom<=mr.top+10+0.5),
     clipped:b.scrollWidth>b.clientWidth+1||(full&&full.scrollWidth>full.clientWidth+1),
     inside:r.left>=tile.left-0.5&&r.right<=tile.right+0.5&&r.top>=tile.top-0.5&&r.bottom<=tile.bottom+0.5,
     box:[r.left-tile.left,tile.right-r.right,tile.bottom-r.bottom,r.width].map(x=>+x.toFixed(1))};
   }));
   assert.ok(pills.length>=2,width+": Game Changer pills present");
   for (const pill of pills) {
    assert.equal(pill.text,"Game Changer",width+": pill shows the full words on "+pill.id);
    assert.equal(pill.accessible,"Game Changer");
    assert.ok(pill.height<=18.5,width+": pill stays one line "+pill.height);
    assert.ok(pill.menuClear,width+": badge clear of the visible three-dot button");
    assert.equal(pill.font,9.5,width+": pill text is the approved 9.5px badge size on "+pill.id+" "+pill.font);
    assert.equal(pill.color,"rgb(255, 154, 108)",width+": card viewer orange text on "+pill.id);
    assert.equal(pill.background,"rgb(16, 16, 16)",width+": dark ember base on "+pill.id);
    assert.equal(pill.backgroundImage,"linear-gradient(rgba(244, 91, 36, 0.16), rgba(244, 91, 36, 0.16)), none",width+": card viewer ember tint on "+pill.id);
    assert.equal(pill.radius,"9px",width+": rounded pill on "+pill.id);
    assert.deepEqual(pill.border,["0px","0px","0px","0px"],width+": no outline border");
    assert.equal(pill.outline,"none",width+": no outline");
    assert.match(pill.family,/Inter/);
    assert.ok(pill.cardInside,width+": pill fully inside the card image on "+pill.id+" "+JSON.stringify(pill));
    assert.ok(pill.belowTitle,width+": pill clear of the printed card name and mana cost on "+pill.id);
    assert.ok(pill.newClear,width+": pill clear of NEW on "+pill.id);
    assert.ok(pill.left>=0&&pill.left<=10,width+": pill at the left of the card on "+pill.id);
    if(width>=1024)assert.ok(pill.bottom>=6&&pill.bottom<=(pill.id==="g-drannith-magistrate"?34:16.5)&&pill.bottom>=(pill.id==="g-drannith-magistrate"?6:13.5),width+": desktop pill at the bottom-left corner on "+pill.id+" "+JSON.stringify(pill.box));
    assert.equal(pill.clipped,false,width+": pill text not clipped on "+pill.id);
    assert.ok(pill.inside,width+": pill fully inside the tile on "+pill.id+" "+JSON.stringify(pill.box));
   }
  }
  assert.deepEqual(errors,[]);
  console.log("PASS",wk?"webkit":"chromium",JSON.stringify({badged,before,after}));
 } finally {await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exit(1)});
