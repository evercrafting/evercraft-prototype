import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {assembleObservedDecember14} from '../scripts/commander-policy/commander-dec14-assemble.mjs';
import {compileCommanderCandidate} from '../scripts/commander-policy/commander-next-policy.mjs';
import {validateRegistryAppendOnly} from '../commander-policy/v1/format-registry-v1.mjs';
import {resolveFormatConsumer} from '../commander-policy/v1/format-consumer-v1.mjs';
import {preparePagesCommanderReader} from '../commander-policy/v1/pages-commander-reader-v1.mjs';
import {prepareHostedCommanderAdapter} from '../commander-policy/v1/hosted-commander-adapter-v1.mjs';
import {planCommanderRulesNotice} from '../commander-policy/v1/commander-deck-policy-v1.mjs';
const read=name=>JSON.parse(readFileSync(new URL('../scripts/commander-policy/'+name,import.meta.url)));
const baseline=read('commander-observed-20261214.json'),observation=read('commander-announced-20261214.json');
const oldAt='2026-12-20T12:38:29.439Z',now='2027-01-03T12:00:00.000Z',effectiveDate='2027-01-02';
const prior=assembleObservedDecember14(baseline,observation,{activateAt:oldAt,interactionSourceId:baseline.versions.at(-1).mechanicalCompatibility.comprehensiveRulesSourceId});
const last=prior.versions.at(-1),cr=prior.sources.find(x=>x.id===last.mechanicalCompatibility.comprehensiveRulesSourceId).sha256;
const changedId=observation.oracleIds['crypt ghast'],liftId=last.cardRestrictions.find(x=>x.kind==='deck-ban').oracleId;
const row=(url,publishedOn)=>({url,sha256:'a'.repeat(64),publishedOn,verifiedAt:now});
function evidence(){
 const namedRestrictions=last.cardRestrictions.map(({oracleId,kind})=>({oracleId,kind})).filter(x=>x.oracleId!==liftId);
 namedRestrictions.push({oracleId:changedId,kind:'deck-ban'});
 const categories=last.gameChangerCategories.map(({id,oracleIds})=>({id,oracleIds:[...oracleIds]}));
 const priorGc=categories[0].oracleIds.pop();categories[1].oracleIds.push(priorGc);
 const brackets=last.brackets.map((b,i)=>({id:b.id,label:b.label,totalCap:[0,0,4,6,null][i],fastManaCap:[0,0,0,3,null][i],
  prohibited:b.restrictions.filter(r=>r.constraint.kind==='prohibited').map(r=>r.constraint.factId),setupTurns:[9,8,7,5,null][i]}));
 return {schemaVersion:1,priorVersionId:last.id,effectiveDate,sources:{
  banAnnouncement:row('https://magic.wizards.com/en/news/announcements/commander-banned-and-restricted-january-2-2027',effectiveDate),
  bracketAnnouncement:row('https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-january-2-2027',effectiveDate),
  format:row('https://magic.wizards.com/en/formats/commander',null),restricted:row('https://magic.wizards.com/en/banned-restricted-list',null)},
  namedRestrictions,announcedAdds:[{oracleId:changedId,kind:'deck-ban'}],announcedLifts:[{oracleId:liftId,kind:'deck-ban'}],
  categories,referenceCategories:structuredClone(categories),brackets,referenceBrackets:structuredClone(brackets),unchangedFormatRestrictions:true};
}
const compile=o=>compileCommanderCandidate(prior,o,{now,comprehensiveSourceSha256:cr});
const packed=(registry,at)=>{const bytes=Buffer.from(JSON.stringify(registry));return {bytes,trustedReceipt:{formatId:'commander',artifactSha256:createHash('sha256').update(bytes).digest('hex'),publishedAt:at,verifiedAt:at}}};
test('policy candidate appends exact history, role ban/lift, category move and cap',()=>{
 const o=evidence(),next=compile(o),v=next.versions.at(-1);
 assert.deepEqual(next.versions.slice(0,-1),prior.versions);
 assert.deepEqual(next.sources.slice(0,prior.sources.length),prior.sources);
 assert.equal(v.id,compile(evidence()).versions.at(-1).id);
 assert.equal(v.effectiveFrom,now);assert.equal(v.cardBanLifts[0].oracleId,liftId);
 assert.equal(v.cardRestrictions.find(x=>x.oracleId===changedId).kind,'deck-ban');
 assert.equal(v.brackets[2].restrictions.find(r=>r.id==='game-changer-cap').constraint.count,4);
 assert.equal(v.mechanicalCompatibility.comprehensiveRulesSourceId,last.mechanicalCompatibility.comprehensiveRulesSourceId);
 assert.equal(validateRegistryAppendOnly(prior,next),next);
});
test('source mismatch, date, predecessor, new role, category and unsupported format fail closed',()=>{
 const mutations=[
 o=>o.announcedLifts.pop(),o=>o.referenceCategories[0].oracleIds.pop(),o=>o.referenceBrackets[2].totalCap=3,
 o=>o.effectiveDate=now.slice(0,10),o=>o.priorVersionId='wrong',o=>o.unchangedFormatRestrictions=false,
 o=>o.namedRestrictions.push({oracleId:changedId,kind:'companion-ban'}),o=>o.brackets[0].prohibited.push('unknown-mechanic'),
 o=>o.brackets.push(o.brackets[0]),o=>o.sources.banAnnouncement.url='https://example.com/fake',
 o=>o.sources.bracketAnnouncement.verifiedAt='2027-01-01T00:00:00.000Z',
 ];
 for(const mutate of mutations){const x=evidence();mutate(x);assert.throws(()=>compile(x))}
 assert.throws(()=>compileCommanderCandidate(prior,evidence(),{now,comprehensiveSourceSha256:'b'.repeat(64)}));
});
test('duplicate publication and malformed nonmonotonic or contradictory constraints are rejected',()=>{
 const next=compile(evidence());assert.throws(()=>compileCommanderCandidate(next,evidence(),{now,comprehensiveSourceSha256:cr}));
 for(const change of [o=>o.brackets[2].fastManaCap=5,o=>o.brackets[2].totalCap=7,o=>o.brackets[4].totalCap=9]){
  const o=evidence();change(o);o.referenceBrackets=structuredClone(o.brackets);assert.throws(()=>compile(o));
 }
});
test('actual shared Pages and hosted reader adopt candidate bytes, preserve prior analysis and notify affected deck once',async()=>{
 const next=compile(evidence()),incoming=packed(next,now),retained=packed(prior,oldAt),ver=next.versions.at(-1).id;
 const consumers=await resolveFormatConsumer({published:incoming,retained,formatId:'commander',now,maxAgeMs:86400000});
 assert.equal(consumers.status,'verified-current');
 const page=await preparePagesCommanderReader({published:{bytes:incoming.bytes,activation:{...incoming.trustedReceipt,versionId:ver}},now,maxAgeMs:86400000});
 const host=prepareHostedCommanderAdapter(consumers,now);
 assert.equal(page.status,'current');assert.equal(host.status,'verified-current');
 assert.equal(page.card(changedId,'deck','legal').disposition,'exclude-named-ban');
 assert.equal(host.namedBan({oracleId:changedId},'deck','legal').disposition,'exclude-named-ban');
 assert.equal(page.card(liftId,'deck','banned').disposition,'continue-non-ban-checks');
 assert.equal(host.namedBan({oracleId:liftId},'deck','banned').disposition,'continue-non-ban-checks');
 const entries=[{oracleId:changedId,role:'deck'}],oldPage=await preparePagesCommanderReader({published:{bytes:retained.bytes,activation:{...retained.trustedReceipt,versionId:last.id}},now:oldAt,maxAgeMs:86400000});
 const previous=oldPage.assessDeck({entries}),current=page.assessDeck({entries});
 const params={ownerId:'qa',verifiedOwnerId:'qa',deckId:'synthetic',rosterUnchanged:true,enabled:true,previous,current,receipts:new Set()};
 const notice=planCommanderRulesNotice(params);assert.ok(notice);params.receipts.add(notice.key);
 assert.equal(planCommanderRulesNotice(params),null);
 assert.equal(planCommanderRulesNotice({...params,receipts:new Set(),verifiedOwnerId:'other'}),null);
 assert.equal(planCommanderRulesNotice({...params,receipts:new Set(),enabled:false}),null);
 const invalid={...incoming,bytes:Buffer.from('{}')};
 const fallback=await resolveFormatConsumer({published:invalid,retained,formatId:'commander',now,maxAgeMs:86400000});
 assert.equal(fallback.status,'verified-last-known');assert.equal(fallback.latest.versionId,last.id);
 assert.equal(fallback.inspect(changedId,'deck').usableForCurrentPolicy,false);
});
test('ban-only and bracket-only updates do not require reannouncing unchanged policy',()=>{
 const a=evidence();
 a.sources.bracketAnnouncement={...a.sources.bracketAnnouncement,url:observation.sources.brackets.url,publishedOn:'2026-12-14'};
 a.categories=last.gameChangerCategories.map(({id,oracleIds})=>({id,oracleIds:[...oracleIds]}));
 a.referenceCategories=structuredClone(a.categories);
 a.brackets[2].totalCap=3;a.referenceBrackets=structuredClone(a.brackets);
 const candidate=compile(a);
 assert.equal(candidate.versions.at(-1).brackets[2].restrictions[0].constraint.count,3);
 assert.equal(candidate.sources.filter(s=>s.kind==='format-announcement'&&s.url===observation.sources.brackets.url).length,1);
 const b=evidence();
 b.sources.banAnnouncement={...b.sources.banAnnouncement,url:observation.sources.ban.url,publishedOn:'2026-12-14'};
 b.namedRestrictions=last.cardRestrictions.map(({oracleId,kind})=>({oracleId,kind}));
 b.announcedAdds=[];b.announcedLifts=[];
 const bracketOnly=compile(b);
 assert.equal(bracketOnly.versions.at(-1).cardBanLifts.length,0);
 assert.equal(bracketOnly.versions.at(-1).brackets[2].restrictions[0].constraint.count,4);
});
test('role-specific transition does not remove companion ban and GC replacement is exact',async()=>{
 const o=evidence();
 o.namedRestrictions.push({oracleId:liftId,kind:'companion-ban'});
 o.announcedAdds.push({oracleId:liftId,kind:'companion-ban'});
 const removed=o.categories[0].oracleIds.pop();
 o.categories[0].oracleIds.push(changedId);o.referenceCategories=structuredClone(o.categories);
 const next=compile(o),pub=packed(next,now);
 const c=await resolveFormatConsumer({published:pub,formatId:'commander',now,maxAgeMs:86400000});
 assert.equal(c.catalogBanFilter({oracleId:liftId,role:'deck',providerStatus:'banned'}).disposition,'continue-non-ban-checks');
 assert.equal(c.catalogBanFilter({oracleId:liftId,role:'companion',providerStatus:'legal'}).disposition,'exclude-named-ban');
 assert.equal(c.inspectGameChangers([{oracleId:changedId,role:'deck'}]).count,1);
 assert.equal(c.inspectGameChangers([{oracleId:removed,role:'deck'}]).count,0);
});

