// Native/installed deck editor boundary. This is deliberately not a second
// guest library or a localStorage adapter. The shell may publish these views
// only while the same verified subject and generation remains current.
import {contentFromNativeDeck,projectCanonicalContent,validateCanonicalContent,canonicalContentEqual} from './canonical-codec.mjs';
import {openAccountOutbox} from './outbox.mjs';
import {openAccountPreferenceStore} from './preference-sync.mjs';
import {openAccountProfileStore} from './profile-sync.mjs';
import {createAccountSyncLifecycle,bindAccountSyncLifecycle} from './lifecycle.mjs';

const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const copy=structuredClone;
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const editable=new Set(['cached','cached-unavailable','queued','synced-awaiting-read']);
const hidden=new Set(['deleted','delete-pending']);
const error=()=>Error('Account library changed; reopen the current account');
function exactRow(row,verified){
  // A resolver may never substitute a random printing, finish or card name
  // for a selected canonical identity. Missing catalog data is recoverable
  // but not editable; the canonical copy remains intact.
  if(!verified||typeof verified.slug!=='string'||verified.name!==row.name||
    row.printing_id!==null&&verified.printingId!==row.printing_id||
    row.set_code!==null&&verified.setCode!==row.set_code||
    row.collector_number!==null&&verified.collectorNumber!==row.collector_number||
    row.finish!==null&&verified.finish!==row.finish)throw Error('Exact card printing unavailable');
  return verified.slug;
}
// Ownership coverage needs only canonical card identity/quantity, never
// deck notes, roles, archived history, profile or account credentials.
const coverage=(content,deckId,revision)=>({deck:{id:deckId},revision,cards:content.cards.map(
  ({deck_id,board,name,qty,printing_id,set_code,collector_number,finish})=>
    ({deck_id,board,name,qty,printing_id,set_code,collector_number,finish}))});
