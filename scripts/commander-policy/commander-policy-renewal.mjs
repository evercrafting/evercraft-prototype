// Re-attest an unchanged exact published policy via the existing scheduled
// publisher. Never append an unreviewed version, refresh from a CR-only run,
// change history, or accept a self-declared consumer compatibility receipt.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {assembleObservedDecember14} from './commander-dec14-assemble.mjs';
import {inspectFormatMonitoring} from '../../commander-policy/v1/format-monitoring-v1.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const sha=/^[a-f0-9]{64}$/;
const git=/^[a-f0-9]{40}$/;
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const fresh=(x,now)=>Number.isFinite(Date.parse(x))&&Date.parse(x)<=Date.parse(now)&&Date.parse(now)-Date.parse(x)<=600000;
const need=(ok,why)=>{if(!ok)throw new Error(why);};
const parse=b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
const packed=x=>Buffer.from(JSON.stringify(x));
const read=(p,max)=>{const b=readFileSync(p);need(b.length>0&&b.length<=max,'Missing or oversized renewal input');return b;};
const rex=/https:\/\/magic\.wizards\.com\/en\/news\/(?:announcements|feature)\/[a-z0-9-]+$/;
const related=/commander|game-changers?|brackets?|banned|restricted|(?:^|-)rules(?:-|$)|format-update/i;
const repo='evercrafting/evercraft-prototype';

