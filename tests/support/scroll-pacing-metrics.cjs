// Scheduling evidence, never physical display scanout. Keep the acceptance
// target independent of a slow route; calibrate only against foreground controls.
const quantile=(values,p)=>{
  const sorted=[...values].sort((a,b)=>a-b);
  return sorted.length?sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]:null;
};
function summarize({timestamps,hidden=false}){
  const gaps=timestamps.slice(1).map((value,i)=>value-timestamps[i]);
  const valid=!hidden&&timestamps.every(Number.isFinite)&&gaps.every(value=>value>0);
  return {frames:gaps.length,median:quantile(gaps,.5),p95:quantile(gaps,.95),
    max:gaps.length?Math.max(...gaps):null,gaps50:gaps.filter(value=>value>50).length,valid};
}
function calibrate(idle,native,expectedHz=null){
  const period=idle.median;
  const cadence=Number.isFinite(period)&&period>=5&&period<=20;
  const acceptable=sample=>cadence&&sample.valid&&sample.frames>=20&&
    sample.median>=period*.8&&sample.median<=period*1.25&&sample.p95<=period*1.25&&sample.max<=period*2.25&&sample.gaps50===0;
  const invalid=[];
  if(!acceptable(idle))invalid.push("idle");
  if(native.length!==2)invalid.push("native-count");
  native.forEach((sample,index)=>{
    if(!acceptable(sample)||!(sample.moved>5))invalid.push("native-"+(index+1));
  });
  const measuredHz=cadence?1000/period:null;
  // A requested high-refresh run must not be called 120 Hz when its clock
  // actually exposes a 60 Hz cadence. Synthetic unit tests exercise the budget.
  if(expectedHz!==null&&(!Number.isFinite(expectedHz)||expectedHz<=0||!measuredHz||Math.abs(measuredHz-expectedHz)>expectedHz*.1))invalid.push('requested-cadence');
  return {period:cadence?period:null,measuredHz,expectedHz,calibrated:invalid.length===0,invalid};
}
function evaluate(sample,control){
  // Display measured misses independently of whether attribution is valid.
  // An invalid control must never be emitted as flags:false / green.
  const period=control.period;
  const rawOverBudget=!sample.valid||sample.frames<20||sample.gaps50>0||
    (period!==null&&(sample.p95>period*1.25||sample.max>period*2.25));
  const verdict=!control.calibrated?"uncalibrated":rawOverBudget?"over-budget":"within-budget";
  return {verdict,flags:control.calibrated?rawOverBudget:null,rawOverBudget,calibrated:control.calibrated};
}
module.exports={summarize,calibrate,evaluate};
