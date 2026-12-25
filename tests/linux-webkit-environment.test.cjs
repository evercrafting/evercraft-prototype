'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {parseStat,mapDrivers,pressure,numericFields,geometryEqual,rasterDiff,difference,nativeInputVerdict}=require('./linux-webkit-environment.browser.cjs');
test('Linux process parsing selects actual driver mappings, without assuming unreadable maps equal software',()=>{
 assert.deepEqual(mapDrivers('1-2 r-xp 0 00:00 0 /lib/swrast_dri.so\n2-3 r-xp 0 00:00 0 /lib/libLLVM.so.19\n3-4 rw-p 0 00:00 0 /tmp/private-name\n4-5 r-xp 0 00:00 0 /lib/swrast_dri.so (deleted)\n'),['libLLVM.so.19','swrast_dri.so']);
 assert.deepEqual(mapDrivers(null),[]);
 const fields=Array(20).fill('0');fields[0]='S';fields[11]='12';fields[12]='7';fields[17]='5';
 assert.deepEqual(parseStat('9 (process name) '+fields.join(' ')),{userTicks:12,systemTicks:7,threads:5});
 assert.equal(parseStat(null),null);
});
test('missing cgroup/pressure metrics remain unavailable, and counters use interval differences',()=>{
 assert.equal(pressure('some avg10=0.20 avg60=0.12 total=456\nfull avg10=0 total=3'),456);
 assert.equal(pressure(null),null);
 assert.deepEqual(numericFields('usage_usec 100\nnr_throttled 2\ninvalid fake'),{usage_usec:100,nr_throttled:2});
 const a={atMs:10,pressureUs:300,cpu:[0,0,0,0,0,0,0,4],cgroup:null,processes:[]};
 const b={atMs:20,pressureUs:330,cpu:[0,0,0,0,0,0,0,7],cgroup:{usage_usec:123},processes:[]};
 assert.deepEqual(difference(a,b),{elapsedMs:10,pressureUs:30,hostStealTicks:3,cpuQuota:undefined,cgroupUsageUs:null,cgroupThrottledUs:null,cgroupThrottleCount:null,processes:[]});
});
test('full RGBA parity rejects even one alpha difference and unmatched dimensions',()=>{
 const a={width:2,height:1,data:Buffer.from([20,30,40,255,0,0,0,255])};
 const b={...a,data:Buffer.from([20,30,40,254,0,0,0,255])};
 assert.deepEqual(rasterDiff(a,a),{comparable:true,changed:0,maxDelta:0});
 assert.deepEqual(rasterDiff(a,b),{comparable:true,changed:1,maxDelta:1});
 assert.deepEqual(rasterDiff(a,{...b,width:1}),{comparable:false,changed:null,maxDelta:null});
 const g={range:800,left:0,top:0,width:390,height:650,scrollWidth:390};
 assert(geometryEqual(g,{...g,left:.5}));assert(!geometryEqual(g,{...g,range:802}));assert(!geometryEqual(g,{...g,top:null}));
});
test('stationary native wheel is invalid even with excellent raw timing',()=>{
 const raw={valid:true,p95:17,max:17};
 assert.deepEqual(nativeInputVerdict(raw,0),{...raw,valid:false,inputValid:false});
 assert.deepEqual(nativeInputVerdict(raw,320),{...raw,inputValid:true});
 assert.deepEqual(nativeInputVerdict({...raw,valid:false},320),{...raw,valid:false,inputValid:true});
});

