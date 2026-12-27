import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {gateReceipt,unchangedAutomaticFailure} from '../.github/release/gate-receipt.mjs';

const repo='evercrafting/evercraft-prototype',head='a'.repeat(40),main='b'.repeat(40),newHead='c'.repeat(40);
const receipt=reason=>({context:'evercraft/release-gate',state:'failure',
  creator:{login:'github-actions[bot]'},target_url:'https://github.com/'+repo+'/actions/runs/1234',
  description:gateReceipt(main,reason)});
const known=receipt('standard checks did not pass on this exact head: std-mobile=failure');
test('only trusted unchanged test failures suppress automatic replay',()=>{
  for(const reason of ['unit suites failed or regressed on the merge with main (see run)',
    'standard checks did not pass on this exact head: std-mobile=failure','check failed: mobile']){
    assert.equal(unchangedAutomaticFailure({status:receipt(reason),repo,main}),true);
  }
  for(const reason of ['native owner review required: .github/release/resolve.mjs','draft: mark ready for review to release',
    'WAIT_LIVE: previous production revision unverified','other checks still running after 30 min: mobile',
    'conflicts with main: author integration is required','gate error: incident']){
    assert.equal(unchangedAutomaticFailure({status:receipt(reason),repo,main}),false,reason);
  }
  for(const patch of [{creator:{login:'someone'}},{creator:null},{context:'other'},{state:'success'},{state:'pending'},
    {target_url:'https://github.com/other/repo/actions/runs/1234'},{target_url:'https://github.com/'+repo+'/actions/runs/1234/extra'},
    {description:'check failed: mobile'},{description:gateReceipt(newHead,'check failed: mobile')}])
    assert.equal(unchangedAutomaticFailure({status:{...known,...patch},repo,main}),false,JSON.stringify(patch));
  assert.equal(unchangedAutomaticFailure({status:known,repo,main:newHead}),false);
  assert.equal(unchangedAutomaticFailure({status:null,repo,main}),false);
});

function resolveFixture({manual=false,currentHead=head,base=main,status=known,statusError=false,draft=false,user={id:123,type:'User'}}={}){
  const dir=mkdtempSync(join(tmpdir(),'ec-replay-'));
  const out=join(dir,'output'),summary=join(dir,'summary');
  const fixture={repo,head,main:base,currentHead,status,statusError,draft,user};
  const preload="data:text/javascript;base64,"+Buffer.from(`
    const f=${JSON.stringify(fixture)};
    const p=h=>({number:12,state:'open',draft:f.draft,user:f.user,base:{ref:'main'},head:{sha:h,repo:{full_name:f.repo}},changed_files:1});
    globalThis.fetch=async url=>{
      const path=String(url).replace('https://api.github.com/','');
      if(path===('repos/'+f.repo+'/commits/'+f.head+'/pulls'))return Response.json([p(f.head)]);
      if(path.endsWith('/pulls/12'))return Response.json(p(f.currentHead));
      if(path.endsWith('/git/ref/heads/main'))return Response.json({object:{sha:f.main}});
      if(path.endsWith('/status'))return f.statusError?new Response('',{status:503}):Response.json({statuses:f.status?[f.status]:[]});
      if(path.includes('/compare/'))return Response.json({behind_by:0});
      if(path.includes('/pulls/12/files?'))return Response.json([{filename:'app.js',status:'modified'}]);
      throw Error('unexpected fixture read '+path);
    };
  `).toString('base64');
  try{
    const result=spawnSync(process.execPath,['--import',preload,'.github/release/resolve.mjs'],{
      encoding:'utf8',timeout:10000,
      env:{...process.env,GITHUB_REPOSITORY:repo,GH_TOKEN:'fixture',GITHUB_OUTPUT:out,GITHUB_STEP_SUMMARY:summary,
        PR:manual?'12':'',WR_SHA:head,WR_REPO:repo}
    });
    assert.equal(result.status,0,result.stderr+result.stdout);
    return {output:readFileSync(out,'utf8'),log:result.stdout};
  }finally{rmSync(dir,{recursive:true,force:true});}
}

test('automatic resolver emits no candidate before mandatory jobs on exact known failure',()=>{
  const r=resolveFixture();
  assert.equal(r.output,'pr=\n');assert.match(r.log,/Unchanged automatic failed candidate/);
});
test('stale signal does not restart the newer head',()=>{
  const r=resolveFixture({currentHead:newHead});
  assert.equal(r.output,'pr=\n');assert.match(r.log,/Outdated automatic signal/);
});
test('explicit dispatch, changed base and inconclusive receipts execute normal resolution',()=>{
  for(const scenario of [{manual:true},{base:newHead},{status:null},{statusError:true},
    {status:{...known,creator:{login:'unknown'}}},{status:receipt('native owner review required: path')}]) {
      const r=resolveFixture(scenario);
      assert.match(r.output,/^pr=12$/m,JSON.stringify(scenario));
      assert.match(r.output,new RegExp('^head='+head+'$','m'));
      assert.match(r.output,/^sensitive=no$/m);
  }
});

test('automatic draft signals never spend full release checks for ordinary authors',()=>{
  const r=resolveFixture({draft:true,status:null});assert.equal(r.output,'pr=\n');assert.match(r.log,/Draft has not been marked ready/);
  for(const scenario of [{draft:true,manual:true,status:null},{draft:true,user:{id:368116457,type:'Bot'},status:null},{draft:false,status:null}])assert.match(resolveFixture(scenario).output,/^pr=12$/m);
});
