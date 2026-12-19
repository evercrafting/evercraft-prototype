import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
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
    for(const [name,body] of Object.entries(files))writeFileSync(join(root,side,'tests',name),body);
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
