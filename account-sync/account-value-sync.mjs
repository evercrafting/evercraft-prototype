const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const copy=structuredClone;
// One owner-row CAS/receipt engine for recommendation preferences and profile.
export function typedAccountValueStore({field,storeName,validValue,validRead,validReceipt,validRevision,equal,unavailable,changed,invalid=unavailable,rejection=null,resolveLocal=(_old,local,_cloud)=>local}){
// Only the profile engine admits a typed terminal rejection. Preferences
// retain their prior exact record and conflict contract.
const rejected=row=>!!rejection&&row?.conflict?.reason===rejection.status;
const validRejection=row=>rejected(row)&&exact(row.conflict,['revision','reason'])&&row.conflict.revision===row.revision&&typeof rejection.key(row.pending[field])==='string';
const value=(x,write=false)=>{
  if(!validValue(x,write))throw invalid();
  return copy(x);
};
function checkedRow(row,subject){
  if(row===null)return null;
  if(!exact(row,['subject','sequence','revision','confirmed','pending','next','conflict','awaitingRead'])||row.subject!==subject||
    !Number.isSafeInteger(row.sequence)||row.sequence<1||
    !validRead({revision:row.revision,[field]:row.confirmed})||typeof row.awaitingRead!=='boolean'||
    !(row.pending===null||exact(row.pending,['id','baseRevision',field])&&uuid(row.pending.id)&&row.pending.baseRevision===row.revision&&validValue(row.pending[field],true))||
    !(row.next===null||row.pending&&validValue(row.next,true))||
    !(row.conflict===null||row.pending&&(validRejection(row)||exact(row.conflict,['revision'])&&validRevision(row.conflict.revision)&&row.conflict.revision!==row.revision)))throw unavailable();
  return row;
}
function initial(subject,fetched){
  return {subject,sequence:1,revision:fetched.revision,confirmed:value(fetched[field]),pending:null,next:null,conflict:null,awaitingRead:false};
}
function advance(row,patch){
  if(!Number.isSafeInteger(row.sequence+1))throw unavailable();
  return {...row,...patch,sequence:row.sequence+1};
}
function view(scope,row){
  return {...scope,state:!row?'unavailable':rejected(row)?'rejected':row.conflict?'conflict':row.pending?'queued':row.awaitingRead?'synced-awaiting-read':'cached',
    revision:row?.revision??null,[field]:row?copy(row.next??row.pending?.[field]??row.confirmed):null,
    ...rejected(row)&&{rejectedValue:rejection.key(row.pending[field])}};
}
function validateScope(s){return uuid(s?.subject)&&Number.isSafeInteger(s.generation)&&s.generation>=0;}

// A new dedicated database keeps existing deck storage/version intact even
// for older installed shells and tabs. All writes acknowledge on COMPLETE,
// not on put success. Scope keys are actual checked owner UUIDs only.
function open(indexedDB,name){
  if(typeof indexedDB?.open!=='function')return Promise.reject(unavailable());
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(name,1);let blocked=false;
    req.onupgradeneeded=()=>req.result.createObjectStore(storeName,{keyPath:'subject'});
    req.onerror=()=>reject(req.error??unavailable());
    req.onblocked=()=>{blocked=true;reject(unavailable());};
    req.onsuccess=()=>{
      const db=req.result;if(blocked){db.close();return;}
      db.onversionchange=()=>db.close();
      const read=subject=>{
        if(!uuid(subject))throw unavailable();
        return new Promise((resolve,reject)=>{
          const tx=db.transaction(storeName,'readonly'),get=tx.objectStore(storeName).get(subject);
          tx.oncomplete=()=>{try{resolve(copy(checkedRow(get.result??null,subject)));}catch(e){reject(e);}};
          tx.onabort=()=>reject(tx.error??unavailable());
        });
      };
      const change=(subject,fn)=>{
        if(!uuid(subject))throw unavailable();
        return new Promise((resolve,reject)=>{
          const tx=db.transaction(storeName,'readwrite'),store=tx.objectStore(storeName),get=store.get(subject);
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

function sync({enabled=false,currentScope,storage,readValue,send,newId=()=>crypto.randomUUID(),notify=()=>{}}){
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
  function mutation(baseRevision,desired){
    const id=newId();if(!uuid(id)||!validRevision(baseRevision))throw unavailable();
    return {id,baseRevision,[field]:value(desired,true)};
  }
  async function remote(s){
    fence(s);const result=await readValue();fence(s);
    if(!exact(result,['subject','generation','revision',field])||!same(s,result)||
      !validRead({revision:result.revision,[field]:result[field]}))throw unavailable();
    return {revision:result.revision,[field]:value(result[field])};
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
      if(old.revision===fetched.revision&&!equal(old.confirmed,fetched[field]))throw unavailable();
      if(old.revision===fetched.revision&&!old.awaitingRead)return old;
      return advance(old,{revision:fetched.revision,confirmed:fetched[field],awaitingRead:false});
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
    if(!row||row.conflict&&!rejected(row))throw unavailable();
    return {...view(s,row),handle:issue('edit',s,row)};
  }
  async function save(handle,desiredValue){
    const h=get(handle,'edit'),s=h.scope,desired=value(desiredValue,true);h.busy=true;
    try{
      const row=await change(s,old=>{
        if(!sameVersion(h.row,old)||!old||old.conflict&&!rejected(old))throw changed();
        if(rejected(old)){
          // Only an explicit corrected draft can retire the immutable rejected
          // request. Reuse its captured revision so intervening cloud edits
          // still produce CAS conflict instead of being silently overwritten.
          if(rejection.key(desired)===rejection.key(old.pending[field]))throw rejection.error();
          const pending=equal(desired,old.confirmed)?null:mutation(old.revision,desired);
          return advance(old,{pending,next:null,conflict:null,awaitingRead:false});
        }
        const latest=old.next??old.pending?.[field]??old.confirmed;
        if(equal(latest,desired))return old;
        // The pending ID and payload survive retries; only a later explicit
        // edit can replace the unsent waiting value.
        if(old.pending)return advance(old,{next:equal(old.pending[field],desired)?null:desired});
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
    if(!validReceipt(receipt,s.subject,pending))throw unavailable();
    return change(s,old=>{
      // Concurrent retry in another tab may already have advanced the
      // record. Never clear the newer intent or reopen a resolved conflict.
      if(!old?.pending||old.pending.id!==pending.id||old.conflict)return old;
      if(old.pending.baseRevision!==pending.baseRevision||!equal(old.pending[field],pending[field]))throw unavailable();
      if(receipt.status==='conflict')return advance(old,{conflict:{revision:receipt.revision}});
      if(rejection&&receipt.status===rejection.status)return advance(old,{conflict:{revision:receipt.revision,reason:rejection.status}});
      const next=old.next&&!equal(old.next,pending[field])?mutation(receipt.revision,old.next):null;
      return advance(old,{revision:receipt.revision,confirmed:value(pending[field]),pending:next,next:null,conflict:null,awaitingRead:true});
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
      if(row?.pending){const state=view(s,row).state;report(s,row,state);return {state};}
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
      while(run.again&&same(s,current())&&!['unavailable','account-changed'].includes(result.state));
      return result;
    }).finally(()=>{if(active===run)active=null;});
    return run.promise;
  }
  async function prepareConflict(){
    const s=capture(),row=await read(s);
    if(!row?.conflict||rejected(row))throw changed();
    const cloud=await remote(s),rechecked=await read(s);
    if(!sameVersion(row,rechecked))throw changed();
    return {...s,local:value(row.next??row.pending[field]),cloud:copy(cloud[field]),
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
      if(cloud.revision!==h.cloud.revision||!equal(cloud[field],h.cloud[field]))throw changed();
      const row=await change(s,old=>{
        if(!old?.conflict||rejected(old)||!sameVersion(h.row,old))throw changed();
        const local=resolveLocal(old.confirmed,old.next??old.pending[field],cloud[field]);
        const pending=choice==='keep-local'&&!equal(local,cloud[field])?mutation(cloud.revision,local):null;
        return advance(old,{revision:cloud.revision,confirmed:cloud[field],pending,next:null,conflict:null,awaitingRead:false});
      });
      handles.delete(handle);const result=view(s,row);report(s,row,result.state);void wake({localChange:true});return result;
    }finally{h.busy=false;}
  }
  return {readCached,beginEdit,save,wake,prepareConflict,confirmConflict,cancel:handle=>handles.delete(handle),
    dispose(){disposed=true;active=null;}};
}

return {open,sync};
}