export function prepareCommanderRenewal({previous,origin,priorRun,consumers,activeProof,baseline,freshEvidence,currentComprehensive,currentStatus,currentObservation,predecessor,producerRevision,producerRunId,now}){
 need(iso(now)&&git.test(predecessor)&&git.test(producerRevision)&&/^\d+$/.test(producerRunId),'Expected exact protected schedule');
 const seal=parse(previous.seal),status=seal.status,proof=seal.proof;
 need(seal.schemaVersion===1&&status?.schemaVersion===1&&proof&&
  hash(previous.registry)===status.commander.artifactSha256&&hash(previous.comprehensive)===status.comprehensive.artifactSha256,
  'Existing immutable Commander bundle is incomplete');
 const at=Date.parse(status.publishedAt),commitAt=Date.parse(origin?.commit?.committer?.date),start=Date.parse(priorRun?.run_started_at),end=Date.parse(priorRun?.updated_at);
 need(git.test(origin?.sha??'')&&origin.parents?.length===1&&origin.parents[0].sha===proof.predecessor&&
  String(priorRun?.id)===proof.producerRunId&&priorRun?.repository?.full_name===repo&&priorRun?.head_repository?.full_name===repo&&
  priorRun.path==='.github/workflows/rules-sync.yml'&&priorRun.head_branch==='main'&&['schedule','workflow_dispatch','push'].includes(priorRun.event)&&
  priorRun.status==='completed'&&priorRun.conclusion==='success'&&priorRun.head_sha===proof.producerRevision&&
  [at,commitAt,start,end].every(Number.isFinite)&&start<=at&&at<=commitAt+999&&commitAt<=end&&end<=Date.parse(now)&&
  at<Date.parse(now),'Existing seal has no independently verified producer');
 const prior=parse(previous.registry),oldRules=parse(previous.comprehensive);
 const recorded=prior.versions.at(-1);
 if(proof.successorReference){
  need(recorded?.id===status.commander.versionId&&['next-policy','unchanged-successor-policy','quarantined-successor-policy'].includes(proof.verificationKind)&&
   proof.successorReference.anchor?.registrySha256===status.commander.artifactSha256,'Invalid retained successor policy');
  const cr=parse(currentComprehensive),receipt=parse(currentStatus);
  need(hash(currentComprehensive)===hash(previous.comprehensive)&&receipt.artifactSha256===hash(currentComprehensive)&&receipt.sha256===cr.sha256&&receipt.effective===cr.effective&&fresh(receipt.checkedAt,now),'Changed Comprehensive Rules require review');
  const observation=parse(currentObservation),known=prior.sources.filter(x=>x.kind==='format-announcement').map(x=>x.url).sort();
  const listing=observation.sources?.announcements;
  need(Array.isArray(listing?.links)&&hash(packed(listing.links))===listing.sha256&&Array.isArray(observation.pendingAnnouncements)&&
   observation.pendingAnnouncements.every(r=>hash(packed([r.url,r.observedAt,r.listingSha256]))===r.receiptSha256),'Invalid fresh observation fingerprint');
  const monitor=inspectFormatMonitoring(observation,known,now,600000);
  need(monitor.status==='verified'&&['commander','bannedRestricted','rulesIndex'].every(k=>monitor.proof.sourceHashes[k]===proof.monitoring.sourceHashes[k]),'Successor official source changed; no stale renewal');
  need(Object.keys(consumers??{}).length===2&&['pages','hosted'].every(k=>{
   const c=consumers[k],p=proof.consumers[k],v=activeProof?.[k]?.compatibility;
   const freshDeployment=activeProof?.schemaVersion===1&&activeProof.kind==='protected-live-candidate-check'&&activeProof.originRevision===proof.candidateOrigin&&
    fresh(activeProof.verifiedAt,now)&&activeProof[k]?.release?.revision===c.revision&&v?.kind==='candidate-compatibility-test'&&v.surface===k&&
    v.candidateReceiptSha256===proof.candidateReceiptSha256&&v.registrySha256===status.commander.artifactSha256&&v.comprehensiveSha256===status.comprehensive.artifactSha256&&
    v.transcriptSha256===p.transcriptSha256&&v.caseCount===p.caseCount;
   return c?.outcome==='verified'&&git.test(c.revision)&&((proof.verificationKind==='unchanged-successor-policy'&&c.revision===p.revision)||freshDeployment)&&
    c.compatiblePolicySha256===status.commander.artifactSha256&&c.comprehensiveArtifactSha256===status.comprehensive.artifactSha256&&
    sha.test(c.candidateReceiptSha256)&&c.candidateReceiptSha256===proof.candidateReceiptSha256&&sha.test(c.transcriptSha256)&&c.transcriptSha256===p.transcriptSha256;
  })&&consumers.pages.transcriptSha256===consumers.hosted.transcriptSha256,'Exact successor deployment compatibility not verified');
  const verify=artifactSha256=>({outcome:'verified',attemptedAt:now,verifiedAt:now,artifactSha256});
  const renewed={schemaVersion:1,status:{...status,releaseId:'commander-'+producerRunId,publishedAt:now,
   commander:{...status.commander,check:verify(status.commander.artifactSha256)},
   comprehensive:{...status.comprehensive,check:verify(status.comprehensive.artifactSha256)}},
   proof:{...proof,predecessor,producerRevision,producerRunId,observationSha256:hash(currentObservation),consumers,monitoring:monitor.proof,
    verificationKind:proof.verificationKind==='quarantined-successor-policy'?'next-policy':'unchanged-successor-policy',previousSealSha256:hash(previous.seal),deploymentCompatibility:activeProof?{pages:activeProof.pages.release,hosted:activeProof.hosted.release}:proof.deploymentCompatibility}};
  const seal=packed(renewed);need(seal.length<=65536,'Retained successor proof exceeds bound');
  return {registry:previous.registry,comprehensive:previous.comprehensive,seal};
 }
 need(recorded?.id===status.commander.versionId&&recorded.id==='commander-2026-12-14','Current policy requires a newly reviewed adapter');
 const observed=parse(freshEvidence.officialObservation);
 need(iso(observed.sourceVerifiedAt)&&fresh(observed.sourceVerifiedAt,now),'Commander source observations are not fresh');
 for(const key of ['ban','brackets','format','restricted'])
  need(hash(freshEvidence.articles[key])===observed.sources[key].sha256,'Fresh official evidence bytes differ');
 // The parser already verified the exact reviewed facts against current
 // authoritative sources. Independently rebuild the model and compare every
 // semantic field, ignoring only fresh evidence digests and verification time.
 const base=parse(baseline);
 const regenerated=assembleObservedDecember14(base,observed,{activateAt:now,interactionSourceId:base.versions.at(-1).mechanicalCompatibility.comprehensiveRulesSourceId});
 const shape=registry=>({...registry,
  sources:registry.sources.map((s,i)=>i<base.sources.length?s:{...s,verifiedAt:null,sha256:null}),
  versions:registry.versions.map((v,i)=>i<base.versions.length?v:{...v,effectiveFrom:null})});
 need(JSON.stringify(shape(prior))===JSON.stringify(shape(regenerated)),'Official policy facts or historical identity mapping changed');
 const cr=parse(currentComprehensive),receipt=parse(currentStatus);
 need(cr.sha256===oldRules.sha256&&cr.effective===oldRules.effective&&
  JSON.stringify(cr.rules)===JSON.stringify(oldRules.rules)&&
  receipt.sha256===cr.sha256&&receipt.artifactSha256===hash(currentComprehensive)&&fresh(receipt.checkedAt,now),
  'Comprehensive Rules changed or were not freshly verified');
 const observation=parse(currentObservation),sources=observation.sources??{},expected={announcements:'/en/news/announcements',commander:'/en/formats/commander',bannedRestricted:'/en/banned-restricted-list',rulesIndex:'/en/rules'};
 const listing=sources.announcements;
 need(observation.schemaVersion===1&&Array.isArray(observation.failedSources)&&observation.failedSources.length===0&&
  fresh(observation.checkedAt,now)&&Object.entries(expected).every(([key,path])=>sources[key]?.url==='https://magic.wizards.com'+path&&
   sha.test(sources[key].sha256)&&sources[key].lastVerifiedAt===observation.checkedAt)&&
  Array.isArray(listing.links)&&listing.links.length>=3&&listing.links.every((url,i)=>rex.test(url)&&(!i||listing.links[i-1]<url))&&
  hash(packed(listing.links))===listing.sha256&&Array.isArray(observation.pendingAnnouncements),'Official monitoring receipt is incomplete');
 const known=new Set(prior.sources.filter(x=>x.kind==='format-announcement').map(x=>x.url));
 for(const pending of observation.pendingAnnouncements){
  need(rex.test(pending?.url??'')&&sha.test(pending.listingSha256??'')&&
   Number.isFinite(Date.parse(pending.observedAt))&&Date.parse(pending.observedAt)<=Date.parse(observation.checkedAt)&&
   hash(packed([pending.url,pending.observedAt,pending.listingSha256]))===pending.receiptSha256,
   'Malformed retained official announcement');
  if(related.test(pending.url.split('/').at(-1)))
   need(known.has(pending.url),'Unreviewed format announcement requires a new candidate');
 }
 const monitor=inspectFormatMonitoring(observation,[...known],now,600000);
 need(monitor.status==='verified','Official format monitoring requires review');
 const exactConsumers=consumers??proof.consumers;
 need(Object.keys(exactConsumers??{}).length===2&&['pages','hosted'].every(k=>{
  const c=exactConsumers[k];return c?.outcome==='verified'&&git.test(c.revision??'')&&
   c.compatiblePolicySha256===status.commander.artifactSha256&&c.comprehensiveArtifactSha256===status.comprehensive.artifactSha256&&
   /^\d+$/.test(c.compatibilityRunId??'')&&iso(c.verifiedAt)&&c.verifiedAt<=now;
 }),'Exact current deployment compatibility remains unverified');
 const commanderAt=status.commander.publishedAt??status.publishedAt;
 need(iso(commanderAt)&&commanderAt<=status.publishedAt&&iso(status.comprehensive.publishedAt)&&status.comprehensive.publishedAt<=status.publishedAt&&
  iso(status.commander.check?.verifiedAt)&&status.commander.check.verifiedAt<=now&&
  iso(status.comprehensive.check?.verifiedAt)&&status.comprehensive.check.verifiedAt<=now,'Prior policy clocks are invalid');
 const verify=artifactSha256=>({outcome:'verified',attemptedAt:now,verifiedAt:now,artifactSha256});
 const renewed={schemaVersion:1,status:{...status,releaseId:'commander-'+producerRunId,publishedAt:now,
  commander:{...status.commander,publishedAt:commanderAt,check:verify(status.commander.artifactSha256)},
  comprehensive:{...status.comprehensive,check:verify(status.comprehensive.artifactSha256)}},
  proof:{predecessor,producerRevision,producerRunId,observationSha256:hash(currentObservation),consumers:exactConsumers,
   announcementUrls:proof.announcementUrls,monitoring:monitor.proof,verificationKind:'unchanged-policy',previousSealSha256:hash(previous.seal)}};
 return {registry:previous.registry,comprehensive:previous.comprehensive,seal:packed(renewed)};
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 const [priorDir,metadataDir,freshDir,baselineFile,rulesFile,statusFile,observationFile,predecessor,outDir]=process.argv.slice(2);
 need(['schedule','workflow_dispatch','push'].includes(process.env.GITHUB_EVENT_NAME)&&process.env.GITHUB_REF==='refs/heads/main','Protected main publisher only');
 const r=(dir,name,max)=>read(join(dir,name),max);
 const previous={seal:r(priorDir,'seal.json',64*1024),registry:r(priorDir,'registry.json',512*1024),comprehensive:r(priorDir,'comprehensive.json',5*1024*1024)};
 const freshEvidence=parse(previous.seal).proof?.successorReference?null:{officialObservation:r(freshDir,'commander-observation.json',512*1024),
  articles:Object.fromEntries(['ban','brackets','format','restricted'].map(k=>[k,r(freshDir,k+'.html',2*1024*1024)]))};
 const activeProof=existsSync(join(metadataDir,'active-proof.json'))?parse(r(metadataDir,'active-proof.json',65536)):null;
 const renewed=prepareCommanderRenewal({previous,freshEvidence,activeProof,origin:parse(r(metadataDir,'origin.json',512*1024)),
  priorRun:parse(r(metadataDir,'prior-run.json',256*1024)),consumers:parse(r(metadataDir,'consumers.json',64*1024)),
  baseline:read(baselineFile,512*1024),currentComprehensive:read(rulesFile,5*1024*1024),currentStatus:read(statusFile,64*1024),
  currentObservation:read(observationFile,512*1024),predecessor,producerRevision:process.env.GITHUB_SHA,producerRunId:process.env.GITHUB_RUN_ID,now:new Date().toISOString()});
 mkdirSync(outDir,{recursive:true});
 for(const [name,raw] of Object.entries(renewed))writeFileSync(join(outDir,name+'.json'),raw);
}
