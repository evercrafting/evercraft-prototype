import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedReceipt,priorRelease,releaseEnabled} from '../.github/release/prior-release.mjs';
const main='a'.repeat(40), head='b'.repeat(40), parent='c'.repeat(40), tree='d'.repeat(40), repo='example/repo';
const status=(sha,state='success',extra={})=>({sha,statuses:[{context:'evercraft/production-verify',state,creator:{login:'github-actions[bot]'},description:'live build serves '+sha.slice(0,12)+' (16 origin/file checks verified)',...extra}]});
const makeApi=(mainStatus,opts={})=>async path=>{
  if(path.endsWith('/commits/'+main+'/status'))return mainStatus;
  if(path.endsWith('/commits/'+parent+'/status'))return opts.parentStatus??status(parent);
  if(path.endsWith('/git/commits/'+main))return {sha:main,parents:[{sha:parent}]};
  if(path.endsWith('/git/commits/'+head))return {sha:head,parents:[{sha:opts.candidateParent??main}],tree:{sha:opts.candidateTree??tree}};
  if(path.endsWith('/git/commits/'+parent))return {sha:parent,tree:{sha:tree}};
  throw Error('unexpected API lookup '+path);
};
const decide=(mainStatus,rollback=false,opts={})=>priorRelease({api:makeApi(mainStatus,opts),repo,main,head,rollback});

test('accepts only a trusted exact dual-origin receipt',()=>{
  assert.equal(verifiedReceipt(main,status(main)),true);
  for(const s of [status(main,'pending'),status(main,'failure'),status(main,'error'),status(parent),status(main,'success',{description:'live build serves '+main.slice(0,12)+' (8 files verified)'}),status(main,'success',{creator:{login:'untrusted'}}),{sha:main,statuses:[]},null])assert.equal(verifiedReceipt(main,s),false);
});
test('accepts next release only after exact current production verified',async()=>{
  assert.deepEqual(await decide(status(main)),{ok:true,kind:'verified'});
  for(const s of [status(main,'pending'),status(main,'failure'),status(parent),{sha:main,statuses:[]}])assert.equal((await decide(s)).ok,false);
});
test('allows exact restoration of previously verified artifact while current live failed',async()=>{
  assert.deepEqual(await decide(status(main,'failure'),true),{ok:true,kind:'exact rollback'});
});
test('rejects rollback-shaped branch with different tree or parent',async()=>{
  for(const opts of [{candidateTree:'e'.repeat(40)},{candidateParent:parent},{parentStatus:status(parent,'failure')}])assert.equal((await decide(status(main,'failure'),true,opts)).ok,false);
});
test('does not swallow an unavailable verification API',async()=>{
  await assert.rejects(priorRelease({api:async()=>{throw Error('network down')},repo,main,head}),/network down/);
});

test('release switch fails closed without affirmative owner setting',()=>{
  for(const v of [undefined,null,'','false','TRUE',true])assert.equal(releaseEnabled(v),false);
  assert.equal(releaseEnabled('true'),true);
});
