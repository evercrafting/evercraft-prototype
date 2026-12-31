// Route-demand state for Commander Discovery, composed with the existing #787
// public feed/detail client. The host provides actual capability admission and
// account context; no network, storage, new login or publication authority.
import {communityFeedParams,commanderConfiguration,groupCommunityDecks,createCommunityDiscoveryReader} from "./community-discovery.mjs";
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const key=id=>typeof id==="string"&&UUID.test(id)?id.toLowerCase():null;
const revision=n=>Number.isSafeInteger(n)&&n>0;
const TAG=/^[a-z0-9][a-z0-9-]{0,63}$/;
const MAX_ROWS=250;

function parentSelection(input={}){
  const identity=input.identity??"",mode=input.mode==="commander-exact"||input.mode==="exact"?"exact":"contains";
  const canonical=communityFeedParams({identity,bracket:input.bracket,strategy:input.strategy,budgetMaxCents:input.budgetMaxCents});
  const filters={identity:identity==="C"?"C":canonical.colors?.join("")??"",mode};
  if(["top","weekly","saved"].includes(input.sort))filters.sort=input.sort;
  if(input.serverColorMode===true)filters.serverColorMode=true;
  if(canonical.budgetMaxCents!=null)filters.budgetMaxCents=canonical.budgetMaxCents;
  if(input.bracket!=null)filters.bracket=input.bracket;
  if(input.strategy!=null)filters.strategy=input.strategy;
  if(["solo","pair"].includes(input.setup))filters.setup=input.setup;
  if(input.unsupportedStrategy===true)return {filters,query:String(input.query??"").trim().slice(0,160),searchStatus:"unsupported-strategy"};
  const query=String(input.query??"").trim().slice(0,160);
  let ids=null,searchStatus="current";
  function addMembership(source){
    if(!source||!["current","partial"].includes(source.status)||!Array.isArray(source.oracleIds)||source.oracleIds.length>5000)return false;
    const found=[...new Set(source.oracleIds.map(key))].sort();
    if(found.some(id=>!id))return false;
    if(ids===null)ids=found;
    else{const allowed=new Set(found);ids=ids.filter(id=>allowed.has(id));}
    if(source.status==="partial")searchStatus="partial";
    return true;
  }
  // A catalog facet is a verified released-commander membership, not a
  // deck strategy invented from the card's mechanics or a catalog page.
  const facet=input.catalogFacet;
  if(facet&&(!["creatureType","mechanic","strategy"].includes(facet.group)||typeof facet.key!=="string"||!facet.key.trim()||facet.key.length>120||!addMembership(facet)))
    return {filters,query,searchStatus:"unavailable"};
  // Literal ability searches must not be sent as a deck-title query.
  const search=input.publicSearch;
  if(query&&input.communityText===true){
    if(!input.strategySearch)filters.query=query;
  }else if(query&&(!search||search.query!==query||!addMembership(search)))return {filters,query,searchStatus:"unavailable"};
  if(ids!==null){
    filters.matchingOracleIds=ids;
    if(ids.length===1)filters.commanderId=ids[0];
  }
  return {filters,query,searchStatus};
}
const scopeKey=s=>{
  if(!s||!Number.isSafeInteger(s.generation)||s.generation<0)return null;
  if(s.state==="guest"&&s.subject===null)return JSON.stringify(["guest",s.generation]);
  if(s.state==="member"&&key(s.subject))return JSON.stringify(["member",key(s.subject),s.generation]);
  return null;
};

// A comparison describes actual quantities in the two published mainboards,
// not strategy, power, popularity, or legality inferred from card overlap.
export function comparePublishedMainboards(decks){
  const quantities=deck=>{
    const counts=new Map();
    for(const card of deck.cards)counts.set(key(card.oracleId),(counts.get(key(card.oracleId))||0)+card.quantity);
    return counts;
  };
  const [a,b]=decks.map(quantities);
  let shared=0,left=0,right=0;
  for(const id of new Set([...a.keys(),...b.keys()])){
    const x=a.get(id)||0,y=b.get(id)||0;
    shared+=Math.min(x,y);left+=Math.max(0,x-y);right+=Math.max(0,y-x);
  }
  return {shared,left,right};
}
function observedFacets(rows){
  const strategyIds=new Set(),brackets=new Set();
  for(const row of rows){
    for(const id of row.analysis?.strategyIds||[])if(typeof id==="string"&&TAG.test(id))strategyIds.add(id);
    if(Number.isInteger(row.analysis?.bracket)&&row.analysis.bracket>=1&&row.analysis.bracket<=5)brackets.add(row.analysis.bracket);
  }
  return {strategyIds:[...strategyIds].sort(),brackets:[...brackets].sort((a,b)=>a-b)};
}

