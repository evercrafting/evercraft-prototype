import test from 'node:test';
import assert from 'node:assert/strict';
import {admitPagesCustody} from '../.github/release/pages-custody-admission.mjs';
const repo='evercrafting/evercraft-prototype',sha='a'.repeat(40),runId='123',old='b'.repeat(40);
const steps=['Acquire the durable cross-repository normal-promotion lease','Revalidate lease, current revision and source immediately before provider mutation','Publish the exact approved build artifact','Verify provider acceptance and both live origins including ordinary cache keys while fenced','Release only after complete successful provider and ordinary byte verification'];
function fixture({mode='legacy',run={},verify={},status={},workflow={},jobs,jobPatch={},missingStep=-1,truncate=false}={}){
 const common={head_sha:sha,head_branch:'main',repository:{full_name:repo},head_repository:{full_name:repo},status:'completed',conclusion:'success',run_attempt:1};
 const actions={...common,id:123,path:'.github/workflows/pages-coordinated-publish.yml',workflow_id:42,event:'push'};
 const publisher={...(mode==='legacy'?{...common,id:123,path:'dynamic/pages/pages-build-deployment',workflow_id:436475175,event:'dynamic'}:actions),...run};
 const verifier={...(mode==='legacy'?{...common,id:456,path:'.github/workflows/release-verify.yml',workflow_id:454769455,event:'push'}:actions),...verify};
 let js=jobs??['build',mode==='legacy'?'deploy':'publish'].map(name=>({name,run_id:123,run_attempt:1,status:'completed',conclusion:'success',...(name==='publish'?{steps:steps.map((name,i)=>({name,status:'completed',conclusion:i===missingStep?'failure':'success'})),...jobPatch}:{})}));
 return async url=>{
  if(url.endsWith('/status'))return {statuses:[{context:'evercraft/production-verify',state:'success',creator:{login:'github-actions[bot]'},target_url:'https://github.com/'+repo+'/actions/runs/'+verifier.id,...status}]};
  if(url.endsWith('/runs/123')){
   // For Actions the status points to the publication run itself.
   return mode==='workflow'?{...publisher,...verify}:publisher;
  }
  if(url.endsWith('/runs/456'))return verifier;
  if(url.includes('/actions/workflows/'))return {id:42,path:actions.path,state:'active',...workflow};
  if(url.includes('/jobs?'))return {total_count:js.length+(truncate?1:0),jobs:js};
  // Custody must not require current source/main/live state for historical bytes.
  throw Error('unexpected metadata URL');
 };
}
const admit=opts=>admitPagesCustody({api:fixture(opts),repo,sha,runId});
test('old legacy and new Actions archives require their own independently exact protected publication',async()=>{
 assert.deepEqual(await admit({mode:'legacy'}),{mode:'legacy',verify_run:'456'});
 assert.deepEqual(await admit({mode:'workflow'}),{mode:'workflow',verify_run:'123'});
});
test('fails closed on wrong repo, SHA, fork, unsuccessful or stale publication, or rerun',async()=>{
 for(const run of [{head_sha:old},{head_repository:{full_name:'other/repo'}},{head_branch:'work/qa'},{run_attempt:2},{status:'in_progress'},{conclusion:'failure'},{path:'fake'},{workflow_id:99},{event:'push'}])await assert.rejects(admit({run}));
 await assert.rejects(admitPagesCustody({api:fixture(),repo:'other/repo',sha,runId}));
});
test('legacy build cannot use unrelated or forged verification',async()=>{
 for(const verify of [{head_sha:old},{workflow_id:42},{path:'.github/workflows/pages-coordinated-publish.yml'},{conclusion:'failure'}])await assert.rejects(admit({verify}));
 for(const status of [{state:'pending'},{creator:{login:'untrusted'}},{target_url:'https://github.com/other/repo/actions/runs/456'}])await assert.rejects(admit({status}));
 await assert.rejects(admit({truncate:true}));
 await assert.rejects(admit({jobs:[{name:'build',run_id:123,run_attempt:1,status:'completed',conclusion:'success'}]}));
});
test('coordinated custody refuses skipped lease, wrong workflow ID, missing job, pending or substituted receipt',async()=>{
 for(let i=0;i<steps.length;i++)await assert.rejects(admit({mode:'workflow',missingStep:i}));
 for(const change of [{jobPatch:{run_id:456}},{jobPatch:{run_attempt:2}},{jobPatch:{steps:[]}},{workflow:{id:99}},{workflow:{state:'disabled_manually'}},{status:{target_url:'https://github.com/'+repo+'/actions/runs/456'}},{truncate:true},{run:{run_attempt:2}}])await assert.rejects(admit({mode:'workflow',...change}));
});
