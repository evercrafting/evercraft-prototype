// Exercise the actual installed consent controller at phone size; synthetic
// local decks and a verified fixture scope only, never production credentials.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
const fixture=`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><main id="installed-account-settings" data-settings-mode="account"></main><script type="module">
import {mountGuestConsent} from '/account-sync/guest-consent-ui.mjs';
import {createGuestAdoption} from '/account-sync/guest-adoption.mjs';
import {createRetainedCopyPublication} from '/account-sync/installed-backup.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const scope={subject:id(1),generation:1};
let writes=0;
const deck=(id,name,unresolved=[])=>({id,name,kind:'built',cmd:['commander'],cards:{commander:1,plains:99},pr:{},unresolved});
const entries=[deck('good','Verified deck'),deck('bad-print','Printing needs review'),deck('bad-import','Import needs review',[{name:'fixture'}])];
const sources=new Map(entries.map(d=>[d.id,{deck:d,pinned:false}]));
const resolver=slug=>({name:slug==='commander'?'Fixture Commander':'Plains',printingId:id(slug==='commander'?2:3),setCode:'abc',collectorNumber:slug==='commander'?'1':'2',finish:'nonfoil'});
const adoption=createGuestAdoption({currentScope:()=>scope,readGuestDeck:s=>sources.get(s),prepareDeck:async d=>{
  if(d.id==='bad-print')throw Error('Exact card identity or printing unavailable');
  return resolver;
},enqueueGuestCopy:async()=>{writes++;return {existing:false,record:{}};}});
const publicWrites=[],revision='a'.repeat(64);
const publication=createRetainedCopyPublication({currentScope:()=>scope,
 readCopies:async()=>[{id:id(10),name:'Verified deck',revision},{id:id(11),name:'Another verified deck',revision}],
 prepareOwner:async(deck,options)=>{if(options.expectedRevision!==revision)throw Error('Revision must be pinned');return {
 active:false,publish:async options=>{if(options.confirmed!==true)throw Error('Explicit confirmation required');publicWrites.push(deck);}
 };}});
window.copyFixture={writes:()=>writes,publicWrites:()=>publicWrites,dispose:mountGuestConsent({window,account:{syncScope:()=>scope},adoption,
 source:{list:()=>entries.map(({id,name,kind})=>({id,name,kind})),completeSelection:()=>false},activate:()=>false,publication})};
</script></body></html>`;
(async()=>{
 const allowed=new Set(['/styles.css','/account-sync/guest-consent-ui.mjs','/account-sync/guest-adoption.mjs','/account-sync/canonical-codec.mjs','/account-sync/installed-backup.mjs','/account-sync/guest-device-source.mjs','/account-sync/native-catalog.mjs']);
 const server=http.createServer(async(req,res)=>{
  try{if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(fixture);return;}
   if(!allowed.has(req.url)){res.writeHead(404).end();return;}
   res.setHeader('Content-Type',req.url.endsWith('.css')?'text/css':'application/javascript');
   res.end(await fs.readFile(path.join(process.cwd(),req.url.slice(1))));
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
  const entry=panel.getByRole('button',{name:'Review device decks',exact:true});
  await entry.tap();
  assert.equal(await entry.isVisible(),false,'entry button must be hidden during review');
  const all=panel.getByRole('button',{name:'Select all',exact:true});
  await all.tap();
  const review=panel.getByRole('button',{name:'Review selected decks',exact:true});
  await review.tap();
  await panel.getByText(/Could not verify:.*Printing needs review.*exact card printing.*Import needs review.*unresolved imported cards/).waitFor();
  for(const name of ['Verified deck','Printing needs review','Import needs review']){
   const box=panel.getByRole('checkbox',{name,exact:true});
   assert.equal(await box.isChecked(),true);assert.equal(await box.isEnabled(),true);
  }
  assert.equal(await page.evaluate(()=>window.copyFixture.writes()),0);
  await panel.getByRole('checkbox',{name:'Printing needs review',exact:true}).uncheck();
  await panel.getByRole('checkbox',{name:'Import needs review',exact:true}).uncheck();
  await review.tap();
  await panel.getByText('Verified deck · 100 cards',{exact:true}).waitFor();
  const copy=panel.getByRole('button',{name:'Copy privately',exact:true});
  assert.equal(await copy.isEnabled(),false);
  await panel.getByRole('checkbox',{name:/These decks belong to me/}).check();
  await copy.tap();
  await panel.getByText(/Verified deck — Saved on this device; waiting to sync/).waitFor();
  assert.equal(await page.evaluate(()=>window.copyFixture.writes()),1);
  await panel.getByRole('button',{name:'Done',exact:true}).tap();
  assert.equal(await entry.isVisible(),true);
  await panel.getByRole('button',{name:'Review copied decks for publishing',exact:true}).tap();
  await panel.getByText('Another verified deck · 100 cards',{exact:true}).waitFor();
  const publish=panel.getByRole('button',{name:'Publish selected decks',exact:true});
  assert.equal(await publish.isEnabled(),false);
  assert.deepEqual(await page.evaluate(()=>window.copyFixture.publicWrites()),[]);
  await panel.getByRole('checkbox',{name:'Verified deck',exact:true}).check();
  await publish.tap();
  await panel.getByText('1 published · 0 already public.',{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.copyFixture.publicWrites()),['00000000-0000-4000-8000-000000000010']);
  assert.equal(await panel.getByRole('link',{name:'View Commander Discovery',exact:true}).getAttribute('href'),'#/cards/commanders');
  console.log('Retained device failed batch selection, explicit retry, verified-only queue and explicit selected publishing PASS: '+(wk?'WebKit':'Chromium'));
  await context.close();
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});
