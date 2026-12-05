export function timeLabel(value, locale) {
  if(!value || !Number.isFinite(Date.parse(value)))return '';
  return new Intl.DateTimeFormat(locale,{hour:'numeric',minute:'2-digit'}).format(new Date(value));
}
export function conversationPreview(row) {
  const body = typeof row?.body==='string' ? row.body.replace(/\s+/g,' ').trim() : '';
  return body ? (row.mine ? 'You: ' : '')+body : 'Start a conversation';
}
export function messageOutbox({newId=()=>crypto.randomUUID(),now=()=>new Date().toISOString()}={}) {
  let records=[];
  return {
    add(text){
      const body=typeof text==='string'?text.trim():'';
      if(!body||body.length>2000||records.length>=12)return null;
      const row={key:newId(),body,sent_at:now(),state:'pending'};
      records.push(row);
      return row;
    },
    pending(row){if(!records.includes(row)||row.state!=='error')return false;row.state='pending';return true;},
    complete(row,serverId){if(!records.includes(row))return;row.serverId=serverId;row.state='sent';},
    failed(row){if(records.includes(row))row.state='error';},
    visible(serverRows){
      records=records.filter(row=>!serverRows.some(item=>item.id===row.serverId||item.client_id===row.key));
      return records.slice();
    },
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
