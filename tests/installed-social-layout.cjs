const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const modal=fs.readFileSync('installed-social/installed-ui/friends.mjs','utf8').replace(/^import.*\n/gm,'');
const copy={profile:'Make it yours',friends:'Find your people',messages:'Keep the conversation going',inbox:'Catch up in one place'};
function fixture(mode, start='#/home'){
  class Element {
    constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attrs={};this.textContent='';this.handlers={};this.classList={add:(s)=>this.attrs.class=[this.attrs.class,s].filter(Boolean).join(' ')};}
    append(...es){this.children.push(...es);} prepend(e){this.children.unshift(e);}
    replaceChildren(...es){this.children=es;} setAttribute(k,v){this.attrs[k]=v;} removeAttribute(k){delete this.attrs[k];}
    addEventListener(k,f){this.handlers[k]=f;} focus(){} showModal(){this.open=true;}
    closest(selector){return selector==='[data-staging-social]'&&this.dataset.stagingSocial?this:null;}
    querySelectorAll(s){return this.children.filter(c=>c.tagName===s);}
    querySelector(s){return ({h2:title,nav,'[role=status]':status,'.account-body':content})[s];}
  }
  const title=new Element('h2'),nav=new Element('nav'),status=new Element('p'),content=new Element('div'),body=new Element('body');
  const d={body,createElement:t=>new Element(t),addEventListener:(k,f)=>d[k]=f};
  const w={addEventListener:(k,f)=>w[k]=f};
  const loc=new URL('https://evercrafting.github.io/evercraft-prototype/'+start),history={replaceState(_s,_t,h){loc.hash=h;}};
  const data={profile:{id:'abc',display_name:'Test profile',relationship:'self',handle:'profile',theme:'violet'},friends:[{id:'def',display_name:'Friend test',relationship:'friend'}],'own-code':'ABCDEF123456',messages:[],inbox:[]};
  const calls=[],store=new Map([['ec5','saved deck sentinel']]);
  const api=async(path)=>{const q=new URL(path,loc.origin).searchParams,view=q.get('view');calls.push(view);if(mode!==200)throw Object.assign(Error('test'),{status:mode});return {data:data[view]};};
  vm.runInNewContext(modal,{document:d,window:w,Element,location:loc,history,localStorage:{setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k),removeItem:k=>store.delete(k)},URL,URLSearchParams,AbortController,pagesClient:()=>{},targetCoverage:{},installedSocialTransport:()=>({api,login:async()=>{},logout:async()=>{},coverage:{friendCode:true,friendLookup:true,peerProfile:true}})});
  const select=view=>{const e=new Element('button');e.dataset.stagingSocial=view;d.click({target:e,preventDefault(){},stopImmediatePropagation(){}});};
  const find=(e,p)=>[...(p(e)?[e]:[]),...e.children.flatMap(c=>find(c,p))];
  return {select,find,content,title,nav,loc,store,calls,pageshow:()=>w.pageshow()};
}
const settle=()=>new Promise(r=>setImmediate(r));
test('four Home Social entries have different signed-out paths and descriptions',async()=>{
  const s=fixture(401);
  const texts=[];
  for(const [view,heading] of Object.entries(copy)){
    s.select(view);await settle();
    assert.equal(s.loc.hash,'#/account-'+view);
    assert.equal(s.nav.children.filter(e=>e.attrs['aria-current']==='true').length,1);
    const intro=s.find(s.content,e=>e.attrs['data-state']==='signed-out')[0];
    assert(intro);
    assert.equal(intro.children.find(e=>e.tagName==='h3').textContent,heading);
    assert(intro.children.some(e=>e.textContent==='Continue with Google'));
    texts.push(intro.children.find(e=>e.attrs.class==='social-copy').textContent);
  }
  assert.equal(new Set(texts).size,4);
  assert.equal(s.store.get('ec5'),'saved deck sentinel');
});
test('signed-in profile, friends, and empty conversation/activity states stay distinct',async()=>{
  const s=fixture(200,'#/account-profile');
  s.pageshow();await settle();
  assert.equal(s.title.textContent,'Profile');
  assert.equal(s.find(s.content,e=>e.textContent==='Test profile').length,1);
  s.select('friends');await settle();
  assert.equal(s.find(s.content,e=>e.textContent==='Friend test').length,1);
  assert(s.calls.includes('own-code'));
  s.select('messages');await settle();
  assert.equal(s.find(s.content,e=>e.textContent==='No conversations yet.').length,1);
  s.select('inbox');await settle();
  assert.equal(s.find(s.content,e=>e.textContent==='You’re all caught up.').length,1);
  assert.equal(s.find(s.content,e=>e.textContent==='Continue with Google').length,0);
  assert.equal(s.store.get('ec5'),'saved deck sentinel');
});
test('owner restriction and network errors never pretend the user is signed out',async()=>{
  for(const [status,state] of [[403,'restricted'],[503,'error']]){
    const s=fixture(status);s.select('friends');await settle();
    assert.equal(s.find(s.content,e=>e.attrs['data-state']===state).length,1);
    assert.equal(s.find(s.content,e=>e.textContent==='Continue with Google').length,0);
  }
});
