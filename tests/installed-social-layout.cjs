const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const dmModule = import('../installed-social/installed-ui/message-interaction-messaging.mjs');
const profileModule = import('../installed-social/installed-ui/profile-account.mjs');
const inviteModule = import('../installed-social/installed-ui/friend-invite.mjs');
const mediaModule = import('../installed-social/installed-ui/dm-media-transport.mjs');
const modal=fs.readFileSync('installed-social/installed-ui/friends-messaging.mjs','utf8').replace(/^import.*\n/gm,'');
const copy={profile:'Make it yours',friends:'Find your people',messages:'Keep the conversation going'};
async function fixture(mode, start='#/home', options={}){
  const invites=await inviteModule,dm=await dmModule,media=await mediaModule,profileApi=await profileModule;
  class Element {
    constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attrs={};this.textContent='';this.handlers={};this.isConnected=true;this.scrollTop=0;this.scrollHeight=0;this.clientHeight=0;this.style={};this.classList={add:(s)=>this.attrs.class=[this.attrs.class,s].filter(Boolean).join(' ')};}
    get firstChild(){return this.children[0]??null;}
    get nextSibling(){return this.parent?.children[this.parent.children.indexOf(this)+1]??null;}
    remove(){if(this.parent)this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null;}
    insertBefore(e,ref){e.remove();e.parent=this;this.children.splice(ref?this.children.indexOf(ref):this.children.length,0,e);}
    append(...es){for(const e of es)this.insertBefore(e,null);} contains(x){return !!x&&(this===x||this.children.some(e=>e.contains(x)));} requestSubmit(){const callback=this.handlers.submit;if(callback)callback({preventDefault(){}});} prepend(e){this.children.unshift(e);}
    replaceChildren(...es){this.children=es;} setAttribute(k,v){this.attrs[k]=v;} removeAttribute(k){delete this.attrs[k];}
    addEventListener(k,f){this.handlers[k]=f;} focus(){this.focused=true;} showModal(){this.open=true;} close(){this.open=false;setImmediate(()=>this.handlers.close?.());}
    getBoundingClientRect(){return {top:0};}
    closest(selector){return selector==='[data-staging-social]'&&this.dataset.stagingSocial?this:null;}
    querySelectorAll(s){return this.children.filter(c=>c.tagName===s);}
    querySelector(s){return ({h2:title,nav,'[role=status]':status,'.account-body':content,'.social-scrollbox':scrollbox,'.social-header-inner':header,'[data-social-exit]':exit,'[data-social-threads-back]':threadsBack})[s];}
  }
  const title=new Element('h2'),nav=new Element('nav'),status=new Element('p'),content=new Element('div'),body=new Element('body'),scrollbox=new Element('div'),exit=new Element('button'),header=new Element('header'),threadsBack=new Element('button'),menu=new Element('button');
  let dialog;
  const bell=new Element('button');let bellOpens=0;bell.click=()=>{bellOpens++};
  const d={body,createElement:t=>{const e=new Element(t);if(t==='dialog')dialog=e;return e;},querySelector:s=>s==='.notify-bell'?bell:s.includes('data-social')?null:menu,addEventListener:(k,f)=>d[k]=f};
  const events=[];
  const listeners=new Map();
  let snapshot=options.account||{state:"signed-in",generation:1};
  const w={EvercraftAccount:{snapshot:()=>snapshot},addEventListener(k,f,options){if(!listeners.has(k))listeners.set(k,[]);listeners.get(k).push({f,once:options?.once});},dispatchEvent:event=>{events.push(event);if(event.type==='evercraft:social-action-saved')w.emit(event.type);return false;},emit(k){for(const h of [...(listeners.get(k)||[])]){if(h.once)listeners.set(k,listeners.get(k).filter(x=>x!==h));h.f();}}};
  class CustomEvent {constructor(type,opts){this.type=type;Object.assign(this,opts);}}
  const loc=new URL('https://evercrafting.github.io/evercraft-prototype/'+start);
  const stack=[{hash:start,state:null}];
  const history={
    get state(){return stack.at(-1).state;},
    replaceState(state,_t,hash){stack[stack.length-1]={hash,state};loc.hash=hash;},
    pushState(state,_t,hash){stack.push({hash,state});loc.hash=hash;},
    back(){if(stack.length<2)return; stack.pop();loc.hash=stack.at(-1).hash;setImmediate(()=>{w.emit('popstate');w.emit('hashchange');});},
  };
  const data={find:{id:'preview',display_name:'Invite preview',relationship:'none'},profile:{id:'abc',display_name:'Test profile',relationship:'self',handle:'profile',theme:'violet'},friends:[{id:'def',display_name:'Friend test',relationship:'friend'},{id:'incoming',display_name:'Incoming test',relationship:'incoming'}],'own-code':'ABCDEF123456',messages:options.conversations||[],inbox:[]};
  const writes=[],calls=[],store=new Map([['ec5','saved deck sentinel']]);
  const api=async(path,payload)=>{if(payload){writes.push(payload);return options.onWrite?await options.onWrite(payload):{};}const q=new URL(path,loc.origin).searchParams,view=q.get('view');calls.push(view);
    if(view==='thread'&&options.threadRead)return options.threadRead();
    if(view==='friends'&&options.friendsRead)return options.friendsRead();
    if(view==='profile'&&!q.get('peer')&&options.profileRead)return options.profileRead();
    if(view==='profile'&&q.get('peer')&&options.peerProfile)return {data:options.peerProfile};if(mode!==200)throw Object.assign(Error('test'),{status:mode});return {data:data[view]};};
  const timers=[];
  vm.runInNewContext(modal,{document:d,window:w,CustomEvent,Event:CustomEvent,Element,location:loc,history,requestAnimationFrame:fn=>setImmediate(fn),cancelAnimationFrame:clearImmediate,matchMedia:()=>({matches:true}),DOMException,navigator:{},...dm,privateDmMediaTransport:media.privateDmMediaTransport,boundedPrivateBody:media.boundedPrivateBody,sessionStorage:{setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k),removeItem:k=>store.delete(k)},...invites,localStorage:{setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k),removeItem:k=>store.delete(k)},URL,URLSearchParams,AbortController,crypto:require('node:crypto'),setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;},clearTimeout:()=>{},pagesClient:()=>({}),observeAccountProfile:()=>{},commitVerifiedSocialProfile:profileApi.commitVerifiedSocialProfile,installUsernameSetup:()=>({required:()=>false}),usernameHandle:value=>value.trim().toLowerCase(),targetCoverage:{},installedGroupDmReleased:false,installedDmMediaReleased:false,installedPeerAvatarReleased:false,installedSharedWallpaperReleased:false,installedSocialTransport:()=>({api,login:async()=>{},logout:async()=>{},coverage:{friendCode:true,friendLookup:true,peerProfile:true}})});
  const select=view=>{const e=new Element('button');e.dataset.stagingSocial=view;d.click({target:e,preventDefault(){},stopImmediatePropagation(){}});return e;};
  const find=(e,p)=>[...(p(e)?[e]:[]),...e.children.flatMap(c=>find(c,p))];
  return {timers,setAccount(next){snapshot=next;w.emit('evercraft:account-changed');},select,find,content,title,nav,header,loc,store,calls,writes,events,scrollbox,exit,threadsBack,menu,dialog,history,stack,get bellOpens(){return bellOpens;},pageshow:()=>w.emit('pageshow'),load:()=>w.emit('load')};
}
const settle=()=>new Promise(r=>setImmediate(r));
test('Social sends signed-out users directly to the one app sign-in screen',async()=>{
  for(const view of Object.keys(copy)){
    const s=await fixture(401,'#/home',{account:{state:'signed-out',generation:0}});
    s.select(view);await settle();await settle();
    assert.equal(s.loc.hash,'#/signin?next='+view);
    assert.equal(s.dialog.open,false);
    assert.equal(s.find(s.content,e=>e.tagName==='button').length,0);
    assert.equal(s.events.filter(event=>event.type==='evercraft:app-sign-in-request').length,0);
    assert.equal(s.store.get('ec5'),'saved deck sentinel');
  }
});
test('a Social error cannot send a still-verified account back to sign-in',async()=>{
  const s=await fixture(401);
  s.select('friends');await settle();
  assert.equal(s.loc.hash,'#/account-friends');
  assert.equal(s.find(s.content,e=>e.textContent==='Try again').length,1);
  assert.equal(s.find(s.content,e=>e.textContent==='Sign in on Home').length,0);
});
test('signed-in profile, friends, and empty conversation states stay distinct',async()=>{
  const s=await fixture(200);
  s.select('profile');await settle();
  assert.equal(s.title.textContent,'Profile');
  assert.equal(s.find(s.content,e=>e.textContent==='Test profile').length,1);
  s.select('friends');await settle();
  assert.equal(s.find(s.content,e=>e.textContent==='Friend test').length,1);
  // Signed-in launch preloads the invite. Only Add a friend may display it.
  assert.equal(s.calls.filter(view=>view==='own-code').length,1);
  assert.equal(s.find(s.content,e=>/ABCD[- ]?EF12[- ]?3456/i.test(e.textContent)).length,0);
  assert.equal(s.find(s.content,e=>e.attrs['aria-label']?.startsWith('Accept ')).length,0);
  s.find(s.content,e=>e.textContent==='Requests')[0].handlers.click();await settle();
  assert.equal(s.title.textContent,'Friend Requests');
  assert.equal(s.find(s.content,e=>e.textContent==='Friend test').length,0);
  s.find(s.content,e=>e.attrs['aria-label']?.startsWith('Accept '))[0].handlers.click();
  await settle();
  assert.equal(s.writes.at(-1).operation,'friend');
  assert.equal(s.writes.at(-1).action,'accept');
  assert.equal(s.writes.at(-1).peer,'incoming');
  assert.equal(s.title.textContent,'Friend Requests');
  s.exit.handlers.click();await settle();await settle();
  assert.equal(s.title.textContent,'Social');
  s.select('messages');await settle();
  assert.equal(s.find(s.content,e=>e.textContent==='No conversations yet.').length,1);
  assert.deepEqual(s.nav.children.map(e=>e.dataset.view),['friends','messages']);
  assert.equal(s.find(s.content,e=>e.textContent==='Sign in to Evercraft').length,0);
  assert.equal(s.store.get('ec5'),'saved deck sentinel');
});
test('Requests and Sent show distinct server-backed friend lists and stay selected after cancel',async()=>{
  const incoming={id:'in',display_name:'New acquaintance',relationship:'incoming'};
  const outgoing={id:'out',display_name:'Pending acquaintance',relationship:'outgoing'};
  let pending=[incoming,outgoing];
  const s=await fixture(200,'#/home',{
    friendsRead:async()=>({data:pending}),
    onWrite:async payload=>{ if(payload.action==='cancel')pending=pending.filter(person=>person.id!==payload.peer);return {}; }
  });
  s.select('friends');await settle();
  s.find(s.content,e=>e.tagName==='button'&&e.textContent==='Requests')[0].handlers.click();await settle();
  const tab=label=>s.find(s.content,e=>e.attrs.role==='tab'&&e.textContent===label)[0];
  const pane=state=>s.find(s.content,e=>e.attrs.id==='social-request-panel-'+state)[0];
  assert.equal(tab('Received').attrs['aria-selected'],'true');
  assert.equal(pane('incoming').hidden,false);
  assert.equal(pane('outgoing').hidden,true);
  assert.equal(s.find(pane('incoming'),e=>e.attrs['aria-label']?.startsWith('Accept ')).length,1);
  assert.equal(s.find(pane('incoming'),e=>e.attrs['aria-label']?.startsWith('Decline ')).length,1);
  assert.equal(s.find(pane('incoming'),e=>e.attrs['aria-label']?.startsWith('Cancel request ')).length,0);
  tab('Received').handlers.keydown({key:'ArrowRight',preventDefault(){}});
  assert.equal(tab('Sent').attrs['aria-selected'],'true');
  assert.equal(pane('incoming').hidden,true);
  assert.equal(pane('outgoing').hidden,false);
  assert.equal(s.find(pane('outgoing'),e=>e.attrs['aria-label']?.startsWith('Accept ')).length,0);
  await s.find(pane('outgoing'),e=>e.attrs['aria-label']?.startsWith('Cancel request '))[0].handlers.click();
  assert.equal(s.writes.at(-1).peer,'out');
  assert.equal(s.writes.at(-1).action,'cancel');
  assert.equal(tab('Sent').attrs['aria-selected'],'true');
  assert(s.find(pane('outgoing'),e=>e.textContent==='No pending sent requests.').length);
  tab('Received').handlers.click();
  assert(s.find(pane('incoming'),e=>e.textContent==='New acquaintance').length);
  assert.equal(s.writes.length,1);
  assert.equal(s.store.get('ec5'),'saved deck sentinel');
});
test('request settings wait for confirmed save and keep the last value on denial',async()=>{
  const profile={id:'me',relationship:'self',display_name:'Fixture me',bio:'About me',handle:'fixture_me',theme:'violet',discoverable:true,accepts_requests:true};
  let allowSave=noop,denied=false;
  function noop(){}
  const pending=new Promise(resolve=>{allowSave=resolve;});
  const s=await fixture(200,'#/home',{
    profileRead:async()=>({data:{...profile}}),
    onWrite:async payload=>{
      if(denied)throw Error('not saved');
      await pending;
      profile.accepts_requests=payload.requests;
      return {};
    }
  });
  s.select('friends');await settle();
  s.find(s.content,e=>e.tagName==='button'&&e.textContent==='Requests')[0].handlers.click();await settle();
  const [gear]=s.find(s.header,e=>e.attrs['aria-label']==='Friend Request Settings');
  assert(gear);
  gear.handlers.click();await settle();
  assert.equal(s.title.textContent,'Friend Request Settings');
  const findSwitch=()=>s.find(s.content,e=>e.attrs.role==='switch')[0];
  let toggle=findSwitch();
  assert.equal(toggle.checked,true);
  assert.equal(s.writes.length,0);
  toggle.checked=false;
  const save=toggle.handlers.change();
  await settle();
  assert.equal(toggle.checked,true);
  assert.equal(toggle.disabled,true);
  allowSave();await save;
  assert.equal(toggle.checked,false);
  assert.equal(s.writes.at(-1).requests,false);
  for(const [key,value] of Object.entries({name:'Fixture me',bio:'About me',handle:'fixture_me',theme:'violet',discoverable:true}))
    assert.equal(s.writes.at(-1)[key],value,key);
  denied=true;
  toggle.checked=true;
  await toggle.handlers.change();
  assert.equal(toggle.checked,false);
  assert.equal(toggle.disabled,false);
  assert(s.find(s.content,e=>/Couldn’t confirm the change/.test(e.textContent)).length);
  s.exit.handlers.click();await settle();await settle();
  assert.equal(s.title.textContent,'Friend Requests');
  gear.handlers.click();await settle();
  toggle=findSwitch();
  assert.equal(toggle.checked,false);
  assert.equal(s.writes.length,2);
});
test('owner restriction and network errors never pretend the user is signed out',async()=>{
  for(const [status,state] of [[403,'restricted'],[503,'error']]){
    const s=await fixture(status);s.select('friends');await settle();
    assert.equal(s.find(s.content,e=>e.attrs['data-state']===state).length,1);
    assert.equal(s.find(s.content,e=>e.textContent==='Sign in to Evercraft').length,0);
  }
});

