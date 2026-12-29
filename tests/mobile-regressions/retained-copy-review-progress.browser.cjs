// Real consent controller and exact batch verifier, isolated seven-deck
// fixture. No production credentials, writes, or external network.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
const fixture=`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main id="installed-account-settings" data-settings-mode="account"></main><script type="module">
import {mountGuestConsent} from '/account-sync/guest-consent-ui.mjs';
import {createGuestAdoption} from '/account-sync/guest-adoption.mjs';
import {createNativeCatalog} from '/account-sync/native-catalog.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),scope={subject:id(1),generation:1};
const card=n=>({s:'fixture-'+n,n:'Fixture card '+n,sid:id(n+1000),set:'abc',cn:String(n),fin:['nonfoil']});
const deck=n=>({id:'deck-'+n,name:'Fixture deck '+(n+1),kind:'built',cmd:['fixture-'+(n*100+1)],cards:Object.fromEntries(Array.from({length:100},(_,i)=>['fixture-'+(n*100+i+1),1])),pr:{}});
const decks=Array.from({length:7},(_,n)=>deck(n)),source=new Map(decks.map(d=>[d.id,{deck:d,pinned:false}]));
const original=JSON.stringify(decks),counts=[];
let held=true,release,aborted=false,writes=0;
const catalog=createNativeCatalog({readCard:key=>({...card(Number(key.slice(8))),sid:null}),findCard:()=>null,lookupExact:()=>{throw Error('Unexpected sequential lookup')}});
const adoption=createGuestAdoption({currentScope:()=>scope,readGuestDeck:s=>source.get(s),prepareDeck:(d,_source,{signal})=>catalog.prepareDeck(d,{signal,batchLookup:async qs=>{
  counts.push(qs.length);
  const rows=qs.map(q=>card(Number(q.collectorNumber)));
  if(held){await new Promise(resolve=>{release=resolve;signal.addEventListener('abort',()=>{aborted=true;},{once:true});});}
  return rows;
}}),enqueueGuestCopy:async()=>{writes++;return {existing:false,record:{}};}});
mountGuestConsent({window,account:{syncScope:()=>scope},adoption,source:{list:()=>decks.map(({id,name,kind})=>({id,name,kind})),completeSelection:()=>false},activate:()=>false});
window.qa={release:()=>{held=false;release?.()},counts:()=>counts.slice(),writes:()=>writes,aborted:()=>aborted,unchanged:()=>JSON.stringify(decks)===original};
</script></body></html>`;
(async()=>{
 const allowed=new Set(['/account-sync/guest-consent-ui.mjs','/account-sync/guest-adoption.mjs','/account-sync/canonical-codec.mjs','/account-sync/native-catalog.mjs']);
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
  await page.clock.install();
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const panel=page.locator('[data-account-deck-copy]');
  await panel.getByRole('button',{name:'Review device decks',exact:true}).tap();
  await panel.getByRole('button',{name:'Select all',exact:true}).tap();
  const review=panel.getByRole('button',{name:'Review selected decks',exact:true});
  await review.tap();
  await panel.getByText(/Deck 1 of 7/).waitFor();
  assert.equal(await review.isEnabled(),false);
  await page.clock.fastForward(35001);
  await panel.getByText(/Verification stopped responding/).waitFor();
  assert.equal(await page.evaluate(()=>window.qa.aborted()),true);
  assert.equal(await review.isEnabled(),true);
  for(let n=1;n<=7;n++){const box=panel.getByRole('checkbox',{name:'Fixture deck '+n,exact:true});assert(await box.isChecked());assert(await box.isEnabled());}
  assert.equal(await page.evaluate(()=>window.qa.writes()),0);
  await page.evaluate(()=>window.qa.release());
  assert.equal(await panel.getByRole('button',{name:'Copy privately',exact:true}).count(),0);
  await review.tap();
  await panel.getByText('Fixture deck 7 · 100 cards',{exact:true}).waitFor();
  const consent=panel.getByRole('checkbox',{name:/These decks belong to me/}),copy=panel.getByRole('button',{name:'Copy privately',exact:true});
  assert.equal(await copy.isEnabled(),false);assert.equal(await page.evaluate(()=>window.qa.writes()),0);
  assert.deepEqual(await page.evaluate(()=>window.qa.counts()),[75,...Array(7).fill([75,25]).flat()]);
  await consent.check();await copy.tap();
  await panel.getByText(/Fixture deck 7 — Saved on this device; waiting to sync/).waitFor();
  assert.equal(await page.evaluate(()=>window.qa.writes()),7);
  assert.equal(await page.evaluate(()=>window.qa.unchanged()),true);
  console.log('Seven-deck batch review, timeout, preserved selection, late cancellation, exact recheck and consent PASS: '+(wk?'WebKit':'Chromium'));
  await context.close();
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});
