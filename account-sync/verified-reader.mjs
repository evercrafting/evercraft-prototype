// Use the existing installed account action client (verified renewal and
// session fencing), not a second sign-in, token store or network endpoint.
// A broker receipt identifies its actual verified actor, even for an empty
// or unavailable deck. No account identifier is accepted in request params.
import {contentFromAccountSnapshot} from './canonical-codec.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const exact=(v,keys)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const unavailable=()=>Error('Verified account deck data unavailable');
export function createVerifiedDeckReader({enabled=false,action,currentScope}){
  function capture(){
    const scope=currentScope();
    if(enabled!==true||!uuid(scope?.subject)||!Number.isSafeInteger(scope.generation)||scope.generation<0)throw unavailable();
    return {subject:scope.subject,generation:scope.generation};
  }
  function fence(scope){if(!same(scope,currentScope()))throw unavailable();}
  async function request(scope,name,params){
    fence(scope);
    const result=await action(name,params);
    fence(scope);
    // Scope is proven by the actual broker actor, not by the local app's
    // possibly stale profile or a caller-selected owner ID.
    if(!exact(result,['subject','data'])||result.subject!==scope.subject)throw unavailable();
    return result.data;
  }
  async function listPage(after=null){
    if(after!==null&&!uuid(after))throw unavailable();
    const scope=capture();
    const page=await request(scope,'accountDecks.list',after===null?{}:{after});
    if(!exact(page,['decks','next'])||!Array.isArray(page.decks)||page.decks.length>50||
      !page.decks.every((d,i)=>exact(d,['id','name','updated_at'])&&uuid(d.id)&&typeof d.name==='string'&&date(d.updated_at)&&
        (after===null||d.id>after)&&(!i||d.id>page.decks[i-1].id))||
      (page.next!==null&&(page.decks.length!==50||page.next!==page.decks.at(-1).id)))throw unavailable();
    fence(scope);
    return {subject:scope.subject,generation:scope.generation,decks:structuredClone(page.decks),next:page.next};
  }
  async function readDeck(deckId){
    if(!uuid(deckId))throw unavailable();
    const scope=capture();
    const snapshot=await request(scope,'accountDecks.read',{deckId});
    if(snapshot!==null){
      // Validate the whole canonical payload before making any data visible.
      contentFromAccountSnapshot(snapshot,deckId);
      if(!date(snapshot.deck.updated_at)||!date(snapshot.deck.created_at)||
        typeof snapshot.deck.visibility!=='string'||typeof snapshot.deck.friends!=='boolean'||typeof snapshot.deck.discover!=='boolean')throw unavailable();
    }
    fence(scope);
    // null means unavailable, NOT permission to delete a device copy. Actual
    // tombstones remain a separate explicit, revision-aware protocol.
    return {subject:scope.subject,generation:scope.generation,deckId,snapshot:structuredClone(snapshot)};
  }
  return {listPage,readDeck};
}
