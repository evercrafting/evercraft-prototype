// Account-specific shell lifetime. After installing a private projection,
// this document must never become a guest document again. Old asynchronous
// classic-shell callbacks can still hold deck references; withdrawing the UI
// and permanently sealing legacy writes prevents cross-account persistence.
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const idOk=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
const copy=structuredClone;
const revOk=rev=>typeof rev==='string'&&/^[a-f0-9]{64}$/.test(rev);
const expired=()=>Error('Account library changed; reopen EverCraft');
const rendererDeck=deck=>({runs:[],tests:[],notes:[],newAt:{},protect:[],status:'draft',...copy(deck)});
// Device-only or display-only fields can sit on the rendered deck without
// changing the saved account deck. Key order can also differ after a field
// is removed and written again. Neither is a newer canonical revision.
const displayOnlyDeckKeys=new Set(['opened','cmdName','ci','mc','label','visibility','audiences','scanBuild','restoreFingerprint','unresolved','art','artist','col','cover']);
const rendererHistoryKeys=new Set(['runs','tests']);
function stableDeck(value){
  if(Array.isArray(value))return '['+value.map(stableDeck).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+stableDeck(value[key])).join(',')+'}';
  return JSON.stringify(value);
}
function comparableDisplayedDeck(deck,projection){
  const base=rendererDeck(projection);
  const view={...deck};
  for(const key of Object.keys(view)){
    if(!Object.hasOwn(base,key)&&(displayOnlyDeckKeys.has(key)||!['id','name','cards','cmd','pr','notes','newAt','protect','status','kind','plan','target','tag','created','edited','commanderPlayProfile','commanderBracketTarget','ptnotes'].includes(key)))delete view[key];
  }
  for(const key of rendererHistoryKeys){
    if(Object.hasOwn(base,key))view[key]=base[key];
    else delete view[key];
  }
  return stableDeck(view)===stableDeck(base);
}
const savedDeckKeys=new Set(['kind','cover','restoredCoverMetadata','commanderArtNudge','commanderArtCrops','coverCrop','coverPosition','notes','ptnotes','tests','restoredPlaytestHistory','runs','restoredAnalysisHistory','plan','planOk','target','tag','created','edited','newAt','protect','commanderPlayProfile','commanderBracketTarget','id','name','cards','cmd','pr','status','opened','cmdName','ci','mc','label','visibility','audiences','scanBuild','restoreFingerprint','unresolved']);
function savableDisplayedDeck(deck){
  const next={...deck};
  for(const key of Object.keys(next))if(!savedDeckKeys.has(key))delete next[key];
  return next;
}
export function createAccountShellMount({account,shell,view}){
  let scope=null,retired=false,sequence=0,closed=false,installed=false,displayed=new Map();
  const recoveryHandles=new WeakMap(),coverageLeases=new WeakMap();
  function current(){return !closed&&!retired&&same(scope,account.syncScope());}
  function withdraw(){
    if(retired)return;
    retired=true;++sequence;displayed.clear();
    if(installed)view.withdraw();
  }
  // Synchronous verification and clearing at every caller/identity event.
  // No guest data fallback after a verified private projection.
  function check(){
    if(closed||retired)return false;
    if(installed&&!current()){withdraw();return false;}
    return true;
  }
  function model(snapshot){
    const decks={},pins=[],cardDB={},states=[],entries=new Map();
    for(const entry of snapshot.entries){
      if(!idOk(entry.deckId)||entry.projection&&entry.projection.deck.id!==entry.deckId)throw expired();
      states.push({deckId:entry.deckId,state:entry.state,summary:copy(entry.summary),editable:entry.editable,...(entry.recovery?{recovery:copy(entry.recovery)}:{})});
      entries.set(entry.deckId,entry);
      if(!entry.projection)continue;
      const deck=copy(entry.projection.deck);
      // Derived/native defaults are only for the renderer. The canonical
      // prior content remains in the editor handle, including hidden boards.
      decks[entry.deckId]=rendererDeck(deck);
      if(entry.projection.pinned)pins.push(entry.deckId);
      for(const [slug,card] of Object.entries(entry.projection.publicCards??{})){
        if(Object.hasOwn(Object.prototype,slug)||card?.s!==slug)throw expired();
        if(cardDB[slug]&&cardDB[slug].n!==card.n)throw expired();
        cardDB[slug]=copy(card);
      }
    }
    return {library:{decks,pins,cardDB,prefs:{target:4,noInfinite:true,budget:null},profile:{},feed:{alerts:{},tests:{}},shares:{},social:{}},states,entries};
  }
  // Keep the ordinary latest-wins refresh contract. A durable write's
  // completion may explicitly follow a superseding refresh instead of
  // mistaking normal foreground/queue notifications for a failed reload.
  let latestRefresh=null;
  async function refresh({settleLatest=false}={}){
    if(!check())return false;
    const verified=account.syncScope();
    if(!verified)return false;
    if(!installed){scope={...verified};installed=true;view.seal();}
    const ticket=++sequence;
    const flight={ticket,result:refreshSnapshot(ticket)};
    latestRefresh=flight;
    if(!settleLatest)return flight.result;
    let pending=flight;
    for(;;){
      const applied=await pending.result;
      if(!check()||!current())return false;
      if(applied)return true;
      // Only follow an actual newer refresh in this same verified scope.
      // A write, withdrawal, or another invalidation is NOT a successful
      // refresh; don't turn a rejected snapshot into a valid edit handle.
      if(!latestRefresh||latestRefresh.ticket<=pending.ticket||latestRefresh.ticket!==sequence)return false;
      pending=latestRefresh;
    }
  }
  async function refreshSnapshot(ticket){
    try{
      const snapshot=await shell.snapshot();
      if(!check()||ticket!==sequence||!same(scope,snapshot)||!shell.isCurrent(snapshot))return false;
      const next=model(snapshot);
      if(!current()||ticket!==sequence)return false;
      // The classic adapter may defer a refresh while an editor has a draft.
      // Keep the exact displayed base until a full replacement was accepted.
      if(view.publish(next.library,next.states)===false)return false;
      displayed=next.entries;return true;
    }catch{
      if(check()&&ticket===sequence)view.unavailable();
      return false;
    }
  }
  // A cloud revision alone cannot prove a local visible deck: an unsaved
  // edit, pending write, new route/editor or replaced publication may share
  // that revision. One opaque lease per read prevents an older read from
  // borrowing a newer document's fence. The actual classic view supplies a
  // synchronous description of its clean editor, not an identity credential.
  function visibleDeck(id,entry){
    if(!check()||!current()||!entry?.canonicalDeck||entry.state!=='cached'||
       !entry.projection||displayed.get(id)!==entry||typeof view.currentDeck!=='function')return null;
    const actual=view.currentDeck(id);
    if(!actual||typeof actual.document!=='object'||actual.document===null||
       actual.base!==JSON.stringify(entry.projection.deck)||actual.pinned!==entry.projection.pinned)return null;
    return actual.document;
  }
  // Read-only extension controls may register before their first coverage
  // read. Capture the actual clean visible document internally; no caller
  // can manufacture or borrow a newer document token.
  function registerOwnershipControls({deckId,host,controls}={}){
    if(!check()||!current()||!idOk(deckId)||typeof view.registerOwnershipControls!=='function')return null;
    const entry=displayed.get(deckId),document=visibleDeck(deckId,entry),ticket=sequence;
    if(!document)return null;
    const isCurrent=()=>ticket===sequence&&visibleDeck(deckId,entry)===document;
    return view.registerOwnershipControls({deckId,document,host,controls,isCurrent});
  }
  async function readCanonicalDeck(id,{signal}={}){
    if(!check()||!current()||signal?.aborted||!idOk(id)||typeof shell.readCanonicalDeck!=='function')return null;
    const entry=displayed.get(id),document=visibleDeck(id,entry),ticket=sequence;
    if(!document)return null;
    const canonical=await shell.readCanonicalDeck(id,{signal});
    if(signal?.aborted||ticket!==sequence||visibleDeck(id,entry)!==document||!same(scope,canonical))return null;
    const {subject,generation,...snapshot}=canonical;
    if(!revOk(snapshot.revision)||JSON.stringify(snapshot)!==JSON.stringify(entry.canonicalDeck))return null;
    const documentToken=Object.freeze({});
    coverageLeases.set(documentToken,{id,entry,document,ticket,revision:snapshot.revision,signal});
    return {...copy(snapshot),documentToken};
  }
  function isCurrentDeckRevision(id,revision,documentToken){
    const lease=coverageLeases.get(documentToken);
    if(!lease)return false;
    if(lease.id!==id||lease.revision!==revision||lease.signal?.aborted||lease.ticket!==sequence||
      visibleDeck(id,lease.entry)!==lease.document){
      coverageLeases.delete(documentToken);return false;
    }
    return true;
  }
  async function exportCachedDecks(){
    if(!check()||!current())throw expired();
    const result=await shell.exportCachedDecks();
    if(!check()||!current()||!same(scope,result))throw expired();
    // Keep actor/generation out of the downloadable file.
    return {decks:copy(result.decks),library:model(result).library};
  }
  async function beginEdit(id){
    if(!check()||!current()||!displayed.get(id)?.editable)throw expired();
    const entry=displayed.get(id),prior=await shell.beginEdit(id);
    if(!check()||!current()||displayed.get(id)!==entry)throw expired();
    // No new edit may silently carry a stale displayed base into a newer
    // canonical revision. The adapter compares the user-visible deck too.
    if(JSON.stringify(entry.projection.deck)!==JSON.stringify(prior.deck)||
       entry.projection.pinned!==prior.pinned||JSON.stringify(entry.projection.archived)!==JSON.stringify(prior.archived))throw Error('Account deck changed; refresh before editing');
    return prior;
  }
  // External entry points (Discovery, Directory, New Releases) edit the same
  // exact displayed base as the main editor. Neither the destination nor the
  // revision can silently change between user review and a canonical save.
  async function mutateDisplayedDeck({id,expected,next,isCurrent=()=>true}={}){
    if(!check()||!current()||!isCurrent()||!idOk(id)||expected?.id!==id||next?.id!==id)throw expired();
    const entry=displayed.get(id);
    if(!entry?.editable||!comparableDisplayedDeck(expected,entry.projection.deck))throw expired();
    const approved=copy(expected),draft=savableDisplayedDeck(copy(next));
    const edit=await beginEdit(id);
    if(!check()||!current()||!isCurrent()||displayed.get(id)!==entry||
       !comparableDisplayedDeck(approved,edit.deck))throw expired();
    return save(edit.handle,draft,{pinned:edit.pinned,allowUndo:true});
  }
  async function undoDisplayedDeck({id,token,isCurrent=()=>true}={}){
    if(!check()||!current()||!isCurrent()||!idOk(id))throw expired();
    const edit=await beginEdit(id);
    if(!check()||!current()||!isCurrent())throw expired();
    return undo(edit.handle,token);
  }
  async function beginCreate(){
    if(!check()||!current())throw expired();
    const result=await shell.beginCreate();
    if(!check()||!current())throw expired();
    return result;
  }
  async function listHistory(id,cursor=null){
    if(!check()||!current()||!displayed.has(id))throw expired();
    const result=await shell.listHistory(id,cursor);
    if(!check()||!current()||!same(scope,result)||result.deckId!==id)throw expired();
    return {next:copy(result.next),versions:result.versions.map(version=>{
      if(!revOk(version.revision))throw expired();
      const handle=Object.freeze({});
      recoveryHandles.set(handle,{id,revision:version.revision,busy:false});
      return {name:version.name,captured_at:version.captured_at,handle};
    })};
  }
  async function recover(handle){
    const record=recoveryHandles.get(handle);
    if(!check()||!current()||!record||record.busy)throw expired();
    record.busy=true;
    try{
      ++sequence; // no old coverage lease may survive a local write attempt
      const result=await shell.recover(record.id,record.revision);
      if(!check()||!current())throw expired();
      recoveryHandles.delete(handle);
      return result;
    }finally{record.busy=false;}
  }
  async function rename(handle,name){
    if(!check()||!current())throw expired();
    ++sequence; // no old coverage lease may survive a local write attempt
    const result=await shell.rename(handle,name);
    if(!check()||!current())throw expired();
    return result;
  }
  async function pin(handle,pinned){
    if(!check()||!current())throw expired();
    ++sequence; // no old coverage lease may survive a local write attempt
    const result=await shell.pin(handle,pinned);
    if(!check()||!current())throw expired();
    return result;
  }
  async function save(handle,deck,opts){
    if(!check()||!current())throw expired();
    ++sequence; // no old coverage lease may survive a local write attempt
    const result=await shell.save(handle,deck,opts);
    if(!check()||!current())throw expired();
    return result;
  }
  async function undo(handle,token){
    if(!check()||!current())throw expired();
    ++sequence;
    const result=await shell.undo(handle,token);
    if(!check()||!current())throw expired();
    return result;
  }
  async function remove(handle){
    if(!check()||!current())throw expired();
    ++sequence; // no old coverage lease may survive a local write attempt
    const result=await shell.remove(handle);
    if(!check()||!current())throw expired();
    return result;
  }
  async function prepareConflict(id){
    if(!check()||!current()||displayed.get(id)?.state!=='conflict')throw expired();
    const result=await shell.prepareConflict(id);
    if(!check()||!current()){shell.cancelConflict(result.handle);throw expired();}
    return result;
  }
  async function confirmConflict(handle){
    if(!check()||!current())throw expired();
    ++sequence; // no old coverage lease may survive a local write attempt
    const result=await shell.confirmConflict(handle);
    if(!check()||!current())throw expired();
    return result;
  }
  function cancelConflict(handle){return shell.cancelConflict(handle);}
  function close(){withdraw();closed=true;}
  return {refresh,check,current,exportCachedDecks,readCanonicalDeck,isCurrentDeckRevision,registerOwnershipControls,beginEdit,beginCreate,mutateDisplayedDeck,undoDisplayedDeck,save,undo,rename,pin,remove,listHistory,recover,prepareConflict,confirmConflict,cancelConflict,close,ownsDocument:()=>installed,retired:()=>retired};
}

