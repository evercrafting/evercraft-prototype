const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const gate=readFileSync(".github/workflows/release-gate.yml","utf8");
const workflow=readFileSync(".github/workflows/release-gate-sweep.yml","utf8");
test("gate groups dispatch and trigger by PR and never interrupts a running gate",()=>{
  const key="inputs.pr || github.event.workflow_run.pull_requests[0].number || github.event.workflow_run.head_sha";
  assert.equal(gate.split(key).length-1,2);
  assert.ok(gate.includes("run-name: Gate PR "));
  assert.doesNotMatch(gate,/cancel-in-progress: true/);
  assert.match(gate,/group: release-merge/);
  // Exercise the trusted dispatcher invoked by the workflow, not the old
  // shell grep implementation which was replaced by exact-base receipts.
  assert.match(workflow,/run: node \.github\/release\/sweep\.mjs/);
  assert.match(workflow,/group: release-gate-sweep/);
});
test("sweep defers every new candidate while an exact-base gate is active",async()=>{
  const {sweep}=await import("../.github/release/sweep.mjs");
  const sha="c".repeat(40),main="a".repeat(40),repo="example/repo";
  for(const [active,skip] of [[["Gate PR 12"],true],[["Gate PR 120"],true],[["Gate PR 1","Gate PR 12"],true],[["Gate PR "+sha],true],[["Gate PR "+"d".repeat(40)],true],[[],false]]){
    let posts=0;
    const api=async(path,opt={})=>{
      if(path.endsWith("/git/ref/heads/main"))return {object:{sha:main}};
      if(path.includes("/release-gate.yml/runs?"))return {workflow_runs:active.map(display_title=>({display_title,status:"queued"}))};
      if(path.includes("/pulls?"))return [{number:12,state:"open",base:{ref:"main"},head:{repo:{full_name:repo},ref:"work/demo",sha},draft:false,user:{id:1}}];
      if(path.endsWith("/status"))return {statuses:[]};
      if(path.endsWith("/dispatches")){assert.equal(opt.method,"POST");assert.equal(JSON.parse(opt.body).inputs.pr,"12");posts++;return null;}
      throw Error("Unexpected API request "+path);
    };
    await sweep({api,repo,log:()=>{},verify:async()=>true});
    assert.equal(posts,skip?0:1,active.join(","));
  }
  // Completed runs do not suppress new eligible work.
  let dispatched=0;
  const api=async(path,opt={})=>{
    if(path.endsWith("/git/ref/heads/main"))return {object:{sha:main}};
    if(path.includes("/release-gate.yml/runs?"))return {workflow_runs:[{display_title:"Gate PR 12",status:"completed"}]};
    if(path.includes("/pulls?"))return [{number:12,state:"open",base:{ref:"main"},head:{repo:{full_name:repo},ref:"work/demo",sha},draft:false,user:{id:1}}];
    if(path.endsWith("/status"))return {statuses:[]};
    if(path.endsWith("/dispatches")){dispatched++;return null;}
    throw Error("Unexpected API request "+path);
  };
  await sweep({api,repo,log:()=>{},verify:async()=>true});
  assert.equal(dispatched,1);
});

