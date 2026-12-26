import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,existsSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const runner=fileURLToPath(new URL('../.github/release/run-suites.mjs',import.meta.url));
function fixture(t,base,head){
  const root=mkdtempSync(join(tmpdir(),'ec-release-suites-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const [name,tests] of [['base',base],['head',head]]){
    const dir=join(root,name);mkdirSync(join(dir,'tests'),{recursive:true});
    for(const [file,pass] of Object.entries(tests)){
      writeFileSync(join(dir,'tests',file),
        "const {appendFileSync}=require('node:fs');const test=require('node:test');const assert=require('node:assert/strict');"+
        "appendFileSync('ran.txt',"+JSON.stringify(file+'\n')+");test('fixture',()=>assert.equal("+JSON.stringify(pass)+",true));");
    }
  }
  const result=spawnSync(process.execPath,[runner,join(root,'base'),join(root,'head')],{encoding:'utf8'});
  const ran=side=>existsSync(join(root,side,'ran.txt'))?readFileSync(join(root,side,'ran.txt'),'utf8').trim().split('\n'):[];
  return {result,ran};
}
test('green head executes every head suite and never runs redundant base copies',t=>{
  const f=fixture(t,{'a.test.cjs':true,'b.test.cjs':true,'old.test.cjs':true},{'a.test.cjs':true,'b.test.cjs':true,'new.test.cjs':true});
  assert.equal(f.result.status,0,f.result.stdout+f.result.stderr);
  assert.deepEqual(f.ran('head'),['a.test.cjs','b.test.cjs','new.test.cjs']);
  assert.deepEqual(f.ran('base'),[]);assert.match(f.result.stdout,/removed\s+old.test.cjs/);
});
test('failed existing suite executes baseline; passing baseline still blocks regression',t=>{
  const f=fixture(t,{'a.test.cjs':true,'b.test.cjs':true},{'a.test.cjs':false,'b.test.cjs':true});
  assert.equal(f.result.status,1);assert.match(f.result.stdout,/REGRESSION\s+a.test.cjs/);
  assert.deepEqual(f.ran('base'),['a.test.cjs']);assert.deepEqual(f.ran('head'),['a.test.cjs','b.test.cjs']);
});
test('existing baseline failure remains reported; failed new suite always blocks',t=>{
  const f=fixture(t,{'known.test.cjs':false},{'known.test.cjs':false,'new.test.cjs':false});
  assert.equal(f.result.status,1);assert.match(f.result.stdout,/known failure on base/);assert.match(f.result.stdout,/REGRESSION\s+new.test.cjs/);
  assert.deepEqual(f.ran('base'),['known.test.cjs']);assert.deepEqual(f.ran('head'),['known.test.cjs','new.test.cjs']);
});
test('existing baseline failure only retains old nonregression outcome',t=>{
  const f=fixture(t,{'known.test.cjs':false},{'known.test.cjs':false});
  assert.equal(f.result.status,0);
  assert.match(f.result.stdout,/known failure on base/);
});
