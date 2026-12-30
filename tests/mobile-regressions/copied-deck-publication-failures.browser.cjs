// Exercise the exact installed consent UI and publication model with an
// isolated owner, partial rejection, and no real account or service writes.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
const fixture=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><main id="installed-account-settings" data-settings-mode="account"></main><script type="module">
import {mountGuestConsent} from '/account-sync/guest-consent-ui.mjs';
import {createRetainedCopyPublication} from '/account-sync/installed-backup.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const scope={subject:id(1),generation:1},revision='a'.repeat(64),names=['Successful fixture','Rejected fixture','Changed fixture','Unknown fixture'];
let writes=0;
const publication=createRetainedCopyPublication({currentScope:()=>scope,readCopies:async()=>names.map((name,i)=>({name,id:id(i+2),revision})),prepareOwner:async deck=>{
 if(deck===id(2))return {active:false,publish:async()=>{writes++;}};
 if(deck===id(3))throw Object.assign(Error('secret internal exception'),{code:'invalid_card'});
 if(deck===id(4))throw Object.assign(Error('secret internal exception'),{code:'stale_publication'});
 throw Error('secret internal exception');
}});
mountGuestConsent({window,account:{syncScope:()=>scope},adoption:{cancel(){}},source:{list:async()=>[]},publication});
window.qa={writes:()=>writes};
</script>`;
(async()=>{
 const allowed=new Set(['/account-sync/guest-consent-ui.mjs','/account-sync/installed-backup.mjs','/account-sync/native-catalog.mjs','/account-sync/guest-device-source.mjs']);
 const server=http.createServer(async(req,res)=>{try{
   if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(fixture);return;}
   if(!allowed.has(req.url)){res.writeHead(404).end();return;}
   res.setHeader('Content-Type','application/javascript');res.end(await fs.readFile(path.join(process.cwd(),req.url.slice(1))));
 }catch{res.writeHead(500).end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
  const context=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
  const page=await context.newPage();
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const panel=page.locator('[data-account-deck-copy]');
  await panel.getByRole('button',{name:'Review copied decks for publishing',exact:true}).tap();
  await panel.getByRole('button',{name:'Select all',exact:true}).tap();
  assert.equal(await page.evaluate(()=>window.qa.writes()),0);
  await panel.getByRole('button',{name:'Publish selected decks',exact:true}).tap();
  const status=panel.getByRole('status');
  await panel.getByText(/1 published · 0 already public · 3 could not be verified/).waitFor();
  const result=await status.innerText();
  assert.match(result,/Rejected fixture — a card or exact printing failed verification/);
  assert.match(result,/Changed fixture — saved revision changed; review the current version/);
  assert.match(result,/Unknown fixture — publication could not be verified/);
  assert.doesNotMatch(result,/secret internal exception|Successful fixture —/);
  assert.equal(await page.evaluate(()=>window.qa.writes()),1);
  await context.close();
  console.log('Partial publication receipt, selected names and safe reasons PASS '+(wk?'WebKit':'Chromium'));
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});
