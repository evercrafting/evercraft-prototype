// Read-only consumer of *already anonymized* aggregates from the existing
// Community Decks service. No network, persistence, account/deck access, or
// provider fallback. Must not be mounted until the protected publication service
// has verified explicit analytics consent, withdrawals and aggregate admission.
export const COMMUNITY_SCHEMA = 1;
export const COMMUNITY_SOURCE = "evercraft-community";
export const COMMUNITY_METHOD = "opt-in-public-decks-v1";
export const COMMUNITY_MINIMUM = Object.freeze({decks:50,contributors:25,cohortContributors:5});
const DAY = 86400000;
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const REV = /^[a-f0-9]{64}$/;
const isObject = x => x!==null && typeof x==="object" && !Array.isArray(x);
const exact = (x,keys) => isObject(x) && Object.keys(x).length===keys.length && keys.every(k=>Object.hasOwn(x,k));
const count = x => Number.isSafeInteger(x) && x>=0;
const oracle = x => typeof x==="string" && UUID.test(x);
const hash = x => typeof x==="string" && REV.test(x);
const millis = value => {
  if (typeof value!=="string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return NaN;
  const ms=Date.parse(value);
  return Number.isFinite(ms)&&new Date(ms).toISOString()===value?ms:NaN;
};
const day = value => typeof value==="string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? millis(value+"T00:00:00.000Z") : NaN;
const empty=(status,reason)=>({schema:COMMUNITY_SCHEMA,source:COMMUNITY_SOURCE,method:COMMUNITY_METHOD,status,reason,asOf:null,window:null,sample:null,commanderPopularity:null,overallCardPopularity:null,commanderTrending:null});
const validSample = w => w.deckTotal>=COMMUNITY_MINIMUM.decks && w.contributorTotal>=COMMUNITY_MINIMUM.contributors;

// An aggregate snapshot must already have suppressed low contributor cohorts;
// client-side hiding would be too late for privacy. Reject unexpected fields
// (publication IDs, account IDs, deck lists, etc.) instead of passing them on.
function validateWindow(w) {
  if (!exact(w,["start","end","deckTotal","contributorTotal","commanderSets","mainboardCards"])) return null;
  const start=day(w.start),end=day(w.end);
  if (!(end>start&&end-start<=90*DAY) || !Array.isArray(w.commanderSets)||!Array.isArray(w.mainboardCards)||
      w.commanderSets.length>100000||w.mainboardCards.length>100000) return null;
  // Insufficient populations must arrive suppressed, not as exact low counts.
  if(w.deckTotal===null&&w.contributorTotal===null&&!w.commanderSets.length&&!w.mainboardCards.length)
    return {start,end,deckTotal:null,contributorTotal:null,commander:new Map(),mainboard:new Map()};
  if(!count(w.deckTotal)||!count(w.contributorTotal)||w.contributorTotal>w.deckTotal||!validSample(w)) return null;
  const commander=new Map(),mainboard=new Map();
  const validCounts=r=>count(r.deckCount)&&count(r.contributorCount)&&r.contributorCount>=COMMUNITY_MINIMUM.cohortContributors&&
    r.deckCount>=r.contributorCount&&r.deckCount<=w.deckTotal&&r.contributorCount<=w.contributorTotal;
  let represented=0;
  for(const row of w.commanderSets) {
    if (!exact(row,["oracleIds","deckCount","contributorCount"])||!Array.isArray(row.oracleIds)||row.oracleIds.length<1||row.oracleIds.length>2||
      !row.oracleIds.every(oracle)||row.oracleIds.length===2&&row.oracleIds[0]>=row.oracleIds[1]||!validCounts(row)) return null;
    const key=row.oracleIds.join("+");
    if (commander.has(key)) return null;
    represented+=row.deckCount;
    if (represented>w.deckTotal) return null; // one legal commander configuration per deck
    commander.set(key,{oracleIds:[...row.oracleIds],deckCount:row.deckCount,contributorCount:row.contributorCount});
  }
  for(const row of w.mainboardCards) {
    if (!exact(row,["oracleId","deckCount","contributorCount"])||!oracle(row.oracleId)||!validCounts(row)||mainboard.has(row.oracleId)) return null;
    mainboard.set(row.oracleId,{oracleId:row.oracleId,deckCount:row.deckCount,contributorCount:row.contributorCount});
  }
  return {start,end,deckTotal:w.deckTotal,contributorTotal:w.contributorTotal,commander,mainboard};
}
function ranking(rows,window) {
  const sorted=[...rows.entries()].sort(([ka,a],[kb,b])=>b.deckCount-a.deckCount||(ka<kb?-1:ka>kb?1:0));
  let prior=-1,rank=0;
  return sorted.map(([,row],i)=>{
    if(row.deckCount!==prior){rank=i+1;prior=row.deckCount;}
    return {...row,rank,deckShare:row.deckCount/window.deckTotal,contributorShare:row.contributorCount/window.contributorTotal};
  });
}
function trend(current,previous) {
  const rows=[];
  for (const [key,row] of current.commander) {
    const old=previous.commander.get(key);
    // Missing/suppressed cohorts are unknown, not zero. Keep dated denominators.
    if (!old) continue;
    const growth=row.deckCount*previous.deckTotal-old.deckCount*current.deckTotal;
    // Use exact integer products for deterministic comparison when safe; refuse
    // misleading floating-point ties for implausibly large population sizes.
    if (!Number.isSafeInteger(growth)||!Number.isSafeInteger(row.deckCount*previous.deckTotal)||!Number.isSafeInteger(old.deckCount*current.deckTotal)) return null;
    if(growth>0) rows.push({key,growth,oracleIds:[...row.oracleIds],deckCount:row.deckCount,previousDeckCount:old.deckCount,
      deckShare:row.deckCount/current.deckTotal,previousDeckShare:old.deckCount/previous.deckTotal,
      shareChange:row.deckCount/current.deckTotal-old.deckCount/previous.deckTotal});
  }
  rows.sort((a,b)=>b.growth-a.growth||(a.key<b.key?-1:a.key>b.key?1:0));
  let prior=-1,rank=0;
  return rows.map(({key,growth,...row},i)=>{if(growth!==prior){rank=i+1;prior=growth;}return {...row,rank};});
}
// admission is obtained from the existing trusted service owner, not from the
// aggregate payload, localStorage, user preference, or public feed. It must bind
// the exact aggregate revision and the current consent/withdrawal generation.
// Re-read admission when changed; losing authorization takes precedence over cache.
export function readCommunityIntelligence(snapshot,{admission=null,now=Date.now()}={}) {
  if(admission?.status==="revoked") return empty("revoked","authorization-withdrawn");
  if(!exact(admission,["status","source","revision","consentGeneration","verifiedAt"])||admission.status!=="admitted"||
    admission.source!==COMMUNITY_SOURCE||!hash(admission.revision)||!hash(admission.consentGeneration)||
    !Number.isFinite(now)) return empty("unavailable","service-not-admitted");
  const authorizedAt=millis(admission.verifiedAt);
  if(!Number.isFinite(authorizedAt)||authorizedAt>now||now-authorizedAt>DAY) return empty("unavailable","consent-admission-expired");
  if(!exact(snapshot,["schema","source","method","revision","consentGeneration","asOf","current","previous"])||
    snapshot.schema!==COMMUNITY_SCHEMA||snapshot.source!==COMMUNITY_SOURCE||snapshot.method!==COMMUNITY_METHOD||
    snapshot.revision!==admission.revision||snapshot.consentGeneration!==admission.consentGeneration) return empty("unavailable","snapshot-not-admitted");
  const asOf=millis(snapshot.asOf);
  if(!Number.isFinite(asOf)||asOf>authorizedAt) return empty("unavailable","invalid-snapshot-date");
  const current=validateWindow(snapshot.current);
  if(!current||current.end>asOf||asOf-current.end>2*DAY) return empty("unavailable","invalid-current-window");
  if(!validSample(current)) return empty("insufficient-sample","minimum-public-cohort-not-met");
  const result={schema:COMMUNITY_SCHEMA,source:COMMUNITY_SOURCE,method:COMMUNITY_METHOD,
    status:now-current.end>2*DAY?"stale":"current",reason:null,asOf:snapshot.asOf,
    window:{start:snapshot.current.start,end:snapshot.current.end},sample:{decks:current.deckTotal,contributors:current.contributorTotal},
    commanderPopularity:ranking(current.commander,current),
    overallCardPopularity:ranking(current.mainboard,current),commanderTrending:null};
  // Both windows must use precisely the same methodology, qualifying population
  // definition, fully validated consent generation and nonoverlapping duration.
  // Do not silently transform an invalid comparison into measured change.
  if(snapshot.previous!==null) {
    const previous=validateWindow(snapshot.previous);
    if(previous&&validSample(previous)&&previous.end===current.start&&previous.end-previous.start===current.end-current.start) {
      const rows=trend(current,previous);
      if(rows!==null) result.commanderTrending={previousWindow:{start:snapshot.previous.start,end:snapshot.previous.end},
        previousSample:{decks:previous.deckTotal,contributors:previous.contributorTotal},rows};
    }
  }
  return result;
}
