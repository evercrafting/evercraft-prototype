const assert=require("node:assert/strict");
const fs=require("node:fs");
const http=require("node:http");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {PNG}=require(require.resolve("pngjs",{paths:[require.resolve(process.env.EVERCRAFT_PLAYWRIGHT||"playwright")]}));
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const contrast=(a,b)=>{
 const l=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
 const v=[l(a),l(b)].sort((x,y)=>x-y);return (v[1]+.05)/(v[0]+.05);
};
const orange=[244,91,36], graphite=[48,48,51];
function countPixels(buffer,rgb){
 let count=0;const png=PNG.sync.read(buffer);
 for(let i=0;i<png.data.length;i+=4)if(rgb.every((v,n)=>Math.abs(png.data[i+n]-v)<=2))count++;
 return count;
}
(async()=>{
 const base=process.env.EVERCRAFT_PREVIOUS_CSS;
 assert(base,"Set EVERCRAFT_PREVIOUS_CSS to the exact prior stylesheet");
 const host=await serveHomeScreen(()=>process.cwd()), origin=new URL(host.base).origin;
 const deny=http.createServer((_req,res)=>res.writeHead(403).end("Loopback test denies external network."));
 deny.on("connect",(_req,socket)=>socket.end("HTTP/1.1 403 Forbidden\r\n\r\n"));
 await new Promise((resolve,reject)=>deny.listen(0,"127.0.0.1",resolve).once("error",reject));
 const proxy={server:"http://127.0.0.1:"+deny.address().port,bypass:"127.0.0.1,localhost"};
 try{for(const engine of [chromium,webkit]){
  if(process.env.EVERCRAFT_QA_ENGINE&&process.env.EVERCRAFT_QA_ENGINE!==engine.name())continue;
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"],proxy}:{proxy});
  try{for(const width of [engine===webkit?390:412,1280]){
   let previous;
   for(const mode of ["previous","candidate"]){
    const ctx=await browser.newContext({...width<700?devices[engine===webkit?"iPhone 13":"Pixel 7"]:{}, viewport:{width,height:875},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(ctx,"Data Viz QA");
    await ctx.route("**/*",route=>{
     const u=new URL(route.request().url());
     if(u.origin!==origin)return route.abort();
     if(mode==="previous"&&u.pathname.endsWith("/styles.css"))return route.fulfill({contentType:"text/css",body:fs.readFileSync(base)});
     return route.continue();
    });
    const p=await ctx.newPage();
    await p.goto(host.base+"#/deck/gisa",{waitUntil:"domcontentloaded"});
    const deck=p.locator("#listmain");await deck.waitFor();
    assert.equal(await deck.locator(".overview-curve-content,.analysis-curve-bars").count(),0);
    assert.equal(await deck.locator(".deck-workspace-identity,.deck-workspace-strategy").count(),0);
    await deck.locator("[data-ec-context-back]").tap();
    const library=p.locator("#dt-gisa .dt-commander-pips .mana use");
    await library.first().waitFor({state:"attached"});
    const keep=await library.evaluateAll(els=>els.map(el=>el.getAttribute("href")));
    assert(keep.length>0,"commander identity pips remain in the Library");
    await p.locator("#dt-gisa a.dt-hit").tap();
    await deck.waitFor();
    await p.locator("#capin").getByRole("link",{name:"Analysis",exact:true}).tap();
    await p.getByRole("button",{name:"Analyze deck",exact:true}).click();
    await p.locator("#analysis-completion").getByText("Analysis ready").waitFor({timeout:60000});
    const meter=p.locator("#analysis-scores meter"),analysis=p.locator(".analysis-compact-curve");
    assert.equal(await meter.count(),6);
    const stats=await meter.evaluateAll(els=>els.map(el=>{
      const r=el.getBoundingClientRect();
      return [el.value,el.max,el.min,el.getAttribute("aria-label"),r.width,r.height,el.previousElementSibling.textContent,el.nextElementSibling.textContent];
    }));
    const saved=await p.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run=>run.manual).at(-1));
    assert.deepEqual(stats.map(row=>row.slice(0,2)),["plan","flow","interaction","mana","timing","resilience"].map(id=>{const part=saved.engine.scoreEvidence.parts.find(row=>row.id===id);return [part.points,part.max]}));
    assert(stats.every(([n,max,min,label,w,h])=>Number.isFinite(n)&&min===0&&max>0&&!!label&&w>0&&h>0));
    const bars=analysis.locator(".analysis-curve-column"),chart=analysis.locator(".analysis-curve-bars");
    const curves=await bars.evaluateAll(els=>els.map(el=>{
      const fill=el.querySelector(".analysis-curve-fill"),label=el.querySelector(":scope>span"),value=fill.querySelector("b"),track=el.querySelector(".analysis-curve-track");
      const rect=fill.getBoundingClientRect(),br=el.getBoundingClientRect();
      return {w:rect.width,h:rect.height,rowH:br.height,wRow:br.width,label:label.textContent,value:value.textContent,
        height:track.getBoundingClientRect().height,image:getComputedStyle(fill).backgroundImage,labelColor:getComputedStyle(label).color,valueColor:getComputedStyle(value).color};
    }));
    assert.deepEqual(curves.map(row=>row.label),["0–1","2","3","4","5","6","7+"]);
    assert.equal(await chart.getAttribute("role"),"img");
    assert.equal(await chart.getAttribute("aria-label"),"Mana curve: "+curves.map(row=>row.label+": "+row.value).join(", "));
    assert.equal(await p.locator(".analysis-curve-bars").count(),1,"single mana visualization");
    assert(curves.every(row=>row.w>0&&row.height>0&&/^[0-9]+$/.test(row.value)));
    const shape={curves:curves.map(({image,labelColor,valueColor,...v})=>v),stats,keep,background:await analysis.evaluate(el=>getComputedStyle(el).backgroundColor)};
    if(process.env.SHOTS){await p.locator("#analysis-scores").screenshot({path:process.env.SHOTS+"/"+engine.name()+"-"+width+"-"+mode+"-meters.png"});await analysis.screenshot({path:process.env.SHOTS+"/"+engine.name()+"-"+width+"-"+mode+"-curve.png"});}
    if(mode==="previous")previous=shape;
    else {
     assert.deepEqual(shape,previous,"CSS preserves exact data, pips, background and geometry");
     assert(curves.every(row=>row.image.includes("rgb(244, 91, 36)")),"all mana bars retain the current orange gradient");
     assert(curves.every(row=>row.labelColor===curves[0].labelColor&&row.valueColor===curves[0].valueColor));
     let totalOrange=0,totalGraphite=0;
     for(let i=0;i<6;i++){
      const shot=await meter.nth(i).screenshot({animations:"disabled"});
      const filled=countPixels(shot,orange),track=countPixels(shot,graphite);
      if(stats[i][0]/stats[i][1]>.05)assert(filled>0,"orange bar "+i+" "+engine.name());
      if(stats[i][0]/stats[i][1]<.95)assert(track>0,"graphite unfilled track "+i+" "+engine.name());
      totalOrange+=filled;totalGraphite+=track;
     }
     assert(totalOrange>0&&totalGraphite>0);
     assert(contrast(orange,graphite)>=3);
     assert(contrast([243,239,231],graphite)>=4.5&&contrast([163,171,179],graphite)>=4.5);
    }
    await ctx.close();
   }
   console.log(engine.name(),width,"six meters, single compact mana curve, geometry, values and accessible text PASS");
  }}finally{await browser.close()}
 }}finally{await host.close();await new Promise(resolve=>deny.close(resolve))}
})().catch(e=>{console.error(e);process.exitCode=1});
