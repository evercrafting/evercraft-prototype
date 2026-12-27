import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareDispatch,observeDispatch,observedDispatch} from '../.github/release/gate-dispatch-visibility.mjs';
const repo='evercrafting/evercraft-prototype',log=()=>{};
const row=(id,status='queued',extra={})=>({id,workflow_id:454769454,path:'.github/workflows/release-gate.yml',head_branch:'main',event:'workflow_dispatch',repository:{full_name:repo},head_repository:{full_name:repo},display_title:'Gate PR 1050',status,...extra});
const api=rows=>async()=>({workflow_runs:rows});
test('newly visible queued gate defeats conflicting filtered query; old review exceptions are narrow',async()=>{
  assert.equal(await prepareDispatch({api:api([row(42)]),repo,log}),null);
  assert.equal(await prepareDispatch({api:api([row(42,'waiting')]),repo,waiting:[42],log}) instanceof Set,true);
  assert.equal(await prepareDispatch({api:api([row(42,'in_progress')]),repo,waiting:[42],log}),null);
  await assert.rejects(prepareDispatch({api:api([row(42,'queued',{workflow_id:3})]),repo,log}),/Unverified/);
});
test('holds existing sweep lock until a new exact gate is visible',async()=>{
  const seen=await prepareDispatch({api:api([row(41,'completed')]),repo,log});
  let n=0,sleeps=0;
  const request=async()=>({workflow_runs:[row(41,'completed'),...(++n===3?[row(42)]:[])]});
  assert(await observeDispatch({api:request,repo,pr:1050,seen,log,sleep:async()=>sleeps++}));
  assert.equal(n,3);assert.equal(sleeps,2);
});
test('old run, unrelated gate, timeout and temporary API loss do not cause repeat dispatch',async()=>{
  const seen=new Set([41]);let n=0,sleeps=0;
  const request=async()=>{if(++n===1)throw Error('temporary');return {workflow_runs:[row(41,'completed'),row(43,'queued',{display_title:'Gate PR 1051'})]}};
  assert.equal(await observeDispatch({api:request,repo,pr:1050,seen,log,attempts:3,sleep:async()=>sleeps++}),false);
  assert.equal(n,3);assert.equal(sleeps,2);
});
test('production dispatch wrapper never resends on missing visibility and blocks occupied lane',async()=>{
  let posts=0;
  const request=async(path,opt)=>{if(opt?.method==='POST'){posts++;return null;}return {workflow_runs:[]};};
  assert.equal(await observedDispatch({api:request,repo,pr:1050,log,observe:async()=>false}),true);
  assert.equal(posts,1);
  assert.equal(await observedDispatch({api:api([row(42)]),repo,pr:1050,log,observe:async()=>{throw Error('must not observe')}}),false);
});
import {sweep} from '../.github/release/sweep.mjs';
test('two sequential sweeps dispatch once even when status-filtered reads lag',async()=>{
  const root='repos/'+repo,main='a'.repeat(40),head='b'.repeat(40);
  let posts=0,reads=0,visible=false;
  const api=async(path,opt)=>{
    if(path===root+'/git/ref/heads/main')return {object:{sha:main}};
    if(path.includes('/runs?status='))return {workflow_runs:[]};
    if(path.includes('/runs?event=')){
      if(posts&&++reads>=2)visible=true;
      return {workflow_runs:visible?[row(42)]:[]};
    }
    if(path.includes('/pulls?state=open'))return [{number:1050,state:'open',draft:false,auto_merge:{},base:{ref:'main'},head:{sha:head,ref:'work/1050',repo:{full_name:repo}},user:{id:1}}];
    if(path===root+'/commits/'+head+'/status')return {statuses:[]};
    if(path.endsWith('/dispatches')&&opt?.method==='POST'){posts++;return null;}
    throw Error('unexpected '+path);
  };
  const dispatchGate=args=>observedDispatch({...args,observe:a=>observeDispatch({...a,sleep:async()=>{}})});
  const args={api,repo,log,verify:async()=>true,dispatchGate};
  await sweep(args);await sweep(args);
  assert.equal(posts,1);assert.equal(visible,true);
});
test('aged exact review still allows an unrelated eligible candidate',async()=>{
  const root='repos/'+repo,main='a'.repeat(40),head='b'.repeat(40),next='c'.repeat(40);
  const pr=(number,sha)=>({number,state:'open',draft:false,auto_merge:{},base:{ref:'main'},head:{sha,ref:'work/'+number,repo:{full_name:repo}},user:{id:1}});
  let posts=0;
  const api=async(path,opt)=>{
    if(path===root+'/git/ref/heads/main')return {object:{sha:main}};
    if(path.includes('/runs?status='))return {workflow_runs:path.includes('status=waiting')?[row(42,'waiting')]:[]};
    if(path.includes('/runs?event='))return {workflow_runs:[row(42,'waiting')]};
    if(path.includes('/pulls?state=open'))return [pr(1050,head),pr(1051,next)];
    if(path.includes('/actions/runs/42/jobs'))return {jobs:[{status:'waiting',name:'Owner review PR 1050 head '+head+' base '+main,started_at:'2026-01-01T00:00:00Z'}]};
    if(path===root+'/commits/'+next+'/status')return {statuses:[]};
    if(path.endsWith('/dispatches')&&opt?.method==='POST'){assert.equal(JSON.parse(opt.body).inputs.pr,'1051');posts++;return null;}
    throw Error('unexpected '+path);
  };
  await sweep({api,repo,log,now:()=>Date.parse('2026-01-01T00:20:00Z'),verify:async()=>true,dispatchGate:args=>observedDispatch({...args,observe:async()=>false})});
  assert.equal(posts,1);
});
