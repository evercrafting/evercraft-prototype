const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {localDenyProxy,stripNetworkHints}=require("./support/profile-deny-proxy.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||process.env.ENGINE||"chromium";
const profiles=engine==="webkit"?[[320,660],[390,844],[1024,850]]:[[320,660],[412,915],[1280,900]];
const shapes=locator=>locator.evaluate(e=>e.innerHTML);
const pathData=svg=>svg.evaluate(el=>[...el.querySelectorAll("path")].map(path=>path.getAttribute("d")));
const forgePath="M3 17H23V12H59V23H51L43 31V42L51 49V53H19V49L27 42V32C17 30 7 23 3 17Z";
const castle=["M10 5V3","M14 5V3","M15 21v-3a3 3 0 0 0-6 0v3","M18 3v8","M18 5H6","M22 11H2","M22 9v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9","M6 3v8"];
const brackets=["M5 21v-6","M12 21V9","M19 21V3"];
const gauge=["m12 14 4-4","M3.34 19a10 10 0 1 1 17.32 0"];

(async()=>{
  const host=await serveHomeScreen(()=>process.cwd(),{transform:(n,b)=>n==="/index.html"?stripNetworkHints(b.toString()):b});
  const deny=await localDenyProxy(),proxy={...deny.proxy,bypass:"127.0.0.1,localhost"};
  const browser=await (engine==="webkit"?webkit.launch({proxy,executablePath:process.env.WEBKIT_BIN}):chromium.launch({proxy,
    executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]
  }));
  try{
    for(const [width,height] of profiles){
      const desktop=width>=1000;
      const context=await browser.newContext({
        ...(desktop?{}:devices[engine==="webkit"?"iPhone 13":"Pixel 7"]),
        viewport:{width,height},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"
      });
      await useLocalLibrary(context,"Icon QA");
      const origin=new URL(host.base).origin;
      await context.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
      const page=await context.newPage();
      page.setDefaultTimeout(9000);
      const errors=[];
      page.on("pageerror",error=>errors.push(error.message));
      await page.goto(host.base+"#/home",{waitUntil:"domcontentloaded"});
      const dock=page.locator("#capnav");
      const nav=(name,role="link")=>dock.getByRole(role,{name,exact:true});
      const nodes=["Home","Decks","Explore","Forge","Cards"].map(n=>nav(n,n==="Explore"?"button":"link"));
      const arts=[];
      const range=(v,min,max)=>v>=min&&v<=max;
      for(const node of nodes){
        const r=await node.boundingBox();
        assert(r.width>=44&&r.height>=44,"primary touch target");
        const glyph=node.locator(".ec-icon").first();
        const values=await glyph.evaluate(el=>{
          const b=el.getBoundingClientRect(),css=getComputedStyle(el);
          return [b.width,b.height,css.strokeWidth,css.strokeLinecap,css.strokeLinejoin,css.color,css.transitionDuration,
            el.getAttribute("viewBox"),el.getAttribute("aria-hidden")];
        });
        const forge=arts.length===3;
        assert.deepEqual(values,[28,28,forge?"4.5px":"1.85px","round","round",
          arts.length?"rgb(157, 169, 181)":"rgb(248, 244, 235)","0s",forge?"0 0 64 64":"0 0 24 24","true"]);
        if(forge){
          assert.equal(await glyph.locator("path").getAttribute("d"),forgePath);
          assert.equal(await glyph.getAttribute("fill"),"none");
          assert.equal(await glyph.getAttribute("stroke"),"currentColor");
        }
        const vb=await glyph.evaluate(svg=>{const b=svg.getBBox();return [b.x,b.y,b.x+b.width,b.y+b.height]});
        assert(vb.every(v=>range(v,forge?3:2,forge?61:22)),"icon art must not clip");
        arts.push(await shapes(glyph));
      }
      assert.equal(new Set(arts).size,5);
      assert.deepEqual(await pathData(nav("Home").locator("svg.ec-icon")),castle);
      assert.match(arts[1],/14\.25.*17/,"Decks has a distinct card-back motif");
      assert.match(arts[4],/8\.5 7h7v6h-7z/,"Cards has an illustrated face");
      const png=await dock.screenshot({animations:"disabled"});
      assert(png.length>500);
      if(process.env.SHOTS)require("node:fs").writeFileSync(process.env.SHOTS+"/"+engine+"-"+width+".png",png);
      const bell=page.getByRole("button",{name:/^Notifications(?:,|$)/});
      assert((await bell.boundingBox()).width>=44);
      const bellSVG=await shapes(bell.locator(".ec-icon"));
      await bell.click();
      await page.getByRole("dialog",{name:"Notifications"}).waitFor();
      await page.getByRole("button",{name:"Close notifications"}).click();
      await page.getByRole("dialog",{name:"Notifications"}).waitFor({state:"hidden"});
      await nav("Explore","button").click();
      await page.getByRole("dialog",{name:"Explore",exact:true}).getByRole("link",{name:"New Releases"}).click();
      await page.waitForURL("**/#/new");
      await nav("Cards").click();
      await page.waitForURL("**/#/cards");
      const modes=page.locator("main .directory-layout");
      const grid=modes.getByRole("button",{name:"Grid view",exact:true}).first();
      const list=modes.getByRole("button",{name:"List view",exact:true}).first();
      for(const button of [grid,list]){
        const b=await button.boundingBox();
        assert(b.width>=44&&b.height>=44,"browse touch target");
        assert.equal((await button.locator(".ec-icon").boundingBox()).width,20);
      }
      assert.equal(await grid.locator("rect").count(),4);
      const filters=page.getByRole("button",{name:"Advanced filters",exact:true});
      assert.equal(await filters.locator(".ec-icon circle").count(),3);
      await list.click();
      assert.equal(await list.getAttribute("aria-pressed"),"true");
      await grid.click();
      assert.equal(await grid.getAttribute("aria-pressed"),"true");
      await nav("Forge").click();
      await page.getByRole("heading",{name:"Forge",exact:true}).waitFor();
      assert.equal(await page.title(),"Forge · EverCraft");
      await page.getByRole("button",{name:"Explore",exact:true}).click();
      await page.getByRole("dialog",{name:"Explore"}).getByRole("link",{name:"Tools",exact:true}).click();
      const scan=page.getByRole("link",{name:"Card Price Scanner"});
      const scanSVG=await shapes(scan.locator(".tools-tile-icon svg"));
      await scan.click();
      await page.waitForURL("**/#/tools/scan");
      assert.equal(await shapes(page.getByRole("button",{name:"Open camera"}).locator(".ec-icon")),scanSVG);
      await page.locator(".bar").getByRole("link",{name:"Tools",exact:true}).click();
      await nav("Home").click();
      await page.getByRole("button",{name:"Open menu"}).click();
      const drawer=page.locator(".drawer");
      for(const [label,count] of [["New Deck",0],["Share EverCraft",3],["Tools",1],["Sign Out",0]]){
        assert.equal(await drawer.getByText(label,{exact:true}).locator("..").locator("svg.ec-icon").first().locator("circle").count(),count);
      }
      const menu=page.getByRole("button",{name:"Open menu"});
      for(const [label,key,expected] of [["Commander Brackets Guide","brackets",brackets],["How EverCraft Score Works","score",gauge]]){
        const item=drawer.getByRole("link",{name:label,exact:true});
        const glyph=item.locator("svg.ec-icon").first();
        assert.deepEqual(await pathData(glyph),expected,"use the exact Lucide path geometry");
        assert.equal(await glyph.getAttribute("aria-hidden"),"true");
        assert((await item.boundingBox()).height>=44);
        await item.click();
        await page.waitForURL(url=>url.hash==="#/guide/"+key);
        await page.locator("main").getByRole("heading",{name:label,exact:true,level:1}).waitFor();
        // Start a fresh Home document: this avoids the drawer being history-restored on browser Back.
        await page.goto(host.base+"?icon-guide="+key+"#/home",{waitUntil:"domcontentloaded"});
        await menu.click();
      }
      await drawer.getByText("Settings",{exact:true}).click();
      const resourceLink=()=>page.getByRole("link",{name:"Guides & resources",exact:true});
      await resourceLink().click();
      for(const [label,key,expected] of [["Commander Brackets Guide","brackets",brackets],["How EverCraft Score Works","score",gauge]]){
        const item=page.getByRole("link",{name:new RegExp(label)});
        assert.deepEqual(await pathData(item.locator(".settings-row-icon svg")),expected);
        await item.click();
        await page.waitForURL(url=>url.hash==="#/guide/"+key);
        await page.locator("main").getByRole("heading",{name:label,exact:true,level:1}).waitFor();
        await page.getByRole("link",{name:"Back",exact:true}).click();
        await page.waitForURL(url=>url.hash==="#/settings/resources");
      }
      await page.goto(host.base+"?icon-settings=alerts#/settings",{waitUntil:"domcontentloaded"});
      await page.getByRole("link",{name:/Notification preferences/}).click();
      const inbox=page.getByRole("button",{name:/Notification Inbox/});
      assert.equal(await shapes(inbox.locator(".ec-icon").first()),bellSVG);
      assert.deepEqual(errors,[]);
      await context.close();
      console.log(engine,width,"PASS vector geometry, dock, controls and shared actions");
    }
  }finally{await browser.close();await host.close();await deny.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
