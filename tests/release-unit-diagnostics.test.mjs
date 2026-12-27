import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const runner=fileURLToPath(new URL('../.github/release/run-suites.mjs',import.meta.url));
const workflow=fileURLToPath(new URL('../.github/workflows/release-gate.yml',import.meta.url));
const good='require("node:assert/strict").equal(1,1);';
const bad='require("node:assert/strict").equal(1,2,"diagnostic-marker ::error::spoof");';
function fixture(t,base,head){
  const root=mkdtempSync(join(tmpdir(),'ec-suites-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const [dir,files] of Object.entries({base,head})){
    mkdirSync(join(root,dir,'tests'),{recursive:true});
    for(const [file,source] of Object.entries(files))writeFileSync(join(root,dir,'tests',file+'.test.cjs'),source);
  }
  return spawnSync(process.execPath,[runner,join(root,'base'),join(root,'head')],{encoding:'utf8'});
}
test('all head suites run; successful baseline is not repeated; failure publishes diagnostic and timing',t=>{
  const r=fixture(t,{pass:good,regression:good},{pass:good,regression:bad,new:bad});
  assert.equal(r.status,1);assert.match(r.stdout,/REGRESSION\s+regression\.test\.cjs/);
  assert.match(r.stdout,/REGRESSION\s+new\.test\.cjs/);
  assert.match(r.stdout,/diagnostic-marker/);assert.doesNotMatch(r.stdout,/::error::/);
  assert.match(r.stdout,/VALIDATION TIMING head_suites=3 base_suites=1/);
  assert.match(r.stdout,/RESULT FAIL 2 regression/);
});
test('existing base failure still distinguished from a new regression; removed suite remains reported',t=>{
  const r=fixture(t,{known:bad,removed:good},{known:bad,passing:good});
  assert.equal(r.status,0);assert.match(r.stdout,/known failure on base \(not a regression\)\s+known/);
  assert.match(r.stdout,/removed\s+removed/);assert.match(r.stdout,/baseline failed/);
  assert.match(r.stdout,/VALIDATION TIMING head_suites=2 base_suites=1/);
});
test('trusted runner and base are checked out separately only for exact candidate; failed result survives summary',()=>{
  const y=readFileSync(workflow,'utf8'),job=y.split('\n  tests:')[1].split('\n  std-rules:')[0];
  assert.match(job,/if: needs\.resolve\.outputs\.behind == '0'\s+with:\s+ref: \$\{\{ needs\.resolve\.outputs\.main \}\}\s+path: base/);
  assert.match(job,/if: needs\.resolve\.outputs\.behind == '0'\s+with:\s+ref: \$\{\{ needs\.resolve\.outputs\.main \}\}\s+path: trusted/);assert.match(job,/if node trusted\/\.github\/release\/run-suites\.mjs base head \| tee/);
  assert.match(job,/result=\$\?[\s\S]+GITHUB_STEP_SUMMARY[\s\S]+exit "\$result"/);
});
