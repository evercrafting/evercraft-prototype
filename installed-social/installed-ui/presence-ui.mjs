// Local fixture adapter. No endpoint, feature flag, or connection to real accounts.
const labels = Object.freeze({online:'Online',idle:'Idle',dnd:'Do Not Disturb',invisible:'Invisible'});
const visibleStates=new Set(['online','idle','dnd']);
const surfaces=new Set(['friends','inbox','dm','profile']);
const ownState=status=>Object.hasOwn(labels,status);
const active=(host,session)=>host.isConnected&&!session.signal.aborted&&session.isCurrent();
function element(doc,tag,text,parent){
  const node=doc.createElement(tag);
  if(text)node.textContent=text;
  parent.append(node);
  return node;
}
export function mountPeerPresence({host,surface,peer,session,source}){
  if(!surfaces.has(surface)||!peer||!active(host,session)||!source)return ()=>{};
  const doc=host.ownerDocument;
  let badge, timer;
  function clear(){
    doc.defaultView.clearTimeout(timer);
    badge?.remove();
    badge=null;
  }
  function update(snapshot){
    clear();
    // Only the supplied, account-scoped reader can assert eligibility.
    if(!active(host,session)||doc.hidden||snapshot?.peer!==peer||
      snapshot.allowed!==true||!visibleStates.has(snapshot.status))return;
    const ttl=snapshot.expiresAt-Date.now();
    if(!Number.isFinite(ttl)||ttl<=0||ttl>30_000)return;
    badge=element(doc,'span',null,host);
    badge.className='ec-presence-badge';
    badge.dataset.presence=snapshot.status;
    const label=element(doc,'span',labels[snapshot.status],badge);
    label.className='ec-presence-text';
    timer=doc.defaultView.setTimeout(clear,ttl);
  }
  const detach=source.subscribe(peer,update);
  const redact=()=>{if(doc.hidden)clear();};
  const stop=()=>{clear();detach?.();doc.removeEventListener('visibilitychange',redact);session.signal.removeEventListener('abort',stop);};
  doc.addEventListener('visibilitychange',redact);
  session.signal.addEventListener('abort',stop,{once:true});
  return stop;
}
export async function mountPresencePicker({host,session,source}){
  if(!source||!active(host,session))return;
  const current=await Promise.resolve().then(()=>source.readSelf()).catch(()=>null);
  if(!ownState(current)||!active(host,session))return;
  const doc=host.ownerDocument;
  const field=element(doc,'fieldset',null,host);
  field.className='ec-presence-picker';
  element(doc,'legend','Online status',field);
  const hint=element(doc,'p','Invisible makes you appear offline to friends.',field);
  hint.className='ec-presence-hint';
  const inputLabel=element(doc,'label','Change status',field);
  const select=element(doc,'select',null,inputLabel);
  for(const [value,label] of Object.entries(labels)){
    const choice=element(doc,'option',label,select);
    choice.value=value;
  }
  select.value=current;
  let confirmed=current;
  const message=element(doc,'p',null,field);
  message.setAttribute('role','status');
  select.addEventListener('change',async()=>{
    if(select.disabled||!active(host,session)||!ownState(select.value))return;
    const chosen=select.value;
    select.value=confirmed;
    select.disabled=true;
    message.textContent='Saving status…';
    try{
      if(await source.setSelf(chosen)!=='saved')throw Error('Write not confirmed');
      if(!active(host,session))return;
      const saved=await source.readSelf();
      if(!active(host,session))return;
      if(saved!==chosen)throw Error('Readback did not match');
      confirmed=saved;
      message.textContent='Status saved.';
    }catch{
      if(active(host,session))message.textContent='Couldn’t confirm the change. Try again.';
    }finally{
      if(active(host,session)){select.disabled=false;select.value=confirmed;}
    }
  },{signal:session.signal});
  session.signal.addEventListener('abort',()=>field.remove(),{once:true});
}
