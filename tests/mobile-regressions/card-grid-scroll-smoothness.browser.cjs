// Card grid scroll smoothness: appended batches keep existing tiles and mount new
// cards in small chunks, compact phone grid tiles use the 488px normal scan while
// larger tiles and the card viewer keep the large scan, and upcoming tile art is
// decoded ahead of the scroll.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium",wk=engine==="webkit";
assert(["webkit","chromium"].includes(engine));

const uuid=i=>"aaaaaaaa-0000-4000-8000-"+String(i).padStart(12,"0");
const art=id=>Object.fromEntries(["small","normal","large","png","art_crop"].map(t=>[t,"https://cards.scryfall.io/"+t+"/front/"+id[0]+"/"+id[1]+"/"+id+(t==="png"?".png":".jpg")]));
function makeCard(i){
 const id=uuid(i);
 return {object:"card",id,oracle_id:"bbbbbbbb-0000-4000-8000-"+String(i).padStart(12,"0"),name:"Scroll Dragon "+String(i).padStart(2,"0"),
  mana_cost:"{2}{R}",cmc:3,type_line:"Creature — Dragon",oracle_text:"Flying",colors:["R"],color_identity:["R"],keywords:["Flying"],
  legalities:{commander:"legal"},games:["paper"],digital:false,promo:false,border_color:"black",frame:"2015",full_art:false,textless:false,variation:false,
  set:"clb",set_name:"Commander Legends: Battle for Baldur's Gate",set_type:"draft_innovation",collector_number:String(100+i),rarity:"uncommon",
  released_at:"2022-06-10",edhrec_rank:50+i,finishes:["nonfoil"],prices:{usd:(1+i/10).toFixed(2)},image_uris:art(id)};
}
const PAGE1=Array.from({length:60},(_,i)=>makeCard(i+1));
const PAGE2=Array.from({length:30},(_,i)=>makeCard(61+i));
const pixel=Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==","base64");

