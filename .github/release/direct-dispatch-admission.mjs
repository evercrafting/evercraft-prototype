// Prevent fresh ordinary manual dispatches from jumping the serialized sweep.
// Only redirect a positively identified owner-authored ordinary release request.
// Preserve native rollback, explicit diagnostics, uncertain history, and reruns;
// no change to authorization, mandatory checks, or final-writer protections.
import {ownerReleaseIntent} from './release-intent.mjs';
import {ownerRevertIntent} from './owner-revert.mjs';
import {receiptBase} from './gate-receipt.mjs';
const REPO='evercrafting/evercraft-prototype',OWNER=363277990,WORKFLOW=454769454;
const SHA=/^[a-f0-9]{40}$/,ID=/^[1-9][0-9]*$/;
const owner=a=>a?.id===OWNER&&a.login==='evercrafting'&&a.type==='User';

export function redirectDirectRelease({repo,pr,p,main,runId,run,statuses}){
 if(repo!==REPO||!Number.isSafeInteger(pr)||pr<=0||p?.number!==pr||!SHA.test(main||'')||
    !ID.test(String(runId||''))||!ownerReleaseIntent(p,repo)||ownerRevertIntent(p,repo))return false;
 // Trust API provenance, not PR titles, caller-supplied actor names or a label.
 if(!run||String(run.id)!==String(runId)||run.workflow_id!==WORKFLOW||
    run.path!=='.github/workflows/release-gate.yml'||run.display_title!=='Gate PR '+pr||
    run.head_branch!=='main'||run.head_sha!==main||run.event!=='workflow_dispatch'||
    run.run_attempt!==1||run.repository?.full_name!==repo||run.head_repository?.full_name!==repo||
    !owner(run.actor)||!owner(run.triggering_actor))return false;
 // An unavailable, incomplete or ambiguous status history is not proof of a
 // fresh request. Existing incident-diagnostic behavior remains unchanged.
 if(!Array.isArray(statuses))return false;
 const previous=statuses.find(s=>s.context==='evercraft/release-gate');
 if(!previous)return true;
 // Stale terminal exact-base results are already reconsidered by the sweep.
 // A current-base receipt or pending/legacy/unknown decision may be a real
 // explicit diagnostic or hold resolution and stays on the existing path.
 const testedBase=receiptBase(previous.description);
 const prefix='https://github.com/'+repo+'/actions/runs/';
 return previous.creator?.login==='github-actions[bot]'&&
   ['success','failure','error'].includes(previous.state)&&!!testedBase&&testedBase!==main&&
   typeof previous.target_url==='string'&&previous.target_url.startsWith(prefix)&&
   ID.test(previous.target_url.slice(prefix.length));
}
