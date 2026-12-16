import assert from 'node:assert/strict';
import {test} from 'node:test';
import {observeAccountProfile} from '../installed-social/installed-ui/profile-account-avatar.mjs';

class Element extends EventTarget {
  isConnected=true;
  children=[];
  attrs=new Map();
  get childElementCount(){return this.children.length;}
  append(e){this.children.push(e);}
  replaceChildren(){this.children=[];}
  setAttribute(k,v){this.attrs.set(k,v);}
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){
  const field=new Element(),username=new Element(),root=new Element(),app=new EventTarget();
  root.createElement=()=>new Element();
  root.querySelector=selector=>selector==='[data-evercraft-profile-account]'?field:username;
  root.getElementById=()=>null;
  const open=()=>{
    const host=new Element(),controller=new AbortController();
    const sheet={matches:selector=>selector==='.profile-menu[role="dialog"]',querySelector:selector=>selector==='[data-profile-avatar-sharing]'?host:null};
    const event=new Event('evercraft:profile-avatar-menu');
    Object.defineProperty(event,'detail',{value:{sheet,signal:controller.signal}});
    root.dispatchEvent(event);
    return {host,controller};
  };
  return {root,app,field,open};
}
const profile={relationship:'self',id:'synthetic-owner',handle:'owner',discoverable:false,accepts_requests:true};

test('top photo dialog mounts friends sharing only after verified self, never the inline privacy area',async()=>{
  const {root,app,field,open}=fixture();
  let resolveProfile;
  const response=new Promise(resolve=>{resolveProfile=resolve;});
  const state={state:'signed-in',generation:1},mounted=[];
  const cleanup=observeAccountProfile({root,app,snapshot:()=>state,api:()=>response,extend:input=>mounted.push(input)});
  try{
    const closed=open();closed.controller.abort(); // first dialog closed before account read completes
    const current=open();
    assert.equal(mounted.length,0);
    resolveProfile({data:profile});
    await settle();
    assert.equal(mounted.length,1);
    assert.notEqual(mounted[0].target,field);
    assert.equal(mounted[0].target,current.host);
    assert.deepEqual(Object.keys(mounted[0]).sort(),['compact','data','picker','pickerButton','signal','target']);
    assert.equal(mounted[0].compact,true);
    assert.equal(mounted[0].signal.aborted,false);
    current.controller.abort();
    assert.equal(mounted[0].signal.aborted,true);
    const next=open();await settle();assert.equal(mounted.length,2);assert.equal(mounted[1].target,next.host);
    state.state='signed-out';state.generation++;
    app.dispatchEvent(new Event('evercraft:account-changed'));
    assert.equal(mounted[1].signal.aborted,true);
    open();await settle();assert.equal(mounted.length,2);
  }finally{cleanup();}
});

test('signed-out or unverified Profile cannot mount avatar sharing',async()=>{
  for(const state of ['signed-out','signed-in']){
    const {root,app,open}=fixture();const mounted=[];
    const cleanup=observeAccountProfile({root,app,snapshot:()=>({state,generation:1}),
      api:async()=>({data:{...profile,relationship:'friend'}}),extend:r=>mounted.push(r)});
    try{open();await settle();assert.equal(mounted.length,0);}
    finally{cleanup();}
  }
});
