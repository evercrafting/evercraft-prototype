// Durable account library and outbox use the SAME IndexedDB record and
// transaction. No schema reset, global localStorage export, guest adoption,
// account credentials or automatic deletion on an incomplete read.
import {contentFromAccountSnapshot,validateCanonicalContent} from './canonical-codec.mjs';
import {validTombstonePage} from './verified-reader.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const validDate=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const clone=v=>structuredClone(v);
const scopeRow=(subject,deckId)=>({subject,deckId,revision:null,pending:null,next:null,conflict:null});
const scopeEqual=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const failure=()=>Error('Verified account library unavailable');
function assertRow(row,s,deckId){if(row&&(row.subject!==s.subject||row.deckId!==deckId))throw failure();}
function summarize(snapshot){const {id,name,updated_at}=snapshot.deck;return {id,name,updated_at};}
function validSummary(row){return exact(row,['id','name','updated_at'])&&uuid(row.id)&&typeof row.name==='string'&&validDate(row.updated_at);}

// Pure projection of one scoped record. Never return another account's row
// or treat "not found" as a confirmed deletion. Keep acknowledged content
// visible while awaiting a canonical read, and local intents during conflict.
function view(row){
  if(!row)return {state:'unavailable',revision:null,summary:null,content:null};
  const {deckId,revision}=row;
  const snapshot=row.cachedSnapshot??null;
  const summarized=row.summary??(snapshot?summarize(snapshot):null);
  const content=snapshot?contentFromAccountSnapshot(snapshot,deckId):null;
  const intent=row.next??row.pending?.intent??row.lastApplied?.intent;
  const draft=intent?.kind==='save'?validateCanonicalContent(intent.snapshot,deckId):content;
  let state='unavailable';
  if(row.conflict)state='conflict';
  else if(row.pending)state=intent?.kind==='delete'?'delete-pending':intent?.kind==='restore'?'recovering':'queued';
  else if(row.lastApplied?.intent?.kind==='delete'||row.remoteTombstone)state='deleted';
  else if(row.lastApplied?.intent?.kind==='restore')state='refresh-needed';
  else if(row.lastApplied)state='synced-awaiting-read';
  else if(snapshot)state=row.readUnavailable?'cached-unavailable':'cached';
  else if(summarized)state='summary-only';
  const name=intent?.kind==='save'?draft?.name:null;
  const summary=state==='deleted'?null:name?{id:deckId,name,updated_at:summarized?.updated_at??null}:summarized;
  return {state,revision,summary:clone(summary),content:state==='deleted'?null:clone(draft),
    ...(state==='deleted'?{recovery:{name:summarized?.name??null,deletedAt:row.remoteTombstone?.deleted_at??null}}:{})};
}
export function createAccountLibrary({enabled=false,storage,reader,currentScope,newId=()=>crypto.randomUUID()}){
  function capture(){
    const s=currentScope();
    if(enabled!==true||!uuid(s?.subject)||!Number.isSafeInteger(s.generation)||s.generation<0)throw failure();
    return {subject:s.subject,generation:s.generation};
  }
  function fence(s){if(!scopeEqual(s,currentScope()))throw failure();}
  function receipt(s,value){fence(s);if(!scopeEqual(s,value))throw failure();}
  function key(deckId){if(!uuid(deckId))throw failure();}
  async function get(s,deckId){
    fence(s);key(deckId);
    const row=await storage.read(s.subject,deckId);
    fence(s);assertRow(row,s,deckId);
    return {subject:s.subject,generation:s.generation,deckId,...view(row)};
  }
  async function getCached(deckId){return get(capture(),deckId);}
  async function listCached(){
    const s=capture();const ids=await storage.deckIds(s.subject);fence(s);
    if(!Array.isArray(ids)||ids.some(id=>!uuid(id)))throw failure();
    const rows=[];
    for(const deckId of new Set(ids)){
      const item=await get(s,deckId);
      // A blank interrupted read does not masquerade as a saved deck.
      if(item.summary||item.content||['deleted','recovering','refresh-needed','conflict','delete-pending'].includes(item.state))rows.push(item);
    }
    fence(s);return {subject:s.subject,generation:s.generation,decks:rows};
  }
  // Start the first list read early so it can travel alongside the tombstone
  // reads. Nothing is written until refreshPage applies it, after tombstones.
  function prefetchFirstPage(){
    const pending=Promise.resolve().then(()=>reader.listPage(null));
    pending.catch(()=>{});
    return pending;
  }
  async function refreshPage(after=null,prefetched=null){
    const s=capture();
    if(after!==null)key(after);
    const result=await (after===null&&prefetched?prefetched:reader.listPage(after));receipt(s,result);
    if(!Array.isArray(result.decks)||result.decks.length>50||
      !result.decks.every((d,i)=>validSummary(d)&&(!after||d.id>after)&&(!i||d.id>result.decks[i-1].id))||
      (result.next!==null&&(result.decks.length!==50||result.next!==result.decks.at(-1).id)))throw failure();
    // A page is additive; absent IDs never authorize removal. Each entry is
    // persisted independently, so an interrupted page can safely be retried.
    for(const summary of result.decks){
      fence(s);
      await storage.change(s.subject,summary.id,old=>{
        fence(s);assertRow(old,s,summary.id);
        const row=old??scopeRow(s.subject,summary.id);
        if(row.lastApplied?.intent?.kind==='delete'||row.remoteTombstone)return row;
        row.remoteKnown=true;
        if(!row.summary||Date.parse(summary.updated_at)>=Date.parse(row.summary.updated_at))row.summary=clone(summary);
        return row;
      });
    }
    fence(s);const decks=await Promise.all(result.decks.map(d=>get(s,d.id)));
    fence(s);return {subject:s.subject,generation:s.generation,next:result.next,decks};
  }
  async function refreshDeck(deckId){
    const s=capture();key(deckId);
    const ticket=newId();key(ticket);
    const start=await storage.change(s.subject,deckId,old=>{
      fence(s);assertRow(old,s,deckId);
      const row=old??scopeRow(s.subject,deckId);
      // A remote read is never permitted to rebase an outstanding intent.
      if(row.pending||row.conflict||row.lastApplied?.intent?.kind==='delete'||row.remoteTombstone)return row;
      row.readTicket=ticket;return row;
    });
    fence(s);
    if(start.readTicket!==ticket||start.pending||start.conflict)return get(s,deckId);
    const result=await reader.readDeck(deckId);receipt(s,result);
    if(result.deckId!==deckId)throw failure();
    const snapshot=result.snapshot;
    if(snapshot!==null){
      contentFromAccountSnapshot(snapshot,deckId);
      if(!validDate(snapshot.deck.updated_at)||!validDate(snapshot.deck.created_at))throw failure();
    }
    const committed=await storage.change(s.subject,deckId,old=>{
      fence(s);assertRow(old,s,deckId);
      if(!old)throw failure();
      // Last-started refresh wins across tabs. Any intervening local save,
      // acknowledgement, conflict or delete supersedes this remote response.
      if(old.readTicket!==ticket||old.revision!==start.revision||old.pending||old.conflict||
        old.lastApplied?.intent?.kind==='delete'||old.remoteTombstone)return old;
      old.readTicket=null;
      if(snapshot===null){old.readUnavailable=true;return old;}
      old.remoteKnown=true;old.cachedSnapshot=clone(snapshot);
      old.summary=summarize(snapshot);old.revision=snapshot.revision;
      old.lastApplied=null;old.readUnavailable=false;
      return old;
    });
    fence(s);return {subject:s.subject,generation:s.generation,deckId,...view(committed)};
  }
  async function refreshDeletedPage(after=null){
    const s=capture();if(after!==null)key(after);
    const result=await reader.listDeleted(after);receipt(s,result);
    const page={tombstones:result.tombstones,next:result.next};
    if(!validTombstonePage(page,after))throw failure();
    for(const tombstone of page.tombstones){
      const id=tombstone.deck_id;fence(s);
      await storage.change(s.subject,id,old=>{
        fence(s);assertRow(old,s,id);
        const row=old??scopeRow(s.subject,id);
        if(row.remoteTombstone&&row.remoteTombstone.revision!==tombstone.revision||
          row.lastApplied?.intent?.kind==='delete'&&row.lastApplied.revision!==tombstone.revision)throw failure();
        row.remoteKnown=true;row.remoteTombstone=clone(tombstone);row.readTicket=null;
        if(row.pending){
          // An explicit delete is already queued and must still obtain its
          // real receipt. Other pending edits conflict with the tombstone;
          // retain both the old local edit and newer draft for recovery.
          if(row.pending.intent.kind!=='delete')row.conflict={revision:tombstone.revision};
        }else if(!row.conflict)row.revision=tombstone.revision;
        return row;
      });
    }
    fence(s);
    return {...s,next:page.next,count:page.tombstones.length};
  }
  return {getCached,listCached,refreshPage,refreshDeck,refreshDeletedPage,prefetchFirstPage};
}
