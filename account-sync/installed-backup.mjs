import {createGuestDeviceSource} from './guest-device-source.mjs';
import {createNativeCatalog} from './native-catalog.mjs';
import {mountGuestConsent} from './guest-consent-ui.mjs';

// Real installed settings port. No device-library read or UI until an
// explicitly enabled lifecycle is supplied and the settings entry is mounted.
// The existing shell must supply bundled public cards and existing exact-print
// request/decoder ports; never use its mutable account projection as a source.
export function createInstalledBackupPort({lifecycle,storage,decodeLibrary,readBundledCards,lookupExact,lookupExactBatch,activate,publication}){
  const source=createGuestDeviceSource({storage,decodeLibrary});
  const adoption=lifecycle.guestAdoption({
    readGuestDeck:source.readGuestDeck,
    prepareDeck(draft,original,{signal}={}){
      const bundled=readBundledCards(Object.keys(draft.cards??{}))??{},cached=original.cardDB??{};
      const own=(map,key)=>Object.hasOwn(map,key)?map[key]:null;
      const readCard=key=>own(bundled,key)??own(cached,key);
      const findCard=name=>Object.values(bundled).find(card=>card?.n===name)??Object.values(cached).find(card=>card?.n===name)??null;
      return createNativeCatalog({readCard,findCard,lookupExact}).prepareDeck(draft,{batchLookup:lookupExactBatch,signal});
    }
  });
  let dispose=null;
  return Object.freeze({
    mount({window,account}){
      dispose?.();
      dispose=mountGuestConsent({window,account,adoption,source,activate,publication});
    },
    close(){dispose?.();dispose=null;adoption.cancel();}
  });
}

// A separate, explicit public review of already-synchronized copies. The
// retained device library stays in place; the verified existing community
// service owns the canonical revision, public policy and publication receipt.
const sameScope=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
export function createRetainedCopyPublication({currentScope,readCopies,prepareOwner}){
  let plan=null,epoch=0,busy=false;
  const current=(scope,version)=>sameScope(scope,currentScope())&&version===epoch;
  async function review(){
    if(busy)throw Error('Publication already in progress');
    const observed=currentScope(),version=++epoch;plan=null;
    if(!uuid(observed?.subject)||!Number.isSafeInteger(observed.generation)||observed.generation<0)throw Error('Verified account required');
    const scope={...observed};
    const copies=await readCopies(scope);
    if(!current(scope,version)||!Array.isArray(copies)||copies.length>500||
       new Set(copies.map(copy=>copy.id)).size!==copies.length||
       copies.some(copy=>!uuid(copy.id)||typeof copy.name!=='string'||!copy.name.trim()||
         typeof copy.revision!=='string'||!/^[a-f0-9]{64}$/.test(copy.revision)))throw Error('Publication review unavailable');
    const handle=Object.freeze({});
    plan={scope,version,handle,copies:structuredClone(copies)};
    return {handle,decks:copies.map(({id,name})=>({id,name,cards:100}))};
  }
  async function confirm({handle,selected,confirmed,onFailure}={}){
    if(busy||!plan||handle!==plan.handle||confirmed!==true||
       !Array.isArray(selected)||!selected.length||new Set(selected).size!==selected.length||
       !selected.every(id=>plan.copies.some(copy=>copy.id===id)))throw Error('Review the public deck selection first');
    const {scope,version,copies}=plan;
    const chosen=[...selected];
    if(!current(scope,version))throw Error('Account changed');
    busy=true;plan=null;
    const result={published:0,already:0,failed:0,profilePrivate:false,stopped:false};
    try{
      for(const id of chosen){
        if(!current(scope,version)){result.stopped=true;break;}
        const copy=copies.find(item=>item.id===id);
        try{
          const owner=await prepareOwner(id,{expectedRevision:copy.revision});
          if(!current(scope,version)){result.stopped=true;break;}
          if(owner.active){result.already++;continue;}
          await owner.publish({confirmed:true,description:''});
          if(!current(scope,version)){result.stopped=true;break;}
          result.published++;
        }catch(error){
          if(!current(scope,version)){result.stopped=true;break;}
          // Only allowlisted service outcomes cross into the owner-facing UI.
          // Never report raw exceptions, identifiers of unselected decks, or
          // an outcome after the account/review generation has changed.
          const code=['profile_not_public','incomplete_deck','invalid_card','stale_publication',
            'stale_or_unsupported','not_found','not_allowed','try_again_later','sign_in_required'].includes(error?.code)?error.code:'unavailable';
          if(typeof onFailure==='function'){
            try{onFailure({id,code});}catch{}
          }
          if(code==='profile_not_public'){result.profilePrivate=true;break;}
          result.failed++;
        }
      }
      return result;
    }finally{busy=false;}
  }
  return Object.freeze({review,confirm,cancel(){plan=null;++epoch;}});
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
