const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const inviteModule = import('../installed-social/installed-ui/friend-invite.mjs');
const modal=fs.readFileSync('installed-social/installed-ui/friends.mjs','utf8').replace(/^import.*\n/gm,'');
const copy={profile:'Make it yours',friends:'Find your people',messages:'Keep the conversation going',inbox:'Catch up in one place'};
async function fixture(mode, start='#/home'){
  const invites=await inviteModule;
  class Element {
    constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attrs={};this.textContent='';this.handlers={};this.classList={add:(s)=>this.attrs.class=[this.attrs.class,s].filter(Boolean).join(' ')};}
    append(...es){this.children.push(...es);} requestSubmit(){const callback=this.handlers.submit;if(callback)callback({preventDefault(){}});} prepend(e){this.children.unshift(e);}
    replaceChildren(...es){this.children=es;} setAttribute(k,v){this.attrs[k]=v;} removeAttribute(k){delete this.attrs[k];}
    addEventListener(k,f){this.handlers[k]=f;} focus(){} showModal(){this.open=true;}
    closest(selector){return selector==='[data-staging-social]'&&this.dataset.stagingSocial?this:null;}
    querySelectorAll(s){return this.children.filter(c=>c.tagName===s);}
    querySelector(s){return ({h2:title,nav,'[role=status]':status,'.account-body':content})[s];}
  }
  const title=new Element('h2'),nav=new Element('nav'),status=new Element('p'),content=new Element('div'),body=new Element('body');
  const d={body,createElement:t=>new Element(t),addEventListener:(k,f)=>d[k]=f};
  const events=[];
  const w={addEventListener:(k,f)=>w[k]=f,dispatchEvent:event=>{events.push(event);return false;}};
  class CustomEvent {constructor(type,opts){this.type=type;Object.assign(this,opts);}}
  const loc=new URL('https://evercrafting.github.io/evercraft-prototype/'+start),history={replaceState(_s,_t,h){loc.hash=h;}};
  const data={find:{id:'preview',display_name:'Invite preview',relationship:'none'},profile:{id:'abc',display_name:'Test profile',relationship:'self',handle:'profile',theme:'violet'},friends:[{id:'def',display_name:'Friend test',relationship:'friend'},{id:'incoming',display_name:'Incoming test',relationship:'incoming'}],'own-code':'ABCDEF123456',messages:[],inbox:[]};
  const writes=[],calls=[],store=new Map([['ec5','saved deck sentinel']]);
  const api=async(path,payload)=>{if(payload){writes.push(payload);return {};}const q=new URL(path,loc.origin).searchParams,view=q.get('view');calls.push(view);if(mode!==200)throw Object.assign(Error('test'),{status:mode});return {data:data[view]};};
  vm.runInNewContext(modal,{document:d,window:w,CustomEvent,Element,location:loc,history,navigator:{},sessionStorage:{setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k),removeItem:k=>store.delete(k)},...invites,localStorage:{setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k),removeItem:k=>store.delete(k)},URL,URLSearchParams,AbortController,pagesClient:()=>{},targetCoverage:{},installedSocialTransport:()=>({api,login:async()=>{},logout:async()=>{},coverage:{friendCode:true,friendLookup:true,peerProfile:true}})});
  const select=view=>{const e=new Element('button');e.dataset.stagingSocial=view;d.click({target:e,preventDefault(){},stopImmediatePropagation(){}});};
  const find=(e,p)=>[...(p(e)?[e]:[]),...e.children.flatMap(c=>find(c,p))];
  return {select,find,content,title,nav,loc,store,calls,writes,events,pageshow:()=>w.pageshow()};
}
const settle=()=>new Promise(r=>setImmediate(r));
test('four Home Social entries have different signed-out paths and descriptions',async()=>{
  const s=await fixture(401);
  const texts=[];
  for(const [view,heading] of Object.entries(copy)){
    s.select(view);await settle();
    assert.equal(s.loc.hash,'#/account-'+view);
    assert.equal(s.nav.children.filter(e=>e.attrs['aria-current']==='true').length,view==='profile'?0:1);
    assert.equal(Boolean(s.nav.hidden),view==='profile');
    const intro=s.find(s.content,e=>e.attrs['data-state']==='signed-out')[0];
    assert(intro);
    assert.equal(intro.children.find(e=>e.tagName==='h3').textContent,heading);
    const go=intro.children.find(e=>e.textContent==='Go to app sign-in'); assert(go);
    go.handlers.click();
    assert.equal(s.events.at(-1).type,'evercraft:app-sign-in-request');
    assert.equal(s.events.at(-1).detail.returnTo,'#/account-'+view);
    assert.equal(s.events.at(-1).cancelable,true);
    texts.push(intro.children.find(e=>e.attrs.class==='social-copy').textContent);
  }
  assert.equal(new Set(texts).size,4);
  assert.equal(s.store.get('ec5'),'saved deck sentinel');
});
test('signed-in profile, friends, and empty conversation/activity states stay distinct',async()=>{
  const s=await fixture(200,'#/account-profile');
  s.pageshow();await settle();
  assert.equal(s.title.textContent,'Profile');
  assert.equal(s.find(s.content,e=>e.textContent==='Test profile').length,1);
  s.select('friends');await settle();
  assert.equal(s.find(s.content,e=>e.textContent==='Friend test').length,1);
  assert(s.calls.includes('own-code'));
  s.find(s.content,e=>e.textContent==='Accept')[0].handlers.click();
  await settle();
  assert.equal(s.writes.at(-1).operation,'friend');
  assert.equal(s.writes.at(-1).action,'accept');
  assert.equal(s.writes.at(-1).peer,'incoming');
  s.select('messages');await settle();
  assert.equal(s.find(s.content,e=>e.textContent==='No conversations yet.').length,1);
  s.select('inbox');await settle();
  assert.equal(s.find(s.content,e=>e.textContent==='You’re all caught up.').length,1);
  assert.equal(s.find(s.content,e=>e.textContent==='Go to app sign-in').length,0);
  assert.equal(s.store.get('ec5'),'saved deck sentinel');
});
test('owner restriction and network errors never pretend the user is signed out',async()=>{
  for(const [status,state] of [[403,'restricted'],[503,'error']]){
    const s=await fixture(status);s.select('friends');await settle();
    assert.equal(s.find(s.content,e=>e.attrs['data-state']===state).length,1);
    assert.equal(s.find(s.content,e=>e.textContent==='Go to app sign-in').length,0);
  }
});

test('one drawer Social entry and avatar Profile stay distinct',()=>{
  const app=fs.readFileSync('app.js','utf8');
  const fn=app.slice(app.indexOf('function accountSocialMenu(){'),app.indexOf('\nvar cc='));
  assert.equal((fn.match(/data-staging-social/g)||[]).length,1);
  assert.match(fn,/data-staging-social="friends"/);
  assert.doesNotMatch(fn,/account-profile|account-messages|account-inbox/);
  assert.match(app,/class="avbtn" href="#\/profile"[^\n]+data-staging-social="profile"/);
});

test('an incoming invite opens Friends and only previews the found account',async()=>{
  const s=await fixture(200,'#/account-friends?friend=AB12CD34EF56');
  s.pageshow();await settle();
  assert.equal(s.loc.hash,'#/account-friends');
  assert.equal(s.find(s.content,e=>e.textContent==='Invite preview').length,1);
  assert(s.calls.includes('find'));
  assert.equal(s.writes.length,0);
});
