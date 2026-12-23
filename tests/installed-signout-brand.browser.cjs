/* QA-ONLY non-main branch. Intentionally run only this one-off measurement;
 * ordinary signed-in/browser release checks run on the protected production PR. */
const assert=require("node:assert/strict");
const {spawnSync}=require("node:child_process");
const path=require("node:path");
const engine=process.env.EVERCRAFT_ACCOUNT_QA_ENGINE;
if(engine!=="webkit"){console.log("QA_ONLY WebKit effect attribution; non-WebKit ordinary checks are on release PR #956");process.exit(0)}
const file=path.join(__dirname,"webkit-library-production-gradient.browser.cjs");
const native=spawnSync(process.execPath,[file],{cwd:process.cwd(),stdio:"inherit",timeout:120000,env:{...process.env,EC_QA_HEADED:"0"}});
assert.equal(native.error,undefined);assert.equal(native.status,0);
const headed=spawnSync("xvfb-run",["-a",process.execPath,file],{cwd:process.cwd(),stdio:"inherit",timeout:120000,env:{...process.env,EC_QA_HEADED:"1"}});
if(headed.error?.code==="ENOENT")console.log("WEBKIT_HEADED_UNAVAILABLE xvfb-run");
else {assert.equal(headed.error,undefined);assert.equal(headed.status,0);}
