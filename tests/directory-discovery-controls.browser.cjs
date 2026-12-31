const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");

(async()=>{
  const server=await serveHomeScreen(()=>process.cwd());
  const engine=process.argv[2]==="webkit"?webkit:chromium;
  const browser=await engine.launch(engine===webkit?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    for(const width of engine===webkit?[320,390]:[360,412]){
      const context=await browser.newContext({...devices[engine===webkit?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block"});
      try{
        await useLocalLibrary(context,"Directory QA",{prefs:{cxView:"upcoming"}});
        await context.route(url=>url.origin!==new URL(server.base).origin,r=>r.abort());
        const page=await context.newPage();
        const feedLoads=[];
        page.on("request",req=>{
          const u=new URL(req.url());
          if(u.pathname.endsWith("/feed5.json"))feedLoads.push(u.href);
        });
        await page.clock.setFixedTime(new Date("2026-12-13T12:00:00Z"));
        const read=selector=>page.locator(selector).first().evaluate(el=>{
          const style=getComputedStyle(el),{width,height,right}=el.getBoundingClientRect();
          return {background:style.backgroundColor,sheen:style.backgroundImage,border:style.borderTopWidth,shadow:style.boxShadow,radius:style.borderRadius,width,height,right};
        });
        await page.goto(server.base+"#/new/previews",{waitUntil:"commit"});
        const selected=await read(".magic-tabs [aria-selected=true]");
        await page.locator('.magic-screen [data-release-group="previews"]').first().waitFor();
        // Approved Option 1 unified sub-navigation: a recessed #151515 track with a 1px
        // rgba(255,255,255,.08) border and one raised #adb1b5 sliding pill behind the
        // active tab (which replaces the retired open rail with an underline).
        const segTrack=async selector=>{
          const {background,sheen,border,shadow}=await read(selector);
          assert.deepEqual([background,sheen,border,shadow],["rgb(21, 21, 21)","none","1px","none"],selector+" is the recessed segmented track");
          const pill=await page.locator(selector).evaluate(rail=>{
            const p=rail.querySelector(":scope > .ec-seg-indicator");
            return p?{bg:getComputedStyle(p).backgroundColor,shadow:getComputedStyle(p).boxShadow,hidden:p.getAttribute("aria-hidden")}:null;
          });
          assert.ok(pill,"sliding pill exists on "+selector);
          assert.equal(pill.bg,"rgb(173, 177, 181)",selector+" pill is EverCraft Silver White");
          assert.match(pill.shadow,/inset/,selector+" pill keeps its top-edge highlight");
          assert.equal(pill.hidden,"true",selector+" pill is decorative");
          await page.waitForTimeout(450);
          const settled=await page.locator(selector).evaluate(rail=>{
            const pr=rail.querySelector(":scope > .ec-seg-indicator").getBoundingClientRect();
            const ar=rail.querySelector(':scope > :is(a,button):is(.on,[aria-selected="true"],[aria-pressed="true"])').getBoundingClientRect();
            return [pr.left-ar.left,pr.width-ar.width,pr.top-ar.top,pr.height-ar.height];
          });
          for(const d of settled)assert.ok(Math.abs(d)<=1,selector+" pill sits on the active tab "+JSON.stringify(settled));
        };
        const noPaint=async selector=>{
          const {background,sheen,border,shadow}=await read(selector);
          assert.deepEqual([background,sheen,border,shadow],["rgba(0, 0, 0, 0)","none","0px","none"],selector+" is open");
        };
        await page.evaluate(()=>{location.hash="/home"});
        await page.locator('a[href="#/cards"]').first().tap();
        await page.locator(".directory-tabs").waitFor({state:"visible"});
        assert.equal(await page.locator('.discovery-route-nav, .directory-discovery-modes, a[href="#/cards/commanders"]').count(),0,"Card Directory omits Commander Discovery");
        await segTrack(".directory-tabs");
        for(const selector of [".directory-tabs [aria-selected=false]"]){
          await noPaint(selector);
        }
        for(const selector of [".directory-tabs [aria-selected=true]"]){
          const actual=await read(selector);
          assert.equal(actual.background,"rgba(0, 0, 0, 0)",selector);assert.equal(actual.shadow,"none",selector+" draws no underline; the sliding pill marks it");
          assert(actual.height>=44,selector);
        }
        const railSurface=selector=>page.locator(selector).evaluate(el=>{
          const css=getComputedStyle(el),button=getComputedStyle(el.querySelector(":scope > button"));
          const picked=getComputedStyle(el.querySelector('[aria-selected="true"],[aria-pressed="true"]'));
          return [css.borderTopColor,css.borderTopWidth,css.borderRadius,css.padding,css.gap,
            button.fontFamily,button.fontSize,button.lineHeight,button.padding,button.borderRadius,
            [...el.querySelectorAll(":scope > button")].map(b=>Math.round(b.getBoundingClientRect().width*100)/100).join(","),
            picked.backgroundColor,picked.boxShadow,el.getBoundingClientRect().height];
        });
        const cardRail=await railSurface(".directory-tabs");
        const banner=page.locator(".directory-masthead");
        const firstBanner=await banner.boundingBox();
        const artwork=page.locator(".directory-hero img");
        await artwork.evaluate(img=>img.decode());
        const image=await artwork.elementHandle();
        const currentSrc=await image.evaluate(img=>img.currentSrc);
        assert(currentSrc);
        const feedCount=feedLoads.length;
        const stable=async()=>{
          assert.deepEqual(await banner.boundingBox(),firstBanner,"primary artwork stays put");
          assert.deepEqual(await railSurface(".directory-tabs"),cardRail,"selection doesn't shift secondary controls");
          assert(await image.evaluate((img,src)=>img.isConnected&&img.complete&&img.naturalWidth>0&&img.currentSrc===src,currentSrc),
            "category switches keep the original decoded hero image");
          assert.equal(feedLoads.length,feedCount,"secondary category changes reuse the already loaded release feed");
        };
        for(const name of ["New Printings","Recently Released","Upcoming Cards","Recently Released","Upcoming Cards"]){
          const tab=page.getByRole("tab",{name,exact:true});
          await tab.tap();
          await page.waitForFunction(label=>[...document.querySelectorAll('.directory-tabs [aria-selected="true"]')].some(n=>n.getAttribute("aria-label")===label),name);
          await stable();
        }
        assert.equal((await read(".directory-section .directory-grid")).background,"rgba(0, 0, 0, 0)");
        await page.getByRole("button",{name:"List view",exact:true}).tap();
        await page.locator(".directory-section .directory-list").waitFor();
        await page.getByRole("button",{name:"Grid view",exact:true}).tap();
        await page.locator(".directory-section .directory-grid").waitFor();
        for(const selector of [".cxfit",".directory-deck-button",".directory-tools .directory-layout button",".directory-filter-button"]){
          const bounds=await read(selector);
          assert(bounds.height>=44&&bounds.right<=width+1,selector+" "+JSON.stringify(bounds));
        }
        await page.getByRole("button",{name:"Advanced filters"}).tap();
        await page.locator(".directory-filter-form").waitFor();
        await page.getByRole("button",{name:"Apply filters"}).tap();
        await page.locator(".directory-filter-form").waitFor({state:"hidden"});
        if(process.env.EVERCRAFT_QA_SCREENSHOTS) await page.screenshot({path:"/tmp/ec-discovery-cards-"+engine.name()+"-"+width+".png"});
        await page.evaluate(()=>{location.hash="#/cards/commanders?view=catalog"});
        await page.getByRole("heading",{name:"Explore by strategy"}).waitFor();
        assert.equal(await page.locator(".commander-tabs").count(),0,"commander landing does not have category tabs");
        await page.locator("[data-commander-tab=all]").click();
        await page.locator(".commander-tabs").waitFor({state:"visible"});
        assert.equal(await page.locator(".discovery-route-nav a").count(),1,"separate destination navigation");
        await segTrack(".commander-tabs");
        await noPaint(".commander-tabs [aria-pressed=false]");
        assert.equal((await read(".commander-tabs [aria-pressed=true]")).background,"rgba(0, 0, 0, 0)");assert.equal((await read(".commander-tabs [aria-pressed=true]")).shadow,"none","commander selection is marked by the sliding pill, not an underline");
        const commanderRail=await railSurface(".commander-tabs");assert.equal(commanderRail[3],cardRail[3],"shared rail padding");assert.equal(commanderRail[4],cardRail[4],"shared rail gap");
        const commanderBanner=await banner.boundingBox();
        const commanderHero=await artwork.elementHandle();
        await commanderHero.evaluate(img=>img.decode());
        const commanderSrc=await commanderHero.evaluate(img=>img.currentSrc);assert.match(commanderSrc,/uncharted-seas-/);
        for(const label of ["Build-around","New","All","New","Build-around"]){
          const tab=page.getByRole("button",{name:label,exact:true});
          await tab.tap();
          assert.equal(await tab.getAttribute("aria-pressed"),"true");
          assert.deepEqual(await railSurface(".commander-tabs"),commanderRail);
          assert.deepEqual(await banner.boundingBox(),commanderBanner);
          assert(await commanderHero.evaluate((img,src)=>img.isConnected&&img.complete&&img.naturalWidth>0&&img.currentSrc===src,commanderSrc));
        }
        assert((await read(".archive-result-heading .directory-layout")).right<=width+1,"commander layout within toolbar");
        if(process.env.EVERCRAFT_QA_SCREENSHOTS) await page.screenshot({path:"/tmp/ec-discovery-commanders-"+engine.name()+"-"+width+".png"});
      }finally{await context.close()}
    }
    console.log("PASS Directory discovery material and controls on "+engine.name()+" mobile profiles");
  }finally{await browser.close();await server.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