const canonicalRevision=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export function createShellLibrary({lifecycle,resolveRow,prefetchRows,resolveCard,prepareDeck,creationVisibilityEnabled=false,newId=()=>crypto.randomUUID()}){
  const handles=new WeakMap(),undoHandles=new WeakMap();
  function capture(){const s=lifecycle.currentScope();if(!s)throw error();return {...s};}
  function fence(s){if(!same(s,lifecycle.currentScope()))throw error();}
  function inspect(s,row){fence(s);if(!same(s,row)||!uuid(row.deckId))throw error();}
  async function project(s,row){
    inspect(s,row);
    if(!row.content||hidden.has(row.state)||row.state==='recovering'||row.state==='refresh-needed')
      return {deckId:row.deckId,state:row.state,summary:copy(row.summary),...(row.recovery?{recovery:copy(row.recovery)}:{}),projection:null,editable:false};
    let projection=null;
    try{
      const content=validateCanonicalContent(row.content,row.deckId),keys=new Map(),publicCards=new Map();
      const mainCards=content.cards.filter(c=>c.board==='main');
      if(typeof prefetchRows==='function'&&mainCards.length){await prefetchRows(mainCards);fence(s);}
      for(const card of mainCards){
        fence(s);
        const result=await resolveRow(copy(card));fence(s);
        const slug=exactRow(card,result);keys.set(card.name,slug);
        if(result.card){if(result.card.s!==slug||result.card.n!==card.name)throw Error('Invalid public card metadata');publicCards.set(slug,copy(result.card));}
      }
      projection=projectCanonicalContent(content,row.deckId,card=>keys.get(card.name),{revision:row.revision});
      projection.publicCards=Object.fromEntries(publicCards);
    }catch{
      fence(s);
      return {deckId:row.deckId,state:row.state==='conflict'?'conflict':'catalog-unavailable',sourceState:row.state,
        summary:copy(row.summary),projection:null,editable:false};
    }
    fence(s);
    const {content,...visible}=projection;
    return {deckId:row.deckId,state:row.state,summary:copy(row.summary),projection:visible,editable:editable.has(row.state),
      ...(row.state==='cached'&&canonicalRevision(row.revision)?{canonicalDeck:coverage(content,row.deckId,row.revision)}:{})};
  }
  // The scoped object is a short-lived rendering result, never guest data.
  // isCurrent must also be used by the caller immediately before DOM publish.
  async function snapshot(){
    const s=capture(),result=await lifecycle.listCached();fence(s);
    if(!same(s,result))throw error();
    if(typeof prefetchRows==='function'){
      const allMain=[];
      for(const row of result.decks){
        if(!row.content||hidden.has(row.state)||row.state==='recovering'||row.state==='refresh-needed')continue;
        if(Array.isArray(row.content.cards))for(const card of row.content.cards)if(card?.board==='main')allMain.push(copy(card));
      }
      if(allMain.length){await prefetchRows(allMain);fence(s);}
    }
    const entries=[];
    for(const row of result.decks){const entry=await project(s,row);fence(s);entries.push(entry);}
    return {...s,entries};
  }
  // Explicit manual download of the current cached account library. Export
  // complete canonical rows, not credentials, owner IDs, outbox or raw storage.
  // Partial/unknown/conflicting data must not pass as a complete device copy.
  async function exportCachedDecks(){
    const s=capture(),result=await lifecycle.listCached();fence(s);
    if(!same(s,result))throw error();
    const decks=[],entries=[];
    for(const row of result.decks){
      inspect(s,row);
      if(row.state==='deleted')continue;
      if(!editable.has(row.state)||!row.content)throw Error('Review unresolved account decks before downloading a complete cached copy');
      const entry=await project(s,row);fence(s);
      if(!entry.editable||!entry.projection)throw Error("Exact cached card data unavailable");
      entries.push(entry);
      decks.push({deckId:row.deckId,state:row.state,revision:row.revision??null,
        content:validateCanonicalContent(row.content,row.deckId)});
    }
    fence(s);return {subject:s.subject,generation:s.generation,decks:copy(decks),entries};
  }
  async function readCanonicalDeck(deckId,{signal}={}){
    const s=capture();
    if(signal?.aborted||!uuid(deckId))return null;
    const row=await lifecycle.getCached(deckId);inspect(s,row);
    if(signal?.aborted||row.state!=='cached'||!canonicalRevision(row.revision)||!row.content)return null;
    return {...s,...coverage(validateCanonicalContent(row.content,deckId),deckId,row.revision)};
  }
  function issue(s,deckId,revision,content,deck,pinned){
    const handle=Object.freeze({deckId});
    handles.set(handle,{scope:s,deckId,revision,content:copy(content),busy:false});
    return {handle,deck:copy(deck),pinned};
  }
  async function beginEdit(deckId){
    const s=capture(),row=await lifecycle.getCached(deckId);
    const entry=await project(s,row);fence(s);
    if(!entry.editable)throw Error('Account deck is not currently editable');
    return {...issue(s,deckId,row.revision,row.content,entry.projection.deck,entry.projection.pinned),archived:copy(entry.projection.archived)};
  }
  function beginCreate(){
    const s=capture(),id=newId();
    if(!uuid(id))throw Error('Invalid account deck ID');
    return issue(s,id,null,null,{id,kind:'built',name:'',cards:{},cmd:[],pr:{},protect:[]},false);
  }
  function get(handle){
    const data=handles.get(handle);
    if(!data||data.busy)throw Error('Reopen the account deck before editing');
    fence(data.scope);return data;
  }
  async function commit(handle,operation,after=null){
    const data=get(handle);
    data.busy=true;
    try{
      const result=await operation(data);
      inspect(data.scope,result);
      handles.delete(handle);
      const receipt={deckId:data.deckId,state:result.state,revision:result.revision};
      return after?after(data,result,receipt):receipt;
    }finally{data.busy=false;}
  }
  function save(handle,deck,{pinned,allowUndo=false,analysisCompleted=false,creationVisibility}={}){
    let saved;
    return commit(handle,async data=>{
      if(deck?.id!==data.deckId)throw Error('Account deck identity changed');
      if(creationVisibility!==undefined&&(creationVisibilityEnabled!==true||data.content!==null||data.revision!==null))throw Error('Invalid disclosed creation');
      const creation=creationVisibility===undefined?undefined:copy(creationVisibility);
      const draft=copy(deck);
      const resolver=prepareDeck?await prepareDeck(draft):resolveCard;
      fence(data.scope);
      const content=contentFromNativeDeck({deckId:data.deckId,deck:draft,
        priorContent:data.content,resolveCard:resolver,pinned});
      fence(data.scope);
      saved=content;
      return lifecycle.save(data.deckId,data.revision,content,{expectedContent:data.content,analysisCompleted:analysisCompleted===true,...(creation===undefined?{}:{creationVisibility:creation})});
    },(data,result,receipt)=>{
      // An opaque memory-only token restores exact prior canonical content
      // (including removed printing, tags and hidden boards).
      if(allowUndo&&data.content&&result.state!=='conflict'){
        const undo=Object.freeze({});
        undoHandles.set(undo,{scope:data.scope,id:data.deckId,before:copy(data.content),saved:copy(saved)});
        receipt.undo=undo;
      }
      return receipt;
    });
  }
  function undo(handle,token){
    const record=undoHandles.get(token);
    return commit(handle,data=>{
      if(!record||!same(record.scope,data.scope)||record.id!==data.deckId||
         !canonicalContentEqual(record.saved,data.content))
        throw Error('Account deck changed; cannot undo safely');
      return lifecycle.save(data.deckId,data.revision,record.before,{expectedContent:data.content});
    },(data,result,receipt)=>{undoHandles.delete(token);return receipt;});
  }
  // Metadata-only operations operate on the immutable canonical base, not
  // a renderer projection; no printing re-resolution or history rewrite.
  function rename(handle,name){
    return commit(handle,data=>{
      if(data.content===null)throw Error('Unsaved account deck');
      const content=validateCanonicalContent({...data.content,name},data.deckId);
      return lifecycle.save(data.deckId,data.revision,content,{expectedContent:data.content});
    });
  }
  function pin(handle,pinned){
    return commit(handle,data=>{
      if(data.content===null||typeof pinned!=='boolean')throw Error('Invalid account pin');
      const details={version:1,native:{...(data.content.details.native??{}),pinned}};
      const content=validateCanonicalContent({...data.content,details},data.deckId);
      return lifecycle.save(data.deckId,data.revision,content,{expectedContent:data.content});
    });
  }
  function remove(handle){
    return commit(handle,data=>{
      if(data.content===null)throw Error('Unsaved account deck');
      return lifecycle.remove(data.deckId,data.revision,{expectedContent:data.content});
    });
  }
  async function recover(sourceDeckId,revision){
    const s=capture(),id=newId();
    if(!uuid(id)||id===sourceDeckId)throw Error('Invalid recovery target');
    const result=await lifecycle.recover(id,sourceDeckId,revision,{expectedContent:null});inspect(s,result);
    return {deckId:id,state:result.state,revision:result.revision};
  }
  async function prepareConflict(deckId){
    const s=capture(),result=await lifecycle.prepareConflict(deckId);
    if(!same(s,lifecycle.currentScope())){lifecycle.cancelConflict(result.handle);throw error();}
    return result;
  }
  async function confirmConflict(handle){
    const s=capture(),result=await lifecycle.confirmConflict(handle,'preserve-private-copies');
    fence(s);return result;
  }
  return {snapshot,readCanonicalDeck,exportCachedDecks,isCurrent:value=>same(value,lifecycle.currentScope()),
    prepareConflict,confirmConflict,cancelConflict:handle=>lifecycle.cancelConflict(handle),
    beginEdit,beginCreate,save,undo,rename,pin,remove,recover,listHistory:(...args)=>lifecycle.listHistory(...args)};
}

