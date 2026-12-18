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
const ivory="rgb(243, 239, 231)", silver="rgb(163, 171, 179)", blue="rgb(128, 179, 228)";
const green=[76,201,154], graphite=[36,41,46];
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
    const overview=p.locator(".overview-curve-content li");
    await overview.first().waitFor();
    const capture=(rows,bar,name,value)=>rows.evaluateAll((els,{bar,name,value})=>els.map((el)=>{
      const b=el.querySelector(bar),n=el.querySelector(name),v=el.querySelector(value);
      const rect=b.getBoundingClientRect(), br=el.getBoundingClientRect();
      return {w:rect.width,h:rect.height,rowH:br.height,wRow:br.width,label:n.textContent,value:v.textContent,colors:[getComputedStyle(b).backgroundColor,getComputedStyle(n).color,getComputedStyle(v).color],aria:b.getAttribute("aria-hidden")};
    }),{bar,name,value});
    const curves=[await capture(overview,".overview-curve-bar",":scope>span:last-child","b")];
    if(process.env.SHOTS)await p.locator(".overview-curve-content").screenshot({path:process.env.SHOTS+"/"+engine.name()+"-"+width+"-"+mode+"-overview.png"});
    const keep=await p.locator(".mana use").evaluateAll(els=>els.map(el=>el.getAttribute("href")));
    await p.goto(host.base+"#/analysis/gisa",{waitUntil:"domcontentloaded"});
    await p.getByRole("button",{name:"Analyze deck",exact:true}).click();
    const meter=p.locator("#analysis-scores meter");
    await meter.first().waitFor();
    assert.equal(await meter.count(),6);
    const stats=await meter.evaluateAll(els=>els.map(el=>{
      const r=el.getBoundingClientRect();
      return [el.value,el.max,el.min,el.getAttribute("aria-label"),r.width,r.height,el.previousElementSibling.textContent,el.previousElementSibling.previousElementSibling.textContent];
    }));
    assert(stats.every(([n,max,min,label])=>Number.isFinite(n)&&min===0&&max>0&&!!label));
    const analysis=p.locator(".analysis-curve");
    await analysis.locator(":scope>summary").click();
    const bars=analysis.locator(".analysis-curve-bars>div");
    curves.push(await capture(bars,"i","span","b"));
    assert.equal(await analysis.locator(".analysis-curve-bars").getAttribute("aria-hidden"),"true");
    assert(await analysis.locator("details > summary").filter({hasText:/Mana value \d/}).count()>0);
    const shape={curves:curves.map(rows=>rows.map(({colors,...v})=>v)),stats,keep,background:await analysis.evaluate(el=>getComputedStyle(el).backgroundColor)};
    if(process.env.SHOTS){await p.locator("#analysis-scores").screenshot({path:process.env.SHOTS+"/"+engine.name()+"-"+width+"-"+mode+"-meters.png"});await analysis.screenshot({path:process.env.SHOTS+"/"+engine.name()+"-"+width+"-"+mode+"-curve.png"});}
    assert(curves.every(rows=>rows.length===8&&rows.every(r=>r.w>0&&r.label&&r.value&&r.aria==="true")));
    if(mode==="previous")previous=shape;
    else {
     assert.deepEqual(shape,previous,"CSS changes preserve original data, pips, background and geometry");
     assert(curves.every(rows=>rows.every(r=>r.colors[0]===blue&&r.colors[1]===silver&&r.colors[2]===ivory)));
     assert(await p.locator("#analysis-scores .analysis-component>summary>:is(span,strong)").evaluateAll(els=>els.every(el=>getComputedStyle(el).color==="rgb(243, 239, 231)")));
     let totalGreen=0,totalGraphite=0;
     for(let i=0;i<6;i++){
      const shot=await meter.nth(i).screenshot({animations:"disabled"});
      const filled=countPixels(shot,green),track=countPixels(shot,graphite);
      if(stats[i][0]/stats[i][1]>.05)assert(filled>0,"green bar "+i+" "+engine.name());
      if(stats[i][0]/stats[i][1]<.95)assert(track>0,"graphite unfilled track "+i+" "+engine.name());
      totalGreen+=filled;totalGraphite+=track;
     }
     assert(totalGreen>0&&totalGraphite>0);
     assert(contrast(green,graphite)>=3);
     assert(contrast([128,179,228],graphite)>=3);
     assert(contrast([243,239,231],graphite)>=4.5&&contrast([163,171,179],graphite)>=4.5);
    }
    await ctx.close();
   }
   console.log(engine.name(),width,"six meters, both mana curves, geometry, values and accessible text PASS");
  }}finally{await browser.close()}
 }}finally{await host.close();await new Promise(resolve=>deny.close(resolve))}
})().catch(e=>{console.error(e);process.exitCode=1});
