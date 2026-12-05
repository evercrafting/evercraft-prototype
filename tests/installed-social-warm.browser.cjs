/* Mobile Chromium fixture; all network intercepted. No real accounts or messages. */
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const home='https://evercrafting.github.io/evercraft-prototype/';
const owner='https://evercraft-owner-social.evercraft-app.workers.dev';
const key='evercraft:installed-pilot:v1:session';
const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const who={id:id(1),display_name:'Fixture owner',relationship:'self'};
const peers=Array.from({length:36},(_,i)=>({id:id(i+2),display_name:'Fixture friend '+(i+1),relationship:'friend'}));
const incoming={id:id(60),display_name:'Fixture incoming friend',relationship:'incoming'};
const notifications=[
 {kind:'friend_request',subject_id:id(905),actor_id:incoming.id,actionable:true,title:'Fixture incoming request'},
 {kind:'message',subject_id:id(906),actor_id:peers[0].id,actionable:true,title:'Fixture eligible message'},
 {kind:'message',subject_id:id(907),actor_id:id(61),actionable:true,title:'Fixture stale message'}
];
const sentAt='2026-12-05T12:30:00.000Z';
const time=Date.parse(sentAt);
const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webmanifest':'application/manifest+json','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const root=process.cwd();
const folder=process.env.EVERCRAFT_SOCIAL_SCREENS;
const results=[];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  const ctx=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:390,height:844},deviceScaleFactor:2,serviceWorkers:'block'});
  const writes=[],calls=[];let lastMessage,incomingPending=true;
  const pause=new Map(), rejects=new Map();
  function hold(action){
   let release;
   pause.set(action,new Promise(resolve=>release=resolve));
   return ()=>{pause.delete(action);release();};
  }
  await ctx.addInitScript(({key})=>{
   const realNow=Date.now.bind(Date);
   window.fixtureClockOffset=0;
   Date.now=()=>realNow()+window.fixtureClockOffset;
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({access:'a'.repeat(43),expires:Date.now()+60*60*1000}));
   if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'Fixture'},decks:{fixture:{id:'fixture',name:'Disposable saved deck',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:10},pr:{},runs:[],status:'complete',newAt:{},created:1,edited:1,opened:1,visibility:'private',audiences:{friends:false,pods:[],discover:false}}}});
   Object.defineProperty(navigator,'mediaDevices',{value:{async getUserMedia(){throw new Error('fixture denies camera');}}});
  },{key});
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===new URL(home).origin&&u.pathname.startsWith('/evercraft-prototype/')){
    const target=path.resolve(root,u.pathname.slice('/evercraft-prototype/'.length)||'index.html');
    if(!target.startsWith(root+path.sep))return route.abort();
    try{return route.fulfill({body:await fs.readFile(target),contentType:types[path.extname(target)]||'application/octet-stream'});}
    catch{return route.fulfill({status:404,body:'Fixture asset not found'});}
   }
   if(u.origin===owner&&u.pathname==='/account/social/action'){
    const headers={'Access-Control-Allow-Origin':new URL(home).origin,'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Cache-Control':'private,no-store'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const packet=req.postDataJSON();calls.push(packet);let data;
    if(pause.has(packet.action))await pause.get(packet.action);
    if(rejects.has(packet.action))return route.fulfill({status:rejects.get(packet.action),headers,json:{}});
    switch(packet.action){
     case 'profile.read':data=packet.peer?peers.filter(x=>x.id===packet.peer):[who];break;
     case 'profile.update':data=null;Object.assign(who,{display_name:packet.name,bio:packet.bio,handle:packet.handle,theme:packet.theme,accepts_requests:packet.requests});break;
     case 'friends.read':data=incomingPending?[...peers,incoming]:peers;break;
     case 'friends.change':assert.equal(packet.peer,incoming.id);assert.equal(packet.verb,'decline');incomingPending=false;data=null;break;
     case 'friends.ownCode':data='AB12CD34EF56';break;
     case 'friends.find':data=[{id:id(100),display_name:'Invite fixture',relationship:'none'}];break;
     case 'messages.list':data=peers.map((x,i)=>({peer:x.id,display_name:x.display_name,body:'Fixture message snippet',sent_at:sentAt,mine:i===2,unread_messages:i===1?2:0}));break;
     case 'messages.thread':{
      const rows=Array.from({length:25},(_,i)=>({id:id(300+i),sender:packet.peer,body:'Previously loaded message '+(i+1),sent_at:new Date(time-i*60000).toISOString(),read_at:sentAt}));
      data=lastMessage?[lastMessage,...rows]:rows;break;
     }
     case 'messages.send':lastMessage={id:id(901),client_id:packet.id,sender:who.id,body:packet.body,sent_at:new Date(time+60000).toISOString()};data=lastMessage.id;writes.push(packet);break;
     case 'messages.read':data=null;break;
     case 'inbox.read':data=notifications;break;
     case 'inbox.mark':for(const item of notifications)if(!packet.subject||item.subject_id===packet.subject)item.read_at=sentAt;data=null;break;
     default:return route.fulfill({status:400,headers,json:{}});
    }
    return route.fulfill({status:200,headers,json:{data}});
   }
   return route.abort();
  });
  const page=await ctx.newPage();
  await page.goto(home+'#/home');
  await page.waitForFunction(()=>window.EvercraftAccount?.snapshot().state==='signed-in');
  const screen=page.locator('#staging-friends');
  const tabs=screen.getByRole('navigation',{name:'Social sections'});
  const go=async()=>{
    await page.getByRole('button',{name:'Open menu'}).click();
    await page.getByRole('link',{name:'Social',exact:true}).click();
  };
  const ready=(loc)=>loc.waitFor({timeout:1800});
  const friend=screen.getByRole('button',{name:'Fixture friend 1',exact:true});
  const timed=async(label,action,loc)=>{
    const now=Date.now();await action();await ready(loc);results.push(label+': '+(Date.now()-now)+' ms (broker response not released)');
  };
  const code=hold('friends.ownCode');
  await timed('Cold Friends while own-code stalls',go,friend);
  await screen.getByText('Add a friend',{exact:true}).click();
  const checking=screen.getByText('Loading your friend code…',{exact:true});
  await ready(checking);
  await ready(screen.getByRole('textbox',{name:/Friend code, link/}));
  code();
  await ready(screen.getByText('AB12-CD34-EF56',{exact:true}));
  await tabs.getByRole('button',{name:'Messages'}).click();
  const conversation=screen.getByRole('button',{name:/^Fixture friend 2\b.*Fixture message snippet/});
  await conversation.waitFor();
  const thread=screen.getByRole('region',{name:'Message history'});
  await conversation.click();await thread.waitFor();
  await screen.getByRole('button',{name:'All messages'}).click();
  await conversation.waitFor();
  // Advance the cache clock without sleeping. Auth fixture expires in 60 minutes.
  await page.evaluate(()=>{window.fixtureClockOffset=25_000;});
  const friendResponse=hold('friends.read');
  await timed('Warm Friends after 25 s',()=>tabs.getByRole('button',{name:'Friends'}).click(),friend);
  friendResponse();
  const conversationsResponse=hold('messages.list');
  await timed('Warm conversations after 25 s',()=>tabs.getByRole('button',{name:'Messages'}).click(),conversation);
  conversationsResponse();
  const threadResponse=hold('messages.thread');
  await timed('Warm thread after 25 s',()=>conversation.click(),screen.getByText('Previously loaded message 1',{exact:true}));
  threadResponse();
  await screen.getByRole('button',{name:'Back to Evercraft'}).click();
  await page.waitForURL(url=>url.hash==='#/home');
  const avatar=page.locator('a.avbtn').first();
  const profile=page.getByRole('textbox',{name:'Account display name'});
  await avatar.click();
  await profile.waitFor();
  assert.equal(await profile.inputValue(),'Fixture owner');
  await page.goto(home+'#/home');
  const profileResponse=hold('profile.read');
  await timed('Warm Profile',()=>avatar.click(),profile);
  await page.evaluate(()=>{const s=window.EvercraftAccount.snapshot();window.EvercraftAccount={snapshot:()=>({state:'signed-out',generation:s.generation+1})};window.dispatchEvent(new Event('evercraft:account-changed'));});
  await profile.waitFor({state:'hidden'});
  assert.equal(await page.getByRole('textbox',{name:'Account display name'}).count(),0);
  profileResponse();
  results.push('Account generation change hides cached Profile and discards its pending response.');
 }finally{await browser.close();}
 console.log(results.join('\n'));
})().catch(error=>{console.error(error);process.exitCode=1;});