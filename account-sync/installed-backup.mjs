import {createGuestDeviceSource} from './guest-device-source.mjs';
import {createNativeCatalog} from './native-catalog.mjs';
import {mountGuestConsent} from './guest-consent-ui.mjs';

// Real installed settings port. No device-library read or UI until an
// explicitly enabled lifecycle is supplied and the settings entry is mounted.
// The existing shell must supply bundled public cards and existing exact-print
// request/decoder ports; never use its mutable account projection as a source.
export function createInstalledBackupPort({lifecycle,storage,decodeLibrary,readBundledCards,lookupExact}){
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
      dispose=mountGuestConsent({window,account,adoption,source});
    },
    close(){dispose?.();dispose=null;adoption.cancel();}
  });
}
