import {createPeerAvatarView} from './avatar-view.mjs';

// Friends and Messages rows. The host marks each row's initials slot with data-friend-avatar (the initials) and
// data-friend-avatar-peer (the verified peer id from the server's friend or thread list). This attribute is separate
// from the conversation's data-peer-avatar slots, so a list row can never show the open conversation's avatar.
// One view per peer per list lifetime: re-rendering rows reuses it instead of fetching again. A peer is fetched
// only once one of its rows is near the screen, a few at a time; anything but a friend's grant keeps the initials.
// Nothing verified is kept to be resurrected later (#44 7610206417):
// - a peer whose rows all leave the screen is erased and its pending work cancelled; coming back is a fresh,
//   authorized read (grant first) before any picture is shown;
// - a peer whose rows leave the list (unfriended, filtered out by the server) is forgotten at once: queued reads
//   are dropped and the in-flight read aborted, so a later rerender cannot restore the old picture;
// - a recycled row (the same element now for another friend) erases and needs a new grant;
// - revalidate() re-reads only the small grant for rows on screen: no grant, or an explicit authorization denial
//   (401/403/404), erases now; a changed grant refetches; an unchanged one does nothing; a transient failure keeps
//   what was verified.
const peerId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const grantKey=grant=>grant&&typeof grant.kind==='string'&&typeof grant.asset_ref==='string'?grant.kind+':'+grant.asset_ref:null;
export const deniedGrant=error=>[401,403,404].includes(error?.status);
export function bindListAvatars({root,enabled=false,signal,concurrency=3,...services}={}){
  if(!enabled||!root||!signal||signal.aborted||typeof services.getGrant!=='function')return null;
  const env=root.ownerDocument.defaultView, peers=new Map(), queue=[], slotPeer=new WeakMap();
  let running=0;
  const live=entry=>!signal.aborted&&peers.get(entry.peer)===entry&&!entry.work.signal.aborted;
  const pump=()=>{
    while(running<concurrency&&queue.length&&!signal.aborted){
      const {entry,work,run}=queue.shift();
      if(!live(entry)||entry.work!==work)continue;   // cancelled while queued
      running++;
      void run(work.signal).catch(()=>{}).finally(()=>{running--;pump();});
    }
  };
  const enqueue=(entry,run)=>{queue.push({entry,work:entry.work,run});pump();};
  // Stop everything pending for a peer and erase what it shows (initials).
  const cancel=entry=>{
    entry.work.abort();entry.work=new AbortController();
    for(let i=queue.length-1;i>=0;i--)if(queue[i].entry===entry)queue.splice(i,1);
    entry.requested=false;entry.shown=undefined;entry.view.clear();
  };
  const create=peer=>{
    const entry={peer,requested:false,shown:undefined,slots:new Set(),work:new AbortController()};
    // Remember which grant the view last applied, so revalidation can compare without touching the image.
    const getGrant=async(p,options)=>{const work=entry.work;const g=await services.getGrant(p,options);if(entry.work===work)entry.shown=grantKey(g);return g;};
    entry.view=createPeerAvatarView({enabled:true,signal,...services,getGrant});
    return entry.view?entry:null;
  };
  const load=entry=>{if(entry.requested||signal.aborted)return;entry.requested=true;enqueue(entry,()=>entry.view.refresh(entry.peer));};
  const onScreen=new Set();
  const visible=peer=>!seen||[...onScreen].some(slot=>slot.isConnected&&slot.dataset.friendAvatarPeer===peer);
  const seen=env.IntersectionObserver?new env.IntersectionObserver(items=>{
    const left=new Set();
    for(const item of items){
      const peer=item.target.dataset.friendAvatarPeer;
      if(!item.isIntersecting){onScreen.delete(item.target);if(item.target.isConnected)left.add(peer);continue;}
      onScreen.add(item.target);
      const entry=peers.get(peer);
      if(entry)load(entry);
    }
    // Rows that scrolled away (not rows replaced by a rerender): erase so nothing stale comes back on screen.
    for(const peer of left){const entry=peers.get(peer);if(entry?.requested&&!visible(peer))cancel(entry);}
  },{rootMargin:'200px 0px'}):null;
  const watched=new Set();
  const forget=peer=>{const entry=peers.get(peer);if(!entry)return;cancel(entry);peers.delete(peer);entry.view.syncSlots([]);entry.slots.clear();};
  const sync=()=>{
    if(signal.aborted)return;
    const slots=new Map(), recycled=new Set();
    for(const slot of root.querySelectorAll('[data-friend-avatar][data-friend-avatar-peer]')){
      const peer=slot.dataset.friendAvatarPeer;
      if(!peerId.test(peer))continue;
      const before=slotPeer.get(slot);
      if(before!==undefined&&before!==peer)recycled.add(slot);
      slotPeer.set(slot,peer);
      if(!slots.has(peer))slots.set(peer,[]);
      slots.get(peer).push([slot,slot.dataset.friendAvatar]);
    }
    // Rows gone from the server's list: erase now; a returning row starts from a fresh, authorized read.
    for(const peer of [...peers.keys()])if(!slots.has(peer))forget(peer);
    for(const peer of slots.keys())if(!peers.has(peer)){const entry=create(peer);if(entry)peers.set(peer,entry);}
    // A recycled row: erase what the new friend may show and re-observe the element for a fresh read.
    for(const slot of recycled){
      const entry=peers.get(slot.dataset.friendAvatarPeer);
      if(entry?.requested)cancel(entry);
      if(watched.delete(slot)){seen?.unobserve(slot);onScreen.delete(slot);}
    }
    // Detach slots first, then attach, so a row moving between friends never keeps the previous friend's fallback.
    for(const [peer,entry] of peers)entry.view.syncSlots((slots.get(peer)||[]).filter(([slot])=>entry.slots.has(slot)&&!recycled.has(slot)));
    for(const [peer,entry] of peers){const next=slots.get(peer)||[];entry.view.syncSlots(next);entry.slots=new Set(next.map(([slot])=>slot));}
    for(const slot of watched)if(!slot.isConnected){seen?.unobserve(slot);watched.delete(slot);onScreen.delete(slot);}
    for(const [peer,entries] of slots){
      const entry=peers.get(peer);
      if(!entry)continue;
      if(!seen){load(entry);continue;}
      for(const [slot] of entries)if(!watched.has(slot)){watched.add(slot);seen.observe(slot);}
    }
  };
  const revalidate=()=>{
    if(signal.aborted||root.ownerDocument.hidden)return;
    for(const entry of peers.values()){
      // Rows never loaded keep their first visible read; off-screen rows were erased and reload when they return.
      if(!entry.requested||!visible(entry.peer))continue;
      enqueue(entry,async work=>{
        let grant;
        try{grant=await services.getGrant(entry.peer,{signal:work});}
        catch(error){if(!deniedGrant(error)||!live(entry)||entry.work.signal!==work)return;grant=null;} // transient: keep what is verified
        if(!live(entry)||entry.work.signal!==work)return;
        const key=grantKey(grant);
        if(!key){entry.shown=null;entry.view.clear();return;}  // stopped sharing, no longer a friend, or denied: initials now
        if(key!==entry.shown)await entry.view.refresh(entry.peer);
      });
    }
  };
  const observer=new env.MutationObserver(sync);
  observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-friend-avatar-peer','data-friend-avatar']});
  signal.addEventListener('abort',()=>{observer.disconnect();seen?.disconnect();for(const entry of peers.values())entry.work.abort();watched.clear();onScreen.clear();queue.length=0;},{once:true});
  sync();
  return {
    revalidate,
    forget,
    refresh(){
      if(signal.aborted)return;
      // Observing again delivers a fresh intersection record, so only rows near the screen refetch.
      for(const entry of peers.values()){entry.work.abort();entry.work=new AbortController();entry.requested=false;}
      for(const slot of watched)seen?.unobserve(slot);
      watched.clear();onScreen.clear();queue.length=0;sync();
    },
    clear(){for(const entry of peers.values())entry.view.clear();},
  };
}

// The open one-to-one thread: same rule on the thread's existing refresh path. Wrap the grant read passed to
// bindConversationAvatar with track(), then call revalidate() after each authorized refresh.
export function threadAvatarRevalidator({getGrant,binding}){
  let shown;
  return {
    track:async(peer,options)=>{const g=await getGrant(peer,options);shown=grantKey(g);return g;},
    async revalidate(peer,{signal}={}){
      const target=binding();
      if(!target||signal?.aborted)return;
      let grant;
      try{grant=await getGrant(peer,{signal});}catch(error){if(!deniedGrant(error))return;grant=null;} // denial erases; transient keeps
      if(signal?.aborted)return;
      const key=grantKey(grant);
      if(!key){shown=null;target.clear();return;}
      if(key!==shown)await target.refresh();
    },
  };
}
