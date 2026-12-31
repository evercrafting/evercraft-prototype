/* Actual stylesheet raster/paint contract, independent of account data and artwork.
 * Run in both engines; real-route interaction suites additionally cover routing,
 * gestures, image decoding, accessibility and persisted state. */
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {chromium,webkit}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {PNG}=require(process.env.EVERCRAFT_PNGJS||"pngjs");
const css=readFileSync(join(__dirname,"..","styles.css"),"utf8");
const engine=process.env.EVERCRAFT_QA_ENGINE==="webkit"?"webkit":"chromium";
const roles=[
  ["standard sheet","<div class='sheet-bg'></div><section id='material' class='sheet' data-shell-overlay></section>",.74],
  ["Notifications","<div class='sheet-bg'></div><section id='material' class='sheet notification-sheet' data-sheet-motion='notifications' data-shell-overlay></section>",.75],
  ["printing selector","<div class='sheet-bg'></div><section id='material' class='sheet exact-printing-picker' data-shell-overlay></section>",.78],
  ["Profile media","<div class='sheet-bg'></div><section id='material' class='sheet profile-menu' data-shell-overlay></section>",.78],
  ["Deck options","<div class='sheet-bg'></div><section id='material' class='sheet deck-options-sheet' data-shell-overlay></section>",.78],
  ["Deck export","<div class='sheet-bg'></div><section id='material' class='sheet deck-export-sheet' data-shell-overlay></section>",.78],
  ["Decklist options","<div class='sheet-bg'></div><section id='material' class='sheet decklist-option-sheet' data-shell-overlay></section>",.83],
  ["Upgrades","<div class='sheet-bg'></div><section id='material' class='sheet upgrade-workspace-sheet' data-shell-overlay></section>",.78],
  ["Analysis composition","<div class='sheet-bg'></div><section id='material' class='sheet analysis-composition-sheet' data-shell-overlay></section>",.94],
  ["Drawer","<div class='dr-bg'></div><aside id='material' class='drawer on' data-shell-overlay></aside>",.78],
  ["Discovery selector","<div class='sheet-bg'></div><section id='material' class='discovery-deck-selector' data-shell-overlay></section>",.94],
  ["Card details","<div class='viewer'><div class='scrim'></div><section id='material' class='card-detail-panel'></section></div>",.68],
  ["Decklist card details","<div class='viewer decklist-shared-viewer'><div class='scrim'></div><section id='material' class='card-detail-panel'></section></div>",.68],
  ["Global dock","<div id='dock'><div class='cap'><div id='material' class='cap-in'></div></div></div>",.78],
  ["Contextual dock","<div id='dock'><div class='ub'><div id='material' class='ub-in'></div></div></div>",.78],
  ["Floating notice","<div id='material' class='ec-notice ec-notice-compact-success' data-notice-positioned></div>",.94],
  ["Draft bar","<div id='material' class='ec-context-save-bar' data-open></div>",.78],
  ["Explore material","<div class='explore-layer explore-open'><div id='material' class='explore-material'></div></div>",.78,"self"],
  ["Reminder panel","<div class='magic-screen'><section id='material' class='magic-reminder-panel'></section></div>",.78,"self"],
  ["Scanner price result","<div id='material' class='scan-price-result'></div>",.70,"self","no-filter"],
];
const alpha=color=>Number(color.match(/^rgba\([^)]*,\s*([\d.]+)\)$/)?.[1]??1);
// Actual high-frequency detail test. A plain warm/cool color probe alone
// also passes a sharp unblurred translucent pane: the owner reported that bug.
const columnContrast=png=>{
 const means=[];
 for(let x=Math.floor(png.width*.30);x<Math.floor(png.width*.70);x++){
  let sum=0,n=0;
  for(let y=Math.floor(png.height*.55);y<Math.floor(png.height*.80);y++){
   sum+=png.data[(y*png.width+x)*4];n++;
  }
  means.push(sum/n);
 }
 const mean=means.reduce((a,b)=>a+b,0)/means.length;
 return Math.sqrt(means.reduce((a,b)=>a+(b-mean)**2,0)/means.length);
};
const pixel=png=>{
  let rgb=[0,0,0],count=0;
  for(let y=png.height*.55|0;y<png.height*.80;y+=3)for(let x=png.width*.28|0;x<png.width*.72;x+=3){
    let i=(y*png.width+x)*4;
    for(let c=0;c<3;c++)rgb[c]+=png.data[i+c];
    count++;
  }
  return rgb.map(v=>v/count);
};
(async()=>{
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390,430]){
   const page=await browser.newPage({viewport:{width,height:844},deviceScaleFactor:1,reducedMotion:"reduce"});
   for(const [name,markup,expected,mode="pseudo",filter="blur"] of roles){
    await page.setContent("<!doctype html><meta name='viewport' content='width=device-width, initial-scale=1'><style>"+css+"</style><div id='qa-underlay' style='position:fixed;inset:0;z-index:0;background:#cc6630;pointer-events:none'></div>"+markup);
    const material=page.locator("#material");
    await material.evaluate(e=>{
      // Set fixture geometry, without modifying the shipped paint/filter.
      e.style.cssText+=";position:fixed;inset:auto;left:28px;top:200px;width:260px;height:230px;max-height:none;max-width:none;margin:0;visibility:visible;transform:none;opacity:1;pointer-events:auto;";
      // Nested dock wrappers disable pointer events by design; actual material
      // owns its local stacking. Explicit dimensions are fixture-only.
      e.innerHTML="<strong id='qa-foreground' style='position:relative;z-index:1;display:block;color:white;font-size:20px'>Readable foreground</strong>";
      if(e.closest(".viewer"))e.style.zIndex="2";
    });
    // Fixture DOM, not app JS: preserve the practical layer order.
    const paint=await material.evaluate((e,mode)=>{
      let m=getComputedStyle(e,mode==="pseudo"?"::before":null);
      let host=getComputedStyle(e),fg=getComputedStyle(e.querySelector("#qa-foreground"));
      return {color:m.backgroundColor,gradient:m.backgroundImage,blur:m.backdropFilter||m.webkitBackdropFilter||"none",hostBlur:host.backdropFilter||host.webkitBackdropFilter||"none",foreground:fg.filter,opacity:fg.opacity,hit:m.pointerEvents};
    },mode);
    assert(Math.abs(alpha(paint.color)-expected)<.015,name+" material alpha: "+JSON.stringify(paint));
    const rgb=name==="Decklist options"?[43,44,47]:[16,18,20];
    assert.deepEqual((paint.color.match(/\d+(?:\.\d+)?/g)||[]).slice(0,3).map(Number),rgb,name+" historical theme tint (not light graphite)");
    assert.match(paint.gradient,/linear-gradient/,name+" uses the common glass sheen");
    assert.equal(paint.foreground,"none",name+" foreground stays sharp");
    assert.equal(paint.opacity,"1",name+" foreground stays fully opaque");
    if(mode==="pseudo"){assert.equal(paint.hostBlur,"none",name+" only samples the background");assert.equal(paint.hit,"none");}
    if(filter==="blur")assert.match(paint.blur,/blur\(/,name+" has live backdrop diffusion at rest");
    const warm=pixel(PNG.sync.read(await material.screenshot({scale:"css"})));
    await page.locator("#qa-underlay").evaluate(e=>e.style.background="#3066cc");
    const cool=pixel(PNG.sync.read(await material.screenshot({scale:"css"})));
    const delta=Math.max(...warm.map((v,i)=>Math.abs(v-cool[i])));
    if(["Discovery selector","Floating notice","Analysis composition"].includes(name)){
      assert(delta>0&&delta<=16,name+" rendered dense glass must keep a trace of backdrop while suppressing underlying detail: "+delta.toFixed(2));
    }else assert(delta>=6&&delta<=85,name+" rendered material must sample backdrop without becoming a transparent hole: "+delta.toFixed(2));
    if(["Notifications","Decklist card details","Drawer","Global dock"].includes(name)){
      await page.locator("#qa-underlay").evaluate(e=>e.style.background="repeating-linear-gradient(90deg,#ffffff 0 5px,#000000 5px 10px)");
      const frosted=columnContrast(PNG.sync.read(await material.screenshot({scale:"css"})));
      await material.evaluate(e=>e.style.setProperty("--shell-surface-filter","none"));
      // Test only: intentionally disable filter to prove the raster measurement
      // rejects sharp text/artwork; keep geometry and tint identical.
      if(name==="Global dock")await page.addStyleTag({content:"#dock #material::before{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}"});
      assert.equal(await material.evaluate(e=>getComputedStyle(e,"::before").backdropFilter),"none","the positive control must really disable the filter");
      const sharp=columnContrast(PNG.sync.read(await material.screenshot({scale:"css"})));
      assert(sharp>=6,name+" positive-control visible sharp detail: "+sharp);
      let wpeRasterLimited=false;
      if(frosted>=sharp*.50&&engine==="webkit"){
        // WPE's hosted virtual compositor sometimes advertises support without
        // rasterizing filters. Verify this independently before accepting the
        // exact dark tint; Chromium must always pass true diffusion.
        const refContext=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1});
        const ref=await refContext.newPage();
        await ref.setContent('<body style="margin:0;background:repeating-linear-gradient(90deg,#fff 0 5px,#000 5px 10px)"><div id="reference" style="position:fixed;left:28px;top:200px;width:260px;height:230px;backdrop-filter:blur(12px);background:rgba(16,18,20,.75)"></div></body>');
        const surface=ref.locator("#reference");
        const refBlur=columnContrast(PNG.sync.read(await surface.screenshot({scale:"css"})));
        await surface.evaluate(el=>el.style.backdropFilter="none");
        const refSharp=columnContrast(PNG.sync.read(await surface.screenshot({scale:"css"})));
        await refContext.close();await page.bringToFront();
        assert(refSharp>=10&&refBlur>=refSharp*.50&&frosted<=sharp+2,name+" WPE independent raster capability: "+JSON.stringify({refBlur,refSharp,frosted,sharp}));
        wpeRasterLimited=true;
        console.log("Hosted WPE independent reference cannot rasterize this blur; physical iOS raster remains separate",refBlur,refSharp);
      }else assert(frosted<sharp*.50,name+" actual frosting (not just CSS filter): "+frosted+" vs "+sharp);
      await material.evaluate(e=>e.style.removeProperty("--shell-surface-filter"));
      console.log(engine,width,name,"sharp/frosted raster contrast",sharp.toFixed(2),frosted.toFixed(2));
      if(name==="Notifications"){
        await material.evaluate(e=>{e.classList.add("sheet-dragging");e.previousElementSibling.style.opacity=".38";});
        const moving=await material.evaluate(e=>[getComputedStyle(e,"::before").backdropFilter,getComputedStyle(e.previousElementSibling).backdropFilter]);
        assert.equal(moving[0],"none");assert.match(moving[1],/blur\(12px\)/);
        // The fixed filter must reduce high-frequency image detail while the
        // moving material plane is deliberately not resampled.
        const softPull=columnContrast(PNG.sync.read(await material.screenshot({scale:"css"})));
        await material.evaluate(e=>e.previousElementSibling.style.setProperty("backdrop-filter","none","important"));
        await material.evaluate(e=>e.previousElementSibling.style.setProperty("-webkit-backdrop-filter","none","important"));
        const sharpPull=columnContrast(PNG.sync.read(await material.screenshot({scale:"css"})));
        assert(wpeRasterLimited?softPull<=sharpPull+2:softPull<sharpPull*.94,"drag must diffuse sharp detail where compositor supports it: "+softPull+" vs "+sharpPull);
      }
    }
    if(name==="Decklist card details"){
      await material.evaluate(e=>e.closest(".viewer").classList.add("decklist-shared-transition"));
      const active=await material.evaluate(e=>{let p=getComputedStyle(e,"::before");return [p.backgroundColor,p.backdropFilter||p.webkitBackdropFilter]});
      assert.equal(active[0],paint.color,"flight cannot replace the gray glass with a matte");
      assert.equal(active[1],"none","active flight avoids live backdrop resampling");
      await material.evaluate(e=>e.closest(".viewer").classList.remove("decklist-shared-transition"));
      assert.match(await material.evaluate(e=>getComputedStyle(e,"::before").backdropFilter),/blur\(/);
    }
    console.log(engine,width,name,"alpha",expected,"painted backdrop delta",delta.toFixed(2));
   }
   await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
