// Owner-approved Deck Edit Game Changer pill (Jonathan, Jan 1, 2027, 9:41 PM CT):
// one line, full words, card viewer ember style, bottom-left and level with the
// visible three-dot button, never touching it. Real deck tiles, test-only policy.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium",wk=engine==="webkit";
assert(["webkit","chromium"].includes(engine));

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
  const cards={"gandalf-the-white":1,plains:92,"drannith-magistrate":1,"the-one-ring":1,"sol-ring":1,"soul-warden":1};
  const deck={id:"gandalf",name:"Game Changer placement QA",cmd:["gandalf-the-white"],cards,pr:{},created:1,edited:1,status:"draft",notes:[],tests:[],runs:[],newAt:{"drannith-magistrate":Date.now()}};
  await useLocalLibrary(ctx,"Corner QA",{decks:{gandalf:deck}});
  const fixture=await commanderBrowserFixture(),origin=new URL(host.base).origin;
  await ctx.route("**/*",async route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.origin===origin)return route.continue();
   const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":request.headers()["access-control-request-headers"]||"accept,content-type,cache-control,pragma"};
   if(request.method()==="OPTIONS")return route.fulfill({status:204,headers});
   const body=fixture.routes.get(url.href);
   if(body)return route.fulfill({body,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers});
   return route.fulfill({status:404,contentType:"application/json",headers,body:'{"object":"error","code":"not_found","status":404}'});
  });
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(host.base+"#/list/gandalf",{waitUntil:"domcontentloaded"});
  for(const id of ["drannith-magistrate","the-one-ring"]){
   await page.locator("#g-"+id+" .ec-card-grid-gc").waitFor({state:"visible",timeout:30000});
  }
  await page.evaluate(()=>document.fonts.ready);
  for(const width of [320,375,390,430,1024,1280]){
   await page.setViewportSize({width,height:width>=1024?900:844});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const rows=await page.evaluate(()=>{
    const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
    return ["drannith-magistrate","the-one-ring"].map(id=>{
     const tile=document.getElementById("g-"+id),pill=tile.querySelector(".ec-card-grid-gc"),label=pill.querySelector(".ec-gc-full"),menu=tile.querySelector(".ec-card-quick-trigger"),card=tile.querySelector(":scope > .open"),tag=tile.querySelector(":scope > .newtag");
     const style=getComputedStyle(pill),p=rect(pill),c=rect(card),m=rect(menu);
     const range=document.createRange();range.selectNodeContents(label);
     const lineRects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);
     const lineTops=new Set(lineRects.map(r=>Math.round(r.top)));
     return {id,p,c,m,t:tag?rect(tag):null,text:label.textContent,visible:getComputedStyle(label).display!=="none",lines:lineTops.size,
      font:parseFloat(style.fontSize),color:style.color,background:style.backgroundColor,image:style.backgroundImage,whiteSpace:style.whiteSpace,
      border:style.borderTopWidth,overflowX:pill.scrollWidth>pill.clientWidth+1||label.scrollWidth>label.clientWidth+1};
    });
   });
   for(const row of rows){
    const where=engine+" "+width+" "+row.id+" "+JSON.stringify(row);
    assert.equal(row.text,"Game Changer",where);
    assert.ok(row.visible,where+" full words visible");
    assert.equal(row.whiteSpace,"nowrap",where+" one line");
    assert.equal(row.lines,1,where+" renders on a single line");
    assert.ok(!row.overflowX,where+" label not clipped");
    assert.equal(row.font,9.5,where+" approved badge size");
    assert.equal(row.color,"rgb(255, 154, 108)",where+" card viewer orange text");
    assert.equal(row.background,"rgb(16, 16, 16)",where+" dark ember fill");
    assert.match(row.image,/rgba\(244, 91, 36, 0\.16\)/,where+" card viewer ember tint");
    assert.equal(row.border,"0px",where+" no outline");
    // Bottom-left of the tile.
    const leftInset=row.p.left-row.c.left;
    assert.ok(leftInset>=3&&leftInset<=9,where+" bottom-left placement "+leftInset);
    assert.ok(row.p.bottom<=row.c.bottom-8&&row.p.top>=row.c.top+row.c.height/2,where+" sits at the bottom of the card");
    // Visible three-dot circle: 24px, inset 10px inside the 44px target.
    const dotLeft=row.m.left+10;
    assert.ok(dotLeft-row.p.right>=3.5,where+" gap to the visible three-dot button "+(dotLeft-row.p.right));
    assert.ok(row.m.width>=43.5&&row.m.height>=43.5,where+" existing menu hit target");
    if(row.t){
     assert.ok(row.p.bottom<=row.t.top-2,where+" NEW remains unobscured");
    }else{
     const pillCenter=(row.p.top+row.p.bottom)/2,dotCenter=(row.m.top+row.m.bottom)/2;
     assert.ok(Math.abs(pillCenter-dotCenter)<=1.5,where+" vertically level with the three-dot button "+(pillCenter-dotCenter));
    }
    if(width===390&&!row.t){
     assert.ok(row.p.height>=16.5&&row.p.height<=18.5,where+" approved phone size, not shrunk further "+row.p.height);
    }
   }
   if(width===390){
    await page.getByRole("button",{name:"Card actions for The One Ring",exact:true}).click();
    await page.locator(".deck-card-actions").waitFor({state:"visible"});
    await page.locator(".deck-card-menu-scrim").click({position:{x:4,y:4}});
    await page.locator(".deck-card-actions").waitFor({state:"hidden"});
   }
  }
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log("PASS",engine,"Deck Edit Game Changer pill: one line, bottom-left, level with and clear of the three-dot button");
 }finally{await browser?.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
