// Initial operational acceptance candidate. No network, writes or trusted
// receipt. The existing publisher must verify evidence before invoking this
// transform, then publish the exact tested bytes through the protected path.
import {validateFormatRegistry,validateRegistryAppendOnly} from '../../commander-policy/v1/format-registry-v1.mjs';

const announcement='2026-12-14';
const probeVerifiedAt='2026-12-14T17:07:00.000Z';
const versionId='commander-2026-12-14';
const baselineId='commander-observed-20261214';
const bracketIds=['exhibition','battlecruiser','clash','high-power','unlimited'];
const expectedSize=[17,15,11,12,4];
const reviewCopy=[
 'Theme and table agreement lead; about nine turns to get set up is a guide, not a timer.',
 'Traditional, gradual play with a clear plan; about eight turns to get set up is a guide, not a timer.',
 'More consistency, disruption and power; about seven turns to get set up is a guide, not a timer.',
 'Well-tuned, explosive gameplay; about five turns to get set up is a guide, not a timer.',
 'Strongest play, including but not limited to cEDH. The game can end at any point.',
];
const source=(key)=>'wizards-dec14-'+key;
const fail=(ok,detail)=>{if(!ok)throw new TypeError(detail)};

export function assembleObservedDecember14(baseline, verifiedObservation, {activateAt, interactionSourceId}={}){
 const last=validateFormatRegistry(baseline).versions.at(-1);
 const o=structuredClone(verifiedObservation);
 const verifiedAt=o.sourceVerifiedAt??probeVerifiedAt;
 fail(typeof verifiedAt==='string'&&Number.isFinite(Date.parse(verifiedAt))&&new Date(verifiedAt).toISOString()===verifiedAt&&verifiedAt>=probeVerifiedAt,'Invalid official source verification time');
 fail(last.id===baselineId,'December policy needs the expected retained baseline');
 fail(o.format==='commander'&&o.status==='inactive-reviewed-observation'&&o.effectiveDate===announcement&&o.effectiveTime===null,'Verified date-only Commander evidence is required');
 fail(typeof activateAt==='string'&&activateAt>=verifiedAt&&activateAt>last.effectiveFrom,
  'Use actual prospective activation time, not an inferred publisher time');
 fail(last.mechanicalCompatibility.comprehensiveRulesSourceId===interactionSourceId,'Comprehensive Rules dependency mismatch');
 fail(JSON.stringify(o.totalCaps)===JSON.stringify([0,0,3,6,null])&&
  JSON.stringify(o.permanentFastManaCaps)===JSON.stringify([0,0,0,3,null])&&
  o.massLandDenialFirstBracket===5&&o.plannedTwoCardCombosFirstBracket===4&&o.plannedMultipleExtraTurnsFirstBracket===4,
  'Unreviewed policy constraints');
 const keys=['ban','brackets','format','restricted'];
 fail(Object.keys(o.sources).length===keys.length&&keys.every(k=>o.sources[k]),'Both announcements and direct reference evidence are required');
 const expectedLabels=['Exhibition','Battlecruiser','Clash','High-Power','Unlimited'];
 fail(JSON.stringify(o.bracketLabels)===JSON.stringify(expectedLabels),'Unreviewed bracket definitions');
 const recognizedCategories=['Disruption','Tutors','Resource Advantage','Permanent Fast Mana','Combo Pieces'];
 fail(Object.keys(o.gameChangerCategories).length===recognizedCategories.length&&
  recognizedCategories.every((k,i)=>o.gameChangerCategories[k]?.length===expectedSize[i]),'Unexpected official categories');
 const ids=names=>names.map(n=>{
  const id=o.oracleIds[n];
  fail(typeof id==='string'&&/^[a-f0-9]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id),'Unresolved canonical identity: '+n);
  return id;
 });
 const listed=ids(recognizedCategories.flatMap(k=>o.gameChangerCategories[k]));
 fail(new Set(listed).size===59&&o.solRingGameChanger===false&&!listed.includes(o.oracleIds['sol ring']),'Official Game Changer set or Sol Ring differs');
 const past=new Set(last.gameChangers.map(x=>x.oracleId)), next=new Set(listed);
 const actualAdds=[...next].filter(id=>!past.has(id)).sort(), actualRemoves=[...past].filter(id=>!next.has(id)).sort();
 fail(actualAdds.length===10&&actualRemoves.length===4&&
  JSON.stringify(actualAdds)===JSON.stringify(ids(o.gameChangerAdds).sort())&&
  JSON.stringify(actualRemoves)===JSON.stringify(ids(o.gameChangerRemovals).sort()),'Official delta does not match retained identity coverage');
 const unbans=new Set(ids(o.namedBanRemovals));
 fail(unbans.size===2&&JSON.stringify([...unbans].sort())===JSON.stringify(ids(['griselbrand','sylvan primordial']).sort())&&
  [...unbans].every(id=>last.cardRestrictions.some(r=>r.oracleId===id&&r.kind==='deck-ban')&&next.has(id)),'Unban roles or identities differ');
 const copy=structuredClone(baseline);
 for(const k of keys){
  copy.sources.push({id:source(k),kind:['ban','brackets'].includes(k)?'format-announcement':'format-policy',
   url:o.sources[k].url,publishedOn:['ban','brackets'].includes(k)?announcement:null,verifiedAt,sha256:o.sources[k].sha256});
 }
 const references=[source('brackets'),source('format')];
 const cite=(id, summary, constraint)=>({id,summary,constraint,sourceIds:[...references]});
 const brackets=bracketIds.map((id,i)=>{
  const restrictions=[];
  if(o.totalCaps[i]!==null) restrictions.push(cite('game-changer-cap','Game Changers allowed: '+o.totalCaps[i]+'.',
   {kind:'cap',factId:'game-changer-count',count:o.totalCaps[i]}));
  // The separate bucket matters where any Game Changers may be played.
  if(i>=2&&o.permanentFastManaCaps[i]!==null) restrictions.push(cite('permanent-fast-mana-cap',
   'Permanent Fast Mana Game Changers allowed: '+o.permanentFastManaCaps[i]+'.',
   {kind:'cap',factId:'permanent-fast-mana-count',count:o.permanentFastManaCaps[i]}));
  if(i+1<o.massLandDenialFirstBracket) restrictions.push(cite('mass-land-denial','Default tables do not play mass land denial.',
   {kind:'prohibited',factId:'mass-land-denial'}));
  if(i+1<o.plannedTwoCardCombosFirstBracket) restrictions.push(cite('planned-two-card-combo','Default tables do not plan two-card loops, locks or wins.',
   {kind:'prohibited',factId:'planned-two-card-combo'}));
  if(i+1<o.plannedMultipleExtraTurnsFirstBracket) restrictions.push(cite('planned-multiple-extra-turns','Default tables do not plan to take multiple extra turns.',
   {kind:'prohibited',factId:'planned-multiple-extra-turns'}));
  return {id,label:expectedLabels[i],summary:reviewCopy[i],restrictions,sourceIds:[...references]};
 });
 copy.versions.push({id:versionId,effectiveFrom:activateAt,sourceIds:[...last.sourceIds,...keys.map(source)],
  cardRestrictions:last.cardRestrictions.filter(row=>!unbans.has(row.oracleId)).map(row=>({...row,sourceIds:[source('restricted')]})),
  cardBanLifts:[...unbans].map(oracleId=>({oracleId,kind:'deck-ban',sourceIds:[source('ban')]})),
  gameChangers:listed.map(oracleId=>({oracleId,sourceIds:[...references]})),
  gameChangerCategories:recognizedCategories.map(label=>({id:label.toLowerCase().replaceAll(' ','-'),label,
   oracleIds:ids(o.gameChangerCategories[label]),sourceIds:[...references]})),
  brackets,formatRestrictions:structuredClone(last.formatRestrictions),
  mechanicalCompatibility:{status:'unreviewed',comprehensiveRulesSourceId:interactionSourceId,reviewId:null}
 });
 copy.historicalMappings.push(...[
  ['exhibition',['exhibition'],'The theme emphasis remains, but published deck expectations changed.'],
  ['core',['battlecruiser','clash'],'A previous Core preference does not establish the same game expectation.'],
  ['upgraded',['battlecruiser','clash','high-power'],'Earlier Upgraded decks span multiple new gameplay tiers.'],
  ['optimized',['high-power','unlimited'],'Check the new High-Power limits and deck intent.'],
  ['cedh',['unlimited'],'Unlimited includes cEDH and other very high-power play; it is not a cEDH-only label.'],
 ].map(([fromBracketId,candidateIds,reason])=>({fromVersionId:last.id,fromBracketId,toVersionId:versionId,status:'requires-review',candidateIds,reason})));
 return validateRegistryAppendOnly(baseline,copy);
}