// Actual installed account/broker/IndexedDB composition. Caller must pass
// explicit protected integration enablement. No live shell is enabled here;
// the default does not open an account database or register event listeners.
export async function openInstalledShellLibrary({enabled=false,profileEnabled=true,analyzedPublicationEnabled=false,creationVisibilityEnabled=false,account,client,window,document,
  indexedDB,resolveRow,prefetchRows,resolveCard,prepareDeck,notify=()=>{},notifyPreference=()=>{},notifyProfile=()=>{},newId=()=>crypto.randomUUID()}){
  if(enabled!==true)return null;
  const storage=await openAccountOutbox(indexedDB);
  let preferenceStorage=null,profileStorage=null,lifecycle;
  try{
    // Failure to open this independent store makes settings unavailable,
    // not the existing deck library or any guest/local settings.
    try{preferenceStorage=await openAccountPreferenceStore(indexedDB);}catch{}
    if(profileEnabled)try{profileStorage=await openAccountProfileStore(indexedDB);}catch{}
    lifecycle=createAccountSyncLifecycle({enabled:true,analyzedPublicationEnabled,creationVisibilityEnabled,account,client,storage,preferenceStorage,profileStorage,notify,notifyPreference,notifyProfile,newId});
    const shell=createShellLibrary({lifecycle,resolveRow,prefetchRows,resolveCard,prepareDeck,creationVisibilityEnabled:analyzedPublicationEnabled===true&&creationVisibilityEnabled===true,newId});
    const unbind=bindAccountSyncLifecycle({window,document,lifecycle});
    return {shell,lifecycle,close(){unbind();preferenceStorage?.close();profileStorage?.close();storage.close();}};
  }catch(e){lifecycle?.dispose();preferenceStorage?.close();profileStorage?.close();storage.close();throw e;}
}