async function openSearch(browser,viewport){
 const host=await serveHomeScreen(()=>process.cwd());
 const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport,serviceWorkers:"block"});
 await useLocalLibrary(ctx,"Scroll QA");
 const origin=new URL(host.base).origin;
 await ctx.route(url=>url.origin!==origin,route=>{
  const req=route.request(),url=new URL(req.url());
  const headers={"access-control-allow-origin":"*"};
  if(url.hostname==="cards.scryfall.io")return route.fulfill({body:pixel,contentType:"image/gif",headers});
  if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"){
   const page=Number(url.searchParams.get("page")||"1");
   return route.fulfill({json:{object:"list",data:page===1?PAGE1:PAGE2,total_cards:90,has_more:page===1},headers});
  }
  if(url.hostname==="api.scryfall.com"&&/^\/cards\/[a-f0-9-]{36}$/.test(url.pathname)){
   const card=[...PAGE1,...PAGE2].find(c=>c.id===url.pathname.split("/")[2]);
   if(card)return route.fulfill({json:card,headers});
  }
  return route.fulfill({status:404,json:{object:"error"},headers});
 });
 await ctx.addInitScript(()=>{
  window.__decoded=[];
  const decode=HTMLImageElement.prototype.decode;
  HTMLImageElement.prototype.decode=function(){window.__decoded.push(this.getAttribute("src")||"");return decode.call(this)};
 });
 const page=await ctx.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.goto(host.base+"#/cards");
 await page.locator("#cq").waitFor();
 await page.locator("#cq").fill("scroll dragon");
 await page.locator("#cq").blur();
 await page.waitForFunction(()=>document.querySelectorAll("[data-release-group=directory-search] > li").length>=24);
 return {host,ctx,page,errors};
}
const tier=src=>(String(src).match(/cards\.scryfall\.io\/(\w+)\//)||[])[1]||"other";

(async()=>{
 const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  // Compact 3-column phone grid.
  {
   const {host,ctx,page,errors}=await openSearch(browser,{width:390,height:844});
   const tiles=await page.$$eval("[data-release-group=directory-search] img[data-exact-feed-art]",imgs=>imgs.map(i=>({src:i.getAttribute("src"),release:i.dataset.releaseArt||"",w:i.getBoundingClientRect().width})));
   assert.ok(tiles.length>=24,"search renders the first page");
   assert.ok(tiles[0].w<160,"compact phone tiles stay small: "+tiles[0].w);
   for(const t of tiles){
    assert.equal(tier(t.src),"normal","compact grid tile uses the 488px normal scan: "+t.src);
    assert.equal(tier(t.release),"large","tile keeps the large scan for the viewer");
   }

   // Upcoming tile art is decoded ahead of the viewport.
   await page.waitForFunction(()=>window.__decoded.some(src=>/cards\.scryfall\.io\/normal\//.test(src)));

   // Appended batch: existing tiles are the same nodes, new cards arrive in chunks.
   await page.evaluate(()=>{
    const list=document.querySelector("[data-release-group=directory-search]");
    window.__before=[...list.children];window.__adds=[];
    new MutationObserver(records=>{for(const r of records)if(r.target===list&&r.addedNodes.length)window.__adds.push(r.addedNodes.length)}).observe(list,{childList:true});
   });
   const start=await page.$$eval("[data-release-group=directory-search] > li",n=>n.length);
   await page.evaluate(()=>{const s=document.querySelector(".directory-page");s.scrollTop=s.scrollHeight});
   await page.waitForFunction(n=>document.querySelectorAll("[data-release-group=directory-search] > li").length>n,start);
   await page.waitForFunction(()=>{const tail=document.querySelector("[data-browse-tail]");return !tail||!tail.hasAttribute("data-browse-loading")});
   const appended=await page.evaluate(()=>{
    const list=document.querySelector("[data-release-group=directory-search]");
    const same=window.__before.every((li,i)=>list.children[i]===li);
    const ids=[...list.querySelectorAll("[data-directory-exact]")].map(e=>e.dataset.directoryExact);
    return {same,adds:window.__adds,count:list.children.length,unique:new Set(ids).size===ids.length,partial:list.hasAttribute("data-directory-append")};
   });
   assert.equal(appended.same,true,"appended batch does not re-render existing tiles");
   assert.equal(appended.unique,true,"appended batch adds no duplicate cards");
   assert.ok(appended.adds.length>=2,"new cards mount in more than one chunk: "+JSON.stringify(appended.adds));
   assert.ok(appended.adds.every(n=>n<=6),"each chunk stays small: "+JSON.stringify(appended.adds));
   assert.equal(appended.partial,false,"partial append marker never reaches the live grid");

   // Viewer keeps the exact printing and the large scan under the tile.
   await page.evaluate(()=>{document.querySelector(".directory-page").scrollTop=0});
   await page.locator("[data-release-group=directory-search] .directory-card").first().click();
   await page.locator(".viewer.browse-card-viewer").waitFor();
   await page.waitForFunction(()=>[...document.querySelectorAll(".viewer .slot:not(.side) img.cardimg.lo")].some(i=>i.classList.contains("on")&&i.naturalWidth));
   const viewer=await page.evaluate(()=>{const lo=[...document.querySelectorAll(".viewer .slot:not(.side) img.cardimg.lo")].find(i=>i.classList.contains("on"));return lo.getAttribute("src")});
   assert.equal(tier(viewer),"large","card viewer keeps the large scan: "+viewer);
   assert.ok(viewer.includes(uuid(1)),"card viewer keeps the tile's exact printing: "+viewer);
   assert.deepEqual(errors,[]);
   await ctx.close();await host.close();
  }
  // One-column phone grid: tiles are wide, so they keep the large scan.
  {
   const {host,ctx,page,errors}=await openSearch(browser,{width:390,height:844});
   await page.evaluate(()=>{const sel=document.querySelector('[data-directory-grid-density="cards"]');sel.value="1";sel.dispatchEvent(new Event("change"))});
   await page.waitForFunction(()=>document.querySelector("[data-directory-grid-columns]")?.dataset.directoryGridColumns==="1");
   // Wide tiles show the large scan: either as the tile source (rendered wide from
   // the start) or as the sharp overlay laid over the retained compact source.
   await page.waitForFunction(()=>{const tiles=[...document.querySelectorAll("[data-release-group=directory-search] img[data-exact-feed-art]")];return tiles.length>0&&tiles.every(i=>/cards\.scryfall\.io\/large\//.test(i.getAttribute("src"))||/cards\.scryfall\.io\/large\//.test(i.parentElement.querySelector(":scope > img[data-tile-art-upgrade]")?.getAttribute("src")||""))});
   const wide=await page.$$eval("[data-release-group=directory-search] img[data-exact-feed-art]",imgs=>imgs.map(i=>{const o=i.parentElement.querySelector(":scope > img[data-tile-art-upgrade]");if(!o)return null;const a=i.getBoundingClientRect(),b=o.getBoundingClientRect();return {same:i.isConnected,aligned:Math.abs(a.x-b.x)<1&&Math.abs(a.y-b.y)<1&&Math.abs(a.width-b.width)<1&&Math.abs(a.height-b.height)<1,natural:o.naturalWidth}}));
   for(const w of wide)if(w){assert.equal(w.same,true,"wide tile keeps its original image node");assert.equal(w.aligned,true,"sharp overlay covers the tile exactly: "+JSON.stringify(w))}
   // Returning to the compact grid removes the overlay again.
   await page.evaluate(()=>{const sel=document.querySelector('[data-directory-grid-density="cards"]');sel.value="3";sel.dispatchEvent(new Event("change"))});
   await page.waitForFunction(()=>document.querySelector("[data-directory-grid-columns]")?.dataset.directoryGridColumns==="3"&&!document.querySelector("img[data-tile-art-upgrade]"));
   assert.deepEqual(errors,[]);
   await ctx.close();await host.close();
  }
  console.log("card-grid-scroll-smoothness "+engine+" PASS");
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exit(1)});
