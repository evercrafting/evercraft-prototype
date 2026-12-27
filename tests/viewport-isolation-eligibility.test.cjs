const test=require('node:test');
const assert=require('node:assert/strict');
const {eligibleViewportCandidates:eligible}=require('./support/viewport-isolation-eligibility.cjs');
function fixture(){
  const row=(variant,pattern,p95,max)=>({variant,pattern,p95,max,comparable:true});
  return {candidates:[['art','css']],restoredMax:0,longCalibration:{calibrated:true},
    shortCalibration:{calibrated:true},shortControls:[{patternValid:true},{patternValid:true}],
    rows:['long','short'].flatMap(pattern=>[
      row('original',pattern,20,31),row('original',pattern,25,35),row('original',pattern,30,39),
      row('art',pattern,22,36),row('art',pattern,22.5,39)])};
}
test('eligibility requires independent improvement in both long and short native scrolls',()=>{
  assert.deepEqual(eligible(fixture()),[['art','css']]);
  for(const pattern of ['long','short']){
    const f=fixture();f.rows.find(r=>r.variant==='art'&&r.pattern===pattern).p95=23;
    assert.deepEqual(eligible(f),[]);
  }
});
test('reject worse max gap, missing sample, invalid metrics or geometry',()=>{
  for(const modify of [r=>r.max=40,r=>r.p95=NaN,r=>r.comparable=false,r=>r.max=0]){
    const f=fixture();modify(f.rows.find(r=>r.variant==='art'));assert.deepEqual(eligible(f),[]);
  }
  const f=fixture();f.rows.pop();assert.deepEqual(eligible(f),[]);
});
test('reject missing or invalid calibration, input, restored pixels and parity',()=>{
  for(const override of [{restoredMax:1},{restoredMax:undefined},{shortCalibration:{calibrated:false}},
    {longCalibration:null},{shortControls:[]},{shortControls:[{patternValid:true},{patternValid:false}]},{candidates:[]}]){
    assert.deepEqual(eligible({...fixture(),...override}),[]);
  }
});
