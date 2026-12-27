import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {queuedBeforeFailure} from '../.github/release/gate-receipt.mjs';
const repo='evercrafting/evercraft-prototype',main='a'.repeat(40),head='b'.repeat(40),runId='42';
const status={context:'evercraft/release-gate',state:'failure',description:'unit suites failed or regressed on the merge with main [base:'+main+']',creator:{login:'github-actions[bot]'},target_url:'https://github.com/'+repo+'/actions/runs/41',created_at:'2026-12-27T03:43:30Z'};
const run={id:42,workflow_id:454769454,path:'.github/workflows/release-gate.yml',head_branch:'main',head_sha:main,event:'workflow_dispatch',run_attempt:1,repository:{full_name:repo},head_repository:{full_name:repo},created_at:'2026-12-27T03:43:20Z'};
test('only a verified pre-failure queued duplicate is suppressed',()=>{
  const scope={status,repo,main,runId,run};
  assert.equal(queuedBeforeFailure(scope),true);
  for(const partial of [{created_at:'2026-12-27T03:43:31Z'},{created_at:status.created_at},{created_at:'bad'},{id:43},{workflow_id:123},{head_sha:head},{run_attempt:2},{head_repository:{full_name:'other/repo'}}])
    assert.equal(queuedBeforeFailure({...scope,run:{...run,...partial}}),false);
  for(const partial of [{creator:{login:'worker'}},{description:'source conflict [base:'+main+']'},{description:'unit suites failed [base:'+head+']'},{target_url:'https://github.com/'+repo+'/actions/runs/42'},{created_at:null}])
    assert.equal(queuedBeforeFailure({...scope,status:{...status,...partial}}),false);
});
const resolver=new URL('../.github/release/resolve.mjs',import.meta.url).href;
function invoke(t,{prState='open',previous=null,currentRun=run,files=[]}={}){
  const root=mkdtempSync(join(tmpdir(),'ec-resolve-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const output=join(root,'out'),summary=join(root,'summary');writeFileSync(output,'');writeFileSync(summary,'');
  const pr={state:prState,head:{sha:head,repo:{full_name:repo}},base:{ref:'main'},draft:false,changed_files:files.length,user:{login:'owner'},created_at:'2026-12-27T03:00:00Z'};
  const paths={'pulls/1054':pr,'git/ref/heads/main':{object:{sha:main}},['commits/'+head+'/status']:{statuses:previous?[previous]:[]},['actions/runs/'+runId]:currentRun,['compare/'+main+'...'+head]:{behind_by:0},'pulls/1054/files?per_page=100&page=1':files};
  const js='const paths='+JSON.stringify(paths)+';globalThis.fetch=async url=>{const key=url.split("repos/'+repo+'/")[1];if(!(key in paths))throw Error("Unexpected "+key);return {ok:true,json:async()=>paths[key]}};await import('+JSON.stringify(resolver)+');';
  const result=spawnSync(process.execPath,['--input-type=module','--eval',js],{encoding:'utf8',env:{...process.env,PR:'1054',GITHUB_REPOSITORY:repo,GH_TOKEN:'mock',GITHUB_RUN_ID:runId,GITHUB_OUTPUT:output,GITHUB_STEP_SUMMARY:summary}});
  return {result,output:readFileSync(output,'utf8'),summary:readFileSync(summary,'utf8')};
}
test('closed PR resolves empty without looking up scope variables',t=>{
  const r=invoke(t,{prState:'closed'});assert.equal(r.result.status,0,r.result.stderr);assert.equal(r.output,'pr=\n');
});
test('queued duplicate exits before validation; later dispatch still resolves exact candidate',t=>{
  const r=invoke(t,{previous:status});assert.equal(r.result.status,0,r.result.stderr);assert.equal(r.output,'pr=\n');
  const later=invoke(t,{previous:status,currentRun:{...run,created_at:'2026-12-27T03:43:31Z'}});
  assert.equal(later.result.status,0,later.result.stderr);assert.match(later.output,/pr=1054/);assert.match(later.summary,/Release candidate scope/);
});
test('sensitive candidate retains existing owner-review summary and classification',t=>{
  const r=invoke(t,{files:[{filename:'.github/workflows/release-gate.yml',status:'modified'}]});
  assert.equal(r.result.status,0,r.result.stderr);assert.match(r.output,/sensitive=yes/);
  assert.match(r.summary,/Release candidate scope/);assert.match(r.summary,/Owner review scope/);
});
