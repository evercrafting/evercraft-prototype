// Existing typed recommendation account record, same IDB name/store/schema,
// same revision semantics; delegate persistence and receipts to the shared engine.
import {validPreferences,validPreferenceRead,validPreferenceReceipt} from './preference-contract.mjs';
import {typedAccountValueStore} from './account-value-sync.mjs';
const engine=typedAccountValueStore({
  field:'preferences',storeName:'preferences',validValue:validPreferences,validRead:validPreferenceRead,validReceipt:validPreferenceReceipt,
  validRevision:x=>x===null||typeof x==='string'&&/^[0-9a-f]{64}$/.test(x),
  equal:(a,b)=>!!a&&!!b&&a.target===b.target&&a.noInfinite===b.noInfinite&&a.budget===b.budget,
  unavailable:()=>Error('Verified account recommendation settings unavailable'),
  changed:()=>Error('Recommendation settings changed; review the latest values'),invalid:()=>Error('Invalid recommendation settings')
});
export const openAccountPreferenceStore=(indexedDB,name='evercraft-account-preferences-v1')=>engine.open(indexedDB,name);
export function createAccountPreferenceSync({readPreferences,...options}){
  return engine.sync({...options,readValue:readPreferences});
}