function job(name){
  const start=gate.indexOf("\n  "+name+":\n");
  assert.notEqual(start,-1,"missing job "+name);
  const body=gate.slice(start+1);
  const next=body.slice(1).search(/^  [a-z][a-z-]*:\s*$/m);
  return next<0?body:body.slice(0,next+1);
}
function deps(name){
  const line=job(name).match(/^    needs: (.+)$/m);
  return line?line[1].replace(/^\[|\]$/g,"").split(/,\s*/):[];
}
const standards=["std-rules","std-calibration","std-contributions","std-role","std-mobile"];
test("all five exact-head standard checks and merged unit suites fan out from the same read-only resolution",()=>{
  const resolve=job("resolve");
  assert.deepEqual(deps("resolve"),[]);
  assert.match(resolve,/run: node trusted\/\.github\/release\/resolve\.mjs/);
  assert.match(resolve,/ref: main/);
  assert.doesNotMatch(resolve,/\bwrite\b/);
  for(const name of ["tests",...standards]){
    const body=job(name);
    assert.deepEqual(deps(name),["resolve"],name);
    assert.match(body,/needs\.resolve\.outputs\.pr != ''/);
    assert.doesNotMatch(body,/\bwrite\b/,name);
    if(name!=="tests"){
      assert.match(body,/needs\.resolve\.outputs\.behind == '0'/);
      assert.match(body,/ref: \$\{\{ needs\.resolve\.outputs\.head \}\}/);
      assert.match(body,/uses: \.\/\.github\/workflows\//);
    }
  }
  const units=job("tests");
  assert.match(units,/ref: \$\{\{ needs\.resolve\.outputs\.main \}\}\s+path: trusted/);
  assert.match(units,/ref: \$\{\{ needs\.resolve\.outputs\.main \}\}\s+path: base/);
  assert.match(units,/ref: \$\{\{ needs\.resolve\.outputs\.head \}\}\s+path: head/);
  assert.match(units,/MAIN: \$\{\{ needs\.resolve\.outputs\.main \}\}/);
  assert.match(units,/if: steps\.merge\.outputs\.conflict == 'no' && needs\.resolve\.outputs\.behind == '0'/);
  assert.match(units,/run-suites\.mjs base head/);
});
test("native owner approval and serialized merge remain a full join; every failure still reaches the trusted gate",()=>{
  const readiness=job("review-readiness"),review=job("sensitive-review"),merge=job("release-gate");
  assert.deepEqual(deps("review-readiness"),["resolve","tests",...standards]);
  assert.deepEqual(deps("sensitive-review"),["resolve","tests",...standards,"review-readiness"]);
  assert.deepEqual(deps("release-gate"),["resolve","tests",...standards,"review-readiness","sensitive-review"]);
  assert.doesNotMatch(readiness,/\bwrite\b/);
  assert.match(readiness,/run: node \.github\/release\/review-readiness\.mjs/);
  assert.match(readiness,/ref: \$\{\{ needs\.resolve\.outputs\.main \}\}/);
  assert.match(readiness,/needs\.resolve\.outputs\.pr != ''/);
  assert.match(readiness,/needs\.resolve\.outputs\.behind == '0'/);
  // Readiness must still include *every* first attempt; only the newly
  // authorized second-attempt path is sensitive-specific. Require the exact
  // attempt disjunction, and disallow any extra sensitivity gate outside it.
  const readinessCondition=readiness.match(/^    if: (.+)$/m)?.[1]||"";
  const retryClause="(github.run_attempt == 1 || (github.run_attempt == 2 && needs.resolve.outputs.sensitive == 'yes'))";
  assert.equal(readinessCondition.split(retryClause).length,2);
  assert.doesNotMatch(readinessCondition.replace(retryClause,""),/needs\.resolve\.outputs\.sensitive\b/);
  assert.match(readinessCondition,/ && \(github\.run_attempt == 1 \|\| \(github\.run_attempt == 2 && needs\.resolve\.outputs\.sensitive == 'yes'\)\)$/);
  assert.match(review,/needs\.review-readiness\.result == 'success'/);
  assert.match(review,/environment: sensitive-release/);
  assert.match(review,/needs\.resolve\.outputs\.sensitive == 'yes'/);
  assert.match(review,/needs\.resolve\.outputs\.behind == '0'/);
  assert.match(review,/needs\.tests\.outputs\.conflict == 'no'/);
  assert.match(review,/github\.run_attempt == 1/);
  for(const name of ["tests",...standards]){
    assert.ok(review.includes("needs."+name+".result == 'success'"),name);
    assert.ok(readiness.includes("needs."+name+".result == 'success'"),name);
  }
  assert.match(merge,/if: always\(\) && needs\.resolve\.result == 'success' && needs\.resolve\.outputs\.pr != ''/);
  for(const name of standards)assert.ok(merge.includes(name+"=${{ needs."+name+".result }}"),name);
  for(const [key,value] of Object.entries({PR:"needs.resolve.outputs.pr",TESTED_HEAD:"needs.resolve.outputs.head",TESTED_MAIN:"needs.resolve.outputs.main",CONFLICT:"needs.tests.outputs.conflict",TESTS_RESULT:"needs.tests.result",SENSITIVE_REVIEW_RESULT:"needs.sensitive-review.result"})){
    assert.ok(merge.includes(key+": ${{ "+value+" }}"),key);
  }
  assert.match(merge,/group: release-merge/);
  assert.match(merge,/cancel-in-progress: false/);
  assert.match(merge,/run: node trusted\/\.github\/release\/gate\.mjs/);
});

test("visual target changes activate both protected browser suites through the mandatory exact-head mobile check",()=>{
 const mobile=readFileSync(".github/workflows/installed-username-onboarding.yml","utf8");
 const resolver=readFileSync(".github/release/resolve.mjs","utf8");
 assert.match(resolver,/requiresResponsiveLayout\(files\)\?'yes':'no'/);
 assert.ok(job("resolve").includes("responsive-layout: ${{ steps.pr.outputs.responsive-layout }}"));
 assert.ok(job("std-mobile").includes("responsive-layout: ${{ needs.resolve.outputs.responsive-layout == 'yes' }}"));
 assert.ok(mobile.includes("if: ${{ inputs.responsive-layout == true || steps.layout-scope.outputs.required == 'yes' }}"));
 assert.match(mobile,/git diff --name-only HEAD\^1 HEAD -- tests\/fixtures\/responsive-layout-targets\.json/);
 assert.match(mobile,/for width in 320 390; do[\s\S]*node tests\/home-responsive\.browser\.cjs[\s\S]*node tests\/library-responsive\.browser\.cjs/);
 assert.match(mobile,/export EVERCRAFT_QA_ENGINE=webkit[\s\S]*export EVERCRAFT_QA_ENGINE=chromium/);
 assert.ok(job("release-gate").includes("std-mobile=${{ needs.std-mobile.result }}"));
 assert.ok(job("review-readiness").includes("needs.std-mobile.result == 'success'"));
});

test("routine candidates use the single mandatory gate; changed workflow files keep their own PR validation",()=>{
  for(const name of ["rules-interaction-tests","score-calibration","score-contribution-check","score-role-evidence","installed-username-onboarding"]){
    const body=readFileSync(".github/workflows/"+name+".yml","utf8");
    const trigger=body.match(/^  pull_request:\n((?:    .*\n|      .*\n)+)/m);
    assert.ok(trigger,name);
    assert.equal(trigger[1].trim(),"paths:\n      - '.github/workflows/"+name+".yml'");
    assert.match(body,/^  workflow_call:/m);
  }
  assert.doesNotMatch(gate,/^  workflow_run:/m);
  assert.match(workflow,/workflows: \[Release gate trigger, Release gate, Release production verification\]/);
});
