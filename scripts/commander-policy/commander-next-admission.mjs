// Offline seal builder; caller MUST obtain live proofs independently through
// the protected release loader. This code cannot fetch, deploy, or write refs.
import {createHash} from 'node:crypto';
import {validateRegistryAppendOnly} from '../../commander-policy/v1/format-registry-v1.mjs';
import {inspectFormatMonitoring,compatibleFormatMonitoring} from '../../commander-policy/v1/format-monitoring-v1.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const parse=b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
const need=(ok,why)=>{if(!ok)throw new Error(why)};
const git=/^[a-f0-9]{40}$/,sha=/^[a-f0-9]{64}$/;
const stamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const fresh=(x,now,max=600000)=>Number.isFinite(Date.parse(x))&&Date.parse(x)<=Date.parse(now)&&Date.parse(now)-Date.parse(x)<=max;
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function prepareNextCommanderAdmission({previous,candidate,live,observation,status,comprehensive,predecessor,producerRevision,producerRunId,now}={}){
 need(stamp(now)&&git.test(predecessor)&&git.test(producerRevision)&&/^\d+$/.test(producerRunId),'Missing protected publisher context');
 for(const [b,max] of [[previous?.seal,65536],[previous?.registry,524288],[previous?.comprehensive,5242880],[candidate?.registry,524288],[candidate?.receipt,65536],[candidate?.anchor,32768],[candidate?.identities,65536],[observation,524288],[status,65536],[comprehensive,5242880]])need(Buffer.isBuffer(b)&&b.length>0&&b.length<=max,'Missing or oversized exact admission data');
 const old=parse(previous.seal),oldStatus=old.status,r=parse(candidate.receipt),anchor=parse(candidate.anchor),ids=parse(candidate.identities),obs=parse(observation),crStatus=parse(status),cr=parse(comprehensive);
 const registry=validateRegistryAppendOnly(parse(previous.registry),parse(candidate.registry));
 const version=registry.versions.at(-1);
 need(registry.versions.length===parse(previous.registry).versions.length+1&&r.kind==='candidate-not-admitted'&&r.schemaVersion===1&&r.versionId===version.id&&version.effectiveFrom===r.stagedAt&&fresh(r.stagedAt,now,86400000),'Expected explicit new, effective, staged policy');
 need(old.schemaVersion===1&&hash(previous.seal)===r.previousSealSha256&&hash(previous.registry)===oldStatus.commander.artifactSha256&&hash(previous.registry)===r.baselineSha256&&hash(previous.comprehensive)===oldStatus.comprehensive.artifactSha256&&hash(comprehensive)===hash(previous.comprehensive)&&hash(comprehensive)===r.comprehensiveSha256&&hash(candidate.registry)===r.registrySha256,'Candidate bytes or current predecessor changed');
 need(hash(candidate.anchor)===r.successorAnchorSha256&&hash(candidate.identities)===r.identitiesSha256&&anchor.registrySha256===r.registrySha256&&eq(anchor.sourceHashes,r.monitoring.sourceHashes),'Successor anchor does not bind exact candidate');
 need(anchor.schemaVersion===1&&typeof ids==='object'&&Object.keys(ids).length<=1000&&Object.values(ids).every(id=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)),'Invalid successor identity seed');
 need(crStatus.artifactSha256===r.comprehensiveSha256&&crStatus.sha256===cr.sha256&&crStatus.effective===cr.effective&&fresh(crStatus.checkedAt,now),'Current CR receipt changed or stale');
 const listing=obs.sources?.announcements,pending=obs.pendingAnnouncements;
 need(Array.isArray(listing?.links)&&hash(Buffer.from(JSON.stringify(listing.links)))===listing.sha256&&Array.isArray(pending)&&
  new Set(pending.map(r=>r.url)).size===pending.length&&pending.every(r=>hash(Buffer.from(JSON.stringify([r.url,r.observedAt,r.listingSha256])))===r.receiptSha256),'Current observation fingerprints differ');
 const accepted=registry.sources.filter(x=>x.kind==='format-announcement').map(x=>x.url).sort(),monitor=inspectFormatMonitoring(obs,accepted,now,600000);
 need(monitor.status==='verified'&&compatibleFormatMonitoring(r.monitoring,monitor.proof),'Current official monitoring no longer agrees with staged candidate');
 const expected={baselineSha256:r.baselineSha256,registrySha256:r.registrySha256,comprehensiveSha256:r.comprehensiveSha256,candidateReceiptSha256:hash(candidate.receipt),versionId:version.id};
 need(live?.schemaVersion===1&&git.test(live.originRevision)&&live.originRevision===candidate.originRevision&&fresh(live.verifiedAt,now)&&live.kind==='protected-live-candidate-check','Independent exact live compatibility not verified');
 const proof={};
 for(const surface of ['pages','hosted']){
  const x=live[surface],v=x?.compatibility,release=x?.release;
  need(git.test(release?.revision??'')&&release.outcome==='verified'&&/^\d+$/.test(release.compatibilityRunId??'')&&stamp(release.verifiedAt)&&release.verifiedAt<=now&&
   v?.kind==='candidate-compatibility-test'&&v.schemaVersion===1&&v.surface===surface&&Object.entries(expected).every(([key,value])=>v[key]===value)&&sha.test(v.transcriptSha256)&&Number.isSafeInteger(v.caseCount)&&v.caseCount>0,'Exact deployed surface did not verify candidate');
  proof[surface]={...release,compatiblePolicySha256:r.registrySha256,comprehensiveArtifactSha256:r.comprehensiveSha256,verifiedAt:live.verifiedAt,candidateReceiptSha256:expected.candidateReceiptSha256,transcriptSha256:v.transcriptSha256,caseCount:v.caseCount};
 }
 need(live.pages.compatibility.transcriptSha256===live.hosted.compatibility.transcriptSha256&&live.pages.compatibility.caseCount===live.hosted.compatibility.caseCount,'Consumer compatibility transcripts disagree');
 const check=artifactSha256=>({outcome:'verified',attemptedAt:now,verifiedAt:now,artifactSha256});
 const result={schemaVersion:1,status:{...oldStatus,releaseId:'commander-'+producerRunId,publishedAt:now,
  commander:{versionId:version.id,artifactSha256:r.registrySha256,publishedAt:now,check:check(r.registrySha256)},
  comprehensive:{...oldStatus.comprehensive,check:check(r.comprehensiveSha256)}},
  proof:{predecessor,producerRevision,producerRunId,observationSha256:hash(observation),consumers:proof,announcementUrls:accepted,monitoring:monitor.proof,
   verificationKind:'next-policy',previousSealSha256:hash(previous.seal),candidateOrigin:live.originRevision,candidateReceiptSha256:expected.candidateReceiptSha256,
   successorReference:{anchor,identities:ids,anchorSha256:r.successorAnchorSha256,identitiesSha256:r.identitiesSha256},
   deploymentCompatibility:{pages:live.pages.release,hosted:live.hosted.release}}};
 const seal=Buffer.from(JSON.stringify(result));need(seal.length<=65536,'New publication seal exceeds bound');
 return {registry:candidate.registry,comprehensive,seal};
}

