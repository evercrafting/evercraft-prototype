const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {PNG}=require(process.env.EVERCRAFT_PNGJS||"pngjs");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const web=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680" viewBox="0 0 488 680"><path fill="#f4f4f4" d="M0 0h488v680H0z"/><path fill="#131313" d="M21 21h446v638H21z"/><path fill="#41a0c0" d="M77 93h334v379H77z"/></svg>';
(async()=>{
 const host={base:process.env.EVERCRAFT_TEST_URL,close:async()=>{}};
 assert(["https://joinevercraft.com/","https://evercrafting.github.io/evercraft-prototype/"].includes(host.base),"exact authorized normal origin");
 const browser=await(web?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
 try{
  for(const width of process.env.EVERCRAFT_QA_WIDTH?[Number(process.env.EVERCRAFT_QA_WIDTH)]:[320,390,768,1280]){
   const ctx=await browser.newContext({...devices[width>=768?(web?"Desktop Safari":"Desktop Chrome"):(web?"iPhone 13":"Pixel 7")],viewport:{width,height:842},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    const exact=require("./fixtures/viewer-printings.json").find(item=>item.name==="Sol Ring");
    assert(exact);
    await useLocalLibrary(ctx,"Grid geometry QA");
    if(width<=390)await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
    const origin=new URL(host.base).origin;
    let releaseArt;const imageGate=new Promise(resolve=>releaseArt=resolve);
    let notifyArt;const imageRequested=new Promise(resolve=>notifyArt=resolve);
    let awaitingArt=false;
    await ctx.route(/^https?:\/\//,async route=>{
      if(!["GET","HEAD"].includes(route.request().method()))return route.abort();
      const url=new URL(route.request().url());
      if(url.hostname==="cards.scryfall.io"&&url.pathname.includes(exact.id)){
        awaitingArt=true;notifyArt();await imageGate;
        return route.fulfill({contentType:"image/svg+xml",body:svg});
      }
      if(url.origin===origin&&url.pathname.startsWith(new URL(host.base).pathname))return route.continue();
      if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"){
        const cards=["Arcane Test A","Arcane Test B","Arcane Test C","Arcane Test D","Arcane Test E","Arcane Test F"].map((name,i)=>({
         ...exact,id:"10101010-1111-4111-8111-11111111111"+i,oracle_id:"20202020-2222-4222-8222-22222222222"+i,name,
         image_uris:Object.fromEntries(Object.keys(exact.image_uris).map(k=>[k,host.base+"img/sol-ring.webp"]))
        }));
        return route.fulfill({json:{object:"list",data:cards,has_more:false}});
      }
      if(url.hostname==="cards.scryfall.io")return route.fulfill({contentType:"image/svg+xml",body:svg});
      return route.abort();
    });
    const p=await ctx.newPage();p.setDefaultTimeout(13000);
    await p.goto(host.base+"#/list/gisa");
    await p.locator("#listmain").waitFor();
    const originalGisa=await p.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa);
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
    async function grid(panel,child,frame,{minimum=4,columns=3,label="grid"}={}){
      const g=await panel.evaluate((root,{child,frame})=>{
        const rows=[...root.querySelectorAll(child)];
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
      assert.equal(g.cols,columns,JSON.stringify({label,width,g}));assert(Math.abs(g.gap[0]-g.gap[1])<1,JSON.stringify({label,g}));
      assert(g.frames.length>=minimum,JSON.stringify(g));
      const [first]=g.frames;
      assert(g.frames.every(f=>f.rect&&Math.abs(f.rect.w-first.rect.w)<1&&Math.abs(f.rect.h-first.rect.h)<1),JSON.stringify({label,g}));
      assert(g.frames.every(f=>f.rect&&Math.abs(f.rect.w/f.rect.h-146/204)<.012&&f.radius==="8px"&&(f.fit==="contain"||f.fit==null)));
      for(let i=0;i<g.frames.length;i+=columns){
        const row=g.frames.slice(i,i+columns),ref=row[0].rect;
        assert(row.every((f,j)=>Math.abs(f.rect.y-ref.y)<1&&Math.abs(f.rect.x-g.frames[j].rect.x)<1),JSON.stringify({label,width,row,expected:g.frames.slice(0,columns)}));
        for(let j=1;j<row.length;j++)assert(Math.abs(row[j].rect.x-row[j-1].rect.x-row[j-1].rect.w-g.gap[0])<1,JSON.stringify({label,width,row}));
        if(i>=columns){const previous=g.children.slice(i-columns,i);
          assert(Math.abs(g.children[i].y-Math.max(...previous.map(r=>r.y+r.h))-g.gap[1])<1,JSON.stringify({label,width,previous,next:g.children[i],gap:g.gap}));}
      }
      console.log("GRID",JSON.stringify({label,width,columns,frames:g.frames.length,slot:first.rect,gap:g.gap,grid:g.box}));
      return g;
    }
    if(process.env.EVERCRAFT_GRID_STAGE!=="analysis"){
    const deckGrid=await grid(list,":scope>.gc",".open",{label:"Decklist art"});
    const decks=main.locator("#decklist-results .grid:has(>.gc)");
    for(let i=0;i<await decks.count();i++){
      const section=decks.nth(i);if(!await section.isVisible())continue;
      const name=await section.evaluate(e=>e.closest(".dsec")?.id||"section");
      const measured=await grid(section,":scope>.gc",".open",{minimum:1,label:name});
      assert(Math.abs(measured.frames[0].rect.w-deckGrid.frames[0].rect.w)<1&&Math.abs(measured.frames[0].rect.h-deckGrid.frames[0].rect.h)<1,"Decklist frames across every section");
    }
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
    const addGrid=await grid(add.locator(".srl"),":scope>li",".ad-inspect>img",{label:"Advanced add"});
    assert.equal(await add.getByRole("button",{name:"Choose a printing for Arcane Test A"}).evaluate(e=>e.getBoundingClientRect().width>=44),true);
    await add.locator(".ad-back").evaluate(el=>el.click());
    await add.waitFor({state:"detached"});
    await p.goto(host.base+"#/cards");
    await p.getByRole("tab",{name:"Upcoming Cards"}).click();
    const directory=p.locator('.directory-grid[data-release-group="directory"]').first();
    await directory.waitFor();
    // #708 intentionally uses adaptive archive density and wider gutters.
    // Compare peer slots within the archive; Decklist and Advanced Search share
    // the same compact three-column geometry at all four widths.
    const cols=width<360?2:width<650?3:width<1000?4:5;
    const dirGrid=await grid(directory,":scope>li",".directory-card-art",{columns:cols,label:"Approved adaptive Directory"});
    assert(Math.abs(dirGrid.gap[0]-Math.max(10,Math.min(18,width*.015)))<1,"actual approved archive gap");
    assert.equal(deckGrid.gap[0],addGrid.gap[0]);
    for(const other of [addGrid]){
      const a=deckGrid.frames[0].rect,b=other.frames[0].rect;
      assert(Math.abs(a.w-b.w)<1.2&&Math.abs(a.x-b.x)<1.2,
        "shared card width and outer gutter: "+JSON.stringify([width,a,b]));
    }
    if(process.env.EVERCRAFT_GRID_SHOTS)await directory.screenshot({path:path.join(process.env.EVERCRAFT_GRID_SHOTS,(web?"webkit":"chromium")+"-"+width+".png")});
    await p.goto(host.base+"#/home");
    const home=p.locator(".home-commander-grid");
    await home.waitFor();
    const homeGrid=await grid(home,":scope>li","button>img",{minimum:1,label:"Home Commander cards"});
    assert.equal(homeGrid.gap[0],homeGrid.gap[1]);
    const firstHome=home.locator("img").first();
    const before=await firstHome.boundingBox();
    // Use an unmistakably different intrinsic ratio to prove we retain
    // the entire scan and reserve the original frame instead of scaling it.
    await firstHome.evaluate(async node=>{
      node.removeAttribute("srcset");node.src="data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="460" height="740"><rect width="460" height="740" fill="white"/><rect x="24" y="24" width="412" height="692" fill="#184a60"/></svg>');
      await node.decode();
    });
    const after=await firstHome.boundingBox();
    assert(Math.abs(before.width-after.width)<.8&&Math.abs(before.height-after.height)<.8&&Math.abs(before.y-after.y)<1,"Home cards retain their frame through atypical printing decode");
    assert.equal(await firstHome.evaluate(node=>getComputedStyle(node).objectFit),"contain");
    const homePicture=PNG.sync.read(await firstHome.screenshot({scale:"css"}));
    const edge=[...homePicture.data.subarray((2*homePicture.width+Math.floor(homePicture.width/2))*4,(2*homePicture.width+Math.floor(homePicture.width/2))*4+3)];
    assert(edge.every(value=>value>215),"Home atypical card retains the original top border");
    if(process.env.EVERCRAFT_GRID_SHOTS)await home.screenshot({path:path.join(process.env.EVERCRAFT_GRID_SHOTS,(web?"webkit":"chromium")+"-home-"+width+".png")});
    }
    await p.evaluate(deck=>{
      const state=JSON.parse(localStorage.ec5);
      // The selected-printing test added a second Sol Ring to exercise the
      // quantity badge. Restore the original legal 100-card test deck before
      // expecting the real analysis action to be available.
      state.decks.gisa={...deck,kind:"personal"};
      localStorage.ec5=JSON.stringify(state);
    },originalGisa);
    // Analysis is computed through the normal UI. Do not seed accepted role
    // evidence or synthesize a recommendation just to populate the screen.
    await p.goto(host.base+"#/analysis/gisa");
    await p.reload({waitUntil:"domcontentloaded"});
    await p.getByRole("button",{name:"Analyze deck",exact:true}).or(p.getByRole("button",{name:"Analyze again",exact:true})).click();
    await p.getByRole("status").filter({hasText:"Analysis ready"}).first().waitFor({timeout:45000});
    await p.locator("#analysis-plan .analysis-metrics").first().getByRole("button",{name:/Card draw/}).click();
    const sheet=p.getByRole("dialog",{name:"Card draw",exact:true});
    const analysis=sheet.locator(".analysis-card-gallery.directory-grid");
    await analysis.first().waitFor();
    assert(await analysis.count()>1,"actual draw groups include the separate role evidence galleries");
    for(let i=0;i<await analysis.count();i++){
      const section=analysis.nth(i);
      const acols=await section.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length);
      await grid(section,":scope>li","button>img",{minimum:1,columns:acols,label:"Analysis role cards "+(i+1)});
    }
    if(process.env.EVERCRAFT_GRID_SHOTS)await sheet.screenshot({path:path.join(process.env.EVERCRAFT_GRID_SHOTS,(web?"webkit":"chromium")+"-analysis-"+width+".png")});
    await sheet.getByRole("button",{name:"Close breakdown"}).click();
    // Current genuine analysis may generate fits on Home based on available
    // confirmed releases; use actual fit markup, not a fabricated match.
    await p.goto(host.base+"#/home");
    const fits=p.locator(".home-fit-grid");
    const exercisedFits=await fits.count()>0;
    if(exercisedFits){
      const fcols=await fits.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length);
      await grid(fits,":scope>li",".home-fit-card>img",{minimum:2,columns:fcols,label:"Home recommended cards"});
      if(process.env.EVERCRAFT_GRID_SHOTS)await fits.screenshot({path:path.join(process.env.EVERCRAFT_GRID_SHOTS,(web?"webkit":"chromium")+"-recommendations-"+width+".png")});
    }else console.log("Home recommendations: current fixture produced no multi-card fit shelf; no grid acceptance claimed");
    console.log((web?"WebKit":"Chromium")+" "+width+"px: "+(process.env.EVERCRAFT_GRID_STAGE==="analysis"?"Analysis role frames":"exact source border pixels, fixed loading frame, identical Decklist+Adder dimensions, equal archive peers and intact Home/Analysis cards")+" PASS; recommended grid "+(exercisedFits?"PASS":"not exercised (no verified fits)"));
   }finally{await ctx.close();}
  }
 }finally{await browser.close();await host.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
