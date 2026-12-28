// One bounded fresh-process acquisition only for a proven inconclusive
// cold-raster calibration signature. No visual tolerance or assertion is
// changed; all original density/card/gesture assertions must pass in full.
const {spawnSync}=require('node:child_process');
const PREFIX='cold raster drift is not confined to the separately measured header outside the sheet/artwork: ';
function transientCalibrationOnly(result){
  if(result?.error||result?.status!==1||result.signal)return false;
  const stdout=String(result.stdout||''),stderr=String(result.stderr||'');
  if(/DENSITY_OFFLINE_PAGEERROR|TimeoutError|Unhandled|uncaught/i.test(stdout+'\n'+stderr))return false;
  const failures=stderr.split('\n').filter(line=>/^AssertionError \[ERR_ASSERTION\]:/.test(line));
  if(failures.length!==1||!failures[0].startsWith('AssertionError [ERR_ASSERTION]: '+PREFIX)||
     !/at validateSheetRasterControls \([^\n]*sheet-raster-controls\.cjs:[0-9]+:[0-9]+\)/.test(stderr)||
     !/at sheetOcclusion \([^\n]*card-browse-density\.browser\.cjs:[0-9]+:[0-9]+\)/.test(stderr))return false;
  let evidence;
  try{evidence=JSON.parse(failures[0].slice(('AssertionError [ERR_ASSERTION]: '+PREFIX).length));}catch{return false;}
  const c=evidence?.cold;
  // Calibrator failed before the product comparison, despite zero material
  // changed pixels and <0.01 mean channel delta. Keep the exact calibration
  // control itself, including its strict unmodified/restored repeat checks.
  return evidence.sheetPaintContained===true&&Number.isSafeInteger(c?.count)&&c.count>1000&&
    c.changed===0&&Number.isFinite(c.mean)&&c.mean>=0&&c.mean<.01&&
    Number.isSafeInteger(c.exactChanged)&&c.exactChanged>0&&c.exactChanged/c.count<=.01;
}
function runCardDensity(engine,{spawn=spawnSync,log=console.log,stdout=process.stdout,stderr=process.stderr}={}){
  if(!['webkit','chromium'].includes(engine))throw Error('Invalid mandatory density engine');
  const attempt=()=>{
    const result=spawn(process.execPath,['tests/card-browse-density.browser.cjs',engine],{
      cwd:process.cwd(),encoding:'utf8',maxBuffer:16*1024*1024,timeout:120000,
      env:{...process.env,EVERCRAFT_QA_ENGINE:engine}
    });
    if(result.stdout)stdout.write(result.stdout);
    if(result.stderr)stderr.write(result.stderr);
    return result;
  };
  const first=attempt();
  if(!transientCalibrationOnly(first))return first;
  log('DENSITY_CALIBRATION_REACQUIRE: first strict cold-raster control was inconclusive; executing entire unchanged density suite once in a fresh process; second failure is terminal');
  return attempt();
}
module.exports={runCardDensity,transientCalibrationOnly};
