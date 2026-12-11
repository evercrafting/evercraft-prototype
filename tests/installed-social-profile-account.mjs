import test from 'node:test';
import assert from 'node:assert/strict';
import {observeAccountProfile} from '../installed-social/installed-ui/profile-account.mjs';

const settle=()=>new Promise(resolve=>setImmediate(resolve));
class Element extends EventTarget{
  constructor(tag){super();this.tag=tag;this.isConnected=true;this.children=[];this.attrs={};this.value='';}
  append(child){this.children.push(child);}
  setAttribute(key,value){this.attrs[key]=value;}
  replaceChildren(){this.children=[];}
}
const walk=(node,filter)=>[...(filter(node)?[node]:[]),...node.children.flatMap(child=>walk(child,filter))];
const find=(item,label)=>walk(item,node=>node.textContent===label)[0];
const own={relationship:'self',display_name:'Fixture owner',handle:'fixture',bio:'Public bio',
  email:'never-show@example.test',theme:'teal',discoverable:true,accepts_requests:true};

function fixture(state,data){
  const target=new Element('section'),username=new Element('div');
  const calls=[],writes=[];
  let current=state;
  const api=async(path,payload)=>{
    calls.push(path);
    if(payload){writes.push(payload);data={...data,display_name:payload.name,handle:payload.handle};}
    return {data};
  };
  const app=new EventTarget();
  const root={createElement:tag=>new Element(tag),querySelector:selector=>selector==='[data-evercraft-profile-username]'?username:target};
  const dispose=observeAccountProfile({api,snapshot:()=>current,root,app});
  return {target,username,calls,writes,dispose,
    update(next){current=next;app.dispatchEvent(new Event('evercraft:account-changed'));},
    save(detail={}){target.dispatchEvent(new CustomEvent('evercraft:save-profile',{detail}));return detail.save;}
  };
}

test('signed-out editors expose only local settings and make no private requests',async()=>{
  const s=fixture({state:'signed-out',generation:0},own);
  await settle();
  assert.equal(s.target.hidden,true);
  assert.equal(s.calls.length,0);
  assert.equal(s.save({name:'Local'}),undefined);
  s.dispose();
});

test('one profile save updates Social fields and preserves accent and discovery',async()=>{
  const s=fixture({state:'signed-in',generation:1},own);
  await settle();
  assert(find(s.username,'Username'));
  assert(find(s.target,'Allow friend requests'));
  assert(find(s.target,'Private profile'));
  assert(!find(s.target,own.email));
  assert(!walk(s.target,node=>node.tag==='select').length);
  assert.equal(await s.save(),true);
  assert.equal(s.writes.length,0);
  const handle=walk(s.username,node=>node.tag==='input'&&node.attrs.type!=='checkbox')[0];
  handle.value='new_handle';
  await s.save({name:'Updated fixture'});
  assert.deepEqual(s.writes,[{operation:'profile',name:'Updated fixture',handle:'new_handle',
    bio:'Public bio',theme:'teal',discoverable:true,requests:true}]);
  s.update({state:'signed-out',generation:2});await settle();
  assert.equal(s.target.hidden,true);
  assert.equal(s.save({name:'Lost session'}),undefined);
  s.dispose();
});

test('a returned peer is never shown or used for writes',async()=>{
  const s=fixture({state:'signed-in',generation:7},{...own,relationship:'friend'});
  await settle();
  assert(find(s.target,'Social settings couldn’t load. Reopen Edit Profile to try again.'));
  assert(!find(s.username,'Username'));
  await assert.rejects(s.save({name:'Wrong user'}),/unavailable/);
  assert.equal(s.writes.length,0);
  s.dispose();
});
