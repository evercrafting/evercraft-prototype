/* A/B one-off rendering attribution: no production CSS changes. */
const assert=require("node:assert/strict");
const {webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const headed=process.env.EC_QA_HEADED==="1";
const q=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s.length?s[Math.ceil(p*s.length)-1]:null};
async function sample(p,pane){
 await pane.evaluate(e=>e.scrollTop=12);await p.waitForTimeout(250);
 await p.evaluate(()=>{const r=window.__gradClock={t:[],done:false},start=performance.now();function tick(t){r.t.push(t);if(performance.now()-start>=900)r.done=true;else requestAnimationFrame(tick)}requestAnimationFrame(tick)});
 await p.mouse.wheel(0,320);await p.waitForFunction(()=>window.__gradClock.done,{},{timeout:12000,polling:100});
 const t=await p.evaluate(()=>window.__gradClock.t),g=t.slice(1).map((v,i)=>v-t[i]),moved=await pane.evaluate(e=>e.scrollTop);assert(moved>17);
 return {frames:g.length,p95:q(g,.95),median:q(g,.5),gaps50:g.filter(x=>x>50).length,moved};
}
async function diff(p,a,b){
 return p.evaluate(async ([a,b])=>{
  async function load(s){const i=new Image();i.src=s;await i.decode();const c=document.createElement("canvas");c.width=i.width;c.height=i.height;const x=c.getContext("2d");x.drawImage(i,0,0);return x.getImageData(0,0,i.width,i.height).data}
  const l=await load(a),r=await load(b);if(l.length!==r.length)throw Error("size mismatch");let sum=0,bad=0;for(let i=0;i<l.length;i+=4){let max=0;for(let j=0;j<3;j++){const d=Math.abs(l[i+j]-r[i+j]);sum+=d;max=Math.max(max,d)}if(max>3)bad++}
  return {mean:sum/(l.length/4*3),pctOver3:bad/(l.length/4)*100}
 },["data:image/png;base64,"+a.toString("base64"),"data:image/png;base64,"+b.toString("base64")]);
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await webkit.launch({headless:!headed});
 try{
  const ctx=await browser.newContext({...devices["Desktop Safari"],viewport:{width:390,height:650},serviceWorkers:"block",reducedMotion:"no-preference"});
  await useLocalLibrary(ctx,"WebKit gradient fixture");await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
  const p=await ctx.newPage(),pane=p.locator("#app>main.screen");
  await p.goto(host.base+"#/decks");await pane.waitFor();
  await p.waitForFunction(()=>typeof commanderArtworkStartup==="undefined"||!commanderArtworkStartup&&!commanderArtworkRefresh,{},{timeout:6000,polling:200}).catch(()=>{});
  await p.evaluate(async()=>{await document.fonts?.ready});await p.waitForTimeout(450);
  const geom=()=>pane.evaluate(e=>({range:e.scrollHeight-e.clientHeight,width:e.clientWidth,height:e.clientHeight,rect:e.getBoundingClientRect().toJSON()}));
  const base=await geom();assert(base.range>100);
  const targets=await pane.evaluate(main=>{
   const rows=[];for(const el of main.querySelectorAll(".deck-tile-art,.primary-five-banner.ec-cinematic-header")){
    const r=el.getBoundingClientRect();
    for(const pseudo of ["","::after"]){
     const cs=getComputedStyle(el,pseudo||null),bg=cs.backgroundImage;
     if(r.width<1||r.height<1||cs.display==="none"||pseudo&&(cs.content==="none"||cs.content==="normal")||!bg.includes("gradient("))continue;
     const id="g"+rows.length,key=pseudo?"data-qa-grad-pseudo":"data-qa-grad-self";el.setAttribute(key,id);
     rows.push({id,selector:"["+key+"="+id+"]"+pseudo,pseudo,bg,w:Math.ceil(r.width),h:Math.ceil(r.height),dynamic:bg.includes("radial-gradient"),el:el.className});
    }
   }return rows;
  });
  console.log("WEBKIT_LIBRARY_GRADIENT_TARGETS",JSON.stringify(targets));
  const render=await browser.newPage({viewport:{width:512,height:512},deviceScaleFactor:1});
  const staticCache=new Map(),dynamicCSS=[],staticCSS=[];
  for(const t of targets){
   const isDynamic=t.dynamic;
   // Vertical/horizontal linear gradients normalize exactly to the box. The
   // dynamic-color diagonal/radial base is rendered at exact geometry for
   // attribution only; a production candidate must retain dynamic color.
   const key=isDynamic?t.bg+":"+t.w+"x"+t.h:t.bg;
   if(!staticCache.has(key)){
    const w=isDynamic?t.w:256,h=isDynamic?t.h:256;
    await render.setViewportSize({width:w,height:h});
    await render.setContent(`<style>html,body{margin:0;padding:0;background:transparent}div{width:100vw;height:100vh;background-image:${t.bg};}</style><div></div>`);
    const png=await render.screenshot({omitBackground:true,animations:"disabled"});
    staticCache.set(key,png.toString("base64"));
    if(!headed&&!isDynamic){console.log("WEBKIT_LIBRARY_STATIC_PNG",JSON.stringify({bg:t.bg,length:png.length}));for(let i=0;i<png.toString("base64").length;i+=2000)console.log("WEBKIT_LIBRARY_STATIC_PART",JSON.stringify({bg:t.bg,i,b64:png.toString("base64").slice(i,i+2000)}))}
   }
   const style=t.selector+`{background-image:url("data:image/png;base64,${staticCache.get(key)}")!important;background-size:100% 100%!important;background-repeat:no-repeat!important}`;
   (isDynamic?dynamicCSS:staticCSS).push(style);
  }
  await render.close();await p.bringToFront();await p.mouse.move(base.rect.left+base.rect.width/2,base.rect.top+base.rect.height/2);
  await pane.evaluate(e=>e.scrollTop=70);await p.waitForTimeout(350);
  const a=await p.screenshot({animations:"disabled"});
  for(const [variant,css] of [
   ["baseline",null],["static-fades",staticCSS.join("\n")],["dynamic-base",dynamicCSS.join("\n")],["all-cached",staticCSS.concat(dynamicCSS).join("\n")],["restored",null]]){
   const st=css?await p.addStyleTag({content:css}):null;
   try{
    const g=await geom();assert.equal(g.range,base.range);assert.equal(g.width,base.width);assert.equal(g.height,base.height);
    if(st){await pane.evaluate(e=>e.scrollTop=70);await p.waitForTimeout(350);const b=await p.screenshot({animations:"disabled"});console.log("WEBKIT_LIBRARY_GRADIENT_PIXELS",JSON.stringify({variant,headed,...await diff(p,a,b)}))}
    for(let i=0;i<2;i++)console.log("WEBKIT_LIBRARY_GRADIENT_SAMPLE",JSON.stringify({variant,headed,iteration:i,...await sample(p,pane)}));
   }finally{if(st)await st.evaluate(e=>e.remove())}
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