test('staging preserves the independent publisher boundary and rejects changed source, extra pending update, or changed CR',async()=>{
 const {stageNextCommanderCandidate}=await import('../scripts/commander-policy/commander-next-stage.mjs');
 const h=b=>createHash('sha256').update(b).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x));
 const o=evidence(),articles=Object.fromEntries(['ban','brackets','format','restricted'].map(s=>[s,Buffer.from('synthetic source '+s)]));
 for(const [key,name] of [['banAnnouncement','ban'],['bracketAnnouncement','brackets'],['format','format'],['restricted','restricted']])o.sources[key].sha256=h(articles[name]);
 const oldRegistry=pack(prior),comprehensive=pack({sha256:cr,effective:'November 6, 2026',rules:[]});
 const sources=Object.fromEntries(Object.entries({announcements:'/en/news/announcements',commander:'/en/formats/commander',bannedRestricted:'/en/banned-restricted-list',rulesIndex:'/en/rules'}).map(([key,path])=>[key,{url:'https://magic.wizards.com'+path,sha256:'c'.repeat(64),lastVerifiedAt:now}]));
 sources.announcements.links=[o.sources.banAnnouncement.url,o.sources.bracketAnnouncement.url,'https://magic.wizards.com/en/news/feature/unrelated'].sort();
 sources.announcements.sha256=h(pack(sources.announcements.links));
 const obs={schemaVersion:1,checkedAt:now,sources,pendingAnnouncements:[o.sources.banAnnouncement.url,o.sources.bracketAnnouncement.url].map(url=>({url,listingSha256:'a'.repeat(64),receiptSha256:h(pack([url,now,'a'.repeat(64)])),observedAt:now})),failedSources:[]};
 const seal=pack({schemaVersion:1,status:{commander:{versionId:last.id,artifactSha256:h(oldRegistry)},comprehensive:{artifactSha256:h(comprehensive)}},proof:{monitoring:{sourceHashes:Object.fromEntries(['commander','bannedRestricted','rulesIndex'].map(key=>[key,sources[key].sha256]))}}});
 const params={priorSeal:seal,priorRegistry:oldRegistry,priorComprehensive:comprehensive,priorObservation:pack(obs),currentComprehensive:comprehensive,currentStatus:pack({artifactSha256:h(comprehensive),sha256:cr,effective:'November 6, 2026',checkedAt:now}),currentObservation:pack(obs),evidence:pack(o),articles,predecessor:'a'.repeat(40),producerRevision:'b'.repeat(40),producerRunId:'123',now};
 const result=stageNextCommanderCandidate(params),receipt=JSON.parse(result.receipt);
 assert.equal(receipt.kind,'candidate-not-admitted');assert.equal(receipt.registrySha256,h(result.registry));
 assert.equal(receipt.previousSealSha256,h(seal));assert.equal(receipt.consumers,undefined);
 assert.throws(()=>stageNextCommanderCandidate({...params,currentComprehensive:Buffer.from('{}')}));
 assert.throws(()=>stageNextCommanderCandidate({...params,articles:{...articles,ban:Buffer.from('bad')}}));
 const changed=structuredClone(obs);changed.pendingAnnouncements.push({...changed.pendingAnnouncements[0],url:'https://magic.wizards.com/en/news/announcements/new-commander-policy'});
 assert.throws(()=>stageNextCommanderCandidate({...params,currentObservation:pack(changed)}));
});

