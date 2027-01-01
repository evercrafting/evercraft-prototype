import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createCommunityDeckClient} from '../installed-social/community-decks-client.mjs';
import {prepareInstalledVisibilitySelection} from '../account-sync/installed-shell-bootstrap.mjs';

const A='00000000-0000-4000-8000-000000000001';
const D='00000000-0000-4000-8000-000000000002';
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const settle=()=>new Promise(resolve=>setImmediate(resolve));

function banner(){
 const status={textContent:'',classList:{toggle(){}}};
 const main={querySelector:()=>status,matches:()=>false};
 let states=['cached'],read=null;
 const mounted={state:'ready',editor:null,message:'',savedMessage:'',guard:()=>true,
   actions:{readSyncStates:async()=>read?read():[...states]}};
 const context=vm.createContext({accountShellDocument:mounted,Bt:main,queueMicrotask,Map});
 const start=app.indexOf('const accountSyncedMessages=');
 const end=app.indexOf('function accountEditorActive(',start);
 assert(start>=0&&end>start);
 vm.runInContext(app.slice(start,end),context);
 return {context,mounted,status,main,set:v=>{states=v;},hold:fn=>{read=fn;}};
}

for(const [pending,synced] of [
 ['Saved on this device · cloud sync pending','Saved to cloud'],
 ['Deletion saved on this device · cloud sync pending','Deletion synced to cloud'],
 ['Imported on this device · cloud sync pending','Imported and saved to cloud'],
 ['Saved on this device · verifying cloud copy','Saved to cloud'],
 ['Account deck · changes save to this device first','']
])test('banner updates in place after outbox drains: '+pending,async()=>{
 const b=banner();
 b.set([pending.startsWith('Deletion')?'delete-pending':'queued','cached']);
 b.context.mountedAccountMessage(pending);
 await settle();await settle();
 assert.equal(b.status.textContent,pending);
 await b.context.refreshMountedAccountSyncMessage();
 assert.equal(b.mounted.message,pending);
 b.mounted.editor={phase:'editing'};
 b.set([pending.startsWith('Deletion')?'deleted':'synced-awaiting-read','cached']);
 await b.context.refreshMountedAccountSyncMessage();
 assert.equal(b.status.textContent,synced);
 assert.equal(b.mounted.message,synced);
 b.context.mountedAccountStatus(b.main,b.mounted.message);
 assert.equal(b.status.textContent,synced);
});

test('sync completing before the editor renders does not restore a pending banner',async()=>{
 const b=banner();
 b.mounted.message=b.mounted.savedMessage='Saved on this device · cloud sync pending';
 b.set(['cached']);
 await b.context.refreshMountedAccountSyncMessage();
 assert.equal(b.mounted.savedMessage,'Saved to cloud');
 // Also reconcile when rendering is the first event after a fast sync.
 b.mounted.message='Saved on this device · cloud sync pending';
 b.context.mountedAccountStatus(b.main,b.mounted.message);
 await settle();await settle();
 assert.equal(b.status.textContent,'Saved to cloud');
});

test('banner preserves conflicts and unrelated messages and ignores stale account reads',async()=>{
 const b=banner();
 b.set(['conflict']);
 b.mounted.message='Deletion saved on this device · cloud sync pending';
 b.status.textContent=b.mounted.message;
 await b.context.refreshMountedAccountSyncMessage();
 assert.equal(b.status.textContent,'Saved on this device · cloud conflict needs review');

 b.mounted.message='Cloud refresh unavailable. Your draft is still here.';
 b.status.textContent=b.mounted.message;
 b.set(['cached']);
 await b.context.refreshMountedAccountSyncMessage();
 assert.equal(b.status.textContent,'Cloud refresh unavailable. Your draft is still here.');

 b.mounted.message='Saved on this device · cloud sync pending';
 b.status.textContent=b.mounted.message;
 b.hold(async()=>{throw Error('offline');});
 await b.context.refreshMountedAccountSyncMessage();
 assert.equal(b.status.textContent,'Saved on this device · cloud sync pending');

 let release;
 b.hold(()=>new Promise(resolve=>{release=resolve;}));
 const old=b.context.refreshMountedAccountSyncMessage();
 b.hold(null);b.set(['queued']);
 b.context.mountedAccountMessage('Deletion saved on this device · cloud sync pending');
 release(['cached']);await old;await settle();await settle();
 assert.equal(b.status.textContent,'Deletion saved on this device · cloud sync pending');

 b.hold(()=>new Promise(resolve=>{release=resolve;}));
 const retired=b.context.refreshMountedAccountSyncMessage();
 b.context.accountShellDocument={message:'another account'};
 release(['cached']);await retired;
 assert.equal(b.status.textContent,'Deletion saved on this device · cloud sync pending');
});

