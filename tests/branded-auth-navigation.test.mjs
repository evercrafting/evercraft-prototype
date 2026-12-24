import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {pagesClient} from '../installed-social/pages-client.mjs';
globalThis.crypto ??= webcrypto;
const raw='https://evercraft-owner-social.evercraft-app.workers.dev';
const canonical='https://joinevercraft.com/';
const legacy='https://evercrafting.github.io/evercraft-prototype/';
const alias='https://auth.joinevercraft.com';
const path='/auth/pages-social';
function fixture(appURL,brokerURL=raw,authorizationURL=brokerURL,authorizationPath=path){
  const values=new Map([['ec5','fixture-decks']]), navigations=[], requests=[];
  const browser={location:{href:appURL,assign:url=>navigations.push(url)},localStorage:{
    getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)
  }};
  const client=pagesClient({browser,appURL,brokerURL,authorizationURL,authorizationPath,
    transport:async(url)=>{requests.push(url.href);return Response.json({providers:['google','discord']});}});
  return {client,values,navigations,requests};
}
test('both canonical providers use the exact branded navigation route, while provider discovery stays on the existing broker',async()=>{
  for(const provider of ['google','discord']){
    const f=fixture(canonical);
    assert.deepEqual(await f.client.supportedProviders(),['google','discord']);
    assert.deepEqual(f.requests,[raw+'/auth/providers']);
    await f.client.login('home',provider);
    const u=new URL(f.navigations[0]);
    assert.equal(u.origin,alias);
    assert.equal(u.pathname,path);
    assert.equal(u.searchParams.get('provider'),provider==='google'?null:'discord');
    const pending=JSON.parse(f.values.get('evercraft:installed-pilot:v1:pending'));
    assert.equal(u.searchParams.get('state'),pending.state);
    const challenge=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(pending.verifier))).toString('base64url');
    assert.equal(u.searchParams.get('challenge'),challenge);
    assert.equal(f.values.get('ec5'),'fixture-decks');
  }
});
test('legacy, test and explicitly configured alternative routes retain their original navigation',async()=>{
  for(const [app,api,auth,route] of [[legacy,raw,raw,path],[canonical,'https://qa.example','https://qa.example',path],
    [canonical,raw,'https://other.example',path],[canonical,raw,raw,'/account/social/authorize']]){
    const f=fixture(app,api,auth,route);
    await f.client.login('home','discord');
    const u=new URL(f.navigations[0]);
    assert.equal(u.origin,auth);assert.equal(u.pathname,route);
    assert.equal(f.values.get('ec5'),'fixture-decks');
  }
});
