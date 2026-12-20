const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {PNG}=require(process.env.EVERCRAFT_PNGJS||"pngjs");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const web=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680" viewBox="0 0 488 680"><path fill="#f4f4f4" d="M0 0h488v680H0z"/><path fill="#131313" d="M21 21h446v638H21z"/><path fill="#41a0c0" d="M77 93h334v379H77z"/></svg>';
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(web?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
 try{
  for(const width of web?[320,390,768]:[320,412,1024]){
   const ctx=await browser.newContext({...devices[web?"iPhone 13":"Pixel 7"],viewport:{width,height:842},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    const exact=require("./fixtures/viewer-printings.json").find(item=>item.name==="Sol Ring");
    assert(exact);
    await useLocalLibrary(ctx,"Grid geometry QA");
    const origin=new URL(host.base).origin;
    let releaseArt;const imageGate=new Promise(resolve=>releaseArt=resolve);
    let notifyArt;const imageRequested=new Promise(resolve=>notifyArt=resolve);
    let awaitingArt=false;
    await ctx.route(/^https?:\/\//,async route=>{
      const url=new URL(route.request().url());
      if(url.hostname==="cards.scryfall.io"&&url.pathname.includes(exact.id)){
        awaitingArt=true;notifyArt();await imageGate;
        return route.fulfill({contentType:"image/svg+xml",body:svg});
      }
      if(url.origin===origin)return route.continue();
      if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"){
        const cards=["Arcane Test A","Arcane Test B","Arcane Test C","Arcane Test D","Arcane Test E","Arcane Test F"].map((name,i)=>({
         ...exact,id:"10101010-1111-4111-8111-11111111111"+i,oracle_id:"20202020-2222-4222-8222-22222222222"+i,name,
         image_uris:Object.fromEntries(Object.keys(exact.image_uris).map(k=>[k,origin+"img/sol-ring.webp"]))
        }));
        return route.fulfill({json:{object:"list",data:cards,has_more:false}});
      }
      return route.abort();
    });
    const p=await ctx.newPage();p.setDefaultTimeout(13000);
    await p.goto(host.base+"#/list/gisa");
    await p.locator("#listmain").waitFor();
    await p.evaluate(exact=>{
      const s=JSON.parse(localStorage.ec5);
      // Ensure the fixture is persisted by app state first, not a live deck.
      if(!s.decks?.gisa)return;
      const deck=s.decks.gisa;
      deck.pr["sol-ring"]={id:exact.id,finish:"foil",set:exact.set,cn:exact.collector_number,normal:exact.image_uris.normal,large:exact.image_uris.large};
      deck.cards["sol-ring"]=2;
      localStorage.ec5=JSON.stringify(s);
    },exact);
    await p.reload({waitUntil:"domcontentloaded"});
    const main=p.locator('#listmain[data-decklist-layout="grid"]');
    await main.waitFor();
    const list=main.locator("#g-sol-ring").locator("xpath=..");
    const art=p.locator('#g-sol-ring img.cardimg');
    await art.waitFor();
    async function grid(panel,child,frame,{minimum=4,columns=3,adaptive=false}={}){
      const g=await panel.evaluate((root,{child,frame})=>{
        const rows=[...root.querySelectorAll(child)].slice(0,9);
        const css=getComputedStyle(root);
        const to=r=>({x:r.x,y:r.y,w:r.width,h:r.height});
        return {box:to(root.getBoundingClientRect()),gap:[parseFloat(css.columnGap),parseFloat(css.rowGap)],
          cols:css.gridTemplateColumns.split(" ").length,
          children:rows.map(row=>to(row.getBoundingClientRect())),
          frames:rows.map(row=>{const node=row.querySelector(frame),img=node?.matches("img")?node:node?.querySelector("img");
            return {rect:node&&to(node.getBoundingClientRect()),fit:img&&getComputedStyle(img).objectFit,
              radius:node&&getComputedStyle(node).borderRadius};})
        };
      },{child,frame});
      assert.equal(g.cols,columns);if(adaptive)assert.deepEqual(g.gap,[12,16]);else assert.equal(g.gap[0],g.gap[1]);
      assert(g.frames.length>=minimum,JSON.stringify(g));
      const [first]=g.frames;
      assert(g.frames.every(f=>f.rect&&Math.abs(f.rect.w-first.rect.w)<.8&&Math.abs(f.rect.h-first.rect.h)<.8),JSON.stringify(g));
      assert(g.frames.every(f=>f.rect&&Math.abs(f.rect.w/f.rect.h-146/204)<.012&&f.radius==="8px"&&(f.fit==="contain"||f.fit==null)));
      if(g.frames[1])assert(Math.abs(g.frames[1].rect.x-first.rect.x-first.rect.w-g.gap[0])<1,"card frames align horizontally");
      if(g.children[columns])assert(Math.abs(g.children[columns].y-g.children[0].y-g.children[0].h-g.gap[1])<1,"row gap is measured between equal card containers");
      return g;
    }
    const deckGrid=await grid(list,":scope>.gc",".open");
    assert.equal(await p.locator("#g-sol-ring .grid-finish").textContent(),"Foil");
    assert.equal(await p.locator("#g-sol-ring .qb").innerText(),"2×");
    await art.scrollIntoViewIfNeeded();
    assert.match(await art.getAttribute("src"),new RegExp(exact.id),"selected exact-print source");
    await art.evaluate(el=>{el.loading="eager"});
    let timer;try{await Promise.race([imageRequested,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error("exact-print fixture request was not issued")),8000))])}finally{clearTimeout(timer)}
    const box0=await art.boundingBox();
    assert(awaitingArt,"exact synthetic border fixture has not decoded yet");
    releaseArt();await art.evaluate(el=>el.decode());
    const box1=await art.boundingBox();
    assert(Math.abs(box0.width-box1.width)<.8&&Math.abs(box0.height-box1.height)<.8,"decoding must not resize a frame");
    const picture=PNG.sync.read(await art.screenshot({scale:"css"}));
    const pixel=(x,y)=>[...picture.data.subarray((y*picture.width+x)*4,(y*picture.width+x)*4+3)];
    const border=pixel(2,Math.round(picture.height*.56));
    const center=pixel(Math.floor(picture.width/2),Math.round(picture.height*.56));
    assert(border.every(v=>v>215),"white source border is visible, not cropped or repainted");
    assert(center[2]>130&&center[0]<100,"printed interior remains the same image");
    await p.getByRole("button",{name:"Decklist options",exact:true}).evaluate(el=>el.click());
    await p.getByRole("button",{name:"Advanced Search",exact:true}).evaluate(el=>el.click());
    const add=p.getByRole("dialog",{name:"Add cards"});
    await add.getByRole("searchbox").fill("Arcane");
    await add.getByRole("button",{name:"Inspect Arcane Test F"}).waitFor();
    const addGrid=await grid(add.locator(".srl"),":scope>li",".ad-inspect>img");
    assert.equal(await add.getByRole("button",{name:"Choose a printing for Arcane Test A"}).evaluate(e=>e.getBoundingClientRect().width>=44),true);
    await add.locator(".ad-back").evaluate(el=>el.click());
    await add.waitFor({state:"detached"});
    await p.goto(host.base+"#/cards");
    await p.getByRole("tab",{name:"Upcoming Cards"}).tap();
    const directory=p.locator('.directory-grid[data-release-group="directory"]').first();
    await directory.waitFor();
    // #689 intentionally uses four/five columns and wider gutters on tablets/desktop.
    // Preserve equal card slots within that grid, while only comparing cross-surface
    // widths when it shares the three-column mobile layout with the editor.
    const adaptive=width>=650;
    const dirGrid=await grid(directory,":scope>li",".directory-card-art",{columns:width>=1000?5:adaptive?4:3,adaptive});
    assert.equal(deckGrid.gap[0],addGrid.gap[0]);
    if(!adaptive)assert.equal(dirGrid.gap[0],addGrid.gap[0]);
    for(const other of adaptive?[addGrid]:[addGrid,dirGrid]){
      const a=deckGrid.frames[0].rect,b=other.frames[0].rect;
      assert(Math.abs(a.w-b.w)<1.2&&Math.abs(a.x-b.x)<1.2,
        "shared card width and outer gutter: "+JSON.stringify([width,a,b]));
    }
    if(process.env.EVERCRAFT_GRID_SHOTS)await directory.screenshot({path:path.join(process.env.EVERCRAFT_GRID_SHOTS,(web?"webkit":"chromium")+"-"+width+".png")});
    console.log((web?"WebKit":"Chromium")+" "+width+"px: exact source border pixels, fixed loading frame, identical widths/gutters and measured equal gaps PASS");
   }finally{await ctx.close();}
  }
 }finally{await browser.close();await host.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
