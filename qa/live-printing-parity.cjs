const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit", baseline=process.env.EC_PRINT_TILE_BASELINE;
const feed=require("../feed5.json"), globals={window:{}};
vm.runInNewContext(fs.readFileSync("data5.js","utf8"),globals);
const slugs=["ojer-taq-deepest-foundation-temple-of-civilization","sol-ring","gandalf-the-white","arcane-signet","sol-ring","gandalf-the-white","arcane-signet"];
const rows=slugs.map((slug,i)=>{
 const c=globals.window.EC5.cards[slug],id="a1111111-1111-4111-8111-"+String(i+11).padStart(12,"0");
 const cn=["2030714-2100-2142","2","125A","722","4813","887","1234"][i];
 const set=i===0?"qaxy":"qa",finish=i===0?"foil":i===2?"etched":"nonfoil",date="2026-12-"+String(14-i).padStart(2,"0");
 const price=i===1?"1234.56":"12.34";
 const uri="https://scryfall.com/card/"+set+"/"+cn+"/"+slug;
 return {slug,c,id,set,cn,finish,date,price,uri,line:[c.n,c.oid,set,cn,date,[finish],[],uri,id]};
});
function quote(r){
 return {object:"card",id:r.id,oracle_id:r.c.oid,name:r.c.n,type_line:r.c.tl,oracle_text:r.c.ot,mana_cost:r.c.mc,cmc:r.c.mv,
  layout:r.c.layout||"normal",games:["paper"],lang:"en",finishes:[r.finish],set:r.set,set_name:"Printing Layout QA",
  collector_number:r.cn,released_at:r.date,legalities:{commander:"legal"},prices:{[r.finish==="foil"?"usd_foil":r.finish==="etched"?"usd_etched":"usd"]:r.price},
  scryfall_uri:r.uri,image_uris:{normal:"https://cards.scryfall.io/normal/front/a/1/"+r.id+".jpg",large:"https://cards.scryfall.io/large/front/a/1/"+r.id+".jpg"}};
}
(async()=>{
 const host={base:process.env.EVERCRAFT_TEST_URL,close:async()=>{}};
 assert(["https://joinevercraft.com/","https://evercrafting.github.io/evercraft-prototype/"].includes(host.base),"exact authorized normal origin");
 const engine=wk?webkit:chromium, browser=await engine.launch(wk?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]});
 try{
  for(const [width,text] of [[320,100],[wk?390:412,100],[320,155]]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce",locale:"en-US"});
   try{
    await useLocalLibrary(ctx,"Printing layout QA",{prefs:{cxLayout:"grid"},decks:{fixture:{id:"fixture",name:"Printing Layout QA Fixture",
     kind:"built",cmd:["gandalf-the-white"],cards:Object.fromEntries(slugs.map(s=>[s,1])),pr:{},runs:[],status:"draft",newAt:{},visibility:"private"}}});
    await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
    await ctx.route("**/*",r=>{
     const req=r.request(),u=new URL(req.url()),origin=new URL(host.base);
     if(u.origin===origin.origin&&u.pathname.startsWith(origin.pathname)){
       if(!["GET","HEAD"].includes(req.method()))return r.abort();
       if(u.pathname===new URL("feed5.json",host.base).pathname)return r.fulfill({json:{...feed,prints:rows.map(r=>r.line)}});
       return r.continue();
     }
     // A synthetic Scryfall collection lookup is fulfilled locally below;
     // no external request is ever continued, and prod mutations are denied.
     if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/collection"){
       const ids=JSON.parse(r.request().postData()||"{}").identifiers||[];
       return r.fulfill({json:{object:"list",data:rows.filter(a=>ids.some(x=>x.id===a.id)).map(quote),not_found:ids.filter(x=>!rows.some(a=>x.id===a.id))}});
     }
     const row=rows.find(a=>u.pathname.includes(a.id)||u.pathname.endsWith("/"+a.set+"/"+a.cn)||u.searchParams.get("q")?.includes(a.c.oid));
     if(!row)return r.abort();
     if(r.request().resourceType()==="image"){
       // All synthetic printing IDs retain their own exact requested URLs.
       // The border fixture serves geometry only, not a different real card.
       return r.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#fff"/><rect x="20" y="20" width="448" height="640" fill="#184a60"/></svg>'});
     }
     if(u.hostname==="api.scryfall.com")return r.fulfill({json:u.pathname==="/cards/search"?{object:"list",data:[quote(row)],has_more:false}:quote(row)});
     return r.abort();
    });
    const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(14000);
    await p.clock.setFixedTime(new Date("2026-12-15T14:00:00Z"));
    await p.goto(host.base+"#/new/printings",{waitUntil:"domcontentloaded"});
    await p.waitForURL(/#\/new\/printings$/);
    const grid=p.locator(".magic-printing-results.directory-grid");
    await grid.waitFor();
    if(text!==100)await p.addStyleTag({content:'.magic-printing-results .directory-card-name{font-size:'+text*.11+'px}.magic-printing-results :is(.directory-print-id,.directory-price){font-size:'+text*.108+'px}'});
    const items=grid.locator(".directory-card");
    assert.equal(await items.count(),7,await grid.innerText());
    await items.nth(0).locator(".directory-price",{hasText:"$12.34"}).waitFor();
    await items.nth(1).locator(".directory-price",{hasText:"$1234.56"}).waitFor();
    await grid.locator("img").evaluateAll(async imgs=>{for(const img of imgs){img.loading="eager";await img.decode()}});
    const g=await items.evaluateAll(nodes=>nodes.map(el=>{
     const box=(selector)=>{const node=el.querySelector(selector);const {x,y,width,height,bottom}=node.getBoundingClientRect();return{x,y,width,height,bottom}};
     const img=el.querySelector("img");
     return {tile:box(".directory-card-art"),title:box(".directory-card-name"),meta:box(".directory-print-id"),price:box(".directory-price"),
       artFit:getComputedStyle(img).objectFit,outline:getComputedStyle(img).outlineWidth,src:img.src,aria:el.textContent};
    }));
    const [a,b,c,d,e]=g;
    const delta=(key)=>Math.max(...[a,b,c].map(x=>x[key].y))-Math.min(...[a,b,c].map(x=>x[key].y));
    const gap=d.tile.y-Math.max(a.price.bottom,b.price.bottom,c.price.bottom);
    console.log(engine.name(),width,text+"%","spread art/title/meta/price",["tile","title","meta","price"].map(delta),"row gap",gap.toFixed(2));
    assert(g.every(r=>r.artFit==="contain"&&r.outline==="0px"&&Math.abs(r.tile.width/r.tile.height-146/204)<.02&&r.src.includes("/a1111111-")));
    assert(Math.abs(d.tile.x-a.tile.x)<1&&Math.abs(e.tile.x-b.tile.x)<1&&Math.abs(d.tile.y-e.tile.y)<1);
    assert.match(a.aria,/QAXY #2030714-2100-2142/);
    // Finish is now announced in the shared rail, not duplicated in edition.
    assert.equal(await items.first().locator(".directory-card-indicators [data-card-grid-finish]").getAttribute("title"),"Foil");
    if(process.env.EC_PRINT_TILE_SHOTS)await grid.screenshot({path:process.env.EC_PRINT_TILE_SHOTS+"/"+(baseline?"before-":"after-")+engine.name()+"-"+width+"-"+text+".png"});
    for(const k of ["tile","title","meta","price"])assert(delta(k)<1,"shared row "+k+" origin must align");
    const tokenGap=await grid.evaluate(el=>parseFloat(getComputedStyle(el).rowGap));
    const rowChrome=await items.first().evaluate(el=>{
      const css=getComputedStyle(el.parentElement);
      return [css.paddingBlockStart,css.paddingBlockEnd,css.borderBottomWidth];
    });
    if(baseline){
      assert.deepEqual(rowChrome,["5px","5px","1px"]);
      assert(Math.abs(gap-tokenGap-11)<1,"baseline negative control reproduces leaked list chrome");
    }else{
      assert.deepEqual(rowChrome,["0px","0px","0px"]);
      assert(Math.abs(gap-tokenGap)<1,"last visible price to next artwork remains one normal gutter");
    }
    assert(Math.abs(g[6].tile.x-a.tile.x)<1&&g[6].tile.y>d.tile.y,"partial final row retains its left grid column");
    await items.first().tap();
    const viewer=p.locator(".cdsheet");
    await viewer.locator("#cdprice",{hasText:"$12.34"}).waitFor();
    assert.match(await viewer.innerText(),/Temple of Civilization/);
    assert.match(await viewer.locator("#cdfin").innerText(),/Foil.*QAXY #2030714-2100-2142/);
    assert((await viewer.locator("#cdimg img").getAttribute("src")).includes(rows[0].id));
    assert.deepEqual(errors,[]);
   }finally{await ctx.close();}
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
