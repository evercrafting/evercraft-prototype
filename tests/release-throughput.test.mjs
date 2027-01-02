import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {gateReceipt,stalePendingProgress} from '../.github/release/gate-receipt.mjs';
import {waitForOtherHeadChecks} from '../.github/release/head-checks.mjs';
import {sweep} from '../.github/release/sweep.mjs';
import {reviewReadiness} from '../.github/release/review-readiness.mjs';

const repo='evercrafting/evercraft-prototype', old='a'.repeat(40), main='b'.repeat(40), head='c'.repeat(40);
const pending=(reason='checking policy, tests and other checks')=>({context:'evercraft/release-gate',state:'pending',creator:{login:'github-actions[bot]'},target_url:'https://github.com/'+repo+'/actions/runs/1234',description:gateReceipt(old,reason)});
test('recover only trusted old-base progress, never owner holds or same-base receipts',()=>{
  assert.equal(stalePendingProgress({status:pending(),repo,main}),true);
  for(const status of [pending('draft: mark ready for review to release'),pending('WAIT_LIVE: previous production revision unverified'),pending('native owner review required: policy'),{...pending(),state:'failure'},{...pending(),creator:{login:'other'}},{...pending(),target_url:'https://github.com/other/repo/actions/runs/1'},{...pending(),description:'checking policy, tests and other checks'}]){
    assert.equal(stalePendingProgress({status,repo,main}),false);
  }
  assert.equal(stalePendingProgress({status:pending(),repo,main:old}),false);
});
test('sweep recovers abandoned progress only when opted in, behind and no active gate',async()=>{
  for(const scenario of [{expected:1},{active:true,expected:0},{opted:false,expected:0},{behind:0,expected:0},{status:pending('native owner review required: file'),expected:0}]){
    let writes=0;
    const api=async(path,opt)=>{
      if(path.endsWith('/git/ref/heads/main'))return {object:{sha:main}};
      if(path.includes('release-gate.yml/runs?'))return {workflow_runs:scenario.active?[{display_title:'Gate PR 12',status:'in_progress'}]:[]};
      if(path.includes('/pulls?'))return [{number:12,state:'open',draft:false,base:{ref:'main'},head:{sha:head,ref:'work/feature',repo:{full_name:repo}},user:{id:7},auto_merge:scenario.opted===false?null:{}}];
      if(path.endsWith('/status'))return {statuses:[scenario.status||pending()]};
      if(path.includes('/compare/'))return {behind_by:scenario.behind??1};
      if(path.endsWith('/dispatches')){assert.equal(opt.method,'POST');writes++;return null;}
      throw Error('unexpected '+path);
    };
    await sweep({api,repo,log:()=>{},verify:async()=>true});assert.equal(writes,scenario.expected,JSON.stringify(scenario));
  }
});
test('stale head stops before reading checks; stale base stops bounded waiting',async()=>{
  const open={check_runs:[{name:'mobile',status:'in_progress',details_url:'https://github.com/x/y/actions/runs/4/job/6'}]};
  let reads=0,waits=0,current=true;
  const result=await waitForOtherHeadChecks({api:async()=>{reads++;return open},repo,head,runId:'123',isCurrent:async()=>current,sleep:async()=>{waits++;current=false}});
  assert.equal(result.stale,true);assert.equal(reads,1);assert.equal(waits,1);
  const superseded=await waitForOtherHeadChecks({api:async()=>{throw Error('should not read')},repo,head,runId:'123',isCurrent:async()=>false});
  assert.equal(superseded.stale,true);
});
test('superseded final writer performs zero mutations, even if new head exists',()=>{
  const fixture="data:text/javascript;base64,"+Buffer.from(`globalThis.fetch=async(url,opt)=>{if(opt?.method&&opt.method!=='GET')throw Error('unexpected mutation');if(String(url).endsWith('/pulls/12'))return Response.json({state:'open',head:{sha:'${head}'}});throw Error('unexpected read '+url);}`).toString('base64');
  const result=spawnSync(process.execPath,['--import',fixture,'.github/release/gate.mjs'],{encoding:'utf8',timeout:10000,env:{...process.env,PR:'12',GITHUB_REPOSITORY:repo,GH_TOKEN:'fixture',TESTED_HEAD:old,TESTED_MAIN:main}});
  assert.equal(result.status,0,result.stderr+result.stdout);assert.match(result.stdout,/leaving new head untouched/);
});
test('mobile shards preserve both engine checks and every original mandatory entry point',()=>{
  const yaml=readFileSync('.github/workflows/installed-username-onboarding.yml','utf8');
  for(const name of ['installed-social-full-screen','installed-signout-brand','home-responsive','library-responsive','recovery-service-worker']){
    assert.equal([...yaml.matchAll(new RegExp('node tests/'+name+'\\.browser\\.cjs','g'))].length+(name==='recovery-service-worker'?Number(yaml.includes('tests/recovery-service-worker.browser.cjs')):0),1,name);
  }
  assert.equal((yaml.match(/device: \['iPhone 13', 'Pixel 7'\]/g)||[]).length,4);
  assert.match(yaml,/mobile:\s*\n\s*needs: \[social-and-viewer, signout-and-recovery, additive-browser-regressions\]/);
  assert.match(yaml,/SOCIAL_RESULT: \$\{\{ needs\.social-and-viewer\.result \}\}/);
  assert.match(yaml,/SIGNOUT_RESULT: \$\{\{ needs\.signout-and-recovery\.result \}\}/);
  assert.match(yaml,/REGISTRY_RESULT: \$\{\{ needs\.additive-browser-regressions\.result \}\}/);
  assert.ok(yaml.includes('test "$SOCIAL_RESULT" = success'));assert.ok(yaml.includes('test "$SIGNOUT_RESULT" = success'));
  assert.ok(yaml.includes('test "$REGISTRY_RESULT" = success'));
  assert.match(yaml,/timeout --signal=TERM --kill-after=5s "\$registry_budget" node \.github\/release\/run-mobile-regressions\.mjs/);
  assert.match(yaml,/inputs\.responsive-layout == true \|\| steps\.layout-scope\.outputs\.required == 'yes'/);
  assert.match(yaml,/always\(\) && matrix\.device == 'Pixel 7'/);
  assert.ok(yaml.includes('test "$(ip -o link show | cut -d: -f2 | xargs)" = lo'));
});

