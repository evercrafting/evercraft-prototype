const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const printing=require("./fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring");
(async()=>{
  const server=await serveHomeScreen(()=>process.cwd()),wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const device of wk?["iPhone 13"]:["iPhone 13","Pixel 7"]){
      const context=await browser.newContext({...devices[device],viewport:{width:320,height:680},serviceWorkers:"block"});
      await useLocalLibrary(context);
      await context.route("**/*",async route=>{
        const url=new URL(route.request().url());
        if(url.origin===new URL(server.base).origin){
          if(url.pathname!=="/app.js")return route.continue();
          const res=await route.fetch(),source=await res.text(),marker="Gn(),markLocalShell()";
          assert.equal(source.split(marker).length,2);
          return route.fulfill({response:res,body:source.replace(marker,"window.scanPanelQA={renderScanPrice,rememberPriceRow};"+marker)});
        }
        if(url.hostname==="cards.scryfall.io")return route.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"});
        return route.abort();
      });
      const page=await context.newPage();page.setDefaultTimeout(16000);
      await page.goto(server.base+"#/scan",{waitUntil:"domcontentloaded"});
      await page.waitForFunction(()=>window.scanPanelQA);
      await page.evaluate(printing=>{
        const el=document.createElement("section");el.className="sc-panel";
        el.innerHTML='<div id="scst"></div><div id="sccand"></div>';
        document.body.append(el);
        const row={...printing,set_name:"Final Fantasy Commander",prices:{usd:"8.50",usd_foil:"12000.81"}};
        const session=window.scanPanelSession={el,live:true,priceResult:{name:printing.name,printing:row,finish:"nonfoil",source:"selected"}};
        window.scanPanelQA.rememberPriceRow(row,Date.now());
        window.scanPanelQA.renderScanPrice(session);
      },printing);
      const panel=page.locator(".scan-price-result"),quote=panel.locator(".scan-price-value"),art=panel.locator("img");
      await art.evaluate(img=>img.decode());
      assert.equal(await quote.textContent(),"$8.50");
      assert.match(await panel.innerText(),/FIC #359 · Non-foil/);
      assert.match(await panel.innerText(),/Final Fantasy Commander/);
      const artUrl=await art.getAttribute("src");
      assert(Object.values(printing.image_uris).includes(artUrl));
      const style=await quote.evaluate(el=>({
        size:parseFloat(getComputedStyle(el).fontSize),blur:getComputedStyle(el.closest(".scan-price-result")).backdropFilter,
        animation:getComputedStyle(el).animationName}));
      assert(style.size>=26&&style.size<=32);
      assert(style.blur===undefined||style.blur==="none");
      assert.equal(style.animation,"none");
      await page.evaluate(()=>{
        const session=window.scanPanelSession;
        window.pinnedResultArtwork=session.el.querySelector(".scan-price-result img");
        window.pinnedResultAction=session.el.querySelector(".scan-price-buttons button");
        session.priceResult.finish="foil";
        window.scanPanelQA.renderScanPrice(session);
      });
      assert.equal(await quote.textContent(),"$12000.81");
      assert.match(await panel.innerText(),/FIC #359 · Foil/);
      const fits=await quote.evaluate(el=>{
        const range=document.createRange();range.selectNodeContents(el);
        const value=range.getBoundingClientRect(),box=el.closest(".scan-price-result").getBoundingClientRect();
        return value.left>=box.left&&value.right<=box.right;
      });
      assert(fits,"long quote fits the mobile panel without clipping");
      await page.evaluate(()=>{
        const session=window.scanPanelSession,row=session.priceResult.printing;
        window.pinnedResultArtwork=session.el.querySelector(".scan-price-result img");
        window.pinnedResultAction=session.el.querySelector(".scan-price-buttons button");
        row.prices={...row.prices,usd_foil:"12500.89"};
        window.scanPanelQA.rememberPriceRow(row,Date.now());
        window.scanPanelQA.renderScanPrice(session);
      });
      assert.equal(await quote.textContent(),"$12500.89");
      assert(await art.evaluate(el=>el===window.pinnedResultArtwork));
      assert(await page.locator(".scan-price-buttons button").first().evaluate(el=>el===window.pinnedResultAction));
      assert(await page.getByRole("button",{name:"Read again"}).isVisible());
      if(process.env.EVERCRAFT_SCANNER_DESIGN_SCREENSHOT)await panel.screenshot({path:process.env.EVERCRAFT_SCANNER_DESIGN_SCREENSHOT});
      console.log(device,"PASS: compact and long quotes, exact artwork / foil edition and stable in-place refresh");
      await context.close();
    }
  }finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
