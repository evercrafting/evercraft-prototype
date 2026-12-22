import test from 'node:test';
import assert from 'node:assert/strict';
import {pagesSource,admitActionsPublisher,readProviderAcceptance} from '../.github/release/pages-source-admission.mjs';
const repo='evercrafting/evercraft-prototype',sha='1'.repeat(40),other='2'.repeat(40);
const fake=({mode='workflow',head=sha,provider='succeed',build=sha,branch='main'}={})=>async path=>{
 assert(path.startsWith('repos/'+repo+'/'));
 if(path.endsWith('/pages'))return {build_type:mode,source:{branch,path:'/'}};
 if(path.endsWith('/git/ref/heads/main'))return {object:{sha:head}};
 if(path.includes('/pages/builds?'))return [{status:'built',commit:build}];
 if(path.endsWith('/pages/deployments/'+sha))return {status:provider};
 throw Error('unexpected read: '+path);
};
test('publisher is default off and refuses a branch-based source',async()=>{
 await assert.rejects(admitActionsPublisher({api:fake(),repo,sha,workflowSha:sha,enabled:false}),/disabled/);
 await assert.rejects(admitActionsPublisher({api:fake({mode:'legacy'}),repo,sha,workflowSha:sha,enabled:true}),/legacy/);
});
test('Actions admission verifies workflow and live main SHA',async()=>{
 const args={api:fake(),repo,sha,workflowSha:sha,enabled:true};
 assert.deepEqual(await admitActionsPublisher(args),{sha,mode:'workflow'});
 await assert.rejects(admitActionsPublisher({...args,workflowSha:other}),/revision/);
 await assert.rejects(admitActionsPublisher({...args,api:fake({head:other})}),/superseded/);
 await assert.rejects(admitActionsPublisher({...args,repo:'other/repo'}),/unexpected/);
});
test('both provider modes require exact readback, not merely a successful old build',async()=>{
 assert.equal(await readProviderAcceptance({api:fake(),repo,sha,mode:'workflow'}),true);
 assert.equal(await readProviderAcceptance({api:fake({provider:'deployment_in_progress'}),repo,sha,mode:'workflow'}),false);
 assert.equal(await readProviderAcceptance({api:fake({mode:'legacy'}),repo,sha,mode:'legacy'}),true);
 assert.equal(await readProviderAcceptance({api:fake({mode:'legacy',build:other}),repo,sha,mode:'legacy'}),false);
 await assert.rejects(readProviderAcceptance({api:fake({mode:'legacy'}),repo,sha,mode:'workflow'}),/changed/);
 await assert.rejects(readProviderAcceptance({api:fake({head:other}),repo,sha,mode:'workflow'}),/superseded/);
});
test('unrecognized source and wrong legacy branch refuse admission',async()=>{
 await assert.rejects(pagesSource({api:fake({mode:'unknown'}),repo}),/unverified/);
 await assert.rejects(pagesSource({api:fake({mode:'legacy',branch:'other'}),repo}),/legacy/);
});
