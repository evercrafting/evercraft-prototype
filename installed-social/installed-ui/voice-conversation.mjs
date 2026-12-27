// Connect the existing recorder to a single verified, visible conversation.
// Audio is never in browser storage or the ordinary history cache. Only a
// user-initiated play request downloads one currently authorized clip.
import {createVoiceThread} from './voice-thread.mjs';
import {mountVoice,voicePlayer} from './voice-note.mjs';
const labelTime=ms=>Math.floor(Math.ceil(ms/1000)/60)+':'+String(Math.ceil(ms/1000)%60).padStart(2,'0');

export function mountVoiceConversation({enabled=false,kind,thread,transport,signal,scroll,onDelivery=()=>{},onError=()=>{},clock=Date.now}={}){
  if(enabled!==true||signal?.aborted)return null;
  const doc=scroll.ownerDocument,env=doc.defaultView;
  let entries=new Map(),verified=false,signature='',checkedAt=-Infinity,pending=null,player=null;
  const nodes=new Map(),actions=new Map();
  const voice=createVoiceThread({enabled:true,kind,thread,transport,signal,onChanged:()=>paint()});
  const live=()=>!signal.aborted;
  const target=id=>String(id);
  function layout(fn){
    if(!scroll.isConnected){fn();return;}
    const bottom=scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<28;
    const top=scroll.getBoundingClientRect().top;
    const anchor=bottom?null:[...scroll.querySelectorAll('[data-message-id],[data-seq]')].find(row=>row.getBoundingClientRect().bottom>top);
    const old=anchor?.getBoundingClientRect().top;
    fn();
    if(bottom)scroll.scrollTop=scroll.scrollHeight;
    else if(anchor?.isConnected)scroll.scrollTop+=anchor.getBoundingClientRect().top-old;
  }
  const disposePlayer=()=>{
    const old=player;player=null;
    if(!old)return;
    old.active.abort();
    void old.context?.close().catch(()=>{});
    if(old.slot.isConnected&&nodes.get(old.id)?.slot===old.slot&&voice.get(old.id))showIdle(old.id,old.slot);
  };
  function clearNode(id){
    const node=nodes.get(id);
    if(!node)return;
    nodes.delete(id);
    if(player?.id===id)disposePlayer();
    node.slot.remove();
  }
  function showIdle(id,slot,reason=''){
    const record=voice.get(id);if(!record||!slot.isConnected)return;
    const play=doc.createElement('button');
    play.type='button';play.className='ec-voice-load';play.setAttribute('aria-label',reason?'Retry voice message':'Play voice message');
    play.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M8 5.5v13l11-6.5Z" stroke-linejoin="round"/></svg>';
    const duration=doc.createElement('span');duration.className='ec-voice-duration';duration.textContent=labelTime(record.durationMs);
    const copy=doc.createElement('span');copy.className='ec-voice-caption';copy.textContent=reason||'Play audio';
    slot.replaceChildren(play,copy,duration);
    play.onclick=()=>void load(id,slot);
  }
  async function load(id,slot){
    if(!live()||doc.hidden||!voice.get(id)||nodes.get(id)?.slot!==slot)return;
    if(player?.id===id)return;
    disposePlayer();
    const active=new AbortController();
    const p=player={id,slot,active,context:null};
    try{
      const context=p.context=new env.AudioContext();
      // Request audio activation during the explicit tap, never after the network.
      const resumed=context.resume();
      resumed.catch(()=>{});
      const status=doc.createElement('span');status.setAttribute('role','status');status.textContent='Loading voice…';
      slot.replaceChildren(status);
      const data=await voice.read(id,{signal:active.signal});
      if(player!==p||!live()||doc.hidden||!slot.isConnected||!voice.get(id))return;
      const buffer=context.createBuffer(1,data.samples.length,data.sampleRate);
      buffer.copyToChannel(data.samples,0);
      slot.replaceChildren();
      const controls=voicePlayer(slot,context,buffer,active.signal);
      if(player===p&&live()&&!doc.hidden)void controls?.play();
    }catch(error){
      if(player!==p||!live())return;
      disposePlayer();
      if([401,403,404].includes(error?.status)){
        slot.replaceChildren();const status=doc.createElement('span');status.textContent='Voice message unavailable';status.setAttribute('role','status');slot.append(status);
        void refresh({force:true}).catch(()=>{});
      }else showIdle(id,slot,'Could not load. Retry.');
    }finally{
      if(player===p&&(!live()||doc.hidden||!slot.isConnected))disposePlayer();
    }
  }
  function paint(){
    if(!live())return;
    const remove=[...nodes].filter(([id,n])=>!entries.has(id)||entries.get(id).host!==n.host||voice.get(id)?.id!==n.attachment);
    const replaced=new Set(remove.map(([id])=>id));
    const add=[...entries].filter(([id,item])=>(!nodes.has(id)||replaced.has(id))&&item.host.isConnected&&voice.get(id));
    if(!remove.length&&!add.length)return;
    layout(()=>{
      for(const [id] of remove)clearNode(id);
      for(const [id,item] of add){
        const grant=voice.get(id);if(!grant)continue;
        const slot=doc.createElement('div');slot.className='ec-voice-clip';slot.dataset.voiceMessage=id;
        item.host.append(slot);nodes.set(id,{host:item.host,slot,attachment:grant.id});showIdle(id,slot);
      }
    });
  }
  async function refresh({force=false}={}){
    if(!verified||!live())return;
    const keys=[...entries.keys()].join(',');
    if(!force&&keys===signature&&(pending||clock()-checkedAt<12000))return pending;
    signature=keys;checkedAt=clock();
    const request=voice.sync([...entries.values()].map(x=>({id:x.id,body:x.body})));
    pending=request;
    try{await request;}
    catch{if(live())checkedAt=-Infinity;}
    finally{if(pending===request)pending=null;}
  }
  function observe(rows){
    if(!live())return;
    entries=new Map(rows.filter(x=>!x.optimistic&&!x.removed_at&&x.body==='Voice message'&&x.id!=null&&x.host)
      .map(x=>[target(x.id),{...x,id:target(x.id)}]));
    for(const id of actions.keys())if(!entries.has(id))actions.delete(id);
    paint();void refresh();
  }
  function action(id,mine){
    if(!mine)return null;
    const key=target(id);
    if(!actions.has(key))actions.set(key,{
      get revoke(){
        if(!entries.has(key)||!voice.get(key)||!live())return undefined;
        return async()=>{
          if(!entries.has(key)||!voice.get(key)||!live())return;
          try{
            await voice.revoke(key);
            if(live())void Promise.resolve().then(onDelivery).catch(()=>{});
          }catch{if(live())onError('Could not delete the voice message. Try again.');}
        };
      },
    });
    return actions.get(key);
  }
  function composer(form,canRecord=()=>true){
    if(!live())return null;
    // A cached direct thread is not yet admitted. Hide the recorder until the
    // current friend/membership read confirms this exact conversation.
    const row=mountVoice(form,{signal,canRecord:()=>verified&&canRecord(),send:async(blob,caller)=>{
      if(!verified||!canRecord())throw Error('Conversation unavailable');
      const receipt=await voice.send(blob,{signal:caller});
      if(live())void Promise.resolve().then(onDelivery).catch(()=>{});
      return receipt;
    }});
    if(row)row.hidden=!verified;
    return row;
  }
  let composerRow;
  const authorize=()=>{if(!live()||verified)return;verified=true;if(composerRow)composerRow.hidden=false;void refresh({force:true});};
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)disposePlayer();else void refresh({force:true});},{signal});
  env.addEventListener('pagehide',disposePlayer,{signal});
  signal.addEventListener('abort',()=>{
    disposePlayer();for(const id of nodes.keys())clearNode(id);entries.clear();actions.clear();
  },{once:true});
  return {observe,authorize,refresh,action,composer:(form,canRecord)=>composerRow=composer(form,canRecord)};
}
