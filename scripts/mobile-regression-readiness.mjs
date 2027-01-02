import {readdirSync,readFileSync,lstatSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';

// Read-only worker diagnostic. Never selects or skips protected cases, changes
// their limits, approves a release, or dispatches a workflow.
const CASE=/^[a-z0-9]+(?:-[a-z0-9]+)*\.browser\.cjs$/;
const ENGINES=['webkit','chromium'];
export const LEGACY_PROFILE={webkit:{shards:3,budgetMs:720000},chromium:{shards:4,budgetMs:360000}};
export const PREVIOUS_PROFILE={webkit:{shards:4,budgetMs:720000},chromium:{shards:5,budgetMs:360000}};
export const PROFILE={webkit:{shards:8,budgetMs:720000},chromium:{shards:5,budgetMs:360000}};
export function candidateProfile(runner,legacy=false){
 if(legacy||typeof runner.selectMobileRegressionShards!=='function')return LEGACY_PROFILE;
 if(typeof runner.mobileRegressionShardCount!=='function')throw Error('Missing candidate shard-count contract');
 let count;
 try{count=runner.mobileRegressionShardCount('webkit',{EVERCRAFT_WEBKIT_REGISTRY_SHARDS:'8'});}
 catch{
  if(runner.mobileRegressionShardCount('webkit',{EVERCRAFT_WEBKIT_REGISTRY_SHARDS:'4'})!==4)throw Error('Invalid previous candidate shard-count contract');
  return PREVIOUS_PROFILE;
 }
 if(count!==8)throw Error('Invalid candidate acceleration contract');
 return PROFILE;
}
const CASE_LIMIT_MS=120000, RESERVE=.15;
export function parseRegistryLog(raw){
 let engine,shard,count,assigned,last,started,failedCase,timeout=false;
 const timings=new Map();
 for(const line of raw.split(/\r?\n/)){
  const h=line.match(/^(\S+) Mandatory (webkit|chromium) append-only browser cases: (\d+) \(shard (\d+)\/(\d+), (\d+) assigned\)$/);
  if(h){
   if(engine)throw Error('Supply each registry job log separately');
   [, ,engine,count,shard,,assigned]=h;
   count=Number(count);shard=Number(shard);assigned=Number(assigned);
   const shards=Number(h[5]);
   if(shard<0||shard>=shards||assigned!==Math.floor((count+shards-1-shard)/shards))
    throw Error('Invalid registry shard header');
   started=last=Date.parse(h[1]);if(!Number.isFinite(started))throw Error('Invalid registry start timestamp');
   continue;
  }
  if(!engine)continue;
  const p=line.match(/^(\S+) PASS (webkit|chromium) ([a-z0-9-]+\.browser\.cjs)$/);
  if(p){
   const at=Date.parse(p[1]),name=p[3];
   if(p[2]!==engine||!CASE.test(name)||!Number.isFinite(at)||at<last||timings.has(name)||timings.size>=assigned)
    throw Error('Invalid registry PASS evidence: '+name);
   timings.set(name,at-last);last=at;
  }
  const f=line.match(/Error: ([a-z0-9-]+\.browser\.cjs) regression failed on (webkit|chromium):/);
  if(f&&f[2]===engine)failedCase=f[1];
  if(/Process completed with exit code 124\b/.test(line))timeout=true;
 }
 if(!engine)throw Error('No timestamped mandatory registry header');
 return {engine,shard,count,assigned,timings,elapsedMs:last-started,failedCase,timeout,
   complete:timings.size===assigned&&!failedCase&&!timeout};
}
export function projectRegistry(names,logs,focus=[],profile=PROFILE,partitioner){
 if(!names.length||new Set(names).size!==names.length||names.some(n=>!CASE.test(n)))throw Error('Invalid candidate inventory');
 const sorted=[...names].sort();
 return ENGINES.map(engine=>{
  const {shards,budgetMs}=profile[engine];
  const max=new Map();
  for(const log of logs.filter(l=>l.engine===engine))
   for(const [name,ms] of log.timings)max.set(name,Math.max(max.get(name)??0,ms));
  for(const p of focus.filter(p=>p.engine===engine&&p.passed))max.set(p.name,Math.max(max.get(p.name)??0,p.ms));
  const groups=Array.from({length:shards},(_,shard)=>({shard,knownMs:0,unknown:[],slow:[]}));
  const plan=partitioner?partitioner(sorted.map(name=>({name})),engine,shards).map(group=>group.map(c=>c.name)):
   groups.map(g=>sorted.filter((_,index)=>index%shards===g.shard));
  if(plan.length!==shards||plan.some((g,i)=>g.length!==Math.floor((sorted.length+shards-1-i)/shards))||
     JSON.stringify(plan.flat().sort())!==JSON.stringify(sorted))throw Error('Candidate partition does not cover exact inventory');
  for(const [shard,assigned] of plan.entries())for(const name of assigned){
   const g=groups[shard],ms=max.get(name);
   if(ms===undefined)g.unknown.push(name);
   else {g.knownMs+=ms;if(ms>=CASE_LIMIT_MS*(1-RESERVE))g.slow.push({name,ms});}
  }
  return {engine,budgetMs,groups:groups.map(g=>({...g,
   status:g.knownMs>=budgetMs?'OVER_BUDGET':g.unknown.length?'UNKNOWN':g.knownMs>=budgetMs*(1-RESERVE)||g.slow.length?'LOW_HEADROOM':'HEADROOM'
  }))};
 });
}
export function measureFocused(root,registry,names,{spawn=spawnSync,now=()=>performance.now()}={}){
 const results=[];
 for(const engine of ENGINES)for(const name of names){
  if(!CASE.test(name)||!lstatSync(join(registry,name)).isFile())throw Error('Unknown focused case: '+name);
  const start=now();
  const res=spawn(process.execPath,[join(registry,name)],{cwd:root,stdio:'inherit',timeout:CASE_LIMIT_MS,
   env:{...process.env,EVERCRAFT_QA_ENGINE:engine}});
  results.push({engine,name,ms:Math.max(0,now()-start),passed:!res.error&&res.status===0});
 }
 return results;
}
async function main(args){
 const logs=[],focus=[];let root=process.cwd(),registry,legacy=false;
 for(let i=0;i<args.length;i++){
  const flag=args[i];
  if(flag==='--legacy'){legacy=true;continue;}
  const value=args[++i];
  if(!value)throw Error('Missing value for '+flag);
  if(flag==='--log')logs.push(parseRegistryLog(readFileSync(value,'utf8')));
  else if(flag==='--root')root=resolve(value);
  else if(flag==='--registry')registry=resolve(value);
  else if(flag==='--focus')focus.push(value);
  else throw Error('Unknown argument '+flag);
 }
 registry??=join(root,'tests/mobile-regressions');
 const names=readdirSync(registry);
 if(names.some(n=>!CASE.test(n)||!lstatSync(join(registry,n)).isFile()))throw Error('Invalid registry directory');
 for(const l of logs)console.log(`Observed ${l.engine} shard ${l.shard}: ${l.timings.size}/${l.assigned} completed, ${(l.elapsedMs/1000).toFixed(1)}s through last PASS; ${l.timeout?'AGGREGATE TIMEOUT':l.failedCase?'FAILED '+l.failedCase:l.complete?'registry complete':'INCOMPLETE'}`);
 const measured=measureFocused(root,registry,[...new Set(focus)]);
 for(const p of measured)console.log(`Focused ${p.engine} ${p.name}: ${p.passed?'PASS':'FAIL'} ${(p.ms/1000).toFixed(1)}s`);
 // Import the selector the actual runner uses, not merely its weighting
 // helper. The legacy WebKit topology was lexical even on balanced Android.
 const runnerPath=join(root,'.github/release/run-mobile-regressions.mjs');
 const plannerPath=join(root,'.github/release/mobile-regression-partition.mjs');
 const runner=existsSync(runnerPath)?await import(pathToFileURL(runnerPath).href):null;
 if(!runner)throw Error('Missing candidate registry runner');
 // Readiness can inspect a previously trusted checkout during rollout.
 // Probe its explicit caller contract, never silently drop assigned cases.
 let profile=candidateProfile(runner,legacy),partitioner=runner.selectMobileRegressionShards;
 if(typeof partitioner!=='function'){
  profile=LEGACY_PROFILE;
  if(existsSync(plannerPath)){
   const {partitionMobileRegressionCases:plan}=await import(pathToFileURL(plannerPath).href);
   if(typeof plan!=='function')throw Error('Invalid candidate partition planner');
   partitioner=(cases,engine,count)=>engine==='webkit'
    ?Array.from({length:count},(_,i)=>cases.filter((_,index)=>index%count===i))
    :plan(cases,engine,count);
  }else if(readFileSync(runnerPath,'utf8').includes('partitionMobileRegressionCases')){
   throw Error('Missing candidate partition planner');
  }
 }
 console.log('Projection layout: '+(partitioner?'exact candidate registry selection':'legacy round-robin partition')+
  '; '+profile.webkit.shards+' WebKit / '+profile.chromium.shards+' Chromium shards');
 const projection=projectRegistry(names,logs,measured,profile,partitioner);
 for(const p of projection)for(const g of p.groups){
  console.log(`${p.engine} shard ${g.shard}: ${(g.knownMs/1000).toFixed(1)}s observed-case projection / ${p.budgetMs/1000}s cap; ${g.status}${g.unknown.length?'; unmeasured: '+g.unknown.join(', '):''}${g.slow.length?'; long cases: '+g.slow.map(x=>x.name).join(', '):''}`);
 }
 console.log('Projection is conservative across supplied observed samples, not exact-head hosted or physical-device proof.');
 if(measured.some(p=>!p.passed)||projection.some(p=>p.groups.some(g=>g.status!=='HEADROOM')))process.exitCode=2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{await main(process.argv.slice(2));}catch(error){console.error(error.message);process.exitCode=1;}
}

