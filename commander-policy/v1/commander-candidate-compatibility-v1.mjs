// Read-only exact-byte compatibility harness; this is NOT a publication receipt.
// A protected release verifier must independently authenticate the executing
// revision and candidate. No live reader, cache, account or history is mutated.
import {validateFormatRegistry,validateRegistryAppendOnly} from './format-registry-v1.mjs';
import {resolveFormatConsumer} from './format-consumer-v1.mjs';
import {preparePagesCommanderReader} from './pages-commander-reader-v1.mjs';
import {prepareHostedCommanderAdapter} from './hosted-commander-adapter-v1.mjs';
import {planCommanderRulesNotice} from './commander-deck-policy-v1.mjs';
const need=(ok,why)=>{if(!ok)throw new Error(why)};
const validStamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const sha=/^[a-f0-9]{64}$/;
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),n=>n.toString(16).padStart(2,'0')).join('');
const parse=b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
const canonical=v=>JSON.stringify(v,(_,x)=>x&&Object.getPrototypeOf(x)===Object.prototype?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const equal=(a,b)=>canonical(a)===canonical(b);
const roleKind={deck:'deck-ban',commander:'commander-ban',companion:'companion-ban'};
const rows=ids=>ids.map(oracleId=>({oracleId,role:'deck'}));
const neutral='a3a3a3a3-a3a3-4a3a-8a3a-a3a3a3a3a3a3';
const declarations={massLandDenial:false,plannedTwoCardCombo:false,plannedMultipleExtraTurns:false};
function hostedRoster(entries){
 return {entries:entries.filter(x=>x.role!=='companion').map(x=>({card:{oracleId:x.oracleId},qty:1,board:'main',commander:x.role==='commander'})),missing:[],
 companion:entries.find(x=>x.role==='companion')?{oracleId:entries.find(x=>x.role==='companion').oracleId}:null};
}
function expectedBan(version,id,role){return version.cardRestrictions.some(r=>r.oracleId===id&&(r.kind==='deck-ban'||r.kind===roleKind[role]));}
function expectedLift(version,id,role){return version.cardBanLifts.some(r=>r.oracleId===id&&(r.kind==='deck-ban'||r.kind===roleKind[role]));}

export async function checkCommanderCandidate({priorBytes,candidateBytes,receiptBytes,comprehensiveBytes,surface,now}={}){
 need(['pages','hosted'].includes(surface)&&validStamp(now),'Invalid compatibility clock/surface');
 for(const [bytes,max] of [[priorBytes,524288],[candidateBytes,524288],[receiptBytes,65536],[comprehensiveBytes,5242880]])
  need(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=max,'Invalid bounded candidate bytes');
 const [priorSha,candidateSha,receiptSha,comprehensiveSha]=await Promise.all([priorBytes,candidateBytes,receiptBytes,comprehensiveBytes].map(hash));
 const old=validateFormatRegistry(parse(priorBytes)),next=validateRegistryAppendOnly(old,parse(candidateBytes)),receipt=parse(receiptBytes),cr=parse(comprehensiveBytes);
 const previous=old.versions.at(-1),latest=next.versions.at(-1);
 need(receipt.schemaVersion===1&&receipt.kind==='candidate-not-admitted'&&receipt.baselineSha256===priorSha&&receipt.registrySha256===candidateSha&&
 receipt.comprehensiveSha256===comprehensiveSha&&receipt.versionId===latest.id&&validStamp(receipt.stagedAt)&&receipt.stagedAt===latest.effectiveFrom&&
 receipt.stagedAt<=now&&Date.parse(now)-Date.parse(receipt.stagedAt)<=24*3600000&&next.versions.length===old.versions.length+1&&next.formatId==='commander','Candidate receipt does not bind exact new policy');
 need(next.sources.some(s=>s.kind==='comprehensive-rules'&&s.id===latest.mechanicalCompatibility.comprehensiveRulesSourceId&&s.sha256===cr.sha256),'Candidate CR binding differs');
 // Freeze candidate evaluation at its authenticated stage time. The clock for
 // receipt freshness above is separate; this prevents drift in the transcript.
 const at=receipt.stagedAt,priorAt=previous.effectiveFrom;
 const packed=(bytes,artifactSha256,publishedAt,versionId)=>({bytes,trustedReceipt:{formatId:'commander',artifactSha256,publishedAt,verifiedAt:publishedAt},activation:{formatId:'commander',artifactSha256,publishedAt,verifiedAt:publishedAt,versionId}});
 const incoming=packed(candidateBytes,candidateSha,at,latest.id),retained=packed(priorBytes,priorSha,priorAt,previous.id);
 const policy=await resolveFormatConsumer({published:incoming,retained,formatId:'commander',now:at,maxAgeMs:86400000});
 const oldPolicy=await resolveFormatConsumer({published:retained,formatId:'commander',now:priorAt,maxAgeMs:86400000});
 need(policy.status==='verified-current'&&policy.latest.versionId===latest.id&&oldPolicy.status==='verified-current','Exact consumer refuses candidate');
 const configs=surface==='pages'?{
   next:await preparePagesCommanderReader({published:incoming,retained,now:at,maxAgeMs:86400000}),
   old:await preparePagesCommanderReader({published:retained,now:priorAt,maxAgeMs:86400000}),
   assess:(reader,entries,declared)=>reader.assessDeck({entries,declared}),
   named:(reader,id,role,status)=>reader.card(id,role,status).disposition,
   replacement:(reader,before,after,bracketId)=>reader.evaluateReplacement({before,after,bracketId,beforeDeclared:declarations,afterDeclared:declarations}),
 }:{
   next:prepareHostedCommanderAdapter(policy,at),old:prepareHostedCommanderAdapter(oldPolicy,priorAt),
   assess:(reader,entries,declared)=>reader.assessDeck(hostedRoster(entries),declared),
   named:(reader,id,role,status)=>reader.namedBan({oracleId:id},role,status).disposition,
   replacement:(reader,before,after,bracketId)=>reader.evaluateReplacement({before:hostedRoster(before),after:hostedRoster(after),bracketId,beforeDeclared:declarations,afterDeclared:declarations}),
 };
 const ok=surface==='pages'?'current':'verified-current';
 need(configs.next.status===ok&&configs.old.status===ok,'Executing adapter refuses candidate');
 const record=[],ids=[...new Set([neutral,...[previous,latest].flatMap(v=>[...v.cardRestrictions,...v.cardBanLifts,...v.gameChangers].map(x=>x.oracleId))])].sort();
 need(ids.length<=256,'Candidate identity proof exceeds bounded budget');
 for(const id of ids){
  for(const role of Object.keys(roleKind)){
   const entries=[{oracleId:id,role}],current=configs.assess(configs.next,entries,declarations);
   const prior=configs.assess(configs.old,entries,declarations);
   const ban=expectedBan(latest,id,role),lift=expectedLift(latest,id,role);
   need(current.namedBans.some(x=>x.oracleId===id&&x.role===role)===ban,'Named ban role differs from candidate');
   const catalog=configs.named(configs.next,id,role,ban?'legal':'banned');
   if(ban)need(catalog==='exclude-named-ban','New ban not applied to catalog');
   if(lift&&!ban)need(catalog==='continue-non-ban-checks','Lift not propagated to catalog');
   const membership=role==='companion'?0:Number(latest.gameChangers.some(x=>x.oracleId===id));
   need(current.membership.count===membership,'Game Changer membership differs');
   for(const group of latest.gameChangerCategories)need(current.membership.categoryCounts[group.id]===(membership&&group.oracleIds.includes(id)?1:0),'Game Changer category differs');
   const args={ownerId:'synthetic-owner',verifiedOwnerId:'synthetic-owner',deckId:'synthetic-deck',rosterUnchanged:true,enabled:true,previous:prior,current,receipts:new Set()};
   const notice=planCommanderRulesNotice(args);
   need(planCommanderRulesNotice({...args,verifiedOwnerId:'other'})===null&&planCommanderRulesNotice({...args,enabled:false})===null,'Notice escaped owner/opt-in');
   if(notice){args.receipts.add(notice.key);need(planCommanderRulesNotice(args)===null,'Notice repeated');}
   record.push([id,role,ban,lift,membership,current.membership.categoryCounts,current.minimumNotRuledOut,notice!==null]);
  }
 }
 const gc=latest.gameChangers.map(x=>x.oracleId).sort(),fast=latest.gameChangerCategories.find(x=>x.id==='permanent-fast-mana').oracleIds;
 const normal=gc.filter(id=>!fast.includes(id));
 for(const bracket of latest.brackets){
   for(const restriction of bracket.restrictions){
    const c=restriction.constraint;
    if(c.kind==='cap'){
     const pool=c.factId==='game-changer-count'?gc:fast;
     for(const n of [c.count,c.count+1]){
      if(n>pool.length)continue;
      const entries=rows(pool.slice(0,n));if(!entries.length)entries.push({oracleId:neutral,role:'deck'});
      const report=configs.assess(configs.next,entries,declarations);
      const found=report.brackets.find(b=>b.id===bracket.id)?.checks.find(x=>x.id===restriction.id);
      need(found?.status===(n>c.count?'not-met':'met'),'Bracket cap boundary differs');
      record.push([bracket.id,restriction.id,n,found.status]);
     }
    }else if(c.kind==='prohibited'){
     const flag={'mass-land-denial':'massLandDenial','planned-two-card-combo':'plannedTwoCardCombo','planned-multiple-extra-turns':'plannedMultipleExtraTurns'}[c.factId];
     need(flag,'Unsupported mechanical restriction');
     for(const flagValue of [true,false]){
      const tested=configs.assess(configs.next,[{oracleId:neutral,role:'deck'}],{...declarations,[flag]:flagValue});
      const found=tested.brackets.find(b=>b.id===bracket.id)?.checks.find(x=>x.id===restriction.id);
      need(found?.status===(flagValue?'not-met':'met'),'Bracket restriction differs');record.push([bracket.id,flag,flagValue,found.status]);
     }
    }else throw new Error('Unknown bracket restriction');
   }
 }
 // Direct replacement and historical integrity are part of the transcript.
 const base=[{oracleId:neutral,role:'deck'}],sample=rows((normal.length?normal:gc).slice(0,1));
 if(sample.length){const replacement=configs.replacement(configs.next,base,sample,latest.brackets[0].id);
   need(replacement.policy?.versionId===latest.id&&replacement.proposed.membership.count===1,'Replacement did not use next candidate');
   record.push(['replacement',replacement.status,replacement.newConflicts]);}
 const history=configs.next.policyHistory();need(history.length===next.versions.length,'Policy history was lost');
 const corrupt={...incoming,bytes:new Uint8Array([123,125])};
 const fallback=await resolveFormatConsumer({published:corrupt,retained,formatId:'commander',now:at,maxAgeMs:86400000});
 need(fallback.status==='verified-last-known'&&fallback.latest.versionId===previous.id&&!fallback.inspect(neutral,'deck').usableForCurrentPolicy,'Corrupt successor replaced last-known policy');
 const rollback=await resolveFormatConsumer({published:retained,retained:incoming,formatId:'commander',now:at,maxAgeMs:86400000});
 need(rollback.status==='verified-last-known'&&rollback.latest.versionId===latest.id,'Older policy silently replaced newer history');
 record.push(['history',history.length,previous.id,latest.id,'rollback-rejected','corrupt-retained']);
 return {schemaVersion:1,kind:'candidate-compatibility-test',surface,versionId:latest.id,baselineSha256:priorSha,registrySha256:candidateSha,comprehensiveSha256:comprehensiveSha,candidateReceiptSha256:receiptSha,transcriptSha256:await hash(new TextEncoder().encode(canonical(record))),caseCount:record.length};
}
