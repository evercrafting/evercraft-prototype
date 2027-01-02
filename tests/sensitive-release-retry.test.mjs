import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifySensitiveRetry,ownerApprovedOnVerifiedRetry} from '../.github/release/sensitive-retry.mjs';
import {ownerApproved} from '../.github/release/sensitive-review.mjs';
import {reviewReadiness} from '../.github/release/review-readiness.mjs';
const repo='evercrafting/evercraft-prototype',pr=1192,head='a'.repeat(40),base='b'.repeat(40),runId='53099145633';
const root='repos/'+repo,run=root+'/actions/runs/'+runId;
const scope={repo,pr,head,base,runId,attempt:'2'};
const before='2027-01-01T06:20:00Z',completed='2027-01-01T06:26:30Z',authorized='2027-01-01T06:27:00Z',retryStarted='2027-01-01T06:28:00Z';
const owner={type:'User',id:363277990},environment={name:'sensitive-release',id:31669764142,
 protection_rules:[{type:'required_reviewers',reviewers:[{type:'User',reviewer:{id:owner.id}}]}]};
const approval={state:'approved',user:owner,environments:[{id:environment.id,name:environment.name}]};
const step=name=>({name,status:'completed',conclusion:'success'});
const reviewName='Owner review PR '+pr+' head '+head+' base '+base;
const unresolvedReview='Owner review PR ${{ needs.resolve.outputs.pr }} head ${{ needs.resolve.outputs.head }} base ${{ needs.resolve.outputs.main }}';
const workflowFiles=['rules-interaction-tests','score-calibration','score-contribution-check','score-role-evidence','installed-username-onboarding'];
const referenced=workflowFiles.map(n=>({path:repo+'/.github/workflows/'+n+'.yml@'+base,sha:base,ref:'refs/heads/main'}));
function metadata(attempt){
 return {id:Number(runId),workflow_id:454769454,path:'.github/workflows/release-gate.yml',display_title:'Gate PR '+pr,
  head_branch:'main',head_sha:base,event:'workflow_dispatch',repository:{full_name:repo},head_repository:{full_name:repo},
  run_attempt:attempt,check_suite_id:143653933041,referenced_workflows:structuredClone(referenced),
  status:attempt===1?'completed':'in_progress',conclusion:attempt===1?'failure':null,
  run_started_at:attempt===1?before:retryStarted,updated_at:attempt===1?completed:retryStarted};
}
const job=(name,conclusion,id,attempt=1,steps=[])=>({name,conclusion,id,run_attempt:attempt,steps,
 run_id:Number(runId),head_sha:base,status:conclusion===null?'in_progress':'completed'});
