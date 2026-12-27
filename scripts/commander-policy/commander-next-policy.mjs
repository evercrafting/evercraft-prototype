// Deterministic, offline candidate compiler. This module has no publication
// authority: only the protected publisher may admit exact consumer-tested bytes.
import {createHash} from 'node:crypto';
import {validateFormatRegistry,validateRegistryAppendOnly} from '../../commander-policy/v1/format-registry-v1.mjs';
const need=(ok,reason)=>{if(!ok)throw new TypeError(reason)};
const obj=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const sha=/^[a-f0-9]{64}$/;
const oracle=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const date=/^\d{4}-\d\d-\d\d$/;
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const eq=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const kinds=['deck-ban','commander-ban','companion-ban'];
const identifiers=['exhibition','battlecruiser','clash','high-power','unlimited'];
const categories=['disruption','tutors','resource-advantage','permanent-fast-mana','combo-pieces'];
const factNames={'mass-land-denial':'Default tables do not play mass land denial.','planned-two-card-combo':'Default tables do not plan two-card loops, locks or wins.','planned-multiple-extra-turns':'Default tables do not plan to take multiple extra turns.'};
const count=x=>x===null||Number.isSafeInteger(x)&&x>=0&&x<=100;
const key=r=>r.oracleId+'/'+r.kind;
const sortRows=rows=>[...rows].sort((a,b)=>key(a).localeCompare(key(b)));
const provenance=(s,url,now)=>obj(s,['url','sha256','publishedOn','verifiedAt'])&&s.url===url&&sha.test(s.sha256)&&iso(s.verifiedAt)&&s.verifiedAt<=now&&Date.parse(now)-Date.parse(s.verifiedAt)<=600000;
function bans(rows){
 need(Array.isArray(rows)&&rows.length<=1000,'Malformed complete named restrictions');
 const keys=new Set(),scopes=new Map();
 for(const r of rows){
  need(obj(r,['oracleId','kind'])&&typeof r.oracleId==='string'&&oracle.test(r.oracleId)&&kinds.includes(r.kind)&&!keys.has(key(r)),'Unknown, duplicate or malformed ban role');
  keys.add(key(r));const scope=scopes.get(r.oracleId)??new Set();
  need(!scope.has('deck-ban')&&!(r.kind==='deck-ban'&&scope.size),'Redundant ban roles');
  scope.add(r.kind);scopes.set(r.oracleId,scope);
 }
 return sortRows(rows);
}
function groups(rows){
 need(Array.isArray(rows)&&rows.length===categories.length,'Unexpected Game Changer category schema');
 const all=new Set();
 return rows.map((r,i)=>{
  need(obj(r,['id','oracleIds'])&&r.id===categories[i]&&Array.isArray(r.oracleIds)&&r.oracleIds.length<=1000,'Unrecognized Game Changer category');
  const ids=[...r.oracleIds].sort();for(const id of ids){need(typeof id==='string'&&oracle.test(id)&&!all.has(id),'Ambiguous or duplicated Game Changer identity');all.add(id);}
  return {id:r.id,oracleIds:ids};
 });
}
function brackets(rows){
 need(Array.isArray(rows)&&rows.length===identifiers.length,'Novel bracket structure requires a consumer change');
 const out=rows.map((x,i)=>{
  need(obj(x,['id','label','totalCap','fastManaCap','prohibited','setupTurns'])&&x.id===identifiers[i]&&
   x.label===['Exhibition','Battlecruiser','Clash','High-Power','Unlimited'][i]&&count(x.totalCap)&&count(x.fastManaCap)&&
   (x.totalCap===null?x.fastManaCap===null:x.fastManaCap!==null&&x.fastManaCap<=x.totalCap)&&
   Array.isArray(x.prohibited)&&x.prohibited.every(f=>Object.hasOwn(factNames,f))&&new Set(x.prohibited).size===x.prohibited.length&&
   (i===4?x.setupTurns===null:Number.isSafeInteger(x.setupTurns)&&x.setupTurns>=1&&x.setupTurns<=30),'Unrecognized bracket semantics');
  if(i===4)need(x.totalCap===null&&x.fastManaCap===null&&!x.prohibited.length,'Unlimited bracket is no longer unlimited');
  return {...x,prohibited:[...x.prohibited].sort()};
 });
 for(let i=1;i<out.length;i++){
  const a=out[i-1],b=out[i];
  need((a.totalCap??Infinity)<=(b.totalCap??Infinity)&&(a.fastManaCap??Infinity)<=(b.fastManaCap??Infinity)&&
   b.prohibited.every(f=>a.prohibited.includes(f)),'Non-monotonic bracket constraints require review');
 }
 return out;
}
export function compileCommanderCandidate(previous,observation,{now,comprehensiveSourceSha256}={}){
 validateFormatRegistry(previous);
 need(previous.formatId==='commander'&&iso(now)&&obj(observation,['schemaVersion','priorVersionId','effectiveDate','sources','namedRestrictions','announcedAdds','announcedLifts','categories','referenceCategories','brackets','referenceBrackets','unchangedFormatRestrictions']),'Unexpected candidate envelope');
 const o=structuredClone(observation),last=previous.versions.at(-1);
 need(o.schemaVersion===1&&o.priorVersionId===last.id&&now>last.effectiveFrom,'Stale candidate predecessor');
 need(typeof o.effectiveDate==='string'&&date.test(o.effectiveDate)&&iso(o.effectiveDate+'T00:00:00.000Z')&&o.effectiveDate<now.slice(0,10),'Date-only announcement not yet definitely effective');
 const cr=last.mechanicalCompatibility.comprehensiveRulesSourceId;
 need(previous.sources.some(s=>s.id===cr&&s.kind==='comprehensive-rules'&&s.sha256===comprehensiveSourceSha256),'Changed mechanical rules require separate compatibility');
 need(o.unchangedFormatRestrictions===true&&last.formatRestrictions.every(r=>r.constraint.kind==='review-only'),'Unknown format-wide rules must remain review-only');
 need(obj(o.sources,['banAnnouncement','bracketAnnouncement','format','restricted']),'Incomplete official source evidence');
 for(const [k,url] of [['format','https://magic.wizards.com/en/formats/commander'],['restricted','https://magic.wizards.com/en/banned-restricted-list']]){
  need(provenance(o.sources[k],url,now)&&o.sources[k].publishedOn===null,'Invalid official reference receipt');
 }
 const current=bans(o.namedRestrictions),before=bans(last.cardRestrictions.map(({oracleId,kind})=>({oracleId,kind})));
 const add=current.filter(r=>!before.some(a=>key(a)===key(r))),lift=before.filter(r=>!current.some(a=>key(a)===key(r)));
 need(eq(add,bans(o.announcedAdds))&&eq(lift,bans(o.announcedLifts)),'Announced bans and complete official list disagree');
 const gc=groups(o.categories),ref=groups(o.referenceCategories),bs=brackets(o.brackets),refBs=brackets(o.referenceBrackets);
 need(eq(gc,ref)&&eq(bs,refBs),'Announcement and official Commander reference disagree');
 need(last.brackets.length===identifiers.length&&last.brackets.every((b,i)=>b.id===identifiers[i]&&b.restrictions.every(r=>['game-changer-cap','permanent-fast-mana-cap',...Object.keys(factNames)].includes(r.id))),'Prior executable restrictions are not supported');
 const priorGc=groups(last.gameChangerCategories.map(({id,oracleIds})=>({id,oracleIds})));
 const priorBrackets=last.brackets.map(b=>({
  id:b.id,label:b.label,totalCap:b.restrictions.find(r=>r.id==='game-changer-cap')?.constraint.count??null,
  fastManaCap:b.restrictions.find(r=>r.id==='permanent-fast-mana-cap')?.constraint.count??
    (b.restrictions.find(r=>r.id==='game-changer-cap')?.constraint.count===0?0:null),
  prohibited:b.restrictions.filter(r=>r.constraint.kind==='prohibited').map(r=>r.constraint.factId).sort()
 }));
 // The current released model has no structured setup-turn count. Preserve
 // its established summary unless the independently corroborated count is known.
 const bracketChanged=!eq(bs.map(({setupTurns,...r})=>r),priorBrackets);
 const gcChanged=!eq(gc,priorGc),banChanged=add.length+lift.length>0;
 const words={nine:9,eight:8,seven:7,five:5};
 // The accepted December summaries use spelled numbers; future candidates
 // use numeric summaries. Never infer a missing count from a bracket ordinal.
 const previousSetup=last.brackets.map((b,i)=>{
  if(i===4)return null;
  const token=/about (\d+|nine|eight|seven|five) turns/i.exec(b.summary)?.[1]?.toLowerCase();
  need(token!==undefined,'Prior bracket setup guidance is not machine-readable');
  const n=words[token]??Number(token);need(Number.isSafeInteger(n)&&n>=1&&n<=30,'Invalid prior setup guidance');return n;
 });
 const setupChanged=!eq(bs.map(x=>x.setupTurns),previousSetup);
 need(banChanged||gcChanged||bracketChanged||setupChanged,'No semantic policy change');
 const oldUrls=new Set(previous.sources.filter(s=>s.kind==='format-announcement').map(s=>s.url));
 for(const [k,changed,pattern] of [
  ['banAnnouncement',banChanged,/^https:\/\/magic\.wizards\.com\/en\/news\/announcements\/commander-banned-and-restricted-[a-z0-9-]+$/],
  ['bracketAnnouncement',gcChanged||bracketChanged||setupChanged,/^https:\/\/magic\.wizards\.com\/en\/news\/announcements\/commander-brackets-(?:beta-)?update-[a-z0-9-]+$/]
 ]){
  const s=o.sources[k];
  need(s&&pattern.test(s.url)&&provenance(s,s.url,now)&&date.test(s.publishedOn)&&iso(s.publishedOn+'T00:00:00.000Z')&&s.publishedOn<=o.effectiveDate,'Invalid dated official announcement');
  need(changed?!oldUrls.has(s.url):oldUrls.has(s.url),'Missing new announcement or unrelated pending policy');
  if(changed)need(s.publishedOn===o.effectiveDate,'Announcement and effective date differ; review required');
 }
 const versionId='commander-'+o.effectiveDate+'-'+digest([current,gc,bs]).slice(0,12);
 const next=structuredClone(previous),refs={};
 for(const k of Object.keys(o.sources)){
  const source=o.sources[k],old=previous.sources.find(s=>s.kind==='format-announcement'&&s.url===source.url);
  if(old){refs[k]=old.id;continue}
  const id=versionId+'-'+k.replace(/[A-Z]/g,x=>'-'+x.toLowerCase());refs[k]=id;
  next.sources.push({id,kind:k.endsWith('Announcement')?'format-announcement':'format-policy',...source});
 }
 const banRefs=[refs.banAnnouncement,refs.restricted],bracketRefs=[refs.bracketAnnouncement,refs.format];
 const cite=(id,summary,constraint)=>({id,summary,constraint,sourceIds:bracketRefs});
 const nextBrackets=bs.map((b,i)=>{
  const restrictions=[];
  if(b.totalCap!==null)restrictions.push(cite('game-changer-cap','Game Changers allowed: '+b.totalCap+'.',{kind:'cap',factId:'game-changer-count',count:b.totalCap}));
  if(b.fastManaCap!==null&&b.totalCap!==0)restrictions.push(cite('permanent-fast-mana-cap','Permanent Fast Mana Game Changers allowed: '+b.fastManaCap+'.',{kind:'cap',factId:'permanent-fast-mana-count',count:b.fastManaCap}));
  for(const factId of b.prohibited)restrictions.push(cite(factId,factNames[factId],{kind:'prohibited',factId}));
  return {id:b.id,label:b.label,summary:b.setupTurns===null?last.brackets[i].summary:
   b.setupTurns===previousSetup[i]?last.brackets[i].summary:'About '+b.setupTurns+' turns to get set up is guidance, not a timer.',restrictions,sourceIds:bracketRefs};
 });
 next.versions.push({id:versionId,effectiveFrom:now,sourceIds:[...new Set([...last.sourceIds,...Object.values(refs)])],
  cardRestrictions:current.map(r=>({...r,sourceIds:banRefs})),cardBanLifts:lift.map(r=>({...r,sourceIds:banRefs})),
  gameChangers:gc.flatMap(g=>g.oracleIds.map(oracleId=>({oracleId,sourceIds:bracketRefs}))),
  gameChangerCategories:gc.map((g,i)=>({...g,label:last.gameChangerCategories[i].label,sourceIds:bracketRefs})),
  brackets:nextBrackets,formatRestrictions:structuredClone(last.formatRestrictions),
  mechanicalCompatibility:structuredClone(last.mechanicalCompatibility)});
 for(const b of last.brackets)next.historicalMappings.push({fromVersionId:last.id,fromBracketId:b.id,toVersionId:versionId,status:'requires-review',candidateIds:[b.id],reason:'Reassess against the changed official policy; historical analysis remains unchanged.'});
 return validateRegistryAppendOnly(previous,next);
}