test('one drawer Social entry and avatar Profile stay distinct',()=>{
  const app=fs.readFileSync('app.js','utf8');
  const fn=app.slice(app.indexOf('function accountSocialMenu(){'),app.indexOf('\nvar cc='));
  assert.equal((fn.match(/data-staging-social/g)||[]).length,1);
  assert.match(fn,/data-staging-social="friends"/);
  assert.doesNotMatch(fn,/account-profile|account-messages|account-inbox/);
  assert.match(app,/class="avbtn" href="#\/profile"/);
  assert.doesNotMatch(app,/class="avbtn" href="#\/profile"[^\n]+data-staging-social="profile"/);
});

test('an incoming invite opens Friends and only previews the found account',async()=>{
  const s=await fixture(200,'#/account-friends?friend=AB12CD34EF56');
  s.pageshow();await settle();
  assert.equal(s.loc.hash,'#/account-friends');
  assert.equal(s.find(s.content,e=>e.textContent==='Invite preview').length,1);
  assert(s.calls.includes('find'));
  assert.equal(s.writes.length,0);
});

test('Messages shows a conversation preview and New message opens the eligible Friends picker',async()=>{
  const s=await fixture(200,'#/account-messages',{conversations:[{peer:'def',display_name:'Friend test',body:'my last message',sent_at:'2026-12-05T12:40:00Z',unread_messages:2,mine:true}]});
  s.pageshow();await settle();
  assert.equal(s.find(s.content,e=>e.textContent==='You: my last message').length,1);
  assert.equal(s.find(s.content,e=>e.textContent==='2 unread').length,1);
  const [compose]=s.find(s.content,e=>e.tagName==='button'&&e.attrs['aria-label']==='New message');
  assert(compose);
  compose.handlers.click();
  await settle();
  assert.equal(s.title.textContent,'New message');
  assert.equal(s.nav.hidden,true);
  assert.equal(s.find(s.content,e=>e.textContent==='Choose a friend').length,1);
  assert(s.calls.includes('friends'));
  assert.equal(s.find(s.content,e=>e.textContent==='Incoming test').length,0);
  assert.equal(s.writes.length,0);
});

