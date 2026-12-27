import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wakeAfterFailure,waitForGateCompletion} from '../.github/release/gate-handoff.mjs';
import {sweep} from '../.github/release/sweep.mjs';
const repo='evercrafting/evercraft-prototype',root='repos/'+repo;
const log=()=>{},base='a'.repeat(40),failed='b'.repeat(40),next='c'.repeat(40),runId='42';
const gate=(status='in_progress',extra={})=>({id:42,workflow_id:454769454,path:'.github/workflows/release-gate.yml',head_branch:'main',event:'workflow_dispatch',repository:{full_name:repo},head_repository:{full_name:repo},status,...extra});
const pr=(number,sha)=>({number,state:'open',draft:false,auto_merge:{},base:{ref:'main'},head:{sha,ref:'work/'+number,repo:{full_name:repo}},user:{id:1}});
test('terminal failure wakes only existing dispatcher, bound to predecessor ID',async()=>{
  const calls=[];assert(await wakeAfterFailure({api:async(...args)=>calls.push(args),repo,runId,log}));
  assert.deepEqual(calls,[[root+'/actions/workflows/release-gate-sweep.yml/dispatches',{method:'POST',body:JSON.stringify({ref:'main',inputs:{after_run:'42'}})}]]);
  assert.equal(await wakeAfterFailure({api:async()=>{throw Error('network')},repo,runId,log}),false);
  assert.equal(await wakeAfterFailure({api:async()=>{throw Error('unexpected')},repo,runId:'bad',log}),false);
});
test('waits for exact predecessor to finish, never grants permission based on status alone',async()=>{
  let n=0,sleeps=0;
  assert(await waitForGateCompletion({api:async p=>{assert.equal(p,root+'/actions/runs/42');return gate(++n===3?'completed':'in_progress')},repo,runId,log,sleep:async()=>sleeps++}));
  assert.equal(n,3);assert.equal(sleeps,2);
  assert.equal(await waitForGateCompletion({api:async()=>gate(),repo,runId,log,attempts:2,sleep:async()=>{}}),false);
  for(const extra of [{workflow_id:123},{head_branch:'feature'},{event:'pull_request'},{head_repository:{full_name:'other/repo'}},{id:43}]){
    assert.equal(await waitForGateCompletion({api:async()=>gate('completed',extra),repo,runId,log}),false);
  }
});
test('after failed predecessor, next eligible PR advances once; unchanged failed PR stays stopped',async()=>{
  const dispatch=[];
  const api=async(path,opt)=>{
    if(path===root+'/actions/runs/42')return gate('completed');
    if(path===root+'/git/ref/heads/main')return {object:{sha:base}};
    if(path.includes('/actions/workflows/release-gate.yml/runs?'))return {workflow_runs:[]};
    if(path.includes('/pulls?state=open'))return [pr(1050,failed),pr(1052,next)];
    if(path===root+'/commits/'+failed+'/status')return {statuses:[{context:'evercraft/release-gate',state:'failure',description:'standard checks did not pass on this exact head: std-mobile=failure [base:'+base+']',creator:{login:'github-actions[bot]'},target_url:'https://github.com/'+repo+'/actions/runs/42'}]};
    if(path===root+'/commits/'+next+'/status')return {statuses:[]};
    if(path.endsWith('/dispatches')){dispatch.push(JSON.parse(opt.body));return null;}
    throw Error('unexpected '+path);
  };
  await sweep({api,repo,log,afterRun:runId,verify:async()=>true});
  assert.deepEqual(dispatch,[{ref:'main',inputs:{pr:'1052'}}]);
});
test('handoff cannot bypass other active checks or prior live proof',async()=>{
  let calls=0;
  await sweep({api:async()=>{calls++;throw Error('must not query queue')},repo,log,afterRun:runId,wait:async()=>false});
  assert.equal(calls,0);
  for(const active of [true,false]){
    const api=async(path)=>{
      if(path===root+'/git/ref/heads/main')return {object:{sha:base}};
      if(path.includes('/actions/workflows/release-gate.yml/runs?'))return {workflow_runs:active&&path.includes('status=in_progress')?[{id:43,display_title:'Gate PR 1051',status:'in_progress'}]:[]};
      if(path.includes('/pulls?state=open'))return [pr(1052,next)];
      if(path===root+'/commits/'+next+'/status')return {statuses:[]};
      throw Error('unexpected write: '+path);
    };
    await sweep({api,repo,log,afterRun:runId,wait:async()=>true,verify:async()=>false});
  }
});
