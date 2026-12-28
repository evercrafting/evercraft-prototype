// Local preflight for the existing protected Rules publisher. A return
// value is not a trusted receipt and this module never pushes, deploys, or
// acknowledges observations. The caller must independently authenticate all
// trusted metadata and the same immutable publishing ref before calling.
import {createHash} from 'node:crypto';
import {validateFormatRegistry,validateRegistryAppendOnly} from '../../commander-policy/v1/format-registry-v1.mjs';
import {inspectFormatMonitoring} from '../../commander-policy/v1/format-monitoring-v1.mjs';

const sha=/^[a-f0-9]{64}$/;
const revision=/^[a-f0-9]{40}$/;
const name=/^[a-z][a-z0-9_-]{0,95}$/;
const instant=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const observedInstant=v=>instant(v)?v:
 typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+00:00$/.test(v)&&instant(v.slice(0,-6)+'.000Z')?v.slice(0,-6)+'.000Z':null;
const digest=b=>createHash('sha256').update(b).digest('hex');
const need=(condition,message)=>{if(!condition)throw new TypeError(message)};
const pathKind=/^\/en\/news\/(?:announcements|feature)\/[a-z0-9-]+$/;
const observerSources=Object.freeze({
 announcements:'https://magic.wizards.com/en/news/announcements',
 commander:'https://magic.wizards.com/en/formats/commander',
 bannedRestricted:'https://magic.wizards.com/en/banned-restricted-list',
 rulesIndex:'https://magic.wizards.com/en/rules',
});
const isAnnouncement=value=>{
 try { const u=new URL(value);return u.origin==='https://magic.wizards.com'&&pathKind.test(u.pathname)&&u.href===u.origin+u.pathname }catch{return false}
};
const readBytes=(raw,limit)=>{
 need(raw instanceof Uint8Array&&raw.length>0&&raw.length<=limit,'Invalid artifact bytes');
 return Uint8Array.from(raw);
};
const parse=raw=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
const validCheck=(check,pin,now)=>{
 need(check?.outcome==='verified'&&check.artifactSha256===pin&&
      instant(check.verifiedAt)&&check.verifiedAt===check.attemptedAt&&check.verifiedAt<=now,
      'No exact successful verification');
 return check;
};

