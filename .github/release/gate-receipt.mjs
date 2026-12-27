// Trusted release-sweep receipts. The base is the exact tested main, not
// the current main guessed after a failed run.
const SHA=/^[0-9a-f]{40}$/;
export function gateReceipt(base,reason){
  const tag=SHA.test(base||'')?' [base:'+base+']':'';
  return String(reason).slice(0,140-tag.length)+tag;
}
export function receiptBase(description){
  return / \[base:([0-9a-f]{40})\]$/.exec(description||'')?.[1]??null;
}
// A terminal evaluation is reusable only for its actual head/base pair.
// Legacy receipts without a base get at most one fresh evaluation on a
// behind-main candidate; its replacement receipt now carries the exact base.
export function sweepAction({status,opted,behind,main}){
  if(!status)return 'first-evaluation';
  if(!opted||status.state==='pending')return null;
  if(!['success','failure','error'].includes(status.state))throw Error('Unknown release gate status');
  if(!SHA.test(main||''))throw Error('Invalid main revision');
  if(receiptBase(status.description)===main)return null;
  return behind?'changed-base':null;
}

// Automatic workflow-run signals (including description edits) must not
// replay an exact, already-failed candidate. Explicit workflow_dispatch
// remains available after a diagnosed incident or materially changed evidence.
// Restrict this optimization to trusted test-failure receipts: metadata/hold,
// approval, prior-live, branch and provider decisions remain reevaluable.
export function unchangedAutomaticFailure({status,repo,main}){
  if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo||'')||!SHA.test(main||''))return false;
  if(status?.context!=='evercraft/release-gate'||status.state!=='failure'||
     status.creator?.login!=='github-actions[bot]'||receiptBase(status.description)!==main)return false;
  const runPrefix='https://github.com/'+repo+'/actions/runs/';
  if(typeof status.target_url!=='string'||!status.target_url.startsWith(runPrefix)||
     !/^[1-9][0-9]*$/.test(status.target_url.slice(runPrefix.length)))return false;
  return /^(?:unit suites failed or regressed on the merge with main|standard checks did not pass on this exact head:|check failed:)/.test(status.description);
}

// The final writer may be cancelled after recording progress, or its redispatch
// may be lost. A stale, trusted progress receipt must not permanently strand
// an opted-in PR. Metadata/approval holds are deliberately ineligible.
export function stalePendingProgress({status,repo,main}){
  if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo||'')||!SHA.test(main||''))return false;
  const previous=receiptBase(status?.description);
  if(!previous||previous===main||status?.context!=='evercraft/release-gate'||status.state!=='pending'||
     status.creator?.login!=='github-actions[bot]')return false;
  const prefix='https://github.com/'+repo+'/actions/runs/';
  if(typeof status.target_url!=='string'||!status.target_url.startsWith(prefix)||
     !/^[1-9][0-9]*$/.test(status.target_url.slice(prefix.length)))return false;
  return /^(?:checking policy, tests and other checks|main moved; re-evaluating|candidate moved; re-evaluating|main changed after owner review; fresh evaluation required|tested OK merged with main; updating the branch with main|reconciled generated shell; new exact-head checks required) \[base:[a-f0-9]{40}\]$/.test(status.description);
}

// A duplicate queued before a trusted same-head/base test failure cannot
// represent a deliberate retry of that failure. Suppress only when the
// verified current gate and receipt timestamps prove this; never suppress
// a later dispatch, a rerun attempt or an inconclusive chronology.
export function queuedBeforeFailure({status,repo,main,runId,run}){
  if(!unchangedAutomaticFailure({status,repo,main})||!run||
     !/^[1-9][0-9]*$/.test(String(runId||''))||String(run.id)!==String(runId)||
     run.workflow_id!==454769454||run.path!=='.github/workflows/release-gate.yml'||
     run.head_branch!=='main'||run.head_sha!==main||run.event!=='workflow_dispatch'||
     run.run_attempt!==1||run.repository?.full_name!==repo||run.head_repository?.full_name!==repo||
     status.target_url.endsWith('/'+runId))return false;
  const queued=Date.parse(run.created_at||''),failed=Date.parse(status.created_at||'');
  return Number.isFinite(queued)&&Number.isFinite(failed)&&queued<failed;
}
