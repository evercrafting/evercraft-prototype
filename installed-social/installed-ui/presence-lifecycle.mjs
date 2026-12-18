import {createCheckedObserver} from './presence-checked-observer.mjs?v=presence-checked1';
const peerStates = new Set(['online','idle','dnd']);
const ownerStates = new Set([...peerStates,'invisible']);
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const token = /^[\w-]{43}$/;
const protocol = 'evercraft-presence.v1';

// Scope every projection and mutation to one foreground authenticated socket.
export function mountPresenceLifecycle({client,session,document,window,now=Date.now}) {
  const api=client?.presence;
  if(!api || session.signal.aborted)return null;
  const listeners=new Map(), availability=new Set(), selfSubscribers=new Set();
  const makeNonce=()=>window.btoa(String.fromCharCode(...window.crypto.getRandomValues(new Uint8Array(32))))
    .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const observer=createCheckedObserver({now,nonce:makeNonce});
  let connection,retry,attempt=0;
  const visible=()=>!session.signal.aborted&&session.isCurrent()&&!document.hidden&&window.navigator.onLine!==false;
  const valid=c=>connection===c&&visible();
  function publish(c){
    if(c){
      const evidence=observer.evidence();
      c.validUntil=evidence.fresh?evidence.until:0;
      window.clearTimeout(c.projectionTimer);
      if(!evidence.fresh)c=null;
      else c.projectionTimer=window.setTimeout(()=>{if(valid(c)){c.projection=null;c.validUntil=0;publish(null);}},c.validUntil-now());
    }
    for(const [peer,subs] of listeners)for(const notify of subs){
      const status=c?.projection?.get(peer);
      notify(status?{peer,status,allowed:true,expiresAt:c.validUntil}:null);
    }
  }
  function clear(){
    window.clearTimeout(retry);
    const c=connection;connection=null;
    if(c){
      observer.close(c.ws);
      for(const t of [c.timer,c.beat,c.idle,c.projectionTimer])window.clearTimeout(t);
      c.abort.abort();c.finish(false);c.ws?.close();
    }
    publish(null);
    for(const notify of availability)notify(false);
    for(const notify of selfSubscribers)notify(null);
  }
  function lost(c){
    if(connection!==c)return;
    clear();
    if(visible())retry=window.setTimeout(open,Math.min(15_000,1000*2**Math.min(attempt++,4)));
  }
  async function project(c,frame){
    const read=observer.begin(c.ws,frame);
    if(!read)return lost(c);
    window.clearTimeout(c.projectionTimer);
    const scope=++c.request;
    c.projection=null;publish(null);
    try{
      const body=await api.readPeers(c.abort.signal);
      if(!valid(c)||scope!==c.request)return;
      const rows=observer.install(read,body);
      const map=new Map();
      for(const row of rows){
        const peer=typeof row?.peer==='string'?row.peer.toLowerCase():'';
        if(!uuid.test(peer)||Object.keys(row).length!==2||!peerStates.has(row.state)||map.has(peer))throw Error('invalid projection');
        map.set(peer,row.state);
      }
      c.projection=map;publish(c);
    }catch{if(valid(c)&&scope===c.request)lost(c);}
  }
  function send(c,data){
    if(!valid(c)||c.ws?.readyState!==1)return false;
    try{c.ws.send(JSON.stringify(data));return true;}catch{lost(c);return false;}
  }
  function deadline(c,ms){window.clearTimeout(c.timer);c.timer=window.setTimeout(()=>lost(c),ms);}
  function idle(c){
    window.clearTimeout(c.idle);
    c.idle=window.setTimeout(()=>{
      if(valid(c)&&c.ready&&send(c,{t:'activity',state:'idle'}))c.inactive=true;
    },300_000);
  }
  function activity(){
    const c=connection;
    if(!c?.ready||!valid(c))return;
    if(now()-(c.lastActivitySent??-Infinity)>=1_000&&send(c,{t:'activity',state:'active'})){c.lastActivitySent=now();c.inactive=false;}
    idle(c);
  }
  function heartbeat(c){
    c.beat=window.setTimeout(()=>{
      let beat;try{beat=observer.beat(c.ws);}catch{return lost(c);}
      if(!beat)return lost(c);
      if(send(c,beat)){deadline(c,11_000);heartbeat(c);}
    },12_000);
  }
  async function open(){
    if(!visible()||connection)return;
    const c={abort:new AbortController(),request:0,selfRead:0,ready:false,revision:-1};
    c.admission=new Promise(resolve=>{c.finish=resolve;});
    connection=c;
    deadline(c,10_000);
    try{
      const ticket=await api.ticket(c.abort.signal);
      if(!valid(c))return;
      if(!token.test(ticket||''))throw Error('missing ticket');
      const ws=c.ws=api.openSocket(protocol);
      observer.open(ws);
      ws.addEventListener('open',()=>{if(send(c,{t:'admit',ticket}))deadline(c,6_000);});
      ws.addEventListener('close',()=>lost(c));
      ws.addEventListener('error',()=>lost(c));
      ws.addEventListener('message',event=>{
        if(!valid(c))return;
        let p;try{if(typeof event.data==='string'&&event.data.length<200)p=JSON.parse(event.data);}catch{}
        if(p?.kind==='projection-current'){
          if(!observer.receive(ws,p))return lost(c);
          window.clearTimeout(c.timer);publish(c);return;
        }
        if(!p||!Number.isSafeInteger(p.revision)||p.revision<0||Object.keys(p).length!==2)return lost(c);
        if(p.kind==='ready'&&!c.ready&&p.revision===0){
          c.ready=true;c.revision=0;attempt=0;c.finish(true);
          for(const notify of availability)notify(true);
          window.clearTimeout(c.timer);heartbeat(c);idle(c);void project(c,p);void refreshSelf(c);
        }else if(p.kind==='changed'&&c.ready&&p.revision>c.revision){
          c.revision=p.revision;void project(c,p);void refreshSelf(c);
        }else if(p.kind==='alive'&&c.ready&&p.revision===c.revision){
          window.clearTimeout(c.timer); // Plain liveness cannot extend a peer projection.
        }else lost(c);
      });
    }catch{lost(c);}
  }
  const options={signal:session.signal};
  const wake=()=>{clear();void open();};
  document.addEventListener('visibilitychange',wake,options);
  window.addEventListener('offline',clear,options);
  window.addEventListener('online',wake,options);
  for(const name of ['pointerdown','keydown','touchstart','scroll'])document.addEventListener(name,activity,{...options,passive:true,capture:true});
  session.signal.addEventListener('abort',()=>{clear();listeners.clear();availability.clear();selfSubscribers.clear();},{once:true});
  void open();
  async function own(read,state){
    const c=connection;
    if(!c||!await c.admission||!valid(c))return null;
    try{
      const value=read?await api.readSelf(c.abort.signal):await api.setSelf(state,c.abort.signal);
      if(!valid(c))return null;
      return read?(ownerStates.has(value?.state)&&
        (value.effective===value.state||value.state==='online'&&value.effective==='idle')?value:null):(value===true?'saved':null);
    }catch{return null;}
  }
  async function refreshSelf(c){
    const read=++c.selfRead;
    const value=await own(true);
    if(valid(c)&&read===c.selfRead){c.self=value;for(const notify of selfSubscribers)notify(value);}
  }
  return {
    subscribeSelf(notify){
      if(session.signal.aborted)return ()=>{};
      selfSubscribers.add(notify);notify(connection?.ready&&visible()?connection.self??null:null);
      return ()=>selfSubscribers.delete(notify);
    },
    subscribeAvailability(notify){
      if(session.signal.aborted)return ()=>{};
      availability.add(notify);notify(!!connection?.ready&&visible());
      return ()=>availability.delete(notify);
    },
    subscribe(peer,notify){
      if(session.signal.aborted||!session.isCurrent())return ()=>{};
      peer=typeof peer==='string'?peer.toLowerCase():'';
      if(!uuid.test(peer))return ()=>{};
      if(!listeners.has(peer))listeners.set(peer,new Set());
      const set=listeners.get(peer);set.add(notify);
      const status=visible()&&connection?.validUntil>now()&&connection?.projection?.get(peer);
      notify(status?{peer,status,allowed:true,expiresAt:connection.validUntil}:null);
      return ()=>{set.delete(notify);if(!set.size)listeners.delete(peer);};
    },
    readSelf:()=>own(true),
    async setSelf(state){
      if(!ownerStates.has(state))return null;
      const c=connection,result=await own(false,state);
      if(result&&c&&valid(c))void refreshSelf(c);
      return result;
    },
  };
}

