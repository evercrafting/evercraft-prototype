import { resolveGrantedAvatar } from './catalog-client.mjs';

const photoRef = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const photoTypes = new Set(['image/jpeg','image/png','image/webp']);
const photoLimit = 512 * 1024;
const posterLimit = 128 * 1024;

// One instance per verified conversation. The owner must call refresh only after
// a current account/friend check, and clear/abort immediately on loss of access.
export function createPeerAvatarView({
  enabled = false, signal, getGrant, fetchPhoto, fetchUploaded, browserKey, catalogFetch,
  motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'),
  urls = globalThis.URL,
} = {}) {
  if (!enabled || !signal || signal.aborted || typeof getGrant !== 'function') return null;
  const slots = new Map();
  let asset, ownedUrl, request, uploadedPeer, generation = 0;
  const show = (slot, fallback) => {
    if (!asset) { slot.replaceChildren(fallback); return; }
    const src = motion?.matches ? asset.still : asset.animated || asset.still;
    const img = slot.ownerDocument.createElement('img');
    img.alt = ''; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
    img.className = 'peer-avatar-media';
    img.addEventListener('error', () => {
      if (slots.has(slot) && img.parentNode === slot) slot.replaceChildren(fallback);
    }, {once:true});
    img.src = src;
    slot.replaceChildren(img);
  };
  const redraw = () => { for(const [slot, fallback] of slots) show(slot, fallback); };
  const clear = () => {
    generation++;
    uploadedPeer = undefined;
    request?.abort(); request = undefined;
    asset = undefined; redraw();
    if (ownedUrl) urls.revokeObjectURL(ownedUrl);
    ownedUrl = undefined;
  };
  const close = () => {
    clear(); slots.clear();
    motion?.removeEventListener?.('change', onMotion);
  };
  function onMotion() {
    // Refresh the same opaque grant before switching an uploaded rendition.
    // This also cancels an in-flight animation when motion is reduced.
    if (uploadedPeer !== undefined) void refresh(uploadedPeer);
    else redraw();
  }
  async function refresh(peer) {
    if (signal.aborted) return false;
    clear();
    const thisGeneration = generation;
    request = new AbortController();
    const local = request.signal;
    const current = () => !signal.aborted && !local.aborted && thisGeneration === generation;
    try {
      const grant = await getGrant(peer,{signal:local});
      if (!current()) return false;
      if (grant?.kind === 'giphy') {
        const result = await resolveGrantedAvatar(grant,{browserKey,catalogFetch,signal:local});
        if (!current() || !result) return false;
        asset = result;
      } else if (grant?.kind === 'photo' && typeof grant.asset_ref === 'string' &&
        photoRef.test(grant.asset_ref) && typeof fetchPhoto === 'function') {
        // The injected transport must recheck friendship at a fixed private
        // Worker endpoint and return only bounded server-normalized bytes.
        // No caller-provided paths, URLs or persistent asset references.
        const blob = await fetchPhoto(peer,grant.asset_ref,{signal:local});
        if (!current() || !(blob instanceof Blob) || !photoTypes.has(blob.type) ||
            blob.size < 1 || blob.size > photoLimit) return false;
        ownedUrl = urls.createObjectURL(blob);
        asset = {still:ownedUrl};
      } else if (grant?.kind === 'uploaded_gif' && typeof grant.asset_ref === 'string' &&
        photoRef.test(grant.asset_ref) && typeof fetchUploaded === 'function') {
        uploadedPeer = peer;
        const still = Boolean(motion?.matches);
        const blob = await fetchUploaded(peer, grant.asset_ref, {still, signal:local});
        if (!current() || !(blob instanceof Blob) ||
            blob.type !== (still ? 'image/jpeg' : 'image/gif') ||
            blob.size < 1 || blob.size > (still ? posterLimit : photoLimit)) return false;
        ownedUrl = urls.createObjectURL(blob);
        asset = {still:ownedUrl};
      } else return false;
      redraw();
      return true;
    } catch { return false; }
  }
  signal.addEventListener('abort', close, {once:true});
  motion?.addEventListener?.('change', onMotion);
  function mount(slot, initials) {
      if (signal.aborted || slots.has(slot)) return () => {};
      // Keep ordinary initials as the fallback, not untrusted HTML.
      const fallback = slot.ownerDocument.createTextNode(initials);
      slots.set(slot,fallback);
      show(slot,fallback);
      return () => { if (slots.delete(slot)) slot.replaceChildren(fallback); };
  }
  return {
    mount,
    syncSlots(entries) {
      if(signal.aborted)return;
      const next=new Map(entries);
      for(const [slot,fallback] of slots){
        if(next.has(slot))continue;
        slots.delete(slot);
        slot.replaceChildren(fallback);
      }
      for(const [slot,initials] of next)if(!slots.has(slot))mount(slot,initials);
    },
    clear,
    refresh,
  };
}

