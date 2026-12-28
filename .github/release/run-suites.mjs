// Run every head unit suite. Only failed existing suites execute on the base.
// Preserve the existing regression verdict; retain bounded failure diagnostics.
import {readdirSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const [baseDir,headDir]=process.argv.slice(2);
const list=d=>existsSync(d+'/tests')?readdirSync(d+'/tests').filter(f=>/\.test\.(c|m)?js$/.test(f)||f==='sw-security.cjs').sort():[];
const names=[...new Set([...list(baseDir),...list(headDir)])];
const clean=value=>String(value??'').replace(/[\x00-\x08\x0b-\x1f\x7f]/g,' ').replace(/::/g,': :');
let remaining=32000;
const diagnostic=(label,result)=>{
  const raw=clean([result.error?.message,result.signal&&'signal: '+result.signal,result.stdout,result.stderr].filter(Boolean).join('\n'));
  const limit=Math.min(4000,remaining);
  if(limit<=0){console.log('  | '+label+' diagnostics omitted: run budget reached');return;}
  // Keep both the assertion near the start and the final test summary.
  const part=raw.length<=limit?raw:raw.slice(0,Math.floor(limit/2))+'\n[output truncated]\n'+raw.slice(-Math.floor(limit/2));
  remaining-=Math.min(limit,raw.length);
  console.log('  | '+label+' failed (exit '+String(result.status)+')');
  for(const line of part.split('\n'))console.log('  | '+line);
};
const run=(d,f)=>{
  const start=performance.now();
  const result=spawnSync(process.execPath,['--test','tests/'+f],{cwd:d,timeout:180000,encoding:'utf8',
    env:{PATH:process.env.PATH,HOME:process.env.HOME,CI:'1'}});
  return {result,ok:result.status===0,ms:Math.round(performance.now()-start)};
};
let bad=0,headRuns=0,baseRuns=0,headMs=0,baseMs=0;
const started=performance.now();
for(const f of names){
  const inHead=existsSync(headDir+'/tests/'+f),inBase=existsSync(baseDir+'/tests/'+f);
  const h=inHead?run(headDir,f):null;
  const b=h&&!h.ok&&inBase?run(baseDir,f):null;
  if(h){headRuns++;headMs+=h.ms;}
  if(b){baseRuns++;baseMs+=b.ms;}
  let verdict;
  if(!inHead) verdict='removed';
  else if(h.ok) verdict='pass';
  else if(b&&!b.ok) verdict='known failure on base (not a regression)';
  else {verdict='REGRESSION';bad++;}
  console.log(verdict.padEnd(42),clean(f).replace(/\n/g,' '),'head_ms='+String(h?.ms??'-'),'base_ms='+String(b?.ms??'-'));
  if(h&&!h.ok)diagnostic('candidate',h.result);
  if(b&&!b.ok)diagnostic('baseline',b.result);
}
console.log('VALIDATION TIMING head_suites='+headRuns+' base_suites='+baseRuns+' head_ms='+headMs+' base_ms='+baseMs+' elapsed_ms='+Math.round(performance.now()-started));
console.log(bad?'RESULT FAIL '+bad+' regression(s)':'RESULT PASS '+names.length+' suites');
process.exit(bad?1:0);
