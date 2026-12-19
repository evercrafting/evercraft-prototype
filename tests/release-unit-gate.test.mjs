import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const runner=fileURLToPath(new URL('../.github/release/run-suites.mjs',import.meta.url));
const good="const {test}=require('node:test');const assert=require('node:assert/strict');test('working',()=>assert.equal(1,1));";
const bad="const {test}=require('node:test');const assert=require('node:assert/strict');test('broken',()=>assert.equal(1,2));";
const skipped="const {test}=require('node:test');test.skip('all skipped',()=>{});";
function fixture(t,base,head){
  const root=mkdtempSync(join(tmpdir(),'ec-unit-proof-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const [side,files] of Object.entries({base,head})){
    if(files===null)continue;
    mkdirSync(join(root,side,'tests'),{recursive:true});
    for(const [name,body] of Object.entries(files)){
      const dest=join(root,side,'tests',name);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,body);
    }
  }
  const r=spawnSync(process.execPath,[runner,join(root,'base'),join(root,'head')],{encoding:'utf8',timeout:15000});
  return {status:r.status,text:r.stdout+'\n'+r.stderr};
}

test('accepts a fixed baseline failure plus a passing new suite',t=>{
  const r=fixture(t,{'original.test.cjs':bad},{'original.test.cjs':good,'new.test.cjs':good});
  assert.equal(r.status,0,r.text);assert.match(r.text,/RESULT PASS 2 suites/);
});
test('rejects unchanged baseline failure rather than certifying it',t=>{
  const r=fixture(t,{'original.test.cjs':bad},{'original.test.cjs':bad});
  assert.equal(r.status,1,r.text);assert.match(r.text,/FAILED original\.test\.cjs/);
  assert.match(r.text,/RESULT FAIL/);
});
test('rejects removed suite even when another suite passes',t=>{
  const r=fixture(t,{'original.test.cjs':good,'retained.test.cjs':good},{'retained.test.cjs':good});
  assert.equal(r.status,1,r.text);assert.match(r.text,/REMOVED REQUIRED SUITE original\.test\.cjs/);
});
test('rejects a new failed suite',t=>{
  const r=fixture(t,{'original.test.cjs':good},{'original.test.cjs':good,'new.test.cjs':bad});
  assert.equal(r.status,1,r.text);assert.match(r.text,/FAILED new\.test\.cjs/);
});
test('rejects a missing checkout, an empty suite inventory, and missing arguments',t=>{
  for(const [base,head] of [[null,{'original.test.cjs':good}],[{'original.test.cjs':good},null],[{},{}]]){
    const r=fixture(t,base,head);assert.equal(r.status,1,r.text);assert.match(r.text,/RESULT FAIL/);
  }
  const missing=spawnSync(process.execPath,[runner],{encoding:'utf8'});
  assert.equal(missing.status,1);
});
test('rejects an all-skipped suite',t=>{
  const r=fixture(t,{'original.test.cjs':good},{'original.test.cjs':skipped});
  assert.equal(r.status,1,r.text);assert.match(r.text,/passed=0/);
});

test('separates unchanged private integration inputs, never certifies the skipped contract',t=>{
  const input={'ordinary.test.cjs':good,'group-dm-full-contract.test.mjs':skipped,
    '../installed-social/pages-client-messaging.mjs':'client',
    '../installed-social/device-renewal.mjs':'renewal',
    '../installed-social/installed-ui/group-dm-transport.mjs':'transport'};
  const unchanged=fixture(t,input,input);
  assert.equal(unchanged.status,0,unchanged.text);assert.match(unchanged.text,/1 protected contract NOT RUN/);
  assert.doesNotMatch(unchanged.text,/PASS group-dm-full-contract/);
  const changed=fixture(t,input,{...input,'../installed-social/device-renewal.mjs':'different'});
  assert.equal(changed.status,1,changed.text);assert.match(changed.text,/PROTECTED INTEGRATION REQUIRED/);
  const removed={...input};delete removed['../installed-social/pages-client-messaging.mjs'];
  const missing=fixture(t,input,removed);assert.equal(missing.status,1,missing.text);
});

const twoGood="const {test}=require('node:test');test('deck loads',()=>{});test('save integrity',()=>{});";
const partialSkip="const {test}=require('node:test');test('deck loads',()=>{});test.skip('save integrity',()=>{throw Error('regression')});";
const partialTodo="const {test}=require('node:test');test('deck loads',()=>{});test.todo('save integrity');";
test('rejects partial skips and todo added to an otherwise green suite',t=>{
  for(const changed of [partialSkip,partialTodo]){const r=fixture(t,{'original.test.cjs':twoGood},{'original.test.cjs':changed});assert.equal(r.status,1,r.text);assert.match(r.text,/COVERAGE REGRESSION original\.test\.cjs/);}
});
test('rejects a reduction in individual tests in a retained suite',t=>{
  const r=fixture(t,{'original.test.cjs':twoGood},{'original.test.cjs':good});assert.equal(r.status,1,r.text);assert.match(r.text,/COVERAGE REGRESSION/);
});
test('reports an unchanged existing partial skip explicitly',t=>{
  const r=fixture(t,{'original.test.cjs':partialSkip},{'original.test.cjs':partialSkip});assert.equal(r.status,0,r.text);assert.match(r.text,/"skipped":1/);assert.match(r.text,/BASE COUNTS/);
});
test('rejects a new suite with partial skip but allows growing coverage',t=>{
  const rejected=fixture(t,{'original.test.cjs':good},{'original.test.cjs':good,'new.test.cjs':partialSkip});assert.equal(rejected.status,1,rejected.text);assert.match(rejected.text,/COVERAGE REGRESSION new\.test\.cjs/);
  const accepted=fixture(t,{'original.test.cjs':good},{'original.test.cjs':twoGood});assert.equal(accepted.status,0,accepted.text);
});
