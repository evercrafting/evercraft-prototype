import {createPeerAvatarView} from './avatar-view.mjs';

// Call only from a verified one-to-one thread. The host marks the header and
// incoming-message slots. Outgoing rows retain the host's existing self avatar.
export function bindConversationAvatar({root,peer,enabled=false,signal,...services}={}){
  if(!enabled||signal?.aborted||!root||!peer)return null;
  const view=createPeerAvatarView({enabled,signal,...services});
  if(!view)return null;
  const doc=root.ownerDocument;
  const sync=()=>view.syncSlots(Array.from(
    root.querySelectorAll('[data-peer-avatar]'),
    slot=>[slot,slot.dataset.peerAvatar]
  ));
  const observer=new doc.defaultView.MutationObserver(sync);
  observer.observe(root,{childList:true,subtree:true});
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  sync();
  return {refresh:()=>view.refresh(peer),clear:view.clear};
}
