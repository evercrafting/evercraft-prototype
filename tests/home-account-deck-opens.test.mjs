import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createAccountDeckOpens} from '../account-sync/device-state.mjs';
import {createAppAccount} from '../installed-social/auth/app-account.mjs';

const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
const D='00000000-0000-4000-8000-000000000003',key='evercraft.account.deck-opens.v1';
function storage(){
 const data=new Map([['ec5','local guest library']]);
 return {getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
}
test('device visits persist across reloads only for their verified account and retire on sign-out',()=>{
 const s=storage();let scope={subject:A,generation:1};
 const first=createAccountDeckOpens({storage:s,currentScope:()=>scope});
 first.write(D,1000);
 const reloaded=createAccountDeckOpens({storage:s,currentScope:()=>scope});
 assert.deepEqual([...reloaded.read()],[[D,1000]]);
 scope=null;
 reloaded.retire();
 assert.equal(s.getItem(key),null);
 reloaded.write(D,2000);
 assert.equal(s.getItem(key),null,'retired account cannot write again');

 scope={subject:A,generation:2};
 const a=createAccountDeckOpens({storage:s,currentScope:()=>scope});a.write(D,3000);
 scope={subject:B,generation:3};
 assert.deepEqual([...a.read()],[]);
 a.write(D,4000);
 const b=createAccountDeckOpens({storage:s,currentScope:()=>scope});
 assert.deepEqual([...b.read()],[]);
 b.write(D,5000);
 a.retire();
 assert.deepEqual([...b.read()],[[D,5000]],'late withdrawal does not erase the next account');
 assert.equal(s.getItem('ec5'),'local guest library');
});

test('installed authentication clears device visits on sign-out or another account, even without a mounted library',async()=>{
 const s=storage();let user=A;
 const source=fs.readFileSync(new URL('../installed-social/auth/bootstrap.mjs',import.meta.url),'utf8');
 const start=source.indexOf('  const account=createAppAccount(');
 const end=source.indexOf('  window.EvercraftAccount=account;',start);
 assert.ok(start>=0&&end>start);
 const window=new EventTarget();
 const context={createAppAccount,localStorage:s,window,CustomEvent,
  root:{dataset:{},classList:{remove(){}}},routes:{},location:{hash:''},
  client:{
   verifiedProfile:async()=>({data:[{relationship:'self',id:user,display_name:'Player'}],isCurrent:()=>true}),
   logout:async()=>{}
  }};
 vm.runInNewContext(source.slice(start,end)+'\nthis.account=account;',context);
 const account=context.account;
 await account.getStatus({force:true});
 const first=createAccountDeckOpens({storage:s,currentScope:()=>account.syncScope()});
 first.write(D,1000);
 account.invalidate({checking:true});
 await account.getStatus({force:true});
 assert.equal(JSON.parse(s.getItem(key)).subject,A,'rechecking the same session retains visits');
 await account.signOut();
 assert.equal(s.getItem(key),null,'actual sign-out clears visits');

 s.setItem(key,JSON.stringify({subject:A,decks:{[D]:1000}}));
 user=B;
 await account.getStatus({force:true});
 assert.equal(account.syncScope().subject,B);
 assert.equal(s.getItem(key),null,'another verified account clears previous visits');
 assert.equal(s.getItem('ec5'),'local guest library');
});

test('unavailable device storage does not prevent opening an account deck',()=>{
 const fail=()=>{throw Error('storage unavailable');};
 const store=createAccountDeckOpens({storage:{getItem:fail,setItem:fail,removeItem:fail},currentScope:()=>({subject:A,generation:1})});
 assert.doesNotThrow(()=>store.write(D,1000));
 assert.deepEqual([...store.read()],[]);
 assert.doesNotThrow(()=>store.retire());
});
