import {createPeerAvatarView} from './avatar-view.mjs';

// Friends and Messages rows. The host marks each row's initials slot with data-friend-avatar (the initials) and
// data-friend-avatar-peer (the verified peer id from the server's friend or thread list). This attribute is separate
// from the conversation's data-peer-avatar slots, so a list row can never show the open conversation's avatar.
// One view per peer per list lifetime: re-rendering rows reuses it instead of fetching again. A peer is fetched
// only once one of its rows is near the screen, a few at a time; anything but a friend's grant keeps the initials.
// A peer whose rows leave the list (unfriended, filtered out by the server) is erased at once, so a later rerender
// cannot restore the old picture. revalidate() re-reads only the small grant for rows already shown: a 404 erases
// the picture immediately; a changed grant refetches; an unchanged one does nothing (no flicker, no image refetch).
const peerId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const grantKey=grant=>grant&&typeof grant.kind==='string'&&typeof grant.asset_ref==='string'?grant.kind+':'+grant.asset_ref:null;
export function bindListAvatars({root,enabled=false,signal,concurrency=3,...services}={}){
  if(!enabled||!root||!signal||signal.aborted||typeof services.getGrant!=='function')return null;
  const env=root.ownerDocument.defaultView, peers=new Map(), queue=[];
  let running=0;
  const pump=()=>{
    while(running<concurrency&&queue.length&&!signal.aborted){
      const job=queue.shift();running++;
      void job().catch(()=>{}).finally(()=>{running--;pump();});
    }
  };
  const create=peer=>{
    const entry={peer,requested:false,shown:undefined,slots:0};
    // Remember which grant the view last applied, so revalidation can compare without touching the image.
    const getGrant=async(p,options)=>{const g=await services.getGrant(p,options);entry.shown=grantKey(g);return g;};
    entry.view=createPeerAvatarView({enabled:true,signal,...services,getGrant});
    return entry.view?entry:null;
  };
  const load=entry=>{if(entry.requested||signal.aborted)return;entry.requested=true;queue.push(()=>entry.view.refresh(entry.peer));pump();};
  const onScreen=new Set();
  const seen=env.IntersectionObserver?new env.IntersectionObserver(items=>{
    for(const item of items){
      if(!item.isIntersecting){onScreen.delete(item.target);continue;}
      onScreen.add(item.target);
      const entry=peers.get(item.target.dataset.friendAvatarPeer);
      if(entry)load(entry);
    }
  },{rootMargin:'200px 0px'}):null;
  const visible=peer=>!seen||[...onScreen].some(slot=>slot.isConnected&&slot.dataset.friendAvatarPeer===peer);
  const watched=new Set();
  const forget=peer=>{const entry=peers.get(peer);if(!entry)return;peers.delete(peer);entry.view.syncSlots([]);entry.view.clear();};
  const sync=()=>{
    if(signal.aborted)return;
    const slots=new Map();
    for(const slot of root.querySelectorAll('[data-friend-avatar][data-friend-avatar-peer]')){
      const peer=slot.dataset.friendAvatarPeer;
      if(!peerId.test(peer))continue;
      if(!slots.has(peer))slots.set(peer,[]);
      slots.get(peer).push([slot,slot.dataset.friendAvatar]);
    }
    // Rows gone from the server's list: erase now; a returning row starts from a fresh, authorized read.
    for(const peer of [...peers.keys()])if(!slots.has(peer))forget(peer);
    for(const peer of slots.keys())if(!peers.has(peer)){const entry=create(peer);if(entry)peers.set(peer,entry);}
    for(const [peer,entry] of peers)entry.view.syncSlots(slots.get(peer));
    for(const slot of watched)if(!slot.isConnected){seen?.unobserve(slot);watched.delete(slot);onScreen.delete(slot);}
    for(const [peer,entries] of slots){
      const entry=peers.get(peer);
      if(!entry||entry.requested)continue;
      if(!seen){load(entry);continue;}
      for(const [slot] of entries)if(!watched.has(slot)){watched.add(slot);seen.observe(slot);}
    }
  };
  const revalidate=()=>{
    if(signal.aborted||root.ownerDocument.hidden)return;
    for(const entry of peers.values()){
      // Rows never loaded keep their first visible read; off-screen rows wait until they are near the screen again.
      if(!entry.requested||!visible(entry.peer))continue;
      queue.push(async()=>{
        let grant;
        try{grant=await services.getGrant(entry.peer,{signal});}catch{return;} // transient: keep what is verified
        if(signal.aborted||peers.get(entry.peer)!==entry)return;
        const key=grantKey(grant);
        if(!key){entry.shown=null;entry.view.clear();return;}  // stopped sharing or no longer a friend: initials now
        if(key!==entry.shown)await entry.view.refresh(entry.peer);
      });
    }
    pump();
  };
  const observer=new env.MutationObserver(sync);
  observer.observe(root,{childList:true,subtree:true});
  signal.addEventListener('abort',()=>{observer.disconnect();seen?.disconnect();watched.clear();onScreen.clear();queue.length=0;},{once:true});
  sync();
  return {
    revalidate,
    forget,
    refresh(){
      if(signal.aborted)return;
      // Observing again delivers a fresh intersection record, so only rows near the screen refetch.
      for(const entry of peers.values())entry.requested=false;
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
      try{grant=await getGrant(peer,{signal});}catch{return;}
      if(signal?.aborted)return;
      const key=grantKey(grant);
      if(!key){shown=null;target.clear();return;}
      if(key!==shown)await target.refresh();
    },
  };
}