if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 const {readFileSync,writeFileSync,mkdirSync}=await import('node:fs');
 const {join}=await import('node:path');
 const [stage,prior,obs,status,cr,predecessor,out]=process.argv.slice(2);
 need(process.env.GITHUB_REF==='refs/heads/main'&&process.env.GITHUB_EVENT_NAME==='schedule','Protected schedule only');
 const s=n=>readFileSync(join(stage,n)),p=n=>readFileSync(join(prior,n));
 const result=prepareNextCommanderAdmission({previous:{seal:p('seal.json'),registry:p('registry.json'),comprehensive:p('comprehensive.json')},
  candidate:{registry:s('registry.json'),receipt:s('candidate-receipt.json'),anchor:s('successor-anchor.json'),identities:s('exact-oracle-identities.json'),originRevision:parse(s('origin.json')).revision},
  live:parse(s('live-proof.json')),observation:readFileSync(obs),status:readFileSync(status),comprehensive:readFileSync(cr),
  predecessor,producerRevision:process.env.GITHUB_SHA,producerRunId:process.env.GITHUB_RUN_ID,now:new Date().toISOString()});
 mkdirSync(out,{recursive:true});
 for(const [key,bytes] of Object.entries(result))writeFileSync(join(out,key+'.json'),bytes,{flag:'wx'});
}
