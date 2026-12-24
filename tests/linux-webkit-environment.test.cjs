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
