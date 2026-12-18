const assert=require("node:assert/strict"),fs=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit", engine=wk?"WebKit":"Chromium";
const baseline=process.env.EC_CANVAS_BASELINE;
const probeModes=baseline?["pre-575","575","589","595","595-without-js","595-with-large-css-only","candidate"]:["candidate"];
const abs="installed-dock-viewport.css";
const media="@media (display-mode: standalone), (display-mode: fullscreen)";
const matchHeight=/  if\(stable&&Math\.abs\(viewport\.offsetTop\)<2\)\{[\s\S]*?(?=  if\(!dock\)return;)/;
function geometryFixture(name,bytes,mode){
 if(!["/styles.css","/"+abs,"/app.js"].includes(name))return bytes;
 let source=bytes.toString("utf8");
 if(name==="/app.js"){
   if(baseline&&mode!=="candidate"){
     source=fs.readFileSync(baseline+"/app.js","utf8");
     assert.match(source,matchHeight);
     if(!["595","595-with-large-css-only"].includes(mode))source=source.replace(matchHeight,"");
   }
   return source;
 }
 if(name==="/"+abs&&mode!=="candidate"){
   source=fs.readFileSync(baseline+"/"+abs,"utf8");
   if(mode==="595-with-large-css-only")source=source.replaceAll("var(--ec-installed-viewport-height,100dvh)","var(--ec-installed-viewport-height,100lvh)").replaceAll("var(--ec-installed-viewport-height, 100dvh)","var(--ec-installed-viewport-height, 100lvh)");
   if(mode==="pre-575")return "";
   if(mode==="575"||mode==="589"){
     source=source.replace(/\/\* iOS also reports[\s\S]*?(?=\/\* A visible)/,"")
       .replace("var(--ec-installed-viewport-height, 100dvh)","100dvh");
     if(mode==="575")source=source.split("/* A visible")[0];
   }
 }
 // The width/height of the screenshot stays native to the browser fixture.
 // Shorten only the simulated iOS dynamic unit; static height remains full.
 return source.replace(media,"@media all")
   .replaceAll("100dvh","calc(100lvh - 54px)");
}
async function shot(page,xy){
 const raw=await page.screenshot({scale:"css",animations:"disabled"});
 return page.evaluate(async({raw,xy})=>{
   const png=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
   const image=await createImageBitmap(new Blob([png],{type:"image/png"}));
   const canvas=document.createElement("canvas");canvas.width=1;canvas.height=1;
   const ctx=canvas.getContext("2d");ctx.drawImage(image,...xy,1,1,0,0,1,1);image.close();
   const [r,g]=ctx.getImageData(0,0,1,1).data;
   return r>g*2&&r>85?"red":g>r*2&&g>85?"green":"blank";
 },{raw:raw.toString("base64"),xy});
}
(async()=>{
 const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
 for(const mode of probeModes){
  const host=await serveHomeScreen(()=>process.cwd(),{transform:(n,b)=>geometryFixture(n,b,mode)});
  const ctx=await browser.newContext({...devices["iPhone 13"],reducedMotion:"reduce",serviceWorkers:"block"});
  try{
   await useLocalLibrary(ctx,"Viewport paint fixture");
   await ctx.addInitScript(()=>{
     Object.defineProperty(navigator,"standalone",{configurable:true,value:true});
     Object.defineProperty(window.visualViewport,"height",{configurable:true,get:()=>innerHeight-54});
   });
   await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>route.abort());
   const page=await ctx.newPage();await page.goto(host.base+"#/home");
   await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
   await page.addStyleTag({content:":root {--sab:34px}"});
   const canvas=await page.evaluate(async()=>{
     const pane=document.querySelector("#app > main.screen");
     const tile=document.createElement("div");
     tile.style.cssText="height:200vh;width:100%;background:repeating-linear-gradient(to bottom,#ec216c 0 16px,#29c985 16px 32px)";
     pane.prepend(tile);
     await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
     const y=innerHeight-5;
     pane.scrollTop+=((y-tile.getBoundingClientRect().top-8)%32+32)%32;
     const dock=document.querySelector("#dock"),cap=dock.querySelector(".cap-in");
     return {xy:[innerWidth>>1,y],real:innerHeight,layout:Math.round(pane.getBoundingClientRect().bottom),dock:Math.round(cap.getBoundingClientRect().bottom),visual:visualViewport.height,measured:document.documentElement.style.getPropertyValue("--ec-installed-viewport-height")};
   });
   const first=await shot(page,canvas.xy);
   await page.evaluate(()=>{document.querySelector("#app > main.screen").scrollTop+=16});
   const second=await shot(page,canvas.xy);
   const painted=[first,second].sort().join(",")==="green,red";
   assert.equal(canvas.real-canvas.visual,54);
   assert.equal(painted,["pre-575","candidate"].includes(mode),JSON.stringify({mode,canvas,first,second}));
   if(mode==="candidate"){
     // Also exercise the converse: an oversized large viewport must not
     // make the last normal control unreachable. Dock and safe-area rules
     // remain independent of the scroll surface.
     await page.addStyleTag({content:":root.ios-home-screen {--ec-ios-canvas-height:calc(100lvh + 54px);--ec-installed-scroll-end-reserve:max(0px,calc(var(--ec-ios-canvas-height) - 100lvh))}"});
     await page.evaluate(()=>{
       delete visualViewport.height;
       document.querySelector("#app > main.screen").scrollTop=1e9;
       visualViewport.dispatchEvent(new Event("resize"));
     });
     const end=page.getByRole("link",{name:"Legal & Credits",exact:true});
     const reachable=await end.evaluate(async e=>{
       await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
       const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,pane=e.closest("main");
       const target=document.elementFromPoint(x,y);
       return {visible:r.bottom<innerHeight, hit:e.contains(target), top:r.top,bottom:r.bottom,
         inner:innerHeight,scroll:pane.scrollTop,scrollHeight:pane.scrollHeight,client:pane.clientHeight,
         reserve:getComputedStyle(pane).paddingBottom,hitTarget:target?.outerHTML.slice(0,100)};
     });
     assert(reachable.visible&&reachable.hit,"last Home link must remain reachable: "+JSON.stringify(reachable));
   }
   console.log(engine,mode,JSON.stringify({...canvas,paint:[first,second]}));
  }finally{await ctx.close();await host.close()}
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
