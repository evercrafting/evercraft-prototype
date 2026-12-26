const assert=require('node:assert/strict');
const {test}=require('node:test');
const {mkdtempSync,writeFileSync,readFileSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {spawnSync}=require('node:child_process');
const root=join(__dirname,'..'),sha='a'.repeat(40),covered='b'.repeat(40);
function check({main=sha,second=main,seal=true,identical=false,old=false,badReceipt=false,repo='evercrafting/evercraft-prototype'}={}){
 const dir=mkdtempSync(join(tmpdir(),'commander-renewal-'));
 try{
  const receipt={proof:{consumers:{pages:{revision:covered,outcome:'verified'}}},status:{commander:{check:{verifiedAt:new Date(Date.now()-(old?13*3600000:2000)).toISOString()}}}};
  const fake=join(dir,'gh');
  writeFileSync(fake,`#!/usr/bin/env node
const fs=require('node:fs'),p=process.env.PRECHECK_LOG,args=process.argv.slice(2),u=args[1]||'';
if(args[0]==='workflow'){fs.appendFileSync(p,'dispatch '+args.join(' ')+'\\n');process.exit(0)}
if(u.endsWith('/git/ref/heads/main')){const seen=fs.existsSync(p);fs.appendFileSync(p,'ref\\n');console.log(seen?process.env.SECOND:process.env.MAIN)}
else if(u.endsWith('/status'))console.log(process.env.BAD_RECEIPT==='true'?'https://github.com/other/repo/actions/runs/123':'https://github.com/evercrafting/evercraft-prototype/actions/runs/123');
else if(u.includes('/commander/seal.json')){if(process.env.SEAL==='false')process.exit(1);console.log(process.env.RECEIPT)}
else if(u.includes('/index.html'))console.log(u.endsWith(process.env.MAIN)||process.env.IDENTICAL==='true'?'c'.repeat(40):'d'.repeat(40));
else process.exit(1);
`,{mode:0o755});
  const log=join(dir,'log'),r=spawnSync('bash',[join(root,'scripts/commander-policy/request-pages-renewal.sh')],{env:{...process.env,PATH:dir+':'+process.env.PATH,SHA:sha,VERIFY_RUN_ID:"123",BAD_RECEIPT:String(badReceipt),GITHUB_REPOSITORY:repo,MAIN:main,SECOND:second,SEAL:String(seal),IDENTICAL:String(identical),RECEIPT:Buffer.from(JSON.stringify(receipt)).toString('base64'),PRECHECK_LOG:log},encoding:'utf8'});
  let calls='';try{calls=readFileSync(log,'utf8')}catch{}
  return {status:r.status,calls,output:r.stdout+r.stderr};
 }finally{rmSync(dir,{recursive:true,force:true})}
}
test('a new verified shell requests the existing publisher exactly once',()=>{
 const r=check();assert.equal(r.status,0,r.output);assert.equal((r.calls.match(/^dispatch/gm)||[]).length,1);assert.match(r.calls,/rules-sync.yml --repo evercrafting\/evercraft-prototype --ref main -f publish_commander=true/);
});
test('same covered index skips redundant renewal; old or missing seal requests independent verification',()=>{
 assert.doesNotMatch(check({identical:true}).calls,/dispatch/);
 for(const p of [{old:true,identical:true},{seal:false}]){const r=check(p);assert.equal(r.status,0,r.output);assert.match(r.calls,/dispatch/);}
});
test('superseded revisions and wrong repositories never request publication',()=>{
 for(const p of [{main:covered},{second:covered}]){const r=check(p);assert.equal(r.status,0,r.output);assert.doesNotMatch(r.calls,/dispatch/);}
 const unverified=check({badReceipt:true});assert.notEqual(unverified.status,0);assert.doesNotMatch(unverified.calls,/dispatch/);
 const wrong=check({repo:'other/repo'});assert.notEqual(wrong.status,0);assert.doesNotMatch(wrong.calls,/dispatch/);
});
test('dispatch job requires exact production verification and separate narrow permissions',()=>{
 const workflow=readFileSync(join(root,'.github/workflows/commander-renew-after-pages.yml'),'utf8');
 const dispatch=workflow;
 assert.match(dispatch,/workflows: \["Release production verification"\]/);assert.match(dispatch,/types: \[completed\]/);assert.match(dispatch,/github.event.workflow_run.conclusion == 'success'/);assert.match(dispatch,/github.event.workflow_run.head_repository.full_name == github.repository/);
 assert.match(dispatch,/actions: write/);assert.match(dispatch,/persist-credentials: false/);
 assert.match(dispatch,/request-pages-renewal.sh/);
});
