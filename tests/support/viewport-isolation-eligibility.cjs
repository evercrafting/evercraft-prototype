'use strict';

// Diagnostic eligibility only; never an alternative to the strict release gate.
function eligibleViewportCandidates({candidates, rows, restoredMax, longCalibration, shortCalibration, shortControls}){
  if(restoredMax!==0||!longCalibration?.calibrated||!shortCalibration?.calibrated||
     shortControls?.length!==2||!shortControls.every(row=>row.patternValid===true))return [];
  const valid=row=>row.comparable===true&&Number.isFinite(row.p95)&&row.p95>0&&
    Number.isFinite(row.max)&&row.max>=row.p95;
  const clean=rows.filter(valid);
  return candidates.filter(([variant])=>['long','short'].every(pattern=>{
    const controls=clean.filter(row=>row.variant==='original'&&row.pattern===pattern);
    const trial=clean.filter(row=>row.variant===variant&&row.pattern===pattern);
    if(controls.length!==3||trial.length!==2)return false;
    const median=controls.map(row=>row.p95).sort((a,b)=>a-b)[1];
    const ceiling=Math.max(...controls.map(row=>row.max));
    return trial.every(row=>row.p95<=median*.90&&row.max<=ceiling);
  }));
}
module.exports={eligibleViewportCandidates};
