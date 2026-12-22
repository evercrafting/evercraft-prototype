const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
const id=require('../feed5.json').previews.find(row=>row.card.n==='Goramou the Coral-Taken').id;
(async()=>{
  const host=await serveHomeScreen(()=>process.env.EVERCRAFT_QA_ROOT||process.cwd(),{transform:(name,bytes)=>name==='/index.html'?
    bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,''):bytes});
  const origin=new URL(host.base).origin;
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
  const decoded='img/sol-ring.webp';
  try{
    const ctx=await browser.newContext({...devices['iPhone 13'],viewport:{width:480,height:910},deviceScaleFactor:3,serviceWorkers:'block',reducedMotion:'no-preference'});
    await useLocalLibrary(ctx,'Preview handoff QA');
    await ctx.addInitScript(()=>{
      window.__EC5_INSTALLED_LOCAL_SHELL=true;
      window.warmArt=[];
      const decode=HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode=function(){
        const detached=!this.isConnected;
        return decode.call(this).then(result=>{
          if(detached&&this.currentSrc.includes('/img/primary-3x2/'))window.warmArt.push(this.currentSrc.split('/').pop());
          return result;
        });
      };
      const animate=Element.prototype.animate;
      Element.prototype.animate=function(keyframes,...options){
        const animation=animate.call(this,keyframes,...options);
        if(window.holdCardMotion&&this.matches('.lb.is-shared-moving :is(.lb-img,.lb-bg,.lb-x,.lb-flip,.card-viewer-grip)')){
          animation.pause();
          animation.currentTime=75;
        }
        return animation;
      };
    });
    await ctx.route(url=>url.origin!==origin,r=>new URL(r.request().url()).hostname==='cards.scryfall.io'?
      r.fulfill({path:decoded,contentType:'image/webp'}):r.abort());
    const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(17000);
    await page.clock.setFixedTime(new Date('2026-12-14T06:00:00Z'));
    await page.goto(host.base+'#/new/previews?release='+encodeURIComponent(id));
    const tile=page.locator("[data-release-id='"+id+"'] .frow").first();
    await tile.tap();
    const detail=page.locator('.cdsheet');
    const artwork=detail.getByRole('button',{name:'View full screen'});
    await artwork.waitFor();
    const held=()=>page.evaluate(()=>{window.holdCardMotion=true;});
    const advance=()=>page.evaluate(()=>{
      window.holdCardMotion=false;
      document.querySelector('.lb').getAnimations({subtree:true}).filter(a=>a.playState==='paused').forEach(a=>a.play());
    });
    const moving=page.locator('.lb.is-shared-moving');
    const checkMatte=()=>moving.locator('.lb-bg').evaluate(el=>[getComputedStyle(el).opacity,getComputedStyle(el).backgroundColor]);
    for(let i=0;i<3;i++){
      await held();await artwork.tap();
      await moving.waitFor();
      assert.deepEqual(await checkMatte(),['1','rgb(16, 16, 16)'],'live details must not paint through the opening card');
      await advance();await moving.waitFor({state:'detached'});
      const original=await page.locator('.lb-img').first().evaluate(e=>e.currentSrc);
      assert(original&&await page.locator('.lb-img').first().evaluate(e=>e.complete&&e.naturalWidth>0));
      if(i===0){
        await page.locator('.lb').evaluate(el=>{
          const emit=(kind,id,x,y)=>el.dispatchEvent(new PointerEvent(kind,{
            pointerId:id,pointerType:'touch',clientX:x,clientY:y,bubbles:true
          }));
          emit('pointerdown',11,160,400);emit('pointerdown',12,300,400);
          emit('pointermove',11,110,415);emit('pointermove',12,350,425);
          window.finishZoomFixture=()=>{emit('pointerup',12,350,425);emit('pointerup',11,110,415);};
        });
        await page.waitForFunction(()=>Number(document.querySelector('.lb')?.dataset.zoom)>1);
        assert.equal(await page.locator('.lb-bg').evaluate(e=>getComputedStyle(e).opacity),'1');
        await page.evaluate(()=>window.finishZoomFixture());
      }
      await held();await page.getByRole('button',{name:'Close enlarged card'}).tap();
      await moving.waitFor();
      assert.deepEqual(await checkMatte(),['1','rgb(16, 16, 16)'],'live details must not paint through the closing card');
      await advance();await page.locator('.lb').waitFor({state:'detached'});await artwork.waitFor();
    }
    await detail.getByRole('button',{name:'Close card detail'}).tap();
    await page.waitForFunction(()=>new Set(window.warmArt).size>=4);
    for(const [route,slug] of Object.entries({home:'mountain-kingdom',decks:'golden-athenaeum',cards:'forgotten-realm',tools:'eternal-forge'})){
      await page.evaluate(route=>{location.hash='#/'+route;},route);
      const image=page.locator('.primary-five-banner img');
      await page.waitForFunction(slug=>document.querySelector('.primary-five-banner img')?.currentSrc.includes(slug),slug);
      const leaf=await image.evaluate(e=>e.currentSrc.split('/').pop());
      assert(await page.evaluate(leaf=>window.warmArt.includes(leaf),leaf),'warmup decoded the exact responsive candidate before route: '+leaf);
      assert(await image.evaluate(async e=>{await e.decode();return e.naturalWidth>0}));
    }
    assert.deepEqual(errors,[]);
    console.log((wk?'WebKit':'Chromium')+': Goramou preview 3× held entry/return matte, decoded artwork and detail preserved; 4 exact responsive banners warmed PASS');
  }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
