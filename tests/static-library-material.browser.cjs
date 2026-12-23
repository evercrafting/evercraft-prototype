/* Compare the actual indexed library materials with the original CSS at
 * 1x/2x and multiple cover ratios. Guest loopback only. Native hardware
 * scroll pacing is measured separately, not inferred from screenshots. */
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",css=readFileSync("styles.css","utf8");
const app=readFileSync("app.js","utf8"),materialStart=app.indexOf("const libraryPaletteTexture="),materialEnd=app.indexOf("function Mn(){",materialStart);
assert(materialStart>=0&&materialEnd>materialStart);
const materialSource=app.slice(materialStart,materialEnd);
const deckFade=css.match(/--ec-library-deck-fade:url\("(data:image\/png;base64,[A-Za-z0-9+/=]+)"\)/)?.[1];
const headerFade=css.match(/--ec-library-header-fade:url\("(data:image\/png;base64,[A-Za-z0-9+/=]+)"\)/)?.[1];
assert(deckFade&&headerFade);
const colors=["#caaa72","#72abca","#d46881","#ff0011"];
const original="radial-gradient(ellipse at 65% 10%,rgba(var(--deck-rgb),.32),transparent 68%),radial-gradient(ellipse at 25% 82%,rgba(var(--deck-rgb),.15),transparent 72%),linear-gradient(155deg,#1f1f1f,#101010 92%)";
const fade="linear-gradient(180deg,rgba(24,24,24,.04),rgba(24,24,24,.18) 33%,rgba(24,24,24,.7) 76%,#181818),linear-gradient(90deg,rgba(24,24,24,.28),transparent 70%)";
const header="linear-gradient(0deg,#101010 0%,rgba(16,16,16,.77) 10%,rgba(16,16,16,.2) 34%,transparent 62%),linear-gradient(90deg,rgba(16,16,16,.4),transparent 70%)";
async function diff(page,a,b){
 return page.evaluate(async ([a,b])=>{
  const load=async s=>{const i=new Image();i.src=s;await i.decode();const c=document.createElement("canvas");c.width=i.width;c.height=i.height;const x=c.getContext("2d");x.drawImage(i,0,0);return x.getImageData(0,0,i.width,i.height).data};
  const l=await load(a),r=await load(b);if(l.length!==r.length)throw Error("size mismatch");
  let sum=0,bad=0;for(let i=0;i<l.length;i+=4){let delta=0;for(let c=0;c<3;c++){const d=Math.abs(l[i+c]-r[i+c]);delta=Math.max(delta,d);sum+=d;}if(delta>3)bad++}
  return {mean:sum/(l.length/4*3),pctOver3:bad/(l.length/4)*100};
 },["data:image/png;base64,"+a.toString("base64"),"data:image/png;base64,"+b.toString("base64")]);
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await (wk?webkit:chromium).launch(wk?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-background-networking"]});
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"no-preference"});
  await useLocalLibrary(ctx,"Library gradient material QA");
  await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
  const p=await ctx.newPage();
  await p.goto(host.base+"#/decks");
  const screen=p.locator("main.decks-screen[data-library-layout=gallery]");await screen.waitFor();
  const art=screen.locator("#dlist>.library-cover>.deck-tile-art.deck-artwork-backdrop:not(:has(>img[data-commander-full-card]:not([hidden])))").first();await art.waitFor();
  const artwork=await art.evaluate(e=>{
   const s=getComputedStyle(e),r=e.getBoundingClientRect(),parent=e.closest(".library-cover");
   return {image:s.backgroundImage,palette:parent.style.getPropertyValue("--ec-library-raster"),w:r.width,h:r.height};
  });
  // WebKit serializes custom-property URL punctuation with CSS escapes;
  // computed backgroundImage resolves it to the actual unescaped data URL.
  const actualPalette=artwork.palette.replaceAll("\\","").match(/url\(["']?(data:image\/png;base64,[A-Za-z0-9+/=]+)["']?\)/)?.[1];
  assert(actualPalette&&artwork.image.includes(actualPalette),"actual gallery must paint its indexed material");
  assert.deepEqual(await p.evaluate(async url=>{const image=new Image();image.src=url;await image.decode();return [image.naturalWidth,image.naturalHeight]},actualPalette),[128,128],"actual gallery palette is a decodable indexed image");
  assert(artwork.w>0&&artwork.h>0);
  // The layout switch and exact-full-card fallback must never get the
  // gallery backdrop; the existing layout and contained art stay intact.
  const listState=await art.evaluate(e=>{const root=e.closest(".decks-screen");root.dataset.libraryLayout="list";const image=getComputedStyle(e).backgroundImage;root.dataset.libraryLayout="gallery";return image});
  assert(!listState.includes("data:image/png;base64,"),"no gallery cached backdrop in list layout");
  const fullCardState=await art.evaluate(e=>{
   const marker=document.createElement("img");marker.setAttribute("data-commander-full-card","");e.append(marker);
   const result=getComputedStyle(e).backgroundImage;marker.remove();return result;
  });
  assert(!fullCardState.includes("data:image/png;base64,"),"no gallery raster behind exact full-card fallback");
  const headerImage=await screen.locator(".primary-five-banner.ec-cinematic-header").evaluate(e=>getComputedStyle(e,"::after").backgroundImage);
  assert(headerImage.includes(headerFade));
  // The installed app is encapsulated, so benchmark its exact helper source in an
  // isolated realm instead of adding a public runtime test API.
  const probe=await browser.newPage();
  const data=await probe.evaluate(({source,colors})=>new Function("colors",source+String.raw`
   const start=performance.now(),images=colors.map(c=>libraryDeckRasterStyle(c).match(/url\(([^)]+)\)/)?.[1]);
   const sample=performance.now()-start;let t=performance.now();for(let i=0;i<24;i++)libraryDeckRasterStyle("#"+(0x1234+i*4537).toString(16).padStart(6,"0"));
   return {images,sampleMs:sample,batchMs:performance.now()-t,size:libraryDeckMaterialCache.size};
  `)(colors),{source:materialSource,colors});
  await probe.close();
  assert(data.images.every(x=>x?.startsWith("data:image/png;base64,")));assert(data.size<=48);
  console.log("LIBRARY_PALETTE_COST",JSON.stringify({engine:wk?"webkit":"chromium",sampleMs:data.sampleMs,batchMs:data.batchMs,cacheSize:data.size}));
  await ctx.close();
  for(const dpr of [1,2]){
   const page=await browser.newPage({viewport:{width:420,height:860},deviceScaleFactor:dpr});
   const dimensions=[[320,149],[362,165],[300,180],[360,155]];
   const cards=colors.map((c,i)=>`<div id="q${i}" class="cover" style="--deck-rgb:${[1,3,5].map(j=>parseInt(c.slice(j,j+2),16)).join(",")};top:${i*182}px;width:${dimensions[i][0]}px;height:${dimensions[i][1]}px"></div>`).join("");
   await page.setContent(`<style>body{margin:0;background:#333}.cover{position:absolute;left:20px;border-radius:10px;overflow:hidden;background:${original}}.cover::after{content:"";position:absolute;inset:0;background:${fade}}.banner{position:absolute;left:20px;top:736px;width:380px;height:112px;background:linear-gradient(135deg,#c87840,#d0e8ca)}.banner::after{content:"";position:absolute;inset:0;background:${header}}</style>${cards}<div class="banner"></div>`);
   const before=await page.screenshot({animations:"disabled"});
   await page.addStyleTag({content:colors.map((c,i)=>`#q${i}{background-image:url("${data.images[i]}");background-size:100% 100%;background-repeat:no-repeat}`).join("\n")+
    ` .cover::after{background-image:url("${deckFade}");background-size:100% 100%;background-repeat:no-repeat}.banner::after{background-image:url("${headerFade}");background-size:100% 100%;background-repeat:no-repeat}`});
   await page.waitForTimeout(150);
   const metrics=await diff(page,before,await page.screenshot({animations:"disabled"}));
   console.log("STATIC_LIBRARY_MATERIAL_PIXELS",JSON.stringify({engine:wk?"webkit":"chromium",dpr,...metrics}));
   assert(metrics.mean<1&&metrics.pctOver3<1,"library cached materials must remain visually equivalent "+JSON.stringify(metrics));
   await page.close();
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
