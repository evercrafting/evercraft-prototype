const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const mode=process.env.ENGINE==="webkit"?"webkit":"chromium";
const source=process.env.EVERCRAFT_DISCOVERY_SHOTS;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const make=(i)=>({name:"Fixture Token "+String(i).padStart(3,"0"),id:"88888888-8888-4888-8888-"+String(i).padStart(12,"0"),
 oracle_id:"99999999-9999-4999-8999-"+String(i).padStart(12,"0"),type_line:"Creature — Human",oracle_text:"Create a 1/1 creature token.",color_identity:["W"],cmc:2,
 legalities:{commander:"legal"},set:"qa",collector_number:String(i),released_at:"2024-01-01",finishes:["nonfoil"],prices:{usd:"0.25"},lang:"en",rarity:"common",games:["paper"]});
(async()=>{
 const site=await serveHomeScreen(()=>process.cwd()),origin=new URL(site.base).origin;
 const browser=await(mode==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 if(source)fs.mkdirSync(source,{recursive:true});
 try{
  for(const width of [320,390,1280]){
   const ctx=await browser.newContext({...width<650?devices[mode==="webkit"?"iPhone 13":"Pixel 7"]:{},viewport:{width,height:width>=650?900:844},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});
   await useLocalLibrary(ctx,"Discovery experience QA",{prefs:{cxView:"discover"}});
   const requests=[];
   await ctx.route(url=>url.origin!==origin,async route=>{
    const u=new URL(route.request().url());
    if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/search"){
      const q=u.searchParams.get("q")||"",page=Number(u.searchParams.get("page")||1);
      requests.push({q,page});
      if(q.includes("is:commander"))return route.fulfill({json:{data:[],has_more:false}});
      if(q.includes("o:creat")||q.includes("Fixture")){
        await delay(q.includes("Fixture")?350:0);
        const data=page===1?Array.from({length:26},(_,i)=>make(i+1)):[make(27),make(28)];
        return route.fulfill({json:{data,has_more:page===1}});
      }
      return route.fulfill({json:{data:[],has_more:false}});
    }
    if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/autocomplete")return route.fulfill({json:{data:[]}});
    return route.abort();
   });
   const page=await ctx.newPage(),errors=[];page.on("pageerror",error=>errors.push(error.message));
   page.setDefaultTimeout(30000);
   await page.clock.setFixedTime(new Date("2026-12-20T18:00:00Z"));
   const artByRoute={home:"mountain-kingdom",decks:"golden-athenaeum",cards:"forgotten-realm",new:"ancient-multiverse-gateway",tools:"dwarven-citadel"};
   const headerGeometry={};
   for(const [route,art] of Object.entries(artByRoute)){
    await page.goto(site.base+"#/"+route);
    const image=page.locator(".primary-five-banner img");await image.evaluate(i=>i.decode());
    const geometry=await image.evaluate(im=>{
      const box=im.getBoundingClientRect(),header=im.closest(".primary-five-banner"),title=header.querySelector("h1"),text=title.getBoundingClientRect();
      return {width:box.width,left:box.left,height:box.height,captionGutter:text.left-box.left,captionBaseline:box.bottom-text.bottom,position:getComputedStyle(im).objectPosition,gradient:getComputedStyle(header,"::after").backgroundImage,src:im.currentSrc,fit:getComputedStyle(im).objectFit,visible:text.bottom<=box.bottom+1&&text.top>=box.top-1&&text.left>=box.left-1&&text.right<=box.right+1,overflow:document.documentElement.scrollWidth>innerWidth+1};
    });
    const expected=width<650?Math.max(210,Math.min(360,width*.55)):Math.max(280,Math.min(360,width*.31));
    assert(Math.abs(geometry.height-expected)<1.5,JSON.stringify({route,geometry,expected}));assert(geometry.visible&&!geometry.overflow,JSON.stringify({route,geometry}));
    assert.match(geometry.src,new RegExp(art+"-(888|1290|1674)\\.webp$"));assert.equal(geometry.fit,"cover");
    headerGeometry[route]=geometry;
    if(route==="new"){
      const reference=headerGeometry.cards;
      for(const key of ["width","left","height","captionGutter","captionBaseline"]){
        assert(Math.abs(geometry[key]-reference[key])<1.5,"New Releases must match Card Directory cinematic "+key+": "+JSON.stringify({geometry,reference}));
      }
      assert.equal(geometry.gradient,reference.gradient);
      assert.equal(geometry.position,reference.position);
      const feed=await page.locator("main.magic-screen>.cards-surface").evaluate(el=>{
        const r=el.getBoundingClientRect(),h=el.previousElementSibling.getBoundingClientRect();
        return {width:r.width,center:(r.left+r.right)/2,headerCenter:(h.left+h.right)/2,top:r.top,bottom:h.bottom};
      });
      assert(feed.width<=Math.min(720,geometry.width)+1&&Math.abs(feed.center-feed.headerCenter)<1.5&&feed.top>=feed.bottom-1,
        "New Releases feed must retain its established measure beneath the shared full-width header: "+JSON.stringify(feed));
    }
    if(route==="decks"){
      const checkFlow=async()=>{
        const metrics=await page.evaluate(()=>{
          const rect=selector=>document.querySelector(selector)?.getBoundingClientRect();
          const banner=rect(".primary-five-banner"),toolbar=rect(".deck-masthead"),grid=rect("#dlist"),first=rect("#dlist>.library-cover");
          return {bannerBottom:banner.bottom,toolbarTop:toolbar.top,toolbarBottom:toolbar.bottom,gridTop:grid.top,firstTop:first?.top};
        });
        assert(metrics.toolbarTop>=metrics.bannerBottom-1&&metrics.gridTop>=metrics.toolbarBottom-1&&(!metrics.firstTop||metrics.firstTop>=metrics.toolbarBottom-1),"Library sections must stay in flow: "+JSON.stringify(metrics));
      };
      await checkFlow();
      await page.getByRole("button",{name:"List view",exact:true}).click();
      await checkFlow();
      await page.getByRole("button",{name:"Gallery view",exact:true}).click();
      await checkFlow();
    }
    if(route==="cards"){
      await page.locator(".discovery-path").first().waitFor();
      assert.equal(await page.locator(".directory-tabs").count(),1);
      assert.equal(await page.locator(".discovery-route-nav").count(),0);
      assert.equal(await page.locator(".commander-world").count(),0);
      const paths=await page.locator(".discovery-path").evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n,"::before").backgroundImage));
      assert(paths.every(p=>p==="none"));
    }
   if(source)await page.screenshot({path:path.join(source,mode+"-"+width+"-"+route.replace("/","-")+".png")});
   }
   await page.getByRole("button",{name:"Explore",exact:true}).click();
   await page.getByRole("link",{name:"Commander Discovery",exact:true}).click();
   const commanders=page.locator(".directory-page");
   await commanders.getByRole("heading",{name:"Discover your playstyle"}).waitFor();
   assert.equal(await commanders.getByText("catalog results loaded so far",{exact:false}).count(),0);
   assert.equal(await commanders.locator(".discovery-route-nav").count(),0);
   assert.equal(await commanders.locator(".primary-five-banner").count(),0);
   assert(await commanders.locator(".discovery-spotlight").count());
   const featuredGeometry=await commanders.locator(".discovery-spotlight-content").evaluate(el=>{const b=el.getBoundingClientRect(),art=el.querySelector(".discovery-spotlight-art").getBoundingClientRect(),copy=el.querySelector(".discovery-spotlight-copy").getBoundingClientRect();return {height:b.height,artRight:art.right,copyLeft:copy.left,artBottom:art.bottom,copyTop:copy.top};});
   if(width>=900){assert(featuredGeometry.height<=420,"Desktop feature remains compact: "+JSON.stringify(featuredGeometry));assert(featuredGeometry.copyLeft>=featuredGeometry.artRight-1,"Desktop feature art and copy sit side by side");}
   else assert(featuredGeometry.copyTop>=featuredGeometry.artBottom-1,"Mobile feature stacks media over title and action");
   const editorial=await commanders.locator(".commander-playstyle").evaluateAll(nodes=>nodes.map(n=>({name:n.querySelector("b")?.textContent,art:getComputedStyle(n,"::before").backgroundImage,media:!!n.querySelector(".commander-editorial-media")})));
   assert(editorial.length===7&&editorial.every(x=>x.name&&x.art==="none"&&x.media));
   assert.equal(await page.locator("#capnav .explore-toggle").getAttribute("aria-current"),"page");
   if(source)await page.screenshot({path:path.join(source,mode+"-"+width+"-commander-editorial.png")});
   assert.equal(await commanders.locator(".commander-tabs").count(),0,"no landing tab rail");
   assert.equal(await commanders.locator("[data-commander-color]").count(),6);
   const colorRequest=page.waitForRequest(req=>{const q=new URL(req.url()).searchParams.get("q")||"";return q.includes("is:commander")&&q.includes("id>=b")});
   await commanders.locator("[data-commander-color=B]").click();
   await colorRequest;
   await page.waitForFunction(()=>document.querySelector(".commander-tabs [data-commander-tab=all]")?.getAttribute("aria-pressed")==="true");
   assert(requests.some(x=>x.q.includes("is:commander")&&x.q.includes("id>=b")));
   await commanders.locator(".commander-tabs [data-commander-tab=discover]").click();
   await commanders.getByRole("heading",{name:"Discover your playstyle"}).waitFor();
   const strategyRequest=page.waitForRequest(req=>{const q=new URL(req.url()).searchParams.get("q")||"";return q.includes("is:commander")&&q.includes("o:token")});
   await commanders.locator("[data-commander-strategy='Tokens']").click();
   await strategyRequest;
   await page.waitForFunction(()=>document.querySelector(".commander-tabs [data-commander-tab=all]")?.getAttribute("aria-pressed")==="true");
   await page.waitForFunction(()=>document.querySelector("[data-a=cxfilter]")?.getAttribute("aria-label").includes("1 active"));
   assert(requests.some(x=>x.q.includes("is:commander")&&x.q.includes("o:token")));
   await page.locator("#capnav a[href=\"#/cards\"]").click();
   const hub=page.locator(".discovery-hub");
   await hub.getByRole("heading",{name:"Explore by strategy"}).waitFor();
   assert.equal(await page.locator(".directory-tabs").count(),1,"Standalone Card Directory category rail is restored");
   assert.equal(await page.locator(".commander-world").count(),0);
   await hub.locator("[data-a=cxstrategy]").first().click();
   const rows=page.locator("[data-release-group=directory-search] [data-directory-exact]");
   await page.waitForFunction(()=>document.querySelectorAll("[data-release-group=directory-search] [data-directory-exact]").length===24);
   assert.equal(await page.locator("#cq").inputValue(),"Tokens","Strategy names are visible, not provider syntax");
   assert.equal(await page.locator("#cq").evaluate(el=>document.activeElement===el),false,"Strategy navigation does not raise the keyboard");
   assert(requests.some(x=>x.q.includes("o:creat")&&x.q.includes("o:token")));
   const initial=await rows.evaluateAll(nodes=>nodes.map(el=>el.dataset.directoryExact));
   assert.equal(new Set(initial).size,24);
   const search=page.locator("#cq");
   await search.fill("Fixture Token");
   await page.waitForFunction(()=>document.querySelector("#cres").getAttribute("aria-busy")==="true");
   assert.equal(await rows.count(),24,"pending query must retain settled card geometry");
   await page.waitForFunction(()=>document.querySelector("#cres").getAttribute("aria-busy")==="false");
   const more=page.getByRole("button",{name:"Load more cards",exact:true});
   await more.focus();await more.press("Enter");
   await page.waitForFunction(()=>document.querySelectorAll("[data-release-group=directory-search] [data-directory-exact]").length===28);
   const extended=await rows.evaluateAll(nodes=>nodes.map(el=>el.dataset.directoryExact));
   assert.equal(new Set(extended).size,28);assert.deepEqual(extended.slice(0,24),initial);
   assert(requests.some(x=>x.page===2&&x.q.includes("Fixture")));
   const frames=await page.locator("[data-release-group=directory-search] .directory-card-art").evaluateAll(nodes=>nodes.map(e=>{const r=e.getBoundingClientRect();return [r.width,r.height]}));
   assert(frames.every(([w,h])=>Math.abs(w/h-146/204)<.025&&Math.abs(w-frames[0][0])<1.5&&Math.abs(h-frames[0][1])<1.5));
   await page.getByRole("tab",{name:"Discover",exact:true}).click();await hub.getByRole("heading",{name:"Explore by strategy"}).waitFor();
   assert.equal(await search.inputValue(),"");
   assert.deepEqual(errors,[]);
   console.log(mode,width,"shared cinematic art, actual discovery drilldowns, exact stable grid, paginated catalog PASS");
   await ctx.close();
  }
 }finally{await browser.close();await site.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