test('exact candidate compatibility transcript agrees across Pages and hosted; corrupt or stale evidence is rejected',async()=>{
 const {checkCommanderCandidate}=await import('../commander-policy/v1/commander-candidate-compatibility-v1.mjs');
 const pack=x=>Buffer.from(JSON.stringify(x)),h=b=>createHash('sha256').update(b).digest('hex');
 const priorBytes=pack(prior),candidate=compile(evidence()),candidateBytes=pack(candidate),comprehensiveBytes=pack({sha256:cr});
 const receipt={schemaVersion:1,kind:'candidate-not-admitted',baselineSha256:h(priorBytes),registrySha256:h(candidateBytes),comprehensiveSha256:h(comprehensiveBytes),versionId:candidate.versions.at(-1).id,stagedAt:now};
 const params={priorBytes,candidateBytes,comprehensiveBytes,receiptBytes:pack(receipt),now};
 const a=await checkCommanderCandidate({...params,surface:'pages'});
 const b=await checkCommanderCandidate({...params,surface:'hosted'});
 assert.equal(a.transcriptSha256,b.transcriptSha256);assert.ok(a.caseCount>100);
 await assert.rejects(checkCommanderCandidate({...params,surface:'pages',receiptBytes:pack({...receipt,registrySha256:'0'.repeat(64)})}));
 await assert.rejects(checkCommanderCandidate({...params,surface:'hosted',now:'2027-01-05T12:00:00.000Z'}));
});

