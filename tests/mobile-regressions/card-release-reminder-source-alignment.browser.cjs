// Exact same real preview with/without its optional attribution; normal detail entry.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
const fixture=structuredClone(require("../../feed5.json"));
// Frozen exact current catalog row, so the regression survives normal release-feed rotation.
const card={id:"preview:2b77b14d-7c85-4eb5-87b4-542a88957242",status:"revealed",
 set:{code:"nau",name:"Nauctis: The Sunken Realm",parent_set_code:null},
 released:"2027-02-05",rel_state:"confirmed",
 source:"https://magic.wizards.com/en/products/nauctis-the-sunken-realm/card-image-gallery",
 pv:{previewed_at:null,outlet:null,outlet_url:null,outlet_is_official:null},
 card:{n:"Goramou the Coral-Taken",s:"goramou-the-coral-taken",
 oid:"2b77b14d-7c85-4eb5-87b4-542a88957242",sid:"85960e36-fe7b-4ec2-8e97-bcb41966a3f7",
 tl:"Legendary Creature — Shark",mc:"{1}{R}{G}",mv:3,ot:"When Goramou enters, create a Blood token. (It's an artifact with \"{1}, {T}, Discard a card, Sacrifice this token: Draw a card.\")\nWhenever you discard one or more land cards, you may exile one of them from your graveyard. If you do, put that card onto the battlefield tapped at the beginning of the next end step.",ci:["G","R"],kw:[],gc:false,
 uri:"https://scryfall.com/card/nau/220/goramou-the-coral-taken",cn:"220",legal:"pending_release",rarity:"rare",reprint:false},
 review:false};
fixture.previews=[card,...fixture.previews.filter(row=>row.id!==card.id)];
const id=card.id,source=card.source;
const viewports=[[320,844],[375,844],[390,844],[430,932],[440,932],[844,390],[1280,900]];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/feed5.json"?JSON.stringify(fixture):bytes});
 let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],
   viewport:{width:390,height:844},timezoneId:"America/Chicago",serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(context,"Release reminder alignment QA");
   await context.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
   const page=await context.newPage();page.setDefaultTimeout(15000);
   await page.clock.setFixedTime(new Date("2026-12-30T18:00:00Z"));
   const route=host.base+"#/new/previews?release="+encodeURIComponent(id);
   const notice=page.locator("#card-release-info .directory-preview-notice");
   const toggle=notice.getByRole("button",{name:"Remind Me",exact:true});
   async function open(withSource){
    await page.setViewportSize({width:390,height:844});
    card.source=withSource?source:null;
    if(withSource)await page.reload({waitUntil:"domcontentloaded"});
    else await page.goto(route,{waitUntil:"domcontentloaded"});
    const tile=page.locator("[data-release-id='"+id+"'] .frow").first();
    await tile.tap();
    await toggle.waitFor();
    assert.equal(await toggle.getAttribute("data-v"),id);
    assert.match(await notice.innerText(),/Feb\s+5/);
    const link=notice.getByRole("link",{name:"Official source",exact:true});
    await link.waitFor({state:withSource?"visible":"detached"});
    assert.equal(await link.count(),withSource?1:0,"fixture carries only its actual optional attribution");
    if(withSource)assert.equal(await link.getAttribute("href"),source);
    await page.evaluate(()=>document.fonts.ready);
   }
   async function dimensions(width,height){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    return notice.evaluate(el=>{
     const title=el.querySelector("b"),date=title.nextElementSibling,button=el.querySelector("button"),link=el.querySelector("a");
     const price=(el.closest("#vinfo")||el.closest(".cd-meta")).querySelector(".prc-r, .cd-price");
     const rect=node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height}};
     return {outer:rect(el),title:rect(title),date:rect(date),button:rect(button),link:link?rect(link):null,price:rect(price)};
    });
   }
   const baseline=[];
   await open(false);
   for(const [w,h] of viewports)baseline.push(await dimensions(w,h));
   await open(true);
   for(let i=0;i<viewports.length;i++){
    const [w,h]=viewports[i],a=baseline[i],b=await dimensions(w,h);
    const tolerance=1.5;
    const relative=g=>[g.button.x-g.outer.x,g.button.y-g.title.y,
     g.button.y+g.button.h/2-(g.title.y+g.date.bottom)/2,g.button.w,g.button.h,g.date.w];
    for(const [j,v] of relative(a).entries())assert(Math.abs(v-relative(b)[j])<=tolerance,
     `${w}×${h}: optional source moved/resized the date or reminder ${JSON.stringify({a,b})}`);
    for(const g of [a,b]){
     assert(g.button.w>=43.5&&g.button.h>=43.5,"44px effective reminder target");
     assert(g.button.x>=g.outer.x-tolerance&&g.button.right<=g.outer.right+tolerance,"reminder stays within metadata rail");
     assert(g.date.right<=g.outer.right+tolerance,"date stays within metadata rail");
     const overlap=(u,v)=>Math.min(u.right,v.right)-Math.max(u.x,v.x)>1&&Math.min(u.bottom,v.bottom)-Math.max(u.y,v.y)>1;
     assert(!overlap(g.title,g.button)&&!overlap(g.date,g.button),"date/title and action cannot overlap");
     assert(g.price.y>=g.outer.bottom-tolerance,"release details remain above price");
    }
    assert(b.link&&b.link.y>=Math.max(b.date.bottom,b.button.bottom)-tolerance,"official link sits below the date/action row");
    assert(b.link.right<=b.outer.right+tolerance,"official link stays in rail");
   }
   await page.setViewportSize({width:390,height:844});
   await toggle.tap();
   const selected=notice.getByRole("button",{name:"Reminder Set",exact:true});
   await selected.waitFor();
   assert.equal(await selected.getAttribute("aria-pressed"),"true");
   assert.equal(await selected.getAttribute("data-v"),id);
   await selected.tap();await toggle.waitFor();
   assert.equal(await toggle.getAttribute("aria-pressed"),"false");
   assert.equal(await page.evaluate(id=>!!JSON.parse(localStorage.ec5).feed.alerts[id],id),false);
   console.log(engine+": exact preview source-independent date/action geometry, 7 viewports, reminder toggle/retap PASS");
  }finally{await context.close()}
 }finally{if(browser)await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
