import test from 'node:test';
import assert from 'node:assert/strict';
import {gateReceipt,receiptBase,sweepAction} from '../.github/release/gate-receipt.mjs';
import {sweep} from '../.github/release/sweep.mjs';
const A='a'.repeat(40),B='b'.repeat(40),H='c'.repeat(40),R='example/repo';
const status=(state='failure',base=A)=>({context:'evercraft/release-gate',state,description:gateReceipt(base,'actionable cause')});
test('receipt binds exact tested base and retains bounded human reason',()=>{
  const s=gateReceipt(A,'x'.repeat(180));assert.equal(s.length,140);
  assert.equal(receiptBase(s),A);assert.equal(receiptBase('legacy message'),null);
  assert.equal(receiptBase(gateReceipt('bad','missing base')),null);
});
test('unchanged terminal decisions never cause sweep retry; a new eligible base does',()=>{
  for(const state of ['failure','error','success']){
    assert.equal(sweepAction({status:status(state),opted:true,behind:true,main:A}),null);
    assert.equal(sweepAction({status:status(state),opted:true,behind:true,main:B}),'changed-base');
    assert.equal(sweepAction({status:status(state),opted:true,behind:false,main:B}),null);
  }
  assert.equal(sweepAction({status:status('pending'),opted:true,behind:true,main:B}),null);
  assert.equal(sweepAction({status:status(),opted:false,behind:true,main:B}),null);
  assert.equal(sweepAction({status:null,opted:false,behind:false,main:A}),'first-evaluation');
  assert.equal(sweepAction({status:{state:'failure',description:'legacy'},opted:true,behind:true,main:B}),'changed-base');
});
function pr(n=42,opts={}){
  return {number:n,state:'open',base:{ref:'main'},head:{repo:{full_name:R},ref:'work/demo',sha:H},draft:false,user:{id:8},auto_merge:{},...opts};
}
function fake({main=A,prs=[pr()],runs=[],gateStatus=status(),behind=1}={}){
  const calls=[];
  const api=async(path,opt={})=>{
    calls.push({path,opt});
    if(path.endsWith('/git/ref/heads/main'))return {object:{sha:main}};
    if(path.includes('/release-gate.yml/runs?'))return {workflow_runs:runs};
    if(path.includes('/pulls?'))return prs;
    if(path.endsWith('/status'))return {statuses:gateStatus?[gateStatus]:[]};
    if(path.includes('/compare/'))return {behind_by:behind};
    if(path.endsWith('/dispatches'))return null;
    throw Error('unexpected request '+path);
  };
  return {api,calls,posts:()=>calls.filter(c=>c.opt.method==='POST'),compare:()=>calls.filter(c=>c.path.includes('/compare/'))};
}
test('actual dispatcher makes no API compare or dispatch on repeated identical base',async()=>{
  const f=fake();
  await sweep({api:f.api,repo:R,log:()=>{}});
  await sweep({api:f.api,repo:R,log:()=>{}});
  assert.equal(f.posts().length,0);assert.equal(f.compare().length,0);
});
test('changed base dispatches once per eligible PR, next receipt suppresses it',async()=>{
  const f=fake({main:B,prs:[pr(),pr()]});
  await sweep({api:f.api,repo:R,log:()=>{}});
  assert.equal(f.posts().length,1);
  assert.deepEqual(JSON.parse(f.posts()[0].opt.body),{ref:'main',inputs:{pr:'42'}});
  const next=fake({main:B,gateStatus:status('failure',B)});
  await sweep({api:next.api,repo:R,log:()=>{}});
  assert.equal(next.posts().length,0);
});
test('active runs, drafts, fork and QA candidates remain untouched; fresh independent work progresses',async()=>{
  const q=pr(43);q.head={...q.head,ref:'qa/unsafe'};
  const fork=pr(44);fork.head={...fork.head,repo:{full_name:'other/repo'}};
  const f=fake({prs:[pr(),q,fork,pr(45,{draft:true}),pr(46)],runs:[{status:'in_progress',display_title:'Gate PR 42'}],gateStatus:null});
  await sweep({api:f.api,repo:R,log:()=>{}});
  assert.equal(f.posts().length,1);
  assert.equal(JSON.parse(f.posts()[0].opt.body).inputs.pr,'46');
});
test('active SHA trigger and pending decision never dispatch another gate',async()=>{
  for(const f of [fake({runs:[{status:'queued',display_title:'Gate PR '+H}],gateStatus:null}),fake({main:B,gateStatus:status('pending')})]){
    await sweep({api:f.api,repo:R,log:()=>{}});
    assert.equal(f.posts().length,0);
  }
});
test('ambiguous comparison fails closed and does not write',async()=>{
  const f=fake({main:B,behind:null});
  await assert.rejects(sweep({api:f.api,repo:R,log:()=>{}}),/Invalid comparison/);
  assert.equal(f.posts().length,0);
});
