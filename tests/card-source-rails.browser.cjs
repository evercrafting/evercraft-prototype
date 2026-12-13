const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const fileRoot=process.env.EVERCRAFT_QUALITY_IMAGE_DIR;
const id="609d3ecf-f88d-4268-a8d3-4bf2bcf5df60";
(async()=>{
  const server=await serveHomeScreen(()=>process.cwd());
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const dpr of [2,3]){
      const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],deviceScaleFactor:dpr,serviceWorkers:"block",reducedMotion:"reduce"});
      try{
        await useLocalLibrary(context,"Exact image rail QA");
        await context.route("**/*",async route=>{
          const url=new URL(route.request().url());
          if(url.origin===new URL(server.base).origin){
            if(url.pathname!=="/app.js")return route.continue();
            const response=await route.fetch(),source=await response.text(),mark="Gn(),markLocalShell()";
            assert.equal(source.split(mark).length,2);
            return route.fulfill({response,body:source.replace(mark,"window.cardArtRailQA={displayedCardSource,We,printingThumbnail,Ta,Sa,register:card=>{te[card.s]=card;}};"+mark)});
          }
          if(url.hostname==="cards.scryfall.io"&&url.pathname.includes(id)){
            const [,tier,face]=url.pathname.split("/");
            if(!fileRoot||tier==="small")return route.continue();
            return route.fulfill({path:path.join(fileRoot,"znr-111-"+tier+"-"+face),contentType:"image/jpeg"});
          }
          return route.abort();
        });
        const page=await context.newPage();page.setDefaultTimeout(25000);
        await page.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});
        await page.waitForFunction(()=>window.cardArtRailQA);
        const measured=await page.evaluate(id=>{
          const {displayedCardSource,We,printingThumbnail}=window.cardArtRailQA;
          const front={small:We(id,"small"),normal:We(id,"normal"),large:We(id,"large")};
          const reverse=Object.fromEntries(Object.keys(front).map(tier=>[tier,We(id,tier,"back")]));
          return {compact:displayedCardSource(front,38),scanner:displayedCardSource(reverse,54),
            strip:displayedCardSource(front,84),picker:printingThumbnail({image_uris:front})};
        },id);
        assert.match(measured.compact,/\/small\/front\//);
        assert.match(measured.scanner,dpr===3?/\/normal\/back\//:/\/small\/back\//);
        assert.match(measured.strip,/\/normal\/front\//);
        assert.match(measured.picker,/\/normal\/front\//);
        if(dpr===3){
          await page.evaluate(id=>{
            const {We,Ta,register}=window.cardArtRailQA;
            const card={id,sid:id,s:"qa-malakir-dfc",n:"Malakir Rebirth // Malakir Mire",set:"ZNR",cn:"111",layout:"modal_dfc",lang:"en",
              remote:{normal:We(id,"normal"),large:We(id,"large")}};
            register(card);
            const fixture=document.createElement("div");fixture.id="qa-dfc";fixture.innerHTML=Ta(card);
            document.querySelector("main").append(fixture);
          },id);
          const thumbnail=page.locator("#qa-dfc img");
          const full=page.locator(".lb-img:not([aria-hidden])");
          // Invoke the original gallery action on the mounted release tile.
          // The fixture uses the real exact-print front/back bytes, only location is synthetic.
          await thumbnail.evaluate(img=>{img.scrollIntoView();window.cardArtRailQA.Sa(img)});
          await full.waitFor();
          const front=await full.evaluate(img=>({url:img.currentSrc,width:img.naturalWidth}));
          assert.match(front.url,/\/large\/front\//);assert.equal(front.width,672);
          const flip=page.getByRole("button",{name:"Flip card to back face"});
          await flip.tap({force:true});
          await page.waitForFunction(()=>document.querySelector(".lb-img:not([aria-hidden])")?.currentSrc.includes("/large/back/"));
          const back=await full.evaluate(img=>({url:img.currentSrc,width:img.naturalWidth}));
          assert.match(back.url,new RegExp(id));assert.equal(back.width,672);
          await page.getByRole("button",{name:"Flip card to front face"}).tap({force:true});
          await page.waitForFunction(()=>document.querySelector(".lb-img:not([aria-hidden])")?.currentSrc.includes("/large/front/"));
          await page.getByRole("button",{name:"Close enlarged card"}).tap({force:true});
          await page.locator(".lb").waitFor({state:"detached"});
        }
        console.log((wk?"WebKit":"Chromium")+" DPR "+dpr+": compact, scanner face, 84px strip, and picker tiers PASS");
      }finally{await context.close();}
    }
  }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
