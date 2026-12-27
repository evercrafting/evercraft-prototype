import test from 'node:test';
import assert from 'node:assert/strict';
import {pagesClient as accountClient} from '../installed-social/pages-client.mjs?v=social-session-recovery1-datamode1-shared-session1';
import {pagesClient as socialClient} from '../installed-social/pages-client-avatar.mjs?v=presence-checked1-shared-session1';
import {pagesClient as messagingClient} from '../installed-social/pages-client-messaging.mjs';
import {createAppAccount} from '../installed-social/auth/app-account.mjs';

const SESSION='evercraft:installed-pilot:v1:session';
const id='11111111-1111-4111-8111-111111111111';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status});

async function fixture(){
  let now=1_800_000_000_000, expires=now+900000, token='A'.repeat(43);
  const device='D'.repeat(43), nonce='N'.repeat(43), keyId='fixture';
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
  const values=new Map([[SESSION,JSON.stringify({access:token,expires,device,keyId})]]);
  const keyMap=new Map([[keyId,pair.privateKey]]);
  const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  // No Web Locks fallback: a legal browser capability configuration.
  const browser=Object.assign(new EventTarget(),{location:{href:'https://app.fixture.invalid/'},navigator:{},localStorage:storage});
  let cleared=0, renewCalls=0, failure=null, consumed=false;
  let done;const completed=new Promise(resolve=>done=resolve);
  let gated, actionCalls=0;
  // Fixture models a single-use renewal challenge. The server may commit
  // rotation before that response reaches the browser.
  async function transport(url,options){
    const body=JSON.parse(options.body);
    if(url.pathname.endsWith('/renewal/challenge')){
      if(failure)return reply({},failure);
      return reply({nonce,expires:now+60000});
    }
    if(url.pathname.endsWith('/renewal/renew')){
      const count=++renewCalls;
      if(count===1)await delay(40);else await completed;
      if(consumed)return reply({},401);
      assert.equal(body.nonce,nonce);assert.equal(body.device,device);
      consumed=true;token='B'.repeat(43);expires=now+900000;done();
      await delay(80);
      return reply({access:token,expires});
    }
    if(url.pathname.endsWith('/action')){
      if(gated&&body.action===gated.action){
        ++actionCalls;
        if(actionCalls===1){gated.started();await completed;}
      }
      if(body.device!==device||options.headers.Authorization!=='Bearer '+token)return reply({},401);
      return reply({data:body.action==='profile.read'?[{id,relationship:'self',display_name:'Fixture',handle:'fixture'}]:[]});
    }
    throw Error('Unexpected fixture endpoint');
  }
  const options={browser,appURL:browser.location.href,brokerURL:'https://broker.fixture.invalid',transport,now:()=>now,
    keys:{get:async k=>keyMap.get(k),remove:async k=>keyMap.delete(k)}};
  const app=createAppAccount({client:accountClient(options),storage});
  browser.addEventListener('evercraft:account-session-cleared',event=>{cleared++;app.invalidate({reason:event.detail.reason});});
  assert.equal((await app.getStatus()).state,'signed-in');
  return {app,account:accountClient(options),social:socialClient(options),messaging:messagingClient(options),
    approachExpiry(){now=expires-10000;},failWith(status){failure=status;},rejectBearer(){token="B".repeat(43);},
    gate(action){return new Promise(started=>{gated={action,started};});},
    actionCalls:()=>actionCalls,
    report(){return {renewCalls,cleared,hasSession:values.has(SESSION),hasKey:keyMap.has(keyId),state:app.snapshot().state};}};
}

test('installed account, Social and messaging share one renewal without Web Locks',async()=>{
  const f=await fixture();f.approachExpiry();
  const result=await Promise.allSettled([f.app.getStatus({force:true}),f.social.action('friends.read'),f.messaging.action('messages.list')]);
  assert.deepEqual(f.report(),{renewCalls:1,cleared:0,hasSession:true,hasKey:true,state:'signed-in'});
  assert(result.every(x=>x.status==='fulfilled'));
  await f.social.action('friends.read'); // still usable following rotation
});

test('unavailable renewal does not clear a valid saved session',async()=>{
  const f=await fixture();f.approachExpiry();f.failWith(503);
  await Promise.allSettled([f.app.getStatus({force:true}),f.social.action('friends.read')]);
  assert.deepEqual(f.report(),{renewCalls:0,cleared:0,hasSession:true,hasKey:true,state:'signed-in'});
});

test('genuinely invalid renewal still clears the session and private key',async()=>{
  const f=await fixture();f.approachExpiry();f.failWith(401);
  await Promise.allSettled([f.app.getStatus({force:true}),f.social.action('friends.read')]);
  assert.deepEqual(f.report(),{renewCalls:0,cleared:1,hasSession:false,hasKey:false,state:'signed-out'});
  await assert.rejects(f.social.action('friends.read'),{status:401});
});

// A request issued with the old bearer can be rejected after the provider
// rotates it, before the legitimate renewal response arrives on this device.
for(const [name,action] of [['account','settings.read'],['social','friends.ownCode'],['messaging','friends.blocks'],['social','friends.change']]){
  test(`concurrent stale ${name} ${action} never erases a renewing account`,async()=>{
    const f=await fixture();
    const started=f.gate(action);
    const request=f[name].action(action);
    await started;
    f.approachExpiry();
    const verification=f.app.getStatus({force:true});
    const [result,verified]=await Promise.allSettled([request,verification]);
    assert.deepEqual(f.report(),{renewCalls:1,cleared:0,hasSession:true,hasKey:true,state:'signed-in'});
    assert.equal(verified.status,'fulfilled');
    if(action==='friends.change'){
      // Mutations are never automatically repeated, even after a new bearer.
      assert.equal(f.actionCalls(),1);
      assert.equal(result.status,'rejected');
      assert.equal(result.reason.status,503);
    }else{
      assert.equal(result.status,'fulfilled');
      assert.equal(f.actionCalls(),2);
    }
    await f.social.action('friends.read');
  });
}

test('a 401 on a mutation still signs out after an authoritative renewal rejection',async()=>{
  const f=await fixture();f.rejectBearer();f.failWith(401);
  await assert.rejects(f.social.action('friends.change'),{status:401});
  assert.deepEqual(f.report(),{renewCalls:0,cleared:1,hasSession:false,hasKey:false,state:'signed-out'});
});
test('a transient renewal error on a mutation keeps the installed account and never replays the mutation',async()=>{
  const f=await fixture();f.rejectBearer();f.failWith(503);
  await assert.rejects(f.social.action('friends.change'),{status:503});
  assert.deepEqual(f.report(),{renewCalls:0,cleared:0,hasSession:true,hasKey:true,state:'signed-in'});
});
