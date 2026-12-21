// Offline staging only. An actual protected run must provide prior immutable
// inputs and authenticated observations; no candidate can publish itself.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {compileCommanderCandidate} from './commander-next-policy.mjs';
import {inspectFormatMonitoring} from '../../commander-policy/v1/format-monitoring-v1.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const need=(ok,reason)=>{if(!ok)throw new Error(reason)};
const git=/^[a-f0-9]{40}$/;
const parse=b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
const bound=(b,max)=>Buffer.isBuffer(b)&&b.length>0&&b.length<=max;
const fresh=(v,now)=>Number.isFinite(Date.parse(v))&&Date.parse(v)<=Date.parse(now)&&Date.parse(now)-Date.parse(v)<=600000;

export function stageNextCommanderCandidate({priorSeal,priorRegistry,priorComprehensive,priorObservation,currentComprehensive,currentStatus,currentObservation,evidence,articles,predecessor,producerRevision,producerRunId,now}){
 need(git.test(predecessor)&&git.test(producerRevision)&&/^\d+$/.test(producerRunId)&&Number.isFinite(Date.parse(now))&&new Date(now).toISOString()===now,'Missing exact producer context');
 for(const [b,max] of [[priorSeal,65536],[priorRegistry,524288],[priorComprehensive,5242880],[priorObservation,524288],[currentComprehensive,5242880],[currentStatus,65536],[currentObservation,524288],[evidence,524288]])need(bound(b,max),'Missing or oversized staging input');
 const seal=parse(priorSeal),prior=parse(priorRegistry),oldObs=parse(priorObservation),obs=parse(currentObservation),cr=parse(currentComprehensive),status=parse(currentStatus),o=parse(evidence);
 need(seal.schemaVersion===1&&seal.status?.commander?.artifactSha256===hash(priorRegistry)&&seal.status?.comprehensive?.artifactSha256===hash(priorComprehensive)&&seal.status.commander.versionId===prior.versions.at(-1).id,'Prior publication bytes differ from its seal');
 need(seal.proof?.monitoring?.sourceHashes&&['commander','bannedRestricted','rulesIndex'].every(key=>oldObs.sources[key]?.sha256===seal.proof.monitoring.sourceHashes[key]),'Prior reference capture does not bind accepted monitoring fingerprint');
 need(hash(currentComprehensive)===hash(priorComprehensive)&&status.artifactSha256===hash(currentComprehensive)&&status.sha256===cr.sha256&&status.effective===cr.effective&&fresh(status.checkedAt,now),'New mechanical rules or changed corpus bytes need separate compatibility');
 need(fresh(obs.checkedAt,now),'Current official monitoring is stale');
 need(obs.sources?.rulesIndex?.sha256===seal.proof.monitoring.sourceHashes.rulesIndex,'New rules index requires compatibility review');
 const list=obs.sources?.announcements;
 need(Array.isArray(list?.links)&&hash(Buffer.from(JSON.stringify(list.links)))===list.sha256,'Official listing fingerprint differs');
 const pending=obs.pendingAnnouncements;
 need(Array.isArray(pending)&&new Set(pending.map(r=>r.url)).size===pending.length&&pending.every(r=>hash(Buffer.from(JSON.stringify([r.url,r.observedAt,r.listingSha256])))===r.receiptSha256),'Malformed pending announcement receipts');
 for(const [key,name] of [['banAnnouncement','ban'],['bracketAnnouncement','brackets'],['format','format'],['restricted','restricted']]){
  need(bound(articles[name],2*1024*1024)&&hash(articles[name])===o.sources[key].sha256&&fresh(o.sources[key].verifiedAt,now),'Exact fresh official evidence mismatch');
 }
 const next=compileCommanderCandidate(prior,o,{now,comprehensiveSourceSha256:cr.sha256});
 const accepted=next.sources.filter(s=>s.kind==='format-announcement').map(s=>s.url);
 const monitor=inspectFormatMonitoring(obs,accepted,now,600000);
 need(monitor.status==='verified','Additional official policy announcements remain unhandled');
 const registry=Buffer.from(JSON.stringify(next));need(registry.length<=524288,'Versioned registry exceeds consumer bound');
 const receipt={schemaVersion:1,kind:'candidate-not-admitted',predecessor,producerRevision,producerRunId,stagedAt:now,versionId:next.versions.at(-1).id,
  baselineSha256:hash(priorRegistry),previousSealSha256:hash(priorSeal),registrySha256:hash(registry),comprehensiveSha256:hash(currentComprehensive),
  comprehensiveStatusSha256:hash(currentStatus),observationSha256:hash(currentObservation),evidenceSha256:hash(evidence),officialSources:o.sources,monitoring:monitor.proof};
 return {registry,receipt:Buffer.from(JSON.stringify(receipt)+'\n')};
}

if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 const [directory,predecessor]=process.argv.slice(2);
 need(['schedule','workflow_dispatch','push'].includes(process.env.GITHUB_EVENT_NAME)&&process.env.GITHUB_REF==='refs/heads/main','Protected main staging only');
 const r=(name,max=524288)=>{const b=readFileSync(join(directory,name));need(bound(b,max),'Missing or oversized staging input');return b};
 const evidence=r('next-observation.json');
 const stage=stageNextCommanderCandidate({priorSeal:r('prior-seal.json',65536),priorRegistry:r('prior-registry.json'),priorComprehensive:r('prior-comprehensive.json',5242880),
  priorObservation:r('prior-observation.json'),currentComprehensive:r('comprehensive.json',5242880),currentStatus:r('comprehensive-status.json',65536),
  currentObservation:r('current-observation.json'),evidence,articles:Object.fromEntries(['ban','brackets','format','restricted'].map(n=>[n,r(n+'.html',2097152)])),
  predecessor,producerRevision:process.env.GITHUB_SHA,producerRunId:process.env.GITHUB_RUN_ID,now:new Date().toISOString()});
 writeFileSync(join(directory,'registry.json'),stage.registry,{flag:'wx'});
 writeFileSync(join(directory,'candidate-receipt.json'),stage.receipt,{flag:'wx'});
}
