// A single deliberate GitHub failed-job retry can reuse GitHub's own prior
// successful dependencies, but never a prior native owner approval. Loaded
// exclusively from the exact protected main revision, not candidate content.
import {unchangedAutomaticFailure} from './gate-receipt.mjs';
import {ownerApprovalMatches} from './sensitive-review.mjs';
const verifiedFinalProofs=new WeakMap();
const REPO='evercrafting/evercraft-prototype',WORKFLOW_ID=454769454;
const SHA=/^[a-f0-9]{40}$/,ID=/^[1-9][0-9]*$/;
const REVIEW_PREFIX='Owner review PR ';
const WORKFLOWS=['rules-interaction-tests','score-calibration','score-contribution-check','score-role-evidence','installed-username-onboarding'];
const ROOT_PREFIX=['std-rules / ','std-calibration / ','std-contributions / ','std-role / ','std-mobile / '];
const OWNER_ID=363277990;
const DENY=reason=>({ok:false,reason});
const numId=v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
const asId=v=>String(v??'');
const isCheck=j=>j.name==='tests'||ROOT_PREFIX.some(p=>j.name.startsWith(p));
const isAggregate=j=>/^std-mobile \/ mobile \((iPhone 13|Pixel 7)\)$/.test(j.name);
const isReview=j=>j.name.startsWith(REVIEW_PREFIX);
const sameArray=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
function runMatches(run,{repo,pr,base,runId},attempt){
 if(!run||asId(run.id)!==runId||run.run_attempt!==attempt||run.workflow_id!==WORKFLOW_ID||
   run.path!=='.github/workflows/release-gate.yml'||run.display_title!=='Gate PR '+pr||
   run.head_branch!=='main'||run.head_sha!==base||run.event!=='workflow_dispatch'||
   run.repository?.full_name!==repo||run.head_repository?.full_name!==repo)return false;
 // All five reusable standard workflow definitions must be pinned to the same
 // trusted base; an omitted or new workflow requires a fresh review of policy.
 const refs=run.referenced_workflows;
 return Array.isArray(refs)&&refs.length===WORKFLOWS.length&&
  refs.every(x=>x.sha===base&&x.ref==='refs/heads/main')&&
  sameArray(refs.map(x=>x.path),WORKFLOWS.map(x=>repo+'/.github/workflows/'+x+'.yml@'+base));
}
function parseJobs(value,{base,runId},allowedAttempts){
 if(!value||!Array.isArray(value.jobs)||value.total_count!==value.jobs.length||value.jobs.length===0||value.jobs.length>100)return null;
 const out=new Map(),ids=new Set();
 for(const j of value.jobs){
  if(typeof j.name!=='string'||!j.name||!numId(j.id)||ids.has(j.id)||out.has(j.name)||
   asId(j.run_id)!==runId||j.head_sha!==base||!allowedAttempts.includes(j.run_attempt)||!Array.isArray(j.steps))return null;
  ids.add(j.id);out.set(j.name,j);
 }
 return out;
}
const passed=j=>j?.status==='completed'&&j.conclusion==='success';
const skipped=j=>j?.status==='completed'&&j.conclusion==='skipped'&&j.steps.length===0;
function exactJobs(two){
 return [...two.values()].filter(j=>j.run_attempt===2);
}
function authorizedComment(comments,{repo,pr,head,base,runId},rootFailureIds,firstEnded,started){
 if(!Array.isArray(comments)||comments.length>100)return false;
 const label='EverCraft exact retry authorization\n';
 return comments.some(c=>{
  if(c.user?.id!==OWNER_ID||c.user?.type!=='User'||typeof c.body!=='string'||!c.body.startsWith(label))return false;
  const at=Date.parse(c.created_at||''),updated=Date.parse(c.updated_at||'');
  // A changed or backdated authorization is not an exact pre-retry record.
  if(!Number.isFinite(at)||!Number.isFinite(updated)||updated!==at||at<firstEnded||at>=started)return false;
  try{
   const v=JSON.parse(c.body.slice(label.length));
   return v.repository===repo&&v.pr===pr&&v.head===head&&v.base===base&&v.runId===runId&&v.attempt===2&&
    Array.isArray(v.failedJobs)&&v.failedJobs.every(numId)&&sameArray(v.failedJobs,rootFailureIds)&&
    ['runner-acquisition','aggregate-timeout','diagnosed-transient'].includes(v.category)&&
    typeof v.diagnosis==='string'&&v.diagnosis.trim().length>=30&&v.diagnosis.length<=1000;
  }catch{return false;}
 });
}
export async function verifySensitiveRetry({api,repo,pr,head,base,runId,attempt,phase}){
 const scope={repo,pr,head,base,runId:String(runId||'')};
 if(repo!==REPO||!numId(pr)||!SHA.test(head||'')||!SHA.test(base||'')||!ID.test(scope.runId)||
   attempt!=='2'||!['before-review','after-review'].includes(phase))return DENY('only a single exact pre-review retry is eligible');
 const root='repos/'+repo,run=root+'/actions/runs/'+scope.runId;
 try{
  const [first,current,priorJobs,currentJobs,reviews,statuses,comments,p,ref]=await Promise.all([
   api(run+'/attempts/1'),api(run+'/attempts/2'),api(run+'/attempts/1/jobs?per_page=100'),
   api(run+'/attempts/2/jobs?per_page=100'),api(run+'/approvals'),
   api(root+'/commits/'+head+'/statuses?per_page=100'),api(root+'/issues/'+pr+'/comments?per_page=100'),
   api(root+'/pulls/'+pr),api(root+'/git/ref/heads/main')
  ]);
  if(!runMatches(first,scope,1)||!runMatches(current,scope,2)||
    first.status!=='completed'||first.conclusion!=='failure'||current.status!=='in_progress'||
    first.check_suite_id!==current.check_suite_id||!numId(first.check_suite_id))
    return DENY('unverified protected workflow attempt identity');
  if(p?.number!==pr||p.state!=='open'||p.base?.ref!=='main'||p.head?.repo?.full_name!==repo||p.head.sha!==head||
    ref?.object?.sha!==base)return DENY('head or trusted base has moved');
  const firstStarted=Date.parse(first.run_started_at||''),firstEnded=Date.parse(first.updated_at||''),started=Date.parse(current.run_started_at||'');
  if(!Number.isFinite(firstStarted)||!Number.isFinite(firstEnded)||!Number.isFinite(started)||firstStarted>firstEnded||firstEnded>=started)
    return DENY('uncertain attempt chronology');
  const one=parseJobs(priorJobs,scope,[1]),two=parseJobs(currentJobs,scope,[1,2]);
  if(!one||!two)return DENY('missing, malformed or incomplete attempt job records');
  const firstReview=[...one.values()].filter(isReview);
  if(firstReview.length!==1||!skipped(firstReview[0])||!skipped(one.get('review-readiness'))||
    !passed(one.get('resolve'))||!one.get('resolve').steps.some(s=>s.name==='Resolve the PR head and current main'&&passed(s))||
    one.get('release-gate')?.status!=='completed'||one.get('release-gate')?.conclusion!=='failure')
    return DENY('first attempt already reached review or lacks successful trusted resolution');
  const newJobs=exactJobs(two),newByName=new Map(newJobs.map(j=>[j.name,j]));
  // Failed-job reruns keep the successful resolver output. A rerun of resolve
  // could create mixed revision evidence; reject even if it resolves the same SHA.
  if(newByName.has('resolve'))return DENY('resolver was re-executed; fresh gate required');
  const firstChecks=[...one.values()].filter(isCheck);
  const rootFailures=firstChecks.filter(j=>!isAggregate(j)&&j.status==='completed'&&['failure','timed_out'].includes(j.conclusion));
  if(!firstChecks.some(j=>j.name==='tests')||ROOT_PREFIX.some(prefix=>!firstChecks.some(j=>j.name.startsWith(prefix)))||
    rootFailures.length===0||firstChecks.some(j=>j.status!=='completed'||!['success','failure','skipped','timed_out'].includes(j.conclusion)))
    return DENY('first attempt did not record a complete mandatory check failure');
  // Admission requires all mandatory jobs in the dependency graph to be green
  // now: each is either a carried success in attempt 1 or a successful rerun.
  // No failed/skipped/unknown job can be treated as a carried result.
  for(const j of firstChecks){
   const replacement=newByName.get(j.name);
   if(!passed(replacement??j))return DENY('mandatory job not verified: '+j.name);
  }
  if(newJobs.some(j=>isCheck(j)&&(!one.has(j.name)||!passed(j))))return DENY('unexpected or failing retry check');
  if(!Array.isArray(statuses)||!statuses.some(s=>unchangedAutomaticFailure({status:s,repo,main:base})&&
    s.target_url==='https://github.com/'+repo+'/actions/runs/'+scope.runId&&
    Date.parse(s.created_at||'')>=firstStarted&&Date.parse(s.created_at||'')<=firstEnded))
    return DENY('no trusted first-attempt failure receipt for this exact head and base');
  if(!authorizedComment(comments,scope,rootFailures.map(j=>j.id),firstEnded,started))
    return DENY('no exact documented transient-retry authorization after first failure');
  if(!Array.isArray(reviews))return DENY('native review history unavailable');
  const readiness=newByName.get('review-readiness'),nowReview=newJobs.filter(isReview);
  if(phase==='before-review'){
   if(readiness?.status!=='in_progress'||reviews.length!==0||
     nowReview.some(j=>j.status!=='queued'&&j.status!=='waiting'&&j.status!=='requested'&&j.status!=='pending'))
    return DENY('retry must begin its first native review with no earlier approval history');
  }else{
   const reviewName=REVIEW_PREFIX+pr+' head '+head+' base '+base;
   if(!passed(readiness)||nowReview.length!==1||nowReview[0].name!==reviewName||!passed(nowReview[0])||
     !nowReview[0].steps.some(s=>s.name==='Owner review receipt (no credentials or PR code)'&&passed(s))||
     reviews.length!==1)
    return DENY('retry lacks fresh attempt-two exact native review evidence');
  }
  const proof={ok:true,reason:'exact first-attempt failure and single pre-review retry verified',reviews};
  if(phase==='after-review')verifiedFinalProofs.set(proof,structuredClone(reviews));
  return proof;
 }catch{return DENY('retry provenance unavailable; fresh exact gate required');}
}

// Neither a caller-supplied boolean nor a pre-review result can authorize
// release, and the existing owner/environment identity checks are unchanged.
export function ownerApprovedOnVerifiedRetry({proof,owner,environment,jobResult}){
 return !!proof&&verifiedFinalProofs.has(proof)&&ownerApprovalMatches({reviews:verifiedFinalProofs.get(proof),owner,environment,jobResult});
}
