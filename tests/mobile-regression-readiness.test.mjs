import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseRegistryLog,projectRegistry,measureFocused,candidateProfile,PROFILE,PREVIOUS_PROFILE,LEGACY_PROFILE} from '../scripts/mobile-regression-readiness.mjs';
import * as actualRunner from '../.github/release/run-mobile-regressions.mjs';
const a='a.browser.cjs',b='b.browser.cjs',c='c.browser.cjs',d='d.browser.cjs';
const stamp=s=>new Date(Date.UTC(2026,11,31,20,0,s)).toISOString();
test('readiness checks the exact candidate topology, including previously trusted checkouts',()=>{
 assert.equal(candidateProfile(actualRunner),PROFILE);
 assert.equal(candidateProfile(actualRunner,true),LEGACY_PROFILE);
 assert.equal(candidateProfile({}),LEGACY_PROFILE);
 const older={selectMobileRegressionShards(){},mobileRegressionShardCount(engine,env){
  if(env.EVERCRAFT_WEBKIT_REGISTRY_SHARDS==='4')return 4;
  throw Error('Invalid mandatory registry shard count');
 }};
 assert.equal(candidateProfile(older),PREVIOUS_PROFILE);
 assert.throws(()=>candidateProfile({selectMobileRegressionShards(){},mobileRegressionShardCount(){return 4}}),/Invalid candidate acceleration contract/);
});
const header=(engine,count,shard,shards,assigned)=>stamp(0)+' Mandatory '+engine+' append-only browser cases: '+count+' (shard '+shard+'/'+shards+', '+assigned+' assigned)';
const pass=(engine,name,s)=>stamp(s)+' PASS '+engine+' '+name;
test('elapsed case timings include time before the first PASS and distinguish aggregate timeout',()=>{
 const log=parseRegistryLog([header('chromium',5,0,2,3),pass('chromium',a,11),pass('chromium',c,35),stamp(360)+' ##[error]Process completed with exit code 124.'].join('\n'));
 assert.deepEqual([...log.timings],[[a,11000],[c,24000]]);
 assert.equal(log.timeout,true);assert.equal(log.complete,false);assert.equal(log.assigned,3);
});
test('a failed browser action does not become a pass or disappear',()=>{
 const log=parseRegistryLog([header('webkit',3,0,1,3),pass('webkit',a,8),stamp(9)+' Error: b.browser.cjs regression failed on webkit: 1'].join('\n'));
 assert.equal(log.failedCase,b);assert.equal(log.complete,false);assert.equal(log.timings.has(b),false);
});
test('reject malformed, repeated and wrong-engine evidence',()=>{
 assert.throws(()=>parseRegistryLog(header('webkit',3,0,3,2)),/Invalid registry shard/);
 assert.throws(()=>parseRegistryLog([header('webkit',2,0,1,2),pass('chromium',a,1)].join('\n')),/Invalid registry PASS/);
 assert.throws(()=>parseRegistryLog([header('webkit',2,0,1,2),pass('webkit',a,1),pass('webkit',a,2)].join('\n')),/Invalid registry PASS/);
 assert.throws(()=>parseRegistryLog('no registry'),/No timestamped/);
});
test('project complete exact sorted inventory, use maximum observed duration and retain unknown cases',()=>{
 const po={webkit:{shards:2,budgetMs:100000},chromium:{shards:2,budgetMs:100000}};
 const observed=[{engine:'chromium',timings:new Map([[a,20000],[b,10000],[c,60000]])},{engine:'chromium',timings:new Map([[a,40000]])}];
 let p=projectRegistry([d,c,b,a],observed,[],po)[1];
 assert.deepEqual(p.groups[0],{shard:0,knownMs:100000,unknown:[],slow:[],status:'OVER_BUDGET'});
 assert.deepEqual(p.groups[1].unknown,[d]);assert.equal(p.groups[1].status,'UNKNOWN');
 p=projectRegistry([d,c,b,a],observed,[{engine:'chromium',name:d,ms:10000,passed:true},{engine:'chromium',name:a,ms:5000,passed:true}],po)[1];
 assert.equal(p.groups[0].knownMs,100000);assert.equal(p.groups[1].status,'HEADROOM');
});
test('warn before cap and do not count a failed focused run as measured evidence',()=>{
 const po={webkit:{shards:1,budgetMs:100000},chromium:{shards:1,budgetMs:100000}};
 const logs=[{engine:'webkit',timings:new Map([[a,86000]])}];
 assert.equal(projectRegistry([a],logs,[],po)[0].groups[0].status,'LOW_HEADROOM');
 assert.equal(projectRegistry([a,b],logs,[{engine:'webkit',name:b,ms:10,passed:false}],po)[0].groups[0].status,'UNKNOWN');
});
test('focused run launches the exact case in both engines, with hard timeout and failure retained',()=>{
 const dir=mkdtempSync(join(tmpdir(),'ec-registry-'));writeFileSync(join(dir,a),'');
 try{
  const calls=[];let clock=0;
  const result=measureFocused(dir,dir,[a],{now:()=>clock+=100,spawn:(exe,args,opts)=>{
   calls.push({exe,args,opts});return {status:opts.env.EVERCRAFT_QA_ENGINE==='webkit'?1:0};
  }});
  assert.deepEqual(result.map(x=>[x.engine,x.passed]),[['webkit',false],['chromium',true]]);
  assert(calls.every(x=>x.exe===process.execPath&&x.args[0]===join(dir,a)&&x.opts.timeout===120000&&x.opts.cwd===dir));
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('uses the exact candidate partition rather than legacy round robin and rejects omitted cases',()=>{
 const profile={webkit:{shards:2,budgetMs:100000},chromium:{shards:2,budgetMs:100000}};
 const log={engine:'webkit',timings:new Map([[a,50000],[b,40000],[c,10000],[d,5000]])};
 const partition=(cases)=>[[cases[0],cases[1]],[cases[2],cases[3]]];
 const [result]=projectRegistry([d,c,b,a],[log],[],profile,partition);
 assert.deepEqual(result.groups.map(g=>g.knownMs),[90000,15000]);
 assert.throws(()=>projectRegistry([a,b,c,d],[log],[],profile,cases=>[[cases[0],cases[0]],[cases[2],cases[3]]]),/exact inventory/);
});