export function createCommanderCommunityRoute({client,admission,currentContext,accountEvents,onChange=()=>{}}={}){
  const authority=()=>{
    try{
      const receipt=admission?.(),scope=scopeKey(currentContext?.());
      return receipt?.status==="admitted"&&typeof receipt.generation==="string"&&receipt.generation&&scope?
        JSON.stringify([receipt.generation,scope]):null;
    }catch{return null;}
  };
  const reader=createCommunityDiscoveryReader({client,admission:()=>{const generation=authority();return generation?{status:"admitted",generation}:null;}});
  let disposed=false,selection=parentSelection(),signature="",bound=null,epoch=0,controller=null,flight=null;
  let rows=[],seenCursors=new Set(),next=null,configuration=null,detail=null,comparison=null,status="unavailable",view="feed",error=null,limited=false;
  const clear=()=>{
    epoch++;
    controller?.abort();controller=null;flight=null;
    rows=[];seenCursors=new Set();next=null;detail=null;comparison=null;error=null;limited=false;
  };
  function reconcileAuthority(){
    const now=disposed?null:authority();
    if(now!==bound){clear();bound=now;configuration=null;view="feed";signature="";status=now?"idle":"unavailable";}
    return now;
  }
  const snapshot=()=>{
    reconcileAuthority();
    return {
      status,view,configuration,query:selection.query,searchStatus:selection.searchStatus,
      groups:status==="unavailable"?[]:groupCommunityDecks(rows),
      publications:status==="unavailable"?[]:rows.slice(),
      facets:observedFacets(rows),hasMore:next!==null&&!limited,limited,
      detail,comparison,error,
      // This contract carries no verified deck prices; do not filter or
      // display a guessed budget from a commander price or partial roster.
      budgetStatus:selection.filters.budgetMaxCents?"catalog-priced":"unavailable"
    };
  };
  const notify=()=>{if(!disposed)onChange(snapshot());};
  const begin=()=>{
    controller?.abort();controller=new AbortController();
    return {epoch:++epoch,authority:bound,signal:controller.signal};
  };
  const active=run=>!disposed&&!run.signal.aborted&&run.epoch===epoch&&run.authority===authority();
  function unavailable(reason){
    clear();status="unavailable";view="feed";configuration=null;signature="";error=reason;notify();
  }
  function filters(){
    if(!configuration)return selection.filters;
    return {...selection.filters,configuration,commanderId:selection.filters.commanderId||configuration.split(":")[0]};
  }
  function load(cursor=null){
    if(!reconcileAuthority()||disposed)return Promise.resolve(false);
    if(flight)return flight;
    const run=begin();status="loading";error=null;notify();
    const pending=reader.page(filters(),{signal:run.signal,cursor}).then(result=>{
      if(!active(run))return false;
      if(result.status!=="current"){unavailable("source-unavailable");return false;}
      if(result.next&&(seenCursors.has(key(result.next))||key(result.next)===key(cursor))){unavailable("invalid-continuation");return false;}
      const byId=new Map(rows.map(row=>[key(row.id),row]));
      let overflow=false;
      for(const deck of result.items){
        if(!revision(deck.revision)){unavailable("invalid-publication");return false;}
        const id=key(deck.id),prior=byId.get(id);
        if(prior&&prior.revision!==deck.revision){unavailable("publication-changed");return false;}
        if(!prior){if(byId.size<MAX_ROWS)byId.set(id,deck);else overflow=true;}
      }
      rows=[...byId.values()];
      if(cursor)seenCursors.add(key(cursor));
      next=result.next;
      limited=overflow||rows.length>=MAX_ROWS&&next!==null;
      status="current";notify();return true;
    }).catch(()=>{if(active(run))unavailable("source-unavailable");return false;})
      .finally(()=>{if(flight===pending)flight=null;});
    flight=pending;return pending;
  }
  function apply(input={}){
    const now=reconcileAuthority();
    if(disposed)return Promise.resolve(false);
    let selected;
    try{selected=parentSelection(input);}catch{unavailable("invalid-filter");return Promise.resolve(false);}
    const nextSignature=JSON.stringify(selected);
    if(now&&nextSignature===signature&&["loading","current"].includes(status)&&view==="feed"&&configuration===null)return flight||Promise.resolve(true);
    clear();selection=selected;signature=nextSignature;configuration=null;view="feed";
    if(!now){status="unavailable";notify();return Promise.resolve(false);}
    if(selected.searchStatus==="unsupported-strategy"){status="unsupported-strategy";notify();return Promise.resolve(false);}
    if(selected.searchStatus==="unavailable"){status="waiting-catalog";notify();return Promise.resolve(false);}
    if(selected.filters.matchingOracleIds?.length===0){status="current";notify();return Promise.resolve(true);}
    return load();
  }
  function openCommander(selected){
    if(!reconcileAuthority()||!groupCommunityDecks(rows).some(group=>group.configuration===selected))return Promise.resolve(false);
    clear();configuration=selected;view="feed";return load();
  }
  function back(){
    if(!reconcileAuthority()||disposed||!["current","partial"].includes(selection.searchStatus))return Promise.resolve(false);
    clear();configuration=null;view="feed";
    if(selection.filters.matchingOracleIds?.length===0){status="current";notify();return Promise.resolve(true);}
    return load();
  }
  function find(id){return rows.find(row=>key(row.id)===key(id));}
  const saving=new Set();
  async function toggleSaved(id){
    const scope=reconcileAuthority(),row=find(id),context=currentContext?.();
    if(!scope||disposed||context?.state!=="member"||!row||typeof row.viewer?.saved!=="boolean"||saving.has(id)||typeof client.react!=="function")return false;
    const enabled=!row.viewer.saved,atEpoch=epoch;
    saving.add(id);
    try{
      const receipt=await client.react({publicationId:row.id,kind:"save",enabled});
      if(disposed||scope!==authority()||epoch!==atEpoch||find(id)!==row||receipt?.enabled!==enabled)return false;
      rows=rows.map(deck=>deck===row?{...deck,viewer:{...deck.viewer,saved:enabled}}:deck);
      notify();return true;
    }catch{return false;}finally{saving.delete(id);}
  }
  async function inspect(publicationId){
    if(!reconcileAuthority()||disposed)return false;
    const row=find(publicationId);
    if(!row)return false;
    flight=null;const run=begin();view="detail";detail=null;comparison=null;status="loading";notify();
    const result=await reader.detail(row.id,{signal:run.signal,configuration:commanderConfiguration(row),expectedRevision:row.revision,filters:filters()});
    if(!active(run))return false;
    if(result.status!=="current"){unavailable("publication-changed");return false;}
    detail=result.deck;status="current";notify();return true;
  }
  async function compare(publicationIds){
    if(!reconcileAuthority()||disposed||!Array.isArray(publicationIds)||publicationIds.length!==2)return false;
    const chosen=publicationIds.map(find),config=commanderConfiguration(chosen[0]);
    if(!config||!chosen[1]||key(chosen[0].id)===key(chosen[1].id)||commanderConfiguration(chosen[1])!==config)return false;
    flight=null;const run=begin();view="comparison";detail=null;comparison=null;status="loading";notify();
    const result=await reader.compare(chosen.map(row=>row.id),{signal:run.signal,configuration:config,expectedRevisions:chosen.map(row=>row.revision),filters:filters()});
    if(!active(run))return false;
    if(result.status!=="current"){unavailable("publication-changed");return false;}
    comparison={decks:result.decks,mainboard:comparePublishedMainboards(result.decks)};status="current";notify();return true;
  }
  function returnToFeed(){
    if(!reconcileAuthority()||disposed)return false;
    if(view==="feed")return true;
    epoch++;controller?.abort();flight=null;detail=null;comparison=null;view="feed";status="current";notify();return true;
  }
  const invalidate=()=>{clear();bound=null;signature="";configuration=null;view="feed";status="unavailable";notify();};
  accountEvents?.addEventListener?.("evercraft:account-changed",invalidate);
  return Object.freeze({
    apply,openCommander,back,inspect,compare,returnToFeed,snapshot,invalidate,toggleSaved,
    more:()=>reconcileAuthority()&&view==="feed"&&next&&!limited?load(next):Promise.resolve(false),
    // The capability owner calls invalidate on withdrawal/admission change.
    // The account listener clears the current surface synchronously.
    dispose(){if(disposed)return;disposed=true;clear();bound=null;accountEvents?.removeEventListener?.("evercraft:account-changed",invalidate);}
  });
}
