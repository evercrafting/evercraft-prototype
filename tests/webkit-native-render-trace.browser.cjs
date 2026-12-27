'use strict';
// Diagnostic only. Uses the real WebKit inspector in the CI-pinned Playwright
// build. Inspector overhead is NEVER part of acceptance measurements.
const assert = require('node:assert/strict');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const os=require('node:os');
const { webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || 'playwright');
const { serveHomeScreen, useLocalLibrary } = require('./support/local-home-screen.cjs');
const { recentPrintingFeed } = require('./support/scroll-pacing-fixture.cjs');
const { summarize } = require('./support/scroll-pacing-metrics.cjs');
const { attribution, marker } = require('./support/native-timeline-attribution.cjs');
const headed = process.env.EC_QA_HEADED === '1';
const mode = headed ? 'virtual-display' : 'headless';
const pairedJump=process.env.EC_NATIVE_TRACE_JUMP_AB==='1';
const pairedHeader=process.env.EC_NATIVE_TRACE_HEADER_AB==='1';
const coldRoutes=process.env.EC_NATIVE_TRACE_COLD_ROUTES==='1';
const failureAB=process.env.EC_NATIVE_TRACE_FAILURE_AB==='1';
const directFrostAB=process.env.EC_NATIVE_TRACE_DIRECT_FROST_AB==='1';
assert(Number(pairedJump)+Number(pairedHeader)+Number(coldRoutes)+Number(failureAB)+Number(directFrostAB)<=1,'one independent paired trace mode');
const paired=pairedHeader||pairedJump;
const screenSelector = '#app > main.screen';
const log = (name, value) => console.log(name, JSON.stringify({mode, ...value}));
const round = n => Math.round(n * 100) / 100;
const area = r => r ? r.width * r.height : 0;
const selectors = ['html','body','#app',screenSelector,'#dock','#dock .cap','#dock .cap-in','.magic-preview-set-tabs','.magic-expansion-feature','.magic-expansion-card','.magic-preview-set-tab','.magic-preview-set-banner','.magic-reminder-panel','canvas','img'];
async function connect(page) {
  const implementation = page._connection?.toImpl?.(page);
  const delegate = implementation?.delegate || implementation?._delegate;
  const session = delegate?._session;
  log('EC_WEBKIT_NATIVE_TRACE_SESSION',{implementation:implementation?.constructor?.name||null,delegate:delegate?.constructor?.name||null,session:session?.constructor?.name||null});
  assert(session && typeof session.send === 'function', 'Pinned Playwright does not expose a live WebKit target session');
  await session.send('Timeline.enable');
  await session.send('LayerTree.enable').catch(error=>log('EC_WEBKIT_LAYER_ENABLE_UNAVAILABLE',{message:error.message}));
  await session.send('Timeline.setInstruments', {instruments:['Timeline']});
  return session;
}
async function layerSnapshot(session) {
  const {root} = await session.send('DOM.getDocument');
  const labels = new Map([[root.nodeId,'document']]);
  for (const selector of selectors) {
    const {nodeIds} = await session.send('DOM.querySelectorAll',{nodeId:root.nodeId,selector});
    for (const nodeId of nodeIds) if (!labels.has(nodeId)) labels.set(nodeId,selector);
  }
  const {layers} = await session.send('LayerTree.layersForNode',{nodeId:root.nodeId});
  return layers.map(l=>({id:l.layerId,node:l.nodeId,label:labels.get(l.nodeId)||'other',pseudo:l.pseudoElement||null,paint:l.paintCount,memory:l.memory,bounds:l.bounds,composited:l.compositedBounds}));
}
function summarizeTimeline(records) {
  const types = {}, examples = {}, count = {all:0};
  const walk = r => {
    if(!r?.type) return;
    count.all++;
    const d=r.data||{};
    const start=d.startTime??r.startTime, end=d.endTime??r.endTime;
    const duration=Number.isFinite(start)&&Number.isFinite(end)?Math.max(0,(end-start)*1000):null;
    const t=types[r.type]??={count:0,timed:0,totalMsInclusive:0,maxMs:0};
    t.count++;
    if(duration!==null){t.timed++;t.totalMsInclusive+=duration;t.maxMs=Math.max(t.maxMs,duration)}
    if(!examples[r.type]) examples[r.type]=Object.fromEntries(Object.entries(d).filter(([k])=>!['stackTrace','stack','callFrames'].includes(k)));
    for(const child of r.children||[])walk(child);
  };
  records.forEach(walk);
  for(const t of Object.values(types)){t.totalMsInclusive=round(t.totalMsInclusive);t.maxMs=round(t.maxMs)}
  return {events:count.all,types,examples};
}
async function trace(page,pane,route,variant){
  await page.bringToFront();
  await pane.evaluate(el=>{el.scrollTop=0});await page.waitForTimeout(260);
  const g=await pane.evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,range:el.scrollHeight-el.clientHeight,width:r.width,height:r.height}});
  assert(g.range>=25,`${route} needs comparable real scroll distance`);
  await page.mouse.move(Math.round(g.x),Math.round(g.y));
  const session=await connect(page), records=[];
  const onRecord=({record})=>records.push(record);
  session.on('Timeline.eventRecorded',onRecord);
  let before,after,raw,moved,started=false;
  try {
    before=await layerSnapshot(session).catch(error=>{log('EC_WEBKIT_LAYER_SNAPSHOT_UNAVAILABLE',{route,variant,stage:'before',message:error.message});return []});
    await session.send('Timeline.start',{maxCallStackDepth:6});started=true;
    await page.evaluate(marker=>{window.__ecTraceFrames=null;const ts=[],start=performance.now();const before=performance.now();console.timeStamp(marker);const after=performance.now();const clock={before,after};function tick(t){ts.push(t);if(performance.now()-start>=700)window.__ecTraceFrames={timestamps:ts,hidden:document.hidden,clock};else requestAnimationFrame(tick)}requestAnimationFrame(tick)},marker);
    await page.mouse.wheel(0,Math.min(320,g.range));
    await page.waitForFunction(()=>Array.isArray(window.__ecTraceFrames?.timestamps),{},{timeout:10000,polling:100});
    raw=await page.evaluate(()=>window.__ecTraceFrames);moved=await pane.evaluate(el=>el.scrollTop);
    await session.send('Timeline.stop');started=false;
    await page.waitForTimeout(100);
    after=await layerSnapshot(session).catch(error=>{log('EC_WEBKIT_LAYER_SNAPSHOT_UNAVAILABLE',{route,variant,stage:'after',message:error.message});return []});
    assert(moved>5,'real wheel did not move the measured scrollport');
    const timing=summarizeTimeline(records);
    const causeCandidates=attribution(records,raw,new URL(page.url()).origin);
    const baseline=new Map(before.map(l=>[l.id,l]));
    const retained=after.filter(l=>baseline.has(l.id)).map(l=>({...l,paints:l.paint-baseline.get(l.id).paint,area:area(l.composited)}));
    const top=retained.sort((a,b)=>b.paints*b.area-a.paints*a.area).slice(0,10);
    for(const l of top){try{l.reasons=(await session.send('LayerTree.reasonsForCompositingLayer',{layerId:l.id})).compositingReasons}catch(error){l.reasonsError=error.message}}
    log('EC_WEBKIT_NATIVE_TRACE',{route,variant,geometry:g,moved,instrumentedFrames:summarize(raw),timeline:timing,causeCandidates,layerCount:{before:before.length,after:after.length},layerMemory:{before:before.reduce((s,l)=>s+l.memory,0),after:after.reduce((s,l)=>s+l.memory,0)},created:after.filter(l=>!baseline.has(l.id)).length,removed:before.filter(l=>!after.some(a=>a.id===l.id)).length,paintedRetained:retained.filter(l=>l.paints>0).length,top,acceptance:false});
    assert(timing.events>0, 'WebKit exposed Timeline but returned no native events');
  } finally {
    if(started)await session.send('Timeline.stop').catch(()=>{});
    session.removeListener('Timeline.eventRecorded',onRecord);
    await session.send('Timeline.disable').catch(()=>{});await session.send('LayerTree.disable').catch(()=>{});
  }
}
async function settle(page){await page.evaluate(async()=>{const visible=[...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.width&&r.height&&r.bottom>0&&r.top<innerHeight+400});await Promise.race([Promise.allSettled([document.fonts?.ready,...visible.map(i=>i.decode())]),new Promise(r=>setTimeout(r,900))])})}
(async()=>{
  // Test-only premeasured geometry vs the historical observer path, with real
  // app bytes and an exact fixture script pin rather than a production flag.
  const original=fs.readFileSync('app.js');
  const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
  const hook='rail.dispatchEvent(new CustomEvent("evercraft:decklist-jump-selection",{bubbles:true,detail:{previous,active,geometry}}));';
  let patched=original;
  if(directFrostAB){
    // Diagnostic only: replace the exact primary-route scroll-dependent :has
    // selectors on the live document with material-local state. Retain the
    // existing overlay, Synergy, reduced transparency and other CSS rules.
    const source=original.toString(),marker='if(binding.header.classList.contains("scrolled")!==scrolled)binding.header.classList.toggle("scrolled",scrolled);';
    assert.equal(source.split(marker).length,2,'unique header state diagnostic marker');
    patched=Buffer.from(source.replace(marker,marker+'\n  if(window.__ecTraceDirectFrost){const material=Bt.querySelector(":scope > .primary-header-frost, :scope > .ec-fg-paint-plane");if(material)material.toggleAttribute("data-ec-qa-scrolled",scrolled);}'));
  }else if(failureAB){
    const source=original.toString(),marker='if(!url){queueDeckArtworkFallback(e);return}';
    assert.equal(source.split(marker).length,2,'unique art failure diagnostic marker');
    patched=Buffer.from(source.replace(marker,'if(!url){if(window.__ecTraceLegacyArt)Qn(e.parentElement,e.alt);else queueDeckArtworkFallback(e);return}'));
  }else if(paired){
    const source=original.toString();
    const marker=pairedHeader?'else if(current===sections[0]&&document.querySelector("#jump [data-jump]:not([data-jump=\'Tokens\'])")?.dataset.jump===qn.active){':hook;
    assert.equal(source.split(marker).length,2,'unique diagnostic marker');
    patched=Buffer.from(source.replace(marker,pairedHeader?marker.replace('else if(','else if(!window.__ecTraceLegacyHeader&&'):'if(!window.__ecTraceLegacyJump)'+hook));
  }
  const host=await serveHomeScreen(()=>process.cwd(),{transform(name,bytes){
    if(!paired&&!failureAB&&!directFrostAB)return bytes;
    if(name==='/app.js')return patched;
    if(name==='/index.html'){
      const html=bytes.toString(),old=digest(original),next=digest(patched);
      assert.equal(html.split(old).length,2,'fixture integrity pin must be exact');
      return html.replace(old,next);
    }
    return bytes;
  }});
  let browser;
  try {
    browser=await webkit.launch({headless:!headed});
    if(process.platform==='linux'){
      const launcher=fs.readFileSync(webkit.executablePath(),'utf8');
      const processes=[];
      for(const pid of fs.readdirSync('/proc').filter(x=>/^\d+$/.test(x))){try{const exe=fs.readlinkSync('/proc/'+pid+'/exe');if(/minibrowser-(?:gtk|wpe)/.test(exe))processes.push(exe.split('/').slice(-4).join('/'))}catch{}}
      log('EC_WEBKIT_HOST_BACKEND',{pinnedLauncherSelectsWPE:launcher.includes('minibrowser-wpe'),pinnedLauncherSelectsGTK:launcher.includes('minibrowser-gtk'),processes:[...new Set(processes)],dri:fs.existsSync('/dev/dri')?fs.readdirSync('/dev/dri'):[],drmDrivers:fs.existsSync('/sys/class/drm')?fs.readdirSync('/sys/class/drm').filter(n=>/^card\d+$|^renderD\d+$/.test(n)).map(n=>{try{return [n,fs.readlinkSync('/sys/class/drm/'+n+'/device/driver').split('/').pop()]}catch{return [n,null]}}):[],logicalCPUs:os.cpus().length,platform:os.platform()});
    }
    const context=await browser.newContext({...devices['Desktop Safari'],viewport:{width:390,height:650},serviceWorkers:'block',reducedMotion:'no-preference'});
    await useLocalLibrary(context,'Native renderer QA');
    const origin=new URL(host.base).origin;
    const publishers=new Set(['https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/releases.json','https://raw.githubusercontent.com/evercrafting/evercraft-prototype/product-data/products.json']);
    await context.route(u=>u.origin!==origin,r=>r.abort());
    await context.route(u=>publishers.has(u.href)||recentPrintingFeed(u),r=>r.fulfill({status:r.request().method()==='OPTIONS'?204:503,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true','vary':'Origin','access-control-allow-methods':'GET, OPTIONS','access-control-allow-headers':'cache-control, pragma','cache-control':'no-store','content-type':'application/json'},body:r.request().method()==='OPTIONS'?'':'{}'}));
    const control=await context.newPage();await control.goto('about:blank');
    await control.setContent('<style>html,body{margin:0;height:100%;overflow:hidden;background:#101010}main{height:100%;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}div{height:249px;border-bottom:1px solid #272727}</style><main>'+('<div></div>'.repeat(24))+'</main>');
    await trace(control,control.locator('main'),'native-control','original');await control.close();
    if(directFrostAB){
      // Test a distinct hypothesis from stable frost-box and material-removal
      // experiments: ancestor invalidation at the 4px state crossing. Same
      // native input, unchanged runtime paint, original/restored ABBA order.
      for(const route of ['#/home','#/decks','#/new']){
        const page=await context.newPage();
        try{
          await page.goto(host.base+route);const pane=page.locator(screenSelector);await pane.waitFor();await settle(page);
          await page.waitForTimeout(500);
          const state=async active=>page.evaluate(active=>{
            const head=document.querySelector('#app>.bar[data-shell-chrome=primary]'),material=document.querySelector('#app>.primary-header-frost');
            if(!head||!material)throw Error('actual primary material missing');
            const from=['#app:has(>.bar[data-shell-chrome=primary].scrolled)>.primary-header-frost','#app:has(>.bar[data-shell-chrome=primary].scrolled)>.ec-fg-paint-plane'];
            const normalize=s=>s.replace(/[\s"']/g,'');
            if(!window.__ecTraceFrostRules){
              const rules=[];for(const sheet of document.styleSheets){for(const rule of sheet.cssRules){if(rule.selectorText&&from.includes(normalize(rule.selectorText)))rules.push([rule,rule.selectorText]);}}
              if(rules.length!==2)throw Error('exact two original selectors required: '+rules.length);
              window.__ecTraceFrostRules=rules;
            }
            window.__ecTraceDirectFrost=active;
            for(const [rule,original] of window.__ecTraceFrostRules){const material=normalize(original).endsWith('.primary-header-frost')?'.primary-header-frost':'.ec-fg-paint-plane';rule.selectorText=active?'#app>'+material+'[data-ec-qa-scrolled]':original;}
            material.toggleAttribute('data-ec-qa-scrolled',active&&head.classList.contains('scrolled'));
            const {display,background,backdropFilter}=getComputedStyle(material);
            return {active,display,background,backdropFilter,rules:window.__ecTraceFrostRules.map(([r])=>r.selectorText)};
          },active);
          // Compare actual live fixed poses. Need same scrolled class and
          // native material, layout, pixel bytes, including restoring original.
          for(const offset of [0,5,320,0]){
            await state(false);await pane.evaluate((el,top)=>el.scrollTop=top,offset);await page.waitForFunction(top=>document.querySelector('#app>.bar').classList.contains('scrolled')===(top>4),offset);await page.waitForTimeout(250);
            const originalState=await state(false),a=await page.screenshot({animations:'disabled'}),changedState=await state(true);await page.waitForTimeout(250);
            const b=await page.screenshot({animations:'disabled'});await state(false);await page.waitForTimeout(250);const restored=await page.screenshot({animations:'disabled'});
            log('EC_WEBKIT_DIRECT_FROST_PARITY',{route,offset,originalState,changedState,identical:a.equals(b),restored:a.equals(restored),acceptance:false});
          }
          for(const [label,active] of [['original-a',false],['direct-a',true],['direct-b',true],['original-b',false]]){
            await pane.evaluate(el=>el.scrollTop=0);await page.waitForFunction(()=>!document.querySelector('#app>.bar').classList.contains('scrolled'));await state(active);
            await trace(page,pane,route,label);
            const outcome=await page.evaluate(()=>{const head=document.querySelector('#app>.bar'),material=document.querySelector('#app>.primary-header-frost');return {scrolled:head.classList.contains('scrolled'),direct:material.hasAttribute('data-ec-qa-scrolled'),display:getComputedStyle(material).display}});
            assert(outcome.scrolled&&outcome.display==='block'&&outcome.direct===active,'actual header state must agree with native input');log('EC_WEBKIT_DIRECT_FROST_STATE',{route,label,...outcome,acceptance:false});
          }
          await state(false);
        }finally{await page.close()}
      }
    }else if(failureAB){
      // New documents for each sample: the previous trace identified actual
      // asynchronous error-path replacements on the first scroll, not warm
      // geometry reads. Keep all external-art failure behavior in the fixture.
      for(const [variant,legacy] of [['cold-batch-a',false],['cold-immediate-a',true],['cold-immediate-b',true],['cold-batch-b',false]]){
        const page=await context.newPage();
        try{
          await page.addInitScript(value=>{window.__ecTraceLegacyArt=value},legacy);
          await page.goto(host.base+'#/list/gisa');const pane=page.locator(screenSelector);await pane.waitFor();await settle(page);
          const placeholders=()=>page.locator('#listmain .gc > .open .img-fallback').count();
          const before=await placeholders();await trace(page,pane,'#/list/gisa',variant);const after=await placeholders();
          log('EC_WEBKIT_ART_FAILURE_AB',{variant,before,after,acceptance:false});
        }finally{await page.close()}
      }
      // Diagnostic only: retain the same approved header frost material and
      // visual state, but avoid creating its layout box only at the threshold.
      // This is NOT an application CSS change or permission to ship this hint.
      const materialCSS='#app:has(>.bar[data-shell-chrome=primary]:not(.scrolled))>.primary-header-frost{display:block;visibility:hidden}';
      for(const [variant,stableBox] of [['material-original-a',false],['material-stable-box-a',true],['material-stable-box-b',true],['material-original-b',false]]){
        const page=await context.newPage();
        try{
          await page.goto(host.base+'#/new');const pane=page.locator(screenSelector);await pane.waitFor();await settle(page);
          if(stableBox)await page.addStyleTag({content:materialCSS});
          const frost=page.locator('#app>.primary-header-frost');
          const before=await frost.evaluate(el=>({display:getComputedStyle(el).display,visibility:getComputedStyle(el).visibility}));
          await trace(page,pane,'#/new',variant);
          const after=await frost.evaluate(el=>({display:getComputedStyle(el).display,visibility:getComputedStyle(el).visibility}));
          log('EC_WEBKIT_MATERIAL_AB',{variant,before,after,acceptance:false});
        }finally{await page.close()}
      }
      // Frozen exact-pixel comparisons of the two material states, separate
      // from live timing. No hidden dock, no removed blur/shadows or artwork.
      const originalPage=await context.newPage();await originalPage.goto(host.base+'#/new');
      await originalPage.locator(screenSelector).waitFor();await settle(originalPage);
      const markup=await originalPage.evaluate(()=>{const root=document.documentElement.cloneNode(true);for(const e of root.querySelectorAll('script,iframe,object,embed,link[rel=modulepreload],link[rel=preload][as=script]'))e.remove();for(const e of root.querySelectorAll('*'))for(const a of [...e.attributes])if(/^on/i.test(a.name))e.removeAttribute(a.name);return '<!doctype html>'+root.outerHTML});
      await originalPage.close();
      const frozenURL=new URL('__qa_native_material_parity',host.base).href,handler=r=>r.fulfill({contentType:'text/html; charset=utf-8',body:markup});
      await context.route(frozenURL,handler);
      const frozen=await context.newPage();
      try{
        await frozen.goto(frozenURL);const pane=frozen.locator(screenSelector);await pane.waitFor();await settle(frozen);await frozen.bringToFront();
        for(const top of [0,320]){
          await pane.evaluate((el,top)=>{el.scrollTop=top;document.querySelector('#app>.bar').classList.toggle('scrolled',top>4)},top);
          await frozen.waitForTimeout(260);
          const baseline=await frozen.screenshot({animations:'disabled'});
          const style=await frozen.addStyleTag({content:materialCSS});
          await frozen.waitForTimeout(260);
          const candidate=await frozen.screenshot({animations:'disabled'});
          log('EC_WEBKIT_MATERIAL_PIXEL_PARITY',{top,identical:baseline.equals(candidate),acceptance:false});
          await style.evaluate(el=>el.remove());
        }
      }finally{await frozen.close();await context.unroute(frozenURL,handler)}
    }else for(const route of (paired?['#/list/gisa']:coldRoutes?['#/new','#/decks','#/list/gisa']:['#/home','#/new','#/decks','#/cards','#/deck/gisa','#/list/gisa'])){
      const live=await context.newPage();await live.goto(host.base+route);const pane=live.locator(screenSelector);await pane.waitFor();await settle(live);
      await trace(live,pane,route,paired?(pairedHeader?'cold-preamble':'cold-premeasured'):coldRoutes?'cold-first-scroll':'live');
      if(coldRoutes){
        // Same page, same scroll geometry, no alternate runtime or styles.
        await trace(live,pane,route,'warm-repeat-a');
        await trace(live,pane,route,'warm-repeat-b');
      }
      if(paired){
        // Cold startup is a separate sample. Warm ABBA avoids attributing runner
        // settling to a controller optimization. The fixture changes only one path.
        for(const [variant,legacy] of [['warm-premeasured-a',false],['warm-legacy-a',true],['warm-legacy-b',true],['warm-premeasured-b',false]]){
          await live.evaluate(({header,value})=>{if(header)window.__ecTraceLegacyHeader=value;else window.__ecTraceLegacyJump=value},{header:pairedHeader,value:legacy});
          await trace(live,pane,route,variant);
        }
      }
      // Keep the real structure, assets and styles, but remove executable code.
      const html=await live.evaluate(()=>{const root=document.documentElement.cloneNode(true);for(const e of root.querySelectorAll('script,iframe,object,embed,link[rel=modulepreload],link[rel=preload][as=script]'))e.remove();for(const e of root.querySelectorAll('*'))for(const a of [...e.attributes])if(/^on/i.test(a.name))e.removeAttribute(a.name);return '<!doctype html>'+root.outerHTML});
      const url=new URL('__qa_native_trace_'+encodeURIComponent(route),host.base).href;
      const handler=r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html});await context.route(url,handler);
      const frozen=await context.newPage();
      try{
        await frozen.goto(url);const fp=frozen.locator(screenSelector);await fp.waitFor();await settle(frozen);
        await trace(frozen,fp,route,'frozen');
        // Destructive diagnostic controls only: never proposed for production.
        if(!coldRoutes&&(route==='#/home'||route==='#/new')){
          const css=route==='#/home'?'#dock{visibility:hidden!important}':`${screenSelector} *{box-shadow:none!important}`;
          const style=await frozen.addStyleTag({content:css});
          try{await trace(frozen,fp,route,route==='#/home'?'diagnostic-hidden-dock':'diagnostic-no-shadows')}finally{await style.evaluate(el=>el.remove())}
          await trace(frozen,fp,route,'frozen-restored');
        }
      }finally{await frozen.close();await context.unroute(url,handler);await live.close()}
    }
    await context.close();log('EC_WEBKIT_NATIVE_TRACE_DONE',{acceptance:false});
  }finally{await browser?.close();await host.close()}
})().catch(error=>{console.error('EC_WEBKIT_NATIVE_TRACE_FAILED',error);process.exitCode=1});
