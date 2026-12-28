// Presentation-only projection over the admitted public Commander Intelligence
// snapshot. No fetches, timers, deck access, popularity heuristics or art guesses.
export const FACET_GROUPS=Object.freeze([
  Object.freeze({key:"creatureType",label:"Creature types",field:"creatureTypes"}),
  Object.freeze({key:"mechanic",label:"Mechanics & support",field:"mechanics",support:"mechanicSupport"}),
  Object.freeze({key:"strategy",label:"Strategies",field:"strategies"})
]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const collator=new Intl.Collator("en",{sensitivity:"base"});
const sortName=(a,b)=>collator.compare(a,b)||(a<b?-1:a>b?1:0);
const fold=x=>String(x??"").normalize("NFKD").replace(/\p{M}/gu,"").toLocaleLowerCase("en");
const cleanPage=(value,fallback,max)=>Number.isSafeInteger(value)&&value>0?Math.min(max,value):fallback;
function snapshotState(snapshot){
  const source=snapshot?.schema===1?snapshot.sources?.catalog:null;
  if(!source||!["current","stale"].includes(source.status)||!["complete","partial"].includes(source.coverage)||
      typeof source.revision!=="string"||!/^\d{14}$/.test(source.revision)||
      !Array.isArray(snapshot.rows)||!snapshot.index) return {status:"unavailable",asOf:null,complete:false};
  if(typeof source.asOf!=="string"||!Number.isFinite(Date.parse(source.asOf)))
    return {status:"unavailable",asOf:null,complete:false};
  return {status:source.status,asOf:source.asOf,complete:source.coverage==="complete"};
}
function releaseState(snapshot){
  const source=snapshot?.sources?.releases;
  if(!source||!["current","stale"].includes(source.status)||typeof source.asOf!=="string"||!Number.isFinite(Date.parse(source.asOf)))
    return {status:"unavailable",asOf:null};
  return {status:source.status,asOf:source.asOf};
}
function readRows(snapshot){
  const rows=new Map(),duplicates=new Set();
  for(const row of snapshot.rows){
    if(!row||typeof row.oracleId!=="string"||!uuid.test(row.oracleId)||
        typeof row.name!=="string"||!row.name.trim()||!["solo","optional-pair","pair","preview"].includes(row.eligibility))continue;
    const id=row.oracleId.toLowerCase();
    if(rows.has(id)){duplicates.add(id);continue;}
    rows.set(id,row);
  }
  for(const id of duplicates)rows.delete(id);
  return rows;
}
function groupEntries(snapshot,group,rows,previewsAvailable){
  // Printed keywords and independently verified mechanic support are included
  // under the explicitly labelled union. Check each membership against its
  // corresponding row evidence; neither lane can certify the other.
  const lanes=[{index:snapshot.index[group.key],matches:(row,label)=>Array.isArray(row[group.field])&&row[group.field].includes(label)}];
  if(group.support)lanes.push({index:snapshot.index[group.support],matches:(row,label)=>snapshot.mechanicEvidenceVersion===1&&
    Array.isArray(row.mechanicEvidence)&&row.mechanicEvidence.some(e=>e?.mechanic===label&&typeof e.id==="string"&&e.id.trim()&&
      typeof e.clause==="string"&&e.clause.trim()&&Number.isSafeInteger(e.index)&&e.index>=0&&(e.face===null||typeof e.face==="string"))});
  const byLabel=new Map();
  for(const lane of lanes){
    if(!lane.index||typeof lane.index!=="object"||Array.isArray(lane.index))continue;
    for(const [label,ids] of Object.entries(lane.index)){
      if(typeof label!=="string"||!label.trim()||label.length>120||!Array.isArray(ids))continue;
      for(const raw of ids){
        if(typeof raw!=="string"||!uuid.test(raw))continue;
        const id=raw.toLowerCase(),row=rows.get(id);
        if(!row||!lane.matches(row,label)||row.eligibility==="preview"&&!previewsAvailable)continue;
        if(!byLabel.has(label))byLabel.set(label,new Map());
        byLabel.get(label).set(id,row);
      }
    }
  }
  const entries=[];
  for(const [label,members] of byLabel){
    const released=[],upcoming=[];
    for(const [id,row] of members)(row.eligibility==="preview"?upcoming:released).push({id,name:row.name});
    released.sort((a,b)=>sortName(a.name,b.name)||sortName(a.id,b.id));
    upcoming.sort((a,b)=>sortName(a.name,b.name)||sortName(a.id,b.id));
    entries.push({key:label,label,released,upcoming});
  }
  return entries.sort((a,b)=>sortName(a.label,b.label));
}
// One compact explorer; alphabetical category order, never implied popularity.
export function createFacetExplorer(snapshot,{isCurrent,clock=Date.now}={}){
  const state=snapshotState(snapshot),available=state.status!=="unavailable";
  const releases=releaseState(snapshot);
  const rows=available?readRows(snapshot):new Map();
  const groups=FACET_GROUPS.map(group=>({...group,entries:available?groupEntries(snapshot,group,rows,releases.status!=="unavailable"):[]}));
  function browse({group="creatureType",search="",page=1,pageSize=32}={}){
    const selected=groups.find(x=>x.key===group)||groups[0],query=fold(String(search).trim().slice(0,120));
    const size=cleanPage(pageSize,32,48),matches=selected.entries.filter(x=>fold(x.label).includes(query));
    const pages=Math.max(1,Math.ceil(matches.length/size)),current=cleanPage(page,1,pages);
    return {...state,releases,group:selected.key,groups:groups.map(x=>({key:x.key,label:x.label,count:x.entries.length})),
      total:matches.length,page:current,pages,
      entries:matches.slice((current-1)*size,current*size).map(({key,label,released,upcoming})=>({key,label,commanderCount:released.length,previewCount:upcoming.length}))};
  }
  function select({group,key,preview=false,page=1,pageSize=24}={}){
    const selected=groups.find(x=>x.key===group)?.entries.find(x=>x.key===key);
    if(!available||!selected)return {...state,releases,selection:null,total:0,page:1,pages:1,oracleIds:[],query:null};
    const rows=preview===true?selected.upcoming:selected.released;
    const size=cleanPage(pageSize,24,24),pages=Math.max(1,Math.ceil(rows.length/size)),current=cleanPage(page,1,pages);
    const oracleIds=rows.slice((current-1)*size,current*size).map(x=>x.id);
    // Exact, bounded Oracle identifiers only. Existing catalog search resolves
    // real printings; this module never guesses a print ID or a card image.
    return {...state,releases,selection:{group,key: selected.key,label:selected.label,preview:preview===true},
      total:rows.length,page:current,pages,oracleIds,
      // Confirmed previews come from the release feed, not a query restricted to legal commanders.
      query:preview!==true&&oracleIds.length?"("+oracleIds.map(id=>"oracleid:"+id).join(" or ")+")":null};
  }
  // Publication membership is independent of the currently visible 24-card
  // catalog page. Reuse the exact existing index, exclude previews, and
  // explicitly disclose incomplete or stale catalog coverage.
  const communityCache=new Map();
  function communityMembership({group,key,preview=false}={}){
    const missing={status:"unavailable",oracleIds:[]};
    if(!available||preview||typeof isCurrent==="function"&&!isCurrent())return missing;
    const entry=groups.find(x=>x.key===group)?.entries.find(x=>x.key===key);
    if(!entry)return missing;
    const cacheKey=JSON.stringify([group,key]);
    if(!communityCache.has(cacheKey)){
      const oracleIds=Object.freeze(entry.released.slice(0,5000).map(row=>row.id));
      communityCache.set(cacheKey,Object.freeze({status:state.status==="current"&&state.complete&&entry.released.length===oracleIds.length?"current":"partial",oracleIds}));
      if(communityCache.size>8)communityCache.delete(communityCache.keys().next().value);
    }
    return communityCache.get(cacheKey);
  }
  // Delegate to the same public intelligence model; do not add a second proof engine.
  function ownComboCandidates(oracleId){
    if(typeof snapshot?.ownComboCandidates!=="function")return {status:"unavailable",reason:"combo-contract-unavailable",candidates:null};
    return snapshot.ownComboCandidates(oracleId,{isCurrent,clock});
  }
  return Object.freeze({browse,select,communityMembership,ownComboCandidates});
}
