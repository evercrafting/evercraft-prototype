import test from 'node:test';import assert from 'node:assert/strict';import {verifiedLiveBaseline} from '../.github/release/live-baseline.mjs';
const repo='evercrafting/evercraft-prototype',main='a'.repeat(40),old='b'.repeat(40);
const fixture=({status={},run={},builds=[{status:'built',commit:main}],ref=main}={})=>async path=>{
 if(path.endsWith('/pages'))return {build_type:'legacy',source:{branch:'main',path:'/'}};
 if(path.endsWith('/status'))return {statuses:[{context:'evercraft/production-verify',state:'success',creator:{login:'github-actions[bot]'},target_url:'https://github.com/'+repo+'/actions/runs/123',...status}]};
 if(path.endsWith('/runs/123'))return {id:123,workflow_id:454769455,path:'.github/workflows/release-verify.yml',status:'completed',conclusion:'success',head_sha:main,head_branch:'main',event:'push',repository:{full_name:repo},head_repository:{full_name:repo},...run};
 if(path.includes('/pages/builds?'))return builds;if(path.endsWith('/git/ref/heads/main'))return {object:{sha:ref}};throw Error('unexpected API');
};
test('only an exact completed production verification plus latest built Pages and current main is eligible',async()=>{assert(await verifiedLiveBaseline({api:fixture(),repo,main}));});
test('rejects missing, failed, pending, forged and stale receipts and moving main',async()=>{for(const change of [{status:{state:'pending'}},{status:{state:'failure'}},{status:{creator:{login:'untrusted'}}},{status:{target_url:'https://github.com/elsewhere/repo/actions/runs/123'}},{run:{workflow_id:99}},{run:{path:'.github/workflows/untrusted.yml'}},{run:{head_sha:old}},{run:{conclusion:'failure'}},{run:{status:'in_progress'}},{builds:[{status:'built',commit:old}]},{ref:old}])assert.equal(await verifiedLiveBaseline({api:fixture(change),repo,main}),false);assert.equal(await verifiedLiveBaseline({api:async()=>{throw Error('unavailable')},repo,main}),false);});

test('missing optional status creator still requires independently pinned trusted run',async()=>{assert(await verifiedLiveBaseline({api:fixture({status:{creator:undefined}}),repo,main}));assert.equal(await verifiedLiveBaseline({api:fixture({status:{creator:undefined},run:{workflow_id:99}}),repo,main}),false);});

