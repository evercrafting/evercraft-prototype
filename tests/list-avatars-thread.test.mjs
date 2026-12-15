import test from 'node:test';
import assert from 'node:assert/strict';
import {threadAvatarRevalidator,deniedGrant} from '../installed-social/installed-ui/list-avatars.mjs';
// Open one-to-one thread (#44 7610206417): an explicit authorization denial erases; a transient failure keeps.
const rig=answers=>{
  const log=[];let n=0;
  const binding={clear:()=>log.push('clear'),refresh:async()=>log.push('refresh')};
  const r=threadAvatarRevalidator({getGrant:async()=>{const a=answers[n++];if(a instanceof Error)throw a;return a;},binding:()=>binding});
  return {r,log};
};
const fail=status=>Object.assign(Error('avatar '+status),{status});
const grant={kind:'photo',asset_ref:'70000000-0000-4000-8000-000000000009'};
test('a thrown 401, 403 or 404 erases the open thread avatar',async()=>{
  for(const status of [401,403,404]){
    const {r,log}=rig([grant,fail(status)]);
    await r.track('peer');await r.revalidate('peer');
    assert.deepEqual(log,['clear'],String(status));
  }
});
test('a transient failure (5xx, 429, network, abort) keeps the verified avatar',async()=>{
  for(const error of [fail(503),fail(429),new TypeError('network'),Object.assign(Error('aborted'),{name:'AbortError'})]){
    const {r,log}=rig([grant,error]);
    await r.track('peer');await r.revalidate('peer');
    assert.deepEqual(log,[],error.message);
  }
});
test('no grant erases; a changed grant refreshes; an unchanged one does nothing',async()=>{
  const none=rig([grant,null]);await none.r.track('p');await none.r.revalidate('p');assert.deepEqual(none.log,['clear']);
  const changed=rig([grant,{...grant,asset_ref:'70000000-0000-4000-8000-000000000010'}]);await changed.r.track('p');await changed.r.revalidate('p');
  assert.deepEqual(changed.log,['refresh']);
  const same=rig([grant,grant]);await same.r.track('p');await same.r.revalidate('p');assert.deepEqual(same.log,[]);
  assert.equal(deniedGrant(fail(500)),false);
});
