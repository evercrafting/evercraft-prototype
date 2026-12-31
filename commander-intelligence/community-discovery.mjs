// Discovery projection over the existing #787 Community Decks client only.
// No transport, local account access, persistence, publication or analytics.
// The host must supply a verified admission generation; an unavailable source
// produces null, never private fixture data or an invented "zero decks".
const WUBRG="WUBRG";
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validId=x=>typeof x==="string"&&UUID.test(x);
const idKey=x=>validId(x)?x.toLowerCase():null;
const normalizeIdentity=colors=>{
  if(colors==="C")return [];
  if(typeof colors==="string"&&colors!==""&&/^[WUBRG]+$/.test(colors))colors=[...colors];
  if(!Array.isArray(colors)||new Set(colors).size!==colors.length||!colors.every(c=>typeof c==="string"&&c.length===1&&WUBRG.includes(c)))return null;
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
  const ids=Array.isArray(deck?.commanders)?deck.commanders.map(c=>c?.oracleId):null;
  if(!Array.isArray(ids)||ids.length<1||ids.length>2||!ids.every(validId)||new Set(ids.map(id=>id.toLowerCase())).size!==ids.length)return null;
  return ids.map(id=>id.toLowerCase()).sort().join(":");
}
// Feed endpoint #197 uses contains for WUBRG and exact empty array for
// colorless. Exact nonempty filters are guarded again on the public response.
export function communityFeedParams({identity="",commanderId,bracket,strategy,cursor,budgetMaxCents,sort="newest",query,mode="contains",serverColorMode=false}={}){
  if(!["newest","top",...(serverColorMode?["weekly","saved"]:[])].includes(sort))throw TypeError("Invalid sort");
  const params={sort};
  if(query!=null){if(typeof query!=="string"||!query.trim()||query.length>160||/[\x00-\x1f\x7f]/.test(query))throw TypeError("Invalid search");params.query=query.trim();}
  if(identity){const colors=normalizeIdentity(identity);if(!colors)throw TypeError("Invalid identity");params.colors=colors;if(serverColorMode)params.colorMode=mode==="exact"?"exact":"contains";}
  if(commanderId!=null){if(!validId(commanderId))throw TypeError("Invalid commander");params.commanderId=commanderId;}
  if(bracket!=null){if(!Number.isInteger(bracket)||bracket<1||bracket>5)throw TypeError("Invalid bracket");params.bracket=bracket;}
  if(strategy!=null){if(typeof strategy!=="string"||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(strategy))throw TypeError("Invalid strategy");params.strategy=strategy;}
  if(budgetMaxCents!=null){if(!Number.isSafeInteger(budgetMaxCents)||budgetMaxCents<1||budgetMaxCents>100000000)throw TypeError("Invalid budget");params.budgetMaxCents=budgetMaxCents;}
  if(cursor!=null){if(!validId(cursor))throw TypeError("Invalid cursor");params.cursor=cursor;}
  return params;
}
export function filterCommunityPage(items,{identity="",mode="contains",configuration,commanderId,matchingOracleIds,bracket,strategy,setup,budgetMaxCents}={}){
  const ids=matchingOracleIds==null?null:new Set([...matchingOracleIds].map(idKey).filter(Boolean));
  const seen=new Set();
  return items.filter(deck=>{
    const key=commanderConfiguration(deck);
    if(!validId(deck?.id)||seen.has(idKey(deck.id))||!key||!matchesCommunityIdentity(deck.colorIdentity,identity,mode))return false;
    if(configuration&&key!==configuration)return false;
    if(setup==="solo"&&deck.commanders.length!==1||setup==="pair"&&deck.commanders.length!==2)return false;
    if(commanderId&&!deck.commanders.some(c=>idKey(c.oracleId)===idKey(commanderId)))return false;
    if(ids&&!deck.commanders.some(c=>ids.has(idKey(c.oracleId))))return false;
    if(budgetMaxCents!=null&&(!Number.isSafeInteger(deck.budget?.cents)||deck.budget.cents<1||deck.budget.cents>budgetMaxCents))return false;
    if(bracket!=null&&deck.analysis?.bracket!==bracket)return false;
    if(strategy&&!deck.analysis?.strategyIds?.includes(strategy))return false;
    seen.add(idKey(deck.id));return true;
  });
}
export function groupCommunityDecks(items){
  const groups=new Map();
  for(const deck of items){
    const key=commanderConfiguration(deck);
    if(!key)continue;
    if(!groups.has(key))groups.set(key,{configuration:key,commanders:deck.commanders,publications:[]});
    const group=groups.get(key);
    if(validId(deck?.id)&&!group.publications.some(row=>idKey(row.id)===idKey(deck.id)))group.publications.push(deck);
  }
  // Order is the admitted feed's order. These are loaded publications,
  // not a popularity sample, rank, activity metric or total.
  return [...groups.values()];
}
export function completePublicDeck(deck){
    if(!commanderConfiguration(deck)||!Array.isArray(deck.cards)||deck.cards.length>99)return false;
    if(!deck.commanders.every(c=>c.quantity===1))return false;
    return [...deck.commanders,...deck.cards].every(c=>c&&validId(c.oracleId)&&validId(c.printingId)&&Number.isSafeInteger(c.quantity)&&c.quantity>0&&c.quantity<=100&&["nonfoil","foil","etched"].includes(c.finish))&&
      [...deck.commanders,...deck.cards].reduce((n,c)=>n+c.quantity,0)===100;
}
// One complete selected public revision, using only current, exact paper USD
// quotes from the existing host pricing cache. No partial total or estimate.
export function publicDeckBudget(deck,readQuote,{refresh=false}={}){
  if(!completePublicDeck(deck)||typeof readQuote!=="function")return {status:"unavailable",cents:null,priced:0};
  let cents=0,priced=0,pending=false;
  const cache=new Map();
  for(const row of [...deck.commanders,...deck.cards]){
    const ref={printingId:idKey(row.printingId),oracleId:idKey(row.oracleId),finish:row.finish};
    const key=JSON.stringify(ref);
    if(!cache.has(key)){
      let quote=null;
      try{quote=readQuote(ref,{refresh});}catch{}
      cache.set(key,quote);
    }
    const quote=cache.get(key);
    if(quote?.printingId!==ref.printingId||quote?.oracleId!==ref.oracleId||quote?.finish!==ref.finish)continue;
    if(quote.status==="pending"){pending=true;continue;}
    if(quote.status!=="current"||quote.currency!=="USD"||!Number.isSafeInteger(quote.cents)||quote.cents<=0)continue;
    const cost=quote.cents*row.quantity;
    if(!Number.isSafeInteger(cost)||!Number.isSafeInteger(cents+cost))return {status:"unavailable",cents:null,priced:0};
    cents+=cost;priced+=row.quantity;
  }
  return priced===100?{status:"current",cents,priced}:{status:pending?"pending":"unavailable",cents:null,priced};
}
export function createCommunityDiscoveryReader({client,admission}={}){
  const current=()=>{try{const receipt=admission?.();return receipt?.status==="admitted"&&typeof receipt.generation==="string"&&receipt.generation.length>0?receipt.generation:null;}catch{return null;}};
  const available=(generation,signal)=>generation!==null&&!signal?.aborted&&generation===current();
  async function page(filters={}, {signal,cursor=null}={}){
    const generation=current();
    if(!client||!available(generation,signal))return {status:"unavailable",items:null,next:null};
    try{
      const params=communityFeedParams({...filters,cursor});
      const result=await client.feed(params,{signal});
      if(!available(generation,signal))return {status:"unavailable",items:null,next:null};
      // #787 validates public projections; never accept account cache or an
      // alternate fallback here. Only return the requested public page.
      if(!Array.isArray(result?.items)||result.items.length>50||result.next!==null&&!validId(result.next)||result.next===cursor&&cursor!==null)throw Error("Invalid publication page");
      return {status:"current",items:filterCommunityPage(result.items,filters),next:result.next};
    }catch{return {status:"unavailable",items:null,next:null};}
  }
  async function detail(publicationId,{signal,configuration,expectedRevision,filters={}}={}){
    const generation=current();
    if(!client||!available(generation,signal)||!validId(publicationId))return {status:"unavailable",deck:null};
    try{
      const deck=await client.detail(publicationId,{signal});
      if(!available(generation,signal)||idKey(deck?.id)!==idKey(publicationId)||!completePublicDeck(deck)||
         configuration&&commanderConfiguration(deck)!==configuration||
         expectedRevision!=null&&deck.revision!==expectedRevision||
         !filterCommunityPage([deck],{...filters,budgetMaxCents:null}).length)return {status:"unavailable",deck:null};
      return {status:"current",deck};
    }catch{return {status:"unavailable",deck:null};}
  }
  async function compare(publicationIds,{signal,configuration,expectedRevisions,filters}={}){
    const generation=current();
    if(!client||!available(generation,signal)||!configuration||!Array.isArray(publicationIds)||publicationIds.length!==2||!publicationIds.every(validId)||new Set(publicationIds.map(idKey)).size!==2)return {status:"unavailable",decks:null};
    const reads=await Promise.all(publicationIds.map((id,i)=>detail(id,{signal,configuration,expectedRevision:expectedRevisions?.[i],filters})));
    if(!available(generation,signal)||reads.some(r=>r.status!=="current"))return {status:"unavailable",decks:null};
    return {status:"current",decks:reads.map(r=>r.deck)};
  }
  return Object.freeze({page,detail,compare});
}
