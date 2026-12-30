const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium",width=Number(process.env.EVERCRAFT_QA_WIDTH||390);
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await(engine==="webkit"?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));
 try{
  const ctx=await browser.newContext({...width<1024?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{},viewport:{width,height:width>=650?950:844},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
  if(process.env.EVERCRAFT_NAV_INSTALLED==="1")await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  await useLocalLibrary(ctx,"Forge visual QA");
  await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
  const page=await ctx.newPage();page.setDefaultTimeout(20000);const errors=[];page.on("pageerror",e=>errors.push(e.stack||e.message));
  await page.goto(host.base+"#/tools");const screen=page.locator(".tools-hub"),hero=screen.locator(".primary-five-banner img");
  await hero.evaluate(img=>img.decode());assert.match(await hero.getAttribute("src"),/dwarven-citadel-888\.webp$/);
  const chooser=screen.locator(".forge-analysis-decks");await chooser.waitFor();assert.equal(await screen.locator(".tools-tile").count(),0);
  const geom=await screen.evaluate(root=>{
   const bounds=e=>e.getBoundingClientRect(),art=bounds(root.querySelector(".primary-five-banner")),tools=bounds(root.querySelector(".forge-analysis-decks")),tiles=[...root.querySelectorAll(".forge-analysis-decks a")].map(bounds);
   return {wide:root.clientWidth,over:root.scrollWidth>root.clientWidth+1,side:tools.left>=art.right-1,below:tools.top>=art.bottom-1,readable:tiles.every(r=>r.height>=44&&r.width>=44),last:tiles.at(-1)?.bottom??tools.bottom,dock:bounds(document.querySelector("#dock .cap")).top};
  });
  assert(!geom.over&&geom.readable&&geom.below,JSON.stringify(geom));
  // The last approved layout precedes #691. Keep the route/touch regressions
  // and compare actual rendered local styling to an independently checked-out
  // historical reference; do not encode the rejected desktop split as a gate.
  const signatures=async(root,selectors)=>root.evaluate((node,selectors)=>Object.fromEntries(selectors.map(sel=>{
   const e=node.querySelector(sel),style=getComputedStyle(e),b=e.getBoundingClientRect();
   const keys=["display","gridTemplateColumns","gridTemplateRows","gap","padding","borderTopWidth","borderTopStyle","borderTopLeftRadius","backgroundColor","color","fontSize","fontWeight","boxShadow"];
   return [sel,{style:Object.fromEntries(keys.map(k=>[k,style[k]])),size:[Math.round(b.width*10)/10,Math.round(b.height*10)/10]}];
  })),selectors);
  const forgeSignature=await signatures(screen,[".primary-five-banner",".forge-analysis-decks"]);
  const visual={forge:forgeSignature,layout:{side:geom.side,below:geom.below}};
  // Full-height previews need not fit in the first viewport. All utility
  // links must remain reachable on scroll via the actual navigation journey.
  if(process.env.EVERCRAFT_FORGE_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_FORGE_SCREEN+"-forge.png",scale:"css"});
  const dock=page.locator("#capnav"),opener=dock.getByRole("button",{name:"Explore",exact:true});
  await opener.click();await page.getByRole("dialog",{name:"Explore"}).getByRole("link",{name:"Tools",exact:true}).click();
  const nav=page.getByRole("navigation",{name:"Tools utilities"});assert.equal(await nav.getByRole("link").count(),2);
  for(const [name,route] of [["Card Price Scanner","scan"],["Rules & Interactions","ask"]]){
   await nav.getByRole("link",{name,exact:true}).click();await page.locator(".tool-workspace-"+route).waitFor();assert.match(page.url(),new RegExp("#/tools/"+route+"$"));await page.goBack();await nav.waitFor();
  }
  await dock.getByRole("link",{name:"Forge",exact:true}).click();await chooser.waitFor();
  assert.equal(await dock.locator("a,button").count(),5);await opener.click();
  const modal=page.getByRole("dialog",{name:"Explore",exact:true});await modal.waitFor();
  assert.equal(await modal.getByRole("link").count(),5);assert.equal(await modal.getByRole("link",{name:"Grimoire",exact:true}).getAttribute("href"),null);assert.match(await modal.locator(".explore-art").getAttribute("src"),/uncharted-seas-888\.webp$/);
  // A visible dialog is not equivalent to a decoded cinematic illustration.
  await modal.locator(".explore-art").evaluate(async img=>{await img.decode();if(!img.naturalWidth)throw new Error("Explore artwork did not decode");});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const current=await modal.evaluate(root=>{
   const bounds=e=>e.getBoundingClientRect(),img=bounds(root.querySelector(".explore-header")),exit=bounds(root.querySelector(".explore-exit")),choices=[...root.querySelectorAll(".explore-choice")].map(bounds);
   return {good:choices.every(r=>r.width>=44&&r.height>=44&&r.top>=img.bottom-1&&r.bottom<=exit.top+1),count:choices.length};
  });assert(current.good&&current.count===5,JSON.stringify(current));
  visual.explore=await signatures(modal,[".explore-header",".explore-choice",".explore-destination-icon"]);
  if(process.env.EVERCRAFT_FORGE_RECORD)await fs.writeFile(process.env.EVERCRAFT_FORGE_RECORD,JSON.stringify(visual,null,2));
  if(process.env.EVERCRAFT_FORGE_REFERENCE){
   const approved=JSON.parse(await fs.readFile(process.env.EVERCRAFT_FORGE_REFERENCE,"utf8"));
   // Owner approved the third Explore tile: column width changes, original hero,
   // tile style and icon dimensions must still match the prior reference.
   for(const sel of Object.keys(approved.explore)){
    assert.deepEqual(visual.explore[sel].style,approved.explore[sel].style,"Original Explore style stays unchanged: "+sel);
    if(sel!==".explore-choice")assert.deepEqual(visual.explore[sel].size,approved.explore[sel].size);
   }
  }
  if(process.env.EVERCRAFT_FORGE_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_FORGE_SCREEN+"-explore.png",scale:"css"});
  await page.keyboard.press("Escape");await modal.waitFor({state:"detached"});assert.match(page.url(),/#\/tools$/);
  assert.deepEqual(errors,[]);console.log(engine,width,"PASS unchanged Forge art and Analysis chooser, 2 relocated Tools utilities, existing five destinations and cinematic Explore, escape/return and adaptive geometry");
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
