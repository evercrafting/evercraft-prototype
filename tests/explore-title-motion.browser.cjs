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
   if(!remote)await p.evaluate(()=>{
    const n=document.createElement('aside');n.id='ec-move-notice';n.textContent='Existing move notice';document.body.append(n);
   });
   const open=p.getByRole('button',{name:'Explore',exact:true}), modal=p.getByRole('dialog',{name:'Explore'});
   const notice=p.locator('#ec-move-notice'), title=modal.getByRole('heading',{name:'Explore',exact:true});
   if(!remote||new URL(site.base).hostname==='joinevercraft.com')await notice.waitFor({state:'visible'});
   await open.tap();await modal.waitFor();
   const inspect=()=>p.evaluate(()=>{
    const entry=window.qaExploreTitles.at(-1),a=entry?.animation;
    return a?{plays:window.qaExploreTitles.length,frames:a.effect.getKeyframes().map(f=>[+f.opacity,f.transform]),duration:a.effect.getTiming().duration,iterations:a.effect.getTiming().iterations,delay:a.effect.getTiming().delay,fill:a.effect.getTiming().fill,
      targets:document.querySelector('#explore-layer').getAnimations({subtree:true}).filter(x=>x.effect?.getTiming().duration===600).map(x=>x.effect.target.id)}:{plays:0};
   });
   assert(!(await notice.isVisible()));
   if(reducedMotion==='reduce'){
    assert.equal((await inspect()).plays,0);
    assert.equal(await title.evaluate(e=>getComputedStyle(e).opacity),'1');
   }else{
    const first=await inspect();
    assert.deepEqual(first,{plays:1,frames:[[0,'translateY(7px)'],[1,'translateY(0px)']],duration:600,iterations:1,delay:90,fill:'backwards',targets:['explore-title']});
    assert(await modal.locator('.explore-art').isVisible(),'art is not delayed by title animation');
    const duringDelay=await p.evaluate(()=>{
      const {animation,element}=window.qaExploreTitles.at(-1);
      animation.currentTime=89;
      return +getComputedStyle(element).opacity;
    });
    assert.equal(duringDelay,0,'the title stays invisible until the 90ms delay ends');
    const interrupted=await p.evaluate(()=>{
     const e=window.qaExploreTitles.at(-1),exit=document.querySelector('.explore-exit');
     e.animation.pause();e.animation.currentTime=300;
     const midway=+getComputedStyle(e.element).opacity;
     exit.click();
     const closingOpacity=+getComputedStyle(e.element).opacity;
     exit.click();
     const next=window.qaExploreTitles.at(-1);
     next.animation.pause();next.animation.currentTime=0;
     return {midway,closingOpacity,plays:window.qaExploreTitles.length,initial:+getComputedStyle(next.element).opacity};
    });
    assert(interrupted.midway>0&&interrupted.midway<1);
    assert.equal(interrupted.closingOpacity,interrupted.midway,'close must not flash the title');
    assert.equal(interrupted.plays,2);assert.equal(interrupted.initial,0);
    assert.equal(await title.evaluate(e=>{
      window.qaExploreTitles.at(-1).animation.finish();
      return +getComputedStyle(e).opacity;
    }),1,'finishing keeps the unchanged resting title without animation fill');
   }
   await p.keyboard.press('Escape');await modal.waitFor({state:'detached'});
   assert(await open.evaluate(e=>document.activeElement===e));
   if(!remote||new URL(site.base).hostname==='joinevercraft.com')await notice.waitFor({state:'visible'});
   await open.press('Enter');await modal.waitFor();
   if(reducedMotion==='no-preference')assert.equal((await inspect()).plays,3);
   else assert.equal((await inspect()).plays,0);
   const select=async(name,asset)=>{
     await modal.getByRole('link',{name,exact:true}).tap();
     await modal.waitFor({state:'detached'});
     await p.locator('.primary-five-banner img[src*="'+asset+'"]').waitFor();
   };
   await select('New Releases','ancient-multiverse-gateway');await open.press('Enter');await modal.waitFor();
   await select('Commander Discovery','forgotten-realm');
   assert(await notice.count()===0||await notice.isVisible());
   console.log('PASS',engine,size.width,reducedMotion,'touch/keyboard, no modal delay/flash, both destinations and notice');
   await ctx.close();
  }
 }finally{await browser.close();await site.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
