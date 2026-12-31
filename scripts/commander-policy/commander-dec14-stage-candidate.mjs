// Build exact tested candidate bytes, not an activation or a consumer receipt.
// A protected scheduled run supplies the freshly captured source files and
// matching CR observer/status. Subsequent admission must verify both clients.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {assembleObservedDecember14} from './commander-dec14-assemble.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const need=(ok,reason)=>{if(!ok)throw new Error(reason)};
const json=p=>JSON.parse(readFileSync(p));
const read=(p,limit)=>{const b=readFileSync(p);need(b.length>0&&b.length<=limit,'Outside artifact bound: '+p);return b};
export function stageReviewedCommanderCandidate({directory,baselineFile,rulesFile,statusFile,observationFile,predecessor,producerRevision,producerRunId,now}){
 const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
 const revision=/^[a-f0-9]{40}$/;
 need(revision.test(predecessor)&&revision.test(producerRevision)&&/^\d+$/.test(producerRunId)&&iso(now),'Missing exact protected producer metadata');
 const observed=json(join(directory,'commander-observation.json')),baselineBytes=read(baselineFile,512*1024);
 need(iso(observed.sourceVerifiedAt)&&observed.sourceVerifiedAt<=now&&Date.parse(now)-Date.parse(observed.sourceVerifiedAt)<=10*60_000,'No fresh direct official evidence');
 for(const [key,source] of Object.entries(observed.sources)){
  need(['ban','brackets','format','restricted'].includes(key)&&sha(read(join(directory,key+'.html'),2*1024*1024))===source.sha256,'Direct source bytes differ');
 }
 const cr=read(rulesFile,5*1024*1024),status=read(statusFile,64*1024),observation=read(observationFile,512*1024);
 const corpus=JSON.parse(cr),crReceipt=JSON.parse(status),observer=JSON.parse(observation);
 need(crReceipt.artifactSha256===sha(cr)&&crReceipt.sha256===corpus.sha256&&crReceipt.effective===corpus.effective,'CR receipt differs from exact artifact');
 need(Number.isFinite(Date.parse(crReceipt.checkedAt))&&Date.parse(crReceipt.checkedAt)<=Date.parse(now)&&Date.parse(now)-Date.parse(crReceipt.checkedAt)<=10*60_000,'CR check is not fresh');
 need(observer.schemaVersion===1&&Array.isArray(observer.failedSources)&&observer.failedSources.length===0&&
      Number.isFinite(Date.parse(observer.checkedAt))&&Date.parse(observer.checkedAt)<=Date.parse(now)&&Date.parse(now)-Date.parse(observer.checkedAt)<=10*60_000,'Official observer is degraded or stale');
 const articles=['ban','brackets'].map(key=>observed.sources[key].url);
 for(const url of articles)need(observer.pendingAnnouncements?.some(row=>row.url===url),'Missing observed announcement: '+url);
 const baseline=JSON.parse(baselineBytes),interaction=baseline.versions.at(-1).mechanicalCompatibility.comprehensiveRulesSourceId;
 need(baseline.sources.find(s=>s.id===interaction)?.sha256===corpus.sha256,'CR source changed; compatibility requires review');
 const registry=Buffer.from(JSON.stringify(assembleObservedDecember14(baseline,observed,{activateAt:now,interactionSourceId:interaction})));
 const receipt={schemaVersion:1,kind:'candidate-not-admitted',predecessor,producerRevision,producerRunId,stagedAt:now,
  versionId:JSON.parse(registry).versions.at(-1).id,baselineSha256:sha(baselineBytes),registrySha256:sha(registry),
  comprehensiveSha256:sha(cr),comprehensiveStatusSha256:sha(status),observationSha256:sha(observation),
  officialSources:observed.sources,sourceVerifiedAt:observed.sourceVerifiedAt};
 return {registry,receipt:Buffer.from(JSON.stringify(receipt)+'\n')};
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 const [directory,baselineFile,rulesFile,statusFile,observationFile,predecessor,producerRevision,producerRunId]=process.argv.slice(2);
 need(['schedule','workflow_dispatch','push'].includes(process.env.GITHUB_EVENT_NAME)&&process.env.GITHUB_REF==='refs/heads/main','Protected main publisher only');
 const staged=stageReviewedCommanderCandidate({directory,baselineFile,rulesFile,statusFile,observationFile,predecessor,producerRevision,producerRunId,now:new Date().toISOString()});
 writeFileSync(join(directory,'registry.json'),staged.registry);
 writeFileSync(join(directory,'candidate-receipt.json'),staged.receipt);
}