const {nativeContrast,parseFdInfo,browserContrast}=require('./support/linux-gpu-qualification.cjs');
const dev='/dev/dri/renderD128';
const device={device:dev,character:true,driver:'amdgpu'};
const goodNative={context:true,drawReadback:true,glError:0,forcedSoftware:false,glRenderer:'AMD Radeon RX',renderFds:[dev]};
const softNative={context:true,drawReadback:true,glError:0,forcedSoftware:true,glRenderer:'llvmpipe (LLVM 20)',renderFds:[]};
test('native qualification requires an actual direct character device, native hardware readback and forced software contrast',()=>{
 assert.equal(nativeContrast([device],goodNative,softNative).qualified,true);
 for(const bad of [
  nativeContrast([],goodNative,softNative),
  nativeContrast([{...device,driver:'hyperv_drm'}],goodNative,softNative),
  nativeContrast([{...device,driver:'virtio_gpu'}],goodNative,softNative),
  nativeContrast([{...device,character:false}],goodNative,softNative),
  nativeContrast([device],{...goodNative,glRenderer:'Apple GPU'},softNative),
  nativeContrast([device],{...goodNative,glRenderer:'llvmpipe'},softNative),
  nativeContrast([device],{...goodNative,renderFds:[]},softNative),
  nativeContrast([device],{...goodNative,drawReadback:false},softNative),
  nativeContrast([device],goodNative,{...softNative,renderFds:null}),
  nativeContrast([device],goodNative,{...softNative,renderFds:[dev]}),
  nativeContrast([device],goodNative,{...softNative,glRenderer:'AMD Radeon RX'}),
 ]) assert.equal(bad.qualified,false);
});
test('fdinfo requires known client and actual monotonically increasing render engine accounting',()=>{
 const fd=(count)=>parseFdInfo('drm-driver:\tamdgpu\ndrm-client-id:\t7\ndrm-engine-gfx:\t'+count+' ns\ndrm-engine-copy:\t123 ns');
 const proc=(count,owned=true,id=42)=>({id,owned,renderActivity:{readable:true,rows:[{device:dev,info:fd(count)}]}});
 assert.deepEqual(fd(100),{driver:'amdgpu',client:'7',engines:{gfx:100}});
 assert.equal(parseFdInfo('drm-engine-gfx: 20 ns'),null);
 assert.equal(browserContrast([proc(100)],[proc(120)],[dev],'default').qualified,true);
 assert.equal(browserContrast([proc(100)],[proc(100)],[dev],'default').qualified,false);
 assert.equal(browserContrast([proc(100)],[proc(90)],[dev],'default').qualified,false);
 assert.equal(browserContrast([proc(100,false)],[proc(200,false)],[dev],'default').qualified,false);
 assert.equal(browserContrast([proc(100)],[proc(200,true,43)],[dev],'default').qualified,false);
 assert.equal(browserContrast([proc(100)],[proc(200)],[],'default').qualified,false);
 assert.equal(browserContrast([proc(100)],[proc(200)],[dev],'forced-software').qualified,false);
 const noGpu={id:42,owned:true,renderActivity:{readable:true,rows:[]}};
 assert.equal(browserContrast([noGpu],[noGpu],[dev],'forced-software').qualified,true);
 assert.equal(browserContrast([noGpu],[{...noGpu,renderActivity:null}],[dev],'forced-software').qualified,false);
 assert.equal(browserContrast([noGpu],[{...noGpu,renderActivity:{readable:false,rows:[]}}],[dev],'forced-software').qualified,false);
 assert.equal(browserContrast([noGpu],[],[dev],'forced-software').qualified,false);
});

test('software thread comparison is bounded ABBA, preserves every other environment key, and cannot qualify GPU',()=>{
 const {experimentArms,experimentEnv,isSoftwareWorker}=require('./linux-webkit-environment.browser.cjs');
 const base={KEEP:'yes',LP_NUM_THREADS:'9',LIBGL_ALWAYS_SOFTWARE:'0'};
 assert.deepEqual(experimentArms(false),['default','forced-software','forced-software','default']);
 assert.deepEqual(experimentArms(true),['software-default','software-two-workers','software-two-workers','software-default']);
 assert.deepEqual(experimentEnv(base,'software-default',true,false),{KEEP:'yes',LIBGL_ALWAYS_SOFTWARE:'1'});
 assert.deepEqual(experimentEnv(base,'software-two-workers',true,false),{KEEP:'yes',LP_NUM_THREADS:'2',LIBGL_ALWAYS_SOFTWARE:'1'});
 assert.deepEqual(experimentEnv(base,'default',false,false),base);
 assert.deepEqual(experimentEnv(base,'forced-software',false,false),{...base,LIBGL_ALWAYS_SOFTWARE:'1'});
 assert.throws(()=>experimentEnv(base,'software-default',true,true),/cannot certify GPU/);
 assert.throws(()=>experimentEnv(base,'bogus',true,false),/unknown software arm/);
 assert(isSoftwareWorker('llvmpipe-12\n'));assert(!isSoftwareWorker('WPEWebProcess'));assert(!isSoftwareWorker(null));
 assert.equal(base.LP_NUM_THREADS,'9');
});
