import test from 'node:test';
import assert from 'node:assert/strict';
import {observeAccountProfile} from '../installed-social/installed-ui/profile-account.mjs';
const settle=()=>new Promise(resolve=>setImmediate(resolve));
class Element{
  constructor(tag){this.tag=tag;this.isConnected=true;this.children=[];this.handlers={};this.attrs={};this.value='';}
  append(child){this.children.push(child);}
  setAttribute(k,v){this.attrs[k]=v;}
  replaceChildren(){this.children=[];}
  addEventListener(k,f){this.handlers[k]=f;}
}
const walk=(item,filter)=>[...(filter(item)?[item]:[]),...item.children.flatMap(child=>walk(child,filter))];
const find=(item,label)=>walk(item,x=>x.textContent===label)[0];
function fixture(state,data){
  const target=new Element('section');
  const calls=[], writes=[],events=new Map();
  let snapshot=state;
  const api=async(path,payload)=>{
    calls.push(path);
    if(payload){writes.push(payload);return {};}
    return {data};
  };
  const app={addEventListener:(k,f)=>events.set(k,f),removeEventListener:k=>events.delete(k),EvercraftAccount:{getStatus:async()=>snapshot}};
  const root={createElement:t=>new Element(t),querySelector:()=>target};
  const dispose=observeAccountProfile({api,snapshot:()=>snapshot,root,app});
  return {target,calls,writes,dispose,update(next){snapshot=next;events.get('evercraft:account-changed')?.();}};
}
test('anonymous Profile keeps local media without trying to load a private record',async()=>{
   const {target,calls,dispose}=fixture({state:'signed-out',generation:0});
   await settle();
   assert(find(target,'Sign in to Evercraft'));
   assert.equal(calls.length,0);
   dispose();
});
test('server account edit reads only self and mutates no original media or deck fields',async()=>{
   const data={relationship:'self',display_name:'Fixture owner',handle:'fixture',bio:'Owned profile',theme:'violet',discoverable:false,accepts_requests:true};
   const s=fixture({state:'signed-in',generation:1},data);await settle();
   assert(find(s.target,'Signed in to Evercraft.'));
   const form=walk(s.target,x=>x.tag==='form')[0];
   find(form,'Account display name').children[0].value='Updated fixture';
   await form.handlers.submit({preventDefault(){}});
   assert.deepEqual(s.writes,[{operation:'profile',name:'Updated fixture',handle:'fixture',bio:'Owned profile',theme:'violet',discoverable:false,requests:true}]);
   assert(find(s.target,'Account settings saved.'));
   assert.deepEqual(s.calls,['/api/home-screen/social?view=profile','/api/home-screen/social','/api/home-screen/social?view=profile']);
   s.update({state:'signed-out',generation:2});await settle();
   assert.equal(walk(s.target,x=>x.tag==='form').length,0);
   s.dispose();
});