export function preflightRulesPublication({input, trustedAdmission, trustedPrior, now}){
 const admission=structuredClone(trustedAdmission), prior=structuredClone(trustedPrior);
 need(instant(now)&&['schedule','workflow_dispatch','push'].includes(admission?.event)&&revision.test(admission.producerRevision??'')&&
       typeof admission.producerRunId==='string'&&/^\d+$/.test(admission.producerRunId)&&
       revision.test(prior?.publicationRevision??'')&&prior.publicationRevision===admission.predecessor&&
       name.test(admission.releaseId??''),'Expected protected publisher and matching predecessor');
 // First adoption starts from the actual protected CR-only predecessor,
 // not a fictitious previously published Commander bundle. The protected job
 // must independently pin its tree shape and exact prior artifacts.
 const bootstrap=prior.kind==='observed-baseline';
 need(bootstrap||prior.kind===undefined||prior.kind==='published','Unrecognized predecessor kind');
 let priorPolicyAt,priorCommanderVerifiedAt,priorComprehensiveVerifiedAt;
 if(bootstrap){
  need(prior.commanderBundleAbsent===true&&prior.releaseId===undefined&&prior.policyPublishedAt===undefined&&
       name.test(prior.baselineVersionId??'')&&instant(prior.baselineVerifiedAt)&&
       sha.test(prior.comprehensiveArtifactSha256??'')&&sha.test(prior.comprehensiveStatusSha256??''),
       'First publication requires an independently verified CR-only predecessor');
  const priorRules=readBytes(input.priorComprehensive,5*1024*1024);
  const priorStatus=readBytes(input.priorComprehensiveStatus,64*1024);
  need(digest(priorRules)===prior.comprehensiveArtifactSha256&&digest(priorStatus)===prior.comprehensiveStatusSha256,
       'First publication predecessor CR bytes differ from trusted pins');
  const oldRules=parse(priorRules),oldStatus=parse(priorStatus);
  const checked=observedInstant(oldStatus.checkedAt);
  need(checked&&checked<=now&&oldStatus.artifactSha256===prior.comprehensiveArtifactSha256&&
       sha.test(oldStatus.sha256??'')&&oldStatus.sha256===oldRules.sha256&&
       oldStatus.effective===oldRules.effective&&Array.isArray(oldRules.rules)&&oldRules.rules.length>0,
       'First publication predecessor CR receipt is incomplete');
  priorPolicyAt=prior.baselineVerifiedAt;
  priorCommanderVerifiedAt=prior.baselineVerifiedAt;
  priorComprehensiveVerifiedAt=checked;
 }else{
  need(name.test(prior.releaseId??'')&&instant(prior.policyPublishedAt)&&
       instant(prior.commanderVerifiedAt)&&instant(prior.comprehensiveVerifiedAt)&&
       prior.policyPublishedAt<=prior.commanderVerifiedAt,
       'Prior publication continuity has not been verified');
  priorPolicyAt=prior.policyPublishedAt;
  priorCommanderVerifiedAt=prior.commanderVerifiedAt;
  priorComprehensiveVerifiedAt=prior.comprehensiveVerifiedAt;
 }
 need(priorCommanderVerifiedAt<=now&&priorComprehensiveVerifiedAt<=now,
      'Prior publication continuity has not been verified');
 const expected=admission.commander;
 const cr=admission.comprehensive;
 need(name.test(expected?.versionId??'')&&sha.test(expected?.artifactSha256??'')&&
      sha.test(cr?.artifactSha256??'')&&sha.test(cr?.sourceSha256??'')&&
      instant(admission.policyPublishedAt)&&admission.policyPublishedAt<=now&&
      instant(cr.publishedAt)&&cr.publishedAt<=admission.policyPublishedAt&&
      (bootstrap||admission.releaseId!==prior.releaseId)&&admission.policyPublishedAt>priorPolicyAt,
      'Expected newer, exact policy release');
 const targets=['pages','hosted'];
 need(Object.keys(admission.consumers??{}).length===targets.length&&targets.every(key=>{
   const t=admission.consumers[key];
   return revision.test(t?.revision??'')&&t.compatiblePolicySha256===expected.artifactSha256&&
     t.comprehensiveArtifactSha256===cr.artifactSha256&&t.outcome==='verified';
 }), 'Both exact compatible consumer revisions are required before activation');

 const policyBytes=readBytes(input.commander,512*1024);
 const priorPolicyBytes=readBytes(input.priorCommander,512*1024);
 const comprehensiveBytes=readBytes(input.comprehensive,5*1024*1024);
 need(digest(policyBytes)===expected.artifactSha256&&digest(priorPolicyBytes)===prior.commanderArtifactSha256&&
      digest(comprehensiveBytes)===cr.artifactSha256,'Artifact bytes differ from trusted pins');
 const registry=validateFormatRegistry(parse(policyBytes)), previous=validateFormatRegistry(parse(priorPolicyBytes));
 validateRegistryAppendOnly(previous,registry);
 if(bootstrap){
  const baseline=previous.versions.at(-1);
  const baselineSources=previous.sources.filter(s=>baseline.sourceIds.includes(s.id));
  need(previous.versions.length===1&&baseline.id===prior.baselineVersionId&&
       baseline.effectiveFrom<=prior.baselineVerifiedAt&&baselineSources.length>0&&
       baselineSources.every(s=>s.verifiedAt<=prior.baselineVerifiedAt)&&
       baselineSources.some(s=>s.verifiedAt===prior.baselineVerifiedAt),
       'First publication baseline differs from reviewed source evidence');
 }
 const policy=registry.versions.at(-1);
 const corpus=parse(comprehensiveBytes);
 const crSource=registry.sources.find(s=>s.id===policy.mechanicalCompatibility.comprehensiveRulesSourceId);
 need(registry.formatId==='commander'&&policy.id===expected.versionId&&
      registry.versions.length===previous.versions.length+1&&policy.effectiveFrom<=admission.policyPublishedAt&&
      policy.effectiveFrom>priorPolicyAt&&
      crSource?.kind==='comprehensive-rules'&&crSource.sha256===cr.sourceSha256&&
      corpus.sha256===cr.sourceSha256&&corpus.effective===cr.effectiveLabel&&
      Array.isArray(corpus.rules)&&corpus.rules.length>0&&
      corpus.rules.every(row=>Array.isArray(row)&&row.length===2&&typeof row[0]==='string'&&typeof row[1]==='string')&&
      new Set(corpus.rules.map(row=>row[0])).size===corpus.rules.length,
      'Policy version and Comprehensive Rules must be one exact pair');

 const pendingBytes=readBytes(input.observation,512*1024);
 need(sha.test(admission.observationSha256??'')&&digest(pendingBytes)===admission.observationSha256,
      'Observer receipt bytes differ from the trusted run');
 const observation=parse(pendingBytes);
 const observedAt=observedInstant(observation?.checkedAt);
 const listing=observation?.sources?.announcements;
 const freshSources=observedAt&&Object.entries(observerSources).every(([key,url])=>{
   const row=observation.sources?.[key];
   return row?.url===url&&sha.test(row.sha256??'')&&observedInstant(row.lastVerifiedAt)===observedAt;
 });
 const links=listing?.links;
 const freshListing=Array.isArray(links)&&links.length>=3&&links.every(isAnnouncement)&&
   links.every((url,index)=>index===0||links[index-1]<url)&&
   digest(Buffer.from(JSON.stringify(links)))===listing.sha256;
 const sourceProofs=input.officialSourceBytes;
 const addedSources=registry.sources.filter(s=>policy.sourceIds.includes(s.id)&&
   !previous.sources.some(old=>old.id===s.id));
 need(addedSources.every(s=>digest(readBytes(sourceProofs?.[s.url],2*1024*1024))===s.sha256),
      'Official evidence bytes differ from tested policy');
 const articles=registry.sources.filter(s=>policy.sourceIds.includes(s.id)&&s.kind==='format-announcement'&&
   !previous.sources.some(old=>old.id===s.id));
 need(observation?.schemaVersion===1&&observedAt&&observedAt>priorCommanderVerifiedAt&&
   articles.length>=1&&new Set(articles.map(s=>s.url)).size===articles.length&&
   freshSources&&freshListing&&Array.isArray(observation.pendingAnnouncements)&&
   Array.isArray(observation.failedSources)&&observation.failedSources.length===0,
   'No complete verified official observation');
 for(const article of articles){
   const rows=observation.pendingAnnouncements.filter(r=>r?.url===article.url);
   const row=rows[0];
   need(isAnnouncement(article.url)&&rows.length===1&&observedInstant(row.observedAt)&&observedInstant(row.observedAt)<=now&&
      sha.test(row.listingSha256??'')&&digest(Buffer.from(JSON.stringify([row.url,row.observedAt,row.listingSha256])))===row.receiptSha256&&
      observedInstant(row.observedAt)<=observedAt,
      'Missing or mismatched official announcement: '+article.url);
 }
 const monitor=inspectFormatMonitoring(observation,registry.sources.filter(s=>s.kind==='format-announcement').map(s=>s.url),now,24*60*60*1000);
 need(monitor.status==='verified','Unreviewed or invalid official format observation');
 const verifiedAt=validCheck(expected.check,expected.artifactSha256,now).verifiedAt;
 const compVerifiedAt=validCheck(cr.check,cr.artifactSha256,now).verifiedAt;
 need(verifiedAt>=admission.policyPublishedAt&&compVerifiedAt>=cr.publishedAt&&
      observedAt<=verifiedAt&&
      registry.sources.every(s=>s.verifiedAt<=admission.policyPublishedAt)&&
      verifiedAt>=priorCommanderVerifiedAt&&compVerifiedAt>=priorComprehensiveVerifiedAt,
      'Out-of-order verification');

 const status={schemaVersion:1,releaseId:admission.releaseId,publishedAt:admission.policyPublishedAt,
   commander:{versionId:policy.id,artifactSha256:expected.artifactSha256,check:expected.check},
   comprehensive:{effectiveLabel:cr.effectiveLabel,sourceSha256:cr.sourceSha256,
       artifactSha256:cr.artifactSha256,publishedAt:cr.publishedAt,check:cr.check}};
 return {status, commanderReceipt:{formatId:'commander',artifactSha256:expected.artifactSha256,
   publishedAt:status.publishedAt,verifiedAt},
   proof:{predecessor:prior.publicationRevision, producerRevision:admission.producerRevision,
     producerRunId:admission.producerRunId, observationSha256:admission.observationSha256,
     consumers:admission.consumers, monitoring:monitor.proof, announcementUrls:articles.map(a=>a.url).sort(),
     ...(bootstrap?{predecessorKind:'observed-baseline',baselineVersionId:prior.baselineVersionId,
       baselineArtifactSha256:prior.commanderArtifactSha256,priorComprehensiveStatusSha256:prior.comprehensiveStatusSha256}: {})}};
}

// Bytes for the existing protected publisher to stage together at one immutable
// ref. The returned digest is not proof of publication. Only separate workflow
// readback may attest the published ref and supply a trusted runtime pointer.
export function stageRulesPublication(options) {
 const candidate=preflightRulesPublication(options);
 const {status,proof}=candidate;
 const commander=readBytes(options.input.commander,512*1024);
 const comprehensive=readBytes(options.input.comprehensive,5*1024*1024);
 need(digest(commander)===status.commander.artifactSha256&&
      digest(comprehensive)===status.comprehensive.artifactSha256,'Staged bytes changed after preflight');
 const seal=Buffer.from(JSON.stringify({schemaVersion:1,status,proof}));
 return {commander,comprehensive,seal,sealSha256:digest(seal)};
}
