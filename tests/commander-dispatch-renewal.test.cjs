const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {spawnSync}=require('node:child_process');
const root=join(__dirname,'..'), repo='evercrafting/evercraft-prototype', sha='a'.repeat(40);
const good={id:42,repository:{full_name:repo},head_repository:{full_name:repo},path:'.github/workflows/release-verify.yml',head_branch:'main',head_sha:sha,event:'workflow_dispatch',status:'completed',conclusion:'success'};
function wait(rows){
 const dir=fs.mkdtempSync(join(tmpdir(),'renew-run-'));
 try{
  fs.writeFileSync(join(dir,'gh'),`#!/usr/bin/env node
const fs=require('node:fs'), path=process.env.RUN_CALLS, rows=JSON.parse(process.env.RUN_ROWS);
if(process.argv[2]!=='api'||process.argv[3]!=='repos/evercrafting/evercraft-prototype/actions/runs/42')process.exit(1);
const count=fs.existsSync(path)?Number(fs.readFileSync(path,'utf8')):0;
fs.writeFileSync(path,String(count+1));console.log(JSON.stringify(rows[Math.min(count,rows.length-1)]));`,{mode:0o755});
  fs.writeFileSync(join(dir,'sleep'),'#!/bin/sh\nexit 0\n',{mode:0o755});
  const r=spawnSync('bash',[join(root,'scripts/commander-policy/await-pages-verification.sh')],{env:{...process.env,PATH:dir+':'+process.env.PATH,SHA:sha,VERIFY_RUN_ID:'42',GITHUB_REPOSITORY:repo,RUN_ROWS:JSON.stringify(rows),RUN_CALLS:join(dir,'calls')},encoding:'utf8'});
  return {status:r.status,count:Number(fs.readFileSync(join(dir,'calls'),'utf8')),output:r.stderr};
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
test('explicit handoff waits for the exact successful completed production receipt',()=>{
 assert.equal(wait([good]).status,0);
 const result=wait([{...good,status:'in_progress',conclusion:null},good]);
 assert.equal(result.status,0,result.output);assert.equal(result.count,2);
});
test('foreign, mismatched, failed and nonterminal receipts cannot start the publisher',()=>{
 for(const patch of [{head_sha:'b'.repeat(40)},{head_branch:'other'},{head_repository:{full_name:'other/repo'}},{repository:{full_name:'other/repo'}},{path:'other.yml'},{event:'pull_request'},{id:43},{conclusion:'failure'},{conclusion:'cancelled'}]){
  const result=wait([{...good,...patch}]);assert.notEqual(result.status,0,JSON.stringify(patch));assert.equal(result.count,1);
 }
 const pending=wait([{...good,status:'in_progress',conclusion:null}]);assert.notEqual(pending.status,0);assert.equal(pending.count,24);
});
test('manual and bot-dispatched verified releases use an explicit successor; push uses only the event child',()=>{
 const producer=fs.readFileSync(join(root,'.github/workflows/release-verify.yml'),'utf8');
 const child=fs.readFileSync(join(root,'.github/workflows/commander-renew-after-pages.yml'),'utf8');
 assert.match(producer,/request-commander-renewal:\s+needs: verify\s+if: [^\n]*github.event_name == 'workflow_dispatch'/);
 assert.match(producer,/gh workflow run commander-renew-after-pages.yml[^\n]*-f sha="\$SHA" -f verify_run_id="\$VERIFY_RUN_ID"/);
 assert.match(child,/workflow_dispatch:\s+inputs:/);
 assert.match(child,/github.event.workflow_run.event == 'push'/);
 assert.doesNotMatch(child,/github.event.workflow_run.event == 'workflow_dispatch'/);
 assert.match(child,/await-pages-verification.sh\s+bash trusted\/scripts\/commander-policy\/request-pages-renewal.sh/);
});
