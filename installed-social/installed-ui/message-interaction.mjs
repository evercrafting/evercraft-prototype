export function timeLabel(value, locale) {
  if(!value || !Number.isFinite(Date.parse(value)))return '';
  return new Intl.DateTimeFormat(locale,{hour:'numeric',minute:'2-digit'}).format(new Date(value));
}
export function conversationPreview(row) {
  const body = typeof row?.body==='string' ? row.body.replace(/\s+/g,' ').trim() : '';
  return body ? (row.mine ? 'You: ' : '')+body : 'Start a conversation';
}
// Per-conversation outbox. Rows are created the moment Send is tapped and stay visible (below everything the
// server has confirmed) until the thread the server returns contains them, matched by the client-generated key
// (the idempotency key the server dedupes on). Two independent lanes, 'text' and 'media', each strictly in order:
// a long photo upload never holds back text, and a failed row holds only its own lane until Retry.
export function messageOutbox({newId=()=>crypto.randomUUID(),now=()=>new Date().toISOString(),max=12}={}) {
  let records=[];
  return {
    add(text){
      const body=typeof text==='string'?text.trim():'';
      if(!body||body.length>2000||records.length>=max)return null;
      const row={key:newId(),kind:'text',body,sent_at:now(),state:'pending',attempts:0};
      records.push(row);
      return row;
    },
    // draft: {clientId,file,type,width,height,thumb,url}. clientId is the idempotency key for retries.
    addMedia(draft,caption=''){
      const body=typeof caption==='string'?caption.trim():'';
      if(!draft?.clientId||!draft.file||body.length>2000||records.length>=max||records.some(row=>row.key===draft.clientId))return null;
      const row={key:draft.clientId,kind:'media',body,sent_at:now(),state:'pending',attempts:0,
        media:{draft,type:draft.type,width:draft.width??null,height:draft.height??null}};
      records.push(row);
      return row;
    },
    // Retry after a failure: same row, same key, so the server returns the original message if it already got it.
    pending(row){if(!records.includes(row)||row.state!=='error')return false;row.state='pending';row.attempts=0;return true;},
    complete(row,serverId){if(!records.includes(row))return;row.serverId=serverId;row.state='sent';row.inflight=false;},
    failed(row){if(records.includes(row)){row.state='error';row.inflight=false;}},
    // Next row of a lane that should go to the server now. Strict FIFO: a failed row blocks later rows of its own lane.
    next(kind){
      for(const row of records){
        if(row.kind!==kind||row.state==='sent')continue;
        if(row.state==='error'||row.inflight)return null;
        return row;
      }
      return null;
    },
    visible(serverRows){
      records=records.filter(row=>!serverRows.some(item=>item.id===row.serverId||item.client_id===row.key));
      return records.slice();
    },
    find(key){return records.find(row=>row.key===key)||null;},
    get size(){return records.length;},
    clear(){records=[];},
  };
}
export function privateThreadMemory(max=6, now=Date.now) {
  const maxAge=20000;
  const fresh=record=>record&&now()-record.savedAt<maxAge?record.value:undefined;
  let generation=null;
  const threads=new Map(), boxes=new Map();
  let conversations;
  const visibleEpoch=status=>status?.state==='signed-in'&&Number.isSafeInteger(status.generation)?status.generation:null;
  function clear(){for(const box of boxes.values())box.clear();threads.clear();boxes.clear();conversations=undefined;generation=null;}
  function check(status){
    const epoch=visibleEpoch(status);
    if(epoch!==generation){clear();generation=epoch;}
    return epoch!==null;
  }
  function limit(items){if(items.size>max)items.delete(items.keys().next().value);}
  return {
    clear,check,
    list(status){return check(status)?fresh(conversations):undefined;},
    writeList(status,rows){if(check(status))conversations={value:rows,savedAt:now()};},
    get(status,peer){return check(status)?fresh(threads.get(peer)):undefined;},
    put(status,peer,value){if(check(status)){threads.delete(peer);threads.set(peer,{value,savedAt:now()});limit(threads);}},
    drop(status,peer){if(check(status))threads.delete(peer);},
    outbox(status,peer){
      if(!check(status))return messageOutbox();
      if(!boxes.has(peer)){boxes.set(peer,messageOutbox());if(boxes.size>max){const first=boxes.keys().next().value;boxes.get(first)?.clear();boxes.delete(first);}}
      return boxes.get(peer);
    },
  };
}
