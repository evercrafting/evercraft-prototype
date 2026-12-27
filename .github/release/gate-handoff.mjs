// A recorded terminal gate failure must wake the existing serial dispatcher.
// Neither operation can approve, merge, cancel, or retry a candidate.
const REPO='evercrafting/evercraft-prototype',GATE_WORKFLOW=454769454;
const validId=id=>/^[1-9][0-9]*$/.test(String(id||''));
export async function wakeAfterFailure({api,repo,runId,log=console.log}){
  if(repo!==REPO||!validId(runId))return false;
  try{
    await api('repos/'+repo+'/actions/workflows/release-gate-sweep.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{after_run:String(runId)}})
    });
    log('Requested release sweep after terminal gate '+runId);
    return true;
  }catch(error){log('Release sweep wake failed; existing backstop remains: '+error.message);return false;}
}
// The dispatched sweep can start before the final writer actually exits.
// Wait for this exact trusted gate to finish; never ignore an active gate.
export async function waitForGateCompletion({api,repo,runId,log=console.log,
  sleep=ms=>new Promise(r=>setTimeout(r,ms)),attempts=18}){
  if(repo!==REPO||!validId(runId))return false;
  for(let i=0;i<attempts;i++){
    const run=await api('repos/'+repo+'/actions/runs/'+runId);
    if(String(run?.id)!==String(runId)||run.workflow_id!==GATE_WORKFLOW||
       run.path!=='.github/workflows/release-gate.yml'||run.head_branch!=='main'||
       run.event!=='workflow_dispatch'||run.repository?.full_name!==repo||run.head_repository?.full_name!==repo){
      log('Unverified predecessor gate; no sweep admitted');return false;
    }
    if(run.status==='completed')return true;
    if(i+1<attempts)await sleep(5000);
  }
  log('Predecessor still active; existing backstop remains');
  return false;
}
