import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bindSocialSearchClear} from '../installed-social/installed-ui/search-clear.mjs';
class Element extends EventTarget{
  constructor(doc){super();this.ownerDocument=doc;this.children=[];this.attrs={};this.isConnected=true;this.value='';}
  append(...items){this.children.push(...items);}
  setAttribute(k,v){this.attrs[k]=v;}
  focus(){this.ownerDocument.activeElement=this;}
}
function fixture(options={},value=''){
  const doc={createElement:()=>new Element(doc),createElementNS:(ns)=>Object.assign(new Element(doc),{namespaceURI:ns})};
  const input=new Element(doc),host=new Element(doc);input.value=value;
  const control=bindSocialSearchClear(input,host,options);
  const button=host.children[0];
  const click=(detail=1)=>{const e=new Event('click');Object.defineProperty(e,'detail',{value:detail});button.dispatchEvent(e);};
  return {doc,input,button,control,click};
}
test('empty hides; typed and whitespace show; clear emits one synchronous input and does not submit',()=>{
  const {button}=fixture();let n=0;
  assert.equal(button.type,'button');assert.equal(button.attrs['aria-label'],'Clear search');assert.equal(button.hidden,true);
  const f=fixture({},' ');assert.equal(f.button.hidden,false);
  f.input.addEventListener('input',()=>{n++;assert.equal(f.input.value,'');});
  f.click();f.click();assert.equal(n,1);assert.equal(f.button.hidden,true);
  const typed=fixture();typed.input.value='typed';typed.input.dispatchEvent(new Event('input'));assert.equal(typed.button.hidden,false);
});
test('keyboard activation restores focus, pointer leaves inactive input alone',()=>{
  const a=fixture({},'abc');a.button.focus();a.click(0);assert.equal(a.doc.activeElement,a.input);
  const b=fixture({},'abc');b.click();assert.equal(b.doc.activeElement,undefined);
  const c=fixture({},'abc');c.input.focus();c.click();assert.equal(c.doc.activeElement,c.input);
});
test('pointerdown prevents default to retain existing keyboard status',()=>{
  const {button}=fixture({},'abc');const e=new Event('pointerdown',{cancelable:true});Object.defineProperty(e,'button',{value:0});button.dispatchEvent(e);assert.equal(e.defaultPrevented,true);
});
test('programmatic restore and resets synchronize visibility',()=>{
  const {input,button,control}=fixture();input.value='restored';control.sync();assert.equal(button.hidden,false);input.value='';control.sync();assert.equal(button.hidden,true);
});
test('abort, inactive, disconnected, disabled, hidden and read-only cannot dispatch',()=>{
  const ac=new AbortController();const f=fixture({signal:ac.signal},'a');ac.abort();f.click();assert.equal(f.input.value,'a');assert.equal(f.button.hidden,true);
  const stale=fixture({active:()=>false},'a');stale.click();assert.equal(stale.input.value,'a');
  for(const [name,value] of [['isConnected',false],['disabled',true],['hidden',true],['readOnly',true]]){
    const f=fixture({},'a');f.input[name]=value;f.click();assert.equal(f.input.value,'a');
  }
});
test('submitted community search clears via exactly one explicit reset, not a synthetic input',()=>{
  let resets=0,events=0;const f=fixture({onClear:()=>resets++},'z');f.input.addEventListener('input',()=>events++);
  f.click();f.click();assert.deepEqual([resets,events,f.input.value],[1,0,'']);
});
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('all live Social call sites use helper and existing lookup cancellation',()=>{
  const friends=read('installed-social/installed-ui/friends-hub.mjs'),groups=read('installed-social/installed-ui/group-hub.mjs'),emoji=read('installed-social/installed-ui/emoji-conversation.mjs'),community=read('installed-social/community-decks-ui.mjs');
  for(const label of ['Search friends','Find a friend','Search conversations'])assert.ok(friends.includes(label));
  assert.match(friends,/bindSocialSearchClear\(input,clearHost/);assert.match(friends,/bindSocialSearchClear\(lookup,lookupHost/);assert.match(friends,/const scheduleLookup=\(\)=>\{\s*stopLookup\(\)/);
  assert.match(groups,/bindSocialSearchClear\(searchBox,searchHost/);assert.match(groups,/bindSocialSearchClear\(filter,filterHost/);
  assert.match(emoji,/bindSocialSearchClear\(search,searchHost/);assert.equal((emoji.match(/search\.value='';searchClear\.sync\(\)/g)||[]).length,3);
  assert.match(community,/onClear:\(\)=>\{filters=\{\.\.\.filters,query:''\};void reset\(\);\}/);assert.match(community,/reader\?\.abort\(\);reader=new AbortController\(\);const version=\+\+round/);
});
