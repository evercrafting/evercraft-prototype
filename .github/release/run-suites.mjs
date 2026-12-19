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
  const fields=['tests','pass','fail','cancelled','skipped','todo'];
  const summary=Object.fromEntries(fields.map(key=>[key,null]));
  for(const match of (r.stdout||'').matchAll(/^# (tests|pass|fail|cancelled|skipped|todo)\s+(\d+)\s*$/gm))summary[match[1]]=Number(match[2]);
  const complete=!r.error&&!r.signal&&Object.values(summary).every(Number.isSafeInteger)&&
    summary.tests===summary.pass+summary.fail+summary.cancelled+summary.skipped+summary.todo;
  return {r,summary,complete,ok:complete&&r.status===0&&summary.pass>0&&summary.fail===0&&summary.cancelled===0};
}
function reportFailure(file,result){
  const {r,summary}=result;
  console.error('FAILED',file,'exit='+r.status,'signal='+String(r.signal||'none'),
    'passed='+summary.pass,r.error?.message||'');
  for(const output of [r.stdout,r.stderr])if(output)console.error(output.slice(-16000));
}
function sameTestSource(base,head,file){
  try{return readFileSync(join(resolve(base),'tests',file)).equals(readFileSync(join(resolve(head),'tests',file)));}
  catch{return false;}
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
    const candidate=run(headDir,f);
    if(!candidate.ok){reportFailure(f,candidate);failed++;continue;}
    const c=candidate.summary;
    console.log('COUNTS',f,JSON.stringify(c));
    // Compare changed suite contents and any partial skip/todo against the
    // exact baseline. Existing justified skips remain visible; new skips or
    // reduced test counts cannot be hidden by a single passing test.
    const inherited=base.includes(f);
    if(inherited&&(!sameTestSource(baseDir,headDir,f)||c.skipped||c.todo)){
      const previous=run(baseDir,f);
      if(!previous.complete){
        console.error('BASELINE COVERAGE UNAVAILABLE',f);failed++;continue;
      }
      const b=previous.summary;
      console.log('BASE COUNTS',f,JSON.stringify(b));
      if(c.tests<b.tests||c.skipped>b.skipped||c.todo>b.todo){
        console.error('COVERAGE REGRESSION',f,'test count decreased or skip/todo increased');
        failed++;continue;
      }
    }else if(!inherited&&(c.skipped||c.todo)){
      console.error('COVERAGE REGRESSION',f,'new suite includes skipped/todo cases');
      failed++;continue;
    }
    console.log('PASS',f);
  }
  if(!ordinary){console.error('No ordinary unit suites to certify');failed++;}
  const bad=removed.length+failed;
  console.log(bad?'RESULT FAIL '+bad+' missing or failed suite(s)':'RESULT PASS '+ordinary+' suites'+(deferred?'; '+deferred+' protected contract NOT RUN':''));
  process.exitCode=bad?1:0;
}catch(e){console.error('RESULT FAIL: '+e.message);process.exitCode=1;}
