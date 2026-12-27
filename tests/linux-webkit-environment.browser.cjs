/* Bounded, read-only Linux renderer attribution, NOT release acceptance.
 * Run from the exact verified Pages checkout with this draft's pinned helpers.
 * No network access outside loopback; no driver installs, app CSS, thresholds,
 * or production data changes. Same host, separate WPE/GTK and ABBA passes. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const gpu=require('./support/linux-gpu-qualification.cjs');
const requireGpu=process.env.EC_QA_REQUIRE_GPU==='1';
const compareSoftwareWorkers=process.env.EC_QA_SOFTWARE_THREADS==='1';
function experimentArms(softwareWorkers){return softwareWorkers?['software-default','software-two-workers','software-two-workers','software-default']:['default','forced-software','forced-software','default']}
function experimentEnv(base,arm,softwareWorkers,gpuRequired){
 const env={...base};
 assert(!(softwareWorkers&&gpuRequired),'software worker experiment cannot certify GPU');
 if(softwareWorkers){assert(['software-default','software-two-workers'].includes(arm),'unknown software arm');delete env.LP_NUM_THREADS;env.LIBGL_ALWAYS_SOFTWARE='1';if(arm==='software-two-workers')env.LP_NUM_THREADS='2';}
 else {if(gpuRequired)delete env.LIBGL_ALWAYS_SOFTWARE;if(arm==='forced-software')env.LIBGL_ALWAYS_SOFTWARE='1';}
 return env;
}
const isSoftwareWorker=name=>/^llvmpipe-\d+$/.test((name||'').trim());
const read=p=>{try{return fs.readFileSync(p,'utf8')}catch{return null}};
const entries=p=>{try{return fs.readdirSync(p)}catch{return []}};
const link=p=>{try{return fs.readlinkSync(p)}catch{return null}};
const numericFields=s=>Object.fromEntries((s||'').split('\n').map(line=>line.trim().split(/\s+/)).filter(a=>a.length===2&&/^\d+$/.test(a[1])).map(([k,v])=>[k,Number(v)]));
const pressure=s=>{const m=(s||'').match(/^some .*\btotal=(\d+)/m);return m?Number(m[1]):null};
function mapDrivers(s){
 return [...new Set((s||'').split('\n').map(l=>l.match(/\s(\/[^\n]+?)(?: \(deleted\))?$/)?.[1]).filter(Boolean).map(p=>path.basename(p)).filter(n=>/^(?:swrast|kms_swrast|virtio_gpu|iris|crocus|radeonsi|nouveau|zink|d3d12|libgallium|libLLVM|libEGL_mesa|libGLX_mesa|libvulkan_lvp|libvulkan_virtio|libGLES|libgbm|libvulkan|libnvidia)/i.test(n)))].sort();
}
function parseStat(s){
 if(!s||s.lastIndexOf(')')<0)return null;
 const cols=s.slice(s.lastIndexOf(')')+2).split(/\s+/);
 const user=Number(cols[11]),system=Number(cols[12]),threads=Number(cols[17]);
 return [user,system,threads].every(Number.isFinite)?{userTicks:user,systemTicks:system,threads}:null;
}
function observeProcesses(){
 const rows=[];
 for(const id of entries('/proc').filter(n=>/^\d+$/.test(n))){
  const root='/proc/'+id,comm=(read(root+'/comm')||'').trim();
  if(!/^(MiniBrowser|WebKit|WPEWebProcess|WPENetworkProcess|WPEGPUProcess)/i.test(comm))continue;
  const exe=link(root+'/exe'),maps=read(root+'/maps'),fdDir=root+'/fd';
  let fds=null;try{fds=fs.readdirSync(fdDir).map(fd=>link(fdDir+'/'+fd)).filter(x=>x&&/^\/dev\/dri\/(?:card|renderD)\d+$/.test(x))}catch{}
  const stat=parseStat(read(root+'/stat'));
  const workerNames=compareSoftwareWorkers?entries(root+'/task').map(id=>read(root+'/task/'+id+'/comm')):[];
  const softwareWorkers=compareSoftwareWorkers?(workerNames.length&&workerNames.every(n=>n!==null)?workerNames.filter(isSoftwareWorker).length:null):null;
  const sched=read(root+'/schedstat')?.trim().split(/\s+/).map(Number);
  rows.push({...(requireGpu?{owned:gpu.isDescendant(id),renderActivity:gpu.isDescendant(id)?gpu.processRenderActivity(id):null}:{}),...(compareSoftwareWorkers?{owned:gpu.isDescendant(id),softwareWorkers}:{}),id:Number(id),comm,backend:exe?.includes('minibrowser-wpe')?'WPE':exe?.includes('minibrowser-gtk')?'GTK':null,mapsReadable:maps!==null,driverMaps:mapDrivers(maps),drmFds:fds===null?null:[...new Set(fds)].sort(),stat,schedWaitNs:sched?.length>=3&&Number.isFinite(sched[1])?sched[1]:null});
 }
 return rows;
}
function hostSnapshot(){
 const cg=read('/proc/self/cgroup')?.split('\n').find(l=>l.startsWith('0::'))?.slice(3);
 // Container mounts sometimes expose the process cgroup at the root itself.
 const candidates=[cg&&path.join('/sys/fs/cgroup',cg),'/sys/fs/cgroup'].filter(Boolean);
 const cgroup=candidates.find(p=>read(p+'/cpu.stat')!==null);
 return {atMs:Date.now(),cpu:read('/proc/stat')?.split('\n')[0]?.trim().split(/\s+/).slice(1).map(Number)||null,pressureUs:pressure(read('/proc/pressure/cpu')),cpuMax:cgroup?read(cgroup+'/cpu.max')?.trim()||null:null,cgroup:cgroup?numericFields(read(cgroup+'/cpu.stat')):null,processes:observeProcesses()};
}
function difference(a,b){
 const before=new Map(a.processes.map(p=>[p.id,p]));
 const processes=b.processes.map(p=>{const old=before.get(p.id);return {...(compareSoftwareWorkers?{owned:p.owned,softwareWorkers:p.softwareWorkers}:{}),comm:p.comm,backend:p.backend,driverMaps:p.driverMaps,mapsReadable:p.mapsReadable,drmFds:p.drmFds,threads:p.stat?.threads??null,cpuTicks:old?.stat&&p.stat?p.stat.userTicks+p.stat.systemTicks-old.stat.userTicks-old.stat.systemTicks:null,schedWaitNs:old?.schedWaitNs!=null&&p.schedWaitNs!=null?p.schedWaitNs-old.schedWaitNs:null};});
 const delta=(k)=>a.cgroup?.[k]!=null&&b.cgroup?.[k]!=null?b.cgroup[k]-a.cgroup[k]:null;
 return {elapsedMs:b.atMs-a.atMs,pressureUs:a.pressureUs!=null&&b.pressureUs!=null?b.pressureUs-a.pressureUs:null,hostStealTicks:a.cpu?.length>7&&b.cpu?.length>7?b.cpu[7]-a.cpu[7]:null,cpuQuota:b.cpuMax,cgroupUsageUs:delta('usage_usec'),cgroupThrottledUs:delta('throttled_usec'),cgroupThrottleCount:delta('nr_throttled'),processes};
}
const geometryEqual=(a,b)=>['range','left','top','width','height','scrollWidth'].every(k=>Number.isFinite(a[k])&&Number.isFinite(b[k])&&Math.abs(a[k]-b[k])<=1);
function nativeInputVerdict(timing,moved){return {...timing,valid:timing.valid&&Number.isFinite(moved)&&moved>5,inputValid:Number.isFinite(moved)&&moved>5}}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function rasterDiff(a,b){
 if(a.width!==b.width||a.height!==b.height||a.data.length!==b.data.length)return {comparable:false,changed:null,maxDelta:null};
 let changed=0,maxDelta=0;for(let i=0;i<a.data.length;i+=4){let d=0;for(let c=0;c<4;c++)d=Math.max(d,Math.abs(a.data[i+c]-b.data[i+c]));if(d)changed++;maxDelta=Math.max(maxDelta,d)}
 return {comparable:true,changed,maxDelta};
}
module.exports={parseStat,mapDrivers,pressure,numericFields,geometryEqual,rasterDiff,difference,nativeInputVerdict,experimentArms,experimentEnv,isSoftwareWorker};

function gpuPreflight(){
 assert.equal(process.platform,'linux');
 const receipt=gpu.qualifyNative(path.join(__dirname,'support/linux-egl-probe.py'));
 console.log('EC_LINUX_GPU_PREFLIGHT',JSON.stringify({...receipt,diagnosticOnly:true,strictAcceptance:false}));
 assert(receipt.qualified,'GPU comparison unqualified: '+receipt.reasons.join(', '));
 return receipt;
}
async function run(){
 assert.equal(process.platform,'linux');
 assert(!(compareSoftwareWorkers&&requireGpu),'software thread experiment is not GPU certification');
 const gpuReceipt=requireGpu?gpuPreflight():null;
 const pw=process.env.EVERCRAFT_PLAYWRIGHT||'playwright';
 const {webkit,devices}=require(pw);
 const {PNG}=require('node:module').createRequire(require.resolve(pw))('playwright-core/lib/utilsBundle');
 const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
 const {recentPrintingFeed}=require('./support/scroll-pacing-fixture.cjs');
 const {summarize,calibrate,evaluate}=require('./support/scroll-pacing-metrics.cjs');
 const expected=process.env.EC_LIVE_BASELINE_SHA;
 assert(/^[0-9a-f]{40}$/.test(expected||''),'exact verified baseline required');
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),expected,'wrong app source baseline');
 const headed=process.env.EC_QA_HEADED==='1',mode=headed?(requireGpu?'GTK-headed-display':'GTK-virtual-display'):'WPE-headless';
 const log=(name,data)=>console.log(name,JSON.stringify({mode,baseline:expected,diagnosticOnly:true,...(compareSoftwareWorkers?{experiment:'software-worker-abba'}:{}),...data}));
 const host=await serveHomeScreen(()=>process.cwd());
 const origin=new URL(host.base).origin, width=390,height=650, selector='#app > main.screen';
 const routes=['#/home','#/decks','#/new'];
 const frozen=new Map(), references=new Map(), results=[];
 let activeArm=null;
 const controlHtml='<style>html,body{margin:0;height:100%;overflow:hidden;background:#101010}main{height:100%;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}div{height:249px;border-bottom:1px solid #272727}</style><main>'+('<div></div>'.repeat(24))+'</main>';
 const geom=pane=>pane.evaluate(el=>{const r=el.getBoundingClientRect();return {range:el.scrollHeight-el.clientHeight,left:r.left,top:r.top,width:r.width,height:r.height,scrollWidth:el.scrollWidth}});
 async function settle(page,pane){await pane.evaluate(el=>el.scrollTop=0);await page.waitForTimeout(260)}
 async function idle(page){return summarize(await page.evaluate(()=>new Promise(resolve=>{const ts=[],start=performance.now();let hidden=document.hidden;function tick(t){ts.push(t);hidden||=document.hidden;if(performance.now()-start>=700)resolve({timestamps:ts,hidden});else requestAnimationFrame(tick)}requestAnimationFrame(tick)})))}
 async function sample(page,pane){
  await page.bringToFront();await settle(page,pane);const geometry=await geom(pane);assert(geometry.range>=320,'insufficient native scroll range');
  const x=Math.round(geometry.left+geometry.width/2),y=Math.round(geometry.top+geometry.height/2);
  await page.mouse.move(x,y);
  const hit=await pane.evaluate((el,[x,y])=>{const n=document.elementFromPoint(x,y);return {visible:!document.hidden,focused:document.hasFocus(),withinScrollport:!!n&&el.contains(n),tag:n?.tagName||null,id:n?.id||null,classes:typeof n?.className==='string'?n.className.slice(0,140):null,scrollTop:el.scrollTop}},[x,y]);
  const a=hostSnapshot();
  await page.evaluate(()=>{window.__ecLinuxFrames=null;const ts=[],start=performance.now();let hidden=document.hidden;function tick(t){ts.push(t);hidden||=document.hidden;if(performance.now()-start>=700)window.__ecLinuxFrames={timestamps:ts,hidden};else requestAnimationFrame(tick)}requestAnimationFrame(tick)});
  await page.mouse.wheel(0,320);await page.waitForFunction(()=>Array.isArray(window.__ecLinuxFrames?.timestamps),{},{timeout:10000,polling:100});
  const raw=await page.evaluate(()=>window.__ecLinuxFrames);const b=hostSnapshot();
  const moved=await pane.evaluate(el=>el.scrollTop);
  // Keep invalid input observations, explicitly invalid; do not stop the
  // other disjoint diagnostic workloads or claim a nonmoving run is green.
  return {...nativeInputVerdict(summarize(raw),moved),geometry,moved,hit,host:difference(a,b),...(gpuReceipt?{gpuEvidence:gpu.browserContrast(a.processes,b.processes,gpuReceipt.trustedDevices,activeArm)}:{})};
 }
 async function images(page){await page.evaluate(async()=>{const visible=[...document.images].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&r.bottom>0&&r.top<innerHeight+400});await Promise.race([Promise.allSettled([document.fonts?.ready,...visible.map(i=>i.decode())]),new Promise(r=>setTimeout(r,900))])})}
 async function raster(page,pane,y){await pane.evaluate((el,y)=>el.scrollTop=y,y);await page.waitForTimeout(200);assert.equal(await pane.evaluate(el=>el.scrollTop),y,'raster scroll placement');return PNG.sync.read(await page.screenshot({animations:'disabled',caret:'hide'}))}
 async function contextFor(browser){
  const ctx=await browser.newContext({...devices['Desktop Safari'],viewport:{width,height},serviceWorkers:'block',reducedMotion:'no-preference'});
  await useLocalLibrary(ctx,'Linux compositor QA');
  await ctx.route(u=>u.origin!==origin,r=>r.abort());
  const publishers=new Set(['https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/releases.json','https://raw.githubusercontent.com/evercrafting/evercraft-prototype/product-data/products.json']);
  await ctx.route(u=>publishers.has(u.href)||recentPrintingFeed(u),r=>r.fulfill({status:r.request().method()==='OPTIONS'?204:503,headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true','vary':'Origin','access-control-allow-methods':'GET, OPTIONS','access-control-allow-headers':'cache-control, pragma','cache-control':'no-store','content-type':'application/json'},body:r.request().method()==='OPTIONS'?'':'{}'}));
  return ctx;
 }
 log('EC_LINUX_HOST',{cpuCount:os.cpus().length,availableParallelism:os.availableParallelism(),release:os.release(),arch:os.arch(),drm:entries('/dev/dri'),drivers:entries('/sys/class/drm').filter(n=>/^(card|renderD)\d+$/.test(n)).map(n=>({node:n,driver:link('/sys/class/drm/'+n+'/device/driver')?.split('/').pop()||null})),initial:hostSnapshot(),launcher:read(webkit.executablePath())?.includes('minibrowser-wpe')||false,defaultSoftwareEnv:process.env.LIBGL_ALWAYS_SOFTWARE||null});
 try{
  for(const [idx,arm] of experimentArms(compareSoftwareWorkers).entries()){
   activeArm=arm;
   const env=experimentEnv(process.env,arm,compareSoftwareWorkers,requireGpu);
   const browser=await webkit.launch({headless:!headed,env});let ctx;
   try{
    ctx=await contextFor(browser);
    // Match the already proven strict fixture's WPE window lifecycle:
    // keep a live page present while the separate calibration page closes.
    const live=await ctx.newPage();
    const control=await ctx.newPage();await control.goto('about:blank');await control.bringToFront();await control.waitForTimeout(250);
    const calm=await idle(control);await control.setContent(controlHtml);
    const moves=[await sample(control,control.locator('main')),await sample(control,control.locator('main'))];
    assert(moves.every(r=>r.inputValid),'native calibration wheels must actually move');
    const calibration=calibrate(calm,moves);
    // JS WebGL label is only a secondary observation; not proof of native compositor choice.
    const webgl=await control.evaluate(()=>{const c=document.createElement('canvas'),g=c.getContext('webgl');if(!g)return null;const e=g.getExtension('WEBGL_debug_renderer_info');const out={renderer:g.getParameter(e?.UNMASKED_RENDERER_WEBGL||g.RENDERER),vendor:g.getParameter(e?.UNMASKED_VENDOR_WEBGL||g.VENDOR)};g.getExtension('WEBGL_lose_context')?.loseContext();return out});
    log('EC_LINUX_CONTROL',{trial:idx+1,arm,calibration,idle:calm,moves,webgl,processes:observeProcesses()});await control.close();
    const routeOrder=idx===1||idx===3?[...routes].reverse():routes;
    for(const route of routeOrder){
      await live.goto(host.base+route);await live.bringToFront();const p=live.locator(selector);await p.waitFor();await live.waitForTimeout(150);await images(live);
      const row=await sample(live,p);log('EC_LINUX_SAMPLE',{trial:idx+1,arm,route,kind:'live',...row,...evaluate(row,calibration),...(!row.inputValid?{verdict:'invalid-no-native-wheel'}:{})});
      if(!frozen.has(route)){
       await settle(live,p);const html=await live.evaluate(()=>{const root=document.documentElement.cloneNode(true);for(const e of root.querySelectorAll('script,iframe,object,embed,link[rel=modulepreload],link[rel=preload][as=script],meta[http-equiv=refresh]'))e.remove();for(const e of root.querySelectorAll('*'))for(const a of [...e.attributes])if(/^on/i.test(a.name))e.removeAttribute(a.name);return '<!doctype html>'+root.outerHTML});
       frozen.set(route,{html,digest:sha(html),geometry:await geom(p)});
      }
      const fixture=frozen.get(route), url=new URL('__qa_linux_render_'+routes.indexOf(route),host.base).href;
      const handler=r=>r.fulfill({contentType:'text/html; charset=utf-8',body:fixture.html});await ctx.route(url,handler);
      const page=await ctx.newPage();try{
       await page.goto(url);await page.bringToFront();const pane=page.locator(selector);await pane.waitFor();await images(page);
       assert.equal(await page.locator('script,iframe,object,embed').count(),0,'frozen fixture must have no scripts or embedded documents');
       const still=await sample(page,pane);const start=await raster(page,pane,0),scrolled=await raster(page,pane,320);
       if(!references.has(route))references.set(route,{geometry:still.geometry,moved:still.moved,start,scrolled});
       const ref=references.get(route);const pixels={start:rasterDiff(ref.start,start),scrolled:rasterDiff(ref.scrolled,scrolled)};
       const comparable=calibration.calibrated&&still.inputValid&&ref.moved>5&&geometryEqual(fixture.geometry,still.geometry)&&geometryEqual(ref.geometry,still.geometry)&&Math.abs(ref.moved-still.moved)<=2&&pixels.start.changed===0&&pixels.scrolled.changed===0;
       const report={trial:idx+1,arm,route,kind:'frozen',fixtureDigest:fixture.digest,comparable,pixels,...still,...evaluate(still,calibration),...(!still.inputValid?{verdict:'invalid-no-native-wheel'}:{})};results.push(report);log('EC_LINUX_SAMPLE',report);
      }finally{await page.close();await ctx.unroute(url,handler);await live.bringToFront()}
    }
   }finally{if(ctx)await ctx.close();await browser.close()}
  }
  assert.equal(results.length,12,'complete four-pass, three-route frozen experiment');
  for(const route of routes){const samples=results.filter(r=>r.route===route);log('EC_LINUX_PAIR',{route,comparable:samples.every(r=>r.comparable),samples:samples.map(r=>({arm:r.arm,trial:r.trial,p95:r.p95,max:r.max,moved:r.moved,verdict:r.verdict,pixels:r.pixels,comparable:r.comparable,pressureUs:r.host.pressureUs,cgroupThrottledUs:r.host.cgroupThrottledUs,hostStealTicks:r.host.hostStealTicks,...(compareSoftwareWorkers?{ownedSoftwareWorkers:r.host.processes.filter(p=>p.owned).map(p=>({comm:p.comm,workers:p.softwareWorkers,driverMaps:p.driverMaps,cpuTicks:p.cpuTicks,schedWaitNs:p.schedWaitNs}))}:{})}))})}
  const gpuContrastQualified=!!gpuReceipt&&results.every(r=>r.gpuEvidence?.qualified);
  log('EC_LINUX_DONE',{frozenSamples:results.length,comparable:results.filter(r=>r.comparable).length,gpuContrastQualified,strictAcceptance:false});
  if(requireGpu)assert(gpuContrastQualified,'GPU contrast unqualified: missing native WebKit render-engine activity/forced-software evidence; do not certify');
  assert(results.every(r=>r.comparable),'incomplete comparable frozen diagnostic; retain all invalid samples');
 }finally{await host.close()}
}
if(require.main===module)Promise.resolve().then(()=>process.argv.includes('--gpu-preflight')?gpuPreflight():run()).catch(error=>{console.error('EC_LINUX_DIAGNOSTIC_FAILED',error);process.exitCode=1});
