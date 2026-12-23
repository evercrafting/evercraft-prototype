/* QA ONLY. This branch must never merge into main. */
const {spawnSync}=require("node:child_process");
const assert=require("node:assert/strict");
const engine=process.env.EVERCRAFT_ACCOUNT_QA_ENGINE;
if(engine!=="webkit"){console.log("QA_ONLY: production Chromium regression is on PR #959.");process.exit(0)}
for(const [file,headed] of [["tests/static-library-material.browser.cjs",false],["tests/interaction-scroll-pacing.browser.cjs",true]]){
 const options={stdio:"inherit",timeout:180000,env:{...process.env,EVERCRAFT_QA_ENGINE:"webkit",EC_QA_HEADED:headed?"1":"0"}};
 const run=headed?spawnSync("xvfb-run",["-a",process.execPath,file],options):spawnSync(process.execPath,[file],options);
 assert.equal(run.error,undefined);assert.equal(run.status,0);
}
