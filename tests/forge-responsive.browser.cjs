const assert=require("node:assert/strict");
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
  const nav=screen.getByRole("navigation",{name:"Forge utilities"});assert.equal(await nav.getByRole("link").count(),3);
  const geom=await screen.evaluate(root=>{
   const bounds=e=>e.getBoundingClientRect(),art=bounds(root.querySelector(".primary-five-banner")),tools=bounds(root.querySelector(".tools-grid")),tiles=[...root.querySelectorAll(".tools-tile")].map(bounds);
   return {wide:root.clientWidth,over:root.scrollWidth>root.clientWidth+1,side:tools.left>=art.right-1,below:tools.top>=art.bottom-1,readable:tiles.every(r=>r.height>=44&&r.width>=44),last:tiles.at(-1).bottom,dock:bounds(document.querySelector("#dock .cap")).top};
  });
  assert(!geom.over&&geom.readable,JSON.stringify(geom));if(width>=650)assert(geom.side&&geom.wide>=Math.min(width,1120)-3,JSON.stringify(geom));else assert(geom.below,JSON.stringify(geom));
  if(width>=390)assert(geom.last<=geom.dock+1,JSON.stringify(geom));
  if(process.env.EVERCRAFT_FORGE_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_FORGE_SCREEN+"-forge.png",scale:"css"});
  for(const [name,route] of [["Card Price Scanner","scan"],["Ask a Rules Question","ask"],["Build the Stack","stack"]]){
   await nav.getByRole("link",{name,exact:true}).click();await page.locator(".tool-workspace-"+route).waitFor();assert.match(page.url(),new RegExp("#/tools/"+route+"$"));await page.goBack();await nav.waitFor();
  }
  const dock=page.locator("#capnav"),opener=dock.getByRole("button",{name:"Explore",exact:true});
  assert.equal(await dock.locator("a,button").count(),5);await opener.click();
  const modal=page.getByRole("dialog",{name:"Explore",exact:true});await modal.waitFor();
  assert.equal(await modal.getByRole("link").count(),2);assert.match(await modal.locator(".explore-art").getAttribute("src"),/uncharted-seas-888\.webp$/);
  const current=await modal.evaluate(root=>{
   const bounds=e=>e.getBoundingClientRect(),img=bounds(root.querySelector(".explore-header")),exit=bounds(root.querySelector(".explore-exit")),choices=[...root.querySelectorAll(".explore-choice")].map(bounds);
   return {good:choices.every(r=>r.width>=44&&r.height>=44&&r.top>=img.bottom-1&&r.bottom<=exit.top+1),count:choices.length};
  });assert(current.good&&current.count===2,JSON.stringify(current));if(process.env.EVERCRAFT_FORGE_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_FORGE_SCREEN+"-explore.png",scale:"css"});
  await page.keyboard.press("Escape");await modal.waitFor({state:"detached"});assert.match(page.url(),/#\/tools$/);
  assert.deepEqual(errors,[]);console.log(engine,width,"PASS Forge original art and 3 utilities, existing five destinations and cinematic Explore, escape/return and adaptive geometry");
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
