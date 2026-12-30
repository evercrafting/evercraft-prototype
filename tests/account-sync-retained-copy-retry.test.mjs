import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountReleaseAdmission} from '../account-sync/release-admission.mjs';
import {connectRetainedDeviceBackup} from '../account-sync/installed-shell-bootstrap.mjs';
import {createGuestAdoption} from '../account-sync/guest-adoption.mjs';
import {hasPendingGuestCopies,listSyncedGuestCopies} from '../account-sync/outbox.mjs';
import {createRetainedCopyPublication} from '../account-sync/installed-backup.mjs';

const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A={subject:id(1),generation:1},B={subject:id(2),generation:2},D=id(3);
const queued=()=>({subject:A.subject,deckId:D,revision:null,adoptionFingerprint:'a'.repeat(64),
  pending:{id:id(4),baseRevision:null,intent:{kind:'save'}},conflict:null});
function retainedFixture(initial=null){
  let row=initial,scope=A,clock=0,opens=0,wakes=0,reads=0,binding,closed=0,blocked=true;
  const window={
    EvercraftAccountSyncPorts:{readCard:()=>null,findCard:()=>null,lookupExact:()=>null},
    document:{body:{},querySelector:()=>null},
    MutationObserver:class{observe(){}disconnect(){}},addEventListener(){},removeEventListener(){},
    localStorage:{getItem(){reads++;throw Error('Legacy device data must not be read during resume');}}
  };
  const account={syncScope:()=>scope};
  const admission=createAccountReleaseAdmission({currentScope:account.syncScope,now:()=>clock,
    deviceLibraryState:()=>'present',readMode:async()=>({data:{subject:scope.subject,data:{mode:'canonical'}},isCurrent:()=>true}),
    activate:()=>{throw Error('Retained library must never be replaced');},
    retain:(_s,current)=>{
      binding=connectRetainedDeviceBackup({account,client:{},window,isCurrent:current,
        openOutbox:async()=>({deckIds:async s=>{assert.equal(s,A.subject);return row?[D]:[];},
          read:async(s,d)=>{assert.equal(s,A.subject);assert.equal(d,D);return row;},close(){}}),
        openLibrary:async({account:scoped})=>{
          opens++;return {lifecycle:{async wake(){
            assert.deepEqual(scoped.syncScope(),A);wakes++;
            if(blocked)return {state:'unavailable'};
            row={...row,pending:null,cachedSnapshot:{},revision:'b'.repeat(64)};
            return {state:'checked'};
          }},close(){closed++;}};
        }});
      return binding;
    }});
  return {admission,get binding(){return binding;},get row(){return row;},
    get counts(){return {opens,wakes,reads,closed};},set clock(v){clock=v;},set blocked(v){blocked=v;},
    set scope(v){scope=v;}};
}
test('a retained device with no previously consented copy does not open a cloud lifecycle or read its original decks',async()=>{
  const f=retainedFixture();
  await f.admission.check();await f.binding.resumePendingCopies();
  assert.deepEqual(f.counts,{opens:0,wakes:0,reads:0,closed:0});
});
test('cold retained-device admission resumes the original durable copy, fresh mode receipt retries a failed wake, no re-consent or second deck',async()=>{
  const original=queued(),f=retainedFixture(original);
  await f.admission.check();await f.binding.resumePendingCopies();
  assert.deepEqual(f.row,original);assert.equal(f.counts.opens,1);assert.equal(f.counts.wakes,1);
  f.clock=61000;f.blocked=false;
  // Expired admission, just as a backgrounded phone before mode refresh.
  await f.binding.resumePendingCopies();assert.equal(f.counts.wakes,1);
  await f.admission.check();await f.binding.resumePendingCopies();
  assert.equal(f.counts.opens,1);assert.equal(f.counts.wakes,2);
  assert.equal(f.row.deckId,D);assert.equal(f.row.pending,null);assert.equal(f.counts.reads,0);
  // A fulfilled copy is not periodically re-sent or re-opened.
  f.clock=92000;await f.admission.check();await f.binding.resumePendingCopies();assert.equal(f.counts.wakes,2);
  f.scope=B;await f.admission.check();assert.equal(f.counts.closed,1);
});
test('an outbox check is account fenced and excludes unrelated, conflicted, deleted and completed data',async()=>{
  let row=queued(),live=true;
  const storage={deckIds:async()=>[D],read:async()=>row};
  const check=()=>hasPendingGuestCopies({storage,scope:A,isCurrent:()=>live});
  assert.equal(await check(),true);
  for(const candidate of [
    {...queued(),subject:B.subject}, // actor mismatch must reject
    {...queued(),adoptionFingerprint:undefined},{...queued(),conflict:{revision:'a'.repeat(64)}},
    {...queued(),remoteTombstone:{revision:'a'.repeat(64)}},
    {...queued(),revision:'b'.repeat(64),pending:{...queued().pending,baseRevision:'b'.repeat(64)}},
    {...queued(),pending:null,cachedSnapshot:{},lastApplied:{intent:{kind:'save'}}}
  ]){
    row=candidate;if(row.subject!==A.subject)await assert.rejects(check);else assert.equal(await check(),false);
  }
  row=queued();storage.read=async()=>{live=false;return row;};await assert.rejects(check,/Account changed/);
});
test('multi-deck review identifies each failed deck without making a partial plan or queuing any writes',async()=>{
  const deck=(sourceId)=>({id:sourceId,name:sourceId,cmd:[],cards:{plains:1},pr:{}});
  const rows=new Map(['good','unresolved','bad-print'].map(s=>[s,{deck:deck(s),pinned:false}]));
  rows.get('unresolved').deck.unresolved=[{name:'fixture'}];
  let writes=0,scope=A;
  const adoption=createGuestAdoption({currentScope:()=>scope,readGuestDeck:async s=>rows.get(s),
    prepareDeck:async d=>{
      if(d.id==='bad-print')throw Error('Exact card identity or printing unavailable');
      return ()=>({name:'Plains',printingId:id(8),setCode:'abc',collectorNumber:'1',finish:'nonfoil'});
    },enqueueGuestCopy:async()=>{writes++;return {existing:false,record:{}};}});
  const review=await adoption.prepare(['good']);
  await assert.rejects(adoption.prepare(['good','unresolved','bad-print']),e=>{
    assert.deepEqual(e.deckFailures,[{sourceId:'unresolved',reason:'unresolved-import'},{sourceId:'bad-print',reason:'printing'}]);
    assert.equal(e.unchecked,0);return true;
  });
  assert.equal(writes,0);await assert.rejects(adoption.confirm({confirmationId:review.confirmationId,choice:'copy-privately'}));
  const explicit=await adoption.prepare(['good']);
  await adoption.confirm({confirmationId:explicit.confirmationId,choice:'copy-privately'});
  assert.equal(writes,1);
});
const revision='b'.repeat(64),ts='2026-12-20T08:00:00Z';
function copiedDeck(deckId=D){
  const card=(name,qty,commander,printing_id)=>({deck_id:deckId,board:'main',name,qty,commander,printing_id,finish:'nonfoil',set_code:'abc',collector_number:'1',tags:[],role_add:[],role_remove:[],marks:[]});
  return {...queued(),deckId,revision,pending:null,cachedSnapshot:{deck:{id:deckId,name:'Verified copy',updated_at:ts,created_at:ts,notes:'Private',prefs:{},organization:{},account_sync_details:{},visibility:'private',discover:false,friends:false},cards:[card('Fixture commander',1,true,id(8)),card('Plains',99,false,id(9))],versions:[],revision}};
}
test('publication candidates are only fully verified 100-card copied snapshots, never unrelated data or private notes',async()=>{
  let live=true,row=copiedDeck();
  const storage={deckIds:async subject=>{assert.equal(subject,A.subject);return [D];},read:async(subject,deckId)=>{assert.equal(subject,A.subject);assert.equal(deckId,D);return row;}};
  const read=()=>listSyncedGuestCopies({storage,scope:A,isCurrent:()=>live});
  assert.deepEqual(await read(),[{id:D,name:'Verified copy',revision}]);
  for(const bad of [{...copiedDeck(),adoptionFingerprint:null},{...copiedDeck(),pending:queued().pending},{...copiedDeck(),readUnavailable:true},{...copiedDeck(),lastApplied:{}},{...copiedDeck(),remoteTombstone:{}},{...copiedDeck(),conflict:{}},{...copiedDeck(),revision:'c'.repeat(64)}]){
    row=bad;assert.deepEqual(await read(),[]);
  }
  row=copiedDeck();row.cachedSnapshot.cards[1].qty=98;assert.deepEqual(await read(),[]);
  row=copiedDeck();row.cachedSnapshot.cards[1].printing_id=null;assert.deepEqual(await read(),[]);
  row=copiedDeck();row.cachedSnapshot.cards[0].commander=false;assert.deepEqual(await read(),[]);
  row=copiedDeck();row.subject=B.subject;await assert.rejects(read,/scope/);
  row=copiedDeck();storage.read=async()=>{live=false;return row;};await assert.rejects(read,/Account changed/);
});
test('only the explicitly selected copied revision may publish; review and invalid confirmation do not write',async()=>{
  let scope=A;const other=id(11),calls=[];
  const publication=createRetainedCopyPublication({currentScope:()=>scope,
    readCopies:async()=>[{id:D,name:'First',revision},{id:other,name:'Second',revision}],
    prepareOwner:async(deck,options)=>{calls.push(['prepare',deck,options]);return {active:false,publish:async options=>calls.push(['publish',deck,options])};}});
  const plan=await publication.review();assert.deepEqual(plan.decks,[{id:D,name:'First',cards:100},{id:other,name:'Second',cards:100}]);
  await assert.rejects(publication.confirm({handle:plan.handle,selected:[D]}));
  await assert.rejects(publication.confirm({handle:plan.handle,selected:[id(99)],confirmed:true}));
  assert.deepEqual(calls,[]);
  assert.deepEqual(await publication.confirm({handle:plan.handle,selected:[other],confirmed:true}),{published:1,already:0,failed:0,profilePrivate:false,stopped:false});
  assert.deepEqual(calls,[['prepare',other,{expectedRevision:revision}],['publish',other,{confirmed:true,description:''}]]);
  await assert.rejects(publication.confirm({handle:plan.handle,selected:[D],confirmed:true}));
  const second=await publication.review();scope=B;await assert.rejects(publication.confirm({handle:second.handle,selected:[D],confirmed:true}));assert.equal(calls.length,2);
});
test('publication does not overwrite active copies and stops before another deck on profile privacy or account change',async()=>{
  let scope=A,mode='private',calls=[];const other=id(11),third=id(12);
  const publication=createRetainedCopyPublication({currentScope:()=>scope,readCopies:async()=>[D,other,third].map(id=>({id,name:id,revision})),
    prepareOwner:async(deck)=>{calls.push(deck);if(deck===D)return {active:true};
      if(mode==='private')throw Object.assign(Error('profile private'),{code:'profile_not_public'});
      scope=B;return {active:false,publish:async()=>assert.fail('must not publish after account changes')};}});
  let plan=await publication.review();assert.deepEqual(await publication.confirm({handle:plan.handle,selected:[D,other,third],confirmed:true}),{published:0,already:1,failed:0,profilePrivate:true,stopped:false});assert.deepEqual(calls,[D,other]);
  mode='switch';calls=[];plan=await publication.review();assert.deepEqual(await publication.confirm({handle:plan.handle,selected:[D,other,third],confirmed:true}),{published:0,already:1,failed:0,profilePrivate:false,stopped:true});assert.deepEqual(calls,[D,other]);
});
