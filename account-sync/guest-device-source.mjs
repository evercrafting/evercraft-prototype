// Read only the exact persisted legacy device library, not the live mutable
// shell's h.decks. Account projections must never be serialized to this key.
// The reader is used only after an explicit consent-screen action.
const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const validId=x=>typeof x==='string'&&x.length>0&&x.length<=200&&!Object.hasOwn(Object.prototype,x);
const error=()=>Error('Saved device decks could not be read safely');
export function createGuestDeviceSource({storage,decodeLibrary=x=>x}){
  function read(){
    const raw=storage.getItem('ec5');
    if(raw===null)return {decks:{},pins:[],cardDB:{}};
    const library=JSON.parse(raw);
    if(!record(library))throw error();
    const decoded=decodeLibrary(library);
    if(!record(decoded)||decoded.decks!=null&&!record(decoded.decks)||
      decoded.pins!=null&&(!Array.isArray(decoded.pins)||!decoded.pins.every(validId))||
      decoded.cardDB!=null&&!record(decoded.cardDB))throw error();
    return {decks:decoded.decks??{},pins:decoded.pins??[],cardDB:decoded.cardDB??{}};
  }
  function eligible(id,deck){
    return validId(id)&&record(deck)&&deck.id===id&&deck.kind!=='showcase'&&
      typeof deck.name==='string'&&deck.name.trim()&&record(deck.cards);
  }
  function list(){
    const {decks}=read();
    return Object.entries(decks).filter(([id,deck])=>eligible(id,deck))
      .map(([id,deck])=>({id,name:deck.name,kind:deck.kind??null}));
  }
  function completeSelection(ids){
    const {decks}=read(),entries=Object.entries(decks);
    return Array.isArray(ids)&&ids.length>0&&ids.length===entries.length&&new Set(ids).size===ids.length&&
      entries.every(([id,deck])=>eligible(id,deck)&&ids.includes(id));
  }
  function readGuestDeck(id){
    if(!validId(id))throw error();
    const {decks,pins,cardDB}=read();
    const deck=Object.hasOwn(decks,id)?decks[id]:null;
    if(!eligible(id,deck))throw error();
    // The guest controller and resolver receive only the requested source
    // and the public catalog cache, never the legacy profile/share/settings.
    const catalog=Object.fromEntries(Object.keys(deck.cards).filter(key=>validId(key)&&Object.hasOwn(cardDB,key))
      .map(key=>[key,structuredClone(cardDB[key])]));
    return {deck:structuredClone(deck),pinned:pins.includes(id),cardDB:catalog};
  }
  return {list,readGuestDeck,completeSelection};
}
