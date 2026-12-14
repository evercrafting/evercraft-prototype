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
        await page.clock.setFixedTime(new Date("2026-12-13T12:00:00Z"));
        const read=selector=>page.locator(selector).first().evaluate(el=>{
          const style=getComputedStyle(el),{width,height,right}=el.getBoundingClientRect();
          return {background:style.backgroundColor,sheen:style.backgroundImage,radius:style.borderRadius,width,height,right};
        });
        await page.goto(server.base+"#/new/previews",{waitUntil:"domcontentloaded"});
        const benchmark=await read(".magic-tabs"), selected=await read(".magic-tabs [aria-selected=true]");
        await page.evaluate(()=>{location.hash="/home"});
        await page.locator('a[href="#/cards"]').first().tap();
        for(const selector of [".directory-discovery-modes",".directory-tabs"]){
          const actual=await read(selector);
          for(const prop of ["background","sheen","radius"]) assert.equal(actual[prop],benchmark[prop],selector+" "+prop);
        }
        for(const selector of [".directory-tabs [aria-selected=true]",".directory-discovery-modes [aria-current=page]"]){
          const actual=await read(selector);
          assert.equal(actual.background,selected.background,selector);
          assert(actual.height>=44,selector);
        }
        await page.getByRole("tab",{name:"Upcoming Cards"}).tap();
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
        await page.getByRole("link",{name:"Commanders",exact:true}).tap();
        const modes=await page.locator(".directory-discovery-modes").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" "));
        assert.equal(modes.length,2,"two discovery mode columns");
        const commanderTabs=await read(".commander-tabs");
        for(const prop of ["background","sheen","radius"]) assert.equal(commanderTabs[prop],benchmark[prop],prop);
        for(const label of ["For You","New","All"]){
          const tab=page.getByRole("button",{name:label,exact:true});
          await tab.tap();
          assert.equal(await tab.getAttribute("aria-pressed"),"true");
        }
        assert((await read(".commander-toolbar .directory-layout")).right<=width+1,"commander layout within toolbar");
        if(process.env.EVERCRAFT_QA_SCREENSHOTS) await page.screenshot({path:"/tmp/ec-discovery-commanders-"+engine.name()+"-"+width+".png"});
      }finally{await context.close()}
    }
    console.log("PASS Directory discovery material and controls on "+engine.name()+" mobile profiles");
  }finally{await browser.close();await server.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
