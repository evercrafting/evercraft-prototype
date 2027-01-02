import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {redirectDirectRelease} from '../.github/release/direct-dispatch-admission.mjs';
import {gateReceipt} from '../.github/release/gate-receipt.mjs';
const repo='evercrafting/evercraft-prototype',pr=1213,main='a'.repeat(40),old='b'.repeat(40),head='c'.repeat(40),runId='53179882354';
const owner={id:363277990,login:'evercrafting',type:'User'};
const bot={id:41898282,login:'github-actions[bot]',type:'Bot'};
const p={number:pr,state:'open',draft:false,user:owner,title:'Improve signed-in reload',body:'',labels:[],
 base:{ref:'main'},head:{sha:head,ref:'magi/account-reload',repo:{full_name:repo}},changed_files:1};
const run={id:Number(runId),workflow_id:454769454,path:'.github/workflows/release-gate.yml',display_title:'Gate PR '+pr,
 head_branch:'main',head_sha:main,event:'workflow_dispatch',run_attempt:1,repository:{full_name:repo},
 head_repository:{full_name:repo},actor:owner,triggering_actor:owner,created_at:'2027-01-01T18:22:13Z'};
const receipt=(base=main,state='failure')=>({context:'evercraft/release-gate',creator:{login:'github-actions[bot]'},state,
 description:gateReceipt(base,'standard checks did not pass on this exact head: std-mobile=failure'),
 target_url:'https://github.com/'+repo+'/actions/runs/53174729281',created_at:'2027-01-01T18:20:00Z'});
const scope={repo,pr,p,main,runId,run,statuses:[]};
test('fresh ready direct owner release and stale trusted terminal receipt yield to existing sweep',()=>{
 assert.equal(redirectDirectRelease(scope),true);
 for(const result of ['failure','error','success'])assert.equal(redirectDirectRelease({...scope,statuses:[receipt(old,result)]}),true);
});
test('direct guard preserves trusted sweep, native rollback intent, diagnostics and exact retries',()=>{
 for(const altered of [
  {...scope,run:{...run,actor:bot,triggering_actor:bot}},
  {...scope,p:{...p,draft:true}},
  {...scope,p:{...p,title:'Revert "bad release"',head:{...p.head,ref:'revert-1205-deck-dock'}}},
  {...scope,p:{...p,body:'Review only; do not deploy'}},
  {...scope,run:{...run,run_attempt:2}},
  {...scope,statuses:[receipt(main)]},
  {...scope,statuses:[receipt(old,'pending')]},
  {...scope,statuses:[{...receipt(old),creator:{login:'untrusted'}}]},
  {...scope,statuses:[{...receipt(old),target_url:'https://example.org/fake'}]},
  {...scope,statuses:[{...receipt(old),description:'legacy status'}]},
  {...scope,statuses:null}
 ])assert.equal(redirectDirectRelease(altered),false,JSON.stringify(altered));
});
test('unverified scope and actor metadata do not change existing diagnostics',()=>{
 for(const patch of [
  {id:1},{workflow_id:1},{path:'other.yml'},{display_title:'Gate PR 1111'},
  {head_sha:head},{head_branch:'other'},{event:'pull_request'},{repository:{full_name:'other/repo'}},
  {head_repository:{full_name:'other/repo'}},{actor:{...owner,id:123}},{triggering_actor:bot}
 ])assert.equal(redirectDirectRelease({...scope,run:{...run,...patch}}),false,JSON.stringify(patch));
 assert.equal(redirectDirectRelease({...scope,run:null}),false);
});
function invoke(t,{candidate=p,metadata=run,statuses=[],allowResolution=false}={}){
 const root=mkdtempSync(join(tmpdir(),'ec-direct-admission-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const output=join(root,'output'),summary=join(root,'summary');
 writeFileSync(output,'');writeFileSync(summary,'');
 const paths={
  ['pulls/'+pr]:candidate,'git/ref/heads/main':{object:{sha:main}},
  ['commits/'+head+'/status']:{statuses},['actions/runs/'+runId]:metadata
 };
 if(allowResolution){
  paths['compare/'+main+'...'+head]={behind_by:0};paths['pulls/'+pr+'/files?per_page=100&page=1']=[{filename:'app.js',status:'modified'}];
 }
 const resolver=new URL('../.github/release/resolve.mjs',import.meta.url).href;
 const js='const paths='+JSON.stringify(paths)+';globalThis.fetch=async(url,opt)=>{if(opt?.method&&opt.method!=="GET")throw Error("Unexpected mutation");const key=url.split("repos/'+repo+'/")[1];if(!(key in paths))throw Error("Unexpected "+key);return {ok:true,json:async()=>paths[key]}};await import('+JSON.stringify(resolver)+');';
 const result=spawnSync(process.execPath,['--input-type=module','--eval',js],{encoding:'utf8',timeout:10000,
  env:{...process.env,GITHUB_REPOSITORY:repo,PR:String(pr),GH_TOKEN:'fixture',GITHUB_RUN_ID:runId,GITHUB_SHA:main,GITHUB_OUTPUT:output,GITHUB_STEP_SUMMARY:summary}});
 assert.equal(result.status,0,result.stderr+result.stdout);
 return {output:readFileSync(output,'utf8'),log:result.stdout,summary:readFileSync(summary,'utf8')};
}
test('resolver emits empty candidate before any expensive check for direct ready release',t=>{
 const r=invoke(t);assert.equal(r.output,'pr=\n');assert.match(r.log,/yielding to the existing serialized sweep/);assert.equal(r.summary,'');
 const stale=invoke(t,{statuses:[receipt(old)]});assert.equal(stale.output,'pr=\n');
});
test('trusted sweep and genuine later current-base diagnostic retain exact resolution',t=>{
 for(const input of [{metadata:{...run,actor:bot,triggering_actor:bot}},{statuses:[receipt(main)]}]){
  const r=invoke(t,{...input,allowResolution:true});assert.match(r.output,/^pr=1213$/m);assert.match(r.output,/^sensitive=no$/m);assert.match(r.summary,/Release candidate scope/);
 }
});
