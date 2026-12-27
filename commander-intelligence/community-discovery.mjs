// Discovery projection over the existing #787 Community Decks client only.
// No transport, local account access, persistence, publication or analytics.
// The host must supply a verified admission generation; an unavailable source
// produces null, never private fixture data or an invented "zero decks".
const WUBRG="WUBRG";
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validId=x=>typeof x==="string"&&UUID.test(x);
const normalizeIdentity=colors=>{
  if(colors==="C")return [];
  if(typeof colors==="string"&&colors!==""&&/^[WUBRG]+$/.test(colors))colors=[...colors];
  if(!Array.isArray(colors)||new Set(colors).size!==colors.length||!colors.every(c=>WUBRG.includes(c)&&c.length===1))return null;
  return [...WUBRG].filter(c=>colors.includes(c));
};
export function matchesCommunityIdentity(actual,selected,mode="contains"){
  const found=normalizeIdentity(actual);
  if(!found)return false;
  if(selected===""||selected==null)return true;
  const requested=normalizeIdentity(selected);
  if(!requested)return false;
  if(!requested.length)return !found.length;
  return requested.every(c=>found.includes(c))&&(mode!=="exact"||requested.length===found.length);
}
export function commanderConfiguration(deck){
  const ids=deck?.commanders?.map(c=>c.oracleId);
  if(!Array.isArray(ids)||ids.length<1||ids.length>2||!ids.every(validId)||new Set(ids.map(id=>id.toLowerCase())).size!==ids.length)return null;
  return ids.map(id=>id.toLowerCase()).sort().join(":");
}
// Feed endpoint #197 uses contains for WUBRG and exact empty array for
// colorless. Exact nonempty filters are guarded again on the public response.
export function communityFeedParams({identity="",commanderId,bracket,strategy,cursor}={}){
  const params={sort:"newest"};
  if(identity){const colors=normalizeIdentity(identity);if(!colors)throw TypeError("Invalid identity");params.colors=colors;}
  if(commanderId!=null){if(!validId(commanderId))throw TypeError("Invalid commander");params.commanderId=commanderId;}
  if(bracket!=null){if(!Number.isInteger(bracket)||bracket<1||bracket>5)throw TypeError("Invalid bracket");params.bracket=bracket;}
  if(strategy!=null){if(typeof strategy!=="string"||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(strategy))throw TypeError("Invalid strategy");params.strategy=strategy;}
  if(cursor!=null){if(!validId(cursor))throw TypeError("Invalid cursor");params.cursor=cursor;}
  return params;
}
export function filterCommunityPage(items,{identity="",mode="contains",configuration,commanderId,matchingOracleIds,bracket,strategy}={}){
  const ids=matchingOracleIds==null?null:new Set(matchingOracleIds);
  const seen=new Set();
  return items.filter(deck=>{
    const key=commanderConfiguration(deck);
    if(!validId(deck?.id)||seen.has(deck.id)||!key||!matchesCommunityIdentity(deck.colorIdentity,identity,mode))return false;
    if(configuration&&key!==configuration)return false;
    if(commanderId&&!deck.commanders.some(c=>c.oracleId===commanderId))return false;
    if(ids&&!deck.commanders.some(c=>ids.has(c.oracleId)))return false;
    if(bracket!=null&&deck.analysis?.bracket!==bracket)return false;
    if(strategy&&!deck.analysis?.strategyIds?.includes(strategy))return false;
    seen.add(deck.id);return true;
  });
}
export function groupCommunityDecks(items){
  const groups=new Map();
  for(const deck of items){
    const key=commanderConfiguration(deck);
    if(!key)continue;
    if(!groups.has(key))groups.set(key,{configuration:key,commanders:deck.commanders,publications:[]});
    const group=groups.get(key);
    if(!group.publications.some(row=>row.id===deck.id))group.publications.push(deck);
  }
  // Order is the admitted feed's order. These are loaded publications,
  // not a popularity sample, rank, activity metric or total.
  return [...groups.values()];
}
export function createCommunityDiscoveryReader({client,admission}={}){
  const current=()=>{try{const receipt=admission?.();return receipt?.status==="admitted"&&typeof receipt.generation==="string"&&receipt.generation.length>0?receipt.generation:null;}catch{return null;}};
  const available=(generation,signal)=>generation!==null&&!signal?.aborted&&generation===current();
  async function page(filters={}, {signal,cursor=null}={}){
    const generation=current();
    if(!client||!available(generation,signal))return {status:"unavailable",items:null,next:null};
    const params=communityFeedParams({...filters,cursor});
    try{
      const result=await client.feed(params,{signal});
      if(!available(generation,signal))return {status:"unavailable",items:null,next:null};
      // #787 validates public projections; never accept account cache or an
      // alternate fallback here. Only return the requested public page.
      if(!Array.isArray(result?.items)||result.items.length>50||result.next!==null&&!validId(result.next)||result.next===cursor&&cursor!==null)throw Error("Invalid publication page");
      return {status:"current",items:filterCommunityPage(result.items,filters),next:result.next};
    }catch{return {status:"unavailable",items:null,next:null};}
  }
  async function compare(publicationIds,{signal,configuration}={}){
    const generation=current();
    if(!client||!available(generation,signal)||!Array.isArray(publicationIds)||publicationIds.length!==2||new Set(publicationIds).size!==2||!publicationIds.every(validId))return {status:"unavailable",decks:null};
    try{
      const decks=await Promise.all(publicationIds.map(id=>client.detail(id,{signal})));
      if(!available(generation,signal)||decks.some((deck,i)=>deck.id!==publicationIds[i]||!Array.isArray(deck.cards)||commanderConfiguration(deck)!==configuration||[...deck.commanders,...deck.cards].reduce((n,c)=>n+c.quantity,0)!==100))return {status:"unavailable",decks:null};
      return {status:"current",decks};
    }catch{return {status:"unavailable",decks:null};}
  }
  return Object.freeze({page,compare});
}