test('empty inbox can open the same compose picker without adding or sending anything',async()=>{
  const s=await fixture(200,'#/account-messages');
  s.pageshow();await settle();
  const [cta]=s.find(s.content,e=>e.tagName==='button'&&e.textContent==='Start a conversation');
  assert(cta);
  cta.handlers.click();
  await settle();
  assert.equal(s.title.textContent,'New message');
  assert.equal(s.writes.length,0);
});

test('friend request is visibly submitting once, then Pending only after server acknowledgement',async()=>{
  let confirmRequest;
  const reply=new Promise(resolve=>{confirmRequest=resolve;});
  const s=await fixture(200,'#/account-friends?friend=AB12CD34EF56',{onWrite:()=>reply});
  s.pageshow();await settle();
  const send=s.find(s.content,e=>e.textContent==='Send request')[0];
  const handler=send.handlers.click;
  const first=handler();
  assert.equal(send.textContent,'Sending…');assert.equal(send.disabled,true);
  await handler();
  assert.equal(s.writes.length,1);
  assert.equal(s.find(s.content,e=>e.textContent==='Pending').length,0);
  confirmRequest({});
  await first;
  assert.equal(send.textContent,'Pending');
  assert.equal(s.writes.length,1);
});
test('a failed friend send does not show Pending and becomes retriable',async()=>{
  const s=await fixture(200,'#/account-friends?friend=AB12CD34EF56',{onWrite:async()=>{throw Error('network');}});
  s.pageshow();await settle();
  const send=s.find(s.content,e=>e.textContent==='Send request')[0];
  await send.handlers.click();
  assert.equal(send.disabled,false);
  assert.equal(send.textContent,'Send request');
  assert.equal(s.find(s.content,e=>e.textContent==='Pending').length,0);
  assert.equal(s.find(s.content,e=>e.textContent==='Couldn’t confirm this change. Try again.').length,1);
});

