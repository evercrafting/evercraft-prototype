import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createAccountReleaseAdmission} from '../account-sync/release-admission.mjs';
import {createRetainedCollectionsSurface,bindInstalledCollectionsRoutes} from '../collections/collection-installed-surface.mjs';

const owner={subject:'60000000-0000-4000-8000-000000000001',generation:1};
const other={subject:'60000000-0000-4000-8000-000000000002',generation:2};

test('retained canonical receipt refreshes only the existing verified feature binding',async()=>{
 let scope=owner,mode='legacy',clock=1,opens=0,refreshes=0,closes=0,activations=0,current;
 const admission=createAccountReleaseAdmission({
  currentScope:()=>scope,deviceLibraryState:()=>'present',
  readMode:async()=>({data:{subject:scope.subject,data:{mode}},isCurrent:()=>true}),
  now:()=>clock,activate(){activations++;throw Error('must not mount a deck document');},
  retain(_scope,isCurrent){opens++;current=isCurrent;assert(isCurrent());return {
   refreshVerifiedCollections(){assert(isCurrent());refreshes++;},
   resumePendingCopies(){},close(){closes++;}
  };}
 });
 assert.equal(await admission.check(),false);assert.equal(opens,0);
 mode='canonical';assert.equal(await admission.check(),false);
 assert.equal(opens,1);assert(current());assert(admission.deviceWritable());
 clock+=30000;await admission.check();assert.equal(refreshes,1);assert.equal(opens,1);
 clock+=61000;assert.equal(current(),false);
 await admission.check();assert.equal(refreshes,2);assert(current());
 scope=other;assert.equal(current(),false);await admission.check();
 assert.equal(closes,1);assert.equal(activations,0);
});

test('retained Collections exposes no deck ownership mount and fences scope loss',()=>{
 let scope=owner,readScope,senderScope;
 const surface=createRetainedCollectionsSurface({enabled:true,account:{syncScope:()=>scope},
  client:{accountDeckSender({currentScope}){senderScope=currentScope;return {};}},
  createInventoryReader({currentScope}){readScope=currentScope;return ()=>{throw Error('no eager inventory read');}},
  catalog:{describeExactPrinting(){return null;}}
 });
 assert(surface.available());assert.equal(readScope(),owner);assert.equal(senderScope(),owner);
 assert.equal(surface.mountOwnership({isConnected:true},{signal:new AbortController().signal,deckId:owner.subject}),false);
 scope=other;
 assert.equal(readScope(),null);assert.equal(senderScope(),null);assert.equal(surface.available(),false);
 scope=owner;assert.equal(surface.available(),false);surface.close();
 assert.equal(createRetainedCollectionsSurface({enabled:false}),null);
});

test('collection-only route withdraws bound workspace and will not inherit a new owner',()=>{
 let scope=owner,closed=0,opened=0;
 const surface=bindInstalledCollectionsRoutes({collectionOnly:true,
  ports:{account:{syncScope:()=>scope},connect(){throw Error('unused');}},
  mountCollection(){opened++;return {refresh(){return true;},close(){closed++;}};}
 });
 const controller=new AbortController(),host={isConnected:true};
 assert(surface.mountRoute(host,{signal:controller.signal}));assert.equal(opened,1);
 scope=null;assert.equal(surface.available(),false);assert.equal(closed,1);
 scope=other;assert.equal(surface.mountRoute(host,{signal:controller.signal}),false);assert.equal(opened,1);
});

test('the exact active auth module and retained admission import are shell-pinned',async()=>{
 const {readFileSync}=await import('node:fs'),{createHash}=await import('node:crypto');
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const html=read('index.html'),worker=read('sw.js'),bootstrap=read('installed-social/auth/bootstrap.mjs');
 const shell=worker.split('const SHELL_INTEGRITY = {')[0];
 const keys=[
  html.match(/<script type="module" src="\.\/(installed-social\/auth\/bootstrap\.mjs\?v=[^"]+)"/)?.[1],
  'account-sync/'+bootstrap.match(/\.\.\/\.\.\/account-sync\/(release-admission\.mjs\?v=[^']+)'/)?.[1],
  'account-sync/installed-shell-bootstrap.mjs',
  'collections/collection-installed-surface.mjs'
 ];
 for(const key of keys){
  assert(key&&shell.includes("'"+key+"',"),'missing shell pin '+key);
  const bytes=readFileSync(new URL('../'+key.split('?')[0],import.meta.url));
  const expected='sha256-'+createHash('sha256').update(bytes).digest('base64');
  assert(worker.includes(JSON.stringify(key)+': '+JSON.stringify(expected)),'wrong exact pin '+key);
 }
});
