import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {sensitivePaths} from '../.github/release/sensitive-review.mjs';
import {MOBILE_REGRESSION_DIR,runMobileRegressions,isMobileRegressionPath} from '../.github/release/run-mobile-regressions.mjs';
const name='tests/mobile-regressions/card-chrome-handoff.browser.cjs';
test('routine feature and fix releases may add independent locked browser cases without owner review',()=>{
  assert.deepEqual(sensitivePaths([
    {filename:'app.js',status:'modified'},
    {filename:'styles.css',status:'modified'},
    {filename:name,status:'added'},
    {filename:'tests/new-motion.test.cjs',status:'added'},
  ]),[]);
  assert.equal(isMobileRegressionPath(name),true);
});
test('no registered test can be edited, deleted, renamed, replaced, or shadowed without sensitive review',()=>{
  for(const status of ['modified','removed','renamed','changed',undefined])
    assert.deepEqual(sensitivePaths([{filename:name,status}]),[name]);
  assert.ok(sensitivePaths([{filename:'tests/elsewhere.browser.cjs',previous_filename:name,status:'renamed'}]).includes(name));
  assert.ok(sensitivePaths([{filename:name,previous_filename:'tests/old.browser.cjs',status:'added'}]).includes(name));
  for(const filename of ['tests/mobile-regressions','tests/mobile-regressions/package.json','tests/mobile-regressions/sub/other.browser.cjs','tests/mobile-regressions/.hidden.browser.cjs','tests/mobile-regressions/other.browser.cjs\n']){
    assert.equal(isMobileRegressionPath(filename),false,filename);
    assert.deepEqual(sensitivePaths([{filename,status:'added'}]),[filename]);
  }
  for(const filename of ['.github/release/run-mobile-regressions.mjs','.github/release/sensitive-review.mjs','.github/workflows/installed-username-onboarding.yml','tests/installed-signout-brand.browser.cjs','tests/card-browse-density.browser.cjs','tests/viewer-shared-transition.browser.cjs','tests/support/local-home-screen.cjs','tests/mobile-regression-lane.test.mjs','tests/card-chrome-handoff.test.cjs'])
    assert.deepEqual(sensitivePaths([{filename,status:'modified'}]),[filename]);
});
function fixture(fn){
  const root=mkdtempSync(join(tmpdir(),'evercraft-mobile-regression-'));
  const dir=join(root,MOBILE_REGRESSION_DIR);
  mkdirSync(dir,{recursive:true});
  try{return fn(root,dir)}finally{rmSync(root,{recursive:true,force:true})}
}
const silent=()=>{};
test('all new and established browser cases actually execute on each engine, in separate child processes',()=>fixture((root,dir)=>{
  for(const name of ['zebra.browser.cjs','alpha.browser.cjs'])
    writeFileSync(join(dir,name),`if(!["webkit","chromium"].includes(process.env.EVERCRAFT_QA_ENGINE))process.exit(1);require("node:fs").appendFileSync("evidence",process.env.EVERCRAFT_QA_ENGINE+":"+require("node:path").basename(__filename)+"\\n")`);
  for(const engine of ['webkit','chromium'])assert.equal(runMobileRegressions(root,{engine,log:silent}),2);
  assert.equal(readFileSync(join(root,'evidence'),'utf8'),'webkit:alpha.browser.cjs\nwebkit:zebra.browser.cjs\nchromium:alpha.browser.cjs\nchromium:zebra.browser.cjs\n');
}));
test('nonzero exit, invalid engine, missing registry, unknown file, and symlink fail closed',()=>fixture((root,dir)=>{
  assert.throws(()=>runMobileRegressions(root,{engine:'webkit',log:silent}),/Missing/);
  const file=join(dir,'fail.browser.cjs');
  writeFileSync(file,'process.exit(17)');
  assert.throws(()=>runMobileRegressions(root,{engine:'webkit',log:silent}),/failed on webkit: 17/);
  assert.throws(()=>runMobileRegressions(root,{engine:'other',log:silent}),/Invalid/);
  writeFileSync(join(dir,'package.json'),'{}');
  assert.throws(()=>runMobileRegressions(root,{engine:'chromium',log:silent}),/Invalid mobile regression registry entry/);
  rmSync(join(dir,'package.json'));
  symlinkSync(file,join(dir,'link.browser.cjs'));
  assert.throws(()=>runMobileRegressions(root,{engine:'chromium',log:silent}),/Invalid mobile regression registry entry/);
}));
test('a browser case cannot silently change another registered case while the suite is running',()=>fixture((root,dir)=>{
  const target=join(dir,'zebra.browser.cjs');
  writeFileSync(target,'process.exit(0)');
  writeFileSync(join(dir,'alpha.browser.cjs'),`require("node:fs").writeFileSync(${JSON.stringify(target)},"process.exit(1)")`);
  assert.throws(()=>runMobileRegressions(root,{engine:'webkit',log:silent}),/registry changed during execution/);
}));
test('existing protected cross-engine job runs the new lane in addition to the prior suites',()=>{
  const harness=readFileSync('tests/installed-signout-brand.browser.cjs','utf8');
  const workflow=readFileSync('.github/workflows/installed-username-onboarding.yml','utf8');
  assert.ok(harness.indexOf("artwork-profile-readiness.browser.cjs")<harness.indexOf("run-mobile-regressions.mjs"));
  assert.match(harness,/run-mobile-regressions\.mjs'[\s\S]*?EVERCRAFT_QA_ENGINE:engine[\s\S]*?assert\.equal\(additions\.status,0/);
  assert.match(workflow,/matrix:\s*\n\s*device: \['iPhone 13', 'Pixel 7'\]/);
  assert.match(workflow,/node tests\/installed-signout-brand\.browser\.cjs/);
  // Every current-base candidate executes the same protected reusable mobile
  // suite, including additions to the registry, rather than a duplicate PR run.
  const gate=readFileSync('.github/workflows/release-gate.yml','utf8');
  const mobile=gate.match(/^  std-mobile:\n([\s\S]*?)(?=^  [a-z][a-z-]*:\s*$)/m)?.[1];
  assert.ok(mobile,'mandatory mobile job missing');
  assert.match(mobile,/needs: resolve/);
  assert.match(mobile,/needs\.resolve\.outputs\.behind == '0'/);
  assert.match(mobile,/uses: \.\/\.github\/workflows\/installed-username-onboarding\.yml/);
  assert.match(mobile,/ref: \$\{\{ needs\.resolve\.outputs\.head \}\}/);
  assert.match(gate,/STD_RESULTS:[\s\S]*?std-mobile=\$\{\{ needs\.std-mobile\.result \}\}/);
  assert.match(workflow,/^  workflow_call:/m);
  assert.match(workflow,/^  pull_request:\n    paths:\n      - '\.github\/workflows\/installed-username-onboarding\.yml'$/m);
  assert.ok(workflow.includes('contents: read'));
});

test('worker preflight diagnoses ordinary and sensitive work before opening a PR',async()=>{
  const {parseNameStatus}=await import('../.github/release/routine-preflight.mjs');
  assert.deepEqual(sensitivePaths(parseNameStatus('M\0app.js\0A\0'+name+'\0')),[]);
  assert.deepEqual(sensitivePaths(parseNameStatus('R100\0'+name+'\0tests/archive.browser.cjs\0')),[name,'tests/archive.browser.cjs'].sort());
  assert.deepEqual(sensitivePaths(parseNameStatus('M\0tests/card-browse-density.browser.cjs\0')),['tests/card-browse-density.browser.cjs']);
  assert.throws(()=>parseNameStatus('M\0file'),/Invalid/);
});
