/* Realtime wake-ups for open chats over the private event long-poll (GET /account/social/events).
 * The server only says "something you can see changed" with an opaque counter. Subscribers react by running
 * their ordinary authorized fetch, so a wake-up can never carry or leak message content.
 *
 * - One loop per account, shared by every open chat; it runs only while somebody is subscribed and the page is visible.
 * - Every (re)connect first reports 'connect' so subscribers catch up from the server (nothing is replayed from a cache).
 * - Failures back off with jitter (1s up to 15s). A 429 honors Retry-After. 401 and 403 stop the loop: the account is gone.
 * - If the long-poll is unavailable (404 from an older server), the loop stops quietly and subscribers keep their own polling.
 * - Dozing: after idleMs (5 min) with no tap, key or scroll, the loop waits dozeGapMs (40 s) between long-polls, so an
 *   untouched open chat costs about a third of the server time and requests (new messages still land within ~1 min).
 *   Any input ends the doze at once and reconnects with 'connect', so the chat catches up immediately.
 */
export function createActivityFeed({request,signal,env=globalThis,sleep,random=Math.random,now=Date.now,idleMs=300000,dozeGapMs=40000}={}){
  if(typeof request!=='function')return null;
  const doc=env.document, subscribers=new Set();
  const wait=sleep||((ms,abort)=>new Promise(resolve=>{
    const timer=setTimeout(resolve,ms);abort?.addEventListener('abort',()=>{clearTimeout(timer);resolve();},{once:true});
  }));
  let loop=null, stop=null, online=false, unavailable=false, lastInput=now(), dozing=false, wake=null;
  const touched=()=>{lastInput=now();if(dozing){dozing=false;wake?.abort();}};
  const emit=kind=>{for(const fn of [...subscribers]){try{fn(kind);}catch{/* one listener never stops the others */}}};
  const visible=()=>!doc||doc.visibilityState!=='hidden';
  async function run(abort){
    try{await poll(abort);}finally{online=false;dozing=false;}
  }
  async function poll(abort){
    let cursor=null, failures=0;
    while(!abort.aborted&&subscribers.size&&visible()){
      if(env.navigator?.onLine===false){online=false;await wait(1000,abort);continue;}
      try{
        const response=await request({cursor,signal:abort});
        if(abort.aborted)return;
        if(response.status===404){unavailable=true;online=false;return;}
        if(response.status===401||response.status===403){online=false;return;}
        if(response.status===429){online=false;const after=Number(response.headers.get('Retry-After'));await wait(Math.min(60,Math.max(2,after||10))*1000,abort);continue;}
        if(!response.ok)throw Object.assign(Error('events'),{status:response.status});
        const body=await response.json();
        if(abort.aborted)return;
        if(typeof body?.cursor!=='string'||typeof body.changed!=='boolean')throw Error('events shape');
        failures=0;
        if(cursor===null||!online){online=true;cursor=body.cursor;emit('connect');continue;}
        cursor=body.cursor;
        if(body.changed)emit('change');
        if(now()-lastInput>=idleMs){
          dozing=true;wake=new AbortController();
          const gap=wake;const onStop=()=>gap.abort();abort.addEventListener('abort',onStop,{once:true});
          await wait(dozeGapMs,gap.signal);abort.removeEventListener('abort',onStop);
          if(abort.aborted)return;
          if(!dozing){cursor=null;online=false;} // woken by input: reconnect so subscribers catch up now
        }else dozing=false;
      }catch(error){
        if(abort.aborted)return;
        online=false;failures++;
        await wait(Math.min(15000,1000*2**Math.min(failures-1,4))*(0.75+random()*0.5),abort);
        cursor=null; // after any failure, report 'connect' again so subscribers catch up
      }
    }
  }
  function ensure(){
    if(loop){if(stop?.signal.aborted)void loop.then(ensure);return;}
    if(!subscribers.size||unavailable||signal?.aborted||!visible())return;
    stop=new AbortController();
    const mine=stop;
    loop=run(mine.signal).finally(()=>{if(stop===mine){loop=null;stop=null;}});
  }
  function halt(){stop?.abort();}
  doc?.addEventListener?.('visibilitychange',()=>{if(!visible())halt();else{unavailable=false;ensure();}});
  env.addEventListener?.('online',()=>{halt();setTimeout(ensure,0);});
  for(const type of ['pointerdown','keydown','touchstart','wheel'])doc?.addEventListener?.(type,touched,{passive:true,capture:true});
  signal?.addEventListener('abort',()=>{halt();subscribers.clear();},{once:true});
  return {
    get connected(){return online;},
    get dozing(){return dozing;},
    subscribe(fn){
      if(typeof fn!=='function'||signal?.aborted)return ()=>{};
      subscribers.add(fn);ensure();
      return ()=>{subscribers.delete(fn);if(!subscribers.size)halt();};
    },
  };
}
