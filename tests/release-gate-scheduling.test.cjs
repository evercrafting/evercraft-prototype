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
test("sweep skips only matching PR or exact fallback head before dispatch",async()=>{
  const {sweep}=await import("../.github/release/sweep.mjs");
  const sha="c".repeat(40),main="a".repeat(40),repo="example/repo";
  for(const [active,skip] of [[["Gate PR 12"],true],[["Gate PR 120"],false],[["Gate PR 1","Gate PR 12"],true],[["Gate PR "+sha],true],[["Gate PR "+"d".repeat(40)],false],[[],false]]){
    let posts=0;
    const api=async(path,opt={})=>{
      if(path.endsWith("/git/ref/heads/main"))return {object:{sha:main}};
      if(path.includes("/release-gate.yml/runs?"))return {workflow_runs:active.map(display_title=>({display_title,status:"queued"}))};
      if(path.includes("/pulls?"))return [{number:12,state:"open",base:{ref:"main"},head:{repo:{full_name:repo},ref:"work/demo",sha},draft:false,user:{id:1}}];
      if(path.endsWith("/status"))return {statuses:[]};
      if(path.endsWith("/dispatches")){assert.equal(opt.method,"POST");assert.equal(JSON.parse(opt.body).inputs.pr,"12");posts++;return null;}
      throw Error("Unexpected API request "+path);
    };
    await sweep({api,repo,log:()=>{}});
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
  await sweep({api,repo,log:()=>{}});
  assert.equal(dispatched,1);
});
