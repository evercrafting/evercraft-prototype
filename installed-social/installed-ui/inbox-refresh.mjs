// Subscribe only while the account's inbox view owns this lifetime. The feed
// carries invalidation signals, never message content. All rows use authorized reads.
export function watchInbox({signal, valid, feed, read, apply, failed, env=globalThis, delays=[20000,10000,30000]}){
  const doc=env.document;
  let busy=false, again=false, stopped=false, timer, unsubscribe;
  const current=()=>!stopped&&!signal.aborted&&valid();
  const visible=()=>!doc?.hidden;
  const schedule=delay=>{
    clearTimeout(timer);
    if(current()&&visible())timer=setTimeout(wake,delay);
  };
  function stop(){
    if(stopped)return;
    stopped=true;clearTimeout(timer);unsubscribe?.();
    signal.removeEventListener('abort',stop);
    doc?.removeEventListener('visibilitychange',visibility);
    env.removeEventListener?.('online',wake);
  }
  function visibility(){
    if(visible())wake();else clearTimeout(timer);
  }
  async function wake(){
    if(!current()){stop();return;}
    if(!visible())return;
    if(busy){again=true;return;}
    clearTimeout(timer);busy=true;
    let delay=feed?.connected?delays[0]:delays[1];
    try{
      const rows=await read(signal);
      if(!current())return;
      if(!Array.isArray(rows))throw Error('Invalid conversation list');
      apply(rows);
    }catch(error){
      if(!current())return;
      const denied=[401,403,404].includes(error?.status);
      if(denied)stop();
      failed(error,denied);
      delay=delays[2];
    }finally{
      busy=false;
      // A burst triggers at most one follow-up read; avoid unbounded polling.
      if(again&&current()){again=false;schedule(250);}
      else schedule(delay);
    }
  }
  if(!current()){stop();return stop;}
  signal.addEventListener('abort',stop,{once:true});
  doc?.addEventListener('visibilitychange',visibility);
  env.addEventListener?.('online',wake);
  unsubscribe=feed?.subscribe(()=>void wake());
  schedule(delays[1]);
  return stop;
}
