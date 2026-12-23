const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('styles.css','utf8');
const art=fs.readFileSync('img/explore/ancient-codex-320.webp');
const entry=app.match(/const grimoireExploreDestination=\{href:"([^"]+)",title:"([^"]+)",icon:'([^']+)'\};/);
assert(entry,'Use the exact approved guarded destination');
const [,href,title,icon]=entry;
const tile=(href,title,icon)=>'<div class="explore-choice-origin"><a class="explore-choice" href="'+href+'"><span class="explore-destination-icon" aria-hidden="true">'+icon+'</span><b>'+title+'</b></a></div>';
const symbol='<svg viewBox="0 0 36 36"><rect x="8" y="8" width="20" height="20" fill="none" stroke="currentColor"/></svg>';
const baseline=tile('#/new','New Releases',symbol)+tile('#/cards/commanders','Commander Discovery',symbol);
(async()=>{
 const engine=process.env.EVERCRAFT_QA_ENGINE||'chromium';
 const browser=await (engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM||undefined,args:['--no-sandbox']}));
 try{
 for(const [width,height] of [[320,568],[390,844],[430,932],[844,390]]){
  const context=await browser.newContext({...devices['iPhone 13'],viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await context.newPage();
  await page.route('https://evercraft.invalid/**',route=>{
   const name=new URL(route.request().url()).pathname;
   if(name==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><div class="explore-layer explore-open"><div class="explore-material"></div><section class="explore-field"><header class="explore-header"><h2>Explore</h2></header><div class="explore-options">'+baseline+'</div></section><button class="explore-exit">Explore</button></div>'});
   if(name==='/img/explore/ancient-codex-320.webp')return route.fulfill({contentType:'image/webp',body:art});
   return route.abort();
  });
  await page.goto('https://evercraft.invalid/');
  const read=()=>page.locator('.explore-destination-icon').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect(),c=getComputedStyle(n);return{width:r.width,height:r.height,top:r.top,radius:c.borderRadius,overflow:c.overflow}}));
  const before=await read();
  await page.locator('.explore-options').evaluate((n,html)=>n.insertAdjacentHTML('beforeend',html),tile(href,title,icon));
  const link=page.getByRole('link',{name:'Grimoire',exact:true});
  const img=link.locator('img');
  await img.evaluate(e=>e.decode());
  const after=await read();
  assert.equal(after.length,3);
  assert.equal(await link.getAttribute('href'),'#/collections');
  assert.equal(await img.getAttribute('alt'),'');
  for(let i=0;i<3;i++){
   assert(Math.abs(after[i].width-before[0].width)<.2,JSON.stringify({before,after}));
   assert(Math.abs(after[i].height-after[i].width)<.2,JSON.stringify(after));
   assert.equal(after[i].radius,before[0].radius);
   assert(Math.abs(after[i].top-after[0].top)<.2);
  }
  assert.equal(after[2].overflow,'hidden');
  const dims=await img.evaluate(e=>({width:e.clientWidth,height:e.clientHeight,w:e.naturalWidth,h:e.naturalHeight,fit:getComputedStyle(e).objectFit}));
  assert.equal(dims.w,320);assert.equal(dims.h,320);assert.equal(dims.fit,'cover');assert(Math.abs(dims.width-dims.height)<1);
  const b=await link.boundingBox();assert(b.x>=0&&b.x+b.width<=width&&b.y>=0&&b.y+b.height<=height);
  const children=await page.locator('.explore-options').evaluate(e=>[...e.children].map(n=>n.getBoundingClientRect()));
  assert(children.every((r,i)=>i===0||r.left>=children[i-1].right));
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+engine+'-'+width+'.png'});
  console.log(engine,width,height,'same-size square artwork, decoded, clipped, accessible label and route PASS',Math.round(after[2].width)+'px');
  await context.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
