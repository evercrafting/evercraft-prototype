/* Browser stress on the installed shell, with all external media faked locally. */
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
(async()=>{
 const web=process.env.EVERCRAFT_QA_ENGINE==='webkit',server=await serveHomeScreen(()=>process.cwd());
 const name=web?'iPhone 13':'Pixel 7';
 const browser=await (web?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try {
  const context=await browser.newContext({...devices[name],serviceWorkers:'block'});
  await useLocalLibrary(context,'Viewer layers fixture');
  await context.addInitScript(()=>{
   const native=Element.prototype.animate;
   Element.prototype.animate=function(frames,...args){
    const rotation=frames?.some?.(entry=>entry.rotate);
    if(rotation&&this.matches('.lb-img')&&window.viewerProbe?.phase()==='closing')window.lateLayerTurns=(window.lateLayerTurns||0)+1;
    const scheduled=native.call(this,frames,...args);
    if(window.dropViewerFinish&&this.matches('.viewer.v-dismissing .v-content,.lb.is-shared-moving .lb-img')){
      Object.defineProperty(scheduled,'onfinish',{configurable:true,get:()=>null,set:()=>{}});
    }
    if(window.holdReturn&&this.matches('.lb.is-shared-moving .lb-img,.lb.is-shared-moving .lb-bg,.viewer.lb-source-fading .v-content')){
      scheduled.pause();scheduled.currentTime=45;
    }
    return scheduled;
   };
  });
  let receive;const reverseRead=new Promise(resolve=>receive=resolve);
  let release;const reverseGate=new Promise(resolve=>release=resolve);
  await context.route(/^https?:\/\//,async route=>{
   const url=new URL(route.request().url());
   if(url.origin===new URL(server.base).origin){
    if(url.pathname!=='/app.js')return route.continue();
    const response=await route.fetch(),js=await response.text(),mark='Gn(),markLocalShell()';
    assert.equal(js.split(mark).length,2);
    return route.fulfill({response,body:js.replace(mark,"window.viewerProbe={phase:()=>W?.phase,state:()=>W,flip:Gd,close:en,open:Sa,ready:Ps,matte:setViewerAtmosphere,cache:viewerAtmosphereCache};"+mark)});
   }
   if(url.hostname==='cards.scryfall.io'){
    if(url.pathname==='/test-reverse.webp'){receive();await reverseGate;return route.fulfill({path:'img/ghoulcaller-gisa.webp',contentType:'image/webp'});}
    return route.fulfill({path:'img/sol-ring.webp',contentType:'image/webp'});
   }
   return route.abort();
  });
  const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(35000);
  const shot=async suffix=>{if(process.env.EVERCRAFT_LAYER_SHOTS)await p.screenshot({path:process.env.EVERCRAFT_LAYER_SHOTS+'-'+(web?'ios':'android')+'-'+suffix+'.png'});};
  await p.goto(server.base+'#/list/gisa',{waitUntil:'domcontentloaded'});
  const tile=p.getByRole('button',{name:/^Sol Ring.*open card detail/i});
  const display=p.locator('.viewer .slot:not(.side) .slide .hi.on').first();
  await tile.scrollIntoViewIfNeeded();
  const original=await p.locator('#listmain').evaluate(list=>{window.qaList=list;return list.scrollTop;});
  await tile.evaluate(el=>el.click());
  await display.waitFor();
  if(process.env.EVERCRAFT_LAYER_TRACE)console.log('ordinary fixture mounted');
  await display.evaluate(el=>viewerProbe.open(el));
  await p.waitForFunction(()=>viewerProbe.phase()==='open');
  if(process.env.EVERCRAFT_LAYER_TRACE)console.log('enlarged fixture mounted');
  const matte=p.locator(".lb .lb-bg"),texture=matte.locator("canvas");
  assert.equal(await texture.count(),1);
  assert.deepEqual(await texture.evaluate(node=>[node.hidden,node.width,node.height,getComputedStyle(node).filter]),[false,36,48,"none"]);
  const source=await texture.evaluate(node=>new URL(node.__artSource,location.href).href);
  assert.equal(source,await p.locator(".lb-img").first().evaluate(img=>img.currentSrc),"raster matches exact committed foreground");
  assert.equal(await p.locator(".lb-img").first().evaluate(img=>getComputedStyle(img).filter),"none");
  const declaration=await matte.evaluate(node=>getComputedStyle(node).backgroundColor);
  assert.equal(declaration,"rgb(20, 20, 20)");
  await p.evaluate(()=>{
   const node=document.querySelector(".lb-bg"),image=document.querySelector(".lb-img");
   for(let i=0;i<24;i++)viewerProbe.matte(node,"synthetic-"+i,image);
   viewerProbe.matte(node,"missing-card-art",null);
  });
  assert.equal(await texture.evaluate(node=>node.hidden),true,"failed new art uses neutral fallback, not previous pixels");
  assert.equal(await p.evaluate(()=>viewerProbe.cache.size),12);
  await p.evaluate(()=>viewerProbe.matte(document.querySelector(".lb-bg"),viewerProbe.state().lo,document.querySelector(".lb-img")));
  await p.evaluate(()=>{
   const view=viewerProbe.state();
   view.printing={...(view.printing||{}),layout:'modal_dfc',reverse:{large:'https://cards.scryfall.io/test-reverse.webp'}};
   void viewerProbe.flip();
  });
  await Promise.race([reverseRead,new Promise((_,reject)=>setTimeout(()=>reject(Error('The delayed reverse fixture was not requested')),18000))]);
  await p.evaluate(()=>{window.holdReturn=true;viewerProbe.close();});
  await p.waitForFunction(()=>viewerProbe.phase()==='closing');
  const frozen=await p.locator('.lb-img').first().evaluate(img=>img.currentSrc);
  release();
  await p.waitForFunction(()=>viewerProbe.ready('https://cards.scryfall.io/test-reverse.webp'));
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await p.evaluate(()=>window.lateLayerTurns||0),0,'decoded DFC reverse must not rotate an image already closing');
  assert.equal(await p.locator('.lb-img').first().evaluate(img=>img.currentSrc),frozen);
  assert.equal(await texture.evaluate(node=>new URL(node.__artSource,location.href).href),frozen,
    'a late decode during close cannot paint an obsolete backdrop');
  await shot('shared-return');
  await p.evaluate(()=>{
    window.returningBitmap=document.querySelector('.lb-img');
    const back=history.back.bind(history);
    history.back=()=>{window.resumeSharedHistory=()=>{history.back=back;back();};};
    window.holdReturn=false;
    for(const animation of document.getAnimations())if(animation.playState==='paused')animation.play();
  });
  await p.waitForFunction(()=>window.resumeSharedHistory);
  assert.equal(await p.locator('.lb').count(),0,'enlarged portal must be retired before async Back');
  assert(await display.evaluate(img=>img===window.returningBitmap),'the same decoded bitmap is handed back to the regular slot');
  await p.evaluate(()=>window.resumeSharedHistory());
  await p.waitForFunction(()=>!viewerProbe.phase());
  await p.locator('.viewer .v-close').evaluate(el=>el.click());
  await p.locator('.viewer.v-dismissing').waitFor({state:'attached'});
  if(process.env.EVERCRAFT_LAYER_SHOTS)await shot('regular-exit');
  await p.waitForFunction(()=>!document.querySelector('.viewer')&&!location.hash.includes('/c/'));
  if(process.env.EVERCRAFT_LAYER_TRACE)console.log('no obsolete reverse commits; starting repetitions');
  const opt=Number(process.env.EVERCRAFT_LAYER_CYCLES||100);
  const result=await p.evaluate(async ({opt,original})=>{
   const gap=[],violations=[];
   let track=false,count=0,previous=0,step='init',generation=0;
   function monitor(ts){
    if(track){
     if(previous)gap.push(ts-previous);previous=ts;
     const viewer=document.querySelector('.viewer'),light=document.querySelector('.lb');
     if(document.querySelectorAll('.viewer').length>1||document.querySelectorAll('.lb').length>1)
      violations.push([generation,step,'duplicate portal']);
     if(light){
      const canvas=light.querySelectorAll('.lb-bg canvas');
      if(canvas.length!==1||canvas[0].width!==36||canvas[0].height!==48)violations.push([generation,step,'duplicate or oversized paint layer']);
      const phase=viewerProbe.phase();
      if((phase==='entering'||phase==='closing')&&light.querySelectorAll('.lb-stage img').length!==1)
       violations.push([generation,step,'duplicate transition bitmap']);
      if(viewer&&!viewer.hasAttribute('data-artwork-frozen')&&phase!=='leaving')
       violations.push([generation,step,'outgoing viewer can still change the bitmap']);
     }
    }
    if(count<opt)requestAnimationFrame(monitor);
   }
   // Poll on rendered frames, not fake timers.
   requestAnimationFrame(monitor);
   const tick=()=>new Promise(resolve=>setTimeout(resolve,16));
   const idle=[];let idleAt,measuringIdle=true;
   const baseline=t=>{if(!measuringIdle)return;if(idleAt)idle.push(t-idleAt);idleAt=t;if(idle.length<24)requestAnimationFrame(baseline);};
   requestAnimationFrame(baseline);
   // Measure real frames as the browser emits them. Poll readiness separately
   // so headless RAF throttling is not built into the gesture cadence.
   await new Promise(resolve=>setTimeout(resolve,380));measuringIdle=false;
   const until=async(test,label)=>{const deadline=performance.now()+6000;while(!test()){if(performance.now()>deadline)throw Error(label+' '+generation+' '+step+' '+location.hash+' '+JSON.stringify({class:document.querySelector('.viewer')?.className,inert:document.querySelector('.viewer')?.inert,phase:viewerProbe.phase(),effects:document.querySelector('.v-content')?.getAnimations().map(a=>[a.playState,a.currentTime])}));await tick();}};
   const touch=(node,points,complete=true)=>{
    const fire=(kind,xy)=>{
     const point={clientX:xy[0],clientY:xy[1],identifier:1};
     const event=new Event(kind,{bubbles:true,cancelable:true});
     Object.defineProperties(event,{touches:{value:/end|cancel/.test(kind)?[]:[point]},changedTouches:{value:[point]}});
     node.dispatchEvent(event);
    };
    fire('touchstart',points[0]);for(const pos of points.slice(1))fire('touchmove',pos);
    fire(complete?'touchend':'touchcancel',points.at(-1));
   };
   const pick=()=>document.querySelector('#g-sol-ring button.open');
   const center=()=>document.querySelector('.viewer .slot:not(.side) .hi.on');
   const open=()=>{const el=pick();if(!el)throw Error('missing source tile');el.click();};
   for(generation=0;generation<opt;generation++){
    window.dropViewerFinish=generation%10===7;
    track=true;previous=0;step='ordinary entry';open();
    await until(()=>center()?.complete&&center().naturalWidth,'viewer entry');
    const selected=center().currentSrc;step='enlargement';viewerProbe.open(center());
    await until(()=>document.querySelector('.lb-img')?.naturalWidth,'enlargement');
    if(generation%4===0){await tick();viewerProbe.close();} // interrupt entry
    else{
     await until(()=>viewerProbe.phase()==='open','enlargement settles');
     if(generation%4===1)history.back();
     else document.querySelector('.lb-x').click();
    }
    step='shared return';await until(()=>!viewerProbe.phase()&&center(),'shared return');
    if(center().currentSrc!==selected)violations.push([generation,step,'wrong printing']);
    step='ordinary exit';
    const grip=document.querySelector('.viewer .card-viewer-grip'),r=grip.getBoundingClientRect();
    if(generation%3===0){
     touch(grip,[[r.x+30,r.y+7],[r.x+75,r.y+48]],false);await tick(); // diagonal cancellation
     touch(grip,[[r.x+30,r.y+7],[r.x+29,r.y+44],[r.x+31,r.y+160]]);
    }else document.querySelector('.viewer .v-close').click();
    await until(()=>!document.querySelector('.viewer')&&!location.hash.includes('/c/'),'ordinary exit');
    if(document.querySelector('#listmain')!==window.qaList||Math.abs(window.qaList.scrollTop-original)>1)
     violations.push([generation,step,'deck rebuilt or scroll changed']);
    if(document.querySelector('.lb-shared-source-hidden,.viewer[data-artwork-frozen],.lb-img'))
     violations.push([generation,step,'retired layer survived']);
    count++;track=false;await tick();
   }
   gap.sort((a,b)=>a-b);idle.sort((a,b)=>a-b);
   return {count,violations,samples:gap.length,idleRef:idle[Math.floor(idle.length/2)]??null,median:gap[Math.floor(gap.length/2)],p95:gap[Math.floor(gap.length*.95)]};
  },{opt,original});
  assert.equal(result.count,opt);
  assert.deepEqual(result.violations,[]);
  assert.deepEqual(errors,[]);
  console.log(name,JSON.stringify(result));
 }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
