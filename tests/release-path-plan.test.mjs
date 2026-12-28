import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('../scripts/release-path-plan.mjs',import.meta.url));
const run=(...args)=>spawnSync(process.execPath,[script,...args],{encoding:'utf8'});
test('ordinary runtime and additive browser case are planned routine, not approval',()=>{
  const r=run('--modify','app.js','--add','tests/mobile-regressions/new-dock-case.browser.cjs');
  assert.equal(r.status,0);assert.match(r.stdout,/PLANNED ROUTINE/);assert.match(r.stdout,/Exact committed preflight/);
});
test('existing protected regression and release workflow changes are planned sensitive',()=>{
  const r=run('--modify','tests/mobile-regressions/synergy-picker-artwork.browser.cjs','--modify','.github/workflows/release-gate.yml');
  assert.equal(r.status,2);assert.match(r.stdout,/synergy-picker-artwork/);assert.match(r.stdout,/release-gate\.yml/);
});
test('test retirement and rename require sensitivity; bounded new fixture pairs remain routine',()=>{
  assert.equal(run('--remove','tests/any.test.cjs').status,2);
  assert.equal(run('--rename','tests/old.test.cjs','tests/new.test.cjs').status,2);
  assert.equal(run('--add','tests/mobile-regressions/new-visual-case.browser.cjs','--add','tests/fixtures/visual-targets/new-visual-case.json').status,0);
  assert.equal(run('--add','tests/fixtures/visual-targets/new-visual-case.json').status,2);
});
test('only canonical distinct paths are accepted; existing PR metadata modification stays routine',()=>{
  for(const args of [[],['--modify','../app.js'],['--modify','/app.js'],['--add','app.js','--modify','app.js'],['--rename','app.js']])assert.equal(run(...args).status,1);
  assert.equal(run('--modify','.github/pull_request_template.md').status,0);
});
