// Trusted release gate (always loaded from main). Never runs PR code.
// 1. Policy  2. tests on the merge with current main  3. all other checks on the exact head
// 4. evercraft/release-gate status + APPROVE by github-actions[bot] on that exact head
// 5. Behind main: opted-in PRs (Dot's worker App, auto-merge enabled, or a release/rollback-* PR) are updated
//    with main by the gate itself (update-branch as github-actions[bot]) and re-evaluated on the new head.
// 6. Release, serialized (concurrency group release-merge): worker-App PRs and rollback PRs are merged here;
//    other authors' PRs merge through their auto-merge. Then Pages build, production verification and the
//    sweep (next queued PR) are triggered, because merges by GITHUB_TOKEN start no push workflows.
import {changedPaths,sensitivePaths,ownerApproved,SENSITIVE_ENV} from './sensitive-review.mjs';
import {gateReceipt} from './gate-receipt.mjs';
import {verifySensitiveRetry,ownerApprovedOnVerifiedRetry} from './sensitive-retry.mjs';
import {wakeAfterFailure} from './gate-handoff.mjs';
import {verifiedLiveBaseline,WAIT_LIVE} from './live-baseline.mjs';
import {waitForOtherHeadChecks} from './head-checks.mjs';
import {ownerRevertIntent,exactOwnerRevert} from './owner-revert.mjs';
import {ownerReleaseIntent,ownerExplicitHold} from './release-intent.mjs';
import {fileURLToPath} from 'node:url';
import {reconcileGeneratedShell,pushReconciledHead} from './generated-shell-merge.mjs';
const repo=process.env.GITHUB_REPOSITORY,token=process.env.GH_TOKEN,pr=Number(process.env.PR);
const WORKER_BOT=368116457,CONTEXT='evercraft/release-gate';
// Worker-App PRs that are not release work are never readied, approved or merged:
// - a worker DRAFT marked review-only / no deployment (the worker flow's default) is never auto-readied; the
//   worker or Dot marks real assigned work ready for review, which is the author's own release signal;
// - rehearsal, drill, disposable, do-not-merge or QA-only PRs are held even when ready;
// - a diff made only of rehearsal or marker files is held.
const DRAFT_HOLD=/review[ -]only|no[ -]deploy|no deployment|rehears|\bdrill\b|disposable|do not (merge|publish|deploy|release)|never merge|qa[ -]only|not for (merge|release|deploy)/i;
const ALWAYS_HOLD=/rehears|\bdrill\b|disposable|do not (merge|publish|deploy|release)|never merge|qa[ -]only|not for (merge|release|deploy)/i;
const MARKER_FILE=/(^|\/)[^\/]*(rehears|drill|marker|placeholder|dummy)[^\/]*$|(^|\/)release-info\.json$/i;
const STD_REQUIRED=['std-rules','std-calibration','std-contributions','std-role','std-mobile'];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DRY=process.env.DRY_RUN==='1';
const api=async(path,opt={})=>{
  if(DRY&&opt.method&&opt.method!=='GET'){console.log('[dry-run] '+opt.method+' '+path);return {merged:true,sha:'dry-run'};}
  const r=await fetch('https://api.github.com/'+path,{...opt,headers:{Authorization:'Bearer '+token,
    Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'evercraft-release-gate'}});
  const t=await r.text();
  if(!r.ok)throw Error(path+' '+r.status+' '+t.slice(0,200));
  return t?JSON.parse(t):null;
};
let head=null;
const status=async(state,d)=>{if(head)await api('repos/'+repo+'/statuses/'+head,{method:'POST',body:JSON.stringify({state,context:CONTEXT,description:gateReceipt(process.env.TESTED_MAIN,d),target_url:process.env.RUN_URL})});};
const hold=async(why,state='failure')=>{
  console.log('HOLD: '+why);await status(state,why);
  // Every terminal decision frees the existing lane. The successor sweep
  // waits for this exact run to finish and cannot release the held candidate.
  if(head)await wakeAfterFailure({api,repo,runId:process.env.RUN_ID});
  process.exit(state==='failure'?1:0);
};
// Re-evaluation uses the same serialized dispatcher as every other admission.
// The predecessor must finish first: a direct gate dispatch can race the
// sweep and create expensive competing exact-base runs.
const redispatch=()=>wakeAfterFailure({api,repo,runId:process.env.RUN_ID});
async function main(){
  if(!Number.isSafeInteger(pr)||pr<=0)throw Error('bad PR');
  let p=await api('repos/'+repo+'/pulls/'+pr);
  // A superseded run must never leave a receipt on the new, untested head.
  if(process.env.TESTED_HEAD!==p.head.sha){console.log('Head moved after tests; leaving new head untouched');await redispatch();return;}
  head=p.head.sha;
  const worker=p.user?.id===WORKER_BOT&&p.user?.type==='Bot';
  const emergency=ownerRevertIntent(p,repo);
  const rollback=emergency||/^release\/rollback-[0-9a-f]{12}$/.test(p.head.ref)&&/^Roll back [0-9a-f]{12}$/.test(p.title);
  const ownerReady=ownerReleaseIntent(p,repo);
  const optedIn=worker||rollback||!!p.auto_merge||ownerReady;
  console.log('PR #'+pr+' head '+head+' by '+p.user.login+(worker?' (Dot worker App)':'')+' '+p.head.ref+' -> '+p.base.ref);
  if(p.state!=='open')return hold('PR is not open','error');
  if(p.base.ref!=='main')return hold('gate covers main only','error');
  if(p.head.repo?.full_name!==repo)return hold('head must be a branch of this repository');
  if(pr===504||p.head.ref.startsWith('qa/'))return hold('QA class (#504, qa/*) is never released');
  if(p.draft&&!worker)return hold('draft: mark ready for review to release','pending');
  if(ownerExplicitHold(p,repo))return hold('explicit owner PR hold: mark release intent when ready','pending');
  await status('pending','checking policy, tests and other checks');
  const files=await changedPaths(api,repo,pr,p.changed_files);
  const sens=sensitivePaths(files);
  if(worker){
    const text=[p.title,p.body||'',...(p.labels||[]).map(l=>l.name)].join('\n');
    const m=text.match(p.draft?DRAFT_HOLD:ALWAYS_HOLD);
    if(m)return hold((p.draft?'worker draft is marked "':'not release work: marked "')+m[0]+'"; the gate never readies or merges it'+(p.draft?' (mark it ready for review to release real work)':''),'pending');
    if(!files.length||files.every(f=>MARKER_FILE.test(f.filename)))return hold('not release work: the diff is only rehearsal or marker files','pending');
  }
  // Do not hold the global writer while waiting on checks for a stale base.
  const entryMain=(await api('repos/'+repo+'/git/ref/heads/main')).object.sha;
  if(entryMain!==process.env.TESTED_MAIN){
    if(emergency)return hold('Owner Revert is stale; main moved. No automatic retry.');
    await status('pending','main moved; re-evaluating');await redispatch();return;
  }
  if(emergency&&!await exactOwnerRevert({api,repo,p,main:process.env.TESTED_MAIN,sensitive:sens.length>0}))return hold('Owner Revert is not the exact latest verified Pages predecessor; stop, do not rebase or retry');
  if(process.env.CONFLICT==='yes'){
    // Already-authorized branch integration, never a merge approval. Resolve
    // generated shell metadata only; substantive source conflicts still stop.
    if(!optedIn||p.draft||sens.length||process.env.TESTS_RESULT!=='success')
      return hold('conflicts with main: author integration is required');
    const currentMain=(await api('repos/'+repo+'/git/ref/heads/main')).object.sha;
    if(currentMain!==process.env.TESTED_MAIN){
      await status('pending','main moved; re-evaluating');await redispatch();return;
    }
    const cwd=fileURLToPath(new URL('../../',import.meta.url));
    const reconciled=reconcileGeneratedShell({cwd,head,main:currentMain});
    if(!reconciled.ok)return hold('source conflict or unsupported generated shell: '+reconciled.reason);
    // Recheck exact authorized branch and current main immediately before
    // a non-force push. This job executes trusted code only, and never writes
    // main or deploys. A fresh gate tests the new full merge commit.
    const fresh=await api('repos/'+repo+'/pulls/'+pr);
    const latestMain=(await api('repos/'+repo+'/git/ref/heads/main')).object.sha;
    if(fresh.state!=='open'||fresh.draft||ownerExplicitHold(fresh,repo)||fresh.base.ref!=='main'||fresh.head.repo?.full_name!==repo||
       fresh.head.ref!==p.head.ref||fresh.head.sha!==head||latestMain!==currentMain||
       !(worker||rollback||fresh.auto_merge||ownerReleaseIntent(fresh,repo))){
      await status('pending','candidate moved; re-evaluating');await redispatch();return;
    }
    await status('pending','reconciled generated shell; new exact-head checks required');
    if(DRY)console.log('[dry-run] would fast-forward opted-in PR branch '+fresh.head.ref);
    else pushReconciledHead({cwd,repo,branch:fresh.head.ref,commit:reconciled.commit,token});
    await redispatch();return;
  }
  if(process.env.TESTS_RESULT!=='success')return hold('unit suites failed or regressed on the merge with main (see run)');
  const mainNow=(await api('repos/'+repo+'/git/ref/heads/main')).object.sha;
  const cmp=await api('repos/'+repo+'/compare/'+mainNow+'...'+head);
  if(emergency&&(cmp.behind_by>0||mainNow!==process.env.TESTED_MAIN))return hold('Owner Revert is stale; main moved. No automatic retry.');
  if(cmp.behind_by>0){
    if(!optedIn)return hold('tested OK merged with main, but the branch is '+cmp.behind_by+' behind main: enable auto-merge to release','pending');
    if(mainNow!==process.env.TESTED_MAIN){await status('pending','main moved; re-evaluating');await redispatch();return;}
    await status('pending','tested OK merged with main; updating the branch with main');
    await api('repos/'+repo+'/pulls/'+pr+'/update-branch',{method:'PUT',body:JSON.stringify({expected_head_sha:head})});
    let moved=DRY;
    for(let i=0;i<30&&!DRY;i++){await sleep(5000);if((await api('repos/'+repo+'/pulls/'+pr)).head.sha!==head){moved=true;break;}}
    if(!moved)return hold('branch update did not produce a new head; author integration required');
    console.log('UPDATED branch with main '+mainNow.slice(0,12)+'; re-running the gate on the new head');
    await redispatch();return;
  }
  if(mainNow!==process.env.TESTED_MAIN){console.log('main moved during evaluation; re-running');await status('pending','main moved; re-evaluating');await redispatch();return;}
  // A known mandatory failure is terminal: do not hold the global writer
  // for up to 30 minutes polling another check that cannot make it releasable.
  const std=Object.fromEntries((process.env.STD_RESULTS||'').split(/\s+/).filter(Boolean).map(x=>x.split('=')));
  const stdBad=STD_REQUIRED.filter(k=>std[k]!=='success');
  if(stdBad.length)return hold('standard checks did not pass on this exact head: '+stdBad.map(k=>k+'='+(std[k]||'missing')).join(', '),stdBad.every(k=>std[k]==='skipped'||!std[k])?'pending':'failure');
  console.log('standard checks passed on '+head+': '+STD_REQUIRED.join(', '));
  const otherChecks=await waitForOtherHeadChecks({api,repo,head,runId:process.env.RUN_ID,
    isCurrent:async()=>{
      const [fresh,ref]=await Promise.all([api('repos/'+repo+'/pulls/'+pr),api('repos/'+repo+'/git/ref/heads/main')]);
      return fresh.state==='open'&&fresh.base.ref==='main'&&fresh.head.sha===head&&ref.object.sha===process.env.TESTED_MAIN;
    }});
  if(otherChecks.stale){
    const fresh=await api('repos/'+repo+'/pulls/'+pr);
    if(fresh.state!=='open'||fresh.base.ref!=='main'||fresh.head.sha!==head){console.log('Candidate superseded while waiting; new head untouched');await redispatch();return;}
    if(emergency)return hold('Owner Revert is stale; main moved. No automatic retry.');
    await status('pending','main moved; re-evaluating');await redispatch();return;
  }
  if(!otherChecks.ok)return hold(otherChecks.reason);
  // The owner decision is evaluated only after the actual checks and exact
  // main alignment. A failed or skipped protected job cannot authorize it.
  // A single deliberate failed-job retry is eligible only if the first
  // attempt never reached native review and all original successful evidence
  // is bound to this exact head/base. Revalidate independent of the gate's
  // readiness step; a prior owner approval can never be reused.
  if(sens.length){
    if(!await verifiedLiveBaseline({api,repo,main:mainNow}))return hold(WAIT_LIVE+'previous production revision unverified','pending');
    const attempt=process.env.RUN_ATTEMPT;
    if(process.env.SENSITIVE_REVIEW_RESULT!=='success'||!['1','2'].includes(attempt))return hold('native owner review required: '+sens[0]);
    const [repository,environment]=await Promise.all([
      api('repos/'+repo),
      api('repos/'+repo+'/environments/'+SENSITIVE_ENV)
    ]);
    let approved;
    if(attempt==='1'){
      const reviews=await api('repos/'+repo+'/actions/runs/'+process.env.RUN_ID+'/approvals');
      approved=ownerApproved({owner:repository.owner,environment,reviews,attempt,jobResult:process.env.SENSITIVE_REVIEW_RESULT});
    }else{
      const proof=await verifySensitiveRetry({api,repo,pr,head,base:mainNow,runId:process.env.RUN_ID,attempt,phase:'after-review'});
      if(!proof.ok)return hold('native retry provenance unverified: '+proof.reason);
      approved=ownerApprovedOnVerifiedRetry({proof,owner:repository.owner,environment,jobResult:process.env.SENSITIVE_REVIEW_RESULT});
    }
    if(!approved)return hold('native owner review unverified: '+sens[0]);
    console.log('Native exact-run owner approval verified for '+sens.length+' sensitive paths');
  }
  p=await api('repos/'+repo+'/pulls/'+pr);
  if(p.head.sha!==head||p.state!=='open'||p.base.ref!=='main'||p.draft&&!worker||ownerExplicitHold(p,repo))return hold('PR changed during evaluation','pending');
  if(sens.length&&(await api('repos/'+repo+'/git/ref/heads/main')).object.sha!==mainNow){await status('pending','main changed after owner review; fresh evaluation required');await redispatch();return;}
  // Do not accept a second ordinary deployment until the exact preceding Pages build is actually verified.
  // Only the owner's exact inverse of the latest verified Pages predecessor can recover a broken live baseline.
  // The ordinary checks, sensitive review and protected merge still apply. No multi-service restore is implied.
  if(emergency){if(!await exactOwnerRevert({api,repo,p,main:mainNow,sensitive:sens.length>0}))return hold('Owner Revert no longer has exact verified predecessor proof');}
  else if(!await verifiedLiveBaseline({api,repo,main:mainNow}))return hold(WAIT_LIVE+'previous production revision unverified','pending');
  if(worker&&p.draft){
    await api('graphql',{method:'POST',body:JSON.stringify({query:'mutation($id:ID!){markPullRequestReadyForReview(input:{pullRequestId:$id}){pullRequest{isDraft}}}',variables:{id:p.node_id}})});
    console.log('marked the worker draft ready for review');
  }
  await status('success','passed on '+head.slice(0,12)+' merged with main '+mainNow.slice(0,12));
  const reviews=await api('repos/'+repo+'/pulls/'+pr+'/reviews?per_page=100');
  if(!reviews.some(r=>r.user?.login==='github-actions[bot]'&&r.state==='APPROVED'&&r.commit_id===head)){
    await api('repos/'+repo+'/pulls/'+pr+'/reviews',{method:'POST',body:JSON.stringify({commit_id:head,event:'APPROVE',
      body:'Automated release gate passed on '+head+' merged with main '+mainNow+': same-repository head, '+(sens.length?'native owner-reviewed sensitive paths':'no sensitive paths')+', no conflicts, no unit-suite regressions, standard checks (rules, calibration, contributions, role evidence, mobile iPhone 13 and Pixel 7) passed on this head, no other check failed. Run: '+process.env.RUN_URL})});
    console.log('APPROVED '+head);
  }
  // Use the existing protected merge API for a ready owner-backed PR that
  // has no native auto-merge toggle. Never merge a draft or explicit hold.
  if(!worker&&!rollback&&(!ownerReleaseIntent(p,repo)||p.auto_merge)){
    // Keep the existing native auto-merge mechanism. Wait briefly for its actual
    // transition so the next queue admission sees the new main, not an old base.
    for(let i=0;i<12;i++){
      const fresh=await api('repos/'+repo+'/pulls/'+pr);
      if(fresh.merged){console.log('MERGED via native auto-merge '+fresh.merge_commit_sha);return;}
      if(fresh.state!=='open'||!fresh.auto_merge||fresh.head.sha!==head)break;
      if(DRY)break;
      await sleep(5000);
    }
    console.log('All checks passed; native auto-merge has not completed. No new test retry or approval requested.');
    return;
  }
  let merged=null;
  for(let i=0;i<12&&!merged;i++){
    try{
      const fresh=await api('repos/'+repo+'/pulls/'+pr);
      const current=(await api('repos/'+repo+'/git/ref/heads/main')).object.sha;
      if(fresh.head.sha!==head||fresh.state!=='open'||fresh.draft||current!==mainNow||(!worker&&!rollback&&!ownerReleaseIntent(fresh,repo)))
        return hold('release intent or exact candidate changed before merge','pending');
      merged=await api('repos/'+repo+'/pulls/'+pr+'/merge',{method:'PUT',body:JSON.stringify({sha:head,merge_method:'squash',
      commit_title:p.title+' (#'+pr+')',commit_message:'Released by the automated release gate. Author: '+p.user.login+'. Run: '+process.env.RUN_URL})});}
    catch(e){console.log('merge not yet accepted: '+e.message.slice(0,120));await sleep(10000);}
  }
  if(!merged?.merged)return hold('approved but GitHub did not accept the merge');
  console.log('MERGED '+merged.sha);
  try{await api('repos/'+repo+'/pages/builds',{method:'POST'});console.log('Pages build requested');}catch(e){console.log('Pages build request: '+e.message.slice(0,120));}
  await api('repos/'+repo+'/actions/workflows/release-verify.yml/dispatches',{method:'POST',body:JSON.stringify({ref:'main',inputs:{sha:merged.sha}})});
  console.log('production verification dispatched for '+merged.sha);
  try{await api('repos/'+repo+'/actions/workflows/release-gate-sweep.yml/dispatches',{method:'POST',body:JSON.stringify({ref:'main'})});console.log('sweep dispatched for queued PRs');}catch(e){console.log('sweep dispatch: '+e.message.slice(0,120));}
}
main().catch(async e=>{
  console.error(e.message);
  try{
    await status('error','gate error: '+e.message);
    if(head)await wakeAfterFailure({api,repo,runId:process.env.RUN_ID});
  }catch{}
  process.exit(1);
});