const firstJobs=()=>[
 job('resolve','success',1,1,[step('Resolve the PR head and current main')]),job('tests','success',2),
 job('std-rules / test','success',3),job('std-calibration / calibration','success',4),
 job('std-contributions / score-contributions','success',5),job('std-role / role-sampling','success',6),
 job('std-mobile / social-and-viewer (iPhone 13)','success',7),job('std-mobile / signout-and-recovery (iPhone 13)','success',8),
 job('std-mobile / social-and-viewer (Pixel 7)','success',9),job('std-mobile / signout-and-recovery (Pixel 7)','success',10),
 job('std-mobile / additive-browser-regressions (Pixel 7, 0)','failure',11),job('std-mobile / additive-browser-regressions (iPhone 13, 0)','success',12),
 job('std-mobile / mobile (Pixel 7)','failure',13),job('std-mobile / mobile (iPhone 13)','failure',14),
 job('review-readiness','skipped',15),job(unresolvedReview,'skipped',16),job('release-gate','failure',17)
];
const retryJobs=phase=>[
 job('std-mobile / additive-browser-regressions (Pixel 7, 0)','success',21,2),
 job('std-mobile / mobile (Pixel 7)','success',22,2),job('std-mobile / mobile (iPhone 13)','success',23,2),
 job('review-readiness',phase==='before-review'?null:'success',24,2),
 ...(phase==='after-review'?[job(reviewName,'success',25,2,[step('Owner review receipt (no credentials or PR code)')])]:[])
];
function fixture(phase='before-review'){
 const data={
  first:metadata(1),current:metadata(2),firstJobs:firstJobs(),currentJobs:retryJobs(phase),
  reviews:phase==='after-review'?[structuredClone(approval)]:[],
  statuses:[{context:'evercraft/release-gate',creator:{login:'github-actions[bot]'},state:'failure',
   description:'standard checks did not pass on this exact head: std-mobile=failure [base:'+base+']',
   target_url:'https://github.com/'+repo+'/actions/runs/'+runId,created_at:'2027-01-01T06:26:25Z'}],
  comments:[{user:owner,created_at:authorized,updated_at:authorized,
   body:'EverCraft exact retry authorization\n'+JSON.stringify({repository:repo,pr,head,base,runId,attempt:2,failedJobs:[11],
     category:'aggregate-timeout',diagnosis:'All earlier checks passed; isolated registry runner killed at exact aggregate cap.'})}],
  p:{number:pr,state:'open',draft:false,head:{sha:head,repo:{full_name:repo}},base:{ref:'main'}},
  ref:{object:{sha:base}}
 };
 const api=async path=>{
  if(path===run+'/attempts/1')return data.first;
  if(path===run+'/attempts/2')return data.current;
  if(path===run+'/attempts/1/jobs?per_page=100')return {total_count:data.firstTotal??data.firstJobs.length,jobs:data.firstJobs};
  if(path===run+'/attempts/2/jobs?per_page=100')return {total_count:data.currentTotal??data.currentJobs.length,jobs:data.currentJobs};
  if(path===run+'/approvals')return data.reviews;
  if(path===root+'/commits/'+head+'/statuses?per_page=100')return data.statuses;
  if(path===root+'/issues/'+pr+'/comments?per_page=100')return data.comments;
  if(path===root+'/pulls/'+pr)return data.p;
  if(path===root+'/git/ref/heads/main')return data.ref;
  throw Error('unexpected API path');
 };
 return {data,api,verify:()=>verifySensitiveRetry({...scope,api,phase})};
}
test('single failed-job retry keeps prior successful dependencies and requires first fresh native review',async()=>{
 const pre=await fixture().verify();assert.equal(pre.ok,true,pre.reason);
 assert.equal(ownerApprovedOnVerifiedRetry({proof:pre,owner,environment,jobResult:'success'}),false);
 const after=await fixture('after-review').verify();assert.equal(after.ok,true,after.reason);
 assert.equal(ownerApprovedOnVerifiedRetry({proof:after,owner,environment,jobResult:'success'}),true);
 assert.equal(ownerApproved({...{owner,environment,reviews:[approval],attempt:'2',jobResult:'success'}}),false);
 assert.equal(ownerApprovedOnVerifiedRetry({proof:{ok:true,reviews:[approval]},owner,environment,jobResult:'success'}),false);
 assert.equal(ownerApprovedOnVerifiedRetry({proof:after,owner:{...owner,id:22},environment,jobResult:'success'}),false);
 assert.equal(ownerApprovedOnVerifiedRetry({proof:after,owner,environment,jobResult:'skipped'}),false);
});
test('attempt records may include carried attempt-one jobs; attempted resolver replay is not eligible',async()=>{
 const f=fixture();f.data.currentJobs.push(...f.data.firstJobs.filter(j=>j.conclusion==='success'));
 assert.equal((await f.verify()).ok,true);
 const bad=fixture();bad.data.currentJobs.push(job('resolve','success',30,2,[step('Resolve the PR head and current main')]));
 assert.equal((await bad.verify()).ok,false);
});
test('head/base, trusted workflow provenance, complete jobs and every required success are fail-closed',async()=>{
 const cases=[
  d=>d.p.head.sha='c'.repeat(40),d=>d.ref.object.sha='c'.repeat(40),d=>d.p.base.ref='other',
  d=>d.current.workflow_id=99,d=>d.current.head_sha=head,d=>d.first.run_attempt=2,d=>d.current.event='pull_request',
  d=>d.current.repository.full_name='other/repo',d=>d.current.check_suite_id=2,
  d=>d.current.referenced_workflows[0].sha=head,d=>d.current.referenced_workflows.pop(),
  d=>d.current.run_started_at=completed,d=>d.first.conclusion='success',
  d=>d.firstJobs[0].conclusion='failure',d=>d.firstJobs[0].steps=[],
  d=>d.firstTotal=99,d=>d.currentTotal=99,d=>d.currentJobs[0].run_id=42,d=>d.currentJobs[0].head_sha=head,
  d=>d.currentJobs[0].conclusion='failure',d=>d.currentJobs.shift(),d=>d.currentJobs[0].conclusion='skipped',
  d=>d.firstJobs[2].conclusion='failure',d=>d.currentJobs.push(job('std-mobile / extra','success',30,2)),
  d=>d.currentJobs.push({...d.currentJobs[0],id:31}),d=>d.firstJobs[3].id=d.firstJobs[2].id,
  d=>d.statuses=[],d=>d.statuses[0].creator.login='evercrafting',d=>d.statuses[0].target_url+='1',
  d=>d.statuses[0].description=d.statuses[0].description.replace(base,head),
  d=>d.statuses[0].created_at=retryStarted,d=>d.statuses[0].state='success'
 ];
 for(const mutate of cases){const f=fixture();mutate(f.data);assert.equal((await f.verify()).ok,false,mutate.toString());}
});
test('authorization must be from the authorized identity, after failure, exact job list and before retry',async()=>{
 const cases=[d=>d.comments=[],d=>d.comments[0].user={...owner,id:2},d=>d.comments[0].user={...owner,type:'Bot'},
  d=>d.comments[0].created_at=before,d=>d.comments[0].created_at=retryStarted,d=>d.comments[0].updated_at=retryStarted,
  d=>d.comments[0].body=d.comments[0].body.replace(head,base),d=>d.comments[0].body=d.comments[0].body.replace('"failedJobs":[11]','"failedJobs":[13]'),
  d=>d.comments[0].body=d.comments[0].body.replace('"attempt":2','"attempt":3'),
  d=>d.comments[0].body=d.comments[0].body.replace('aggregate-timeout','blind-retry')];
 for(const mutate of cases){const f=fixture();mutate(f.data);assert.equal((await f.verify()).ok,false,mutate.toString());}
});
test('previous review, previous decision or stale approval never authorizes the retry',async()=>{
 for(const mutate of [
  d=>d.firstJobs.find(j=>j.name===unresolvedReview).conclusion='success',
  d=>d.firstJobs.find(j=>j.name===unresolvedReview).steps=[step('review')],
  d=>d.firstJobs.find(j=>j.name==='review-readiness').conclusion='success',
  d=>d.reviews=[approval],
  d=>d.currentJobs.push(job(reviewName,'success',25,2,[step('Owner review receipt (no credentials or PR code)')]))
 ]){const f=fixture();mutate(f.data);assert.equal((await f.verify()).ok,false,mutate.toString());}
 for(const mutate of [
  d=>d.reviews=[],d=>d.reviews=[approval,approval],d=>d.currentJobs.pop(),
  d=>d.currentJobs.at(-1).name=reviewName.replace(head,base),
  d=>d.currentJobs.at(-1).run_attempt=1,d=>d.currentJobs.at(-1).conclusion='skipped',
  d=>d.currentJobs.at(-1).steps=[],d=>d.currentJobs.find(j=>j.name==='review-readiness').conclusion='failure'
 ]){const f=fixture('after-review');mutate(f.data);assert.equal((await f.verify()).ok,false,mutate.toString());}
 const f=fixture('after-review');f.data.reviews[0].state='rejected';const result=await f.verify();
 assert.equal(ownerApprovedOnVerifiedRetry({proof:result,owner,environment,jobResult:'success'}),false);
});
test('no later attempt, incomplete API response or API outage can authorize review',async()=>{
 const f=fixture();assert.equal((await verifySensitiveRetry({...scope,api:f.api,attempt:'3',phase:'before-review'})).ok,false);
 assert.equal((await verifySensitiveRetry({...scope,api:async()=>{throw Error('unavailable')},phase:'before-review'})).ok,false);
});
test('readiness guards the retry before invoking the ordinary independent checks and live-baseline verification',async()=>{
 const f=fixture();let called=0;
 const options={...scope,sensitive:true,api:f.api,wait:async()=>{called++;return {ok:true}},verify:async()=>true};
 assert.equal((await reviewReadiness(options)).ok,true);assert.equal(called,1);
 f.data.reviews=[approval];assert.equal((await reviewReadiness(options)).ok,false);assert.equal(called,1);
 assert.equal((await reviewReadiness({...options,sensitive:false})).ok,false);assert.equal(called,1);
});
test('workflow keeps mandatory dependencies and only native review with guarded readiness; final writer independently checks proof',()=>{
 const yaml=readFileSync('.github/workflows/release-gate.yml','utf8'),gate=readFileSync('.github/release/gate.mjs','utf8');
 const readiness=yaml.split('  review-readiness:\n')[1].split('  sensitive-review:\n')[0],review=yaml.split('  sensitive-review:\n')[1].split('  release-gate:\n')[0];
 for(const text of [readiness,review])for(const std of ['tests','std-rules','std-calibration','std-contributions','std-role','std-mobile'])
  assert(text.includes('needs.'+std+".result == 'success'"),std);
 assert(readiness.includes("github.run_attempt == 2 && needs.resolve.outputs.sensitive == 'yes'"));
 assert(review.includes("needs.review-readiness.result == 'success'"));assert(review.includes('environment: sensitive-release'));
 assert(gate.indexOf("phase:'after-review'")<gate.indexOf("await status('success'"));
 assert(gate.indexOf('ownerApprovedOnVerifiedRetry({proof')<gate.indexOf("await status('success'"));
});