test('DM placeholder reconciles with one server row and retry reuses the same client key',async()=>{
  let posted=null,rejectSend;
  const firstAttempt=new Promise((_resolve,reject)=>{rejectSend=reject;});
  let attempts=0;
  const s=await fixture(200,'#/account-messages',{
    conversations:[{peer:'friend',display_name:'Friend test',body:'',unread_messages:0}],
    peerProfile:{id:'friend',display_name:'Friend test',relationship:'friend'},
    threadRead:()=>({items:posted?[posted]:[],more:false}),
    onWrite:async packet=>{
      if(++attempts===1)return firstAttempt;
      posted={id:'server-1',client_id:packet.id,sender:'self',body:packet.body,sent_at:'2026-12-05T12:00:00Z'};
      return {data:posted.id};
    },
  });
  s.pageshow();await settle();
  s.find(s.content,e=>e.attrs.class?.includes('social-conversation-row'))[0].handlers.click();
  await settle();
  s.find(s.content,e=>e.tagName==='textarea')[0].value='Hello';
  const form=s.find(s.content,e=>e.attrs.class?.includes('social-composer'))[0];
  form.requestSubmit();
  assert.equal(s.find(s.content,e=>e.textContent==='Sending…').length,1);
  rejectSend(Object.assign(Error('rejected'),{status:422})); // a real failure, not a dropped connection
  await settle();
  assert.equal(s.find(s.content,e=>e.textContent==='Not sent').length,1);
  s.find(s.content,e=>e.textContent==='Retry')[0].handlers.click();
  await settle();
  assert.equal(s.writes[0].id,s.writes[1].id);
  assert.equal(s.find(s.content,e=>e.textContent==='Hello').length,1);
  assert.equal(s.find(s.content,e=>e.textContent==='Not sent').length,0);
});

