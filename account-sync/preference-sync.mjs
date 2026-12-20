// The account recommendation defaults have a separate typed owner record.
// No fake deck ID, guest storage, or migration of the established deck IDB.
import {validPreferences,validPreferenceRead,validPreferenceReceipt} from './preference-contract.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const rev=x=>x===null||typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const copy=structuredClone;
const unavailable=()=>Error('Verified account recommendation settings unavailable');
const preference=p=>{
  if(!validPreferences(p))throw Error('Invalid recommendation settings');
  return {target:p.target,noInfinite:p.noInfinite,budget:p.budget};
};
const equal=(a,b)=>!!a&&!!b&&a.target===b.target&&a.noInfinite===b.noInfinite&&a.budget===b.budget;
const changed=()=>Error('Recommendation settings changed; review the latest values');
function checkedRow(row,subject){
  if(row===null)return null;
  if(!exact(row,['subject','sequence','revision','confirmed','pending','next','conflict','awaitingRead'])||row.subject!==subject||
    !Number.isSafeInteger(row.sequence)||row.sequence<1||
    !validPreferenceRead({revision:row.revision,preferences:row.confirmed})||typeof row.awaitingRead!=='boolean'||
    !(row.pending===null||exact(row.pending,['id','baseRevision','preferences'])&&uuid(row.pending.id)&&row.pending.baseRevision===row.revision&&validPreferences(row.pending.preferences))||
    !(row.next===null||row.pending&&validPreferences(row.next))||
    !(row.conflict===null||row.pending&&exact(row.conflict,['revision'])&&rev(row.conflict.revision)&&row.conflict.revision!==row.revision))throw unavailable();
  return row;
}
function initial(subject,{revision,preferences}){
  return {subject,sequence:1,revision,confirmed:preference(preferences),pending:null,next:null,conflict:null,awaitingRead:false};
}
function advance(row,patch){
  if(!Number.isSafeInteger(row.sequence+1))throw unavailable();
  return {...row,...patch,sequence:row.sequence+1};
}
function view(scope,row){
  return {...scope,state:!row?'unavailable':row.conflict?'conflict':row.pending?'queued':row.awaitingRead?'synced-awaiting-read':'cached',
    revision:row?.revision??null,preferences:row?copy(row.next??row.pending?.preferences??row.confirmed):null};
}
function validateScope(s){return uuid(s?.subject)&&Number.isSafeInteger(s.generation)&&s.generation>=0;}

// A new dedicated database keeps existing deck storage/version intact even
// for older installed shells and tabs. All writes acknowledge on COMPLETE,
// not on put success. Scope keys are actual checked owner UUIDs only.
export function openAccountPreferenceStore(indexedDB,name='evercraft-account-preferences-v1'){
  if(typeof indexedDB?.open!=='function')return Promise.reject(unavailable());
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(name,1);let blocked=false;
    req.onupgradeneeded=()=>req.result.createObjectStore('preferences',{keyPath:'subject'});
    req.onerror=()=>reject(req.error??unavailable());
    req.onblocked=()=>{blocked=true;reject(unavailable());};
    req.onsuccess=()=>{
      const db=req.result;if(blocked){db.close();return;}
      db.onversionchange=()=>db.close();
      const read=subject=>{
        if(!uuid(subject))throw unavailable();
        return new Promise((resolve,reject)=>{
          const tx=db.transaction('preferences','readonly'),get=tx.objectStore('preferences').get(subject);
          tx.oncomplete=()=>{try{resolve(copy(checkedRow(get.result??null,subject)));}catch(e){reject(e);}};
          tx.onabort=()=>reject(tx.error??unavailable());
        });
      };
      const change=(subject,fn)=>{
        if(!uuid(subject))throw unavailable();
        return new Promise((resolve,reject)=>{
          const tx=db.transaction('preferences','readwrite'),store=tx.objectStore('preferences'),get=store.get(subject);
          let value,failure;
          tx.oncomplete=()=>resolve(value);
          tx.onabort=()=>reject(failure??tx.error??unavailable());
          get.onsuccess=()=>{
            try{
              const old=checkedRow(get.result??null,subject),next=checkedRow(fn(copy(old)),subject);
              if(old&&next===null)throw unavailable();
              value=copy(next);
              if(next!==null&&next.sequence!==old?.sequence){
                if(old&&next.sequence!==old.sequence+1||!old&&next.sequence!==1)throw unavailable();
                store.put(next);
              }else if(JSON.stringify(next)!==JSON.stringify(old))throw unavailable();
            }catch(e){failure=e;tx.abort();}
          };
        });
      };
      resolve({read,change,close:()=>db.close()});
    };
  });
}

