import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppAccount} from '../installed-social/auth/app-account.mjs';
import {pagesClient} from '../installed-social/pages-client-messaging.mjs';

const appURL='https://evercrafting.github.io/evercraft-prototype/';
const brokerURL='https://evercraft-owner-social.evercraft-app.workers.dev';
const key='evercraft:installed-pilot:v1:session';
const id='10000000-0000-4000-8000-000000000001';
const self={relationship:'self',id,display_name:'Fixture'};

test('a valid account is verified once and reused at account settings, without OAuth',async()=>{
  let reads=0,logins=0,release;const returns=[];
  const response=new Promise(resolve=>{release=resolve;});
  const account=createAppAccount({localByDefault:true,client:{action(){reads++;return response;},login(){logins++;}},navigate:s=>returns.push(s)});
  assert.equal(account.localAccess(),true);
  const first=account.getStatus({force:true});
  const second=account.signIn('#/profile/account');
  release([self]);
  assert.equal((await first).state,'signed-in');
  assert.equal((await second).state,'signed-in');
  assert.equal(reads,1);
  assert.equal(logins,0);
  assert.deepEqual(returns,['#/profile/account']);
});

test('an expired local secret is discarded and distinguished from an outage',async()=>{
  const values=new Map([[key,JSON.stringify({access:'a'.repeat(43),expires:100})]]);
  const localStorage={getItem:k=>values.get(k),removeItem:k=>values.delete(k)};
  const client=pagesClient({browser:{localStorage,location:{href:appURL}},appURL,brokerURL,now:()=>100,transport(){assert.fail('expired credential is never sent');}});
  const account=createAppAccount({client,storage:localStorage,localByDefault:true});
  assert.equal((await account.getStatus()).reason,'expired');
  assert.equal(account.snapshot().state,'signed-out');
  assert.equal(values.has(key),false);
  assert.equal(account.localAccess(),true);
  const offline=createAppAccount({client:{action(){throw new TypeError('Offline');}},storage:localStorage});
  assert.equal((await offline.getStatus()).state,'unavailable');
});

test('a temporary reconnect failure cannot trigger an OAuth loop',async()=>{
  let offline=false,logins=0;
  const account=createAppAccount({client:{action(){if(offline)throw new TypeError('Offline');return [self];},login(){logins++;}}});
  assert.equal((await account.getStatus()).state,'signed-in');
  offline=true;
  assert.equal((await account.getStatus({force:true})).state,'signed-in');
  assert.equal((await account.signIn('#/account-friends')).state,'signed-in');
  assert.equal(logins,0);
});

test('explicit sign out opens the primary sign-in immediately without deleting local decks',async()=>{
  for(const standalone of [false,true]){
    const routes=[], values=new Map([['ec5','{"decks":{"fixture":"unchanged"}}']]);
    values.set('evercraft:installed-pilot:v1:local-use','1');
    const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
    let finish, calls=0;
    const account=createAppAccount({storage,localByDefault:standalone,navigate:r=>routes.push(r),client:{
      action:async()=>[self],logout:()=>{calls++;return new Promise(resolve=>finish=resolve);},
    }});
    await account.getStatus();
    const result=account.signOut();
    assert.deepEqual(routes,['#/signin']);
    assert.equal(account.snapshot().state,'signed-out');
    assert.equal(calls,1);
    assert.equal(values.has('evercraft:installed-pilot:v1:local-use'),false);
    assert.equal(values.get('ec5'),'{"decks":{"fixture":"unchanged"}}');
    finish();
    await result;
    account.useLocal();
    assert.deepEqual(routes,['#/signin','#/home']);
  }
});

test('a failed server revocation does not bounce back to Home',async()=>{
  const routes=[];
  const account=createAppAccount({localByDefault:true,navigate:r=>routes.push(r),client:{
    action:async()=>[self],logout:async()=>{throw Error('test outage');},
  }});
  await account.getStatus();
  assert.match((await account.signOut()).issue,/could not confirm revocation/);
  assert.deepEqual(routes,['#/signin']);
});