test('a dropped connection keeps a quiet Sending row and retries on its own with the same client key, never duplicating',async()=>{
  let attempts=0,posted=null;
  const s=await fixture(200,'#/account-messages',{
    conversations:[{peer:'friend',display_name:'Friend test',body:'',unread_messages:0}],
    peerProfile:{id:'friend',display_name:'Friend test',relationship:'friend'},
    threadRead:()=>({items:posted?[posted]:[],more:false}),
    onWrite:async packet=>{
      if(++attempts===1)throw Error('network'); // no status: the request never reached the server
      posted={id:'server-1',client_id:packet.id,sender:'self',body:packet.body,sent_at:'2026-12-05T12:00:00Z'};
      return {data:posted.id};
    },
  });
  s.pageshow();await settle();
  s.find(s.content,e=>e.attrs.class?.includes('social-conversation-row'))[0].handlers.click();
  await settle();
  s.find(s.content,e=>e.tagName==='textarea')[0].value='Hello';
  s.find(s.content,e=>e.attrs.class?.includes('social-composer'))[0].requestSubmit();
  await settle();
  assert.equal(s.find(s.content,e=>e.textContent==='Not sent').length,0);
  assert.equal(s.find(s.content,e=>e.textContent==='Retry').length,0);
  assert.equal(s.find(s.content,e=>e.textContent==='Hello').length,1);
  s.timers.find(t=>t.ms===1000).fn(); // the one-second back-off elapses
  await settle();await settle();
  assert.equal(attempts,2);
  assert.equal(s.writes[0].id,s.writes[1].id);
  assert.equal(s.find(s.content,e=>e.textContent==='Hello').length,1);
  assert.equal(s.find(s.content,e=>e.textContent==='Not sent').length,0);
});

