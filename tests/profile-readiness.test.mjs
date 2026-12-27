import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppAccount} from '../installed-social/auth/app-account.mjs';
import {observeAccountProfile} from '../installed-social/installed-ui/profile-account-avatar.mjs';
const self={relationship:'self',id:'45454545-4545-4545-8545-454545454545',display_name:'Owner',handle:'owner',discoverable:false,accepts_requests:true,theme:'violet',bio:''};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
class El extends EventTarget{
  constructor(tag){super();this.tag=tag;this.children=[];this.attrs={};this.isConnected=true;this.style={setProperty(){},removeProperty(){}};}
  append(e){this.children.push(e)}
  replaceChildren(){this.children=[]}
  setAttribute(k,v){this.attrs[k]=v}
  querySelector(s){return all(this).find(e=>s==='.profile-requests'&&e.attrs.class?.includes('profile-requests'))}
}
const all=el=>el?[el,...el.children.flatMap(all)]:[];
const field=(el,role)=>all(el).find(e=>e.attrs['aria-label']===role);
function env(account,api){
  let target=null,username=null;
  const app=new EventTarget();app.EvercraftAccount=account;
  const root={createElement:tag=>new El(tag),querySelector:s=>s==='[data-evercraft-profile-username]'?username:target};
  const notify=()=>app.dispatchEvent(new Event('evercraft:account-changed'));
  const cleanup=observeAccountProfile({api,snapshot:account.snapshot,root,app});
  return {notify,cleanup,open(){target=new El('section');username=new El('div');notify();return {target,username};},close(){if(target)target.isConnected=false;target=username=null;notify()}};
}
test('verified account receipt renders all settings in the same turn on every editor entry, without a new read',async()=>{
  let verified=self,reads=0;
  const account=createAppAccount({client:{action:async()=>[verified]},storage:{getItem:()=>null}});
  await account.getStatus();
  const receipt=account.profileSettings();
  assert.equal(receipt.accepts_requests,true);assert.equal(receipt.discoverable,false);
  assert(!Object.hasOwn(receipt,'email'));
  const ui=env(account,()=>{reads++;return new Promise(()=>{})});
  try{
    for(let i=0;i<3;i++){
      const {target,username}=ui.open();
      assert.equal(all(username).find(e=>e.tag==='input').value,'owner');
      assert.equal(field(target,'Private profile').checked,true);
      assert.equal(field(target,'Allow friend requests').checked,true);
      assert.equal(field(target,'Private profile').disabled,false);
      assert(!all(target).some(e=>e.textContent?.includes('Loading')));
      ui.close();
    }
    assert.equal(reads,0);
    verified={...self,accepts_requests:false};
    await account.getStatus({force:true});
    const {target}=ui.open();
    assert.equal(field(target,'Allow friend requests').checked,false);
    account.invalidate();ui.notify();
    assert.equal(account.profileSettings(),null);assert.equal(target.hidden,true);
    assert.equal(target.children.length,0);
  }finally{ui.cleanup()}
});
test('fallback preparation joins a single in-flight read, then retains only the verified current generation',async()=>{
  let state={state:'signed-in',generation:1},release,reads=0;
  const response=new Promise(resolve=>release=resolve);
  const ui=env({snapshot:()=>state},()=>{reads++;return response});
  try{
    const first=ui.open();
    assert.equal(field(first.target,'Private profile').disabled,true);
    assert.equal(field(first.target,'Private profile').attrs.role,undefined);
    ui.close();
    const second=ui.open();
    await settle();assert.equal(reads,1);release({data:self});await settle();
    assert.equal(field(second.target,'Private profile').checked,true);
    ui.close();const third=ui.open();
    assert.equal(field(third.target,'Private profile').disabled,false);
    state={state:'signed-out',generation:2};ui.notify();
    assert.equal(third.target.hidden,true);
  }finally{ui.cleanup()}
});
test('a delayed former-account response is not admitted into a new signed-in editor',async()=>{
  let state={state:'signed-in',generation:1},finishOld,finishNew,reads=0;
  const old=new Promise(resolve=>finishOld=resolve),next=new Promise(resolve=>finishNew=resolve);
  const ui=env({snapshot:()=>state},()=>++reads===1?old:next);
  try{
    ui.open();await settle();
    ui.close();state={state:'signed-in',generation:2};ui.notify();const current=ui.open();
    await settle();finishOld({data:self});await settle();
    assert.equal(field(current.target,'Private profile').disabled,true);
    finishNew({data:{...self,id:'different-owner',handle:'different',discoverable:true,accepts_requests:false}});
    await settle();
    assert.equal(all(current.username).find(e=>e.tag==='input').value,'different');
    assert.equal(field(current.target,'Private profile').checked,false);
  }finally{ui.cleanup()}
});
