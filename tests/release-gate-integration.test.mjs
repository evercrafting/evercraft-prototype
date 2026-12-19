// Exercise the actual protected merge script against a closed in-memory fake API.
// Every unexpected request throws; no credentials, network, or repository writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const gate=fileURLToPath(new URL('../.github/release/gate.mjs',import.meta.url));
const main='a'.repeat(40),head='b'.repeat(40),merged='c'.repeat(40);
const fake=String.raw`
const c=JSON.parse(process.env.GATE_FIXTURE);
const main='a'.repeat(40),head='b'.repeat(40),merged='c'.repeat(40);
let didMerge=false;
globalThis.fetch=async(url,opt={})=>{
  const p=new URL(url).pathname.replace(/^\/repos\/example\/repo\//,'');
  const method=opt.method||'GET',body=opt.body?JSON.parse(opt.body):null;
  console.log('FAKE_API '+JSON.stringify({method,p,body}));
  let value;
  if(p==='pulls/1'&&method==='GET')value={state:didMerge?'closed':'open',draft:c.draft,labels:c.hold?[{name:'hold'}]:[],head:{sha:head,ref:'work/fixture',repo:{full_name:'example/repo'}},base:{ref:'main'},user:{id:123,login:'fixture',type:'User'},auto_merge:{},merged:didMerge,merge_commit_sha:didMerge?merged:null};
  else if(p==='pulls/1/files')value=[{filename:'app.js'}];
  else if(p==='commits/'+head+'/check-runs')value={check_runs:[]};
  else if(p==='git/ref/heads/main')value={object:{sha:main}};
  else if(p==='commits/'+main+'/status')value={sha:main,statuses:[{context:'evercraft/production-verify',state:c.receipt,creator:{login:'github-actions[bot]'},description:'live build serves '+main.slice(0,12)+' (16 origin/file checks verified)'}]};
  else if(p==='compare/'+main+'...'+head)value={behind_by:0};
  else if(p==='statuses/'+head&&method==='POST')value={};
  else if(p==='pulls/1/reviews'&&method==='GET')value=[];
  else if(p==='pulls/1/reviews'&&method==='POST')value={};
  else if(p==='pulls/1/merge'&&method==='PUT'){didMerge=true;value={merged:true,sha:merged};}
  else if(p==='pages/builds'&&method==='POST')value={};
  else if(p==='actions/workflows/release-verify.yml/dispatches'&&method==='POST')value={};
  else if(p==='actions/workflows/release-gate-sweep.yml/dispatches'&&method==='POST')value={};
  else throw Error('UNEXPECTED API '+method+' '+p);
  return {ok:true,text:async()=>JSON.stringify(value)};
};
`;
function run(t,fixture){
  const dir=mkdtempSync(join(tmpdir(),'ec-gate-integration-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const importFile=join(dir,'fake-api.mjs');writeFileSync(importFile,fake);
  const r=spawnSync(process.execPath,['--import',pathToFileURL(importFile).href,gate],{
    encoding:'utf8',timeout:12000,env:{PATH:process.env.PATH,HOME:process.env.HOME,
      GITHUB_REPOSITORY:'example/repo',GH_TOKEN:'fixture-not-a-secret',PR:'1',GATE_FIXTURE:JSON.stringify(fixture),
      RELEASES_ENABLED:fixture.enabled?'true':'false',TESTED_HEAD:head,TESTED_MAIN:main,TESTS_RESULT:'success',CONFLICT:'no',
      STD_RESULTS:'std-rules=success std-calibration=success std-contributions=success std-role=success std-mobile=success',RUN_URL:'https://fixture.invalid/run',RUN_ID:'1'}
  });
  const actions=(r.stdout||'').split('\n').filter(l=>l.startsWith('FAKE_API ')).map(l=>JSON.parse(l.slice(9)));
  return {status:r.status,output:r.stdout+'\n'+r.stderr,actions};
}
function noRelease(r){
  assert.equal(r.status,0,r.output);
  assert.equal(r.actions.some(a=>a.method!=='GET'&&!a.p.startsWith('statuses/')),false,r.output);
  assert.equal(r.actions.some(a=>a.body?.state==='success'),false,r.output);
}
test('actual gate cannot approve or merge during owner freeze or draft state',t=>{
  const frozen=run(t,{enabled:false,draft:false,receipt:'success'});noRelease(frozen);assert.match(frozen.output,/global production hold/);
  const draft=run(t,{enabled:true,draft:true,receipt:'success'});noRelease(draft);assert.match(draft.output,/draft: mark ready/);
  const held=run(t,{enabled:true,draft:false,hold:true,receipt:'success'});noRelease(held);assert.match(held.output,/PR release hold label/);
});
test('actual gate cannot merge while previous production is pending or failed',t=>{
  for(const receipt of ['pending','failure']){
    const r=run(t,{enabled:true,draft:false,receipt});noRelease(r);assert.match(r.output,/awaiting production verification/);
  }
});
test('actual gate merges exact opted-in candidate only after trusted production pass, then requests verification',t=>{
  const r=run(t,{enabled:true,draft:false,receipt:'success'});
  assert.equal(r.status,0,r.output);
  const merge=r.actions.find(a=>a.p==='pulls/1/merge');
  assert.equal(merge?.body.sha,head,r.output);
  assert.ok(r.actions.some(a=>a.p==='actions/workflows/release-verify.yml/dispatches'&&a.body.inputs.sha===merged),r.output);
});
