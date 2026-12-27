import {createGuestDeviceSource} from './guest-device-source.mjs';
import {createNativeCatalog} from './native-catalog.mjs';
import {mountGuestConsent} from './guest-consent-ui.mjs';

// Real installed settings port. No device-library read or UI until an
// explicitly enabled lifecycle is supplied and the settings entry is mounted.
// The existing shell must supply bundled public cards and existing exact-print
// request/decoder ports; never use its mutable account projection as a source.
export function createInstalledBackupPort({lifecycle,storage,decodeLibrary,readBundledCards,lookupExact,activate}){
  const source=createGuestDeviceSource({storage,decodeLibrary});
  const adoption=lifecycle.guestAdoption({
    readGuestDeck:source.readGuestDeck,
    prepareDeck(draft,original){
      const bundled=readBundledCards()??{},cached=original.cardDB??{};
      const own=(map,key)=>Object.hasOwn(map,key)?map[key]:null;
      const readCard=key=>own(bundled,key)??own(cached,key);
      const findCard=name=>Object.values(bundled).find(card=>card?.n===name)??Object.values(cached).find(card=>card?.n===name)??null;
      return createNativeCatalog({readCard,findCard,lookupExact}).prepareDeck(draft);
    }
  });
  let dispose=null;
  return Object.freeze({
    mount({window,account}){
      dispose?.();
      dispose=mountGuestConsent({window,account,adoption,source,activate});
    },
    close(){dispose?.();dispose=null;adoption.cancel();}
  });
}

// A local, owner-scoped continuity receipt records a completed explicit
// transfer; it is never an authentication credential or a cloud write.
// Exact original bytes remain on the device, and any newly edited device
// library requires another deliberate review rather than being hidden.
const transferKey=scope=>'evercraft:account-sync:device-transfer-v1:'+scope.subject;
const transferDigest=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),v=>v.toString(16).padStart(2,'0')).join('');
export async function verifiedDeviceTransfer({storage,scope}){
  try{
    const raw=storage.getItem('ec5'),receipt=storage.getItem(transferKey(scope));
    if(typeof raw!=='string'||!receipt||!/^[a-f0-9]{64}$/.test(receipt))return false;
    const digest=await transferDigest(raw);
    return digest===receipt&&storage.getItem('ec5')===raw;
  }catch{return false;}
}
export async function recordVerifiedDeviceTransfer({storage,scope,raw,isCurrent}){
  if(typeof raw!=='string'||!isCurrent()||storage.getItem('ec5')!==raw)return false;
  const digest=await transferDigest(raw);
  if(!isCurrent()||storage.getItem('ec5')!==raw)return false;
  storage.setItem(transferKey(scope),digest);
  return isCurrent()&&storage.getItem('ec5')===raw&&storage.getItem(transferKey(scope))===digest;
}