test('inactive candidate reader authenticates exact protected run, immutable blobs and still-active predecessor',async()=>{
 const {readStagedCommanderCandidate}=await import('../commander-policy/v1/commander-candidate-source-v1.mjs');
 const p=Buffer.from(JSON.stringify(prior)),n=Buffer.from(JSON.stringify(compile(evidence()))),c=Buffer.from(JSON.stringify({sha256:cr})),anchor=Buffer.from('{}'),identities=Buffer.from('{}');
 const h=b=>createHash('sha256').update(b).digest('hex'),blob=b=>createHash('sha1').update(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b])).digest('hex');
 const seal=Buffer.from(JSON.stringify({status:{commander:{artifactSha256:h(p)},comprehensive:{artifactSha256:h(c)}}}));
 const rev='1'.repeat(40),parent='2'.repeat(40),tree='3'.repeat(40),producer='4'.repeat(40),candidateTree='5'.repeat(40),repo='evercrafting/evercraft-prototype';
 const receipt=Buffer.from(JSON.stringify({schemaVersion:1,kind:'candidate-not-admitted',predecessor:parent,producerRevision:producer,producerRunId:'123',stagedAt:now,baselineSha256:h(p),previousSealSha256:h(seal),registrySha256:h(n),comprehensiveSha256:h(c),successorAnchorSha256:h(anchor),identitiesSha256:h(identities)}));
 const fileMap={'commander/registry.json':p,'commander/comprehensive.json':c,'commander/seal.json':seal,
 'commander-candidate/candidate-receipt.json':receipt,'commander-candidate/registry.json':n,'commander-candidate/comprehensive.json':c,'commander-candidate/successor-anchor.json':anchor,'commander-candidate/exact-oracle-identities.json':identities};
 const treeRows=[{path:'commander-candidate',type:'tree',mode:'040000',sha:candidateTree},...Object.entries(fileMap).map(([path,b])=>({path,type:'blob',mode:'100644',sha:blob(b)}))];
 const run={id:123,repository:{full_name:repo},head_repository:{full_name:repo},path:'.github/workflows/rules-sync.yml',head_branch:'main',event:'schedule',status:'completed',conclusion:'success',head_sha:producer,run_started_at:'2027-01-03T11:59:00Z',updated_at:'2027-01-03T12:00:02Z'};
 const origin={sha:rev,parents:[{sha:parent}],commit:{committer:{date:'2027-01-03T12:00:01Z'}}};
 let fault='';
 const fetcher=async url=>{
  const u=new URL(url);
  if(u.hostname==='raw.githubusercontent.com'){const path=u.pathname.split('/').slice(4).join('/');return new Response(fault==='corrupt'&&path==='commander-candidate/registry.json'?'{}':fileMap[path]);}
  const path=u.pathname;
  const value=path.endsWith('/git/ref/heads/rules-data')?{ref:'refs/heads/rules-data',object:{sha:rev,type:'commit'}}:
   path.endsWith('/git/commits/'+rev)?{sha:rev,tree:{sha:tree}}:
   path.endsWith('/git/trees/'+tree)?{truncated:false,tree:treeRows}:
   path.endsWith('/commits')?[origin]:
   path.endsWith('/actions/runs/123')?{...run,conclusion:fault==='run'?'failure':'success'}:null;
  assert.ok(value,url);return Response.json(value);
 };
 // raw URL /owner/repo/revision/path has three leading components.
 const fixed=async url=>{const u=new URL(url);if(u.hostname==='raw.githubusercontent.com'){const path=u.pathname.split('/').slice(4).join('/');assert.ok(fileMap[path],path);return new Response(fault==='corrupt'&&path==='commander-candidate/registry.json'?'{}':fileMap[path]);}return fetcher(url)};
 const params={fetcher:fixed,now:'2027-01-03T12:01:00.000Z'};
 const result=await readStagedCommanderCandidate(params);assert.equal(result.originRevision,rev);assert.equal(h(result.candidateBytes),h(n));
 fault='run';await assert.rejects(readStagedCommanderCandidate(params),/protected schedule/);
 fault='corrupt';await assert.rejects(readStagedCommanderCandidate(params),/Git blob mismatch/);
});

