import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mountOwnPresence,mountPeerPresence} from '../installed-social/installed-ui/presence-controls.mjs';

// Minimal DOM double for the session-scoped display logic; actual CSS and
// normal entry points are exercised by combined-status-enabled.browser.cjs.
class Element extends EventTarget{
  constructor(doc,tag){super();this.ownerDocument=doc;this.tagName=tag;this.children=[];this.attrs={};this.dataset={};this.textContent='';this.disabled=false;}
  get isConnected(){return this===this.ownerDocument.body||!!this.parent?.isConnected}
  get classList(){return {contains:value=>(this.attrs.class||'').split(' ').includes(value)}}
  append(child){child.remove();this.children.push(child);child.parent=this}
  insertBefore(child,next){child.remove();this.children.splice(this.children.indexOf(next),0,child);child.parent=this}
  remove(){if(this.parent){this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null}}
  setAttribute(key,v){this.attrs[key]=String(v);if(key.startsWith('data-'))this.dataset[key.slice(5)]=String(v)}
  getAttribute(key){return this.attrs[key]??null}
  querySelector(selector){
    const match=e=>selector.includes(':scope')?e.classList.contains('social-avatar')||e.classList.contains('social-header-avatar'):
      selector.startsWith('.')?e.classList.contains(selector.slice(1)):selector==='[data-a="closesheet"]'?e.attrs['data-a']==='closesheet':Object.hasOwn(e.attrs,selector.slice(1,-1));
    for(const e of this.children){if(match(e))return e;if(!selector.includes(':scope')){const found=e.querySelector(selector);if(found)return found;}}return null;
  }
  click(){if(!this.disabled)this.dispatchEvent(new Event('click'))}
  focus(){this.ownerDocument.focused=this}
}
globalThis.MutationObserver=class{observe(){}disconnect(){}};
class Doc extends EventTarget{
  constructor(){super();this.defaultView=new EventTarget();this.body=new Element(this,'body');this.hidden=false;}
  createElement(tag){return new Element(this,tag)}
  querySelector(sel){return this.body.querySelector(sel)}
}
const append=(doc,parent,tag,attrs={})=>{const n=doc.createElement(tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);parent.append(n);return n;};
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve()};
function fixture(){
  const doc=new Doc(),portrait=append(doc,doc.body,'div',{class:'profile-portrait'});
  const controller=new AbortController(),session={signal:controller.signal,isCurrent:()=>!controller.signal.aborted};
  let self={state:'online',effective:'idle'},availability,notify,hold,next,readCount=0,writes=[];
  const source={
    subscribeAvailability(fn){availability=fn;fn(true);return ()=>{}},
    subscribeSelf(fn){notify=fn;fn(self);return ()=>{}},
    readSelf(){readCount++;if(hold){const p=hold;hold=null;return p;}return Promise.resolve(self)},
    setSelf(mode){writes.push(mode);self={state:mode,effective:mode};notify(self);return Promise.resolve('saved')}
  };
  let sheet,rows,issue;
  doc.addEventListener('evercraft:open-own-status',event=>{
    sheet=append(doc,doc.body,'div');rows=append(doc,sheet,'div',{'data-status-options':''});issue=append(doc,sheet,'p',{'data-status-issue':''});
    append(doc,sheet,'button',{'data-a':'closesheet'}).addEventListener('click',()=>sheet.remove());
    event.detail.sheet=sheet;
  });
  mountOwnPresence({document:doc,statusSource:()=>({session,source})});
  const trigger=portrait.querySelector('.ec-own-presence');
  return {doc,trigger,writes,controller,get sheet(){return sheet},get rows(){return rows.children},get issue(){return issue.textContent},get readCount(){return readCount},
    delay(){hold=new Promise(resolve=>next=resolve);return value=>next(value)},
    change(value){self=value;notify(value)},availability(on){availability(on)}};
}
test('known explicit choice paints immediately, even if effective Idle; still requires a fresh read before a write',async()=>{
  const f=fixture(),done=f.delay();
  assert.equal(f.trigger.dataset.state,'idle');
  f.trigger.click();
  assert.equal(f.rows.length,4);assert.equal(f.issue,'');
  assert.equal(f.rows[0].getAttribute('aria-pressed'),'true');
  assert.equal(f.rows[1].getAttribute('aria-pressed'),'false');
  f.rows[2].click();await flush();assert.deepEqual(f.writes,[]);
  done({state:'online',effective:'idle'});await flush();
  assert.deepEqual(f.writes,['dnd']);assert.equal(f.trigger.dataset.state,'dnd');assert.equal(f.sheet.isConnected,false);
  const reopen=f.delay();f.trigger.click();assert.equal(f.rows[2].getAttribute('aria-pressed'),'true');assert.equal(f.issue,'');
  reopen({state:'dnd',effective:'dnd'});await flush();f.controller.abort();
});
test('fresh-read failure disables cached choices; loss of connection clears them and closes the sheet',async()=>{
  const f=fixture(),done=f.delay();f.trigger.click();f.rows[3].click();
  done(null);await flush();assert.deepEqual(f.writes,[]);assert(f.rows.every(r=>r.disabled));assert.match(f.issue,/unavailable/);
  f.availability(false);assert.equal(f.trigger.dataset.state,undefined);assert.equal(f.sheet.isConnected,false);
  f.availability(true);const ready=f.delay();f.trigger.click();assert.equal(f.rows.length,0);assert.match(f.issue,/Loading/);
  ready({state:'online',effective:'online'});await flush();assert.equal(f.rows.length,4);assert.equal(f.issue,'');f.controller.abort();
});
test('peer glyph remains outside media slot and is withdrawn for Invisible, expired or denied projections',()=>{
  const doc=new Doc(),host=append(doc,doc.body,'li'),avatar=append(doc,host,'span',{class:'social-avatar'});
  const controller=new AbortController(),peer='11111111-1111-4111-8111-111111111111';let receive;
  const detach=mountPeerPresence({host,peer,session:{signal:controller.signal,isCurrent:()=>true},source:{subscribe(_peer,fn){receive=fn;return ()=>{};}}});
  const show=(status,opts={})=>receive({peer,status,allowed:true,expiresAt:Date.now()+5000,...opts});
  show('online');const badge=host.querySelector('.ec-peer-presence');
  assert.equal(badge.parent,avatar.parent);assert.equal(badge.getAttribute('aria-label'),'Online');
  for(const args of [['invisible'],['idle',{allowed:false}],['dnd',{expiresAt:0}],['online',{peer:'different'}]]){
    show(...args);assert.equal(host.querySelector('.ec-peer-presence'),null);
  }
  show('idle');assert.equal(host.querySelector('.ec-peer-presence').dataset.state,'idle');detach();assert.equal(host.querySelector('.ec-peer-presence'),null);
});
