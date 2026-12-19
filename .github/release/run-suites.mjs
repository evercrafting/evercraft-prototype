// Trusted unit gate: the base inventory defines the minimum suite set.
// Never turn an existing red suite, removed suite, missing checkout, or runner error into PASS.
import {readdirSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';

const [baseDir,headDir,...extra]=process.argv.slice(2);
// This existing cross-repo contract requires the authorized private backend
// checkout. It is not a unit test, and generic CI must never claim it passed.
// Unchanged inputs can proceed through ordinary unit verification; changing
// its frontend inputs/test requires the existing protected integration route.
const protectedContract='group-dm-full-contract.test.mjs';
const protectedInputs=[
  'tests/'+protectedContract,
  'installed-social/pages-client-messaging.mjs',
  'installed-social/device-renewal.mjs',
  'installed-social/installed-ui/group-dm-transport.mjs'
];
function unchangedProtectedInputs(base,head){
  return protectedInputs.every(path=>{
    try{return readFileSync(join(resolve(base),path)).equals(readFileSync(join(resolve(head),path)));}
    catch{return false;}
  });
}
function inventory(dir){
  if(!dir)throw Error('both pinned checkout paths are required');
  return readdirSync(join(resolve(dir),'tests'),{withFileTypes:true})
    .filter(f=>f.isFile()&&(/\.test\.(c|m)?js$/.test(f.name)||f.name==='sw-security.cjs'))
    .map(f=>f.name).sort();
}
function run(dir,file){
  const r=spawnSync(process.execPath,['--test','--test-reporter=tap','tests/'+file],{
    cwd:resolve(dir),timeout:180000,encoding:'utf8',maxBuffer:8*1024*1024,
    env:{PATH:process.env.PATH,HOME:process.env.HOME,CI:'1'}
  });
  const passed=Number((r.stdout||'').match(/^# pass\s+(\d+)\s*$/m)?.[1]||0);
  if(r.status===0&&!r.error&&!r.signal&&passed>0)return true;
  console.error('FAILED',file,'exit='+r.status,'signal='+String(r.signal||'none'),
    'passed='+passed,r.error?.message||'');
  for(const output of [r.stdout,r.stderr])if(output)console.error(output.slice(-16000));
  return false;
}
try{
  if(extra.length)throw Error('expected exactly two pinned checkout paths');
  const base=inventory(baseDir),head=inventory(headDir);
  if(!base.length||!head.length)throw Error('empty suite inventory; refusing to certify a missing checkout or suite set');
  const headSet=new Set(head),removed=base.filter(f=>!headSet.has(f));
  for(const f of removed)console.error('REMOVED REQUIRED SUITE',f);
  let failed=0,ordinary=0,deferred=0;
  for(const f of head){
    if(f===protectedContract){
      if(!base.includes(f)||!unchangedProtectedInputs(baseDir,headDir)){
        console.error('PROTECTED INTEGRATION REQUIRED: '+f+' or its inputs changed; use the existing authorized backend contract route');
        failed++;
      }else{
        console.log('NOT RUN — protected backend contract (unchanged frontend inputs): '+f);
        deferred++;
      }
      continue;
    }
    ordinary++;
    if(run(headDir,f))console.log('PASS',f);
    else failed++;
  }
  if(!ordinary){console.error('No ordinary unit suites to certify');failed++;}
  const bad=removed.length+failed;
  console.log(bad?'RESULT FAIL '+bad+' missing or failed suite(s)':'RESULT PASS '+ordinary+' suites'+(deferred?'; '+deferred+' protected contract NOT RUN':''));
  process.exitCode=bad?1:0;
}catch(e){console.error('RESULT FAIL: '+e.message);process.exitCode=1;}
