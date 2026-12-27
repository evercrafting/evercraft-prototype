const directId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const groupSeq=/^[1-9][0-9]{0,18}$/;
const groupTarget=value=>groupSeq.test(value)&&(value.length<19||value<='9223372036854775806');

// Thread-scoped bridge between ordinary message history and the private voice
// transport. It is inert until the paired Worker capability is released. The
// ordinary message row remains the authority; opaque attachment ids are held
// only for rows returned by the current bounded metadata lookup.
export function createVoiceThread({enabled=false,kind,thread,transport,signal,onChanged=()=>{},makeId=()=>crypto.randomUUID()}={}){
  if(enabled!==true)return null;
  if(!['direct','group'].includes(kind)||typeof thread!=='string'||
      !directId.test(thread)||
      !transport||['send','metadata','read','revoke'].some(name=>typeof transport[name]!=='function')||
      !signal||typeof signal.addEventListener!=='function'||typeof onChanged!=='function'||typeof makeId!=='function')
    throw new TypeError('Verified voice thread ports required.');

  const validTarget=value=>typeof value==='string'&&(kind==='direct'?directId.test(value):groupTarget(value));
  let records=new Map(),revision=0,request;
  const clients=new WeakMap();
  const snapshot=()=>new Map(records);
  const clear=()=>{revision++;request?.abort();request=undefined;records.clear();};
  signal.addEventListener('abort',clear,{once:true});
  async function scoped(caller,run){
    signal.throwIfAborted?.();caller?.throwIfAborted?.();
    if(!caller||caller===signal)return run(signal);
    const active=new AbortController(),stop=()=>active.abort();
    signal.addEventListener('abort',stop,{once:true});caller.addEventListener('abort',stop,{once:true});
    try{return await run(active.signal);}
    finally{signal.removeEventListener('abort',stop);caller.removeEventListener('abort',stop);}
  }

  function targets(messages){
    if(!Array.isArray(messages))throw new TypeError('Message history required.');
    const out=[];
    for(const message of messages){
      const target=String(message?.id??'');
      if(message?.optimistic||message?.removed_at||message?.body!=='Voice message'||!validTarget(target)||out.includes(target))continue;
      out.push(target);
    }
    return out;
  }

  return Object.freeze({
    get(target){return validTarget(String(target))?records.get(String(target))||null:null;},
    snapshot,
    async sync(messages,{signal:caller}={}){
      signal.throwIfAborted?.();caller?.throwIfAborted?.();
      const wanted=targets(messages),wantedSet=new Set(wanted),version=++revision;
      request?.abort();
      const retained=new Map([...records].filter(([id])=>wantedSet.has(id)));
      if(retained.size!==records.size){records=retained;onChanged(snapshot());}
      const active=request=new AbortController();
      const stop=()=>active.abort();
      signal.addEventListener('abort',stop,{once:true});caller?.addEventListener('abort',stop,{once:true});
      try{
        const next=new Map();
        for(let start=0;start<wanted.length;start+=40){
          const rows=await transport.metadata(kind,thread,wanted.slice(start,start+40),{signal:active.signal});
          if(version!==revision||active.signal.aborted)return snapshot();
          for(const row of rows)if(wantedSet.has(row.target))next.set(row.target,Object.freeze({id:row.id,durationMs:row.durationMs}));
        }
        if(version!==revision||active.signal.aborted)return snapshot();
        records=next;onChanged(snapshot());return snapshot();
      }catch(error){
        if(active.signal.aborted||version!==revision)return snapshot();
        // Authorization loss must erase every private grant immediately. A
        // transient network failure may keep only grants for still-present rows.
        if([401,403,404].includes(error?.status))records.clear();
        else records=new Map([...records].filter(([target])=>wantedSet.has(target)));
        onChanged(snapshot());throw error;
      }finally{
        signal.removeEventListener('abort',stop);caller?.removeEventListener('abort',stop);
        if(request===active)request=undefined;
      }
    },
    async send(blob,{signal:caller}={}){
      signal.throwIfAborted?.();caller?.throwIfAborted?.();
      if(!(blob instanceof Blob))throw new TypeError('Voice blob required.');
      let clientId=clients.get(blob);
      if(!clientId){clientId=makeId();clients.set(blob,clientId);}
      const result=await scoped(caller,active=>transport.send(kind,thread,clientId,blob,{signal:active}));
      onChanged(snapshot());
      return result;
    },
    async read(target,{signal:caller}={}){
      const record=records.get(String(target));
      if(!record)throw Object.assign(new Error('Voice message unavailable.'),{status:404});
      const value=await scoped(caller,active=>transport.read(record.id,{signal:active}));
      signal.throwIfAborted?.();caller?.throwIfAborted?.();
      if(records.get(String(target))?.id!==record.id)throw Object.assign(new Error('Voice message unavailable.'),{status:404});
      return value;
    },
    async revoke(target,{signal:caller}={}){
      const key=String(target),record=records.get(key);
      if(!record)throw Object.assign(new Error('Voice message unavailable.'),{status:404});
      await scoped(caller,active=>transport.revoke(record.id,{signal:active}));
      records.delete(key);onChanged(snapshot());
    },
  });
}