export function createAccountPreferenceSync({enabled=false,currentScope,storage,readPreferences,send,newId=()=>crypto.randomUUID(),notify=()=>{}}){
  let disposed=false,active=null;
  const handles=new WeakMap();
  const current=()=>enabled===true&&!disposed?currentScope():null;
  function capture(){const s=current();if(!validateScope(s))throw unavailable();return {...s};}
  function fence(s){if(!same(s,current()))throw changed();}
  function report(s,row,state){if(same(s,current()))try{notify({...view(s,row),state});}catch{}}
  async function read(s){fence(s);const row=checkedRow(await storage.read(s.subject),s.subject);fence(s);return row;}
  async function change(s,fn){
    fence(s);
    const row=await storage.change(s.subject,old=>{fence(s);return fn(checkedRow(old,s.subject));});
    fence(s);return checkedRow(row,s.subject);
  }
  function mutation(baseRevision,preferences){
    const id=newId();if(!uuid(id)||!rev(baseRevision))throw unavailable();
    return {id,baseRevision,preferences:preference(preferences)};
  }
  async function remote(s){
    fence(s);const result=await readPreferences();fence(s);
    if(!exact(result,['subject','generation','revision','preferences'])||!same(s,result)||
      !validPreferenceRead({revision:result.revision,preferences:result.preferences}))throw unavailable();
    return {revision:result.revision,preferences:preference(result.preferences)};
  }
  const sameVersion=(a,b)=>a===null?b===null:a.sequence===b?.sequence;
  async function refresh(s){
    const before=await read(s);
    if(before?.pending)return {row:before,accepted:false};
    const fetched=await remote(s);
    let accepted=false;
    const row=await change(s,old=>{
      // A response already in flight must not overwrite a later local
      // transaction, even if the server revision happens to be unchanged.
      if(!sameVersion(before,old)||old?.pending)return old;
      accepted=true;
      if(!old)return initial(s.subject,fetched);
      // A previously confirmed account row cannot be erased by a virtual
      // default response. Keep the prior cache available for recovery.
      if(old.revision!==null&&fetched.revision===null)throw unavailable();
      if(old.revision===fetched.revision&&!equal(old.confirmed,fetched.preferences))throw unavailable();
      if(old.revision===fetched.revision&&!old.awaitingRead)return old;
      return advance(old,{revision:fetched.revision,confirmed:fetched.preferences,awaitingRead:false});
    });
    return {row,accepted};
  }
  async function readCached(){const s=capture(),row=await read(s);return view(s,row);}
  function issue(kind,s,row,extra={}){
    const handle=Object.freeze({});handles.set(handle,{kind,scope:s,row:copy(row),...extra,busy:false});return handle;
  }
  function get(handle,kind){
    const h=handles.get(handle);
    if(!h||h.kind!==kind||h.busy)throw changed();
    fence(h.scope);return h;
  }
  async function beginEdit(){
    const s=capture(),row=await read(s);
    if(!row||row.conflict)throw unavailable();
    return {...view(s,row),handle:issue('edit',s,row)};
  }
  async function save(handle,prefs){
    const h=get(handle,'edit'),s=h.scope,desired=preference(prefs);h.busy=true;
    try{
      const row=await change(s,old=>{
        if(!sameVersion(h.row,old)||!old||old.conflict)throw changed();
        const latest=old.next??old.pending?.preferences??old.confirmed;
        if(equal(latest,desired))return old;
        // The pending ID and payload survive retries; only a later explicit
        // edit can replace the unsent waiting value.
        if(old.pending)return advance(old,{next:equal(old.pending.preferences,desired)?null:desired});
        return advance(old,{pending:mutation(old.revision,desired)});
      });
      handles.delete(handle);
      const result=view(s,row);report(s,row,result.state);void wake({localChange:true});return result;
    }finally{h.busy=false;}
  }
  async function flush(s,row){
    if(!row?.pending||row.conflict)return row;
    const pending=copy(row.pending);
    fence(s);
    const receipt=await send({session:s,mutation:copy(pending),isCurrent:()=>same(s,current())});fence(s);
    if(!validPreferenceReceipt(receipt,s.subject,pending))throw unavailable();
    return change(s,old=>{
      // Concurrent retry in another tab may already have advanced the
      // record. Never clear the newer intent or reopen a resolved conflict.
      if(!old?.pending||old.pending.id!==pending.id||old.conflict)return old;
      if(old.pending.baseRevision!==pending.baseRevision||!equal(old.pending.preferences,pending.preferences))throw unavailable();
      if(receipt.status==='conflict')return advance(old,{conflict:{revision:receipt.revision}});
      const next=old.next&&!equal(old.next,pending.preferences)?mutation(receipt.revision,old.next):null;
      return advance(old,{revision:receipt.revision,confirmed:preference(pending.preferences),pending:next,next:null,conflict:null,awaitingRead:true});
    });
  }
  async function reconcile(s){
    try{
      let row=await read(s);
      // At most one immutable pending request and its waiting edit per pass.
      for(let i=0;i<2&&row?.pending&&!row.conflict;i++){
        const before=row.sequence;row=await flush(s,row);
        if(row?.sequence===before)break;
      }
      if(row?.pending){const state=row.conflict?'conflict':'queued';report(s,row,state);return {state};}
      const result=await refresh(s);
      const state=result.accepted?'checked':view(s,result.row).state;
      report(s,result.row,state);return {state};
    }catch{
      if(!same(s,current()))return {state:'account-changed'};
      // A server failure never discards a durable local edit and is not
      // reported as a successful cloud save.
      try{const row=await read(s);report(s,row,'unavailable');}catch{}
      return {state:'unavailable'};
    }
  }
  function wake({localChange=false}={}){
    let s;try{s=capture();}catch{return Promise.resolve({state:'unavailable'});}
    if(active&&same(s,active.scope)){if(localChange)active.again=true;return active.promise;}
    const run={scope:s,again:false,promise:null};active=run;
    run.promise=Promise.resolve().then(async()=>{
      let result;
      do{run.again=false;result=await reconcile(s);}
      while(run.again&&same(s,current())&&!['unavailable','account-changed','conflict'].includes(result.state));
      return result;
    }).finally(()=>{if(active===run)active=null;});
    return run.promise;
  }
  async function prepareConflict(){
    const s=capture(),row=await read(s);
    if(!row?.conflict)throw changed();
    const cloud=await remote(s),rechecked=await read(s);
    if(!sameVersion(row,rechecked))throw changed();
    return {...s,local:preference(row.next??row.pending.preferences),cloud:copy(cloud.preferences),
      handle:issue('conflict',s,row,{cloud})};
  }
  async function confirmConflict(handle,choice){
    const h=get(handle,'conflict'),s=h.scope;
    if(!['keep-cloud','keep-local'].includes(choice))throw changed();
    h.busy=true;
    try{
      // Revalidate what the user reviewed. Never silently discard local
      // settings based on a stale remote read, even for keep-cloud.
      const cloud=await remote(s);
      if(cloud.revision!==h.cloud.revision||!equal(cloud.preferences,h.cloud.preferences))throw changed();
      const row=await change(s,old=>{
        if(!old?.conflict||!sameVersion(h.row,old))throw changed();
        const local=old.next??old.pending.preferences;
        const pending=choice==='keep-local'&&!equal(local,cloud.preferences)?mutation(cloud.revision,local):null;
        return advance(old,{revision:cloud.revision,confirmed:cloud.preferences,pending,next:null,conflict:null,awaitingRead:false});
      });
      handles.delete(handle);const result=view(s,row);report(s,row,result.state);void wake({localChange:true});return result;
    }finally{h.busy=false;}
  }
  return {readCached,beginEdit,save,wake,prepareConflict,confirmConflict,cancel:handle=>handles.delete(handle),
    dispose(){disposed=true;active=null;}};
}
