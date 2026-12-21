const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {execFileSync}=require("node:child_process");
const gate=readFileSync(".github/workflows/release-gate.yml","utf8");
const sweep=readFileSync(".github/workflows/release-gate-sweep.yml","utf8");
test("gate groups dispatch and trigger by PR and never interrupts a running gate",()=>{
  const key="inputs.pr || github.event.workflow_run.pull_requests[0].number || github.event.workflow_run.head_sha";
  assert.equal(gate.split(key).length-1,2);
  assert.ok(gate.includes("run-name: Gate PR "));
  assert.doesNotMatch(gate,/cancel-in-progress: true/);
  assert.match(gate,/group: release-merge/);
  assert.ok(sweep.includes('select(.status != "completed")'));
});
test("sweep skips only matching PR or exact fallback head before dispatch",{skip:process.platform==="win32"},()=>{
  const guard=sweep.match(/if grep -Fxq [^\n]+; then/)[0];
  const sha="c".repeat(40);
  for(const [active,skip] of [["Gate PR 12",true],["Gate PR 120",false],["Gate PR 1\nGate PR 12",true],["Gate PR "+sha,true],["Gate PR "+"d".repeat(40),false],["",false]]){
    assert.equal(execFileSync("bash",["-ec",guard+" echo skip; else echo check; fi"],{env:{...process.env,n:"12",sha,active},encoding:"utf8"}).trim(),skip?"skip":"check");
  }
});
