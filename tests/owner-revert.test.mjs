import test from 'node:test';
import assert from 'node:assert/strict';
import {ownerRevertIntent,exactOwnerRevert} from '../.github/release/owner-revert.mjs';
const repo='evercrafting/evercraft-prototype',main='a'.repeat(40),target='b'.repeat(40),head='c'.repeat(40),tree='d'.repeat(40);
const pr={state:'open',draft:false,user:{id:363277990,login:'evercrafting',type:'User'},title:'Revert "Latest release"',base:{ref:'main'},head:{repo:{full_name:repo},ref:'revert-968-change',sha:head}};
const fixture=(changes={})=>async path=>{
 if(path.endsWith('/git/commits/'+main))return {sha:main,parents:[{sha:target}],...changes.bad};
 if(path.endsWith('/git/commits/'+head))return {sha:head,parents:[{sha:main}],tree:{sha:tree},...changes.candidate};
 if(path.endsWith('/git/commits/'+target))return {sha:target,tree:{sha:tree}};
 if(path.endsWith('/status'))return {statuses:[{context:'evercraft/production-verify',state:'success',creator:{login:'github-actions[bot]'},target_url:'https://github.com/'+repo+'/actions/runs/123',...changes.status}]};
 if(path.endsWith('/runs/123'))return {id:123,workflow_id:454769455,path:'.github/workflows/release-verify.yml',status:'completed',conclusion:'success',head_sha:target,head_branch:'main',event:'workflow_dispatch',repository:{full_name:repo},head_repository:{full_name:repo},...changes.run};
 if(path.endsWith('/git/ref/heads/main'))return {object:{sha:changes.ref||main}};
 throw Error('unexpected API '+path);
};
const check=(changes={},overrides={})=>exactOwnerRevert({api:fixture(changes),repo,p:pr,main,sensitive:false,...overrides});
test('owner native revert exactly restoring prior verified tree can recover even when current live verification failed',async()=>assert.equal(await check(),true));
test('reject changes to target, tree, parent, main or trusted historical proof',async()=>{for(const c of [{bad:{parents:[]}},{candidate:{parents:[{sha:target}]}},{candidate:{tree:{sha:main}}},{status:{state:'failure'}},{run:{head_sha:main}},{run:{workflow_id:1}},{ref:target}])assert.equal(await check(c),false);});
test('reject non-owner, spoof, fork, draft and sensitive paths',async()=>{for(const p of [{...pr,user:{...pr.user,id:1}},{...pr,user:{...pr.user,type:'Bot'}},{...pr,head:{...pr.head,repo:{full_name:'other/repo'}}},{...pr,draft:true},{...pr,title:'ordinary PR'}])assert.equal(await check({}, {p}),false);assert.equal(await check({}, {sensitive:true}),false);assert.equal(ownerRevertIntent(pr,'another/repo'),false);});
