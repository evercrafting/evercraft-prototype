import assert from 'node:assert/strict';
import test from 'node:test';
import {privateSocialWarm} from '../installed-social/installed-ui/social-warm.mjs';
import {privateThreadMemory} from '../installed-social/installed-ui/message-interaction.mjs';
const owner={state:'signed-in',generation:10}, other={state:'signed-in',generation:11}, guest={state:'signed-out',generation:12};
test('Social warm rejects unverified data and changes, including late snapshots',()=>{
 const cache=privateSocialWarm();
 cache.put({state:'checking',generation:9},'friends',['guest']);
 assert.equal(cache.get({state:'checking',generation:9},'friends'),undefined);
 cache.put(owner,'friends',['owner']);
 assert.deepEqual(cache.get(owner,'friends'),['owner']);
 assert.equal(cache.get(other,'friends'),undefined);
 cache.put(owner,'friends',['late prior owner']);
 assert.equal(cache.get(owner,'friends'),undefined);
 assert.equal(cache.get(other,'friends'),undefined);
 assert.equal(cache.get(guest,'friends'),undefined);
});
test('Verified warm snapshots outlive 20s, expire at 90s, bounded to 12 entries',()=>{
 let clock=1;
 const cache=privateSocialWarm({now:()=>clock});
 for(let i=1;i<=13;i++)cache.put(owner,'profile:'+i,i);
 clock+=25_000;
 assert.equal(cache.get(owner,'profile:13'),13);
 assert.equal(cache.get(owner,'profile:1'),undefined);
 clock+=65_000;
 assert.equal(cache.get(owner,'profile:13'),undefined);
});
test('A privacy denial clears cached values and bars warm reads on that epoch',()=>{
 const cache=privateSocialWarm();
 cache.put(owner,'own-code','ABC');
 assert.equal(cache.deny(owner),true);
 assert.equal(cache.deny(owner),false);
 assert.equal(cache.get(owner,'own-code'),undefined);
 cache.put(owner,'friends',['after denial']);
 assert.equal(cache.get(owner,'friends'),undefined);
 cache.put(other,'friends',['new account']);
 assert.deepEqual(cache.get(other,'friends'),['new account']);
});
test('Conversation list and thread remain warm for 25s but are gone after reset',()=>{
 let clock=1;
 const c=privateThreadMemory(6,()=>clock,90_000);
 c.writeList(owner,['participant']);c.put(owner,'peer',{items:['message']});
 clock+=25_000;
 assert.deepEqual(c.list(owner),['participant']);
 assert.deepEqual(c.get(owner,'peer'),{items:['message']});
 c.clear();
 assert.equal(c.list(owner),undefined);
 assert.equal(c.get(owner,'peer'),undefined);
});
