import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join,basename} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {MOBILE_REGRESSION_DIR,MOBILE_REGRESSION_SHARDS,registryShardArgument,runMobileRegressions} from '../.github/release/run-mobile-regressions.mjs';
import {ownerReleaseIntent,ownerExplicitHold} from '../.github/release/release-intent.mjs';
import {sensitivePaths} from '../.github/release/sensitive-review.mjs';
import {sweep} from '../.github/release/sweep.mjs';
const repo='evercrafting/evercraft-prototype',main='a'.repeat(40),head='b'.repeat(40),root='repos/'+repo;
const owner={id:363277990,type:'User',login:'evercrafting'};
const pr={number:1081,state:'open',draft:false,title:'Routine visual improvement',body:'All tests passed',labels:[],user:owner,base:{ref:'main'},head:{sha:head,ref:'fix/visual',repo:{full_name:repo}},auto_merge:null,changed_files:1};
const quiet=()=>{};
test('three immutable shards cover all cases exactly once on both engines; local default remains complete',t=>{
  const dir=mkdtempSync(join(tmpdir(),'ec-shards-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,MOBILE_REGRESSION_DIR);mkdirSync(path,{recursive:true});
  const names=Array.from({length:41},(_,i)=>'case-'+String(i).padStart(2,'0')+'.browser.cjs');
  for(const name of names)writeFileSync(join(path,name),'// fixture');
  assert.equal(MOBILE_REGRESSION_SHARDS,3);
  for(const engine of ['webkit','chromium']){
    const seen=[];
    for(let shard=0;shard<MOBILE_REGRESSION_SHARDS;shard++){
      const assigned=[];
      const count=runMobileRegressions(dir,{engine,shard,log:quiet,spawn:(_exe,[file],opts)=>{
        assert.equal(opts.timeout,120000);assert.equal(opts.env.EVERCRAFT_QA_ENGINE,engine);
        assigned.push(basename(file));return {status:0};
      }});
      assert.deepEqual(assigned,names.filter((_,i)=>i%3===shard));assert.equal(count,assigned.length);
      seen.push(...assigned);
    }
    assert.equal(new Set(seen).size,41);assert.deepEqual(seen.sort(),names);
  }
  assert.equal(runMobileRegressions(dir,{engine:'webkit',log:quiet,spawn:()=>({status:0})}),41);
  for(const invalid of [-1,3,null,Infinity,'1'])assert.throws(()=>runMobileRegressions(dir,{engine:'webkit',shard:invalid}),/Invalid/);
  assert.throws(()=>runMobileRegressions(dir,{engine:'webkit',shard:0,log:quiet,spawn:()=>({status:1})}),/regression failed/);
  assert.throws(()=>runMobileRegressions(dir,{engine:'chromium',shard:0,log:quiet,spawn:()=>{
    writeFileSync(join(path,names[1]),'// modified outside active shard');return {status:0};
  }}),/registry changed/);
});

test('fourth Chromium shard covers every case once, and stays off unless the workflow asks for it',t=>{
  const dir=mkdtempSync(join(tmpdir(),'ec-shards4-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,MOBILE_REGRESSION_DIR);mkdirSync(path,{recursive:true});
  const names=Array.from({length:41},(_,i)=>'case-'+String(i).padStart(2,'0')+'.browser.cjs');
  for(const name of names)writeFileSync(join(path,name),'// fixture');
  const previous=process.env.EVERCRAFT_CHROMIUM_REGISTRY_SHARDS;
  try{
    delete process.env.EVERCRAFT_CHROMIUM_REGISTRY_SHARDS;
    assert.throws(()=>runMobileRegressions(dir,{engine:'chromium',shard:3,log:quiet,spawn:()=>({status:0})}),/Invalid/);
    process.env.EVERCRAFT_CHROMIUM_REGISTRY_SHARDS='4';
    assert.throws(()=>runMobileRegressions(dir,{engine:'webkit',shard:3,log:quiet,spawn:()=>({status:0})}),/Invalid/);
    const seen=[];
    for(let shard=0;shard<4;shard++){
      const assigned=[];
      const count=runMobileRegressions(dir,{engine:'chromium',shard,log:quiet,spawn:(_exe,[file])=>{
        assigned.push(basename(file));return {status:0};
      }});
      assert.deepEqual(assigned,names.filter((_,i)=>i%4===shard));assert.equal(count,assigned.length);
      seen.push(...assigned);
    }
    assert.equal(new Set(seen).size,41);assert.deepEqual(seen.sort(),names);
    const webkit=[];
    for(let shard=0;shard<3;shard++){
      runMobileRegressions(dir,{engine:'webkit',shard,log:quiet,spawn:(_exe,[file])=>{
        webkit.push(basename(file));return {status:0};
      }});
    }
    assert.equal(new Set(webkit).size,41);
  }finally{
    if(previous===undefined)delete process.env.EVERCRAFT_CHROMIUM_REGISTRY_SHARDS;
    else process.env.EVERCRAFT_CHROMIUM_REGISTRY_SHARDS=previous;
  }
});
test('CLI accepts only fixed shard IDs and no-argument full registry',()=>{
  assert.equal(registryShardArgument([]),undefined);
  for(let i=0;i<8;i++)assert.equal(registryShardArgument(['--shard='+i]),i);
  for(const args of [['--shard=8'],['--shard=9'],['--shard=-1'],['--shard=01'],['--shard=0','--shard=1'],['--skip']])assert.throws(()=>registryShardArgument(args),/Invalid/);
  const yaml=readFileSync('.github/workflows/installed-username-onboarding.yml','utf8');
  const matrix=yaml.split('  additive-browser-regressions:\n')[1].split('  mobile:\n')[0];
  assert.match(matrix,/device: \['iPhone 13', 'Pixel 7'\]\s+shard: \[0, 1, 2\]/);
  assert.match(matrix,/include:\s+- device: 'Pixel 7'\s+shard: 3\s+- device: 'iPhone 13'\s+shard: 3\s+- device: 'Pixel 7'\s+shard: 4\s+- device: 'iPhone 13'\s+shard: 4\s+- device: 'iPhone 13'\s+shard: 5\s+- device: 'iPhone 13'\s+shard: 6\s+- device: 'iPhone 13'\s+shard: 7\s+steps:/);
  assert.match(matrix,/EVERCRAFT_CHROMIUM_REGISTRY_SHARDS=5/);
  assert.match(matrix,/EVERCRAFT_WEBKIT_REGISTRY_SHARDS=8/);
  assert.match(matrix,/registry_budget=720s/);
  assert.match(matrix,/registry_budget=360s/);
  assert.match(matrix,/timeout-minutes: 18/);
  assert.match(matrix,/EVERCRAFT_REGISTRY_SHARD: \$\{\{ matrix\.shard \}\}/);
  assert.match(matrix,/run-mobile-regressions\.mjs --shard="\$EVERCRAFT_REGISTRY_SHARD"/);
  assert.doesNotMatch(matrix,/continue-on-error|^\s*if:/m);
  assert.match(yaml,/REGISTRY_RESULT: \$\{\{ needs\.additive-browser-regressions\.result \}\}/);
  assert.match(yaml,/test "\$REGISTRY_RESULT" = success/);
});
test('ready verified-owner PR is automatic, but draft, QA, external and explicit holds cannot opt in',()=>{
  assert.equal(ownerReleaseIntent(pr,repo),true);
  for(const p of [{...pr,draft:true},{...pr,state:'closed'},{...pr,user:{...owner,id:8}},
    {...pr,user:{...owner,type:'Bot'}},{...pr,head:{...pr.head,repo:{full_name:'other/repo'}}},
    {...pr,head:{...pr.head,ref:'qa/check'}},{...pr,number:504},{...pr,title:'Held integration'},
    {...pr,labels:[{name:'do not merge'}]},{...pr,body:'Review-only; no deployment'}])assert.equal(ownerReleaseIntent(p,repo),false,JSON.stringify(p));
  assert.equal(ownerExplicitHold({...pr,body:'Do not deploy'},repo),true);
});
test('existing sweep automatically readmits a previously evaluated behind owner PR without an auto-merge toggle; holds are excluded',async()=>{
  for(const candidate of [pr,{...pr,draft:true},{...pr,title:'Held integration'}]){
    const posts=[];
    const api=async(path,opt)=>{
      if(path.endsWith('/git/ref/heads/main'))return {object:{sha:main}};
      if(path.includes('/actions/workflows/release-gate.yml/runs?'))return {workflow_runs:[]};
      if(path.includes('/pulls?state=open'))return [candidate];
      if(path.endsWith('/status'))return {statuses:[{context:'evercraft/release-gate',state:'success',description:'passed [base:'+'c'.repeat(40)+']'}]};
      if(path.includes('/compare/'))return {behind_by:1};
      if(path.endsWith('/dispatches')){posts.push(JSON.parse(opt.body));return null;}
      throw Error('unexpected '+path);
    };
    await sweep({api,repo,log:quiet,verify:async()=>true});
    assert.equal(posts.length,candidate===pr?1:0);
  }
});
test('only exact approved notification color substitution avoids review; altered assertion or incomplete patch stays sensitive',()=>{
  const filename='tests/notifications-center.browser.cjs';
  const old=" assert.equal(skin.track,'rgb(31, 31, 31)');assert(skin.buttons.every(b=>b.w>=64&&b.h>=44&&b.border==='0px'&&b.bg===(b.selected?'rgb(44, 44, 44)':'rgba(0, 0, 0, 0)')),JSON.stringify(skin));";
  const next=old.replace('rgb(44, 44, 44)','rgb(62, 106, 225)');
  const change={filename,status:'modified',additions:1,deletions:1,patch:'@@ -83,1 +83,1 @@\n-'+old+'\n+'+next};
  assert.deepEqual(sensitivePaths([change]),[]);
  for(const bad of [{patch:undefined},{additions:2},{deletions:2},{status:'renamed',previous_filename:'tests/old.cjs'},
    {patch:change.patch.replace('b.w>=64','b.w>=1')},{patch:change.patch+'\n+// extra'},{patch:change.patch.replace('rgb(62, 106, 225)','rgb(0, 0, 0)')}])
    assert(sensitivePaths([{...change,...bad}]).includes(filename));
  assert.deepEqual(sensitivePaths([{filename:'.github/release/gate.mjs',status:'modified'}]),['.github/release/gate.mjs']);
});
test('known mandatory failure exits before standalone polling; reconciliation wakes only existing serialized dispatcher',()=>{
  const gate=readFileSync('.github/release/gate.mjs','utf8');
  assert.match(gate,/const redispatch=\(\)=>wakeAfterFailure/);
  assert.doesNotMatch(gate,/release-gate\.yml\/dispatches/);
  assert(gate.indexOf('if(stdBad.length)')<gate.indexOf('const otherChecks=await'));
  assert(gate.indexOf('if(!otherChecks.ok)')<gate.indexOf("await status('success'"));
  assert(gate.indexOf('ownerApproved({')<gate.indexOf("await status('success'"));
});
test('protected gate approves and merges exact ready owner candidate without toggle; held and failed work never merge',()=>{
  const statuses='std-rules=success std-calibration=success std-contributions=success std-role=success std-mobile=success';
  for(const scenario of ['success','failed-mobile','draft','explicit-hold','unverified-live']){
    const candidate={...pr,draft:scenario==='draft',body:scenario==='explicit-hold'?'Do not deploy':pr.body};
    const preload='data:text/javascript;base64,'+Buffer.from('const p='+JSON.stringify(candidate)+',repo='+JSON.stringify(repo)+',head='+JSON.stringify(head)+',main='+JSON.stringify(main)+',scenario='+JSON.stringify(scenario)+`;
      globalThis.fetch=async(url,opt={})=>{
        const path=String(url).replace('https://api.github.com/repos/'+repo+'/','');
        const method=opt.method||'GET';
        if(method!=='GET'){
          console.log('MUTATION',method,path,opt.body||'');
          if(path.endsWith('/merge'))return Response.json({merged:true,sha:'c'.repeat(40)});
          return Response.json({});
        }
        if(path==='pulls/'+p.number)return Response.json(p);
        if(path.startsWith('pulls/'+p.number+'/files?'))return Response.json([{filename:'app.js',status:'modified'}]);
        if(path==='git/ref/heads/main')return Response.json({object:{sha:main}});
        if(path.startsWith('compare/'))return Response.json({behind_by:0});
        if(path.includes('/check-runs?'))return Response.json({check_runs:[]});
        if(path.endsWith('/reviews?per_page=100'))return Response.json([]);
        if(path==='commits/'+main+'/status')return Response.json({statuses:[{context:'evercraft/production-verify',state:scenario==='unverified-live'?'failure':'success',creator:{login:'github-actions[bot]'},target_url:'https://github.com/'+repo+'/actions/runs/77'}]});
        if(path==='actions/runs/77')return Response.json({id:77,workflow_id:454769455,path:'.github/workflows/release-verify.yml',status:'completed',conclusion:'success',head_sha:main,head_branch:'main',event:'push',repository:{full_name:repo},head_repository:{full_name:repo}});
        if(path==='pages/builds?per_page=10')return Response.json([{status:'built',commit:main}]);
        throw Error('unexpected '+path);
      };`).toString('base64');
    const result=spawnSync(process.execPath,['--import',preload,'.github/release/gate.mjs'],{
      encoding:'utf8',timeout:10000,env:{...process.env,GITHUB_REPOSITORY:repo,GH_TOKEN:'fixture',PR:String(pr.number),TESTED_HEAD:head,TESTED_MAIN:main,
        TESTS_RESULT:'success',CONFLICT:'no',STD_RESULTS:scenario==='failed-mobile'?statuses.replace('std-mobile=success','std-mobile=failure'):statuses,
        RUN_ID:'88',RUN_URL:'https://github.com/'+repo+'/actions/runs/88',RUN_ATTEMPT:'1',SENSITIVE_REVIEW_RESULT:'skipped'}
    });
    assert.equal(result.error,undefined,result.stderr);
    const out=result.stdout;
    if(scenario==='success'){
      assert.equal(result.status,0,result.stderr+out);
      assert.match(out,/MUTATION POST pulls\/1081\/reviews/);
      assert.match(out,/MUTATION PUT pulls\/1081\/merge/);
      assert.match(out,/MUTATION POST actions\/workflows\/release-verify\.yml\/dispatches/);
    }else{
      assert.doesNotMatch(out,/MUTATION POST pulls\/1081\/reviews|MUTATION PUT pulls\/1081\/merge/);
      assert.match(out,/HOLD:/);
    }
  }
});

test('cold-raster calibration reacquisition is bounded and never retries product assertions or lowers strict controls',async()=>{
  const {runCardDensity,transientCalibrationOnly}=await import('./support/card-density-calibration-retry.cjs');
  const evidence={cold:{count:329160,mean:0.005933284724753919,changed:0,exactChanged:1953,exactBounds:[2,81,249,226]},
    header:{left:0,top:0,right:390,bottom:55},protectedTop:0,sheetPaintContained:true};
  const failure=e=>({status:1,stdout:'all preceding journeys PASS',stderr:'AssertionError [ERR_ASSERTION]: cold raster drift is not confined to the separately measured header outside the sheet/artwork: '+JSON.stringify(e)+'\n    at validateSheetRasterControls (/root/tests/support/sheet-raster-controls.cjs:10:3)\n    at sheetOcclusion (/root/tests/card-browse-density.browser.cjs:243:33)'});
  assert(transientCalibrationOnly(failure(evidence)));
  const bad=[
    {...evidence,cold:{...evidence.cold,changed:1}},
    {...evidence,cold:{...evidence.cold,mean:.2}},
    {...evidence,cold:{...evidence.cold,exactChanged:10000}},
    {...evidence,sheetPaintContained:false}
  ];
  for(const x of bad)assert(!transientCalibrationOnly(failure(x)));
  for(const x of [{...failure(evidence),status:0},{...failure(evidence),signal:'SIGTERM'},{...failure(evidence),error:Error('timeout')},
    {...failure(evidence),stdout:'DENSITY_OFFLINE_PAGEERROR'}, {...failure(evidence),stderr:'AssertionError [ERR_ASSERTION]: Expected values to be strictly equal: 1 !== 2'},
    {...failure(evidence),stderr:failure(evidence).stderr+'\nAssertionError [ERR_ASSERTION]: actual product defect'}])assert(!transientCalibrationOnly(x));
  const successes={status:0,stdout:'strict complete pass',stderr:''};
  for(const [sequence,expected,calls] of [[[failure(evidence),successes],0,2],[[failure(evidence),failure(evidence)],1,2],[[failure(bad[0]),successes],1,1]]){
    let count=0;const logs=[];const stream={write:message=>logs.push(message)};
    const r=runCardDensity('chromium',{spawn:(_exe,args,opts)=>{assert.deepEqual(args,['tests/card-browse-density.browser.cjs','chromium']);assert.equal(opts.timeout,120000);return sequence[count++]},stdout:stream,stderr:stream,log:m=>logs.push(m)});
    assert.equal(r.status,expected);assert.equal(count,calls);assert(logs.some(x=>x.includes('AssertionError')));
  }
  assert.deepEqual(sensitivePaths([{filename:'tests/support/card-density-calibration-retry.cjs',status:'modified'}]),['tests/support/card-density-calibration-retry.cjs']);
});

test('superseded gate wakes only the serial dispatcher and never touches the replacement head',()=>{
  const newHead='d'.repeat(40);
  const code='data:text/javascript;base64,'+Buffer.from('const p='+JSON.stringify({...pr,head:{...pr.head,sha:newHead}})+`;globalThis.fetch=async(url,opt={})=>{
    const path=String(url);
    if(path.endsWith('/pulls/1081'))return Response.json(p);
    if(path.endsWith('/actions/workflows/release-gate-sweep.yml/dispatches')&&opt.method==='POST'){
      console.log('WAKE',opt.body);return Response.json({});
    }
    throw Error('unexpected mutation or read '+path);
  };`).toString('base64');
  const r=spawnSync(process.execPath,['--import',code,'.github/release/gate.mjs'],{encoding:'utf8',timeout:10000,
    env:{...process.env,GITHUB_REPOSITORY:repo,GH_TOKEN:'fixture',PR:'1081',TESTED_HEAD:head,TESTED_MAIN:main,RUN_ID:'88'}});
  assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/Head moved after tests; leaving new head untouched/);
  assert.match(r.stdout,/WAKE \{"ref":"main","inputs":\{"after_run":"88"\}\}/);
  assert.doesNotMatch(r.stderr,/unexpected mutation/);
});

