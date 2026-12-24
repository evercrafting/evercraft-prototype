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
