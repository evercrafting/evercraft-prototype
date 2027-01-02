// Owner phone screenshot: full Game Changer words are beside the dots, not
// floating over printed rules. Use real deck tiles and a test-only policy.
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
  for(const width of [320,375,390,430,440,1024,1280]){
   await page.setViewportSize({width,height:844});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   // WebKit can still be resizing the card frame after two animation frames.
   // Wait for the unchanged menu control to settle against the card before measuring badges.
   await page.waitForFunction(()=>["drannith-magistrate","the-one-ring"].every(id=>{
    const tile=document.getElementById("g-"+id);
    if(!tile)return false;
    const c=tile.getBoundingClientRect(),o=tile.querySelector(":scope > .open").getBoundingClientRect();
    const m=tile.querySelector(":scope > .ec-card-quick-trigger").getBoundingClientRect();
    return Math.abs(c.bottom-m.bottom-2)<=1&&Math.abs(c.bottom-o.bottom)<=1;
   }));
   const rows=await page.evaluate(()=>{
    const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
    return ["drannith-magistrate","the-one-ring"].map(id=>{
     const tile=document.getElementById("g-"+id),pill=tile.querySelector(".ec-card-grid-gc"),label=pill.querySelector(".ec-gc-full"),menu=tile.querySelector(".ec-card-quick-trigger"),card=tile.querySelector(":scope > .open"),tag=tile.querySelector(":scope > .newtag");
     const style=getComputedStyle(pill),p=rect(pill),c=rect(card),m=rect(menu),t=tag?rect(tag):null;
     const range=document.createRange();range.selectNodeContents(label);
     const lines=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);
     return {id,p,c,m,t,text:label.textContent,visible:getComputedStyle(label).display!=="none",font:parseFloat(style.fontSize),color:style.color,background:style.backgroundColor,
      clipped:pill.scrollWidth>pill.clientWidth+1||label.scrollWidth>label.clientWidth+1||lines.some(r=>r.left<p.left-1||r.right>p.right+1||r.top<p.top-1||r.bottom>p.bottom+1),
      title:pill.title};
    });
   });
   for(const row of rows){
    const where=engine+" "+width+" "+row.id+" "+JSON.stringify(row);
    assert.equal(row.text,"Game Changer",where);
    assert.equal(row.title,"Game Changer",where);
    assert.ok(row.visible&&row.font===9.5,where+" approved 9.5px badge size");
    assert.equal(row.background,"rgb(16, 16, 16)",where);
    assert.equal(row.color,"rgb(255, 154, 108)",where);
    assert.ok(!row.clipped,where+" label fits without clipping");
    assert.ok(row.m.width>=43.5&&row.m.height>=43.5,where+" existing menu hit target");
    assert.ok(row.p.right<=row.m.left+10-3,where+" clear of the visible three-dot button");
    assert.ok(row.p.left>=row.c.left-.5&&row.p.left<=row.c.left+9,where+" left edge");
    assert.ok(row.p.right<=row.c.right+.5&&row.p.top>=row.c.top&&row.p.bottom<=row.c.bottom+.5,where+" full card containment");
    assert.ok(row.p.height<=18.5,where+" one-line badge");
    const pillCenter=(row.p.top+row.p.bottom)/2;
    if(row.id==="drannith-magistrate"){
     assert.ok(row.t,where+" NEW fixture must be present");
     assert.ok(row.p.bottom<=row.t.top-2,where+" NEW remains unobscured");
     const gap=row.t.top-row.p.bottom;
     assert.ok(gap>=2&&gap<=8,where+" directly above NEW "+gap);
    }else{
     assert.equal(row.t,null,where);
     // Owner-approved corner placement: an even 4px inset, over the collector-info strip.
     assert.ok(Math.abs(row.c.bottom-row.p.bottom-4)<=1,where+" 4px above the card's bottom edge "+(row.c.bottom-row.p.bottom));
     assert.ok(Math.abs(row.p.left-row.c.left-4)<=1,where+" 4px from the card's left edge "+(row.p.left-row.c.left));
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
  console.log("PASS",engine,"Game Changer full-word corner, NEW stack and actual menu hit target");
 }finally{await browser?.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
