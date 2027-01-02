const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {runInNewContext}=require("node:vm");
const source=readFileSync(join(__dirname,"../app.js"),"utf8");
const start=source.indexOf('  if(id==="about"){',source.indexOf("function settingsDetail(id){"));
const end=source.indexOf("\n  return settingsHome();",start);
assert.ok(start>=0&&end>start,"locate the actual Settings About renderer");
const escape=value=>String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const appPin="5.0.release-3fb85ddd"+"0".repeat(56)+"-diagnostics1";
function render(shell){
  return runInNewContext("(function(id){"+source.slice(start,end)+"})('about')",{
    document:{querySelector:selector=>selector.includes("shell-version")?(shell==null?null:{content:shell}):{content:"2026-12-20"}},
    appBuild:appPin,o:escape,Ot:()=>"Dec 20, 2026",m:{paste:""},settingsGroup:()=>"",row:()=>""
  });
}
function displayed(html){
  const match=html.match(/class="settings-note settings-loaded-shell">Loaded shell: ([^<]+)<\/p>/);
  assert.ok(match,"loaded shell identity must be separately visible");
  return match[1];
}
const current="ec5.0.release-47bdf2c-9ea9b350b493ac98-cinematic-caption";
test("actual About renderer distinguishes unchanged asset build from loaded shell",()=>{
  const html=render(current);
  assert.equal(displayed(html),current);
  assert.match(html,/class="settings-build-label"[^>]*>Build 3fb85ddd · Dec 20, 2026<\/p>/);
  assert.match(html,/Copy Diagnostics/);
});
test("stale shell is shown as loaded, never called current",()=>{
  const old="ec5.0.release-old-shell";
  assert.equal(displayed(render(old)),old);
  assert.notEqual(displayed(render(old)),displayed(render(current)));
});
test("missing and malformed shell are explicit, not inferred from the asset pin",()=>{
  for(const value of [null,"","unexpected","<img onerror=x>","ec5.0.release-"+"x".repeat(2051)])assert.equal(displayed(render(value)),"Unavailable");
});
test("long historical shell identity is bounded and indicates truncation",()=>{
  const long="ec5.0.release-"+"a".repeat(150)+"-old";
  assert.equal(displayed(render(long)),long.slice(0,72)+"…"+long.slice(-40));
  assert.ok(displayed(render(long)).length<=120);
});
test("existing full copied diagnostics still distinguish worker, app and shell",()=>{
  const a=source.indexOf("async function diagnosticReportText(){");
  const b=source.indexOf("\nconst localQaHost",a);
  assert.ok(a>=0&&b>a);
  const report=runInNewContext(source.slice(a,b)+"\ndiagnosticReportText()",{
    activeWorkerDiagnostic:async()=>"old-worker",appBuild:appPin,diagnosticCounts:new Map(),
    document:{querySelector:()=>({content:current})},lastInstalledDockGeometry:null
  });
  return report.then(value=>{
    assert.ok(value.includes("App build: "+appPin));
    assert.ok(value.includes("Active worker: old-worker"));
    assert.ok(value.includes("Shell: "+current));
  });
});