test('seal admission requires both exact live compatibility transcripts, current CR/monitor and immutable predecessor',async()=>{
 const {prepareNextCommanderAdmission}=await import('../scripts/commander-policy/commander-next-admission.mjs');
 const {checkCommanderCandidate}=await import('../commander-policy/v1/commander-candidate-compatibility-v1.mjs');
 const h=b=>createHash('sha256').update(b).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x));
 const previousRegistry=pack(prior),next=compile(evidence()),registry=pack(next),comprehensive=pack({sha256:cr,effective:'November 6, 2026'});
 const previous={registry:previousRegistry,comprehensive,seal:pack({schemaVersion:1,status:{schemaVersion:1,commander:{artifactSha256:h(previousRegistry)},comprehensive:{artifactSha256:h(comprehensive)},publishedAt:oldAt}})};
 const urls=evidence().sources;
 const sources=Object.fromEntries(Object.entries({announcements:'/en/news/announcements',commander:'/en/formats/commander',bannedRestricted:'/en/banned-restricted-list',rulesIndex:'/en/rules'}).map(([key,path])=>[key,{url:'https://magic.wizards.com'+path,sha256:'c'.repeat(64),lastVerifiedAt:now}]));
 sources.announcements.links=[urls.banAnnouncement.url,urls.bracketAnnouncement.url,'https://magic.wizards.com/en/news/feature/unrelated'].sort();
 sources.announcements.sha256=h(pack(sources.announcements.links));
 const obs={schemaVersion:1,checkedAt:now,sources,pendingAnnouncements:[],failedSources:[]};
 const sourceHashes=Object.fromEntries(['commander','bannedRestricted','rulesIndex'].map(key=>[key,sources[key].sha256]));
 const anchor=pack({schemaVersion:1,registrySha256:h(registry),sourceHashes}),identities=pack({});
 const receipt=pack({schemaVersion:1,kind:'candidate-not-admitted',versionId:next.versions.at(-1).id,stagedAt:now,registrySha256:h(registry),comprehensiveSha256:h(comprehensive),baselineSha256:h(previousRegistry),previousSealSha256:h(previous.seal),successorAnchorSha256:h(anchor),identitiesSha256:h(identities),monitoring:{checkedAt:now,sourceHashes,acceptedAnnouncements:next.sources.filter(s=>s.kind==='format-announcement').map(s=>s.url).sort()}});
 const candidate={registry,receipt,anchor,identities,originRevision:'a'.repeat(40)};
 const input={priorBytes:previousRegistry,candidateBytes:registry,receiptBytes:receipt,comprehensiveBytes:comprehensive,now};
 const surface=async surface=>({release:{revision:(surface==='pages'?'b':'c').repeat(40),outcome:'verified',compatibilityRunId:'123',verifiedAt:now},compatibility:await checkCommanderCandidate({...input,surface})});
 const live={schemaVersion:1,kind:'protected-live-candidate-check',originRevision:candidate.originRevision,verifiedAt:now,pages:await surface('pages'),hosted:await surface('hosted')};
 const params={previous,candidate,live,observation:pack(obs),status:pack({artifactSha256:h(comprehensive),sha256:cr,effective:'November 6, 2026',checkedAt:now}),comprehensive,predecessor:'d'.repeat(40),producerRevision:'e'.repeat(40),producerRunId:'123',now};
 const seal=JSON.parse(prepareNextCommanderAdmission(params).seal);
 assert.equal(seal.status.commander.versionId,next.versions.at(-1).id);
 assert.equal(seal.proof.consumers.pages.compatiblePolicySha256,h(registry));
 assert.equal(seal.proof.successorReference.anchorSha256,h(anchor));
 assert.throws(()=>prepareNextCommanderAdmission({...params,live:{...live,hosted:null}}));
 assert.throws(()=>prepareNextCommanderAdmission({...params,live:{...live,hosted:{...live.hosted,compatibility:{...live.hosted.compatibility,transcriptSha256:'1'.repeat(64)}}}}));
 assert.throws(()=>prepareNextCommanderAdmission({...params,comprehensive:pack({})}));
 const {prepareCommanderRenewal}=await import('../scripts/commander-policy/commander-policy-renewal.mjs');
 const renewedAt='2027-01-03T13:00:00.000Z',updatedObs=structuredClone(obs);updatedObs.checkedAt=renewedAt;
 for(const source of Object.values(updatedObs.sources))source.lastVerifiedAt=renewedAt;
 const renewArgs={previous:{registry,comprehensive,seal:pack(seal)},origin:{sha:'f'.repeat(40),parents:[{sha:params.predecessor}],commit:{committer:{date:'2027-01-03T12:00:01Z'}}},
 priorRun:{id:123,repository:{full_name:'evercrafting/evercraft-prototype'},head_repository:{full_name:'evercrafting/evercraft-prototype'},path:'.github/workflows/rules-sync.yml',head_branch:'main',event:'schedule',status:'completed',conclusion:'success',head_sha:params.producerRevision,run_started_at:'2027-01-03T11:59:00Z',updated_at:'2027-01-03T12:00:02Z'},
 consumers:seal.proof.consumers,activeProof:{...live,verifiedAt:renewedAt},currentComprehensive:comprehensive,currentStatus:pack({artifactSha256:h(comprehensive),sha256:cr,effective:'November 6, 2026',checkedAt:renewedAt}),currentObservation:pack(updatedObs),predecessor:'a'.repeat(40),producerRevision:params.producerRevision,producerRunId:'124',now:renewedAt};
 const renewed=JSON.parse(prepareCommanderRenewal(renewArgs).seal);
 assert.equal(renewed.proof.verificationKind,'unchanged-successor-policy');assert.equal(renewed.status.commander.publishedAt,seal.status.commander.publishedAt);
 assert.deepEqual(renewed.proof.successorReference,seal.proof.successorReference);
 assert.throws(()=>prepareCommanderRenewal({...renewArgs,consumers:{...renewArgs.consumers,hosted:{...renewArgs.consumers.hosted,revision:'9'.repeat(40)}}}));
 assert.throws(()=>prepareCommanderRenewal({...renewArgs,activeProof:null}));
 const {quarantineSuccessor}=await import('../scripts/commander-policy/commander-next-quarantine.mjs');
 const quarantined=quarantineSuccessor({...renewArgs.previous,predecessor:renewArgs.predecessor,producerRevision:renewArgs.producerRevision,producerRunId:'124',now:renewedAt});
 const q=JSON.parse(quarantined.seal);
 assert.deepEqual(quarantined.registry,registry);assert.deepEqual(quarantined.comprehensive,comprehensive);
 assert.equal(q.status.commander.check.outcome,'failed');assert.equal(q.status.commander.check.verifiedAt,now);
 assert.equal(q.proof.verificationKind,'quarantined-successor-policy');
 assert.throws(()=>quarantineSuccessor({...renewArgs.previous,registry:pack({}),predecessor:renewArgs.predecessor,producerRevision:renewArgs.producerRevision,producerRunId:'124',now:renewedAt}));
 const retryAt='2027-01-03T14:00:00.000Z';updatedObs.checkedAt=retryAt;
 for(const source of Object.values(updatedObs.sources))source.lastVerifiedAt=retryAt;
 const retry={...renewArgs,previous:quarantined,origin:{sha:'9'.repeat(40),parents:[{sha:renewArgs.predecessor}],commit:{committer:{date:'2027-01-03T13:00:01Z'}}},priorRun:{...renewArgs.priorRun,id:124,run_started_at:'2027-01-03T12:59:00Z',updated_at:'2027-01-03T13:00:02Z'},now:retryAt,producerRunId:'125',currentObservation:pack(updatedObs),currentStatus:pack({artifactSha256:h(comprehensive),sha256:cr,effective:'November 6, 2026',checkedAt:retryAt}),activeProof:{...live,verifiedAt:retryAt}};
 assert.throws(()=>prepareCommanderRenewal({...retry,activeProof:null}));
 const recovered=JSON.parse(prepareCommanderRenewal(retry).seal);
 assert.equal(recovered.status.commander.check.outcome,'verified');assert.equal(recovered.proof.verificationKind,'next-policy');

});