test('installed shell delivers sync notifications to the banner without depending on a library redraw',async()=>{
 const bootstrap=fs.readFileSync(new URL('../account-sync/installed-shell-bootstrap.mjs',import.meta.url),'utf8');
 const start=bootstrap.indexOf('notify:status=>{');
 assert(start>=0);
 const end=bootstrap.indexOf(',notifyPreference:',start);
 const calls=[];
 const notify=vm.runInNewContext('({'+bootstrap.slice(start,end)+'})',{
   surface:{publishSyncStatus:()=>calls.push('banner')},refresh:()=>calls.push('library')
 }).notify;
 notify({state:'checking'});assert.deepEqual(calls,[]);
 notify({state:'outbox-flushed'});assert.deepEqual(calls,['banner']);
 notify({state:'checked'});assert.deepEqual(calls,['banner','banner','library']);
 assert.match(app,/publishSyncStatus\(state\)\{[\s\S]{0,700}?void refreshMountedAccountSyncMessage\(accountShellDocument\);/);
 assert.match(bootstrap,/readSyncStates:async\(\)=>/);
});

function visibility(){
 let scope={subject:A,generation:1},version=1,value='public',counter=10;
 let lose=false;
 const writes=[],receipts=new Map();
 const client=createCommunityDeckClient({enabled:true,brokerURL:'https://api.invalid/',appOrigin:'https://app.invalid/',
   currentContext:()=>({state:'member',...scope}),
   verifiedSession:async()=>({access:'a'.repeat(43),device:'b'.repeat(43)}),sameSession:()=>true,
   newId:()=> '00000000-0000-4000-8000-'+String(++counter).padStart(12,'0'),
   transport:async(url,options)=>{
     const b=JSON.parse(options.body);
     if(b.action==='communityDecks.visibilityState')
       return Response.json({data:{revision:'a'.repeat(64),visibility:value,version,active:false}});
     assert.equal(b.action,'communityDecks.setVisibility');
     writes.push(b);
     if(receipts.has(b.requestId)){
       const receipt=receipts.get(b.requestId);
       return Response.json({data:{...receipt,currentVersion:version,currentVisibility:value}});
     }
     if(b.expectedVersion!==version)return Response.json({error:'stale_publication'},{status:409});
     version++;value=b.visibility;
     const data={version,visibility:value,currentVersion:version,currentVisibility:value,
       publication:{status:'not-published',reason:value==='public'?'analysis-not-current':'public-intent-absent'}};
     receipts.set(b.requestId,data);
     if(lose){lose=false;throw Error('response lost');}
     return Response.json({data});
   }});
 return {client,writes,prepare:()=>prepareInstalledVisibilitySelection({enabled:true,currentScope:()=>scope,
   client:{communityDeckClient:async()=>client},deckId:D}),
   lose:()=>{lose=true;},external:v=>{value=v;version++;},switchAccount:()=>{scope={subject:D,generation:2};},
   current:()=>({version,value})};
}

test('one visibility sheet supports Private then Public and further choices with a single tap each',async()=>{
 const v=visibility(),s=await v.prepare();
 for(const choice of ['private','public','friends','public','private']){
   const r=await s.commit(choice);
   assert.equal(r.currentVisibility,choice);
 }
 assert.deepEqual(v.writes.map(w=>[w.visibility,w.expectedVersion]),
   [['private',1],['public',2],['friends',3],['public',4],['private',5]]);
 assert.equal(new Set(v.writes.map(w=>w.requestId)).size,5);
});

test('subsequent visibility choices preserve lost-response replay, concurrent changes and account fences',async()=>{
 const v=visibility(),s=await v.prepare();
 await s.commit('private');
 v.lose();
 await assert.rejects(s.commit('public'));
 assert.equal((await s.commit('public')).currentVisibility,'public');
 assert.deepEqual(v.writes[1],v.writes[2]);

 v.external('friends');
 await assert.rejects(s.commit('private'),{status:409});
 assert.deepEqual(v.current(),{version:4,value:'friends'});
 const count=v.writes.length;
 await assert.rejects(s.commit('public'));
 assert.equal(v.writes.length,count);

 const next=await v.prepare();
 await next.commit('private');
 v.switchAccount();
 await assert.rejects(next.commit('public'),/Account changed/);
 assert.equal(v.writes.length,count+1);
});
