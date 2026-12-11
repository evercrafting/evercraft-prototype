import {createPeerAvatarView} from './avatar-view.mjs';

// Friends and Messages rows. The host marks each row's initials slot with data-friend-avatar (the initials) and
// data-friend-avatar-peer (the verified peer id from the server's friend or thread list). This attribute is separate
// from the conversation's data-peer-avatar slots, so a list row can never show the open conversation's avatar.
// One view per peer per list lifetime: re-rendering rows reuses it instead of fetching again. A peer is fetched
// only once one of its rows is near the screen, a few at a time; anything but a friend's grant keeps the initials.
const peerId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export function bindListAvatars({root,enabled=false,signal,concurrency=3,...services}={}){
  if(!enabled||!root||!signal||signal.aborted||typeof services.getGrant!=='function')return null;
  const env=root.ownerDocument.defaultView, peers=new Map(), queue=[];
  let running=0;
  const pump=()=>{
    while(running<concurrency&&queue.length&&!signal.aborted){
      const entry=queue.shift();running++;
      void entry.view.refresh(entry.peer).finally(()=>{running--;pump();});
    }
  };
  const want=entry=>{if(entry.requested||signal.aborted)return;entry.requested=true;queue.push(entry);pump();};
  const seen=env.IntersectionObserver?new env.IntersectionObserver(items=>{
    for(const item of items)if(item.isIntersecting){
      const entry=peers.get(item.target.dataset.friendAvatarPeer);
      if(entry)want(entry);
    }
  },{rootMargin:'200px 0px'}):null;
  const watched=new Set();
  const sync=()=>{
    if(signal.aborted)return;
    const slots=new Map();
    for(const slot of root.querySelectorAll('[data-friend-avatar][data-friend-avatar-peer]')){
      const peer=slot.dataset.friendAvatarPeer;
      if(!peerId.test(peer))continue;
      if(!slots.has(peer))slots.set(peer,[]);
      slots.get(peer).push([slot,slot.dataset.friendAvatar]);
    }
    for(const [peer,entries] of slots)if(!peers.has(peer)){
      const view=createPeerAvatarView({enabled:true,signal,...services});
      if(view)peers.set(peer,{peer,view,requested:false});
    }
    for(const [peer,entry] of peers)entry.view.syncSlots(slots.get(peer)||[]);
    for(const slot of watched)if(!slot.isConnected){seen?.unobserve(slot);watched.delete(slot);}
    for(const [peer,entries] of slots){
      const entry=peers.get(peer);
      if(!entry||entry.requested)continue;
      if(!seen){want(entry);continue;}
      for(const [slot] of entries)if(!watched.has(slot)){watched.add(slot);seen.observe(slot);}
    }
  };
  const observer=new env.MutationObserver(sync);
  observer.observe(root,{childList:true,subtree:true});
  signal.addEventListener('abort',()=>{observer.disconnect();seen?.disconnect();watched.clear();queue.length=0;},{once:true});
  sync();
  return {
    refresh(){
      if(signal.aborted)return;
      // Observing again delivers a fresh intersection record, so only rows near the screen refetch.
      for(const entry of peers.values())entry.requested=false;
      for(const slot of watched)seen?.unobserve(slot);
      watched.clear();queue.length=0;sync();
    },
    clear(){for(const entry of peers.values())entry.view.clear();},
  };
}