test('Home to Social uses one system entry and restores launch focus, with no deck writes',async()=>{
  const s=await fixture(200);
  const launch=s.select('friends');
  await settle();
  assert.equal(s.stack.length,2);
  assert.equal(s.dialog.open,true);
  assert.equal(s.loc.hash,'#/account-friends');
  assert.equal(s.title.textContent,'Social');
  s.nav.children.find(e=>e.dataset.view==='messages').handlers.click();
  await settle();
  assert.equal(s.stack.length,2);
  assert.equal(s.loc.hash,'#/account-messages');
  s.exit.handlers.click();
  await settle();await settle();await settle();
  assert.equal(s.dialog.open,false);
  assert.equal(s.loc.hash,'#/home');
  assert.equal(launch.focused,true);
  assert.equal(s.store.get('ec5'),'saved deck sentinel');
});
test('system Back restores the exact previous non-Social hash without an extra rewrite',async()=>{
  const source='#/deck/gandalf';
  const s=await fixture(200,source);
  s.select('friends');await settle();
  s.history.back();await settle();await settle();
  assert.equal(s.loc.hash,source);
  assert.equal(s.dialog.open,false);
  assert.equal(s.stack.length,1);
});
test('direct deep link without an app history entry explicitly returns to Home',async()=>{
  const s=await fixture(200,'#/account-inbox');s.pageshow();await settle();
  assert.equal(s.stack.length,1);
  assert.equal(s.bellOpens,1);
  assert.equal(s.dialog.open,undefined);
  assert.equal(s.loc.hash,'#/home');
  assert.equal(s.stack.length,1);
});

test('old app OAuth self-profile return is handed back to the original Profile route',async()=>{
  const s=await fixture(200,'#/account-profile');
  s.pageshow();await settle();
  assert.equal(s.loc.hash,'#/profile');
  assert.notEqual(s.dialog.open,true);
  assert.equal(s.store.get('ec5'),'saved deck sentinel');
});


test('account changes discard pending friend reads and do not reveal the old account',async()=>{
  let returnOld;
  const oldRead=new Promise(resolve=>{returnOld=resolve;});
  const s=await fixture(200,'#/home',{account:{state:'signed-in',generation:5},friendsRead:()=>oldRead});
  s.select('friends');
  await settle();
  assert(s.calls.includes('friends'));
  s.setAccount({state:'signed-out',generation:6});
  await settle();
  returnOld({data:[{id:'old',display_name:'Old account private contact',relationship:'friend'}]});
  await settle();
  assert.equal(s.find(s.content,e=>e.textContent==='Old account private contact').length,0);
  assert.equal(s.loc.hash,'#/signin?next=friends');
  assert.equal(s.dialog.open,false);
  assert.equal(s.writes.length,0);
});

