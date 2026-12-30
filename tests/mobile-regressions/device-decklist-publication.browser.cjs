// Actual installed retained bridge: independently publish seven exact lists
// despite incompatible private metadata. Synthetic account/catalog only.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
const fixture=`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main id="installed-account-settings" data-settings-mode="account"></main><script type="module">
import {connectRetainedDeviceBackup} from '/account-sync/installed-shell-bootstrap.mjs';
import {createGuestAdoption} from '/account-sync/guest-adoption.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),scope={subject:id(1),generation:1};
const card=n=>({s:'fixture-'+n,n:'Fixture card '+n,sid:id(n+1000),set:'abc',cn:String(n),fin:['nonfoil']});
const deck=n=>({id:'deck-'+n,name:'Fixture deck '+(n+1),kind:'built',cmd:['fixture-'+(n*100+1)],cards:Object.fromEntries(Array.from({length:100},(_,i)=>['fixture-'+(n*100+i+1),1])),pr:{}});
const decks=Array.from({length:8},(_,n)=>deck(n));
decks[0].legacyUnknown={PRIVATE:'legacy history'};
decks[1].cover={art:'https://legacy.invalid/art'};
decks[2].protect=['removed-card'];
decks[3].commanderPlayProfile={version:'old'};
decks[4].runs=[{large:'x'.repeat(2*1024*1024)}];
decks[5].notes=['private note'];
decks[6].tests=[{private:'test history'}];
decks[7].kind='sample';
const original=JSON.stringify({decks:Object.fromEntries(decks.map(d=>[d.id,d]))}),counts=[];
localStorage.setItem('ec5',original);
const copies=new Map(),publicWrites=[],revision='a'.repeat(64);
let writes=0;
window.EvercraftCommunityDeckVisibility=async(deckId,{expectedRevision})=>{
  if(expectedRevision!==revision||!copies.has(deckId))throw Error('Invalid publication revision');
  return {active:false,publish:async({confirmed})=>{
    if(confirmed!==true)throw Error('Explicit publication consent required');
    publicWrites.push(deckId);
  }};
};
const readCard=key=>({...card(Number(key.slice(8))),sid:null});
window.EvercraftAccountSyncPorts={
 readCard,findCard:()=>null,readBundledCards:keys=>Object.fromEntries(keys.map(key=>[key,readCard(key)])),
 lookupExact:()=>{throw Error('Unexpected sequential lookup')},
 async lookupExactBatch(qs,{signal}){
  counts.push(qs.length);
  const rows=qs.map(q=>card(Number(q.collectorNumber)));
  return rows;
 }
};
connectRetainedDeviceBackup({window,account:{syncScope:()=>scope},client:{},isCurrent:()=>true,
 openOutbox:async()=>({deckIds:async()=>[...copies.keys()],read:async(_subject,id)=>copies.get(id),close(){}}),
 openLibrary:async({account})=>({lifecycle:{guestAdoption:options=>createGuestAdoption({...options,currentScope:account.syncScope,
   enqueueGuestCopy:async(deckId,fingerprint,payload)=>{
      if(Object.keys(payload.details.native).sort().join(',')!=='commanderOrder,pinned'||payload.notes!=='')throw Error('Private metadata leaked');
      writes++;
      // Fixture models the existing canonical verified readback, not an
      // unauthenticated real backend response.
      const ts='2026-12-20T08:00:00Z';
      copies.set(deckId,{subject:scope.subject,deckId,adoptionFingerprint:fingerprint,revision,pending:null,
        cachedSnapshot:{deck:{id:deckId,name:payload.name,updated_at:ts,created_at:ts,notes:payload.notes,prefs:payload.prefs,
          organization:payload.organization,account_sync_details:payload.details,visibility:'private',discover:false,friends:false},
          cards:payload.cards,versions:payload.versions,revision}});
      return {existing:false,record:{}};
   }})},close(){}})
});
window.qa={writes:()=>writes,published:()=>publicWrites.length,unchanged:()=>localStorage.getItem('ec5')===original};
</script></body></html>`;
(async()=>{
 const allowed=new Set([
  '/account-sync/release-admission.mjs',
  '/account-sync/outbox.mjs',
  '/account-sync/shell-library.mjs',
  '/account-sync/shell-mount.mjs',
  '/account-sync/preference-panel.mjs',
  '/account-sync/profile-panel.mjs',
  '/account-sync/device-state.mjs',
  '/account-sync/profile-media.mjs',
  '/account-sync/inventory-reader.mjs',
  '/collections/collection-installed-surface.mjs',
  '/account-sync/profile-sync.mjs',
  '/account-sync/feature-runtime.mjs',
  '/account-sync/preference-sync.mjs',
  '/account-sync/preference-contract.mjs',
  '/account-sync/profile-contract.mjs',
  '/collections/collection-account-bridge.mjs',
  '/collections/collection-deck-ownership-preview.mjs',
  '/account-sync/account-value-sync.mjs',
  '/account-sync/verified-reader.mjs',
  '/account-sync/account-library.mjs',
  '/collections/binder-preview.mjs',
  '/collections/collection-deck-coverage.mjs',
  '/collections/collection-store.mjs',
  '/account-sync/installed-shell-bootstrap.mjs',
  '/account-sync/installed-backup.mjs',
  '/account-sync/lifecycle.mjs',
  '/account-sync/guest-device-source.mjs',
  '/account-sync/guest-consent-ui.mjs',
  '/account-sync/guest-adoption.mjs',
  '/account-sync/canonical-codec.mjs',
  '/account-sync/native-catalog.mjs'
 ]);
 const server=http.createServer(async(req,res)=>{
   try{if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(fixture);return;}
     if(!allowed.has(req.url)){res.writeHead(404).end();return;}
     res.setHeader('Content-Type','application/javascript');res.end(await fs.readFile(path.join(process.cwd(),req.url.slice(1))));
   }catch{res.writeHead(500).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
  const context=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
  const page=await context.newPage();
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const panel=page.locator('[data-account-deck-copy]');
  await panel.getByRole('button',{name:'Review device decks',exact:true}).tap();
  await panel.getByRole('button',{name:'Select all',exact:true}).tap();
  await panel.getByRole('checkbox',{name:'Fixture deck 8',exact:true}).uncheck();
  await panel.getByRole('button',{name:'Review selected decks',exact:true}).tap();
  await panel.getByText(/Could not verify:.*saved deck data needs compatibility review.*saved deck exceeds the complete transfer limit/).waitFor();
  assert.equal(await page.evaluate(()=>window.qa.writes()),0);
  await panel.getByRole('button',{name:'Cancel',exact:true}).tap();
  await panel.getByRole('button',{name:'Prepare device decklists for publishing',exact:true}).tap();
  assert.equal(await panel.getByRole('checkbox',{name:'Fixture deck 8',exact:true}).count(),0);
  await panel.getByRole('button',{name:'Select all',exact:true}).tap();
  await panel.getByRole('button',{name:'Review selected decklists',exact:true}).tap();
  await panel.getByText('Fixture deck 7 · 100 cards',{exact:true}).waitFor();
  const consent=panel.getByRole('checkbox',{name:/Copy their current cards and exact printings privately for publishing/});
  const copy=panel.getByRole('button',{name:'Copy decklists privately',exact:true});
  assert.equal(await copy.isEnabled(),false);
  assert.equal(await page.evaluate(()=>window.qa.writes()),0);
  await consent.check();await copy.tap();
  await panel.getByText(/Fixture deck 7 — Saved on this device; waiting to sync/).waitFor();
  assert.equal(await page.evaluate(()=>window.qa.writes()),7);
  assert.equal(await page.evaluate(()=>window.qa.published()),0);
  assert.equal(await page.evaluate(()=>window.qa.unchanged()),true);
  await panel.getByRole('button',{name:'Review copied decks for publishing',exact:true}).tap();
  await panel.getByRole('checkbox',{name:'Fixture deck 7',exact:true}).waitFor();
  const publish=panel.getByRole('button',{name:'Publish selected decks',exact:true});
  assert.equal(await publish.isEnabled(),false);
  await panel.getByRole('button',{name:'Select all',exact:true}).tap();
  await publish.tap();
  await panel.getByText('7 published · 0 already public.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.qa.published()),7);
  assert.equal(await page.evaluate(()=>window.qa.unchanged()),true);
  console.log('Seven incompatible legacy decks, exact decklist-only consent, verified copies, explicit public confirmation and unchanged originals PASS: '+(wk?'WebKit':'Chromium'));
  await context.close();
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});