// The expanded post-1191 matrix has 4 WebKit and 5
// Chromium shards. Preserve all earlier test cases; exercise seven additional
// real job identities and fail each missing/failed retry individually.
function expandedMatrix(phase='before-review',webkitCount=4){
 const f=fixture(phase);
 const extras=[];
 for(const [device,count] of [['iPhone 13',webkitCount],['Pixel 7',5]]){
  for(let shard=1;shard<count;shard++){
   extras.push(job('std-mobile / additive-browser-regressions ('+device+', '+shard+')','success',100+extras.length));
  }
 }
 f.data.firstJobs.push(...extras);
 return {f,extras};
}
test('expanded mandatory 4/5 topology verifies only truly green carried jobs',async()=>{
 const {f,extras}=expandedMatrix();
 assert.equal(extras.length,7);
 assert.equal(f.data.firstJobs.filter(j=>j.name.startsWith('std-mobile / additive-browser-regressions')).length,9);
 assert.equal((await f.verify()).ok,true);
 const final=expandedMatrix('after-review').f;
 const proof=await final.verify();assert.equal(proof.ok,true);
 assert.equal(ownerApprovedOnVerifiedRetry({proof,owner,environment,jobResult:'success'}),true);
 for(let i=0;i<extras.length;i++){
  const {f:bad,extras:jobs}=expandedMatrix();jobs[i].conclusion='failure';
  const original=bad.data.comments[0];
  const marker=original.body.indexOf('\n');
  const auth=JSON.parse(original.body.slice(marker+1));auth.failedJobs.push(jobs[i].id);
  original.body=original.body.slice(0,marker+1)+JSON.stringify(auth);
  assert.equal((await bad.verify()).ok,false,'unrerun failed shard '+jobs[i].name);
  bad.data.currentJobs.push(job(jobs[i].name,'success',200+i,2));
  assert.equal((await bad.verify()).ok,true,'explicitly approved actual passing retry '+jobs[i].name);
 }
});
test('accelerated mandatory 8/5 topology verifies every additional WebKit shard independently',async()=>{
 const {f,extras}=expandedMatrix('before-review',8);
 assert.equal(extras.length,11);
 assert.equal(f.data.firstJobs.filter(j=>j.name.startsWith('std-mobile / additive-browser-regressions')).length,13);
 assert.equal((await f.verify()).ok,true);
 for(let i=0;i<extras.length;i++){
  const {f:bad,extras:jobs}=expandedMatrix('before-review',8);
  jobs[i].conclusion='failure';
  const original=bad.data.comments[0],marker=original.body.indexOf('\n');
  const auth=JSON.parse(original.body.slice(marker+1));auth.failedJobs.push(jobs[i].id);
  original.body=original.body.slice(0,marker+1)+JSON.stringify(auth);
  assert.equal((await bad.verify()).ok,false,'unrerun failed shard '+jobs[i].name);
  bad.data.currentJobs.push(job(jobs[i].name,'success',200+i,2));
  assert.equal((await bad.verify()).ok,true,'documented actual passing retry '+jobs[i].name);
 }
});
