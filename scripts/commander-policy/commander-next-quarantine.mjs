// Rollback of activation only: preserve exact historical registry and CR bytes.
// A failed protected live check cannot be interpreted as Wizards undoing a ban.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
const hash=b=>createHash('sha256').update(b).digest('hex');
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
const git=/^[a-f0-9]{40}$/;
const stamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
export function quarantineSuccessor({registry,comprehensive,seal,predecessor,producerRevision,producerRunId,now}){
 const old=JSON.parse(seal),{status,proof}=old;
 need(old.schemaVersion===1&&proof?.successorReference&&proof.verificationKind==='next-policy'&&status.commander.check.outcome==='verified','Only unconfirmed successor activation can be quarantined');
 need(git.test(predecessor)&&git.test(producerRevision)&&/^\d+$/.test(producerRunId)&&stamp(now)&&stamp(status.commander.check.verifiedAt)&&now>status.publishedAt,'Invalid protected rollback context');
 need(hash(registry)===status.commander.artifactSha256&&hash(comprehensive)===status.comprehensive.artifactSha256,'Rollback may not alter policy history');
 const next={...old,status:{...status,releaseId:'commander-'+producerRunId,publishedAt:now,
  commander:{...status.commander,check:{...status.commander.check,outcome:'failed',attemptedAt:now}}},proof:{...proof,
  predecessor,producerRevision,producerRunId,verificationKind:'quarantined-successor-policy',previousSealSha256:hash(seal)}};
 const bytes=Buffer.from(JSON.stringify(next));need(bytes.length<=65536,'Rollback seal exceeds bounds');return {registry,comprehensive,seal:bytes};
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 need(process.env.GITHUB_EVENT_NAME==='schedule'&&process.env.GITHUB_REF==='refs/heads/main','Protected rollback only');
 const [prior,predecessor,out]=process.argv.slice(2);
 const read=n=>readFileSync(join(prior,n+'.json'));
 const result=quarantineSuccessor({registry:read('registry'),comprehensive:read('comprehensive'),seal:read('seal'),predecessor,producerRevision:process.env.GITHUB_SHA,producerRunId:process.env.GITHUB_RUN_ID,now:new Date().toISOString()});
 mkdirSync(out,{recursive:true});for(const [key,bytes] of Object.entries(result))writeFileSync(join(out,key+'.json'),bytes,{flag:'wx'});
}