test('mobile aggregate really rejects any unsuccessful, missing or cancelled shard',()=>{
  const yaml=readFileSync('.github/workflows/installed-username-onboarding.yml','utf8');
  const aggregate=yaml.split('  mobile:\n')[1];
  assert.match(aggregate,/if: \$\{\{ always\(\) \}\}/);
  assert.doesNotMatch(aggregate,/continue-on-error/);
  const shell=aggregate.split('        run: |\n')[1].trim();
  const variables=['SOCIAL_RESULT','SIGNOUT_RESULT','REGISTRY_RESULT'];
  for(const result of ['success','failure','cancelled','skipped','']){
    for(const key of variables){
      const env=Object.fromEntries(variables.map(name=>[name,'success']));
      if(result)env[key]=result;else delete env[key];
      const actual=spawnSync('bash',['-c',shell],{env:{PATH:process.env.PATH,...env},encoding:'utf8'});
      assert.equal(actual.status===0,result==='success',key+' '+(result||'missing'));
    }
  }
});
test('separate registry runner uses the same candidate, both browsers, and no optional admission',()=>{
  const yaml=readFileSync('.github/workflows/installed-username-onboarding.yml','utf8');
  const harness=readFileSync('tests/installed-signout-brand.browser.cjs','utf8');
  const registry=yaml.split('  additive-browser-regressions:\n')[1].split('  mobile:\n')[0];
  const signout=yaml.split('  signout-and-recovery:\n')[1].split('  additive-browser-regressions:\n')[0];
  assert.match(registry,/ref: \$\{\{ inputs\.ref \}\}/);
  assert.match(registry,/persist-credentials: false/);
  assert.match(registry,/device: \['iPhone 13', 'Pixel 7'\]/);
  assert.match(registry,/fail-fast: false/);
  assert.doesNotMatch(registry,/continue-on-error|^\s*if:/m);
  assert.match(registry,/EVERCRAFT_QA_ENGINE=webkit[\s\S]+EVERCRAFT_QA_ENGINE=chromium/);
  assert.ok(registry.includes('export EVERCRAFT_SIGNIN_DEVICE="$EVERCRAFT_SOCIAL_DEVICE"'));
  assert.match(registry,/export EVERCRAFT_QA_ENGINE=webkit[\s\S]*?registry_budget=720s[\s\S]*?else[\s\S]*?export EVERCRAFT_QA_ENGINE=chromium[\s\S]*?registry_budget=360s/);
  assert.match(harness,/timeout:engine==='webkit'\?720000:360000,env:\{\.\.\.process\.env,EVERCRAFT_QA_ENGINE:engine\}/);
  assert.match(signout,/node tests\/installed-signout-brand\.browser\.cjs --required-registry-shard/);
  assert.match(harness,/if\(!\(process\.argv\.length===3&&process\.argv\[2\]==='--required-registry-shard'\)\)\{[\s\S]+run-mobile-regressions\.mjs[\s\S]+assert\.equal\(additions\.status,0/);
  assert.equal((yaml.match(/--required-registry-shard/g)||[]).length,1);
});

test('ordinary drafts never request native owner review and moved candidates stop the read-only wait',async()=>{
  let draft=true,current=head;
  const api=async path=>path.endsWith('/pulls/12')?{state:'open',draft,user:{id:123,type:'User'},base:{ref:'main'},head:{sha:current,repo:{full_name:repo}}}:{object:{sha:main}};
  const scope={api,repo,pr:12,head,base:main,runId:'123',verify:async()=>{throw Error('not ready')}};
  const rejected=await reviewReadiness({...scope,wait:async()=>{throw Error('draft must not wait')}});assert.equal(rejected.ok,false);
  draft=false;
  const moved=await reviewReadiness({...scope,wait:async({isCurrent})=>{assert.equal(await isCurrent(),true);current=old;assert.equal(await isCurrent(),false);return {ok:false,stale:true}}});assert.equal(moved.stale,true);
});
test('read-only readiness polls before serialized release for routine and sensitive candidates; owner gate remains sensitive only',()=>{
  const yaml=readFileSync('.github/workflows/release-gate.yml','utf8');
  const readiness=yaml.split('  review-readiness:\n')[1].split('  sensitive-review:\n')[0];
  const sensitive=yaml.split('  sensitive-review:\n')[1].split('  release-gate:\n')[0];
  const writer=yaml.split('  release-gate:\n')[1];
  assert.ok(readiness.includes("needs.resolve.outputs.pr != ''"));assert.ok(readiness.includes("(github.run_attempt == 1 || (github.run_attempt == 2 && needs.resolve.outputs.sensitive == 'yes'))"));
  assert.ok(sensitive.includes("needs.resolve.outputs.sensitive == 'yes'"));assert.ok(sensitive.includes("needs.review-readiness.result == 'success'"));
  assert.ok(writer.includes('review-readiness, sensitive-review]'));assert.ok(writer.includes('group: release-merge'));
});
