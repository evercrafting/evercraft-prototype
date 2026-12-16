const peerStates = new Set(['online','idle','dnd']);
const ownerStates = new Set([...peerStates,'invisible']);
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const token = /^[\w-]{43}$/;
const protocol = 'evercraft-presence.v1';

// Scope every projection and mutation to one foreground authenticated socket.
export function mountPresenceLifecycle({client,session,document,window,now=Date.now}) {
  const api=client?.presence;
  if(!api || session.signal.aborted)return null;
  const listeners=new Map(), availability=new Set();
  let connection,retry,attempt=0;
  const visible=()=>!session.signal.aborted&&session.isCurrent()&&!document.hidden&&window.navigator.onLine!==false;
  const valid=c=>connection===c&&visible();
  function publish(c){
    if(c)c.validUntil=now()+24_000;
    for(const [peer,subs] of listeners)for(const notify of subs){
      const status=c?.projection?.get(peer);
      notify(status?{peer,status,allowed:true,expiresAt:c.validUntil}:null);
    }
  }
  function clear(){
    window.clearTimeout(retry);
    const c=connection;connection=null;
    if(c){
      for(const t of [c.timer,c.beat,c.idle])window.clearTimeout(t);
      c.abort.abort();c.finish(false);c.ws?.close();
    }
    publish(null);
    for(const notify of availability)notify(false);
  }
  function lost(c){
    if(connection!==c)return;
    clear();
    if(visible())retry=window.setTimeout(open,Math.min(15_000,1000*2**Math.min(attempt++,4)));
  }
  async function project(c){
    const scope=++c.request;
    c.projection=null;publish(null);
    try{
      const rows=await api.readPeers(c.abort.signal);
      if(!valid(c)||scope!==c.request)return;
      if(!Array.isArray(rows))throw Error('invalid projection');
      const map=new Map();
      for(const row of rows){
        if(!uuid.test(row?.peer||'')||!peerStates.has(row.state)||map.has(row.peer))throw Error('invalid projection');
        map.set(row.peer,row.state);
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
      if(send(c,{t:'beat'})){deadline(c,11_000);heartbeat(c);}
    },12_000);
  }
  async function open(){
    if(!visible()||connection)return;
    const c={abort:new AbortController(),request:0,ready:false,revision:-1};
    c.admission=new Promise(resolve=>{c.finish=resolve;});
    connection=c;
    deadline(c,10_000);
    try{
      const ticket=await api.ticket(c.abort.signal);
      if(!valid(c))return;
      if(!token.test(ticket||''))throw Error('missing ticket');
      const ws=c.ws=api.openSocket(protocol);
      ws.addEventListener('open',()=>{if(send(c,{t:'admit',ticket}))deadline(c,6_000);});
      ws.addEventListener('close',()=>lost(c));
      ws.addEventListener('error',()=>lost(c));
      ws.addEventListener('message',event=>{
        if(!valid(c))return;
        let p;try{if(typeof event.data==='string'&&event.data.length<200)p=JSON.parse(event.data);}catch{}
        if(!p||!Number.isSafeInteger(p.revision)||p.revision<0||Object.keys(p).length!==2)return lost(c);
        if(p.kind==='ready'&&!c.ready&&p.revision===0){
          c.ready=true;c.revision=0;attempt=0;c.finish(true);
          for(const notify of availability)notify(true);
          window.clearTimeout(c.timer);heartbeat(c);idle(c);void project(c);
        }else if(p.kind==='changed'&&c.ready&&p.revision>c.revision){
          c.revision=p.revision;void project(c);
        }else if(p.kind==='alive'&&c.ready&&p.revision===c.revision){
          window.clearTimeout(c.timer);if(api.aclPushVerified===true)publish(c); // No indefinite cache without verified ACL invalidation.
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
  session.signal.addEventListener('abort',()=>{clear();listeners.clear();availability.clear();},{once:true});
  void open();
  async function own(read,state){
    const c=connection;
    if(!c||!await c.admission||!valid(c))return null;
    try{
      const value=read?await api.readSelf(c.abort.signal):await api.setSelf(state,c.abort.signal);
      if(!valid(c))return null;
      return read?(ownerStates.has(value)?value:null):(value===true?'saved':null);
    }catch{return null;}
  }
  return {
    subscribeAvailability(notify){
      if(session.signal.aborted)return ()=>{};
      availability.add(notify);notify(!!connection?.ready&&visible());
      return ()=>availability.delete(notify);
    },
    subscribe(peer,notify){
      if(session.signal.aborted||!session.isCurrent())return ()=>{};
      if(!listeners.has(peer))listeners.set(peer,new Set());
      const set=listeners.get(peer);set.add(notify);
      const status=visible()&&connection?.validUntil>now()&&connection?.projection?.get(peer);
      notify(status?{peer,status,allowed:true,expiresAt:connection.validUntil}:null);
      return ()=>{set.delete(notify);if(!set.size)listeners.delete(peer);};
    },
    readSelf:()=>own(true),
    setSelf:state=>ownerStates.has(state)?own(false,state):Promise.resolve(null),
  };
}
