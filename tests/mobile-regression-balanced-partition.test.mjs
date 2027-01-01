import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,basename} from 'node:path';
import {estimatedCaseSeconds,partitionMobileRegressionCases} from '../.github/release/mobile-regression-partition.mjs';
import {MOBILE_REGRESSION_DIR,runMobileRegressions} from '../.github/release/run-mobile-regressions.mjs';
const known=['unified-card-viewer-and-grid-tiles','settings-route-positioning','cinematic-header-caption-toggle','voice-conversation'];
const cases=[...known,...Array.from({length:135},(_,i)=>'new-unmeasured-case-'+String(i).padStart(3,'0'))]
  .map((name,i)=>({name:name+'.browser.cjs',hash:'hash-'+i}));
const names=xs=>xs.map(c=>c.name);
test('every registered case, including future unknown names, appears exactly once in deterministic full partitions',()=>{
 for(const [engine,count] of [['webkit',3],['chromium',3],['chromium',4]]){
  const groups=partitionMobileRegressionCases(cases,engine,count);
  assert.deepEqual(groups,partitionMobileRegressionCases([...cases].reverse(),engine,count));
  assert.deepEqual(names(groups.flat()).sort(),names(cases).sort());
  assert.deepEqual(groups.flat().map(c=>c.hash).sort(),cases.map(c=>c.hash).sort());
  for(const [i,shard] of groups.entries()){
   assert.equal(shard.length,Math.floor((cases.length+count-1-i)/count));
   assert.deepEqual(names(shard),names(shard).sort());
  }
 }
 assert.equal(estimatedCaseSeconds('new-unmeasured-case-000.browser.cjs','webkit'),30);
});
test('duration assignment spreads long cases without changing required counts or allowing an invalid partition',()=>{
 const groups=partitionMobileRegressionCases(cases,'webkit',3);
 const load=groups.map(g=>g.reduce((s,c)=>s+estimatedCaseSeconds(c.name,'webkit'),0));
 assert(Math.max(...load)-Math.min(...load)<=Math.max(...cases.map(c=>estimatedCaseSeconds(c.name,'webkit'))));
 assert.throws(()=>partitionMobileRegressionCases(cases,'webkit',4),/Invalid/);
 assert.throws(()=>partitionMobileRegressionCases([...cases,cases[0]],'chromium',4),/Invalid/);
 assert.throws(()=>partitionMobileRegressionCases(cases.slice(0,2),'webkit',3),/Invalid/);
});
test('real runner selection covers every case exactly once on both existing matrices and retains per-case bounds',()=>{
 const root=mkdtempSync(join(tmpdir(),'ec-balance-')),dir=join(root,MOBILE_REGRESSION_DIR);
 const saved=process.env.EVERCRAFT_CHROMIUM_REGISTRY_SHARDS;
 try{
  mkdirSync(dir,{recursive:true});for(const c of cases)writeFileSync(join(dir,c.name),'');
  for(const [engine,count] of [['webkit',3],['chromium',3],['chromium',4]]){
   if(count===4)process.env.EVERCRAFT_CHROMIUM_REGISTRY_SHARDS='4';else delete process.env.EVERCRAFT_CHROMIUM_REGISTRY_SHARDS;
   const observed=[];
   for(let shard=0;shard<count;shard++){
    const assigned=[];
    const completed=runMobileRegressions(root,{engine,shard,log:()=>{},spawn:(exe,args,opts)=>{
     assert.equal(exe,process.execPath);assert.equal(opts.env.EVERCRAFT_QA_ENGINE,engine);assert.equal(opts.timeout,120000);assert.equal(opts.cwd,root);
     observed.push(basename(args[0]));assigned.push(basename(args[0]));return {status:0};
    }});
    assert.equal(completed,Math.floor((cases.length+count-1-shard)/count));
    if(engine==='webkit')assert.deepEqual(assigned,names(cases).sort().filter((_,index)=>index%count===shard));
    else assert.deepEqual(assigned,names(partitionMobileRegressionCases(cases,engine,count)[shard]));
   }
   assert.deepEqual(observed.sort(),names(cases).sort());
  }
 }finally{
  if(saved===undefined)delete process.env.EVERCRAFT_CHROMIUM_REGISTRY_SHARDS;else process.env.EVERCRAFT_CHROMIUM_REGISTRY_SHARDS=saved;
  rmSync(root,{recursive:true,force:true});
 }
});
test('default unsharded execution remains lexically ordered and a failed assigned case still fails closed',()=>{
 const root=mkdtempSync(join(tmpdir(),'ec-balance-')),dir=join(root,MOBILE_REGRESSION_DIR);
 try{
  mkdirSync(dir,{recursive:true});for(const c of cases.slice(0,5))writeFileSync(join(dir,c.name),'');
  const seen=[];runMobileRegressions(root,{engine:'webkit',log:()=>{},spawn:(exe,args)=>{seen.push(basename(args[0]));return {status:0}}});
  assert.deepEqual(seen,names(cases.slice(0,5)).sort());
  assert.throws(()=>runMobileRegressions(root,{engine:'webkit',shard:0,log:()=>{},spawn:()=>({status:17})}),/regression failed on webkit: 17/);
 }finally{rmSync(root,{recursive:true,force:true})}
});
