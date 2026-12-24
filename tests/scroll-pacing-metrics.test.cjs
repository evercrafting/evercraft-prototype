const test=require("node:test"),assert=require("node:assert/strict");
const {summarize,calibrate,evaluate}=require("./support/scroll-pacing-metrics.cjs");
const sample=(period=16.7,count=42,extra=[])=>summarize({
  timestamps:[0,...Array.from({length:count},(_,i)=>(i+1)*period),...extra.map((x,i)=>count*period+x+i*.01)]
});
const native=(s=sample())=>({...s,moved:320});
test("strict timing requires both actual native movement controls and the idle control",()=>{
  assert.equal(calibrate(sample(),[native(),native()]).calibrated,true);
  assert.equal(calibrate(sample(),[native()]).calibrated,false);
  assert.equal(calibrate(sample(),[native(),{...native(),moved:0}]).calibrated,false);
  assert.equal(calibrate(sample(),[native(),native(sample(40))]).calibrated,false);
});
test("uncalibrated measurements retain raw misses and can never become green",()=>{
  const badControl=calibrate(sample(16.7,42,[54]),[native(),native()]);
  assert.deepEqual(badControl.invalid,["idle"]);
  assert.equal(evaluate(sample(),badControl).verdict,"uncalibrated");
  assert.equal(evaluate(sample(),badControl).flags,null);
  const result=evaluate(sample(16.7,42,[164]),badControl);
  assert.equal(result.rawOverBudget,true);
  assert.equal(result.verdict,"uncalibrated");
});
test("strict frame budget rejects stalls, insufficient samples and hidden pages",()=>{
  const control=calibrate(sample(),[native(),native()]);
  assert.equal(evaluate(sample(),control).verdict,"within-budget");
  assert.equal(evaluate(sample(16.7,42,[164]),control).verdict,"over-budget");
  assert.equal(evaluate(sample(25),control).verdict,"over-budget");
  assert.equal(evaluate(sample(16.7,42,[40]),control).verdict,"over-budget");
  assert.equal(evaluate(sample(16.7,3),control).verdict,"over-budget");
  assert.equal(evaluate({...sample(),valid:false},control).verdict,"over-budget");
});
test("90 and 120Hz native cadence uses the same 1.25-frame budget without a 60Hz cap",()=>{
  for(const period of [1000/90,1000/120]){
    const s=sample(period,65),control=calibrate(s,[native(s),native(s)]);
    assert.equal(control.calibrated,true);
    assert.equal(evaluate(s,control).verdict,"within-budget");
    assert.equal(evaluate(sample(period*2,45),control).verdict,"over-budget");
    assert.equal(evaluate(sample(period,65,[period*3]),control).verdict,"over-budget");
  }
});

test("a requested 120 Hz browser session cannot pass at simulated 60 or 90 Hz",()=>{
  for(const hz of [60,90,120]){
    const s=sample(1000/hz,80),control=calibrate(s,[native(s),native(s)],120);
    assert.equal(control.calibrated,hz===120);
    assert.equal(control.invalid.includes("requested-cadence"),hz!==120);
    assert.equal(evaluate(s,control).verdict,hz===120?"within-budget":"uncalibrated");
  }
});


test("protected browser lane enforces calibrated Chromium and both WebKit modes without suppressing either measurement",()=>{
  const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'installed-signout-brand.browser.cjs'),'utf8');
  assert.match(source,/suite==='interaction-scroll-pacing\.browser\.cjs'\?\{EC_MOTION_STRICT:'1'\}/);
  assert.match(source,/EC_QA_HEADED:'1',EC_MOTION_STRICT:'1',EC_MOTION_ATTRIBUTION:'0'/);
  assert.match(source,/if\(headed\)assert\.equal\(headed\.status,0,/);
  assert.ok(source.indexOf("headed=spawnSync('xvfb-run'")<source.indexOf("assert.equal(result.status,0,suite+' regression failed on '+engine)"),"always obtain both WebKit timing results before enforcing their statuses");
});


test('New Releases compositor workaround is renderer-scoped and leaves approved shadows and the dock unchanged',()=>{
 const css=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','styles.css'),'utf8');
 const at=css.lastIndexOf('/* #901 measured WebKit New Releases compositor candidate.');assert(at>=0);
 const rule=css.slice(at);assert.match(rule,/@supports \(-webkit-nbsp-mode: space\) and \(not \(-webkit-app-region: drag\)\)/);
 assert.match(rule,/body\.chrome #app>main\.screen\.magic-screen\{\s*transform:translateZ\(0\);\s*will-change:scroll-position;/);
 assert.match(rule,/\.magic-reminder-manager:not\(\[open\]\)>\.magic-reminder-panel\{\s*display:none;/);
 assert.doesNotMatch(rule,/#dock\s*\{|box-shadow:none|backdrop-filter:none|visibility:hidden|main\.screen\s*\{/);
});