test('Add a friend opens independently and Back restores the Friends search and opener',async()=>{
  const s=await fixture(200);
  s.select('friends');await settle();
  const filter=s.find(s.content,e=>e.attrs['aria-label']==='Search friends')[0];
  filter.value='Friend';s.scrollbox.scrollTop=64;
  s.find(s.content,e=>e.textContent==='Add a friend')[0].handlers.click();await settle();
  assert.equal(s.title.textContent,'Add a friend');
  assert.equal(s.nav.hidden,true);
  assert.equal(s.find(s.content,e=>e.textContent==='Friend test').length,0);
  assert(s.calls.includes('own-code'));
  assert.equal(s.exit.attrs['aria-label'],'Back to Friends');
  s.history.back();await settle();await settle();
  assert.equal(s.title.textContent,'Social');
  assert.equal(s.nav.hidden,false);
  assert.equal(s.find(s.content,e=>e.attrs['aria-label']==='Search friends')[0].value,'Friend');
  assert.equal(s.scrollbox.scrollTop,64);
  assert.equal(s.find(s.content,e=>e.textContent==='Add a friend')[0].focused,true);
  assert.equal(s.store.get('ec5'),'saved deck sentinel');
});

test('thread draft survives Back within the verified account and clears on account switch',async()=>{
  const s=await fixture(200,'#/account-messages',{
    conversations:[{peer:'friend',display_name:'Friend test',body:'',unread_messages:0}],
    peerProfile:{id:'friend',display_name:'Friend test',relationship:'friend'},
    threadRead:()=>({items:[],more:false}),
  });
  const choose=()=>s.find(s.content,e=>e.attrs.class?.includes('social-conversation-row'))[0].handlers.click();
  const composer=()=>s.find(s.content,e=>e.tagName==='textarea')[0];
  s.pageshow();await settle();
  choose();await settle();
  assert.equal(s.find(s.title,e=>e.attrs.class==='social-thread-name')[0]?.textContent,'Friend test');
  assert.equal(s.exit.attrs['aria-label'],'Back to Messages');
  composer().value='An unsent draft';composer().handlers.input();
  assert.equal(s.writes.length,0);
  s.exit.handlers.click();await settle();await settle();
  choose();await settle();
  assert.equal(composer().value,'An unsent draft');
  s.exit.handlers.click();await settle();await settle();
  s.setAccount({state:'signed-in',generation:2});await settle();
  choose();await settle();
  assert.notEqual(composer().value,'An unsent draft');
  assert.equal(s.writes.length,0);
  assert.equal(s.store.get('ec5'),'saved deck sentinel');
});

test('installed local decks do not swallow the explicit Home sign-in route',()=>{
  const app=fs.readFileSync('app.js','utf8');
  const route=app.slice(app.indexOf('function ju(){'),app.indexOf('function H(e){',app.indexOf('function ju(){')));
  const location={hash:'#/signin?next=friends'};
  let state='signed-out';
  const context={location,window:{EvercraftAccount:{snapshot:()=>({state})}},gs:{home:true,signin:true},et:{},la:()=>true,Du:()=>({})};
  // Load the route declarations once, just as the installed app does.
  const resolveRoute=vm.runInNewContext(route+';ju',context);
  assert.equal(resolveRoute().base,'signin');
  state='signed-in';
  assert.equal(resolveRoute().base,'home');
});

test('Home warms Friends and Messages and both tabs reuse those reads',async()=>{
  const s=await fixture(200);
  s.load();
  await settle();
  assert.equal(s.calls.filter(view=>view==='friends').length,1);
  assert.equal(s.calls.filter(view=>view==='messages').length,1);
  s.select('friends');await settle();
  assert.equal(s.find(s.content,e=>e.textContent==='Friend test').length,1);
  s.select('messages');await settle();
  assert.equal(s.calls.filter(view=>view==='friends').length,1);
  assert.equal(s.calls.filter(view=>view==='messages').length,1);
  assert.equal(s.store.get('ec5'),'saved deck sentinel');
});
