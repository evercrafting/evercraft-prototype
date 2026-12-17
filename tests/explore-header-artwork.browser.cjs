const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const {chromium,webkit}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const engine=process.env.ENGINE==='webkit'?'webkit':'chromium';
const widths=[
  ['phone-browser',{width:320,height:668},2,false],
  ['phone-installed',{width:430,height:932},3,true],
  ['tablet-landscape',{width:1024,height:768},1,false],
  ['desktop',{width:1440,height:900},2,false],
];
(async()=>{
 const base=process.env.EVERCRAFT_ART_BASE;
 const variant=async()=>serveHomeScreen(()=>process.cwd());
 const site=base?{base,close:async()=>{}}:await variant();
 const browser=await (engine==='webkit'?webkit.launch():
   chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 const root=new URL(site.base);
 try{
  for(const [label,viewport,deviceScaleFactor,standalone] of widths){
   const ctx=await browser.newContext({viewport,deviceScaleFactor,hasTouch:viewport.width<600,
     serviceWorkers:'block',reducedMotion:'reduce'});
   if(standalone)await ctx.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
   if(!base)await useLocalLibrary(ctx,'Explore QA');
   await ctx.route(u=>u.origin!==root.origin,r=>r.abort());
   const page=await ctx.newPage();
   await page.goto(site.base+'#/new',{waitUntil:'domcontentloaded'});
   const img=page.locator('.primary-five-banner img');
   await img.waitFor();
   const shape=await img.evaluate(async im=>{
    await im.decode();
    const r=im.getBoundingClientRect(),style=getComputedStyle(im);
    const t=document.querySelector('.magic-screen #cards-title');
    return {asset:im.currentSrc,w:r.width,h:r.height,left:r.left,fit:style.objectFit,
       heading:t.textContent.trim(),font:getComputedStyle(t).fontFamily,natural:im.naturalWidth>0};
   });
   const asset=new URL(shape.asset);
   assert(asset.pathname.includes('/img/primary-3x2/'));
   assert.match(asset.pathname,/\/voyager-(888|1290|1674)\.webp$/);
   assert.equal(shape.fit,'contain');
   assert(Math.abs(shape.w/shape.h-1.5)<0.003);
   assert.equal(shape.heading,'New Releases');
   assert.match(shape.font,/Inter/i);
   assert(shape.natural&&shape.left>=-1&&shape.left+shape.w<=viewport.width+1);
   const response=await page.request.get(asset.href,{headers:{'cache-control':'no-cache'}});
   assert(response.ok());
   const expected=readFileSync(join(process.cwd(),asset.pathname.split('/').slice(-3).join('/')));
   assert.equal(createHash('sha256').update(await response.body()).digest('hex'),createHash('sha256').update(expected).digest('hex'));
   if(process.env.SHOTS)await page.screenshot({path:join(process.env.SHOTS,engine+'-'+label+'.png')});
   await page.goto(site.base+'#/home');
   await page.locator('#home-title').waitFor();
   assert.match(await page.locator('.primary-five-banner img').evaluate(async e=>{await e.decode();return e.currentSrc;}),/mountain-kingdom-(888|1290|1674)\.webp$/);
   if(!base){
    await page.getByRole('button',{name:'Explore',exact:true}).click();
    await page.getByRole('dialog',{name:'Explore',exact:true}).getByRole('link',{name:'New Releases',exact:true}).click();
   } else await page.goBack();
   await img.waitFor();
   assert.match(await img.evaluate(async e=>{await e.decode();return e.currentSrc;}),/voyager-(888|1290|1674)\.webp$/);
   console.log('PASS',engine,label,viewport.width,viewport.height,asset.pathname,shape.w+'×'+shape.h);
   await ctx.close();
  }
 }finally{await browser.close();await site.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
