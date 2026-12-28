// First publication in the existing scheduled rules-data publisher.
// Admission is only constructed by the protected run from independently
// fetched run/artifact metadata, exact archived candidate bytes and a reviewed
// admission record on protected main. This module never moves any Git ref.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {prepareCommanderRulesDataTree,commanderRulesDataPaths} from './commander-rules-data-bundle.mjs';
import {inspectFormatMonitoring} from '../../commander-policy/v1/format-monitoring-v1.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=/^[a-f0-9]{40}$/;
const sha=/^[a-f0-9]{64}$/;
const need=(ok,reason)=>{if(!ok)throw new Error(reason)};
const iso=t=>typeof t==='string'&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString()===t;
const repo='evercrafting/evercraft-prototype';
const read=(path,max)=>{const b=readFileSync(path);need(b.length>0&&b.length<=max,'Missing or oversized admission input');return b};
const parse=b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
const stamp=t=>new Date(t).toISOString();
export function prepareFirstCommanderAdmission({manifest,resolvedConsumers,candidateRun,candidateArtifact,archiveSha256,archived,fresh,baseline,predecessor,producerRevision,producerRunId,producerEvent,priorComprehensive,priorComprehensiveStatus,currentComprehensive,currentStatus,currentObservation,now}){
 need(iso(now)&&git.test(predecessor)&&git.test(producerRevision)&&/^\d+$/.test(producerRunId),'Expected exact current protected producer');
 need(manifest?.schemaVersion===1&&manifest.kind==='first-commander-publication'&&sha.test(manifest.candidateReceiptSha256??'')&&
      typeof manifest.candidateRunId==='string'&&/^\d+$/.test(manifest.candidateRunId)&&typeof manifest.artifactId==='string'&&/^\d+$/.test(manifest.artifactId),
      'No protected reviewed first-publication admission');
 const meta=archived.candidateReceipt,receipt=parse(meta);
 need(hash(meta)===manifest.candidateReceiptSha256&&receipt.kind==='candidate-not-admitted'&&receipt.producerRunId===manifest.candidateRunId,
      'Candidate receipt does not match the protected admission');
 need(String(candidateRun.id)===manifest.candidateRunId&&candidateRun.repository?.full_name===repo&&candidateRun.head_repository?.full_name===repo&&
      candidateRun.path==='.github/workflows/rules-sync.yml'&&candidateRun.head_branch==='main'&&candidateRun.event==='schedule'&&
      candidateRun.status==='completed'&&candidateRun.conclusion==='success'&&candidateRun.head_sha===receipt.producerRevision&&
      Date.parse(candidateRun.run_started_at)<=Date.parse(receipt.stagedAt)&&Date.parse(receipt.stagedAt)<=Date.parse(candidateRun.updated_at)&&
      Date.parse(candidateRun.updated_at)<=Date.parse(now),'Candidate lacks an exact successful scheduled publisher run');
 need(String(candidateArtifact.id)===manifest.artifactId&&String(candidateArtifact.workflow_run?.id)===manifest.candidateRunId&&
      candidateArtifact.workflow_run?.head_sha===receipt.producerRevision&&candidateArtifact.expired===false&&
      candidateArtifact.name==='commander-reviewed-candidate-'+manifest.candidateRunId&&
      candidateArtifact.digest==='sha256:'+archiveSha256&&manifest.artifactSha256===archiveSha256,
      'Candidate artifact bytes or producer differ from the protected activation admission');
 const commander=archived.registry,comprehensive=archived.comprehensive,observation=archived.observation;
 need(hash(commander)===receipt.registrySha256&&hash(comprehensive)===receipt.comprehensiveSha256&&
      hash(archived.comprehensiveStatus)===receipt.comprehensiveStatusSha256&&hash(observation)===receipt.observationSha256&&
      hash(baseline)===receipt.baselineSha256,'Archived candidate bytes differ from exact tested inputs');
 // Each exact archived source must correspond to the registry. A separate
 // fresh verified parser run confirms the reviewed semantics still match.
 const reviewed=parse(archived.officialObservation);
 const current=parse(fresh.officialObservation);
 const facts=o=>({...o,sourceVerifiedAt:null,sources:Object.fromEntries(Object.entries(o.sources).map(([k,s])=>[k,{url:s.url}]))});
 need(iso(current.sourceVerifiedAt)&&current.sourceVerifiedAt<=now&&Date.parse(now)-Date.parse(current.sourceVerifiedAt)<=10*60_000&&
      JSON.stringify(facts(reviewed))===JSON.stringify(facts(current)),'Official Commander source changed or is stale; new admission required');
 const officialSourceBytes={};
 for(const key of ['ban','brackets','format','restricted']){
  const archivedSource=reviewed.sources[key],newSource=current.sources[key];
  need(archivedSource.url===newSource.url&&hash(archived.articles[key])===archivedSource.sha256&&hash(fresh.articles[key])===newSource.sha256&&
       receipt.officialSources[key].sha256===archivedSource.sha256,'Official source bytes differ');
  officialSourceBytes[archivedSource.url]=archived.articles[key];
 }
 const comp=parse(comprehensive),currentComp=parse(currentComprehensive),currentCR=parse(currentStatus),oldCR=parse(priorComprehensiveStatus);
 need(comp.sha256===currentComp.sha256&&comp.effective===currentComp.effective&&JSON.stringify(comp.rules)===JSON.stringify(currentComp.rules)&&
      currentCR.artifactSha256===hash(currentComprehensive)&&currentCR.sha256===currentComp.sha256&&
      Date.parse(currentCR.checkedAt)<=Date.parse(now)&&Date.parse(now)-Date.parse(currentCR.checkedAt)<=10*60_000,'Comprehensive Rules changed or are not freshly verified');
 const observed=parse(currentObservation);
 need(observed.schemaVersion===1&&Array.isArray(observed.failedSources)&&!observed.failedSources.length&&
      Date.parse(observed.checkedAt)<=Date.parse(now)&&Date.parse(now)-Date.parse(observed.checkedAt)<=10*60_000,'No fresh official observation');
 // Protected main is the independent release authority for the two exact
 // compatibility receipts. An inactive candidate cannot assert these itself.
 const reviewedConsumers=manifest.consumers;
 const consumers=resolvedConsumers??reviewedConsumers;
 const verifiedConsumers=receipts=>Object.keys(receipts??{}).length===2&&['pages','hosted'].every(key=>{
  const c=receipts[key];return c?.outcome==='verified'&&git.test(c.revision??'')&&
   typeof c.compatibilityRunId==='string'&&/^\d+$/.test(c.compatibilityRunId)&&
   c.compatiblePolicySha256===hash(commander)&&c.comprehensiveArtifactSha256===hash(comprehensive)&&
   iso(c.verifiedAt)&&c.verifiedAt>=receipt.stagedAt&&c.verifiedAt<=now;
 });
 need(verifiedConsumers(reviewedConsumers)&&verifiedConsumers(consumers),'Both protected exact tested consumer receipts are required');
 need(JSON.stringify(consumers.hosted)===JSON.stringify(reviewedConsumers.hosted),'Hosted admission must keep the protected reviewed release record');
 const prior=parse(baseline),priorVersion=prior.versions.at(-1);
 const priorVerified=prior.sources.filter(s=>priorVersion.sourceIds.includes(s.id)).map(s=>s.verifiedAt).sort().at(-1);
 const admission={
  input:{commander,priorCommander:baseline,comprehensive,observation,officialSourceBytes,priorComprehensive,priorComprehensiveStatus},
  trustedPrior:{kind:'observed-baseline',commanderBundleAbsent:true,publicationRevision:predecessor,baselineVersionId:priorVersion.id,
   baselineVerifiedAt:priorVerified,commanderArtifactSha256:hash(baseline),comprehensiveArtifactSha256:hash(priorComprehensive),comprehensiveStatusSha256:hash(priorComprehensiveStatus)},
  trustedAdmission:{event:producerEvent,producerRevision,producerRunId,predecessor,releaseId:'commander-'+producerRunId,policyPublishedAt:now,observationSha256:hash(observation),consumers,
   commander:{versionId:receipt.versionId,artifactSha256:hash(commander),check:{outcome:'verified',attemptedAt:now,verifiedAt:now,artifactSha256:hash(commander)}},
   comprehensive:{effectiveLabel:comp.effective,sourceSha256:comp.sha256,artifactSha256:hash(comprehensive),publishedAt:stamp(parse(archived.comprehensiveStatus).checkedAt),
    check:{outcome:'verified',attemptedAt:now,verifiedAt:now,artifactSha256:hash(comprehensive)}}},now};
 need(oldCR.artifactSha256===hash(priorComprehensive),'Current protected CR-only predecessor differs from its status');
 const generation=prepareCommanderRulesDataTree({previousFiles:new Map(),admission});
 const monitor=inspectFormatMonitoring(observed,parse(commander).sources.filter(s=>s.kind==='format-announcement').map(s=>s.url),now,600000);
 need(monitor.status==='verified','Current official format monitoring requires review');
 const seal=parse(generation.files.get(commanderRulesDataPaths.seal));
 const updated=Buffer.from(JSON.stringify({...seal,proof:{...seal.proof,monitoring:monitor.proof}}));
 generation.files.set(commanderRulesDataPaths.seal,updated);
 generation.expectedSealSha256=hash(updated);
 return generation;
}

