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
  ['phone-landscape',{width:667,height:320},2,false],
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
   async function artwork(img, file, size){
    await img.waitFor();
    await img.locator('xpath=self::img[contains(@src, "'+file+'-")]').waitFor();
    const shape=await img.evaluate(async im=>{
      await im.decode();
      const r=im.getBoundingClientRect();
      return {asset:im.currentSrc,w:r.width,h:r.height,left:r.left,top:r.top,bottom:r.bottom,fit:getComputedStyle(im).objectFit};
    });
    const asset=new URL(shape.asset);
    assert.match(asset.pathname,new RegExp('/'+file+'-(888|1290|1674)\\.webp$'));
    if(file==='uncharted-seas'){assert.equal(shape.fit,'contain');assert(Math.abs(shape.w/shape.h-1.5)<.008);}
    else{assert.equal(shape.fit,'cover');const expected=viewport.width<650?Math.max(210,Math.min(360,viewport.width*.55)):Math.max(280,Math.min(360,viewport.width*.31));assert(Math.abs(shape.h-expected)<1.5);}
    assert(shape.top>=0&&shape.left>=-1&&shape.left+shape.w<=viewport.width+1);
    const response=await page.request.get(asset.href,{headers:{'cache-control':'no-cache'}});
    assert(response.ok());
    const expected=readFileSync(join(process.cwd(),asset.pathname.split('/').slice(-3).join('/')));
    assert.equal(createHash('sha256').update(await response.body()).digest('hex'),createHash('sha256').update(expected).digest('hex'));
    if(size)assert(shape.w>=size);
    return shape;
   }
   await page.goto(site.base+'#/new',{waitUntil:'domcontentloaded'});
   const banner=page.locator('.primary-five-banner img');
   await artwork(banner,'cosmic-vortex-painted');
   const open=page.getByRole('button',{name:'Explore',exact:true}), dialog=page.getByRole('dialog',{name:'Explore',exact:true});
   const notice=page.locator('#ec-move-notice');assert.equal(await notice.count(),0);
   await open.click();
   await artwork(dialog.locator('.explore-art'),'uncharted-seas',100);
   assert.equal(await notice.count(),0);
   await page.keyboard.press('Escape');
   await dialog.waitFor({state:'detached'});
   assert(await open.evaluate(el=>document.activeElement===el));
   assert.equal(await notice.count(),0);
   await page.goto(site.base+'#/home');
   await page.locator('#home-title').waitFor();
   await artwork(banner,'mountain-kingdom');
   assert.equal(await page.locator('.explore-art').count(),0);
   await open.click();
   const shape=await artwork(dialog.locator('.explore-art'),'uncharted-seas',100);
   const title=dialog.getByRole('heading',{name:'Explore',exact:true});
   assert.match(await title.evaluate(t=>getComputedStyle(t).fontFamily),/Inter/i);
   const choices=dialog.getByRole('link');
   assert.equal(await choices.count(),4);
   for(const name of ['New Releases','Commander Discovery','Grimoire','Inbox','Tools'])await dialog.getByRole('link',{name,exact:true}).locator('img').evaluate(async img=>{await img.decode();if(img.naturalWidth!==320||img.naturalHeight!==320)throw Error('Square artwork did not decode');});
   const inbox=dialog.getByRole('link',{name:'Inbox',exact:true});assert.equal(await inbox.getAttribute('href'),null);assert.equal(await inbox.getAttribute('aria-disabled'),'true');
   const preview=dialog.getByRole('link',{name:'Grimoire',exact:true});assert.equal(await preview.getAttribute('href'),null);assert.equal(await preview.getAttribute('aria-disabled'),'true');
   await preview.locator('img').evaluate(async img=>{await img.decode();if(img.naturalWidth!==320)throw Error("Grimoire artwork did not decode");});
   const exit=dialog.getByRole('button',{name:'Close Explore'});
   const exitRect=await exit.boundingBox();
   for(const choice of await choices.all()){
     const r=await choice.boundingBox();
     assert(r.y>=shape.bottom-1&&r.y+r.height<=exitRect.y+1,JSON.stringify({label,shape,r,exitRect}));
     assert(r.width>=44&&r.height>=44);
   }
   if(process.env.SHOTS)await page.screenshot({path:join(process.env.SHOTS,engine+'-'+label+'.png')});
   await exit.click();
   await dialog.waitFor({state:'detached'});
   await open.click();
   await dialog.getByRole('link',{name:'Commander Discovery',exact:true}).click();
   await dialog.waitFor({state:'detached'});
   await artwork(banner,'forgotten-realm');
   await open.click();
   await dialog.getByRole('link',{name:'New Releases',exact:true}).click();
   await dialog.waitFor({state:'detached'});
   await artwork(banner,'cosmic-vortex-painted');
   console.log('PASS',engine,label,viewport.width,viewport.height,shape.asset,shape.w+'×'+shape.h);
   await ctx.close();
  }
 }finally{await browser.close();await site.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
