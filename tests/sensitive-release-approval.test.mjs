import test from 'node:test';
import assert from 'node:assert/strict';
import {changedPaths,sensitivePaths,ownerApproved,SENSITIVE_ENV} from '../.github/release/sensitive-review.mjs';
const owner={type:'User',id:123},environment={name:SENSITIVE_ENV,id:456,protection_rules:[{type:'required_reviewers',reviewers:[{type:'User',reviewer:{id:123}}]}]};
const approval={state:'approved',user:owner,environments:[{id:456,name:SENSITIVE_ENV}]};
const good={owner,environment,reviews:[approval],attempt:'1',jobResult:'success'};
test('sensitive names and rename origins are covered without gating normal work',()=>{
 assert.deepEqual(sensitivePaths([{filename:'app.js'},{filename:'x',previous_filename:'.github/workflows/a.yml'},{filename:'CNAME'},{filename:'.well-known/x'}]),['.github/workflows/a.yml','.well-known/x','CNAME']);
 assert.deepEqual(sensitivePaths([{filename:'src/main.js'},{filename:'tests/app.test.mjs'}]),[]);
});
test('tests cannot silently disappear or weaken critical release contracts',()=>{
 assert.deepEqual(sensitivePaths([
  {filename:'tests/old.test.cjs',status:'removed'},
  {filename:'archive/helper.cjs',previous_filename:'tests/support/helper.cjs',status:'renamed'},
  {filename:'tests/interaction-scroll-pacing.browser.cjs',status:'modified'},
  {filename:'tests/installed-signout-brand.browser.cjs',status:'modified'},
  {filename:'tests/ordinary.test.cjs',status:'modified'},
  {filename:'tests/new.test.cjs',status:'added'},
 ]),['tests/installed-signout-brand.browser.cjs','tests/interaction-scroll-pacing.browser.cjs','tests/old.test.cjs','tests/support/helper.cjs']);
});
test('the new motion history and artwork scheduling contracts and exact shell pins are protected',()=>{
 const critical=['tests/motion-settle.test.cjs','tests/feed-input-budget.test.cjs','tests/library-responsive.browser.cjs','tests/fullscreen-detail-return.test.cjs','tests/artwork-readiness.test.cjs','tests/shell-app-pin-compatibility.test.cjs','tests/release-generated-shell-merge.test.mjs'];
 assert.deepEqual(sensitivePaths(critical.map(filename=>({filename,status:'modified'}))),critical.slice().sort());
 assert.deepEqual(sensitivePaths(critical.map(filename=>({filename,status:'added'}))),[]);
});
test('complete paginated file list required',async()=>{
 const batch=Array.from({length:100},(_,i)=>({filename:'file'+i}));
 assert.equal((await changedPaths(async p=>p.endsWith('page=1')?batch:[{filename:'last'}],'a/b',1,101)).length,101);
 await assert.rejects(changedPaths(async()=>[{filename:'only'}],'a/b',1,2),/Incomplete/);
 await assert.rejects(changedPaths(async()=>[{filename:'dup'},{filename:'dup'}],'a/b',1,2),/Incomplete/);
 await assert.rejects(changedPaths(async()=>[],'a/b',1,3001),/bound/);
});
test('only native exact-run owner approval can admit a sensitive change',()=>{
 assert.equal(ownerApproved(good),true);
 for(const patch of [{reviews:[]},{attempt:'2'},{jobResult:'skipped'},{jobResult:'failure'},
  {reviews:[{...approval,user:{type:'User',id:124}}]},
  {reviews:[{...approval,user:{type:'Bot',id:123}}]},
  {reviews:[{...approval,state:'rejected'}]},
  {reviews:[approval,approval]},
  {reviews:[{...approval,environments:[{id:999,name:SENSITIVE_ENV}]}]},
  {environment:{...environment,protection_rules:[]}},
  {environment:{...environment,protection_rules:[{type:'required_reviewers',reviewers:[{type:'User',reviewer:{id:124}}]}]}},
  {environment:{...environment,name:'github-pages'}},{owner:{type:'Organization',id:123}}])
  assert.equal(ownerApproved({...good,...patch}),false,JSON.stringify(patch));
});
