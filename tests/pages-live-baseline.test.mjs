import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedLiveBaseline as verifiedPagesBaseline} from '../.github/release/live-baseline.mjs';
const repo='evercrafting/evercraft-prototype',main='a'.repeat(40),old='b'.repeat(40);
const names=['Acquire the durable cross-repository normal-promotion lease','Revalidate lease, current revision and source immediately before provider mutation','Publish the exact approved build artifact','Verify provider acceptance and both live origins including ordinary cache keys while fenced','Release only after complete successful provider and ordinary byte verification'];
function fixture({mode='workflow',status={},workflow={},run={},provider='succeed',built=main,head=main,brokenStep=-1,job={},count=1}={}){
 let path=mode==='workflow'?'.github/workflows/pages-coordinated-publish.yml':'.github/workflows/release-verify.yml';
 let id=mode==='workflow'?42:454769455;
 return async url=>{
 if(url.endsWith('/pages'))return {build_type:mode,source:{branch:'main',path:'/'}};
 if(url.endsWith('/status'))return {statuses:[{context:'evercraft/production-verify',state:'success',creator:{login:'github-actions[bot]'},target_url:'https://github.com/'+repo+'/actions/runs/123',...status}]};
 if(url.includes('/actions/workflows/'))return {id,path,state:'active',...workflow};
 if(url.endsWith('/runs/123'))return {id:123,workflow_id:id,path,run_attempt:1,status:'completed',conclusion:'success',head_sha:main,head_branch:'main',event:'workflow_dispatch',repository:{full_name:repo},head_repository:{full_name:repo},...run};
 if(url.includes('/jobs?'))return {total_count:count,jobs:[{name:'publish',run_id:123,run_attempt:1,status:'completed',conclusion:'success',steps:names.map((name,i)=>({name,status:'completed',conclusion:i===brokenStep?'failure':'success'})),...job}]};
 if(url.endsWith('/pages/deployments/'+main))return {status:provider};
 if(url.includes('/pages/builds?'))return [{status:'built',commit:built}];
 if(url.endsWith('/git/ref/heads/main'))return {object:{sha:head}};
 throw Error('unexpected API');
 };
}
const verify=opts=>verifiedPagesBaseline({api:fixture(opts),repo,main});
test('legacy and coordinated providers admit only their own trusted exact receipt',async()=>{
 assert.equal(await verify({mode:'legacy'}),true);
 assert.equal(await verify({mode:'workflow'}),true);
 assert.equal(await verify({mode:'legacy',run:{workflow_id:42,path:'.github/workflows/pages-coordinated-publish.yml'}}),false);
 assert.equal(await verify({mode:'workflow',run:{workflow_id:454769455,path:'.github/workflows/release-verify.yml'}}),false);
});
test('Actions provider receipt fails closed if any protected publication or verification step is missing',async()=>{
 for(let i=0;i<names.length;i++)assert.equal(await verify({brokenStep:i}),false);
 for(const change of [{job:{steps:[]}},{job:{status:'in_progress'}},{job:{run_id:99}},{job:{run_attempt:2}},{count:2},{workflow:{state:'disabled_manually'}},{workflow:{id:0}},{workflow:{path:'forged'}},{run:{head_sha:old}},{run:{workflow_id:99}},{run:{event:'pull_request'}},{provider:'deployment_in_progress'},{head:old},{status:{creator:{login:'someone'}}}])assert.equal(await verify(change),false);
});
test('legacy receipt rejects stale provider builds and wrong current main',async()=>{
 assert.equal(await verify({mode:'legacy',built:old}),false);
 assert.equal(await verify({mode:'legacy',head:old}),false);
 assert.equal(await verifiedPagesBaseline({api:async()=>{throw Error('unavailable')},repo,main}),false);
});

