// Owner-approved Deck Edit Game Changer pill (Jonathan, Jan 1, 2027, 9:41 PM CT):
// one line, full words, card viewer ember style, in the true bottom-left corner
// with NEW (owner update, Jan 1, 2027, 11:19 PM CT). Real deck tiles, test-only policy.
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
  const deck={id:"gandalf",name:"Game Changer placement QA",cmd:["gandalf-the-white"],cards,pr:{},created:1,edited:1,status:"draft",notes:[],tests:[],runs:[],newAt:{"drannith-magistrate":Date.now(),"soul-warden":Date.now()}};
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
   // WebKit can still be resizing the card frame after two animation frames.
   // Wait for the unchanged menu control to settle against the card before measuring badges.
   await page.waitForFunction(()=>["drannith-magistrate","the-one-ring","soul-warden"].every(id=>{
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
    assert.ok(row.p.bottom<=row.c.bottom-3&&row.p.top>=row.c.top+row.c.height/2,where+" sits at the bottom of the card");
    // Visible three-dot circle: 24px, inset 10px inside the 44px target.
    const dotLeft=row.m.left+10;
    assert.ok(dotLeft-row.p.right>=3.5,where+" gap to the visible three-dot button "+(dotLeft-row.p.right));
    assert.ok(row.m.width>=43.5&&row.m.height>=43.5,where+" existing menu hit target");
    if(row.t){
     assert.ok(row.p.bottom<=row.t.top-2,where+" NEW remains unobscured");
    }else{
     assert.ok(Math.abs(row.c.bottom-row.p.bottom-4)<=1,where+" 4px above the card's bottom edge");
    }
    if(width===390&&!row.t){
     assert.ok(row.p.height>=16.5&&row.p.height<=18.5,where+" approved phone size, not shrunk further "+row.p.height);
    }
   }
   const corner=await page.evaluate(()=>{
    const badgeStyle=e=>{const s=getComputedStyle(e),m=s.transform==="none"?1:new DOMMatrixReadOnly(s.transform).a;
     return {height:s.height,fontFamily:s.fontFamily,fontSize:s.fontSize,fontWeight:s.fontWeight,letterSpacing:s.letterSpacing,textTransform:s.textTransform,scale:m}};
    const inset=(e,c)=>{const r=e.getBoundingClientRect();return {left:r.left-c.left,right:r.right-c.left,top:r.top-c.top,bottom:c.bottom-r.bottom,width:r.width,height:r.height}};
    return ["drannith-magistrate","the-one-ring","soul-warden"].map(id=>{
     const tile=document.getElementById("g-"+id),open=tile.querySelector(":scope > .open");
     const c=(open.querySelector(".cardimg")||open).getBoundingClientRect();
     const pill=tile.querySelector(".ec-card-grid-gc"),tag=tile.querySelector(":scope > .newtag"),menu=tile.querySelector(".ec-card-quick-trigger");
     return {id,cardWidth:c.width,cardHeight:c.height,pill:pill?inset(pill,c):null,tag:tag?inset(tag,c):null,menu:inset(menu,c),
      tagText:tag?.textContent,tagColor:tag?getComputedStyle(tag).color:null,
      tagStyle:tag?badgeStyle(tag):null,pillStyle:pill?badgeStyle(pill):null};
    });
   });
   const [stack,onlyGC,onlyNew]=corner;
   const where=engine+" "+width+" corner "+JSON.stringify(corner);
   assert.ok(stack.pill&&stack.tag&&onlyGC.pill&&!onlyGC.tag&&onlyNew.tag&&!onlyNew.pill,where+" all three fixtures");
   assert.equal(onlyNew.tagText,"New",where);
   for(const row of [stack,onlyNew]){
    assert.equal(row.tagText,"New",where);
    for(const key of ["height","fontFamily","fontSize","fontWeight","letterSpacing","textTransform"]){
     assert.equal(row.tagStyle[key],onlyGC.pillStyle[key],where+" matching badge "+key);
    }
    assert.equal(row.tagStyle.fontSize,"9.5px",where);
    assert.equal(row.tagStyle.fontWeight,"600",where);
    assert.ok(["normal","0px"].includes(row.tagStyle.letterSpacing),where+" no extra letter spacing");
    assert.equal(row.tagStyle.textTransform,"none",where);
   }
   assert.equal(onlyNew.tagColor,"rgb(74, 222, 128)",where);
   const near=(actual,expected,message)=>assert.ok(Math.abs(actual-expected)<=1,where+" "+message+" "+actual+" != "+expected);
   for(const badge of [onlyNew.tag,onlyGC.pill,stack.tag]){
    near(badge.left,4,"left inset");
    near(badge.bottom,4,"bottom inset");
    near(badge.left,badge.bottom,"even corner inset");
   }
   near(onlyNew.tag.left,onlyGC.pill.left,"NEW and Game Changer share the left edge");
   near(onlyNew.tag.bottom,onlyGC.pill.bottom,"NEW and Game Changer share the bottom edge");
   near(onlyNew.tag.height,onlyGC.pill.height,"New and Game Changer have the same rendered height");
   near(stack.tag.height,stack.pill.height,"stacked badges have the same rendered height");
   near(stack.pill.left,stack.tag.left,"stacked badges share the left edge");
   near(stack.pill.left,4,"stacked Game Changer left inset");
   near(stack.tag.top-(stack.pill.top+stack.pill.height),4,"stacked Game Changer directly above NEW");
   for(const row of corner){
    near(row.menu.bottom,2,"three-dot button stays in place");
    near(row.cardWidth-row.menu.right,0,"three-dot button stays at the right edge");
    near(row.menu.width,44,"three-dot hit target");
    for(const badge of [row.pill,row.tag].filter(Boolean)){
     assert.ok(badge.left>=0&&badge.bottom>=0&&badge.right<=row.cardWidth+.5&&badge.top>=0,where+" badge inside the card");
     assert.ok(badge.right<=row.menu.left+10,where+" badge clear of the visible three-dot button");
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
