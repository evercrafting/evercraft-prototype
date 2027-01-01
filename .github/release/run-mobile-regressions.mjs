import {createHash} from 'node:crypto';
import {existsSync,lstatSync,readdirSync,readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {partitionMobileRegressionCases} from './mobile-regression-partition.mjs';

// One flat standalone browser case per immutable file; no registration list,
// mutable test-selection fixture, or directory/package shadowing.
export const MOBILE_REGRESSION_DIR='tests/mobile-regressions';
export const MOBILE_REGRESSION_NAME=/^[a-z0-9]+(?:-[a-z0-9]+)*\.browser\.cjs$/;
const validName=name=>name.length<=112&&name.endsWith('.browser.cjs')&&MOBILE_REGRESSION_NAME.test(name);
export const isMobileRegressionPath=path=>typeof path==='string'&&
  path.startsWith(MOBILE_REGRESSION_DIR+'/')&&validName(path.slice(MOBILE_REGRESSION_DIR.length+1));
export const touchesMobileRegression=path=>typeof path==='string'&&
  (path===MOBILE_REGRESSION_DIR||path.startsWith(MOBILE_REGRESSION_DIR+'/'));
// Presentation-only fixtures are data, not a registry or test-selection list.
// Every fixture belongs to a mandatory independently registered case, or the
// existing Notifications parity journey. Check all bytes around each case.
export const VISUAL_TARGET_DIR='tests/fixtures/visual-targets';
const validTargetName=name=>name.length<=101&&name.endsWith('.json')&&/^[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(name);
export const isVisualTargetPath=path=>typeof path==='string'&&path.startsWith(VISUAL_TARGET_DIR+'/')&&validTargetName(path.slice(VISUAL_TARGET_DIR.length+1));
export const touchesVisualTargets=path=>typeof path==='string'&&(path===VISUAL_TARGET_DIR||path.startsWith(VISUAL_TARGET_DIR+'/'));
function visualInventory(root,cases){
  const dir=join(root,VISUAL_TARGET_DIR);
  if(!existsSync(dir))return []; // Compatible with exact history before rollout.
  if(!lstatSync(dir).isDirectory())throw Error('Visual target fixtures require a real directory');
  const names=new Set(cases.map(c=>c.name.slice(0,-'.browser.cjs'.length)));
  return readdirSync(dir).sort().map(name=>{
    const file=join(dir,name),caseName=name.slice(0,-5),info=lstatSync(file);
    if(!validTargetName(name)||!info.isFile()||info.size>8192||(!names.has(caseName)&&caseName!=='notifications-center'))
      throw Error('Invalid visual target fixture: '+name);
    const raw=readFileSync(file),v=JSON.parse(raw.toString('utf8'));
    if(!v||typeof v!=='object'||Array.isArray(v)||Object.getPrototypeOf(v)!==Object.prototype||
       !Object.keys(v).length||Object.keys(v).length>32||Object.entries(v).some(([k,val])=>
         k!==k.trim()||!/^[a-z][A-Za-z0-9]*$/.test(k)||['constructor','prototype'].includes(k)||
         !(Number.isSafeInteger(val)&&val>=0&&val<=512||typeof val==='string'&&val.length===7&&/^#[0-9A-F]{6}$/.test(val)))||
       JSON.stringify(v,null,2)+'\n'!==raw.toString('utf8'))
      throw Error('Invalid data-only visual target fixture: '+name);
    return {name,hash:createHash('sha256').update(raw).digest('hex')};
  });
}
function inventory(root){
  const directory=join(root,MOBILE_REGRESSION_DIR);
  if(!existsSync(directory))return [];
  if(!lstatSync(directory).isDirectory())throw Error('Mobile regression registry must be a real directory');
  return readdirSync(directory).sort().map(name=>{
    const file=join(directory,name);
    if(!validName(name)||!lstatSync(file).isFile())
      throw Error('Invalid mobile regression registry entry: '+name);
    return {name,hash:createHash('sha256').update(readFileSync(file)).digest('hex')};
  });
}
// Every engine runs the complete inventory across the existing isolated runners.
// Chromium can use measured balancing after the observed Android aggregate timeout;
// WebKit retains the prior lexical round-robin order. Local unsharded is unchanged.
export const MOBILE_REGRESSION_SHARDS=3;
// The trusted workflow on main still launches three Chromium shards until the
// four-shard workflow lands. Chromium uses four shards only when that workflow
// sets EVERCRAFT_CHROMIUM_REGISTRY_SHARDS=4, so a candidate cannot drop cases
// while the gate is still running the three-shard matrix.
export function mobileRegressionShardCount(engine){
  if(engine==='chromium'&&process.env.EVERCRAFT_CHROMIUM_REGISTRY_SHARDS==='4')return 4;
  return MOBILE_REGRESSION_SHARDS;
}
export function registryShardArgument(args){
  if(args.length===0)return undefined;
  if(args.length!==1||!/^--shard=[0-3]$/.test(args[0]))throw Error('Invalid mandatory registry shard');
  return Number(args[0].slice(-1));
}
export function runMobileRegressions(root,{engine,shard,spawn=spawnSync,log=console.log}={}){
  if(!['webkit','chromium'].includes(engine))throw Error('Invalid mandatory mobile regression engine');
  const cases=inventory(root),visual=visualInventory(root,cases);
  if(!cases.length)throw Error('Missing permanent mobile regression cases');
  const shardCount=mobileRegressionShardCount(engine);
  if(shard!==undefined&&(!Number.isSafeInteger(shard)||shard<0||shard>=shardCount||cases.length<shardCount))
    throw Error('Invalid mandatory registry shard');
  const selected=shard===undefined?cases:engine==='chromium'?partitionMobileRegressionCases(cases,engine,shardCount)[shard]:cases.filter((_,index)=>index%shardCount===shard);
  if(!selected.length)throw Error('Empty mandatory registry shard');
  const verifyInventory=()=>{
    if(JSON.stringify(inventory(root))!==JSON.stringify(cases))
      throw Error('Mobile regression registry changed during execution');
    if(JSON.stringify(visualInventory(root,cases))!==JSON.stringify(visual))
      throw Error('Visual target fixture inventory changed during execution');
  };
  log('Mandatory '+engine+' append-only browser cases: '+cases.length+
    (shard===undefined?'':' (shard '+shard+'/'+shardCount+', '+selected.length+' assigned)'));
  for(const {name} of selected){
    verifyInventory();
    const result=spawn(process.execPath,[join(root,MOBILE_REGRESSION_DIR,name)],{
      cwd:root,stdio:'inherit',timeout:120000,env:{...process.env,EVERCRAFT_QA_ENGINE:engine}
    });
    if(result.error||result.status!==0)throw Error(name+' regression failed on '+engine+
      ': '+(result.error?.message||result.signal||result.status));
    verifyInventory();
    log('PASS '+engine+' '+name);
  }
  verifyInventory();
  return selected.length;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{runMobileRegressions(process.cwd(),{engine:process.env.EVERCRAFT_QA_ENGINE,shard:registryShardArgument(process.argv.slice(2))})}
  catch(error){console.error(error);process.exitCode=1}
}