export function readArchivedCandidate(directory){
 const r=(file,max)=>read(join(directory,file),max);
 return {registry:r('registry.json',512*1024),comprehensive:r('comprehensive.json',5*1024*1024),comprehensiveStatus:r('comprehensive-status.json',64*1024),
  observation:r('format-observation.json',512*1024),candidateReceipt:r('candidate-receipt.json',64*1024),officialObservation:r('commander-observation.json',512*1024),
  articles:Object.fromEntries(['ban','brackets','format','restricted'].map(key=>[key,r(key+'.html',2*1024*1024)]))};
}

if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 const [manifestFile,metadataDir,archiveDir,freshDir,baselineFile,priorRulesFile,priorStatusFile,currentRulesFile,currentStatusFile,currentObservationFile,predecessor,outDir]=process.argv.slice(2);
 need(['schedule','workflow_dispatch','push'].includes(process.env.GITHUB_EVENT_NAME)&&process.env.GITHUB_REF==='refs/heads/main','Protected main publisher only');
 const r=(file,max)=>read(file,max);
 const fresh={officialObservation:r(join(freshDir,'commander-observation.json'),512*1024),
  articles:Object.fromEntries(['ban','brackets','format','restricted'].map(key=>[key,r(join(freshDir,key+'.html'),2*1024*1024)]))};
 const manifest=parse(r(manifestFile,64*1024));
 const consumers=parse(r(join(metadataDir,'consumers.json'),64*1024));
 const admitted=prepareFirstCommanderAdmission({
  manifest,resolvedConsumers:consumers,candidateRun:parse(r(join(metadataDir,'run.json'),256*1024)),
  candidateArtifact:parse(r(join(metadataDir,'artifact.json'),64*1024)),archiveSha256:r(join(metadataDir,'archive-sha256.txt'),128).toString().trim(),
  archived:readArchivedCandidate(archiveDir),fresh,baseline:r(baselineFile,512*1024),predecessor,
  producerRevision:process.env.GITHUB_SHA,producerEvent:process.env.GITHUB_EVENT_NAME,producerRunId:process.env.GITHUB_RUN_ID,now:new Date().toISOString(),
  priorComprehensive:r(priorRulesFile,5*1024*1024),priorComprehensiveStatus:r(priorStatusFile,64*1024),
  currentComprehensive:r(currentRulesFile,5*1024*1024),currentStatus:r(currentStatusFile,64*1024),currentObservation:r(currentObservationFile,512*1024)});
 mkdirSync(outDir,{recursive:true});
 for(const p of Object.values(commanderRulesDataPaths))writeFileSync(join(outDir,p.split('/').at(-1)),admitted.files.get(p));
}
