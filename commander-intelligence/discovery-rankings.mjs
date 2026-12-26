// Discovery presentation boundary, not an aggregate producer or provider grant.
// The protected Community Decks service must supply the snapshot AND separate
// current admission. Never mount from a local deck list, a test receipt, or EDHREC.
import {readCommunityIntelligence} from "./community-v1.mjs";
const NONE=Object.freeze([]);
const LABELS=Object.freeze({popular:"Popular in EverCraft",trending:"Trending in EverCraft"});
const unavailable=(reason)=>({scope:"EverCraft opt-in public Commander decks",reason,sections:NONE,competitive:null});
const fresh=(source,now,age)=>source?.status==="current"&&typeof source.asOf==="string"&&Number.isFinite(Date.parse(source.asOf))&&Date.parse(source.asOf)<=now&&now-Date.parse(source.asOf)<=age;
const DAY=86400000;
const order="WUBRG";
// Keep an entire configuration intact: never rank the individual cards of a pair
// or turn a pair-only card into a legal solo commander. Return no card print IDs.
function resolveConfiguration(ids,byId,catalog,now){
  const cards=ids.map(id=>byId.get(id));
  if(cards.some(card=>!card||card.eligibility==="preview"||card.source==="release-feed"&&!fresh(catalog.sources?.releases,now,2*DAY)))return null;
  if(cards.length===1&&!['solo','optional-pair'].includes(cards[0].eligibility))return null;
  if(cards.length===2){
    const proof=catalog.pairing(ids[0],ids[1]);
    if(proof?.status!=="current"||proof.valid!==true)return null;
  }
  const colors=[...order].filter(c=>cards.some(card=>card.colorIdentity.includes(c))).join("")||"C";
  return {cards:cards.map(c=>({oracleId:c.oracleId,name:c.name})),colorIdentity:colors};
}
function makeSection(metric,rows,source,byId,catalog,limit,now,previous=null){
  if(!Array.isArray(rows)||!rows.length)return null;
  const results=[];let unresolved=0;
  for(const row of rows){
    const resolved=resolveConfiguration(row.oracleIds,byId,catalog,now);
    if(!resolved){unresolved++;continue;}
    if(results.length>=limit)continue;
    results.push({...resolved,rank:row.rank,deckCount:row.deckCount,deckShare:row.deckShare,
      ...(metric==="trending"?{previousDeckCount:row.previousDeckCount,previousDeckShare:row.previousDeckShare,shareChange:row.shareChange}:{})});
  }
  if(!results.length)return null;
  return {metric,label:LABELS[metric],source:"EverCraft opt-in public Commander decks",method:source.method,
    asOf:source.asOf,window:source.window,sample:source.sample,previous,
    // Source rank is unchanged even when current legality/identity excludes rows.
    rankedConfigurations:rows.length,unresolvedConfigurations:unresolved,rows:results};
}
// Invoke only on trusted admission/catalog generation changes, outside scroll.
// Always re-read the receipt; a previous projection is not authorization.
export function createDiscoveryRankings({snapshot,admission,catalog,now=Date.now(),limit=12}={}){
  const community=readCommunityIntelligence(snapshot,{admission,now});
  if(community.status!=="current")return unavailable(community.status);
  if(catalog?.schema!==1||!fresh(catalog.sources?.catalog,now,2*DAY)||catalog.sources.catalog.coverage!=="complete"||
     !fresh(catalog.sources?.rules,now,DAY)||!Array.isArray(catalog.rows)||typeof catalog.pairing!=="function")return unavailable("catalog-or-policy-unavailable");
  const byId=new Map(),duplicates=new Set();
  for(const card of catalog.rows){
    if(!card||typeof card.oracleId!=="string"||typeof card.name!=="string"||!card.name.trim()||typeof card.colorIdentity!=="string")continue;
    if(byId.has(card.oracleId))duplicates.add(card.oracleId);
    else byId.set(card.oracleId,card);
  }
  for(const id of duplicates)byId.delete(id);
  const size=Number.isSafeInteger(limit)&&limit>0?Math.min(limit,24):12;
  const trend=community.commanderTrending;
  const sections=[makeSection("popular",community.commanderPopularity,community,byId,catalog,size,now),
    trend&&makeSection("trending",trend.rows,community,byId,catalog,size,now,{window:trend.previousWindow,sample:trend.previousSample})].filter(Boolean);
  // Competitive ranking intentionally absent: no approved tournament source.
  return {scope:"EverCraft opt-in public Commander decks",reason:sections.length?null:"no-eligible-ranked-configurations",sections,competitive:null};
}
