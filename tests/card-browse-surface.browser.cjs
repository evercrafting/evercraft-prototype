const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const artRoot=process.env.EVERCRAFT_QUALITY_IMAGE_DIR;
const shot=process.env.EVERCRAFT_BROWSE_SHOTS;
const path=require("node:path");
const editions=require("./fixtures/card-source-quality.json");
const editionKey=row=>row.set+"-"+row.collector_number;
const bundled=require("../feed5.json");
const feed={...bundled,prints:editions.map(row=>[row.name,row.oracle_id,row.set,row.collector_number,row.released_at,row.finishes,[],row.scryfall_uri,row.id])};
const fixtures=Object.fromEntries(editions.map(row=>[row.name.toLowerCase().replaceAll(" ","-"),1]));
const styleMarker="/* A neutral field behind card browsing only.";
async function readGrid(page,selector){
  const list=page.locator(selector).first();
  const images=list.locator("img");
  await images.first().waitFor();
  return list.evaluate(grid=>{
    const box=grid.getBoundingClientRect(),img=grid.querySelector("img"),css=getComputedStyle(grid),imageStyle=getComputedStyle(img);
    const widths=[...grid.querySelectorAll("img")].slice(0,3).map(image=>image.getBoundingClientRect().width);
    return {bg:css.backgroundColor,x:parseFloat(css.columnGap),y:parseFloat(css.rowGap),width:box.width,columns:css.gridTemplateColumns.split(/ +/).length,
      imgWidth:widths[0],minImage:Math.min(...widths),outline:imageStyle.outlineColor,outlineWidth:imageStyle.outlineWidth,
      outlineOffset:imageStyle.outlineOffset,filter:imageStyle.filter,hOverflow:grid.scrollWidth>grid.clientWidth+1};
  });
}
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/feed5.json"?JSON.stringify(feed):bytes});
 const proxy={server:new URL(server.base).origin,bypass:"127.0.0.1,localhost"};
 const browser=await(wk?webkit.launch({proxy}):chromium.launch({proxy,
   executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of process.env.EVERCRAFT_BROWSE_WIDTH?[Number(process.env.EVERCRAFT_BROWSE_WIDTH)]:[320,390]){
   const outcomes={};
   for(const version of ["before","after"]){
    const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
    try{
     await useLocalLibrary(ctx,"Card surface QA",{prefs:{cxView:"printings",cxLayout:"grid"},
       decks:{fixture:{id:"fixture",name:"Read-only QA fixture",cmd:["gandalf-the-white"],
         cards:{plains:25,...fixtures,"ghoulcaller-gisa":1},pr:{},runs:[],status:"draft",newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}}}});
     await ctx.route("**/*",async route=>{
       const url=new URL(route.request().url());
       if(url.origin===new URL(server.base).origin){
         if(url.pathname!=="/styles.css"||version!=="before")return route.continue();
         const response=await route.fetch(),css=await response.text();
         assert.ok(css.includes(styleMarker));
         return route.fulfill({response,body:css.split(styleMarker)[0]});
       }
       if(url.hostname==="api.scryfall.com"){
         // Pricing metadata is not under test. Return an empty provider fixture,
         // including CORS preflight, rather than provoking unrelated WebKit errors.
         const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS",
           "access-control-allow-headers":"content-type,accept"};
         if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
         return route.fulfill({json:{object:"list",data:[],has_more:false,not_found:[]},headers});
       }
       if(url.hostname==="cards.scryfall.io"){
         const row=editions.find(card=>url.pathname.includes(card.id));
         const variant=url.pathname.split("/")[1];
         if(row&&artRoot)return route.fulfill({path:path.join(artRoot,editionKey(row)+"-"+variant),contentType:variant==="png"?"image/png":"image/jpeg"}).catch(()=>route.abort());
         const base=row?row.name.toLowerCase().replaceAll(" ","-"):"sol-ring";
         return route.fulfill({path:path.join(process.cwd(),"img",base+"-lg.webp"),contentType:"image/webp"}).catch(()=>route.abort());
       }
       return route.abort();
     });
     const page=await ctx.newPage(), errors=[];page.on("pageerror",error=>errors.push(error.message));
     page.setDefaultTimeout(45000);
     await page.clock.setFixedTime(new Date("2026-12-13T18:00:00Z"));
     await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
     await page.getByRole("heading",{name:"Card Directory",exact:true}).waitFor();
     const newPrint=page.getByRole("tab",{name:"New Printings",exact:true});
     if(await newPrint.getAttribute("aria-selected")!=="true")await newPrint.evaluate(button=>button.click());
     const grid=".directory-results.directory-grid";
     await page.waitForFunction(selector=>document.querySelectorAll(selector+" img").length>=6,grid);
     outcomes[version]=await readGrid(page,grid);
     const previews=page.locator(grid+" img");
     await previews.last().evaluate(img=>img.scrollIntoView({block:"center"}));
     await page.waitForFunction(selector=>[...document.querySelectorAll(selector+" img")].filter(image=>image.complete&&image.naturalWidth).length>=6,grid);
     if(shot){
       await page.locator(grid).first().evaluate(element=>element.scrollIntoView({block:"center"}));
       await previews.evaluateAll(images=>Promise.all(images.slice(0,6).map(img=>img.decode())));
       await page.screenshot({path:path.join(shot,[wk?"webkit":"chromium",width,version,"directory"].join("-")+".png")});
     }
     await previews.first().evaluate(img=>img.closest(".directory-card").click());
     const enlarge=page.getByRole("button",{name:"View full screen",exact:true});
     await enlarge.evaluate(button=>button.click());
     const lightbox=page.locator(".lb .lb-bg");
     assert.equal(await lightbox.evaluate(node=>getComputedStyle(node).backgroundColor),"rgb(16, 18, 20)");
     const full=page.locator(".lb .lb-img").first();
     assert.equal(await full.evaluate(node=>getComputedStyle(node).outlineWidth),"0px");
     await page.getByRole("button",{name:"Close enlarged card"}).evaluate(button=>button.click());
     await lightbox.waitFor({state:"detached"});
     // The Decklist size comparison is an independent load, not a WebKit
     // history/back timing test after the shared lightbox retires.
     await page.goto(server.base+"?browse-deck-qa=1#/list/fixture",{waitUntil:"domcontentloaded"});
     const deck="#decklist-results .grid:has(> .gc:nth-child(3))";
     await page.locator(deck).first().waitFor();
     outcomes[version].deck=await readGrid(page,deck);
     if(version==="after"){
       const sparse=await page.locator("#decklist-results .grid:has(> .gc:only-child)").first().evaluate(el=>{
         const css=getComputedStyle(el);
         return {bg:css.backgroundColor,paint:css.backgroundImage,size:css.backgroundSize};
       });
       assert.equal(sparse.bg,"rgba(0, 0, 0, 0)");
       assert.match(sparse.paint,/28, 30, 33/);
       assert.ok(sparse.size.includes("%")||sparse.size.includes("px"),JSON.stringify(sparse));
     }
     if(shot){
       await page.getByRole("button",{name:/^Sol Ring.*open card detail/i}).evaluate(button=>button.scrollIntoView({block:"center"}));
       await page.screenshot({path:path.join(shot,[wk?"webkit":"chromium",width,version,"deck"].join("-")+".png")});
     }
     assert.deepEqual(errors,[]);
    }finally{await ctx.close();}
   }
   for(const [name,prior,current] of [["Directory",outcomes.before,outcomes.after],["Decklist",outcomes.before.deck,outcomes.after.deck]]){
     assert.equal(current.bg,"rgb(28, 30, 33)",name);
     assert.equal(prior.columns,current.columns,name);
     assert.equal(current.columns,3,name);
     assert.equal(current.width,prior.width,name);
     assert.ok(current.x>=8&&current.x<=10&&current.y>=10&&current.y<=12,JSON.stringify(current));
     assert.ok(prior.imgWidth-current.imgWidth<=3,JSON.stringify({prior,current}));
     assert.equal(current.outlineWidth,"1px");assert.equal(current.outlineOffset,"-1px");
     assert.equal(current.filter,prior.filter);assert.equal(current.hOverflow,false);
   }
   console.log((wk?"WebKit":"Chromium")+" "+width+"px: "+JSON.stringify(outcomes));
  }
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
