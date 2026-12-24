const assert=require('node:assert/strict');
const {chromium,webkit}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const size=process.env.EVERCRAFT_TITLE_DESKTOP?{width:1440,height:900}:{width:390,height:844};
const engine=process.env.ENGINE||'chromium',base=process.env.EVERCRAFT_ART_BASE,remote=Boolean(base);
(async()=>{
 const site=remote?{base,close:async()=>{}}:await serveHomeScreen(()=>process.cwd());
 const proxy=remote&&process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY}}:{};
 const browser=await (engine==='webkit'?webkit.launch(proxy):
   chromium.launch({...proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  for(const reducedMotion of ['no-preference','reduce']){
   const ctx=await browser.newContext({viewport:size,deviceScaleFactor:2,hasTouch:true,reducedMotion,serviceWorkers:'block',ignoreHTTPSErrors:remote});
   await useLocalLibrary(ctx,'Explore motion QA');
   await ctx.addInitScript(()=>{
    Object.defineProperty(navigator,'standalone',{value:true});
    window.qaExploreTitles=[];
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(...args){
     const animation=animate.apply(this,args);
     if(this.id==='explore-title'){animation.pause();animation.currentTime=0;window.qaExploreTitles.push({element:this,animation});}
     return animation;
    };
   });
   await ctx.route('**/*',r=>new URL(r.request().url()).origin!==new URL(site.base).origin||!['GET','HEAD','OPTIONS'].includes(r.request().method())?r.abort():r.continue());
   const p=await ctx.newPage();
   await p.goto(site.base+'#/home',{waitUntil:'domcontentloaded'});
   if(remote)assert((await p.locator('meta[name="evercraft-shell-version"]').getAttribute('content')).endsWith('-explore-title1-title-delay1-illustrated1'));
   const open=p.getByRole('button',{name:'Explore',exact:true}), modal=p.getByRole('dialog',{name:'Explore'});
   const notice=p.locator('#ec-move-notice'), title=modal.getByRole('heading',{name:'Explore',exact:true});
   assert.equal(await notice.count(),0);
   await open.tap();await modal.waitFor();
   const inspect=()=>p.evaluate(()=>{
    const entry=window.qaExploreTitles.at(-1),a=entry?.animation;
    return a?{plays:window.qaExploreTitles.length,frames:a.effect.getKeyframes().map(f=>[+f.opacity,f.transform]),duration:a.effect.getTiming().duration,iterations:a.effect.getTiming().iterations,delay:a.effect.getTiming().delay,fill:a.effect.getTiming().fill,
      targets:document.querySelector('#explore-layer').getAnimations({subtree:true}).filter(x=>x.effect?.getTiming().duration===600).map(x=>x.effect.target.id)}:{plays:0};
   });
   assert.equal(await notice.count(),0);
   const expected=reducedMotion==='reduce'?0:1;
   assert.equal((await inspect()).plays,expected);
   assert.equal(await title.evaluate(e=>{const a=e.closest('.explore-header').querySelector('img');return a.complete&&a.naturalWidth>0}),true);
   if(expected){
     const first=await inspect();
     assert.equal(first.duration,600);assert.equal(first.delay,90);assert.equal(first.fill,'backwards');
     const reversal=await p.evaluate(()=>{
       const {animation,element}=window.qaExploreTitles.at(-1),exit=document.querySelector('.explore-exit');
       animation.currentTime=300;
       const before=+getComputedStyle(element).opacity;
       exit.click();exit.click();
       return {before,after:+getComputedStyle(element).opacity,plays:window.qaExploreTitles.length};
     });
     assert(reversal.before>0&&reversal.before<1);assert.equal(reversal.after,reversal.before);assert.equal(reversal.plays,1);
     await p.waitForFunction(()=>document.querySelector('#explore-layer.explore-open'));
     await p.evaluate(()=>window.qaExploreTitles.at(-1).animation.finish());
   }
   await modal.getByRole('button',{name:'Close Explore'}).tap();
   await modal.waitFor({state:'detached'});
   await open.tap();await modal.waitFor();
   assert.equal((await inspect()).plays,expected*2,'fresh openings animate, reversal never replays');
   assert.equal(await modal.locator('.explore-art').evaluate(img=>img.complete&&img.naturalWidth>0),true);
   await ctx.close();
  }
 }finally{await browser.close();await site.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
