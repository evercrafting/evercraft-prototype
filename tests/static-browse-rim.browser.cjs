/* The original CSS is the visual reference. Verify the actual cached shell
 * asset against it at 1x and 2x, and check real route ownership/geometry.
 * Guest loopback only: no production requests, no physical FPS claims. */
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {readFileSync}=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const css=readFileSync("styles.css","utf8");
const b64=css.match(/--ec-static-browse-rim:url\("data:image\/png;base64,([A-Za-z0-9+/=]+)"\)/)?.[1];
assert(b64,"cached shadow is embedded in the integrity-pinned stylesheet");
assert.equal(createHash("sha256").update(Buffer.from(b64,"base64")).digest("hex"),
 "8cc2a1e9423d43e9305ae1e34939cc0c6dfbff9cca05340423a65d9ca41e24b3");
const original="0 0 0 1px rgba(255,255,255,.22),0 10px 22px rgba(0,0,0,.9),0 2px 6px rgba(0,0,0,.7)";
async function diff(page,a,b){
 return page.evaluate(async ([a,b])=>{
  const load=async s=>{const i=new Image();i.src=s;await i.decode();const c=document.createElement("canvas");c.width=i.width;c.height=i.height;const x=c.getContext("2d");x.drawImage(i,0,0);return {width:i.width,height:i.height,pixels:x.getImageData(0,0,i.width,i.height).data}};
  const l=await load(a),r=await load(b);if(l.width!==r.width||l.height!==r.height)throw Error("size mismatch");
  let sum=0,bad=0;for(let i=0;i<l.pixels.length;i+=4){let delta=0;for(let c=0;c<3;c++){const d=Math.abs(l.pixels[i+c]-r.pixels[i+c]);delta=Math.max(delta,d);sum+=d}if(delta>3)bad++}
  const n=l.width*l.height;return {mean:sum/(n*3),pctOver3:bad/n*100};
 },["data:image/png;base64,"+a.toString("base64"),"data:image/png;base64,"+b.toString("base64")])
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit:chromium).launch(wk?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-background-networking"]});
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"no-preference"});
  await useLocalLibrary(ctx,"Cached card frame fixture");
  await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
  const page=await ctx.newPage();
  for(const [route,sel] of [
   ["#/cards",".cards-page .directory-results.directory-grid>.fitem-row>.directory-card>.directory-card-art"],
   ["#/list/gisa","#listmain[data-decklist-layout=grid] .decklist-browse #decklist-results .gc>.open"]]){
   await page.goto(host.base+route);const art=page.locator(sel).first();await art.waitFor();
   // Catalogue hydration can replace a visible card between separate locator
   // operations. Sample an attached, painted node in a single browser task;
   // a detached node can return empty computed properties in WebKit.
   // Keep the exact source, dimensions and original visual assertions.
   const receipt=await page.waitForFunction(({sel,b64})=>{
     const e=document.querySelector(sel);
     if(!e?.isConnected||!e.getClientRects().length)return false;
     const c=getComputedStyle(e),r=e.getBoundingClientRect();
     if(c.borderImageSource!=='url("data:image/png;base64,'+b64+'")'||!r.width||!r.height)return false;
     return {image:c.borderImageSource,slice:c.borderImageSlice,width:c.borderImageWidth,outset:c.borderImageOutset,shadow:c.boxShadow,w:r.width,h:r.height};
   },{sel,b64},{timeout:8000,polling:"raf"});
   const cached=await receipt.jsonValue();await receipt.dispose();
   assert.equal(cached.image,'url("data:image/png;base64,'+b64+'")');
   assert.deepEqual([cached.slice,cached.width,cached.outset,cached.shadow],["136","68px","52px","none"]);
   const reference=await page.addStyleTag({content:sel+"{border-image:none!important;box-shadow:"+original+"!important}"});
   const before=await art.boundingBox();await reference.evaluate(e=>e.remove());const after=await art.boundingBox();
   assert(Math.abs(after.width-before.width)<.01&&Math.abs(after.height-before.height)<.01,"cached effects must not change the hit area or card geometry");
   if(route.includes("/list/")){
    // The source card stays mounted during shared-art flight. Its native AND
    // cached rims must disappear together, not leave a pale empty outline.
    // The first fixture card may be a loading placeholder. Use the
    // known local Sol Ring art and exercise its actual lazy mount.
    const source=page.locator("#g-sol-ring > .open");
    await source.scrollIntoViewIfNeeded();
    await source.locator("img").waitFor({state:"attached"});
    const hidden=await source.evaluate(e=>{
      const img=e.querySelector("img");if(!img)throw Error("source art missing");
      img.classList.add("decklist-shared-source-hidden");const s=getComputedStyle(e),r={image:s.borderImageSource,shadow:s.boxShadow};
      img.classList.remove("decklist-shared-source-hidden");return r;
    });
    assert.deepEqual(hidden,{image:"none",shadow:"none"});
   }
  }
  await ctx.close();
  for(const dpr of [1,2]){
   const p=await browser.newPage({viewport:{width:390,height:650},deviceScaleFactor:dpr});
   await p.setContent(`<style>body{margin:0;background:#292929}.frame{background:#875940;border-radius:8px;box-shadow:${original};position:absolute;border:0;overflow:hidden}.a{width:117px;height:164px;top:70px;left:30px}.b{width:117px;height:164px;top:70px;left:155px}.c{width:250px;height:350px;top:280px;left:70px}</style><div class="frame a"></div><div class="frame b"></div><div class="frame c"></div>`);
   const base=await p.screenshot({animations:"disabled"});
   await p.addStyleTag({content:`.frame{box-shadow:none;border-image:url("data:image/png;base64,${b64}") 136 / 68px / 52px stretch}`});
   await p.waitForTimeout(200);
   const candidate=await p.screenshot({animations:"disabled"});
   const metrics=await diff(p,base,candidate);
   console.log("STATIC_BROWSE_RIM_PIXELS",JSON.stringify({engine:wk?"webkit":"chromium",dpr,...metrics}));
   // Limit whole screenshot RGB deviation to sub-channel precision; even
   // on contrasting grey/copper backgrounds at least 99% of pixels must
   // be within 3/255 of the original, including adjacent card shadows.
   assert(metrics.mean<.35&&metrics.pctOver3<1,"cached frame is not visually equivalent "+JSON.stringify(metrics));
   await p.close();
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
