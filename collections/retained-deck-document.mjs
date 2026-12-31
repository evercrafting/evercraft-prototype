// Native main-deck projection, read only. The actual classic renderer owns
// the document lifetime. No canonical cloud deck, adoption, storage or write.
const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const finish=x=>["nonfoil","foil","etched"].includes(x);
const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const text=(x,max)=>typeof x==="string"&&x.trim()&&x.length<=max?x:null;
const invalid=()=>Object.assign(Error("Retained deck cannot be verified"),{code:"collection-deck-changed"});
export function projectRetainedMainDeck(deck,readCard){
 if(!record(deck?.cards)||!record(deck?.pr)||typeof readCard!=="function"||
    deck.unresolved!=null&&(!Array.isArray(deck.unresolved)||deck.unresolved.length))throw invalid();
 const entries=Object.entries(deck.cards);
 if(entries.length>500)throw invalid();
 const rows=[];
 for(const [slug,qty] of entries){
  if(!Number.isSafeInteger(qty)||qty<0||qty>999999999)throw invalid();
  if(!qty)continue;
  const publicCard=readCard(slug),card=publicCard?.s===slug&&text(publicCard.n,300)?publicCard:null;
  const hasSelection=Object.hasOwn(deck.pr,slug),selected=hasSelection?deck.pr[slug]:null;
  // Explicit selection is authoritative; never substitute a default print
  // or finish when the saved selection is partial, malformed or unresolved.
  const source=hasSelection?(record(selected)?selected:null):card;
  const chosen=hasSelection?source?.id:source?.sid;
  const printing=card&&uuid(chosen)?chosen.toLowerCase():null;
  const selectedFinish=hasSelection?source?.finish:source?.fin?.[0];
  const set=source?.set,collector=source?.cn??source?.collector_number;
  rows.push(Object.freeze({board:"main",qty,name:card?.n??"Unverified card",
    printing_id:printing,oracleHint:uuid(card?.oid)?card.oid.toLowerCase():null,finish:finish(selectedFinish)?selectedFinish:null,
    set_code:typeof set==="string"&&set.length<=16&&set.trim()?set.toLowerCase():null,
    collector_number:typeof collector==="string"&&collector.length<=64&&collector.trim()?collector:
      Number.isSafeInteger(collector)&&collector>=0?String(collector):null}));
 }
 return Object.freeze(rows);
}
// This is a fixed visible renderer document. It cannot be repointed at
// another local deck, even a deck with the same name or same row contents.
// The actual renderer retires it synchronously before an edit or route swap.
export function createRetainedDeckDocument({readDeck,readCard,isVisible}={}){
 if([readDeck,readCard,isVisible].some(x=>typeof x!=="function"))throw invalid();
 const original=readDeck();
 if(!original||!isVisible())throw invalid();
 const documentToken=Object.freeze({});
 let closed=false,signature=null;
 function currentRows(){
  if(closed||!isVisible()||readDeck()!==original)return null;
  try{return projectRetainedMainDeck(original,readCard);}catch{return null;}
 }
 return Object.freeze({
  readCurrentDeck(){
   const rows=currentRows();if(!rows)return null;
   signature=JSON.stringify(rows);
   return Object.freeze({documentToken,rows});
  },
  isCurrentDeck(token){
   if(token!==documentToken||signature===null)return false;
   const rows=currentRows();
   return rows!==null&&JSON.stringify(rows)===signature;
  },
  isVisible(){return !closed&&isVisible()&&readDeck()===original;},
  isProjectionCurrent(){if(signature===null)return true;const rows=currentRows();return rows!==null&&JSON.stringify(rows)===signature;},
  close(){closed=true;signature=null;}
 });
}
