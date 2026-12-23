/* One-off same-document and pixel-equivalence diagnostic, never release code. */
const assert=require("node:assert/strict");
const {webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const shadow="0 0 0 1px rgba(255,255,255,.22),0 10px 22px rgba(0,0,0,.9),0 2px 6px rgba(0,0,0,.7)";
const selector=".cards-page .directory-results.directory-grid>.fitem-row>.directory-card>.directory-card-art,#listmain[data-decklist-layout=grid] .decklist-browse :is(#decklist-results .gc>.open,.tk-img)";
const pad=52,inside=16,dim=160,side=dim+2*pad,slice=(pad+inside)*2;
const headed=process.env.EC_QA_HEADED==="1";
const q=(x,k)=>{const s=[...x].sort((a,b)=>a-b);return s.length?s[Math.ceil(k*s.length)-1]:null};
async function sample(page,pane,range){
 await pane.evaluate(e=>e.scrollTop=12);await page.waitForTimeout(250);
 await page.evaluate(()=>{const rec=window.__paintFrames={times:[],done:false};const start=performance.now();function tick(t){rec.times.push(t);if(performance.now()-start>=900)rec.done=true;else requestAnimationFrame(tick)}requestAnimationFrame(tick)});
 await page.mouse.wheel(0,Math.min(320,range));
 await page.waitForFunction(()=>window.__paintFrames.done,{},{timeout:12000,polling:100});
 const t=await page.evaluate(()=>window.__paintFrames.times), gaps=t.slice(1).map((n,i)=>n-t[i]);
 const moved=await pane.evaluate(e=>e.scrollTop);assert(moved>17);
 return {frames:gaps.length,p95:q(gaps,.95),median:q(gaps,.5),gaps50:gaps.filter(x=>x>50).length,moved};
}
async function diff(page,a,b){
 return page.evaluate(async ([a,b])=>{
  const load=async s=>{const i=new Image();i.src=s;await i.decode();const c=document.createElement("canvas");c.width=i.width;c.height=i.height;const x=c.getContext("2d");x.drawImage(i,0,0);return {width:i.width,height:i.height,pixels:x.getImageData(0,0,i.width,i.height).data}};
  const l=await load(a),r=await load(b);if(l.width!==r.width||l.height!==r.height)throw Error("size mismatch");
  let sum=0,bad=0,max=0,changed=0;for(let i=0;i<l.pixels.length;i+=4){let delta=0;for(let c=0;c<3;c++){const d=Math.abs(l.pixels[i+c]-r.pixels[i+c]);delta=Math.max(delta,d);sum+=d}if(delta>0)changed++;if(delta>3)bad++;max=Math.max(max,delta)}
  const n=l.width*l.height;return {size:[l.width,l.height],mean:sum/(n*3),pctOver3:bad/n*100,pctChanged:changed/n*100,max}
 },["data:image/png;base64,"+a.toString("base64"),"data:image/png;base64,"+b.toString("base64")])
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await webkit.launch({headless:!headed});
 try{
  const source=await browser.newPage({viewport:{width:side,height:side},deviceScaleFactor:2});
  await source.setContent(`<style>html,body{margin:0;background:transparent}#card{position:absolute;left:${pad}px;top:${pad}px;width:${dim}px;height:${dim}px;border-radius:8px;box-shadow:${shadow}}</style><div id="card"></div>`);
  const buf=await source.screenshot({omitBackground:true,animations:"disabled"});
  const data="data:image/png;base64,"+buf.toString("base64");
  const raster=`box-shadow:none!important;border-image:url("${data}") ${slice} / ${pad+inside}px / ${pad}px stretch!important`;
  if(!headed){console.log("WEBKIT_SHADOW_PNG_LENGTH",buf.length);for(let i=0;i<buf.toString("base64").length;i+=2000)console.log("WEBKIT_SHADOW_PNG_PART",i,buf.toString("base64").slice(i,i+2000))}
  await source.close();
  // Compare isolated frames on grey, black and contrasting adjacent surfaces at 1x/2x.
  for(const dpr of [1,2]){
   const p=await browser.newPage({viewport:{width:390,height:650},deviceScaleFactor:dpr});
   await p.setContent(`<style>body{margin:0;background:#292929}.frame{background:#875940;border-radius:8px;box-shadow:${shadow};position:absolute;border:0;overflow:hidden}.a{width:117px;height:164px;top:70px;left:30px}.b{width:117px;height:164px;top:70px;left:155px}.c{width:250px;height:350px;top:280px;left:70px}</style><div class="frame a"></div><div class="frame b"></div><div class="frame c"></div>`);
   const a=await p.screenshot({animations:"disabled"});
   const style=await p.addStyleTag({content:`.frame{${raster}}`});await p.waitForTimeout(250);
   const b=await p.screenshot({animations:"disabled"});
   console.log("WEBKIT_SHADOW_PIXEL_SYNTHETIC",JSON.stringify({dpr,headed,...await diff(p,a,b)}));
   await style.evaluate(e=>e.remove());await p.close();
  }
  const ctx=await browser.newContext({...devices["Desktop Safari"],viewport:{width:390,height:650},serviceWorkers:"block",reducedMotion:"no-preference"});
  await useLocalLibrary(ctx,"WebKit cached shadows");await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
  const p=await ctx.newPage(),pane=p.locator("#app>main.screen");
  for(const route of ["#/cards","#/list/gisa"]){
   await p.goto(host.base+route);await pane.waitFor();
   await p.waitForFunction(()=>typeof commanderArtworkStartup==="undefined"||!commanderArtworkStartup&&!commanderArtworkRefresh,{},{timeout:6000,polling:200}).catch(()=>{});
   await p.evaluate(async()=>{await document.fonts?.ready});await p.waitForTimeout(450);
   const geom=()=>pane.evaluate(e=>({range:e.scrollHeight-e.clientHeight,width:e.clientWidth,height:e.clientHeight,rect:e.getBoundingClientRect().toJSON()}));
   const base=await geom();assert(base.range>100);
   await p.mouse.move(base.rect.left+base.rect.width/2,base.rect.top+base.rect.height/2);
   await pane.evaluate(e=>e.scrollTop=60);await p.waitForTimeout(250);
   const a=await p.screenshot({animations:"disabled"});
   const style=await p.addStyleTag({content:`${selector}{${raster}}`});await p.waitForTimeout(250);
   const b=await p.screenshot({animations:"disabled"});
   console.log("WEBKIT_SHADOW_PIXEL_ROUTE",JSON.stringify({route,headed,...await diff(p,a,b)}));
   await style.evaluate(e=>e.remove());
   for(const [name,css] of [["baseline",null],["cached",raster],["rim-only","box-shadow:0 0 0 1px rgba(255,255,255,.22)!important"],["restored",null]]){
    const st=css?await p.addStyleTag({content:`${selector}{${css}}`}):null;
    try{
     const g=await geom();assert.equal(g.range,base.range);assert.equal(g.width,base.width);assert.equal(g.height,base.height);
     for(let i=0;i<2;i++)console.log("WEBKIT_SHADOW_SAMPLE",JSON.stringify({route,variant:name,headed,iteration:i,...await sample(p,pane,g.range)}));
    }finally{if(st)await st.evaluate(e=>e.remove())}
   }
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
