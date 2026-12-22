// Runs every node unit suite (tests/*.test.cjs, tests/*.test.mjs, tests/sw-security.cjs) in the
// base and head checkouts. Fails on any regression: a suite passing on base that fails on head, or
// a new suite that fails. Pre-existing base failures are reported, never hidden.
import {readdirSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const [baseDir,headDir]=process.argv.slice(2);
const list=d=>existsSync(d+'/tests')?readdirSync(d+'/tests').filter(f=>/\.test\.(c|m)?js$/.test(f)||f==='sw-security.cjs').sort():[];
const run=(d,f)=>spawnSync(process.execPath,['--test','tests/'+f],{cwd:d,timeout:180000,encoding:'utf8',
  env:{PATH:process.env.PATH,HOME:process.env.HOME,CI:'1'}}).status===0;
const names=[...new Set([...list(baseDir),...list(headDir)])];
let bad=0;
for(const f of names){
  const inHead=existsSync(headDir+'/tests/'+f),inBase=existsSync(baseDir+'/tests/'+f);
  const h=inHead?run(headDir,f):null;
  // Baseline evidence is only needed to distinguish a failed existing head
  // suite from an existing baseline failure. Every head suite still runs.
  const b=inHead&&h===false&&inBase?run(baseDir,f):null;
  let verdict;
  if(!inHead) verdict='removed';
  else if(h) verdict='pass';
  else if(b===false) verdict='known failure on base (not a regression)';
  else {verdict='REGRESSION';bad++;}
  console.log(verdict.padEnd(42),f);
}
console.log(bad?'RESULT FAIL '+bad+' regression(s)':'RESULT PASS '+names.length+' suites');
process.exit(bad?1:0);
