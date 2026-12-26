const assert=require("node:assert/strict");
const fs=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {PNG}=require(process.env.EVERCRAFT_PNGJS||"pngjs");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
 try{
  for(const width of [320,wk?390:412]){
   const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(context,"Layout QA");
    await context.route(url=>url.origin!==new URL(host.base).origin,r=>{
      const id=/([a-f0-9-]{36})\.[a-z]+(?:$|\?)/i.exec(r.request().url())?.[1];
      const file=id&&"img/upcoming/"+id+".webp";
      return file&&fs.existsSync(file)?r.fulfill({path:file,contentType:"image/webp"}):r.abort();
    });
    const page=await context.newPage();
    await page.clock.setFixedTime(new Date("2026-12-15T14:00:00Z"));
    await page.goto(host.base+"#/new/previews",{waitUntil:"domcontentloaded"});
    const group=page.locator(".magic-preview-group").filter({hasText:"Marvel: Darkhold Destiny"}).first();
    const grid=group.locator("[data-release-group=previews]");
    await grid.waitFor();
    const measure=()=>group.evaluate(el=>{
      const ul=el.querySelector("[data-release-group=previews]");
      const gridRect=ul.getBoundingClientRect();
      const rect=node=>{const {x,y,width,height}=node.getBoundingClientRect();return [x-gridRect.x,y-gridRect.y,width,height]};
      return {
        grid:[gridRect.x,gridRect.width,gridRect.height], heading:rect(el.querySelector(".magic-preview-group-heading")),
        tiles:[...ul.querySelectorAll(".directory-card-art")].map(rect),
        previousGap:el.previousElementSibling?el.getBoundingClientRect().top-el.previousElementSibling.getBoundingClientRect().bottom:0,
        nextGap:el.nextElementSibling?el.nextElementSibling.getBoundingClientRect().top-el.getBoundingClientRect().bottom:0
      };
    });
    const after=await measure();
    assert.equal(after.tiles.length,4,"real Marvel reveal group has four cards");
    if(width===320){
      assert.equal(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length),2,"narrow screen has two legible columns");
      assert.equal(await grid.evaluate(el=>getComputedStyle(el).backgroundColor),"rgba(0, 0, 0, 0)");
      assert.equal(after.tiles[0][1],after.tiles[1][1]);assert.equal(after.tiles[2][1],after.tiles[3][1]);
      console.log(wk?"WebKit":"Chromium",width,"verified two complete card rows and transparent underlying surface PASS");continue;
    }
    assert.equal(await grid.evaluate(el=>getComputedStyle(el).backgroundColor),"rgba(0, 0, 0, 0)");
    const screenshot=await grid.screenshot({scale:"css"});
    await grid.evaluate(el=>el.style.setProperty("--ec-card-grid-fill","var(--ec-card-browse-surface)"));
    assert.equal(await grid.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(28, 30, 33)");
    assert.deepEqual(await measure(),after,"restoring only the old fill cannot change gutters, rows or neighboring expansion spacing");
    const old=await grid.screenshot({scale:"css"});
    const pixel=bytes=>{
      const photo=PNG.sync.read(bytes);
      const x=Math.floor(after.tiles[1][0]+after.tiles[1][2]*0.5), y=Math.floor(after.tiles[3][1]+after.tiles[3][3]*0.65);
      return [...photo.data.slice((y*photo.width+x)*4,(y*photo.width+x)*4+3)];
    };
    assert.deepEqual(pixel(old),[28,30,33],"old fill visibly covers the empty second-row column");
    assert.notDeepEqual(pixel(screenshot),pixel(old),"empty column now shows the underlying screen");
    if(process.env.EC_PREVIEW_SURFACE_SHOTS){
      fs.writeFileSync(process.env.EC_PREVIEW_SURFACE_SHOTS+"/preview-open-"+(wk?"wk":"cr")+"-"+width+".png",screenshot);
      fs.writeFileSync(process.env.EC_PREVIEW_SURFACE_SHOTS+"/preview-old-"+(wk?"wk":"cr")+"-"+width+".png",old);
    }
    console.log(wk?"WebKit":"Chromium",width,"partial expansion at normal route, empty-column pixels",pixel(old),"→",pixel(screenshot),"; identical art, gutter, row and section geometry PASS");
   }finally{await context.close();}
  }
 }finally{await browser.close();await host.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
