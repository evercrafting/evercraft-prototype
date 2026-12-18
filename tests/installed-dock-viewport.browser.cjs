// Real browser layout with explicit standalone-media and 72px large-viewport mismatch fixtures.
// This does not simulate iOS Home Screen installation or a physical keyboard.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const http=require('node:http');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const wk=process.env.EVERCRAFT_MOBILE_ENGINE==='webkit';
const root=path.resolve(__dirname,'..');
const media='@media (display-mode: standalone), (display-mode: fullscreen)';
const types={'.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const shots=process.env.EC_DOCK_SCREENSHOTS;

async function main(){
 const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),prefix=url.pathname.split('/')[1];
  const rel=url.pathname.slice(prefix.length+2)||'index.html';
  const f=path.resolve(root,rel);
  if(!f.startsWith(root+path.sep))return res.writeHead(404).end();
  try{
   let bytes=await fs.readFile(f);
   if(prefix==='installed'&&['styles.css','installed-dock-viewport.css'].includes(rel)){
    const css=bytes.toString();
    assert(css.includes(media));
    bytes=css.replace(media,'@media all').replace('--installed-height: 100lvh','--installed-height: calc(100dvh + 72px)');
   }
   res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
  }catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await (wk?webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}):chromium.launch({
  executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox'],
 }));
 try{
  const profiles=['iPhone SE','iPhone 13','iPhone 13 landscape',...(wk?[]:['Pixel 7'])];
  for(const mode of ['installed','browser']){
   for(const profile of profiles){
    const ctx=await browser.newContext({...devices[profile],reducedMotion:'reduce',serviceWorkers:'block'});
    await ctx.route(url=>url.origin!==origin,route=>route.abort());
    await ctx.addInitScript(installed=>{
     if(installed)Object.defineProperty(navigator,"standalone",{configurable:true,value:true});
     window.__EC5_LOCAL_DECK_MODE=true;
     localStorage.setItem('evercraft:installed-pilot:v1:local-use','1');
     localStorage.setItem('evercraft:move:v1:notice-dismissed',String(Date.now()));
     if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'Local viewport test'}});
    },mode==="installed"&&profile!=="Pixel 7");
    const page=await ctx.newPage();
    try{
     await page.goto(origin+'/'+mode+'/#/signin',{waitUntil:'domcontentloaded'});
     await page.getByRole('button',{name:'Continue as guest',exact:true}).click();
     await page.locator('#home-title').waitFor();
     const inset=mode==='installed'?(profile.endsWith('landscape')?21:34):0;
     await page.addStyleTag({content:':root { --sab: '+inset+'px; }'});
     const box=()=>page.evaluate(()=>{
      const dock=document.querySelector('#dock'),cap=dock.querySelector('.cap-in'),rects=[...cap.querySelectorAll('a,button')];
      const r=cap.getBoundingClientRect(),d=dock.getBoundingClientRect(),v=visualViewport,body=document.body.getBoundingClientRect();
      return {dockBottom:Math.round(d.bottom),capBottom:Math.round(r.bottom),bodyBottom:Math.round(body.bottom),width:document.documentElement.scrollWidth,
       innerWidth:innerWidth,viewportBottom:Math.round(v.offsetTop+v.height),containerBottom:getComputedStyle(dock).bottom,
       tabs:rects.map(el=>{const b=el.getBoundingClientRect(); return {name:el.getAttribute('aria-label')||el.textContent.trim(),
        w:Math.round(b.width),h:Math.round(b.height),hit:el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))};})};
     });
     const assertGeometry=async()=>{
      const g=await box(),label=profile+' '+mode+' '+JSON.stringify(g);
      assert.equal(g.tabs.length,5,label);
      assert(Math.abs(g.viewportBottom-g.dockBottom)<=1,label);
      assert(Math.abs(g.viewportBottom-g.bodyBottom)<=1,label);
      assert(Math.abs(g.dockBottom-g.capBottom-Math.max(10,inset))<=1,label);
      assert(g.width<=g.innerWidth,label);
      assert(g.tabs.every(t=>t.w>=44&&t.h>=44&&t.hit),label);
      return g;
     };
     if(shots){await fs.mkdir(shots,{recursive:true}); await page.screenshot({path:path.join(shots,mode+'-'+profile+'.png')});}
     const g=await assertGeometry();
     if(mode==="installed"&&profile!=="Pixel 7"){
      // Model an iOS fixed anchor 48px above the otherwise visible viewport.
      // Only our correction is in the expression, so the painted bounds really move.
      const mock=await page.addStyleTag({content:".ios-home-screen #dock { bottom:calc(48px - var(--ec-ios-dock-shift,0px)) !important; }"});
      const observed=await page.evaluate(()=>Math.round(visualViewport.offsetTop+visualViewport.height-document.querySelector("#dock").getBoundingClientRect().bottom));
      assert.equal(observed,48,"model must reproduce the raised dock before reconciliation");
      await page.evaluate(()=>visualViewport.dispatchEvent(new Event("resize")));
      await page.waitForFunction(()=>document.querySelector("#dock").style.getPropertyValue("--ec-ios-dock-shift")==="48px");
      await assertGeometry();
      await page.evaluate(()=>{Object.defineProperty(visualViewport,"scale",{configurable:true,value:4});visualViewport.dispatchEvent(new Event("resize"))});
      await page.waitForFunction(()=>!document.querySelector("#dock").style.getPropertyValue("--ec-ios-dock-shift"));
      await page.evaluate(()=>{delete visualViewport.scale;visualViewport.dispatchEvent(new Event("resize"))});
      await page.waitForFunction(()=>document.querySelector("#dock").style.getPropertyValue("--ec-ios-dock-shift")==="48px");
      await mock.evaluate(el=>el.remove());
      await page.evaluate(()=>visualViewport.dispatchEvent(new Event("resize")));
      await page.waitForFunction(()=>!document.querySelector("#dock").style.getPropertyValue("--ec-ios-dock-shift"));
      await assertGeometry();
     }

     const nav=route=>page.locator('#dock a[href="#/'+route+'"]');
     await nav('cards').tap(); await page.locator('#cq').waitFor();
     await assertGeometry();
     await nav('home').tap(); await page.locator('#home-title').waitFor();
     await page.getByRole('button',{name:'Open menu',exact:true}).tap();
     const drawer=page.getByRole('dialog',{name:'Menu'}); await drawer.waitFor();
     assert(await drawer.evaluate(el=>Math.abs(el.getBoundingClientRect().bottom-(visualViewport.offsetTop+visualViewport.height))<=1));
     await drawer.getByRole('button',{name:'Close menu',exact:true}).tap(); await drawer.waitFor({state:'detached'});
     await assertGeometry();
     console.log('PASS',wk?'WebKit':'Chromium',profile,mode,JSON.stringify(g));
    }finally{await ctx.close();}
   }
  }
 }finally{await browser.close(); server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
