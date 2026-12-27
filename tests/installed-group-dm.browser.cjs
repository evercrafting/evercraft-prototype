/* Installed shell journey; all account and Worker requests intercepted. */
const {localDenyProxy,stripNetworkHints}=require("./support/local-deny-proxy.cjs");
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const HOME=process.env.EVERCRAFT_FIXTURE_BRANDED==='1'?'https://joinevercraft.com/':'https://evercrafting.github.io/evercraft-prototype/';
const appLocation=new URL(HOME);
const BROKER='https://evercraft-owner-social.evercraft-app.workers.dev';
const key='evercraft:installed-pilot:v1:session',root=process.cwd();
const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=id(1),friend=id(2),group=id(3),invite=id(4);
const names={[owner]:'Mira',[friend]:'Rowan'};
const dmRows=[{id:id(55),sender:friend,body:'Existing private DM',sent_at:'2026-12-07T04:00:00.000Z',read_at:'2026-12-07T04:00:00.000Z'}];
const gif=Buffer.from('R0lGODlhIAAgAPAAAIfO6wAAACH5BAAAAAAALAAAAAAgACAAAAIehI+py+0Po5y02ouz3rz7D4biSJbmiabqyrbuC5sFADs=','base64');
// Distinct GIF palette entries make a swapped or duplicated page visible.
const earlierGif=Buffer.from(gif);
earlierGif.set([237,174,103],13);
const testVotes=process.env.EVERCRAFT_REACTION_FIXTURE==='1';
const fullMessage='Friday game plan. '+('Bring a deck and a spare playmat. '.repeat(33))+'See you at the table.';
const revisionPreview=process.env.EVERCRAFT_REVISION_PREVIEW==='1';
const testText=process.env.EVERCRAFT_TEXT_FIXTURE==='1';
const testPins=process.env.EVERCRAFT_PINS_FIXTURE==='1';
const pinPaging=process.env.EVERCRAFT_PIN_PAGING==='1';
const pinDrift=process.env.EVERCRAFT_PIN_DRIFT==='1';
const unstablePins=process.env.EVERCRAFT_PIN_DRIFT==='repeat';
const shiftedPins=new Set(),unstableReads=new Map();
const sharedPins=new Map(), deliveryAttempts=new Map();
const reactionRows=new Map();
let duplicateNames=false,failDirectory=false;
let rejectNext=false,denyFull,thumbBytes;
const fullDecision=new Promise(resolve=>{denyFull=resolve;});
let shared,wallRevision=0,privateCalls=0,avatarRevoked=false;
let groupShared=null,groupRevision=0,groupWrites=0,groupReads={};
const searchClusters=process.env.EVERCRAFT_SEARCH_CLUSTERS==='1';
const clusterMessage='Tonight 👩🏽‍💻 • family 👨‍👩‍👧‍👦 • bring the new deck';
const detailsNav=process.env.EVERCRAFT_DETAILS_NAV==='1';
const panCheck=process.env.EVERCRAFT_PAN==='1';
const coveredRead=process.env.EVERCRAFT_COVERED_READ==='1';
const seenWhileCovered=[];
if(coveredRead){
  reactionRows.set('group',{kind:'group',actor:owner,target:'24',symbol:'🔥'});
  reactionRows.set('direct',{kind:'direct',actor:friend,target:id(55),symbol:'🔥'});
}
const slowRead=process.env.EVERCRAFT_SLOW_READ;
let releaseMark;
const firstMark=new Promise(resolve=>{releaseMark=resolve;});
const queuedRead=process.env.EVERCRAFT_QUEUED_READ==='1';
const confirmedMarks=[];
const rotation=process.env.EVERCRAFT_ROTATION==='1'||process.env.EVERCRAFT_RESUME==='1';
const denyDm=process.env.EVERCRAFT_DENY_DM==='1';
const dmDenials=new Map();
const revokeMark=process.env.EVERCRAFT_REVOKE_MARK==='1';
let denyMark;
const markGate=new Promise(resolve=>{denyMark=resolve;});
const sendJump=process.env.EVERCRAFT_SEND_JUMP==='1';
let acknowledgeSend,finishJump;
const sendGate=new Promise(resolve=>{acknowledgeSend=resolve;});
const jumpGate=new Promise(resolve=>{finishJump=resolve;});
const unreadSend=process.env.EVERCRAFT_UNREAD_SEND==='1';
const historyFocus=process.env.EVERCRAFT_HISTORY_FOCUS==='1';
const manyGroups=process.env.EVERCRAFT_GROUP_INBOX==='1';
let shifted=false,missingGroup=false;
let created=false,active=false, backlog=false, marked=0, messages=[],calls=[];
let rejectHistoryTarget=false,revokeHistory=false,revokeDirect=false;
const types={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.html':'text/html','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
(async()=>{
 const capture=async(user,name)=>{
   if(!process.env.EVERCRAFT_SOCIAL_EVIDENCE)return;
   await user.p.waitForTimeout(260);
   await user.p.screenshot({path:process.env.EVERCRAFT_SOCIAL_EVIDENCE+'-'+name+'.png'});
 };
 const closed=await localDenyProxy();
 let browser;
 try{browser=process.env.WEBKIT?await webkit.launch({proxy:closed.proxy,executablePath:process.env.WEBKIT_BIN}):await chromium.launch({proxy:closed.proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking'],ignoreDefaultArgs:['--disable-dev-shm-usage']});}
 catch(error){await closed.close();throw error;}
 try{
  async function enter(viewer,enable,device,{assets=root,serverHasBundle=enable}={}){
   const ctx=await browser.newContext({...devices[device],serviceWorkers:'block',
     recordVideo:process.env.EVERCRAFT_MOTION_VIDEO&&enable?{dir:process.env.EVERCRAFT_MOTION_VIDEO,size:devices[device].viewport}:undefined});
   // WebKit omits Blob PUT bodies from Playwright's intercepted request.
   // Capture the actual outgoing JPEG before the request reaches the route.
   let jpeg;
   if(process.env.WEBKIT){
     await ctx.exposeFunction('recordWallpaper',bytes=>{jpeg=Buffer.from(bytes);});
     await ctx.addInitScript(()=>{
       const fetch=window.fetch;
       window.fetch=async function(url,init){
         if(init?.method==='PUT'&&init.body instanceof Blob&&init.body.type==='image/jpeg')
           await window.recordWallpaper(Array.from(new Uint8Array(await init.body.arrayBuffer())));
         return fetch.call(this,url,init);
       };
     });
   }
   const token=(viewer===owner?'a':'b').repeat(43);
   await ctx.addInitScript(({key,token})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({access:token,expires:Date.now()+3600000}));
    if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'Fixture'}});
   },{key,token});
   await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.protocol==='blob:'||u.protocol==='data:')return route.continue();
    if(u.origin===appLocation.origin&&u.pathname.startsWith(appLocation.pathname)){
     const file=path.resolve(assets,u.pathname.slice(appLocation.pathname.length)||'index.html');
     if(!file.startsWith(assets+path.sep))return route.abort();
     if(detailsNav&&file.endsWith('/hub.css'))
       return route.fulfill({contentType:'text/css',body:(await fs.readFile(file,'utf8')).replaceAll('env(safe-area-inset-top)','var(--test-top,47px)')
         .replaceAll('env(safe-area-inset-left)','var(--test-left,0px)')});
     if((testPins||testText)&&enable&&serverHasBundle&&file.endsWith('/pins-release.mjs'))
       return route.fulfill({contentType:'application/javascript',body:`export const sharedPinsReleased=${testPins};export const textChangesReleased=${testText};`});
     if(testVotes&&enable&&file.endsWith('/reaction-release.mjs'))
       return route.fulfill({contentType:'application/javascript',body:'export const reactionsReleased=true;'});
     if(!enable&&file.endsWith('/group-dm-release.mjs'))
       return route.fulfill({contentType:'application/javascript',body:(await fs.readFile(file,'utf8')).replace('messagingBundleReleased = true','messagingBundleReleased = false')});
     try{const bin=await fs.readFile(file);const body=file.endsWith('/index.html')?stripNetworkHints(bin.toString('utf8')):bin;
      return route.fulfill({body,contentType:types[path.extname(file)]||'application/octet-stream'});}
     catch{return route.fulfill({status:404,body:'Fixture asset missing'});}
    }
    if(u.origin!==BROKER||!u.pathname.startsWith('/account/social/'))return route.abort();
    const headers={'Access-Control-Allow-Origin':new URL(HOME).origin,'Access-Control-Allow-Methods':'GET,HEAD,PUT,POST,DELETE,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type,X-EverCraft-Share-Wallpaper','Cache-Control':'no-store','Access-Control-Expose-Headers':'X-EverCraft-Wallpaper-Revision'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    assert.equal(req.headers().authorization,'Bearer '+token);
    if(u.pathname!=='/account/social/action'){
     privateCalls++;
     if(!serverHasBundle)return route.fulfill({status:404,headers});
     if(u.pathname.startsWith('/account/social/peer-avatar/')){
      if(avatarRevoked)return route.fulfill({status:404,headers});
      if(u.pathname.split('/').length===5)return route.fulfill({headers,json:{kind:'uploaded_gif',asset_ref:id(56)}});
      if(u.pathname.endsWith('/still'))return route.fulfill({headers,contentType:'image/jpeg',body:shared});
      return route.fulfill({headers,contentType:'image/gif',body:gif});
     }
     if(u.pathname.startsWith('/account/social/group-wallpaper/')){
      // One shared photo per group: members only, explicit share header on writes, revision on every answer.
      assert.equal(u.pathname,'/account/social/group-wallpaper/'+group);
      if(!(created&&(viewer===owner||active)))return route.fulfill({status:404,headers});
      groupReads[viewer]=(groupReads[viewer]||0)+1;
      if(req.method()==='PUT'||req.method()==='DELETE'){
       assert.equal(req.headers()['x-evercraft-share-wallpaper'],'yes');
       if(req.method()==='PUT'){
        assert.equal(req.headers()['content-type'],'image/jpeg');
        groupShared=req.postDataBuffer()||jpeg;jpeg=null;assert.equal(groupShared.readUInt16BE(0),0xffd8);
       }else groupShared=null;
       groupRevision++;groupWrites++;
      }
      headers['X-EverCraft-Wallpaper-Revision']=String(groupRevision);
      if(req.method()==='GET'&&groupShared)return route.fulfill({headers,contentType:'image/jpeg',body:groupShared});
      return route.fulfill({status:204,headers});
     }
     if(u.pathname.startsWith('/account/social/wallpaper/')){
      if(req.method()==='PUT'){assert.equal(req.headers()['x-evercraft-share-wallpaper'],'yes');shared=req.postDataBuffer()||jpeg;jpeg=null;assert.equal(shared.readUInt16BE(0),0xffd8);wallRevision++;}
      if(req.method()==='DELETE'){shared=null;wallRevision++;}
      headers['X-EverCraft-Wallpaper-Revision']=String(wallRevision);
      if(req.method()==='GET'&&shared)return route.fulfill({headers,contentType:'image/jpeg',body:shared});
      return route.fulfill({status:204,headers});
     }
     if(u.pathname.startsWith('/account/social/media')){
      if(u.pathname.endsWith('/'+id(59))){
        if(u.searchParams.get('rendition')==='thumb')return route.fulfill({headers,contentType:'image/jpeg',body:thumbBytes});
        await fullDecision;
        return route.fulfill({status:403,headers});
      }
      if(req.method()==='POST'){
       dmRows.unshift({id:id(57),sender:viewer,body:'A fixture GIF',has_attachment:true,sent_at:'2026-12-07T04:01:00.000Z'});
       return route.fulfill({headers,json:{messageId:id(57)}});
      }
      if(req.method()==='DELETE'){dmRows[0].has_attachment=false;return route.fulfill({status:204,headers});}
      return route.fulfill({headers,contentType:'image/gif',body:u.pathname.endsWith('/'+id(58))?earlierGif:gif});
     }
     return route.abort();
    }
    const p=req.postDataJSON(), groupRead=p.action.startsWith('group.');
    if(groupRead){
     calls.push(p.action);
     if(!serverHasBundle)return route.fulfill({status:404,headers});
    }
    const peer=viewer===owner?friend:owner;
    const person={id:peer,display_name:names[peer],relationship:'friend',handle:names[peer].toLowerCase()};
    const list={group_id:group,title:'Friday Pod',owner_id:owner};
    const current=created&&(viewer===owner||active);
    const unavailable=()=>route.fulfill({status:404,headers,json:{data:null}});
    if(denyDm&&enable&&dmDenials.has(p.action)){
      await dmDenials.get(p.action);
      return unavailable();
    }
    let data;
    if(duplicateNames&&p.action==='messages.send')assert.equal(p.peer,owner);
    if((duplicateNames&&p.action==='messages.send')||
       (p.action==='group.send'&&p.body.endsWith('See you Friday.'))||
       (p.action==='messages.send'&&p.body==='Regular DM still sends')){
      const key=p.client_id||p.id;
      assert(key);
      if(!deliveryAttempts.has(p.action)){
        deliveryAttempts.set(p.action,key);
        return route.fulfill({status:400,headers,json:{data:null}});
      }
      assert.equal(key,deliveryAttempts.get(p.action));
      deliveryAttempts.delete(p.action);
    }
    switch(p.action){
    case 'text.edit':
    case 'text.remove':{
      assert(testText&&serverHasBundle);
      const multi=p.kind==='group';
      if(multi?(!current||p.thread!==group):p.thread!==peer)return unavailable();
      const row=(multi?messages:dmRows).find(r=>String(r.seq??r.id)===p.target);
      if(!row||row.has_attachment||row.body!==p.expected||(row.sender??row.author)!==viewer)return unavailable();
      row.body=p.action==='text.edit'?p.body:'Message removed';
      data=null;break;
    }
    case 'pins.read':
    case 'pins.set':{
      assert(testPins&&serverHasBundle);
      assert(!p.actor&&!p.body);
      const groupChat=p.kind==='group';
      if(groupChat?(!current||p.thread!==group):p.thread!==peer)return unavailable();
      const rows=(groupChat?messages:dmRows).map(r=>({...r,attachment:r.has_attachment===true,target:String(r.seq??r.id),author:r.author??r.sender}));
      if(p.action==='pins.set'){
        if(!rows.some(r=>r.target===p.target))return unavailable();
        if(p.pinned)sharedPins.set(p.kind+p.target,true);else sharedPins.delete(p.kind+p.target);
        data=null;
      }else{
        const pinned=rows.filter(r=>sharedPins.has(p.kind+r.target));
        // Newer pins can reference messages outside the loaded timeline.
        if(pinPaging||process.env.EVERCRAFT_DEEP_PIN==='1')for(let i=0;i<(pinPaging?92:52);i++)
          pinned.unshift({target:groupChat?String(800+i):id(800+i),author:owner,body:'Pinned '+i,sent_at:'2026-12-07T04:20:00.000Z'});
        // Another participant removes the newest pin between the two reads.
        if(pinDrift&&p.offset===40)shiftedPins.add(p.kind);
        if(shiftedPins.has(p.kind))pinned.shift();
        if(unstablePins&&p.offset===40){
          unstableReads.set(p.kind,(unstableReads.get(p.kind)||0)+1);
          pinned.shift();
        }
        data=pinned.slice(p.offset,p.offset+41);
      }
      break;
    }
    case 'reactions.read':
    case 'reactions.set':{
      if(!testVotes||!serverHasBundle||p.kind==='group'&&(!current||p.thread!==group)||p.kind==='direct'&&p.thread!==peer)return unavailable();
      assert(!p.actor,'actor must come from verified viewer');
      if(p.action==='reactions.set'){
        if(rejectNext){rejectNext=false;return unavailable();}
        const key=p.kind+p.target+viewer;
        if(p.symbol)reactionRows.set(key,{kind:p.kind,actor:viewer,target:p.target,symbol:p.symbol});else reactionRows.delete(key);
        data=null;
      }else data=[...reactionRows.values()].filter(r=>r.kind===p.kind&&p.targets.includes(r.target)).map(({kind,...r})=>r);
      break;
    }
    case 'profile.read':data=p.peer?[person]:[{id:viewer,display_name:names[viewer],relationship:'self',handle:names[viewer].toLowerCase()}];break;
    case 'friends.read':
      if(failDirectory){failDirectory=false;return route.fulfill({status:400,headers,json:{data:null}});}
      data=[person];
      if(duplicateNames){
        data.push({...person,id:id(500),handle:'secondfriend'});
        for(const n of [501,502])data.push({...person,id:id(n),handle:null,display_name:'Same name'});
      }
      break;
    case 'messages.list':data=[{peer,display_name:names[peer],body:'Existing private DM',sent_at:dmRows[0].sent_at}];break;
    case 'messages.thread':
      if(revokeDirect&&viewer===friend)return unavailable();
      data=serverHasBundle?dmRows.map(row=>({has_attachment:false,...row})):dmRows;
      break;
    case 'messages.read':if(coveredRead&&viewer===owner)seenWhileCovered.push(...p.ids);data=null;break;
    case 'messages.send':data=id(60+dmRows.length);dmRows.unshift({id:data,sender:viewer,client_id:p.id,body:p.body,sent_at:'2026-12-07T04:02:00.000Z'});break;
    case 'inbox.read':data=[];break;
    case 'group.list':
      if(manyGroups&&current&&viewer===friend){
        data=Array.from({length:36},(_,i)=>({...list,group_id:id(600+i),
          title:['Kitchen Table','Northside Draft','Trading Post','Saturday League'][i%4]+' '+(i+1),
          unread:i%3?0:i===0?105:i+1,first_unread:i%3?null:1}));
        data[2].title='A long group name '.repeat(4).trim();
        if(!missingGroup)data.splice(shifted?20:14,0,list);
        break;
      }
      data=current?[backlog&&!sendJump?{...list,unread:65,first_unread:101}:list]:[];break;
    case 'group.pending':data=created&&!active&&viewer===friend?[{invite_id:invite,group_id:group,inviter:owner,expires_at:'2026-12-07T10:00:00.000Z',title:list.title,inviter_display_name:names[owner]}]:[];break;
    case 'group.create':assert.equal(viewer,owner);assert.deepEqual(p.peers,[friend]);assert.equal(p.title,list.title);created=true;data=group;break;
    case 'group.accept':
      assert.equal(viewer,friend);assert.equal(p.invite_id,invite);active=true;data=group;
      messages=Array.from({length:queuedRead||panCheck||coveredRead?3:24},(_,i)=>({seq:24-i,author:owner,body:revisionPreview&&i===0?fullMessage:searchClusters&&i===2?clusterMessage:rotation?'Round '+(24-i)+' — I can bring the spare commander decks. Is everyone still meeting at the store before the first game?':'Earlier message '+(24-i),sent_at:'2026-12-07T04:00:00.000Z'}));
      if(slowRead||historyFocus||unreadSend||sendJump||revokeMark){
        backlog=true;
        messages=Array.from({length:65},(_,i)=>({
          seq:229-i*2,author:owner,body:'Unread '+(229-i*2),sent_at:'2026-12-07T04:00:00.000Z'
        }));
        messages[1].body+=' https://example.org/agenda';
      }
      break;
    case 'group.members':if(!current)return unavailable();data=[owner,...(active?[friend]:[])].map(user_id=>({user_id,display_name:names[user_id]}));break;
    case 'group.read':if(!current||revokeHistory&&p.before!==undefined)return unavailable();
      if((sendJump&&p.from===101)||(revokeMark&&p.from===229))await jumpGate;
      if(rejectHistoryTarget&&p.from===229){rejectHistoryTarget=false;data=[];break;}
      data=backlog?messages.filter(row=>(p.from===undefined||row.seq>=p.from)&&(p.before===undefined||row.seq<p.before))
      .slice(p.from===undefined?0:-41,p.from===undefined?41:undefined):messages;break;
    case 'group.mark':
      if(revokeMark&&viewer===friend){await markGate;return unavailable();}
      if(!current)return unavailable();
      if(coveredRead&&viewer===friend)seenWhileCovered.push(p.seq);
      if((queuedRead||slowRead)&&viewer===friend){
        confirmedMarks.push(p.seq);
        if(slowRead&&confirmedMarks.length===1)await firstMark;
      }
      if(backlog)marked=Math.max(marked,p.seq);
      data=null;break;
    case 'group.send':
      if(!current)return unavailable();
      if(sendJump)await sendGate;
      data=(unreadSend||sendJump)?messages[0].seq+1:messages.length+1;
      messages.unshift({seq:data,author:viewer,body:p.body,sent_at:'2026-12-07T04:00:00.000Z'});break;
    case 'group.leave':assert.equal(viewer,friend);active=false;data=null;break;
    default:return route.fulfill({status:400,headers,json:{data:null}});
    }
    return route.fulfill({status:200,headers,json:{data}});
   });
   const p=await ctx.newPage();p.on('pageerror',e=>{console.error(e);process.exitCode=1;});p.setDefaultTimeout(12000);await p.goto(HOME+'#/home');
   await p.getByRole('button',{name:'Open menu'}).first().click();
   await p.getByRole('link',{name:'Social',exact:true}).click();
   const screen=p.locator('#staging-friends');
   await screen.getByRole('button',{name:'Messages',exact:true}).click();
   await screen.getByRole('button',{name:'New message',exact:true}).waitFor();
   if(enable)await screen.getByRole('button',{name:viewer===owner?'+ New group':'Group chats',exact:true}).click();
   return {ctx,p,screen};
  }
  async function checkCue(screen,box,y,direction){
   const cue=screen.locator('.reply-cue.armed');
   const rect=await cue.boundingBox();
   const edge=direction===1?box.x:box.x+box.width;
   assert(Math.abs(rect.y+rect.height/2-y)<3,JSON.stringify({rect,y}));
   assert(Math.abs(rect.x+rect.width/2-edge-direction*30)<3,JSON.stringify({rect,edge}));
   assert.equal(await cue.evaluate(el=>getComputedStyle(el).opacity),'1');
  }
  async function swipe({p,screen,ctx},el,direction=1){
   await el.scrollIntoViewIfNeeded();
   const idle=await p.evaluate(()=>new Promise(resolve=>{
     const samples=[];
     function frame(t){
       samples.push(t);
       if(samples.length<16)return requestAnimationFrame(frame);
       const gaps=samples.slice(1).map((n,i)=>n-samples[i]).sort((a,b)=>a-b);
       resolve({idleMedianMs:Math.round(gaps[7]*10)/10,idleWorstMs:Math.round(gaps.at(-1))});
     }
     requestAnimationFrame(frame);
   }));
   await p.evaluate(()=>{
     const frames=[],latencies=[];
     let down,up,handled;
     const sc=document.querySelector('#staging-friends');
     const events=new AbortController();
     const viewport=sc.querySelector('.social-group-log')||sc.querySelector('.social-scrollbox');
     const heights=[];
     const observer=new ResizeObserver(([entry])=>heights.push(Math.round(entry.contentRect.height)));
     observer.observe(viewport);
     const sample=now=>{frames.push(now);if(!events.signal.aborted)requestAnimationFrame(sample);};
     requestAnimationFrame(sample);
     sc.addEventListener('pointerdown',()=>{down=performance.now();},{capture:true,signal:events.signal});
     sc.addEventListener('pointerup',()=>{up=performance.now();},{capture:true,signal:events.signal});
     sc.addEventListener('pointerup',()=>{handled=performance.now();},{signal:events.signal});
     sc.addEventListener('pointermove',()=>{
       if(!down||up)return;
       const t=performance.now();
       requestAnimationFrame(()=>latencies.push(performance.now()-t));
     },{signal:events.signal});
     window.endSample=()=>{
       events.abort();observer.disconnect();
       const deltas=frames.slice(1).map((n,i)=>n-frames[i]);
       const median=a=>Math.round(a.sort((a,b)=>a-b)[a.length>>1]*10)/10;
       // Count intervals by their end timestamp. Report the first frame
       // following release separately so a stall spanning pointerup is visible.
       const phase=(start,end)=>{
         const values=deltas.filter((_,i)=>frames[i+1]>=start&&frames[i+1]<end);
         return values.length?{n:values.length,median:median(values),worst:Math.round(Math.max(...values))}:null;
       };
       const split={drag:phase(down,up),release:phase(up,up+215),
         handlerMs:Math.round(handled-up),firstFrameAfterUp:Math.round(frames.find(t=>t>=up)-up)};
       return {split,heights,frames:frames.length,medianFrameMs:median(deltas),over34ms:deltas.filter(n=>n>34).length,moveToRafMs:median(latencies),worstFrameMs:Math.round(Math.max(...deltas))};
     };
   });
   const r=await el.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
   const bubble=await el.evaluate(node=>node.closest('[data-actions]').getBoundingClientRect().toJSON());
   const session=process.env.WEBKIT?null:await ctx.newCDPSession(p);
   const touch=(type,dx)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+direction*dx,y}]});
   if(session)await touch('touchStart',0);
   else{await p.mouse.move(x,y);await p.mouse.down();}
   for(const dx of [10,19,30,43,55,66,82]){
     if(session)await touch('touchMove',dx);
     else await p.mouse.move(x+direction*dx,y);
     await p.waitForTimeout(22);
   }
   assert.equal(await screen.locator('[data-reply-drag=armed]').count(),1);
   await checkCue(screen,bubble,y,direction);
   assert((await el.boundingBox()).x*direction-r.x*direction>50);
   if(session){await touch('touchEnd');await session.detach();}
   else await p.mouse.up();
   await screen.locator('.chat-reply strong').waitFor({timeout:2000});
   assert(await screen.locator('.chat-dock textarea').evaluate(el=>document.activeElement===el));
   assert.equal(await screen.locator('[data-reply-drag],.chat-actions[open],.chat-viewer[open]').count(),0);
   await p.waitForTimeout(320);
   const sample=await p.evaluate(()=>window.endSample());
   console.log('Swipe sample',idle,sample);
   assert(new Set(sample.heights).size<=2,'reply repeatedly resized the message viewport');
   // Keep the timing sample fixed. Check final geometry only once the actual
   // reveal finishes, including on a suspended or overloaded WebKit renderer.
   const slot=screen.locator('.reply-slot');
   const settled=await slot.evaluate(async el=>{
     const active=el.getAnimations();
     const start=performance.now();
     if(active.length)await Promise.race([
       Promise.all(active.map(animation=>animation.finished)),
       new Promise((_,reject)=>setTimeout(()=>reject(Error('Reply animation stalled')),1000))
     ]);
     return {extraMs:Math.round(performance.now()-start),height:el.offsetHeight,preview:el.firstChild.offsetHeight};
   });
   console.log('Reply layout',settled);
   assert(settled.height>0&&settled.height===settled.preview);
  }
  async function rotateHistory(user,groupChat){
    const {p,screen}=user;
    const view=screen.locator(groupChat?'.social-group-log':'.social-scrollbox');
    const rows=view.locator(groupChat?'li[data-seq]':'li[data-message-id]');
    const initial=p.viewportSize(),landscape={width:initial.height,height:initial.width};
    const label=groupChat?'group':'direct';
    await rows.nth(14).waitFor();
    const draft=screen.locator('.chat-dock textarea');
    await draft.fill('Draft stays here');
    const target=rows.nth(10);
    const metrics=()=>target.evaluate(el=>{
      const scroll=el.closest('.social-group-log,.social-scrollbox');
      const rect=scroll.getBoundingClientRect();
      const shell=scroll.closest('dialog');
      const header=shell.querySelector('.social-header').getBoundingClientRect();
      const dock=shell.querySelector('.chat-dock').getBoundingClientRect();
      return {header:header.top,dockGap:visualViewport.height-dock.bottom,
        rowHeight:el.getBoundingClientRect().height,offset:el.getBoundingClientRect().top-rect.top,remaining:scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop,
        overflow:scroll.scrollWidth-scroll.clientWidth};
    });
    await p.waitForTimeout(400);
    if(process.env.EVERCRAFT_RESUME==='1'){
      await target.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await p.waitForTimeout(350);
      const before=await metrics(),surface=target.locator('[data-actions]');
      const results=[];
      for(const mode of ['hidden','return','pagehide']){
        const box=await surface.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
        await p.mouse.move(x,y);await p.mouse.down();
        await p.mouse.move(x+65,y,{steps:5});
        await screen.locator('[data-reply-drag=armed]').waitFor({timeout:2000});
        await capture(user,label+'-'+mode+'-armed');
        const result=await surface.evaluate((el,mode)=>{
          const cue=document.querySelector('.reply-cue');
          if(mode==='return')window.dispatchEvent(new Event('blur'));
          if(mode==='pagehide')window.dispatchEvent(new Event('pagehide'));
          else{
            Object.defineProperty(document,'hidden',{configurable:true,value:true});
            document.dispatchEvent(new Event('visibilitychange'));
          }
          const active=el.getAnimations().length+cue.getAnimations().length;
          const shift=new DOMMatrix(getComputedStyle(el).transform).e;
          if(mode!=='pagehide'){
            delete document.hidden;
            document.dispatchEvent(new Event('visibilitychange'));
          }else window.dispatchEvent(new Event('pageshow'));
          return {mode,active,shift};
        },mode);
        await p.mouse.up();
        await p.waitForTimeout(450);
        await capture(user,label+'-'+mode+'-returned');
        results.push({...result,drift:(await metrics()).offset-before.offset});
        assert.equal(await draft.inputValue(),'Draft stays here');
        assert.equal(await screen.locator('[data-reply-drag],.chat-reply:visible,.chat-actions[open]').count(),0);
      }
      // Suspend after the gesture commits, before the next animation frame.
      // A foreground snapshot should show the final layout in both directions.
      for(const opening of [true,false]){
        await p.evaluate(opening=>{
          window.addEventListener(opening?'pointerup':'click',()=>{
            const slot=document.querySelector('#staging-friends .reply-slot');
            const bar=slot.querySelector('.chat-reply');
            window.dispatchEvent(new Event('pagehide'));
            window.previewSnapshot={
              mode:opening?'opened':'closed',active:slot.getAnimations({subtree:true}).length,
              reserved:slot.style.marginTop,hidden:bar.hidden,inert:bar.inert
            };
            window.dispatchEvent(new Event('pageshow'));
          },{once:true});
        },opening);
        if(opening){
          const box=await surface.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
          await p.mouse.move(x,y);await p.mouse.down();
          await p.mouse.move(x+65,y,{steps:5});
          await screen.locator('[data-reply-drag=armed]').waitFor({timeout:2000});
          await p.mouse.up();
        }else await screen.getByRole('button',{name:'Cancel reply',exact:true}).tap();
        const snapshot=await p.evaluate(()=>window.previewSnapshot);
        await capture(user,label+'-'+snapshot.mode);
        await p.waitForTimeout(350);
        assert.equal(await draft.inputValue(),'Draft stays here');
        results.push({...snapshot,drift:(await metrics()).offset-before.offset});
      }
      console.log(label,'background cycles',results);
      return results;
    }
    const samples=[];
    for(const size of [initial,landscape,initial]){
      await p.setViewportSize(size);await p.waitForTimeout(400);
      samples.push(await metrics());
    }
    await target.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
    for(const [index,size] of [initial,landscape,initial].entries()){
      await p.setViewportSize(size);await p.waitForTimeout(400);
      samples.push(await metrics());
      await capture(user,label+index);
    }
    await view.evaluate(el=>{el.scrollTop+=30;});
    for(const size of [initial,landscape,initial]){
      await p.setViewportSize(size);await p.waitForTimeout(400);
      samples.push(await metrics());
    }
    // Rotate with a reply armed and release over the new geometry.
    const box=await target.locator('[data-actions]').boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height*.7;
    await p.mouse.move(x,y);await p.mouse.down();
    await p.mouse.move(x+65,y,{steps:5});
    await screen.locator('[data-reply-drag=armed]').waitFor({timeout:2000});
    await p.setViewportSize(landscape);
    await screen.locator('[data-reply-drag]').waitFor({state:'detached',timeout:2000});
    await p.mouse.up();
    await p.waitForTimeout(400);
    assert.equal(await screen.locator('.chat-reply:visible,.chat-actions[open]').count(),0);
    samples.push(await metrics());
    console.log('Rotation',label,JSON.stringify(samples));
    assert.equal(await draft.inputValue(),'Draft stays here');
    return samples;
  }
  async function viewportJourney(user,group){
   const sample=await user.screen.locator('.chat-dock').evaluate(async(dock,group)=>{
     const viewport=visualViewport,shell=dock.closest('dialog'),input=dock.querySelector('textarea');
     const log=shell.querySelector(group?'.social-group-log':'.social-scrollbox');
     const next=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     const full=viewport.height,keys=['height','offsetTop','scale'];
     const frames=[];
     try{
       for(const [height,top,scale] of [[full,0,1],[full-100,16,1],[full-255,32,1],[full-325,46,1],[full/2,70,2],[full-325,46,1],[full-165,20,1],[full,0,1]]){
         for(const [i,key] of keys.entries())Object.defineProperty(viewport,key,{configurable:true,value:[height,top,scale][i]});
         viewport.dispatchEvent(new Event('resize'));viewport.dispatchEvent(new Event('scroll'));
         await next();
         const rect=shell.getBoundingClientRect();
         frames.push({height:rect.height,top:rect.top,gap:Math.round(rect.bottom-dock.getBoundingClientRect().bottom),
           remaining:Math.round(log.scrollHeight-log.scrollTop-log.clientHeight),focused:document.activeElement===input});
       }
     }finally{
       for(const key of keys)delete viewport[key];
       viewport.dispatchEvent(new Event('resize'));await next();
     }
     return frames;
   },group);
   console.log(group?'Group viewport':'DM viewport',JSON.stringify(sample));
   assert(sample.every(f=>f.focused&&Math.abs(f.gap)<=1));
   assert.equal(sample[3].top,46);
   assert.equal(sample[3].height,sample[0].height-325);
   assert.deepEqual(sample[7],sample[0]);
   if(Math.abs(sample[0].remaining)<=1)assert(sample.every(f=>Math.abs(f.remaining)<=1));
   assert.deepEqual(sample[4],sample[3],'magnification must not reflow the keyboard dock');
  }
  async function interruptGesture({p,screen},el){
   await el.scrollIntoViewIfNeeded();
   const box=await el.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
   await p.mouse.move(x,y);await p.mouse.down();
   await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
   await p.waitForTimeout(450);await p.mouse.up();
   assert.equal(await screen.locator('.chat-actions[open]').count(),0);
   await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+65,y,{steps:5});
   await screen.locator('[data-reply-drag=armed]').waitFor();
   await capture({p},screen===b.screen?'group-pull':'dm-pull');
   await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
   await p.mouse.up();
   assert.equal(await screen.locator('[data-reply-drag],.chat-reply:visible,.chat-actions[open]').count(),0);
   // The DM text lives inside the moving surface. Its own animation list is empty.
   await el.evaluate(async node=>{
     const surfaces=[node.closest('[data-actions]'),node.closest('#staging-friends').querySelector('.reply-cue')];
     const pending=surfaces.flatMap(surface=>surface.getAnimations().map(animation=>animation.finished));
     if(pending.length)await Promise.race([
       Promise.all(pending),
       new Promise((_,reject)=>setTimeout(()=>reject(Error('Swipe return stalled')),1200))
     ]);
   });
   assert.equal(await screen.locator('.reply-cue').evaluate(node=>getComputedStyle(node).opacity),'0');
  }
  async function hold({p,screen,ctx},el,drag=false){
   await el.scrollIntoViewIfNeeded();
   await p.waitForTimeout(320);
   const rect=await el.boundingBox();
   const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
   const settle=()=>drag?p.waitForTimeout(570):screen.locator('.chat-actions[open]').waitFor({timeout:1600});
   if(process.env.WEBKIT){
    await p.mouse.move(x,y);await p.mouse.down();
    await p.mouse.move(x+(drag?24:3),y);
    await settle();await p.mouse.up();
   }else{
    const session=await ctx.newCDPSession(p);
    const touch=(type,dx)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+dx,y}]});
    await touch('touchStart',0);await touch('touchMove',drag?24:3);
    await settle();await touch('touchEnd');await session.detach();
   }
   const menu=screen.locator('.chat-actions[open]');
   if(drag){assert.equal(await menu.count(),0);return;}
   await menu.waitFor();
   assert.equal(await screen.locator(".chat-selected").count(),1);
   const spotlight=await menu.evaluate(actions=>{
     const mask=actions.previousElementSibling;
     const target=actions.parentElement.querySelector('.chat-selected');
     const bubble=target.getBoundingClientRect();
     const hole=mask.firstElementChild.getBoundingClientRect();
     return {
       isolated:mask.matches('.chat-action-shade[aria-hidden="true"]')&&getComputedStyle(mask).pointerEvents==='none',
       aligned:Math.abs(hole.left+hole.width/2-bubble.left-bubble.width/2)<3&&hole.top<bubble.bottom&&hole.bottom>bubble.top,
       fading:actions.parentElement.getAnimations({subtree:true}).filter(a=>a.transitionProperty==='opacity'&&a.effect.target.matches('li')).length
     };
   });
   assert.deepEqual(spotlight,{isolated:true,aligned:true,fading:0});
   if(process.env.EVERCRAFT_GROUP_WALL_SHOT)await p.screenshot({path:process.env.EVERCRAFT_GROUP_WALL_SHOT+'.menu.png'});
   const box=await menu.boundingBox();
   assert(box.y>=0&&box.y+box.height<=p.viewportSize().height+1);
   assert.equal(await screen.locator('.chat-viewer[open]').count(),0);
  }
  const openDm=async screen=>{
   await screen.locator('[data-social-peer]').first().tap();
   await screen.locator('.social-message-bubble').getByText('Existing private DM',{exact:true}).waitFor();
  };
  const verifyGatedDm=async({assets,serverHasBundle,device,label})=>{
   const off=await enter(owner,false,device,{assets,serverHasBundle});
   try{
    assert.equal(await off.screen.getByRole('button',{name:'Group chats',exact:true}).count(),0);
    await openDm(off.screen);
    const composer=off.screen.getByRole('textbox',{name:'Message',exact:true});
    const body='Text DM during '+label;
    await composer.fill(body);
    await off.screen.getByRole('button',{name:'Send',exact:true}).tap();
    await off.p.waitForFunction(text=>Array.from(document.querySelectorAll('[data-message-id]')).some(row=>row.textContent.includes(text)),body);
    assert(dmRows.some(row=>row.body===body),'Text send reached the Worker fixture');
    await off.screen.getByLabel('Chat background',{exact:true}).tap();
    await off.screen.getByRole('button',{name:'Choose photo',exact:true}).waitFor();
    for(const name of ['Set for everyone','Clear shared background','Share with this group','Clear shared wallpaper','Add photo or GIF','View attachment','Delete attachment']){
     assert.equal(await off.screen.getByRole('button',{name,exact:true}).count(),0,name);
    }
    assert.equal(await off.screen.locator('[data-peer-avatar], .peer-avatar-media').count(),0);
    assert.equal(privateCalls,0);
    assert.equal(calls.length,0);
    console.log(label+': existing text DM received and sent; no new controls or requests.');
   }finally{await off.ctx.close();}
  };
  if(process.env.EVERCRAFT_PRE_BUNDLE_PHONE){
   await verifyGatedDm({assets:path.resolve(process.env.EVERCRAFT_PRE_BUNDLE_PHONE),serverHasBundle:true,device:'iPhone 13',label:'Old phone / new Worker contract'});
  }
  await verifyGatedDm({serverHasBundle:false,device:'Pixel 7',label:'New gated phone / old or rolled-back Worker contract'});
  const a=await enter(owner,true,'iPhone 13');
  await a.screen.getByLabel('Group name').waitFor();
  await a.screen.getByLabel('Group name').fill('Friday Pod');
  await a.screen.getByRole('checkbox',{name:'Rowan'}).check();
  await a.screen.getByRole('button',{name:'Create group'}).tap();
  await a.screen.getByText('1 invitation sent.',{exact:true}).waitFor();
  assert.equal(active,false);
  const b=await enter(friend,true,'Pixel 7');
  if(manyGroups){
    await b.screen.getByRole('button',{name:'Accept invitation'}).waitFor();
    assert(await b.screen.getByText('No group chats yet.',{exact:true}).isVisible());
    await capture(b,'invite');
  }
  await b.screen.getByRole('button',{name:'Accept invitation'}).tap();
  if(manyGroups){
    const row=b.screen.getByRole('button',{name:/Friday Pod/});
    await row.waitFor();
    await capture(b,'inbox');
    await row.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await capture(b,'selected');
    const before=await row.boundingBox();
    await row.tap();
    await b.screen.locator('.social-group-log p[data-actions]').first().waitFor();
    shifted=true;
    await b.screen.getByRole('button',{name:'All group chats'}).tap();
    await row.waitFor();
    await capture(b,'returned');
    const after=await row.boundingBox();
    console.log('Group return',JSON.stringify({before,after,focused:await row.evaluate(el=>el===document.activeElement)}));
    assert(Math.abs(after.y-before.y)<2);
    assert(await row.evaluate(el=>el===document.activeElement));
    const unread=b.screen.getByRole('button',{name:'Kitchen Table 1 · 105 unread',exact:true});
    assert.equal(await unread.locator('strong').innerText(),'99+');
    await row.tap();
    await b.screen.locator('.social-group-log p[data-actions]').first().waitFor();
    missingGroup=true;
    await b.screen.getByRole('button',{name:'All group chats'}).tap();
    await unread.waitFor();
    assert.equal(await row.count(),0);
    assert(await b.screen.locator('.group-inbox summary').evaluate(el=>el===document.activeElement));
    assert.equal(await b.screen.locator('.social-scrollbox').evaluate(el=>el.scrollTop),0);
    return;
  }
  // A tap can resolve before the invitation response has seeded the thread.
  await b.screen.getByRole('button',{name:'Friday Pod'}).waitFor();
  const discovery=process.env.EVERCRAFT_LINK_PREVIEWS==='discovery';
  const cardURL=discovery?HOME+'#/cards/commanders':'https://scryfall.com/card/ltr/19/gandalf-the-white';
  const wrapped=discovery?cardURL:'Try this one ('+cardURL+').';
  const linkPreviews=discovery||process.env.EVERCRAFT_LINK_PREVIEWS==='1';
  const liveLinks=process.env.EVERCRAFT_LINK_REFRESH==='1';
  const pair=cardURL+' https://example.org/second';
  const liveSearch=process.env.EVERCRAFT_SEARCH_REFRESH==='1';
  if(liveSearch){
    messages[0].body='Agenda change';
    messages[1].body='Agenda draft';
  }
  const forwardPreview=process.env.EVERCRAFT_FORWARD_PREVIEW==='1';
  if(forwardPreview)messages[0].body=fullMessage;
  if(liveLinks)messages[0].body=pair;
  const manyLinks=process.env.EVERCRAFT_LINK_BATCH==='1';
  const bundle=i=>Array.from({length:16},(_,j)=>'https://example.org/game/'+(i*16+j)).join(' ');
  if(manyLinks)for(let i=0;i<4;i++)messages[i].body=bundle(i);
  const previewRequests=[];
  if(linkPreviews){
    messages[0].body=wrapped;
    if(!discovery)messages[0].author=friend;
    for(const user of [a,b]){
      user.p.on('request',request=>{
        if(request.url().split(/[?#]/)[0]===HOME||/scryfall\.com\/card|gandalf-the-white\.webp/.test(request.url()))previewRequests.push(request.url());
      });
      if(discovery)continue;
      await user.p.evaluate(async data=>{
        const cache=await caches.open('ec5-tile-art-v1');
        await cache.put(new URL('img/gandalf-the-white.webp',location.href),
          new Response(Uint8Array.from(atob(data),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/webp'}}));
      },(await fs.readFile('img/gandalf-the-white.webp')).toString('base64'));
    }
  }
  if(testPins&&process.env.EVERCRAFT_PERSONAL_PINS==='1'){
    sharedPins.set('group23',true);
    sharedPins.set('direct'+id(55),true);
  }
  await b.screen.getByRole('button',{name:'Friday Pod'}).tap();
  if(process.env.EVERCRAFT_PICKER_SEARCH==='1'){
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      const {screen}=user;
      if(user===a){
        await screen.getByRole('button',{name:'All group chats'}).tap();
        await screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(screen);
      }
      await screen.getByRole('button',{name:'Choose emoji'}).tap();
      const modal=screen.locator('.emoji-sheet[open]');
      const search=modal.getByPlaceholder('Search emojis');
      await modal.locator('.emoji-tabs button').first().waitFor();
      await search.fill('gri');
      const grid=modal.locator('.emoji-grid');
      const grinning=grid.getByRole('button',{name:'grinning face',exact:true});
      await grinning.evaluate(el=>{el.dataset.probe='first';});
      const original=await grid.locator('button').allTextContents();
      const stats=await search.evaluate(el=>{
        const grid=el.closest('dialog').querySelector('.emoji-grid');
        const observer=new MutationObserver(()=>{});
        observer.observe(grid,{childList:true});
        const start=performance.now();
        for(const value of ['grin','grinn','grinni','grinnin','grinning','grinning f','grinning face']){
          el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));
        }
        const changes=observer.takeRecords();
        observer.disconnect();
        return {insertions:changes.reduce((n,r)=>n+r.addedNodes.length,0),ms:performance.now()-start};
      });
      const retained=await grinning.getAttribute('data-probe');
      console.log(kind,'search',stats,'retained',retained);
      await capture(user,kind+'-results');
      await search.fill('gri');
      assert.deepEqual(await grid.locator('button').allTextContents(),original);
      assert.equal(await grid.locator('button[tabindex="0"]').count(),1);
      await search.fill('👍🏾');
      assert.equal(await grid.locator('button').innerText(),'👍🏾');
      await search.fill('no-such-glyph');
      assert.equal(await grid.locator('button').count(),0);
      await search.fill('grinning');
      await search.press('ArrowDown');
      assert.equal(await grid.locator('button:focus').count(),1);
      await search.fill('');
      assert.equal(await grid.locator('button[tabindex="0"]').count(),1);
      assert.equal(retained,'first');
      assert.equal(stats.insertions,0);
    }
    return;
  }
  if(process.env.EVERCRAFT_EMOJI_KEYS==='1'){
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      const {screen,p}=user;
      if(user===a){
        await screen.getByRole('button',{name:'All group chats'}).tap();
        await screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(screen);
      }
      await screen.getByRole('button',{name:'Choose emoji'}).tap();
      const picker=screen.locator('.emoji-sheet[open]');
      const search=picker.getByPlaceholder('Search emojis');
      const grid=picker.locator('.emoji-grid');
      const cells=grid.locator('button');
      await cells.first().waitFor();
      await search.focus();
      await p.keyboard.press('ArrowDown');
      const state=()=>grid.evaluate(el=>{
        const buttons=[...el.querySelectorAll('button')];
        const active=el.ownerDocument.activeElement;
        return {index:buttons.indexOf(active),stops:buttons.filter(b=>b.tabIndex===0).length,x:active.offsetLeft,y:active.offsetTop};
      });
      const first=await state();
      console.log(kind,'initial keyboard grid',first);
      await capture(user,kind+'-grid');
      assert.equal(first.index,0);assert.equal(first.stops,1);
      assert.equal(await cells.first().evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
      const run=await grid.evaluate(async el=>{
        const frames=[],step=()=>new Promise(resolve=>requestAnimationFrame(resolve));
        let last=await step();
        for(let i=0;i<24;i++){
          document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));
          const now=await step();frames.push(now-last);last=now;
        }
        const at=[...el.querySelectorAll('button')].indexOf(document.activeElement);
        frames.sort((a,b)=>a-b);
        return {at,p95:Math.round(frames[22]),max:Math.round(frames[23])};
      });
      console.log(kind,'24 keys',run);
      assert.equal(run.at,24);
      await cells.first().focus();
      await p.keyboard.press('ArrowRight');
      const next=await state();assert.equal(next.index,1);
      await p.keyboard.press('ArrowDown');
      const below=await state();assert.equal(below.x,next.x);assert(below.y>next.y);
      await p.keyboard.press('ArrowUp');assert.deepEqual(await state(),next);
      await p.keyboard.press('ArrowLeft');assert.deepEqual(await state(),first);
      await p.keyboard.press('ArrowUp');assert(await search.evaluate(el=>el===document.activeElement));
      await cells.nth(83).focus();
      await p.keyboard.press('ArrowRight');
      assert.equal((await state()).index,84);
      await capture(user,kind+'-next');
      await search.fill('rocket');
      await p.keyboard.press('ArrowDown');
      assert.equal((await state()).index,0);
      await p.keyboard.press('Enter');
      assert.equal(await screen.locator('.chat-dock textarea').inputValue(),'🚀');
    }
    return;
  }
  if(process.env.EVERCRAFT_TONE_POSITION==='1'){
    const results=[];
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      const {screen,p}=user;
      if(user===a){
        await screen.getByRole('button',{name:'All group chats'}).tap();
        await screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(screen);
      }
      await screen.getByRole('button',{name:'Choose emoji'}).tap();
      const picker=screen.locator('.emoji-sheet[open]');
      await picker.getByRole('button',{name:'People & Body',exact:true}).tap();
      const grid=picker.locator('.emoji-grid');
      await grid.evaluate(el=>el.scrollTop=el.scrollHeight);
      await grid.locator('button').nth(120).waitFor();
      const cell=grid.getByRole('button',{name:'old woman',exact:true});
      await cell.evaluate(el=>el.scrollIntoView({block:'center'}));
      const original=await cell.elementHandle();
      const before=await grid.evaluate(el=>el.scrollTop);
      assert(before>0);
      await capture(user,kind+'-before');
      const tone=picker.getByRole('button',{name:'Skin tone',exact:true});
      await tone.tap();
      await picker.getByRole('button',{name:'Medium dark skin tone',exact:true}).tap();
      await p.waitForTimeout(150);
      const after=await grid.evaluate(el=>el.scrollTop);
      const retained=await original.evaluate(el=>el.isConnected&&el.textContent==='👵🏾');
      console.log(kind,{before,after,retained});
      await capture(user,kind+'-after');
      results.push(retained&&Math.abs(after-before)<1);
      if(!retained)continue;
      assert.equal(await tone.getAttribute('aria-expanded'),'false');
      await tone.tap();
      assert.equal(await tone.getAttribute('aria-expanded'),'true');
      await p.keyboard.press('Escape');
      await picker.locator('.emoji-tones').waitFor({state:'hidden'});
      assert(await tone.evaluate(el=>document.activeElement===el));
      await cell.tap();
      const draft=screen.locator('.chat-dock textarea');
      assert.equal(await draft.inputValue(),'👵🏾');
      await screen.getByRole('button',{name:'Choose emoji'}).tap();
      await picker.locator('.emoji-all').waitFor();
      await tone.tap();
      await picker.getByRole('button',{name:'Default skin tone',exact:true}).tap();
      assert.equal(await grid.locator('button').first().textContent(),'👵🏾');
      await picker.getByPlaceholder('Search emojis').fill('🧔🏻‍♂');
      await grid.locator('button').tap();
      assert.equal(await draft.inputValue(),'👵🏾🧔🏻‍♂️');
      console.log(kind,'recent kept its tone and pasted variant inserted fully qualified');
    }
    assert(results.every(Boolean),'Changing skin tone must keep the current page and scroll position');
    return;
  }
  if(unreadSend){
    const user=b,{screen,p}=user;
    const log=screen.locator('.social-group-log');
    await log.getByText('Unread 101',{exact:true}).waitFor();
    const field=screen.getByRole('textbox',{name:'Message',exact:true});
    const send=screen.getByRole('button',{name:'Send',exact:true});
    const bodies=Array.from({length:13},(_,i)=>'Reply while reading '+(i+1));
    for(const body of bodies){
      await field.fill(body);await send.tap();
      if(await field.inputValue())break;
      await p.waitForFunction(()=>!document.querySelector('li[data-pending="pending"]'));
    }
    const sent=messages.filter(m=>m.author===friend).map(m=>m.body).reverse();
    const pending=await log.locator('li[data-pending]').count();
    console.log('unread page',{sent:sent.length,pending,marked,top:await log.evaluate(el=>el.scrollTop)});
    await capture(user,'after-send');
    assert.deepEqual(sent,bodies);
    assert.equal(pending,0);
    assert.equal(marked,0);
    assert.equal(await log.evaluate(el=>el.scrollTop),0);
    const next=screen.getByRole('button',{name:'Continue reading'});
    for(let i=0;i<200&&!await next.isVisible();i++){
      await log.evaluate(el=>{el.scrollTop+=35;el.dispatchEvent(new Event('wheel'));});
    }
    await next.tap();
    await log.getByText(bodies.at(-1),{exact:true}).waitFor();
    for(const body of bodies)assert.equal(await log.getByText(body,{exact:true}).count(),1);
    assert(marked<181);
    await log.evaluate(el=>el.scrollTop=el.scrollHeight);
    await capture(user,'latest');
    console.log('All 13 shown once after continuing, cursor',marked);
    return;
  }
  if(process.env.EVERCRAFT_QUEUE_REJOIN==='1'){
    const online=value=>b.p.evaluate(on=>{
      Object.defineProperty(navigator,'onLine',{configurable:true,value:on});
      window.dispatchEvent(new Event(on?'online':'offline'));
    },value);
    const field=b.screen.getByRole('textbox',{name:'Message',exact:true});
    const send=async body=>{
      await field.fill(body);
      await b.screen.getByRole('button',{name:'Send',exact:true}).tap();
    };
    await field.waitFor();
    await online(false);
    await send('Prior membership');
    await field.fill('Unsent private draft');
    await b.screen.getByRole('button',{name:'All group chats'}).tap();
    await b.screen.getByRole('button',{name:'Friday Pod'}).tap();
    await field.waitFor();
    assert.equal(await field.inputValue(),'Unsent private draft');
    await b.screen.getByText('Waiting for connection',{exact:true}).waitFor({timeout:2500});
    await capture(b,'queued');
    assert(!messages.some(m=>m.body==='Prior membership'));
    active=false;
    await b.screen.locator('.chat-title').tap();
    await b.screen.getByRole('button',{name:'Accept invitation'}).tap();
    await b.screen.getByRole('button',{name:'Friday Pod'}).tap();
    await field.waitFor();
    await capture(b,'rejoined');
    assert.deepEqual([await field.inputValue(),await b.screen.locator('li[data-pending]').count()],['',0]);
    await send('New membership one');
    await send('New membership two');
    await b.screen.getByText('Waiting for connection',{exact:true}).first().waitFor({timeout:2000});
    await capture(b,'waiting');
    const start=Date.now();
    await online(true);
    await b.p.waitForFunction(()=>!document.querySelector('li[data-pending]'),null,{timeout:5000});
    console.log('Reconnect through both acknowledgements (ms)',Date.now()-start);
    assert.deepEqual(messages.filter(m=>m.author===friend).map(m=>m.body),['New membership two','New membership one']);
    await capture(b,'sent');
    return;
  }
  if(pinPaging){
    assert(testPins);
    const results=[];
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      const {screen,p}=user;
      if(user===a){
        await screen.getByRole('button',{name:'All group chats'}).tap();
        await screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(screen);
      }
      await screen.locator('.hub-banner').tap();
      const panel=screen.locator('.hub-shared');
      const entries=panel.locator('.hub-result');
      const more=panel.getByRole('button',{name:'More pins'});
      await more.waitFor();
      assert.equal(await entries.count(),40);
      if(unstablePins){
        await more.tap();
        await panel.getByRole('button',{name:'Retry shared pins'}).waitFor();
        assert.equal(await entries.count(),0);
        assert.equal(unstableReads.get(kind),2);
        await capture(user,kind+'-unavailable');
        console.log(kind,'inconsistent history cleared after one retry');
        continue;
      }
      const original=await entries.nth(1).elementHandle();
      for(const [start,end] of [[40,80],[80,pinDrift?91:92]]){
        await more.scrollIntoViewIfNeeded();
        if(start===40)await more.tap();
        else{await more.focus();await p.keyboard.press('Enter');}
        await entries.nth(end-1).waitFor();
        await capture(user,kind+'-'+end);
        const position=pinDrift&&start===40?39:start;
        const state=await entries.nth(position).evaluate(el=>{
          const box=el.getBoundingClientRect();
          const head=el.closest('dialog').querySelector('.hub-head').getBoundingClientRect();
          return {focused:document.activeElement===el,visible:box.top>=head.bottom-1&&box.bottom<=innerHeight+1};
        });
        console.log(kind,start,state,await entries.first().locator('.hub-label').innerText());
        const labels=await entries.locator('.hub-label').allTextContents();
        assert.deepEqual(labels,Array.from({length:end},(_,i)=>'Pinned '+((pinDrift?90:91)-i)));
        results.push(state);
        assert.equal(await entries.count(),end);
        assert(await original.evaluate(el=>el.isConnected));
      }
      assert.equal(await more.isVisible(),false);
    }
    assert(results.every(r=>r.focused&&r.visible),'More pins should continue at the first newly loaded preview');
    return;
  }
  if(process.env.EVERCRAFT_DEEP_PIN==='1'){
    assert(testPins);
    for(const [user,kind,target,label] of [[b,'group','23','Earlier message 23'],[a,'direct',id(55),'Existing private DM']]){
      sharedPins.set(kind+target,true);
      if(kind==='direct'){
        await a.screen.getByRole('button',{name:'All group chats'}).tap();
        await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(a.screen);
      }
      await user.screen.locator('.hub-banner').waitFor({timeout:16000});
      const original=user.screen.getByText(label,{exact:true}).first();
      const action=user.screen.locator('.chat-actions[open] .hub-share-pin');
      await hold(user,original);
      await user.screen.getByRole('button',{name:'Unpin for everyone',exact:true}).waitFor({timeout:5000});
      const apply=async pinned=>{
        const reply=user.p.waitForResponse(r=>{
          const req=r.request();
          if(req.method()!=='POST'||!r.url().endsWith('/social/action'))return false;
          const body=req.postDataJSON();
          return body.action==='pins.set'&&body.target===target&&body.pinned===pinned;
        },{timeout:5000});
        await action.tap();
        assert.equal((await reply).status(),200);
        assert.equal(sharedPins.has(kind+target),pinned);
      };
      await capture(user,kind+'-older-pin');
      assert.equal(await action.innerText(),'Unpin for everyone');
      await apply(false);
      await hold(user,original);
      await user.screen.getByRole('button',{name:'Pin for everyone',exact:true}).waitFor();
      await capture(user,kind+'-after-unpin');
      await apply(true);
      console.log(kind,'older pin unpinned and pinned from message actions');
    }
    return;
  }
  if(process.env.EVERCRAFT_PIN_HISTORY==='1'){
    assert(testPins);
    async function checkHistory(user,kind,existing,newer,label){
      const {screen,p}=user;
      const banner=screen.locator('.hub-banner');
      await banner.waitFor({timeout:14000});
      await capture(user,kind+'-banner');
      await banner.tap();
      const panel=screen.locator('.hub-shared');
      const entry=panel.locator('.hub-result').filter({hasText:label});
      await entry.waitFor();
      await entry.focus();
      const original=await entry.elementHandle();
      await capture(user,kind+'-before');
      sharedPins.set(kind+newer,true);
      await panel.locator('.hub-result').nth(1).waitFor({timeout:15000});
      const retained=await original.evaluate(el=>el.isConnected&&document.activeElement===el);
      assert(await panel.locator('.hub-pin').first().evaluate(row=>row.scrollWidth<=row.clientWidth+1&&
        [...row.querySelectorAll('button')].every(b=>b.clientHeight>=44)),'Pin controls fit with full tap targets');
      await capture(user,kind+'-after');
      sharedPins.delete(kind+newer);
      await panel.locator('.hub-result').nth(1).waitFor({state:'detached',timeout:15000});
      const preserved=await original.evaluate(el=>el.isConnected&&document.activeElement===el);
      await entry.tap();
      await screen.locator('.conversation-info[open]').waitFor({state:'detached'});
      await screen.getByText(label,{exact:true}).first().waitFor();
      sharedPins.delete(kind+existing);
      await banner.waitFor({state:'hidden',timeout:15000});
      assert.equal(await original.evaluate(el=>el.isConnected),false,'Removed pin left the history');
      console.log(kind,'focus after pin and unpin',retained,preserved);
      return retained&&preserved;
    }
    sharedPins.set('group23',true);
    const groupPass=await checkHistory(b,'group','23','24','Earlier message 23');
    dmRows.unshift({...dmRows[0],id:id(410),body:'Share the new deck list before Friday so everyone can double check the changes.',sent_at:'2026-12-07T04:10:00.000Z'});
    sharedPins.set('direct'+id(55),true);
    await a.screen.getByRole('button',{name:'All group chats'}).tap();
    await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
    await openDm(a.screen);
    const directPass=await checkHistory(a,'direct',id(55),id(410),'Existing private DM');
    assert(groupPass&&directPass,'pin history must retain focus across synchronized changes');
    return;
  }
  async function repeatSwipe(user,groupChat,source){
    const {screen}=user;
    // Repeat a partial swipe before its return settles. Hold the first
    // animation at a known frame so both engines see the same interruption.
    const {mouse}=user.p;
    const box=await source.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    const displacement=()=>source.evaluate(el=>new DOMMatrix(getComputedStyle(el.closest('[data-actions]')).transform).e);
    await source.evaluate(el=>{
      const button=el.closest('[data-actions]');
      window.addEventListener('pointerup',()=>{
        const [motion]=button.getAnimations();
        motion.pause();
        motion.currentTime=12;
      },{once:true});
    });
    await mouse.move(x,y);
    await mouse.down();
    await mouse.move(x+45,y);
    await mouse.up();
    const returning=await displacement();
    await mouse.move(x+returning,y);
    await mouse.down();
    const pressed=await displacement();
    await mouse.move(x+returning+30,y);
    const grabbed=await displacement();
    await capture(user,groupChat?'group-regrab':'direct-regrab');
    await mouse.up();
    await user.p.waitForFunction(()=>!document.querySelector('[data-reply-drag]')&&
      [...document.querySelectorAll('[data-actions]')].every(node=>!node.getAnimations().length),null,{timeout:2000});
    const resting=await displacement();
    assert.equal(await screen.locator('.chat-reply').isVisible(),false,'two short drags cannot send a reply to the composer');
    const repeat={returning,pressed,grabbed,resting};
    console.log('Interrupted return',groupChat?'group':'direct',repeat);
    return repeat;
  }
  if(process.env.EVERCRAFT_REGRAB==='1'){
    const layers=await b.screen.evaluate(screen=>{
      const drawer=document.querySelector('.drawer[data-shell-overlay]');
      const dock=document.querySelector('#dock .cap-in');
      const filters=()=>[getComputedStyle(drawer,'::before'),getComputedStyle(dock),getComputedStyle(dock,'::before')].map(style=>
        style.backdropFilter||style.webkitBackdropFilter||'none');
      const covered=filters();
      screen.dataset.socialExitMotion='';
      const exiting=filters();
      delete screen.dataset.socialExitMotion;
      return {covered,exiting,resumed:filters()};
    });
    console.log('Background filters',layers);
    assert.deepEqual(layers.covered,['none','none','none']);
    assert.deepEqual(layers.resumed,layers.covered);
    async function regrab(user,groupChat){
      const {screen}=user;
      const source=screen.getByText(groupChat?'Earlier message 24':'Round 22 — Still meeting before the first game?',{exact:true});
      await source.scrollIntoViewIfNeeded();
      await user.p.waitForTimeout(350);
      const repeat=await repeatSwipe(user,groupChat,source);
      assert(repeat.returning>15&&Math.abs(repeat.pressed-repeat.returning)<1,'pressing a returning bubble must not snap it to rest');
      assert(repeat.grabbed>repeat.pressed&&repeat.grabbed<=repeat.pressed+31);
      assert.equal(repeat.resting,0);
    }
    await regrab(b,true);
    for(let i=0;i<23;i++)dmRows.unshift({...dmRows.at(-1),id:id(600+i),sent_at:new Date(Date.parse(dmRows[0].sent_at)+10000).toISOString(),body:'Round '+i+' — Still meeting before the first game?'});
    await a.screen.getByRole('button',{name:'All group chats'}).tap();
    await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
    await openDm(a.screen);
    await regrab(a,false);
    return;
  }
  if(process.env.EVERCRAFT_VIEWER_RETURN==='1'){
    dmRows.unshift({id:id(57),sender:friend,body:'Fixture GIF',has_attachment:true,sent_at:'2026-12-07T04:00:57.000Z'});
    const {p,screen}=a;
    await screen.getByRole('button',{name:'All group chats'}).tap();
    await screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
    await openDm(screen);
    const media=screen.getByAltText('Message attachment');
    const full=screen.locator('.chat-viewer[open] img:not(.chat-adjacent)');
    const settle=()=>full.evaluate(el=>Promise.allSettled(el.closest('dialog').getAnimations({subtree:true}).map(a=>a.finished)));
    const open=async()=>{await media.tap();await full.waitFor();await settle();};
    await p.emulateMedia({reducedMotion:'no-preference'});
    await open();
    const drag=async dy=>{
      const rect=await full.boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
      await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+dy,{steps:5});
    };
    await drag(115);
    await capture(a,'tracking');
    const suspended=await full.evaluate(el=>{
      window.dispatchEvent(new Event('pagehide'));
      return getComputedStyle(el).transform;
    });
    await capture(a,'suspended');
    await p.mouse.up();await p.waitForTimeout(300);
    const remained=await full.isVisible();
    if(!remained)await open();
    await drag(-115);await p.mouse.up();await p.waitForTimeout(300);
    const upward=await full.isVisible();
    if(!upward)await open();
    const target=await media.boundingBox();
    await drag(115);
    await full.evaluate(el=>el.addEventListener('pointerup',()=>{
      const exit=el.getAnimations().find(a=>a.effect.getTiming().fill==='forwards');
      if(!exit)return;
      const last=exit.effect.getKeyframes().at(-1);
      const m=new DOMMatrix(last.transform);
      window.returnPoint=[innerWidth/2+m.e,innerHeight/2+m.f];
    },{once:true}));
    await p.mouse.up();await full.waitFor({state:'hidden'});
    const point=await p.evaluate(()=>window.returnPoint);
    const drift=point&&Math.hypot(point[0]-target.x-target.width/2,point[1]-target.y-target.height/2);
    console.log('Viewer return',{suspended,remained,upward,drift});
    assert.equal(suspended,'none');
    assert(remained&&upward);
    assert(drift<2);
    return;
  }
  if(process.env.EVERCRAFT_REPLY_RESIZE==='1'){
    async function keyboardDuringSwipe(user,group){
      const {p,screen}=user,mouse=p.mouse;
      const view=screen.locator(group?'.social-group-log':'.social-scrollbox');
      const draft=screen.locator('.chat-dock textarea');
      const source=screen.getByText(group?'Earlier message 24':'Round 22 — Still meeting before the first game?',{exact:true});
      await source.waitFor();
      const gap=()=>view.evaluate(log=>Math.round(log.scrollHeight-log.clientHeight-log.scrollTop));
      const resize=async delta=>p.evaluate(async delta=>{
        const v=visualViewport;
        if(delta)Object.defineProperty(v,'height',{configurable:true,value:innerHeight-delta});
        else delete v.height;
        v.dispatchEvent(new Event('resize'));
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      },delta);
      await draft.fill('Keyboard draft');
      await view.evaluate(log=>log.scrollTop=log.scrollHeight);
      await p.waitForTimeout(400);
      for(const opening of [true,false])for(const distance of [33,68]){
        const label=(group?'group':'direct')+(opening?'-open':'-close');
        if(!opening)await resize(226);
        const before=await gap();
        const box=await source.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
        await mouse.move(x,y);await mouse.down();await mouse.move(x+distance,y,{steps:3});
        await resize(108);await resize(opening?226:0);
        const during=await gap();
        const active=await screen.locator('[data-swipe],[data-reply-drag]').count();
        await capture(user,label+'-drag-'+distance);
        await mouse.up();
        await p.waitForTimeout(360);
        await capture(user,label+'-release-'+distance);
        const after=await gap();
        console.log(label,'keyboard drag',JSON.stringify({distance,before,during,after,active}));
        assert.equal(await draft.inputValue(),'Keyboard draft');
        assert.equal(await screen.locator('.chat-actions[open]').count(),0);
        assert.equal(await screen.locator('.chat-reply:visible').count(),distance>52?1:0);
        await resize(0);
        assert.equal(active,1);
        assert([before,during,after].every(n=>Math.abs(n)<=1),'changing keyboard retains the latest message');
        if(distance>52)await screen.getByRole('button',{name:'Cancel reply',exact:true}).tap();
        await p.waitForTimeout(300);
      }
    }
    await keyboardDuringSwipe(b,true);
    for(let i=0;i<23;i++)dmRows.unshift({...dmRows.at(-1),id:id(600+i),sent_at:new Date(Date.parse(dmRows[0].sent_at)+10000).toISOString(),body:'Round '+i+' — Still meeting before the first game?'});
    await a.screen.getByRole('button',{name:'All group chats'}).tap();
    await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
    await openDm(a.screen);
    await keyboardDuringSwipe(a,false);
    return;
  }
  if(process.env.EVERCRAFT_REPLY_PACING==='1'){
    const row=b.screen.locator('.social-group-log p[data-actions]').filter({hasText:/^Earlier message 24$/});
    await row.waitFor();
    await b.p.waitForTimeout(700);
    const list=b.screen.locator('.social-group-log ol');
    const layer=()=>list.evaluate(el=>[el.offsetWidth,el.offsetHeight,devicePixelRatio,getComputedStyle(el).willChange]);
    console.log('Group surface',await layer());
    for(let i=0;i<6;i++){
      await swipe(b,row);
      await b.screen.getByRole('button',{name:'Cancel reply',exact:true}).tap();
      await b.screen.locator('.chat-reply').waitFor({state:'hidden'});
      await b.p.waitForTimeout(220);
    }
    // Enlarged system text must not clip the second line or separate the
    // moving timeline from the preview. Freeze the actual animations.
    await b.p.evaluate(()=>{document.documentElement.style.fontSize='22px';});
    await b.p.waitForTimeout(350);
    await hold(b,row);
    const large=await b.screen.getByRole('button',{name:'Reply',exact:true}).evaluate(button=>{
      const slot=document.querySelector('.reply-slot'),form=slot.nextElementSibling;
      const rows=document.querySelector('.social-group-log ol');
      const bottom=rows.lastElementChild.getBoundingClientRect().bottom,top=form.getBoundingClientRect().top;
      button.click();
      for(const part of [slot,rows])for(const animation of part.getAnimations()){
        animation.pause();animation.currentTime=65;
      }
      const source=slot.querySelector('.reply-source');
      return {drift:form.getBoundingClientRect().top-top,travel:bottom-rows.lastElementChild.getBoundingClientRect().bottom,
        visible:top-slot.getBoundingClientRect().top,overflow:source.scrollHeight-source.clientHeight};
    });
    console.log('Large type reply',large);
    await capture(b,'large-preview');
    await b.screen.getByRole('button',{name:'Cancel reply',exact:true}).tap();
    await b.screen.locator('.chat-reply').waitFor({state:'hidden',timeout:1500});
    await b.p.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
    assert(large.visible>0&&Math.abs(large.travel-large.visible)<1&&Math.abs(large.drift)<1);
    assert(large.overflow<=1,'both reply lines fit at enlarged text sizes');
    await b.p.emulateMedia({reducedMotion:'reduce'});
    await b.p.waitForFunction(()=>getComputedStyle(document.querySelector('.social-group-log ol')).willChange==='auto');
    await list.evaluate(el=>el.style.minHeight='6000px');
    await b.p.emulateMedia({reducedMotion:'no-preference'});
    await b.p.waitForTimeout(250);
    assert.equal((await layer())[3],'auto','never preallocate a tall history');
    console.log('Large surface',await layer());
    await list.evaluate(el=>el.style.removeProperty('min-height'));
    await b.p.waitForFunction(()=>getComputedStyle(document.querySelector('.social-group-log ol')).willChange==='transform');
    const original=await list.elementHandle();
    await b.screen.getByRole('button',{name:'All group chats'}).tap();
    await list.waitFor({state:'detached'});
    assert.equal(await original.evaluate(el=>el.style.willChange),'','cleanup on conversation exit');
    return;
  }
  if(panCheck){
    async function checkPan(user,groupChat){
      const {screen}=user;
      const view=screen.locator(groupChat?'.social-group-log':'.social-scrollbox');
      const source=screen.getByText(groupChat?'Earlier message 24':'Round 22 — Still meeting before the first game?',{exact:true});
      await source.waitFor();
      await screen.locator('.chat-dock textarea').fill('Keep this draft');
      await view.evaluate(log=>{
        window.replyHandoff=null;
        window.addEventListener('pointerup',()=>{
          const slot=log.closest('dialog').querySelector('.reply-slot');
          const [animation]=slot.getAnimations();
          animation.addEventListener('finish',()=>{
            window.replyHandoff={
              remaining:log.scrollHeight-log.scrollTop-log.clientHeight,
              margin:slot.style.marginTop
            };
          },{once:true});
        },{once:true});
      });
      await swipe(user,source);
      const handoff=await user.p.evaluate(()=>window.replyHandoff);
      console.log('Reply handoff',groupChat?'group':'direct',handoff);
      assert(handoff&&!handoff.margin&&Math.abs(handoff.remaining)<=1);
      const state=await view.evaluate((log,blank)=>{
        const input=log.closest('dialog').querySelector('.chat-dock textarea');
        const start=blank?log:log.querySelector('li:last-child [data-actions]');
        const point=(identifier,clientY,clientX=120)=>({identifier,clientX,clientY});
        const touch=(type,...touches)=>start.dispatchEvent(Object.assign(new Event('touch'+type,{bubbles:true}),{touches}));
        const sample=()=>[document.activeElement===input,visualViewport.offsetTop,log.scrollTop];
        const a=point(1,150),b=point(2,320);
        const samples=[sample()];
        touch('start',a);touch('start',a,b);touch('end',b);touch('move',point(2,321));touch('end');
        samples.push(sample());
        input.focus({preventScroll:true});
        touch('start',a);touch('move',point(1,165,202));touch('end');
        samples.push(sample());
        touch('start',a);touch('move',point(1,162));samples.push(sample());
        touch('move',point(1,210));touch('end');samples.push(sample());
        return {samples,range:log.scrollHeight-log.clientHeight};
      },groupChat);
      console.log('Pan',groupChat?'group':'direct',JSON.stringify(state));
      await capture(user,groupChat?'short':'long');
      assert.equal(await screen.locator('.chat-dock textarea').inputValue(),'Keep this draft');
      assert(await screen.locator('.chat-reply strong').isVisible());
      assert.equal(state.range===0,groupChat);
      const draft=screen.locator('.chat-dock textarea');
      const clear=screen.getByRole('button',{name:'Cancel reply',exact:true});
      const focused=()=>draft.evaluate(el=>el===document.activeElement);
      const hidden=()=>screen.locator('.chat-reply').waitFor({state:'hidden',timeout:1800});
      const focus=[];
      // The last vertical pan dismissed the keyboard. A tap on Cancel
      // must not undo that decision, even briefly during the exit.
      await draft.evaluate(el=>{
        window.replyFocusEvents=0;
        el.addEventListener('focus',()=>window.replyFocusEvents++,{once:true});
      });
      await clear.tap();
      await hidden();
      focus.push(await focused());
      const reopened=await user.p.evaluate(()=>window.replyFocusEvents);
      await capture(user,groupChat?'group-dismissed':'direct-dismissed');
      await swipe(user,source);
      await clear.tap();
      await hidden();
      focus.push(await focused());
      await swipe(user,source);
      await clear.focus();
      await user.p.keyboard.press('Enter');
      await hidden();
      focus.push(await focused());
      console.log('Cancel focus',groupChat?'group':'direct',{focus,reopened});
      assert.equal(await draft.inputValue(),'Keep this draft');
      const repeat=await repeatSwipe(user,groupChat,source);
      // Reverse a dismissal after its fade, before the slot has collapsed.
      const message=await source.elementHandle();
      await swipe(user,source);
      const reversal=await message.evaluate(el=>{
        const slot=document.querySelector('.reply-slot');
        const rows=el.closest('.social-thread')||el.closest('ol');
        const freeze=time=>{
          for(const part of [slot,rows])for(const animation of part.getAnimations()){
            animation.pause();animation.currentTime=time;
          }
          return [Number(getComputedStyle(slot).opacity),slot.getBoundingClientRect().top];
        };
        slot.querySelector('[aria-label="Cancel reply"]').click();
        const before=freeze(69);
        el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
        const reply=[...document.querySelectorAll('.chat-actions[open] button')].find(b=>b.textContent==='Reply');
        reply.click();
        const after=freeze(0);
        return {before,after};
      });
      console.log('Reversal',groupChat?'group':'direct',JSON.stringify(reversal));
      await capture(user,groupChat?'group-reversal':'direct-reversal');
      await message.evaluate(async el=>{
        const slot=document.querySelector('.reply-slot');
        for(const part of [slot,el.closest('.social-thread')||el.closest('ol')]){
          for(const animation of part.getAnimations())animation.play();
        }
        await Promise.all(slot.getAnimations().map(animation=>animation.finished));
      });
      assert.equal(await screen.locator('.reply-slot').evaluate(el=>getComputedStyle(el).opacity),'1');
      await clear.evaluate(el=>el.click());
      await hidden();
      assert.equal(await draft.inputValue(),'Keep this draft');
      return {samples:state.samples,focus,reopened,repeat,reversal};
    }
    const short=await checkPan(b,true);
    for(let i=0;i<23;i++)dmRows.unshift({...dmRows.at(-1),id:id(600+i),sent_at:new Date(Date.parse(dmRows[0].sent_at)+10000).toISOString(),body:'Round '+i+' — Still meeting before the first game?'});
    await a.screen.getByRole('button',{name:'All group chats'}).tap();
    await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
    await openDm(a.screen);
    const long=await checkPan(a,false);
    for(const {samples,focus,reopened,repeat,reversal} of [short,long]){
      const {before,after}=reversal;
      assert(Math.abs(before[0]-after[0])<.02,'reopening a closing preview must not flash');
      assert(Math.abs(before[1]-after[1])<1,'reopening a closing preview must not jump');
      assert(repeat.returning>15&&Math.abs(repeat.pressed-repeat.returning)<1,'pressing a returning bubble must not snap it to rest');
      assert(repeat.grabbed>repeat.pressed&&repeat.grabbed<=repeat.pressed+31);
      assert.equal(repeat.resting,0);
      assert.equal(reopened,0,'cancelling a reply must not reopen a dismissed keyboard');
      assert.deepEqual(focus,[false,true,true]);
      assert.deepEqual(samples.map(s=>s[0]),[true,true,true,true,false]);
      assert(samples.every(s=>s[1]===samples[0][1]&&s[2]===samples[0][2]));
    }
    return;
  }
  const sampleFrames=p=>p.evaluate(()=>{
    const gaps=[];
    let last,frame;
    function sample(t){
      if(last!==undefined)gaps.push(t-last);
      last=t;frame=requestAnimationFrame(sample);
    }
    frame=requestAnimationFrame(sample);
    window.finishFrameSample=()=>{
      cancelAnimationFrame(frame);gaps.sort((a,b)=>a-b);
      return {frames:gaps.length,p95Ms:Math.round(gaps[Math.floor(gaps.length*.95)]),maxMs:Math.round(gaps.at(-1))};
    };
  });
  if(slowRead){
    const {screen,p}=b;
    const log=screen.locator('.social-group-log');
    const next=screen.getByRole('button',{name:'Continue reading'});
    await log.getByText('Unread 101',{exact:true}).waitFor();
    await sampleFrames(p);
    const isMark=req=>req.method()==='POST'&&req.postDataJSON()?.action==='group.mark';
    const initial=p.waitForRequest(isMark);
    await log.evaluate(el=>el.dispatchEvent(new Event('wheel')));
    const first=(await initial).postDataJSON().seq;
    assert(first>=101&&first<179);
    for(let i=0;i<150&&!await next.isVisible();i++){
      await log.evaluate(el=>{el.scrollTop+=32;el.dispatchEvent(new Event('wheel'));});
    }
    await capture(b,'first-page');
    await next.tap();
    await log.getByText('Unread 181',{exact:true}).waitFor();
    if(slowRead==='covered'){
      await screen.getByRole('button',{name:'Choose emoji'}).tap();
      await screen.locator('.emoji-sheet[open]').waitFor();
    }
    assert.deepEqual(confirmedMarks,[first]);
    const settled=p.waitForResponse(res=>isMark(res.request())&&res.request().postDataJSON().seq===first);
    releaseMark();await settled;
    if(slowRead==='covered'){
      await capture(b,'covered');
      assert.deepEqual(confirmedMarks,[first]);
      await p.keyboard.press('Escape');
      await screen.locator('.emoji-sheet[open]').waitFor({state:'detached'});
    }
    for(let i=0;i<25&&marked!==179;i++)await p.waitForTimeout(40);
    await capture(b,'second-page');
    console.log(slowRead,'read sequence',confirmedMarks,'top',await log.evaluate(el=>el.scrollTop),await p.evaluate(()=>window.finishFrameSample()));
    assert.deepEqual(confirmedMarks,[first,179]);
    assert.equal(marked,179);
    assert.equal(await log.evaluate(el=>el.scrollTop),0);
    return;
  }
  if(coveredRead){
    assert(testVotes);
    const results=[];
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      const {p,screen}=user;
      const groupChat=kind==='group';
      const log=screen.locator(groupChat?'.social-group-log':'.social-thread');
      if(groupChat){
        await log.getByText('Earlier message 24',{exact:true}).waitFor();
        await log.evaluate(el=>el.dispatchEvent(new Event('wheel')));
      }else{
        await screen.getByRole('button',{name:'All group chats'}).tap();
        await screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(screen);
      }
      const foreground=()=>p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      for(const [i,button] of ['Choose emoji','View reactions'].entries()){
        await sampleFrames(p);
        await screen.getByRole('button',{name:button,exact:true}).tap({timeout:17000});
        const modal=screen.locator(i?'.reaction-list[open]':'.emoji-sheet[open]');
        await modal.waitFor();
        const body=kind+' behind '+button;
        const key=groupChat?25+i:id(480+i);
        const sent_at='2026-12-07T04:15:0'+i+'.000Z';
        if(groupChat)messages.unshift({seq:key,author:owner,body,sent_at});
        else dmRows.unshift({id:key,sender:friend,body,sent_at});
        await foreground();
        await log.getByText(body,{exact:true}).waitFor({state:'attached',timeout:17000});
        await foreground();
        await capture(user,kind+'-covered-'+i);
        assert(await modal.isVisible());
        await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
        const count=()=>seenWhileCovered.filter(v=>v===key).length;
        const during=count();
        await p.keyboard.press('Escape');
        await modal.waitFor({state:'detached'});
        for(let n=0;n<30&&!count();n++)await p.waitForTimeout(50);
        results.push({kind,button,during,after:count(),...await p.evaluate(()=>window.finishFrameSample())});
        await capture(user,kind+'-returned-'+i);
      }
    }
    console.log('Receipt counts',JSON.stringify(results));
    assert(results.every(({during,after})=>during===0&&after===1));
    return;
  }
  if(queuedRead){
    const view=b.screen.locator('.social-group-log');
    const last=view.getByText('Earlier message 24',{exact:true});
    await last.waitFor();
    await b.screen.getByRole('textbox',{name:'Message',exact:true}).fill('See you Friday.');
    await b.screen.getByRole('button',{name:'Send',exact:true}).tap();
    await b.screen.getByRole('button',{name:'Retry',exact:true}).waitFor();
    await capture(b,'pending');
    assert.deepEqual(confirmedMarks,[],'no read cursor before interacting with the log');
    await last.tap();
    for(let i=0;i<20&&!confirmedMarks.length;i++)await b.p.waitForTimeout(50);
    await last.tap();
    await b.p.waitForTimeout(200);
    console.log('Confirmed group positions',confirmedMarks);
    assert.deepEqual(confirmedMarks,[24],'pending message cannot replace the last confirmed sequence');
    return;
  }
  if(rotation){
    const groups=await rotateHistory(b,true);
    for(let i=0;i<23;i++)dmRows.unshift({...dmRows.at(-1),id:id(600+i),sent_at:new Date(Date.parse(dmRows[0].sent_at)+10000).toISOString(),body:messages[i].body});
    await a.screen.getByRole('button',{name:'All group chats'}).tap();
    await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
    await openDm(a.screen);
    const direct=await rotateHistory(a,false);
    if(process.env.EVERCRAFT_RESUME==='1'){
      for(const samples of [groups,direct]){
        assert.equal(samples[3].hidden,false);
        assert.equal(samples[4].hidden,true);
        assert(samples.slice(3).every(s=>!s.inert&&!s.reserved));
      }
      assert([...groups,...direct].every(s=>!s.active&&!s.shift&&Math.abs(s.drift)<=1),'suspended gestures must reset before foreground');
      return;
    }
    for(const samples of [groups,direct]){
      assert(samples.every(s=>s.overflow<=1));
      assert(samples.slice(0,3).every(s=>Math.abs(s.remaining)<=1));
      assert(samples.every(s=>Math.abs(s.header)<=1&&Math.abs(s.dockGap)<=1),'outer shell moved');
      assert(samples.slice(3,6).every(s=>Math.abs(s.offset)<=2));
      const fraction=samples[6].offset/samples[6].rowHeight;
      assert(samples.slice(7).every(s=>Math.abs(s.offset-fraction*s.rowHeight)<=2));
    }
    return;
  }
  async function checkGrowth(field){
    const original=await field.inputValue();
    await field.fill('one\ntwo\nthree\nfour\nfive\nsix');
    await field.evaluate(el=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    assert(await field.evaluate(el=>el.clientHeight>80&&el.clientHeight<=112&&el.scrollHeight>el.clientHeight));
    await field.fill(original);
    await field.evaluate(el=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    assert(await field.evaluate(el=>el.clientHeight<=46));
  }
  const details=user=>user.screen.locator('.chat-title').tap();
  const hub=(user,name)=>user.screen.locator('.conversation-info[open]').getByRole('button',{name,exact:true}).tap();
  const done=async user=>{
    if(await user.screen.getByRole('button',{name:'Back to details'}).isVisible())await hub(user,'Back to details');
    await hub(user,'Done');
  };
  if(denyDm){
    dmRows.find(row=>row.id===id(55)).read_at=null;
    const counts=[];
    for(const [user,operation] of [[a,'messages.read'],[b,'messages.send']]){
      const {screen,p}=user;
      await screen.getByRole('button',{name:'All group chats'}).tap();
      await screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
      let deny;
      dmDenials.set(operation,new Promise(resolve=>{deny=resolve;}));
      const matches=req=>req.method()==='POST'&&req.postDataJSON()?.action===operation;
      await sampleFrames(p);
      const pending=p.waitForRequest(matches);
      await openDm(screen);
      const field=screen.getByRole('textbox',{name:'Message',exact:true});
      if(operation==='messages.send'){
        await field.fill('Will not be delivered');
        await screen.getByRole('button',{name:'Send',exact:true}).tap();
      }
      await pending;
      await field.fill('Keep this draft private');
      await details(user);await hub(user,'Search');
      await screen.locator('input.hub-search').fill('Existing private DM');
      await screen.locator('.hub-matches mark').first().waitFor();
      await capture(user,operation+'-looking');
      const response=p.waitForResponse(r=>matches(r.request())&&r.status()===404);
      deny();await response;
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      await capture(user,operation+'-denied');
      counts.push(await screen.locator('.social-thread,.conversation-info,.chat-dock').count());
      console.log(operation,await p.evaluate(()=>window.finishFrameSample()));
      dmDenials.delete(operation);
    }
    console.log('DM surfaces retained after read and send denial',counts);
    assert.deepEqual(counts,[0,0]);
    for(const {screen} of [a,b])await screen.getByText('This conversation isn’t available.',{exact:true}).waitFor();
    return;
  }
  if(revokeMark){
    const {p,screen}=b;
    const log=screen.locator('.social-group-log');
    const draft=screen.getByRole('textbox',{name:'Message',exact:true});
    await log.getByText('Unread 101',{exact:true}).waitFor();
    await sampleFrames(p);
    await draft.fill('Never replay after removal');
    const action=(req,key)=>req.method()==='POST'&&req.postDataJSON()?.action===key;
    const mark=p.waitForRequest(req=>action(req,'group.mark'));
    await log.evaluate(el=>el.dispatchEvent(new Event('wheel')));
    await mark;
    await details(b);await hub(b,'Search');
    await screen.locator('input.hub-search').fill('Unread 229');
    await hub(b,'Newer');
    const lookup=p.waitForRequest(req=>action(req,'group.read')&&req.postDataJSON().from===229);
    await screen.locator('.hub-matches .hub-result').tap();
    await lookup;
    await capture(b,'looking');
    const denied=p.waitForResponse(res=>action(res.request(),'group.mark')&&res.status()===404);
    active=false;denyMark();await denied;
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    await capture(b,'denied');
    const retained=await screen.locator('.conversation-info,.social-group-log,.chat-group-compose').count();
    finishJump();
    console.log('Retained thread surfaces after denial',retained,await p.evaluate(()=>window.finishFrameSample()));
    assert.equal(retained,0);
    await screen.getByText('This group is no longer available.',{exact:true}).waitFor();
    await screen.getByRole('button',{name:'Accept invitation'}).tap();
    await screen.getByRole('button',{name:'Friday Pod'}).tap();
    await draft.waitFor();
    assert.equal(await draft.inputValue(),'');
    assert.equal(await log.getByText('Unread 229',{exact:true}).count(),0);
    await capture(b,'rejoined');
    return;
  }
  if(sendJump){
    const {p,screen}=b;
    const log=screen.locator('.social-group-log');
    await log.getByText('Unread 229',{exact:true}).waitFor();
    const body='Reply before jumping';
    await screen.getByRole('textbox',{name:'Message',exact:true}).fill(body);
    await screen.getByRole('button',{name:'Send',exact:true}).tap();
    await log.locator('li[data-pending="pending"]').waitFor();
    await details(b);await hub(b,'Search');
    await screen.locator('input.hub-search').fill('Unread 101');
    await hub(b,'Earlier');
    const target=p.waitForRequest(req=>req.method()==='POST'&&req.postDataJSON()?.from===101);
    await screen.locator('.hub-matches .hub-result').tap();
    await target;
    acknowledgeSend();
    await log.locator('li[data-pending="pending"]').waitFor({state:'detached'});
    finishJump();
    await screen.getByText('Message changed or unavailable.',{exact:true}).or(log.getByText('Unread 101',{exact:true})).first().waitFor();
    await capture(b,'source');
    assert.equal(await log.getByText('Unread 101',{exact:true}).count(),1,'The acknowledgement cancelled the historical jump');
    assert.equal(await screen.locator('.group-confirmation').count(),0,'A toast obscured the selected message');
    await screen.getByRole('button',{name:'Return to conversation'}).tap();
    await log.getByText(body,{exact:true}).first().waitFor();
    await log.locator('li[data-pending]').waitFor({state:'detached'});
    assert.equal(await log.getByText(body,{exact:true}).count(),1);
    await capture(b,'return');
    console.log('Jumped to 101 during acknowledgement and returned to one copy of 230');
    return;
  }
  if(historyFocus){
    const outcomes=[];
    const log=b.screen.locator('.social-group-log');
    await log.getByText('Unread 101',{exact:true}).waitFor();
    for(const section of ['Search','Media, links and files']){
      await details(b);await hub(b,section);
      const pager=b.screen.locator('.hub-history');
      const newer=pager.getByRole('button',{name:'Newer'});
      const current=pager.getByRole('button',{name:'Current'});
      const match=b.screen.locator(section==='Search'?'.hub-matches .hub-result':'.hub-source');
      if(section==='Search')await b.screen.locator('input.hub-search').fill('Unread 229');
      // Cancelling a page request in the same task must leave no pending result.
      const cancelled=await newer.evaluate(node=>{
        node.focus();node.click();
        const guarded=node.getAttribute('aria-disabled')==='true'&&document.activeElement===node;
        node.click();
        node.parentElement.querySelectorAll('button')[1].click();
        return guarded&&!node.hasAttribute('aria-disabled')&&document.activeElement===node;
      });
      assert(cancelled);
      await newer.focus();
      await newer.press('ArrowRight');
      await newer.press('Enter');
      await match.waitFor();
      const focused=node=>node===document.activeElement&&getComputedStyle(node).outlineStyle==='solid';
      const advanced=await current.evaluate(focused);
      await capture(b,section==='Search'?'search-page':'links-page');
      await current.focus();await current.press('Enter');
      await match.waitFor({state:'detached'});
      const returned=await newer.evaluate(focused);
      outcomes.push({section,advanced,returned});
      console.log('History focus',JSON.stringify(outcomes.at(-1)));
      await done(b);
      assert.equal(await log.getByText('Unread 229',{exact:true}).count(),0);
      assert.equal(marked,0);
    }
    assert(outcomes.every(x=>x.advanced&&x.returned));
    return;
  }
  if(searchClusters){
    const hits=[];
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      const {screen,p}=user;
      if(user===a){
        dmRows.unshift({...dmRows[0],id:id(410),body:clusterMessage,sent_at:'2026-12-07T04:10:00.000Z'});
        await screen.getByRole('button',{name:'All group chats'}).tap();
        await screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(screen);
      }
      await p.setViewportSize({width:320,height:700});
      await details(user);await hub(user,'Search');
      const input=screen.getByRole('searchbox',{name:'Search conversation',exact:true});
      for(const [key,term] of [['skin','👩'],['family','👧']]){
        await input.fill(term);
        const mark=screen.locator('.hub-matches mark').first();
        await mark.waitFor({state:'attached'});
        hits.push([await mark.textContent(),await mark.isVisible()]);
        await input.tap();
        const state=()=>input.evaluate(el=>{
          const field=el.closest('.social-search-field'),rect=field.getBoundingClientRect();
          return [document.activeElement===el,getComputedStyle(field).outlineStyle,
            getComputedStyle(el).outlineStyle,rect.height,getComputedStyle(el).fontSize,el.value,getComputedStyle(el).backgroundColor,
            getComputedStyle(field).backgroundColor,getComputedStyle(field).borderColor,getComputedStyle(field).borderWidth,
            getComputedStyle(field).borderRadius,getComputedStyle(el,'::placeholder').color];
        });
        const touched=await state();
        console.log('Search geometry',touched);
        assert.deepEqual(touched.slice(0,3),[true,'none','none']);
        assert(touched[3]>=44&&touched[4]==='16px');
        assert.equal(touched[6],'rgba(0, 0, 0, 0)');
        // WebKit snaps a 1px border to physical pixels at fractional scale.
        const edge=await input.evaluate(el=>{
          const ref=document.createElement('span');ref.style.border='1px solid';
          el.parentNode.append(ref);const width=getComputedStyle(ref).borderWidth;ref.remove();return width;
        });
        assert.deepEqual(touched.slice(7),['rgba(16, 16, 16, 0.76)','rgba(255, 255, 255, 0.13)',edge,'14px','rgb(197, 200, 208)']);
        await capture(user,kind+'-'+key);
        await p.keyboard.press('Enter');
        assert.deepEqual(await state(),[false,...touched.slice(1)]);
        assert(await mark.isVisible());
        await input.tap();
        await p.keyboard.press('Shift+Tab');await p.keyboard.press('Tab');
        assert.deepEqual(await state(),[true,'solid',...touched.slice(2)]);
        await capture(user,kind+'-'+key+'-keyboard');
      }
    }
    console.log('Search highlights',hits);
    assert.deepEqual(hits,['👩🏽‍💻','👨‍👩‍👧‍👦','👩🏽‍💻','👨‍👩‍👧‍👦'].map(text=>[text,true]));
    return;
  }
  if(process.env.EVERCRAFT_PERSONAL_PINS==='1'){
    const checks=[];
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      const {screen,p}=user;
      if(user===a){
        dmRows.unshift({...dmRows[0],id:id(410),body:'Share the updated deck before Friday.',sent_at:'2026-12-07T04:10:00.000Z'});
        await screen.getByRole('button',{name:'All group chats'}).tap();
        await screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(screen);
      }
      await p.setViewportSize({width:320,height:700});
      const labels=user===a?['Existing private DM',dmRows[0].body]:['Earlier message 23','Earlier message 24'];
      for(const label of labels){
        const source=screen.getByText(label,{exact:true}).first();
        await source.waitFor();
        await hold(user,source);
        if(process.env.EVERCRAFT_PIN_STORAGE==='1'&&label===labels[0]){
          await p.evaluate(()=>{
            const write=Storage.prototype.setItem;
            Storage.prototype.setItem=function(k,v){
              if(/^ec:chat:[0-9.]+$/.test(k)){
                Storage.prototype.setItem=write;
                throw new DOMException('Storage full','QuotaExceededError');
              }
              return write.call(this,k,v);
            };
          });
          await screen.getByText('Pin for me',{exact:true}).tap();
          const retry=screen.getByText('Pin failed · Retry',{exact:true});
          await retry.waitFor();
          assert.equal(await screen.locator('.chat-pin-count:visible').count(),0);
          await capture(user,kind+'-retry');
          await retry.tap();
        }else await screen.getByText('Pin for me',{exact:true}).tap();
      }
      await screen.getByRole('button',{name:'Pinned messages, 2'}).tap();
      const sheet=screen.locator('.conversation-info[open]');
      const remove=sheet.getByRole('button',{name:'Unpin',exact:true});
      await remove.nth(1).waitFor();
      if(testPins)await sheet.locator('.hub-shared .hub-result').getByText(labels[0],{exact:true}).waitFor();
      assert.equal(await sheet.locator('.hub-personal .hub-pin small').count(),2);
      if(process.env.EVERCRAFT_PIN_STORAGE==='1'){
        await p.evaluate(()=>{
          const key=Object.keys(localStorage).find(k=>/^ec:chat:[0-9.]+$/.test(k)&&JSON.parse(localStorage[k]).length===2);
          if(!key)throw Error('Missing device pins');
          window.pinKey=key;
          const write=Storage.prototype.setItem;
          Storage.prototype.setItem=function(k,v){
            if(k===key)throw new DOMException('Storage full','QuotaExceededError');
            return write.call(this,k,v);
          };
          window.restorePins=()=>{Storage.prototype.setItem=write;};
        });
        await remove.first().tap();
        await capture(user,kind+'-failed-unpin');
        const count=await remove.count();
        console.log(kind,'after failed removal',count,'visible,',await p.evaluate(()=>JSON.parse(localStorage[pinKey]).length),'stored');
        assert.equal(count,2);
        await sheet.getByText('Could not save personal pins. Try again.',{exact:true}).waitFor();
        await p.evaluate(()=>restorePins());
        const tab=await p.context().newPage();
        try{
          await tab.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Private pin storage</title>'}));
          await tab.goto(HOME+'pin-storage-fixture');
          const key=await p.evaluate(()=>pinKey);
          const both=await tab.evaluate(k=>JSON.parse(localStorage[k]),key);
          const replace=items=>tab.evaluate(([k,list])=>localStorage.setItem(k,JSON.stringify(list)),[key,items]);
          await replace(both.slice(1));
          await sheet.getByText('Personal pins · 1').waitFor();
          await p.bringToFront();
          await capture(user,kind+'-remote');
          await replace(both);
          await sheet.getByText('Personal pins · 2').waitFor();
          await sheet.getByText('Could not save personal pins. Try again.',{exact:true}).waitFor({state:'hidden'});
          // A second write can land before its storage notification. Apply
          // the visible Unpin intent without resurrecting the other pin.
          await remove.first().evaluate(el=>{
            localStorage.setItem(pinKey,JSON.stringify(JSON.parse(localStorage[pinKey]).slice(0,1)));
            el.click();
          });
          assert.deepEqual(await tab.evaluate(k=>JSON.parse(localStorage[k]),key),[]);
          await replace(both);
          await sheet.getByText('Personal pins · 2').waitFor();
          console.log(kind,'second tab and stale edit kept private pins consistent');
        }finally{await tab.close();}
      }
      const survivor=await remove.nth(1).elementHandle();
      await remove.first().focus();
      await capture(user,kind+'-two');
      await remove.first().press('Enter');
      await sheet.getByText('Personal pins · 1').waitFor();
      const stable=await survivor.evaluate(el=>el.isConnected&&el===document.activeElement);
      await capture(user,kind+'-one');
      await remove.press('Enter');
      await sheet.getByText('Personal pins · 0').waitFor();
      const returned=await sheet.getByRole('button',{name:'Back to details'}).evaluate(el=>el===document.activeElement);
      await capture(user,kind+'-empty');
      if(testPins){
        assert.equal(await sheet.locator('.hub-shared .hub-result').count(),1);
        assert(sharedPins.has(user===a?'direct'+id(55):'group23'));
        assert.equal(sharedPins.size,2);
      }
      console.log(kind,{stable,returned});
      checks.push(stable&&returned);
      await done(user);
      assert.equal(await screen.locator('.chat-pin-count:visible').count(),0);
    }
    assert(checks.every(Boolean),'keep focus on the adjacent pin or return it to Back');
    return;
  }
  if(process.env.EVERCRAFT_NICKNAME==='1'){
    const outcomes=[];
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      const {screen,p}=user;
      if(user===a){
        await screen.getByRole('button',{name:'All group chats'}).tap();
        await screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(screen);
      }
      await p.setViewportSize({width:320,height:700});
      const original=await screen.locator('.chat-title').getAttribute('aria-label');
      const field=screen.getByLabel((user===a?'Chat':'Group')+' nickname · this device');
      await details(user);await hub(user,'Nicknames');
      await field.fill('Friday crew');await hub(user,'Save nickname');
      await details(user);await hub(user,'Nicknames');
      await field.fill('Discard this draft');
      await hub(user,'Back to details');await hub(user,'Nicknames');
      await capture(user,kind+'-reopened');
      const value=await field.inputValue();
      console.log(kind,'reopened',value);
      outcomes.push(value);
      if(value!=='Friday crew')continue;
      await field.fill('Draft night');
      await field.evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true})));
      assert(await field.isVisible(),'IME confirmation must not save the nickname');
      await p.evaluate(()=>{
        const write=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){
          if(k.endsWith(':nickname')){
            Storage.prototype.setItem=write;
            throw new DOMException('Full','QuotaExceededError');
          }
          return write.call(this,k,v);
        };
      });
      await hub(user,'Save nickname');
      await screen.getByText('Could not save the nickname. Try again.',{exact:true}).waitFor();
      assert.equal(await field.inputValue(),'Draft night');
      assert.equal(await screen.locator('.chat-title').getAttribute('aria-label'),'Conversation details for Friday crew');
      await capture(user,kind+'-retry');
      await field.press('Enter');
      const dialog=screen.locator('.conversation-info[open]');
      await dialog.waitFor({state:'hidden'});
      const title=screen.locator('.chat-title');
      assert.equal(await title.getAttribute('aria-label'),'Conversation details for Draft night');
      await details(user);await hub(user,'Nicknames');
      await field.fill('Keep my draft');
      const tab=await p.context().newPage();
      try{
        await tab.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Nickname fixture</title>'}));
        await tab.goto(HOME+'nickname-fixture');
        await tab.evaluate(()=>{
          const k=Object.keys(localStorage).find(k=>k.endsWith(':nickname')&&localStorage[k]==='Draft night');
          localStorage.setItem(k,'Other tab');
        });
        await p.bringToFront();
        await dialog.getByText('Nickname changed in another tab. Save to replace it.',{exact:true}).waitFor();
        assert.equal(await field.inputValue(),'Keep my draft');
        await capture(user,kind+'-conflict');
        await hub(user,'Back to details');await hub(user,'Nicknames');
        assert.equal(await field.inputValue(),'Other tab');
        await field.fill('New draft');
        await field.evaluate(el=>{
          const k=Object.keys(localStorage).find(k=>k.endsWith(':nickname')&&localStorage[k]==='Other tab');
          localStorage.setItem(k,'Pending update');
          el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
        });
        assert.equal(await field.inputValue(),'New draft');
        await dialog.getByText('Nickname changed in another tab. Save to replace it.',{exact:true}).waitFor();
        await hub(user,'Back to details');await hub(user,'Nicknames');
        assert.equal(await field.inputValue(),'Pending update');
        await hub(user,'Remove nickname');
        await dialog.waitFor({state:'hidden'});
        assert.equal(await title.getAttribute('aria-label'),original);
        assert.equal(await tab.evaluate(()=>Object.keys(localStorage).filter(k=>k.endsWith(':nickname')).length),0);
      }finally{await tab.close();}
      console.log(kind,'Enter, concurrent edit, cancel and remove passed');
    }
    assert.deepEqual(outcomes,['Friday crew','Friday crew']);
    return;
  }
  if(process.env.EVERCRAFT_ALERT_LIFETIME==='1'){
    const outcomes=[];
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      const {screen,p}=user;
      if(user===a){
        await screen.getByRole('button',{name:'All group chats'}).tap();
        await screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(screen);
      }
      await p.evaluate(()=>{
        window.contexts=[];window.pings=0;
        window.AudioContext=new Proxy(window.AudioContext,{construct(target,args){
          const ctx=new target(...args);
          const create=ctx.createOscillator.bind(ctx);
          ctx.createOscillator=()=>{window.pings++;return create();};
          contexts.push(ctx);return ctx;
        }});
      });
      await details(user);await hub(user,'Notifications and sounds');
      await screen.getByRole('switch',{name:'Message sound'}).tap();
      await hub(user,'Back to details');await hub(user,'Mute chat');
      await hub(user,'Until I turn it back on');
      await p.waitForFunction(()=>contexts.length===1&&contexts[0].state==='closed');
      const initial=await p.evaluate(()=>pings);
      await screen.getByRole('button',{name:/^Mute chat Muted/}).tap();
      await hub(user,'Unmute');
      const armed=await p.evaluate(n=>contexts.length===2&&contexts[1].state!=='closed'&&pings===n,initial);
      const body='Foreground '+kind,sent_at='2026-12-07T04:15:00.000Z';
      if(user===b)messages.unshift({seq:25,author:owner,body,sent_at});
      else dmRows.unshift({id:id(487),sender:friend,body,sent_at});
      await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      const notice=screen.locator('.chat-arrival');
      await notice.waitFor({timeout:16000});
      await capture(user,kind+'-arrival');
      await done(user);
      await details(user);
      const stale=await notice.isVisible();
      await capture(user,kind+'-reopened');
      const released=await p.evaluate(async()=>{
        Object.defineProperty(document,'hidden',{configurable:true,value:true});
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise(r=>setTimeout(r,100));
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
        return contexts.every(ctx=>ctx.state==='closed');
      });
      const prior=await p.evaluate(()=>[contexts.length,pings]);
      await p.keyboard.press('Tab');
      await p.keyboard.press('Tab');
      assert.deepEqual(await p.evaluate(()=>[contexts.length,pings]),[prior[0]+1,prior[1]]);
      await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
      await p.waitForFunction(()=>contexts.every(ctx=>ctx.state==='closed'));
      console.log(kind,{armed,stale,released});
      outcomes.push(armed&&!stale&&released);
    }
    assert(outcomes.every(Boolean),'silently arm sound on unmute and discard notices and audio when leaving');
    return;
  }
  if(process.env.EVERCRAFT_ALERT_STORAGE==='1'){
    const outcomes=[];
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      const {screen,p}=user;
      if(user===a){
        await screen.getByRole('button',{name:'All group chats'}).tap();
        await screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(screen);
      }
      await p.evaluate(()=>{
        window.contexts=[];
        window.AudioContext=new Proxy(window.AudioContext,{construct(target,args){
          const ctx=new target(...args);contexts.push(ctx);return ctx;
        }});
      });
      await details(user);await hub(user,'Notifications and sounds');
      const sound=screen.getByRole('switch',{name:'Message sound'});
      const notice=screen.getByRole('switch',{name:'New message notices'});
      await sound.tap();
      assert.equal(await sound.getAttribute('aria-checked'),'true');
      await hub(user,'Back to details');await hub(user,'Mute chat');
      await hub(user,'Until I turn it back on');
      await hub(user,'Notifications and sounds');
      const before=await p.evaluate(()=>{
        const read=Storage.prototype.getItem;
        const key=Object.keys(localStorage).find(k=>k.endsWith(':alerts')&&JSON.parse(localStorage.getItem(k)).until===-1);
        const saved=localStorage.getItem(key);
        Storage.prototype.getItem=function(k){
          if(k===key)throw new DOMException('Storage unavailable','SecurityError');
          return read.call(this,k);
        };
        window.restoreRead=()=>{Storage.prototype.getItem=read;return localStorage.getItem(key);};
        return saved;
      });
      await notice.tap();
      const retained=before===await p.evaluate(()=>window.restoreRead());
      const closed=await p.evaluate(()=>contexts.length===1&&contexts[0].state==='closed');
      const visible=await screen.getByText('Could not save to this device.',{exact:true}).isVisible();
      await capture(user,kind+'-blocked');
      console.log(kind,{retained,closed,visible});
      outcomes.push(retained&&closed&&visible);
      if(!retained)continue;
      await notice.tap();
      await done(user);await details(user);await hub(user,'Notifications and sounds');
      assert.equal(await notice.getAttribute('aria-checked'),'false');
      assert.equal(await sound.getAttribute('aria-checked'),'true');
      assert.equal(await p.evaluate(()=>contexts.length),1,'muted settings taps must not reopen audio');
      await capture(user,kind+'-restored');
      // A real same-origin storage event must silence an already open chat.
      const tab=await p.context().newPage();
      try{
        await tab.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Alert storage fixture</title>'}));
        await tab.goto(HOME+'alert-storage-fixture');
        const change=until=>tab.evaluate(until=>{
          const key=Object.keys(localStorage).find(k=>k.endsWith(':alerts')&&JSON.parse(localStorage[k]).sound);
          localStorage.setItem(key,JSON.stringify({...JSON.parse(localStorage[key]),until}));
        },until);
        await change(0);
        await p.bringToFront();
        await screen.getByText(/Your choices resume/).waitFor({state:'hidden'});
        await notice.tap();
        assert.equal(await p.evaluate(()=>contexts.length),2,'unmuted interaction reopens audio');
        await change(-1);
        await p.waitForFunction(()=>contexts[1].state==='closed');
        await screen.getByText(/Your choices resume/).waitFor();
        await capture(user,kind+'-second-tab');
        console.log(kind,'second tab muted active audio');
      }finally{await tab.close();}
    }
    assert(outcomes.every(Boolean),'preserve mute and sound choices on read failure and release muted audio');
    return;
  }
  if(process.env.EVERCRAFT_MUTE_RESUME==='1'){
    const results=[];
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      const {screen,p}=user;
      if(user===a){
        await screen.getByRole('button',{name:'All group chats'}).tap();
        await screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(screen);
      }
      await p.setViewportSize({width:320,height:700});
      await details(user);
      await hub(user,'Mute chat');await hub(user,'24 hours');
      const row=screen.getByRole('button',{name:/^Mute chat Until/});
      await row.waitFor();
      await row.scrollIntoViewIfNeeded();
      const label=await row.locator('.hub-setting-value').innerText();
      const fits=await row.evaluate(el=>el.scrollWidth<=el.clientWidth+1);
      await capture(user,kind+'-until');
      await done(user);await details(user);await row.tap();
      const unmute=screen.getByRole('button',{name:'Unmute',exact:true});
      await unmute.waitFor();
      await capture(user,kind+'-muted');
      const end=await p.evaluate(()=>{
        const key=Object.keys(localStorage).find(k=>k.endsWith(':alerts')&&JSON.parse(localStorage[k]).until>Date.now());
        const prefs=JSON.parse(localStorage[key]);
        const stamp=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
        const end=stamp.format(new Date(prefs.until));
        // Simulate a second tab shortening this fixture's mute.
        localStorage.setItem(key,JSON.stringify({...prefs,until:Date.now()+1500}));
        window.dispatchEvent(new StorageEvent('storage',{key}));
        return end;
      });
      await unmute.focus();
      await unmute.waitFor({state:'hidden',timeout:5000});
      const focus=await p.evaluate(()=>document.activeElement?.querySelector('.hub-label')?.textContent);
      await screen.getByText('Not muted',{exact:true}).waitFor();
      await capture(user,kind+'-resumed');
      console.log(kind,JSON.stringify({label,end,focus:focus?.slice(0,30),fits}));
      results.push(label.includes(end)&&fits&&focus==='Back to details');
    }
    assert(results.every(Boolean),'show the mute date and keep keyboard focus when a mute expires');
    return;
  }
  if(process.env.EVERCRAFT_REACTION_FOCUS==='1'){
    assert(testVotes);
    for(const kind of ['group','direct']){
      if(kind==='direct')for(const user of [a,b]){
        await user.screen.getByRole('button',{name:'All group chats'}).tap();
        await user.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(user.screen);
      }
      const text=kind==='group'?'Earlier message 24':'Existing private DM';
      const source=b.screen.getByText(text,{exact:true}).first();
      await hold(b,source);
      await b.screen.getByRole('button',{name:'React 🔥',exact:true}).tap();
      await checkReactionFocus(a,b,kind);
    }
    return;
  }
  async function checkReactionFocus(peer,user,kind){
    const action=(who,name)=>who.screen.getByRole('button',{name,exact:true});
    await action(peer,'React with 🔥, 1').waitFor({timeout:16000});
    await action(user,'View reactions').tap();
    const dialog=user.screen.locator('.reaction-list[open]');
    const remove=action(user,'Remove reaction');
    await remove.focus();
    const original=await remove.elementHandle();
    const check=async count=>{
      await dialog.getByText('Reactions · '+count,{exact:true}).waitFor({timeout:16000});
      await capture(user,kind+'-actors-'+count);
      const retained=await original.evaluate(el=>el.isConnected&&el===document.activeElement);
      console.log(kind,'reaction people',count,'retained focused control',retained);
      assert(retained,'reaction refresh replaced the active control');
    };
    await action(peer,'React with 🔥, 1').tap();
    await check(2);
    await action(peer,'Remove 🔥, 2').tap();
    await check(1);
    await user.p.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
  }
  if(revisionPreview){
    assert(testText);
    const results=[];
    for(const kind of ['group','direct']){
      if(kind==='direct'){
        dmRows.unshift({...dmRows.at(-1),sender:owner,id:id(480),body:fullMessage,sent_at:'2026-12-07T04:11:00.000Z'});
        await a.screen.getByRole('button',{name:'All group chats'}).tap();
        await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(a.screen);
      }
      const target=fullMessage;
      const source=a.screen.locator(kind==='group'?'.social-group-log [data-actions]':'.social-thread [data-actions]').filter({hasText:target}).last();
      for(const action of ['Edit','Remove']){
        await source.waitFor({timeout:4500});
        await hold(a,source);
        await a.screen.locator('.chat-actions[open]').getByText(action,{exact:true}).tap({timeout:4000});
        const sheet=a.screen.locator('.conversation-info[open]');
        await capture(a,kind+'-'+action);
        if(action==='Edit'){
          const field=sheet.getByLabel('Message text',{exact:true});
          const save=sheet.getByRole('button',{name:'Save changes'});
          const unchanged=await save.isDisabled();
          assert.equal(await field.inputValue(),target);
          await field.fill('   ');
          const empty=await save.isDisabled();
          await field.fill('Unsaved text');
          assert(await save.isEnabled());
          results.push(unchanged&&empty);
          console.log(kind,{unchanged,empty});
          await hub(a,'Done');
        }else{
          const remove=sheet.getByRole('button',{name:'Remove for everyone'});
          const fits=await remove.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight);
          const expand=sheet.getByRole('button',{name:'Show full message'});
          const expandable=await expand.isVisible();
          console.log(kind,{fits,expandable});
          results.push(fits&&expandable);
          if(expandable){
            await expand.tap();
            const preview=sheet.locator('.hub-preview');
            assert.equal(await preview.textContent(),target);
            assert(await preview.evaluate(el=>el.scrollHeight<=el.clientHeight+1));
            await sheet.getByRole('button',{name:'Show less'}).tap();
          }
          await a.p.keyboard.press('Escape');
        }
        await sheet.waitFor({state:'hidden',timeout:2500});
        assert(await source.isVisible());
        assert.equal((kind==='group'?messages:dmRows).filter(m=>m.body===target).length,1);
        console.log(kind,action,'returned without mutating source');
      }
    }
    assert(results.every(Boolean));
    return;
  }
  if(forwardPreview){
    const results=[];
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      if(user===a){
        dmRows.unshift({...dmRows.at(-1),id:id(480),body:fullMessage,sent_at:'2026-12-07T04:11:00.000Z'});
        await a.screen.getByRole('button',{name:'All group chats'}).tap();
        await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(a.screen);
      }
      const sheet=user.screen.locator('.conversation-info[open]');
      const source=user.screen.locator(kind==='group'?'.social-group-log [data-actions]':'.social-thread [data-actions]').filter({hasText:'Friday game plan.'}).last();
      await source.waitFor();
      duplicateNames=true;failDirectory=kind==='group';
      await hold(user,source);
      await user.screen.getByText('Forward text',{exact:true}).tap();
      if(kind==='group'){
        await sheet.getByText('Could not load friends.').waitFor({timeout:4000});
        await sheet.getByRole('button',{name:'Retry'}).tap();
      }
      const send=sheet.getByRole('button',{name:'Send to friend'});
      await send.waitFor();
      await capture(user,kind+'-forward');
      const fits=await send.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight&&el.disabled);
      const toggle=sheet.getByRole('button',{name:'Show full message'});
      const expandable=await toggle.isVisible();
      const recipient=sheet.getByLabel('Send to',{exact:true});
      const labels=await recipient.locator('option').allTextContents();
      const distinct=labels.length===5&&labels[1].includes('@'+(kind==='group'?'mira':'rowan'))&&labels[2].includes('@secondfriend');
      assert.equal(await recipient.locator('option:disabled').count(),2);
      await recipient.selectOption(id(500));
      await capture(user,kind+'-recipient');
      await recipient.selectOption('');
      assert(await send.isDisabled());
      const doneButton=sheet.getByRole('button',{name:'Done',exact:true});
      const returns=await doneButton.isVisible();
      results.push({kind,fits,expandable,distinct,returns});
      console.log('Forward preview',results.at(-1));
      if(expandable){
        await toggle.tap();
        const preview=sheet.locator('.hub-preview');
        assert.equal(await preview.textContent(),fullMessage);
        assert(await preview.evaluate(el=>el.scrollHeight<=el.clientHeight+1));
        await sheet.getByRole('button',{name:'Show less'}).tap();
        assert(await send.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight&&el.disabled));
      }
      if(kind==='group'){
        await sheet.getByLabel('Send to',{exact:true}).selectOption(owner);
        await send.tap();
        await sheet.getByText('Delivery unconfirmed').waitFor();
        assert(await recipient.isDisabled());
        assert.equal(await recipient.inputValue(),owner);
        await sheet.getByRole('button',{name:'Retry'}).tap();
        await sheet.getByText('Sent',{exact:true}).waitFor();
        assert.equal(dmRows[0].body,fullMessage);
      }
      if(returns&&kind==='direct')await user.p.keyboard.press('Escape');
      else await done(user);
      await sheet.waitFor({state:'hidden',timeout:2000});
      duplicateNames=false;
    }
    assert(results.every(r=>r.fits&&r.expandable&&r.distinct&&r.returns));
    return;
  }
  if(liveSearch){
    const outcomes=[];
    for(const [user,kind,rows] of [[b,'group',messages],[a,'direct',dmRows]]){
      if(user===a){
        rows.unshift({...rows[0],id:id(420),body:'Agenda draft',sent_at:'2026-12-07T04:10:00.000Z'});
        rows.unshift({...rows[0],id:id(421),body:'Agenda change',sent_at:'2026-12-07T04:11:00.000Z'});
        await a.screen.getByRole('button',{name:'All group chats'}).tap();
        await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(a.screen);
      }
      await user.screen.getByText('Agenda change',{exact:true}).waitFor();
      await details(user);await hub(user,'Search');
      const input=user.screen.locator('input.hub-search');
      await input.fill('Agenda');
      const results=user.screen.locator('.hub-matches .hub-result');
      await results.nth(1).focus();
      const original=await results.nth(1).elementHandle();
      await capture(user,kind+'-search-two');
      rows[0].body='Change cancelled';
      await results.nth(1).waitFor({state:'detached',timeout:18000});
      const retained=await original.evaluate(node=>node.isConnected&&document.activeElement===node);
      await capture(user,kind+'-search-one');
      await results.first().focus();
      rows[1].body='Draft withdrawn';
      await results.first().waitFor({state:'detached',timeout:18000});
      const restored=await user.screen.locator('.hub-tabs').getByRole('button',{name:'All',exact:true}).evaluate(node=>document.activeElement===node);
      outcomes.push({kind,retained,restored});
      console.log('Search refresh',outcomes.at(-1));
      await capture(user,kind+'-search-empty');
    }
    assert(outcomes.every(result=>result.retained&&result.restored));
    return;
  }
  if(manyLinks){
    const requests=[];
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      user.p.on('request',r=>{if(r.url().startsWith('https://example.org/'))requests.push(r.url());});
      if(user===a){
        for(let i=0;i<4;i++)dmRows.unshift({...dmRows.at(-1),id:id(410+i),body:bundle(i),sent_at:'2026-12-07T04:1'+i+':00.000Z'});
        await a.screen.getByRole('button',{name:'All group chats'}).tap();
        await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(a.screen);
      }
      await user.screen.locator(".social-thread a.chat-link-card,.social-group-log a.chat-link-card").first().waitFor();
      await details(user);await hub(user,'Media, links and files');
      if(user===a)await hub(user,'Links');
      const cards=user.screen.locator('.hub-source');
      await cards.first().waitFor();
      const initial=await cards.count();
      console.log(kind,'initial',initial,'elements',await user.screen.locator('.hub-links *').count());
      await capture(user,kind+'-initial');
      if(process.env.EVERCRAFT_LINK_MEASURE==='1')continue;
      assert.equal(initial,30);
      const first=await cards.first().elementHandle();
      const more=user.screen.getByRole('button',{name:'More links',exact:true});
      for(const [start,end] of [[30,60],[60,64]]){
        await more.scrollIntoViewIfNeeded();
        await more.tap();
        assert.equal(await cards.count(),end);
        assert(await cards.nth(start).locator('.hub-origin').evaluate(el=>{
          const box=el.getBoundingClientRect();
          return el===document.activeElement&&box.top>=0&&box.bottom<=innerHeight+1;
        }));
        assert(await first.evaluate(el=>el.isConnected));
        await capture(user,kind+'-batch-'+end);
      }
      assert(await more.isHidden());
      assert.equal(new Set(await cards.locator('a').evaluateAll(nodes=>nodes.map(n=>n.href))).size,64);
      await cards.last().locator('.hub-origin').tap();
      await user.screen.locator('.conversation-info[open]').waitFor({state:'hidden'});
      console.log(kind,'all 64 unique links reached, original opened');
    }
    assert.deepEqual(requests,[]);
    return;
  }
  if(liveLinks){
    const outcomes=[];
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      if(user===a){
        dmRows[0].body=pair;
        await a.screen.getByRole('button',{name:'All group chats'}).tap();
        await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(a.screen);
      }
      await user.screen.getByText(pair,{exact:true}).waitFor();
      await details(user);await hub(user,'Media, links and files');
      if(user===a)await hub(user,'Links');
      const cards=user.screen.locator('.hub-source');
      await cards.nth(1).waitFor();
      const control=cards.nth(1).locator('.hub-origin');
      await control.focus();
      const original=await control.elementHandle();
      await capture(user,kind+'-links-two');
      const row=user===a?dmRows[0]:messages[0];
      row.body='https://example.org/second';
      await cards.nth(1).waitFor({state:'detached',timeout:18000});
      const retained=await original.evaluate(node=>node.isConnected&&document.activeElement===node);
      await capture(user,kind+'-links-one');
      await cards.first().locator('a').focus();
      row.body='Links removed';
      await cards.first().waitFor({state:'detached',timeout:18000});
      const fallback=user.screen.getByRole('button',{name:user===a?'Links':'Back to details',exact:true});
      const restored=await fallback.evaluate(node=>node===document.activeElement);
      outcomes.push({kind,retained,restored});
      console.log('Link refresh',outcomes.at(-1));
      await capture(user,kind+'-links-empty');
    }
    assert(outcomes.every(result=>result.retained&&result.restored));
    return;
  }
  if(linkPreviews){
    const inspect=async(user,kind,card)=>{
      await card.waitFor();
      if(!discovery){
        await card.locator('.chat-card-tile.has-art canvas').waitFor();
        assert(await card.locator('canvas').evaluate(c=>c.getContext('2d').getImageData(60,84,1,1).data[3]===255));
      }
      await capture(user,kind);
      if(kind==='group'){
        const layout=await card.evaluate(a=>{
          const bubble=a.closest('li').querySelector('p').getBoundingClientRect();
          const preview=a.getBoundingClientRect();
          return {width:bubble.width,height:bubble.height,below:preview.top>=bubble.bottom-1};
        });
        console.log('Group link layout',layout);
        assert(layout.width>140&&layout.height<150&&layout.below);
      }
      const result=await card.evaluate(node=>({
        href:node.href,title:node.querySelector('.chat-link-title').textContent,
        print:node.querySelector('b')?.textContent,safe:node.referrerPolicy==='no-referrer'&&node.relList.contains('noopener')&&node.relList.contains('noreferrer'),
        fits:node.scrollWidth<=node.clientWidth+1&&node.querySelector('.chat-link-title').getBoundingClientRect().height>=16
      }));
      console.log(kind,result.href,result.title);
      return result;
    };
    const results=[];
    for(const [user,kind] of [[b,'group'],[a,'direct']]){
      if(user===a){
        dmRows.unshift({...dmRows[0],id:id(410),body:wrapped,sent_at:'2026-12-07T04:10:00.000Z'});
        await a.screen.getByRole('button',{name:'All group chats'}).tap();
        await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
        await openDm(a.screen);
      }
      await user.screen.getByText(wrapped,{exact:true}).waitFor();
      results.push(await inspect(user,kind,user.screen.locator('.social-thread a.chat-link-card,.social-group-log a.chat-link-card')));
      await details(user);await hub(user,'Media, links and files');
      if(user===a)await hub(user,'Links');
      results.push(await inspect(user,kind+'-gallery',user.screen.locator('.hub-source a.chat-link-card')));
    }
    assert.deepEqual(previewRequests,[]);
    if(discovery){
      console.log('Public route previews',results.map(r=>r.title));
      for(const result of results)assert.deepEqual(result,{href:cardURL,title:'Commander Discovery',print:'EverCraft',safe:true,fits:true});
      return;
    }
    for(const result of results)assert.deepEqual(result,{href:cardURL,title:'Gandalf the White',print:'LTR #19 · Mana value 5',safe:true,fits:true});
    return;
  }
  if(process.env.EVERCRAFT_PIN_MEDIA==='1'){
    assert(testPins);
    const item={id:id(57),sender:friend,body:'Friday game night',has_attachment:true,sent_at:'2026-12-07T04:01:00.000Z'};
    dmRows.unshift(item);
    sharedPins.set('direct'+item.id,true);
    await a.screen.getByRole('button',{name:'All group chats'}).tap();
    await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
    await openDm(a.screen);
    await a.p.setViewportSize({width:320,height:700});
    const media=a.screen.getByAltText('Message attachment');
    await media.waitFor();
    const src=await media.getAttribute('src');
    await hold(a,media);await a.screen.getByText('Pin for me',{exact:true}).tap();
    const count=a.screen.getByRole('button',{name:'Pinned messages, 1'});
    await count.tap();
    const previews=a.screen.locator('.hub-pin img');
    await previews.nth(1).waitFor();
    assert.deepEqual(await previews.evaluateAll(images=>images.map(i=>i.src)),[src,src]);
    await capture(a,'media-pins');
    await hub(a,'Back to details');
    const hidden=await previews.count();
    await hub(a,'Pinned messages');
    await previews.nth(1).waitFor();
    item.has_attachment=false;
    await previews.first().waitFor({state:'detached',timeout:16000});
    assert.equal(await previews.count(),0);
    await capture(a,'media-unavailable');
    await a.screen.locator('.hub-personal .hub-result').tap();
    await a.screen.locator('.conversation-info[open]').waitFor({state:'detached'});
    assert(await a.screen.getByText(item.body,{exact:true}).first().evaluate(el=>document.activeElement===el.closest('[data-actions]')));
    console.log('Hidden pin thumbnails',hidden,'after removal',await previews.count());
    assert.equal(hidden,0,'no offscreen media retained after leaving pin history');
    return;
  }
  if(process.env.EVERCRAFT_MEDIA_KEYS==='1'||process.env.EVERCRAFT_FILE_ROWS==='1'){
    dmRows.unshift(...[57,58].map(n=>({id:id(n),sender:friend,body:'Fixture GIF '+n,has_attachment:true,sent_at:'2026-12-07T04:00:'+n+'.000Z'})));
    await a.screen.getByRole('button',{name:'All group chats'}).tap();
    await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
    await openDm(a.screen);
    const view=a.screen.locator('.social-scrollbox');
    const input=a.screen.locator('.chat-dock textarea');
    await input.fill('Draft survives');
    await a.screen.getByAltText('Message attachment').nth(1).waitFor();
    const before=await view.evaluate(el=>el.scrollTop);
    await details(a);await hub(a,'Media, links and files');
    const tiles=a.screen.locator('.hub-tile');
    await tiles.nth(1).locator('img').waitFor();
    if(process.env.EVERCRAFT_FILE_ROWS==='1'){
      await hub(a,'Files');
      const files=a.screen.locator('.hub-results .hub-result');
      const first=files.filter({hasText:'Fixture GIF 57'}),second=files.filter({hasText:'Fixture GIF 58'});
      await second.locator('img').waitFor();
      await first.focus();
      const original=await first.elementHandle(),thumb=await first.locator('img').elementHandle();
      await capture(a,'files-before');
      dmRows.find(row=>row.id===id(58)).has_attachment=false;
      await second.waitFor({state:'detached',timeout:16000});
      await capture(a,'files-after');
      const stable=[await original.evaluate(el=>el.isConnected),await thumb.evaluate(el=>el.isConnected),
        await first.evaluate(el=>el===document.activeElement)];
      console.log('File row, thumbnail and focus retained',stable);
      assert.deepEqual(stable,[true,true,true]);
      dmRows.find(row=>row.id===id(57)).has_attachment=false;
      await first.waitFor({state:'detached',timeout:16000});
      assert.equal(await files.count(),0);
      assert(await a.screen.getByRole('button',{name:'Files',exact:true}).evaluate(el=>el===document.activeElement));
      await capture(a,'files-empty');
      return;
    }
    await tiles.first().tap();
    const modal=a.screen.locator('.chat-viewer[open]');
    const image=modal.locator('img:not(.chat-adjacent)');
    const settle=()=>image.evaluate(el=>Promise.allSettled(el.closest('dialog').getAnimations({subtree:true}).map(a=>a.finished)));
    const matrix=()=>image.evaluate(el=>{const m=new DOMMatrix(getComputedStyle(el).transform);return [m.a,m.e,m.f];});
    await settle();
    const url=await image.getAttribute('src');
    await capture(a,'open');
    await modal.getByRole('button',{name:'Next attachment'}).focus();
    for(let i=0;i<3;i++)await a.p.keyboard.press('=');
    await a.p.keyboard.press('ArrowRight');await a.p.keyboard.press('ArrowDown');
    const [scale,x,y]=await matrix();
    console.log('Zoom and pan',{scale,x,y});
    assert.equal(await image.getAttribute('src'),url);
    assert(await modal.getByRole('button',{name:'Close attachment'}).evaluate(el=>document.activeElement===el));
    assert(await modal.locator('.chat-pager').isHidden());
    await capture(a,'pan');
    assert(scale>3&&x<0&&y<0,'keyboard can explore a magnified image on both axes');
    await a.p.keyboard.press('0');
    const prev=modal.getByRole('button',{name:'Previous attachment'});
    const next=modal.getByRole('button',{name:'Next attachment'});
    assert(await prev.isDisabled());
    assert((await next.boundingBox()).width>=44);
    await next.tap();await settle();
    assert.notEqual(await image.getAttribute('src'),url);
    assert(await next.isDisabled());
    await capture(a,'second');
    await prev.tap();await settle();
    assert.equal(await image.getAttribute('src'),url);
    await a.p.keyboard.press('Escape');await modal.waitFor({state:'detached'});
    await done(a);
    assert.equal(await input.inputValue(),'Draft survives');
    assert.equal(await view.evaluate(el=>el.scrollTop),before);
    console.log('Viewer closed, draft and position restored',before);
    return;
  }
  if(process.env.EVERCRAFT_ACTION_KEYS==='1'){
    async function shortcuts({p,screen},label){
      const bubble=screen.locator('[data-actions="true"]').last();
      const dialog=screen.locator('.chat-actions[open]');
      assert.equal(await bubble.getAttribute('aria-keyshortcuts'),'Shift+F10');
      await bubble.focus();
      await p.waitForTimeout(300);
      for(const key of ['Shift+F10','Space','Enter']){
        await p.keyboard.press(key);
        await dialog.waitFor({timeout:1800});
        await dialog.getByRole('button',{name:'Reply',exact:true}).waitFor();
        if(key==='Shift+F10')await capture({p,screen},label+'-keyboard-actions');
        await p.keyboard.press('Escape');
        await dialog.waitFor({state:'hidden'});
        assert(await bubble.evaluate(el=>el===document.activeElement),label+' restore focus');
      }
      console.log(label+' action shortcuts and focus restored');
    }
    await shortcuts(b,'group');
    await a.screen.getByRole('button',{name:'All group chats'}).tap();
    await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
    await openDm(a.screen);
    await shortcuts(a,'direct');
    return;
  }
  if(detailsNav){
    async function check(user,label){
      const {screen,p}=user;
      const size=p.viewportSize();
      await p.setViewportSize({...size,height:420});
      await details(user);
      const dialog=screen.locator('.conversation-info[open]');
      const settings=dialog.getByRole('button',{name:'Notifications and sounds',exact:true});
      await settings.waitFor();
      await dialog.evaluate(el=>el.scrollTop=el.scrollHeight);
      await p.waitForTimeout(300);
      const before=await dialog.evaluate(el=>el.scrollTop);
      const top=(await dialog.locator('.hub-head button').first().boundingBox()).y;
      const covered=await dialog.evaluate(el=>[4,23,42].every(y=>
        document.elementFromPoint(el.clientWidth/2,y)?.closest('.hub-head')));
      await capture(user,label+'-scrolled');
      await settings.tap();
      await dialog.getByRole('switch').first().waitFor();
      const name=await dialog.getAttribute('aria-label');
      await dialog.getByRole('heading',{name:'Notifications and sounds'}).waitFor();
      await capture(user,label+'-notifications');
      await p.keyboard.press('Escape');
      await settings.waitFor();
      assert.equal(await dialog.getAttribute('aria-label'),'Conversation details');
      const restored=await settings.evaluate(el=>el===document.activeElement);
      const after=await dialog.evaluate(el=>el.scrollTop);
      await capture(user,label+'-back');
      await dialog.evaluate(el=>{
        el.style.setProperty('--test-top','0px');
        el.style.setProperty('--test-left','52px');
      });
      await p.setViewportSize({width:640,height:340});
      await p.waitForTimeout(350);
      await capture(user,label+'-landscape');
      const button=await dialog.locator('.hub-head button').first().boundingBox();
      assert(button.x>=52&&button.y<5&&button.height>=44,'landscape Back inside cutout');
      assert(await dialog.evaluate(el=>el.scrollWidth===el.clientWidth));
      await hub(user,'Done');
      await p.setViewportSize(size);
      console.log(label,{before,top,covered,name,restored,after});
      return {before,top,covered,name,restored,after};
    }
    const group=await check(b,'group');
    await a.screen.getByRole('button',{name:'All group chats'}).tap();
    await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
    await openDm(a.screen);
    const direct=await check(a,'direct');
    for(const sample of [group,direct]){
      assert(sample.before>0&&sample.top>=47&&sample.covered,'header inside simulated status bar');
      assert.equal(sample.name,'Notifications and sounds');
      assert(sample.restored&&Math.abs(sample.before-sample.after)<=1,'restore focus and reading position together');
    }
    return;
  }
  await details(a);
  await a.screen.locator('.hub-strip button').nth(1).waitFor();
  await a.screen.locator('.hub-strip .hub-member-photo img').waitFor({timeout:6000});
  await capture(a,'group-details');
  await checkGrowth(b.screen.getByRole('textbox',{name:'Message',exact:true}));
  await hub(a,'Mute chat');await hub(a,'1 hour');
  await a.screen.locator('.hub-setting-value').filter({hasText:'Until'}).waitFor();
  await hub(a,'Notifications and sounds');
  const notices=a.screen.getByRole('switch',{name:'New message notices'});
  await notices.tap(); assert.equal(await notices.getAttribute('aria-checked'),'false');
  await hub(a,'Back to details');
  await hub(a,'See all');
  await a.screen.getByText('Members · 2').waitFor();
  const memberAvatar=a.screen.locator('.hub-member-line img');
  await memberAvatar.waitFor({timeout:6000});
  avatarRevoked=true;
  await a.p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await memberAvatar.waitFor({state:'detached',timeout:6000});
  assert.equal(await a.screen.locator('.hub-strip .hub-member-photo img').count(),0);
  avatarRevoked=false;
  await hub(a,'Back to details');
  await hub(a,'Nicknames');
  const nickname=a.screen.getByLabel('Group nickname · this device');
  await nickname.fill('Friday crew');
  await a.screen.getByRole('button',{name:'Save nickname'}).tap();
  assert.equal(await a.screen.locator('.chat-title span:last-child').innerText(),'Friday crew');
  assert.equal(await b.screen.locator('.chat-title span:last-child').innerText(),'Friday Pod');
  await details(a);
  await a.screen.getByRole('button',{name:/^Mute chat Until/}).tap();await hub(a,'Unmute');
  await hub(a,'Notifications and sounds');
  assert.equal(await notices.getAttribute('aria-checked'),'false');
  await notices.tap();await hub(a,'Back to details');
  await hub(a,'More actions');await a.screen.getByRole('button',{name:'Refresh messages'}).tap();
  await done(a);
  await a.screen.getByText('Earlier message 1',{exact:true}).waitFor();
  await a.screen.getByText('1 invitation sent.',{exact:true}).waitFor({state:'hidden',timeout:4000});
  const log=a.screen.locator('.social-group-log');
  const anchor=await log.evaluate(el=>{el.scrollTop=96;return el.scrollTop;});
  assert(anchor>=90);
  const first=a.screen.getByText('Earlier message 1',{exact:true});
  await first.evaluate(el=>{el.dataset.stabilityFixture='same-node';});
  await a.screen.getByRole('textbox',{name:'Message',exact:true}).evaluate(el=>{el.value='Still composing';});
  const source=b.screen.locator('.social-group-log p[data-actions]').filter({hasText:/^Earlier message 24$/});
  const choose=async user=>user.screen.getByRole('button',{name:'Choose emoji'}).tap();
  const picker=user=>user.screen.locator('.emoji-sheet[open]');
  const groupDraft=b.screen.locator('.chat-dock textarea');
  await choose(b);
  assert((await groupDraft.boundingBox()).width>200);
  await picker(b).locator('.emoji-tabs button').first().waitFor();
  await capture(b,'picker');
  const search=picker(b).getByPlaceholder('Search emojis');
  await search.fill('👍🏾');
  assert.equal(await picker(b).locator('.emoji-grid button').innerText(),'👍🏾');
  await search.fill('cracking face');
  const newer=picker(b).getByRole('button',{name:'cracking face',exact:true});
  assert(await newer.isVisible());
  await capture(b,'unicode');
  await newer.tap();
  assert.equal(await groupDraft.inputValue(),'🫫');
  await groupDraft.fill('');
  await choose(b);
  await picker(b).locator('.emoji-tabs button').first().waitFor();
  const tabs=picker(b).locator('.emoji-tabs button');
  assert.equal(await tabs.count(),10);
  for(let i=0;i<10;i++){
    await tabs.nth(i).tap();
    const title=await tabs.nth(i).getAttribute('aria-label');
    assert.equal(await tabs.nth(i).getAttribute('aria-pressed'),'true',title);
    const grid=picker(b).locator('.emoji-grid');
    const count=await grid.locator('button').count();
    assert(count>12,title+' populated');
    assert(await grid.locator('button').first().isVisible());
    if(i===0){
      await grid.evaluate(el=>el.scrollTop=el.scrollHeight);
      await b.p.waitForFunction(()=>document.querySelectorAll('.emoji-grid button').length>84);
    }
  }
  await picker(b).getByRole('button',{name:'Animals & Nature'}).tap();
  await picker(b).getByRole('button',{name:'dog face',exact:true}).tap();
  assert.equal(await groupDraft.inputValue(),'🐶');
  await groupDraft.fill('');
  await source.tap();
  assert.equal(await b.screen.locator('.chat-actions[open]').count(),0);
  await interruptGesture(b,source);
  // A remote edit can recycle the exact same group bubble under the finger.
  // Its old drag must not target the replacement content.
  const originalRow=messages.find(item=>item.seq===24);
  const dragBox=await source.boundingBox();
  const dragX=dragBox.x+dragBox.width/2,dragY=dragBox.y+dragBox.height/2;
  await b.p.mouse.move(dragX,dragY);await b.p.mouse.down();
  await b.p.mouse.move(dragX+66,dragY,{steps:5});
  await b.screen.locator('[data-reply-drag=armed]').waitFor();
  originalRow.body='Changed while dragging '+('Long message line\n'.repeat(100))+'Last line';
  await b.screen.getByText(originalRow.body,{exact:true}).waitFor({timeout:15000});
  assert.equal(await b.screen.locator('[data-reply-drag]').count(),0);
  await b.p.mouse.up();
  assert.equal(await b.screen.locator('.chat-reply:visible,.chat-actions[open]').count(),0);
  // The middle of a tall bubble can be several screens above the finger.
  const tall=b.screen.locator('.social-group-log p[data-actions]').filter({hasText:'Changed while dragging'});
  await tall.evaluate(el=>el.scrollIntoView({block:'end',behavior:'instant'}));
  await b.p.waitForTimeout(250);
  const longBox=await tall.boundingBox(),pane=await b.screen.locator('.social-group-log').boundingBox();
  assert(longBox.y+longBox.height/2<pane.y,JSON.stringify({longBox,pane}));
  const tx=longBox.x+longBox.width/2,ty=Math.min(longBox.y+longBox.height,pane.y+pane.height)-60;
  await b.p.mouse.move(tx,ty);await b.p.mouse.down();
  await b.p.mouse.move(tx+65,ty,{steps:5});
  await b.screen.locator('[data-reply-drag=armed]').waitFor({timeout:2000});
  await checkCue(b.screen,longBox,ty,1);
  await capture(b,'tall');
  await b.p.mouse.move(tx+12,ty,{steps:4});
  await b.screen.locator('[data-reply-drag=tracking]').waitFor({timeout:2000});
  await b.p.mouse.up();
  assert.equal(await b.screen.locator('.chat-reply:visible,.chat-actions[open]').count(),0);
  originalRow.body='Earlier message 24';
  await source.waitFor({timeout:15000});
  if(process.env.EVERCRAFT_SUSPEND_CONTACT==='1'){
    const draft=b.screen.locator('.chat-dock textarea');
    await draft.fill('Draft stays here');
    const focus=await draft.evaluate(input=>{
      const log=document.querySelector('.social-group-log');
      const touch=(type,...touches)=>log.dispatchEvent(Object.assign(new Event('touch'+type,{bubbles:true}),{touches}));
      const first={identifier:1,clientX:110,clientY:140},second={identifier:2,clientX:110,clientY:250};
      touch('start',first);touch('start',first,second);touch('end',second);
      touch('move',second);touch('end');
      const pinch=document.activeElement===input;
      input.focus({preventScroll:true});
      touch('start',first);window.dispatchEvent(new Event('blur'));
      touch('move',{...first,clientY:168});touch('end');
      const interrupted=document.activeElement===input;
      input.focus({preventScroll:true});
      touch('start',first);touch('move',{...first,clientY:168});touch('end');
      return {pinch,interrupted,dismissed:document.activeElement!==input};
    });
    const box=await source.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    const {mouse}=b.p;
    await mouse.move(x,y);await mouse.down();
    await mouse.move(x+65,y,{steps:5});
    await capture(b,'armed');
    const release=await source.evaluate(el=>{
      const offset=()=>new DOMMatrix(getComputedStyle(el).transform).e;
      const before=offset();
      window.dispatchEvent(new Event('pagehide'));
      return {before,after:offset()};
    });
    await mouse.up();
    await capture(b,'resume');
    const reply=await b.screen.locator('.chat-reply:visible').count();
    if(reply)await b.screen.getByRole('button',{name:'Cancel reply'}).tap();
    await b.p.waitForTimeout(300);
    await mouse.move(x,y);await mouse.down();
    await b.p.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await b.p.waitForTimeout(460);
    await mouse.up();
    await capture(b,'hold-resume');
    const menu=await b.screen.locator('.chat-actions[open]').count();
    console.log('Suspended contacts',JSON.stringify({focus,release,reply,menu}));
    assert.deepEqual(focus,{pinch:true,interrupted:true,dismissed:true});
    assert(release.before>50&&Math.abs(release.after)<1);
    assert.equal(reply+menu,0);
    assert.equal(await draft.inputValue(),'Draft stays here');
    return;
  }
  await hold(b,source,true);
  await hold(b,source);
  await capture(b,'hold');
  // Emulate a panned, magnified visual viewport above a software keyboard.
  assert(await b.screen.locator('.chat-actions[open]').evaluate(async menu=>{
    const v=visualViewport,r=document.querySelector('.chat-selected').getBoundingClientRect();
    const size={width:innerWidth/2,height:innerHeight/5,offsetLeft:Math.max(0,r.left-18),
      offsetTop:Math.max(0,r.bottom-innerHeight/5+8),scale:2};
    const resize=async()=>{
      v.dispatchEvent(new Event('resize'));
      v.dispatchEvent(new Event('scroll'));
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    };
    const original=menu.offsetWidth;
    let fits;
    try{
      for(const [key,value] of Object.entries(size))Object.defineProperty(v,key,{configurable:true,value});
      await resize();
      const m=menu.getBoundingClientRect();
      fits=menu.open&&m.left>=v.offsetLeft+11&&m.top>=v.offsetTop+11&&
        m.right<=v.offsetLeft+v.width-11&&m.bottom<=v.offsetTop+v.height-11&&menu.scrollWidth<=menu.clientWidth+1;
    }finally{
      for(const key of Object.keys(size))delete v[key];
      await resize();
    }
    return fits&&menu.offsetWidth===original;
  }),'message actions fit the visible viewport and recover their width');
  assert(await b.screen.locator('.chat-actions[open] time').isVisible());
  const selected=b.screen.locator('.chat-selected');
  assert.equal(await selected.evaluate(el=>getComputedStyle(el).userSelect||getComputedStyle(el).webkitUserSelect),'none');
  assert.equal(await selected.evaluate(el=>el.dispatchEvent(new Event('selectstart',{bubbles:true,cancelable:true}))),false);
  assert.equal(await b.screen.locator('.chat-actions[open] .chat-delete').count(),0);
  await b.p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copiedText=text;}}}));
  await b.screen.getByRole('button',{name:'Copy',exact:true}).tap();
  assert.equal(await b.p.evaluate(()=>window.copiedText),'Earlier message 24');
  await hold(b,source);
  await b.screen.getByText('Pin for me',{exact:true}).tap();
  assert(await b.screen.locator('.chat-title span:last-child').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'short group title fits beside pin count');
  await b.screen.getByRole('button',{name:'Pinned messages, 1'}).tap();
  const pinnedEntry=b.screen.locator('.hub-personal .hub-result').filter({hasText:'Earlier message 24'});
  assert.match(await pinnedEntry.locator('small').innerText(),/^Mira · /);
  await pinnedEntry.tap();
  // Interrupt an actual menu reply mid-flight. Both layers must move the
  // same distance and the composer must stay fixed through the reversal.
  await hold(b,source);
  const midpoint=await b.screen.getByRole('button',{name:'Reply',exact:true}).evaluate(button=>{
    const slot=document.querySelector('.reply-slot'),form=slot.nextElementSibling;
    const rows=document.querySelector('.social-group-log ol');
    const before=rows.lastElementChild.getBoundingClientRect().bottom;
    const top=form.getBoundingClientRect().top;
    button.click();
    for(const part of [slot,rows])for(const animation of part.getAnimations()){
      animation.pause();animation.currentTime=65;
    }
    const filters=rows.lastElementChild.querySelector('[data-actions]').getAnimations().filter(animation=>
      animation.effect?.getKeyframes().some(frame=>frame.filter)).length;
    return {filters,distance:before-rows.lastElementChild.getBoundingClientRect().bottom,
      visible:top-slot.getBoundingClientRect().top,drift:top-form.getBoundingClientRect().top};
  });
  console.log('Reply movement',midpoint);
  assert.equal(midpoint.filters,0,'reply takes over from the pin highlight');
  assert(midpoint.visible>0&&Math.abs(midpoint.distance-midpoint.visible)<1&&Math.abs(midpoint.drift)<1);
  await capture(b,'interrupted');
  await b.screen.getByRole('button',{name:'Cancel reply',exact:true}).tap();
  await b.screen.locator('.chat-reply').waitFor({state:'hidden',timeout:1500});
  assert(await b.screen.locator('.social-group-log ol').evaluate(el=>!el.getAnimations().length));
  await swipe(b,source);
  await viewportJourney(b,true);
  await b.screen.getByRole('textbox',{name:'Message',exact:true}).fill('See you Friday.');
  await b.screen.getByRole('button',{name:'Send',exact:true}).tap();
  await b.screen.getByText('See you Friday.',{exact:true}).waitFor();
  const groupRetry=b.screen.getByRole('button',{name:'Retry',exact:true});
  await groupRetry.waitFor({timeout:5000});
  await b.p.waitForFunction(el=>el.getBoundingClientRect().height>=44&&el.parentNode.textContent.includes('Delivery unconfirmed'),await groupRetry.elementHandle(),{timeout:3000});
  await capture(b,'group-retry');
  const retrySource=await b.screen.locator('li[data-pending] .chat-quote').elementHandle();
  await b.screen.getByRole('textbox',{name:'Message',exact:true}).fill('At six?');
  await b.screen.getByRole('button',{name:'Send',exact:true}).tap();
  await b.screen.getByText('Waiting for retry',{exact:true}).waitFor({timeout:4000});
  assert(await retrySource.evaluate(el=>el.isConnected));
  assert.equal(messages.length,24);
  await capture(b,'queue');
  await groupRetry.tap();
  await groupRetry.waitFor({state:'detached',timeout:5000});
  await b.p.waitForFunction(()=>!document.querySelector('li[data-pending],li[data-state="pending"]'),null,{timeout:6000});
  assert(!deliveryAttempts.has('group.send'));
  assert.equal(messages[0].body,'At six?');
  assert(messages[1].body.endsWith('See you Friday.'));
  assert.equal(await b.screen.locator('.hub-delivery').count(),0);
  await a.screen.getByText('See you Friday.',{exact:true}).waitFor({timeout:12000});
  assert.match(await log.locator('.chat-quote').textContent(),/Earlier message 24/);
  assert.equal(await a.screen.locator('.chat-pin-count:visible').count(),0);
  await a.screen.getByRole('button',{name:'New messages ↓',exact:true}).waitFor();
  assert.equal(await first.getAttribute('data-stability-fixture'),'same-node');
  assert(Math.abs(await log.evaluate(el=>el.scrollTop)-anchor)<=1);
  await a.screen.getByRole('button',{name:'New messages ↓',exact:true}).tap();
  assert(await log.evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight)<=2);
  assert.equal(await a.screen.getByRole('textbox',{name:'Message',exact:true}).inputValue(),'Still composing');
  async function sharedPin(writer,reader,original){
    const banner=u=>u.screen.locator('.hub-banner');
    assert.equal(await banner(reader).isVisible(),false);
    await hold(writer,original);
    await writer.screen.getByText('Pin for everyone',{exact:true}).tap();
    await banner(writer).waitFor({timeout:5000});
    await banner(reader).waitFor({timeout:14000});
    await banner(reader).tap();
    await reader.screen.locator('.hub-shared .hub-result').tap();
    await reader.screen.locator('.conversation-info[open]').waitFor({state:'detached'});
    await banner(writer).tap();
    await writer.screen.getByText('Unpin for everyone',{exact:true}).tap();
    await banner(reader).waitFor({state:'hidden',timeout:14000});
    await done(writer);
  }
  if(testPins)await sharedPin(b,a,source);
  const groupInput=a.screen.locator('.chat-dock textarea');
  const size=a.p.viewportSize();
  await groupInput.focus();
  await a.p.setViewportSize({...size,height:450});
  await a.p.waitForFunction(()=>document.querySelector('.chat-dock').getBoundingClientRect().bottom<=451);
  const dock=a.screen.locator('.chat-dock');
  const beforeScroll=await dock.boundingBox();
  assert(Math.abs(beforeScroll.y+beforeScroll.height-450)<=2);
  await log.evaluate(el=>{
   for(const [type,clientY] of [['touchstart',150],['touchmove',210]]){
    el.dispatchEvent(Object.assign(new Event(type,{bubbles:true}),{touches:[{clientX:120,clientY}]}));
   }
   el.scrollTop=20;
  });
  assert.equal(await groupInput.evaluate(el=>document.activeElement===el),false);
  assert.equal((await dock.boundingBox()).y,beforeScroll.y);
  await a.p.setViewportSize(size);
  await a.p.waitForFunction(h=>Math.abs(document.querySelector('.chat-dock').getBoundingClientRect().bottom-h)<2,size.height);
  await log.evaluate(el=>el.scrollTop=el.scrollHeight);
  if(testVotes){
    await hold(b,source);
    if(process.env.EVERCRAFT_GROUP_WALL_SHOT)await b.p.screenshot({path:process.env.EVERCRAFT_GROUP_WALL_SHOT+'.quick.png'});
    await b.screen.getByRole('button',{name:'React 🔥',exact:true}).tap();
    const chip=(user,name)=>user.screen.getByRole('button',{name,exact:true});
    await chip(a,'React with 🔥, 1').tap();
    await chip(b,'Remove 🔥, 2').waitFor();
    await chip(b,'View reactions').tap();
    await b.screen.locator('.reaction-list').getByText('Mira',{exact:true}).waitFor();
    await b.screen.locator('.reaction-list').getByText('Remove',{exact:true}).tap();
    await chip(a,'Remove 🔥, 1').tap();
    await b.screen.locator('.reaction-counts').waitFor({state:'detached'});
    assert.equal(reactionRows.size,0);
    await log.evaluate(el=>el.scrollTop=el.scrollHeight);
  }
  await hold(b,source);
  await b.screen.getByText('Forward text',{exact:true}).tap();
  const recipient=b.screen.getByLabel('Send to',{exact:true});
  await recipient.selectOption(owner);
  await hub(b,'Send to friend');
  await b.screen.locator('.conversation-info').getByText('Sent',{exact:true}).waitFor();
  assert.equal(dmRows[0].body,'Earlier message 24');
  await done(b);
  async function revise(writer,reader,selector,original){
    const byText=(user,text)=>user.screen.locator(selector).getByText(text,{exact:true}).first();
    const edited='Revised text';
    await hold(writer,byText(writer,original));
    await writer.screen.locator('.chat-actions[open]').getByText('Edit',{exact:true}).tap();
    await writer.screen.getByLabel('Message text',{exact:true}).fill(edited);
    await hub(writer,'Save changes');
    await byText(writer,edited).waitFor({timeout:5000});
    await byText(reader,edited).waitFor({timeout:14000});
    await hold(writer,byText(writer,edited));
    await writer.screen.locator('.chat-actions[open]').getByText('Remove',{exact:true}).tap();
    await hub(writer,'Remove for everyone');
    await byText(writer,'Message removed').waitFor({timeout:5000});
    await byText(reader,'Message removed').waitFor({timeout:14000});
    assert.equal(await byText(reader,edited).count(),0);
  }
  if(testText)await revise(a,b,'.social-group-log','Earlier message 23');
  // Shared group wallpaper: choosing a photo stays local; an explicit share reaches the other member's open thread
  // on its next foreground refresh; a clear removes it for both; the composer and scroll position are untouched.
  await details(a);await hub(a,'Customize');
  const groupPane=a.screen.locator('.chat-sheet[open]');
  await groupPane.getByText('Chat background',{exact:true}).tap();
  await groupPane.locator('.social-group-background input[type=file]').setInputFiles({name:'fixture.gif',mimeType:'image/gif',buffer:gif});
  await groupPane.getByAltText('Shared wallpaper preview').waitFor();
  assert.equal(groupWrites,0);
  const groupAnchor=await log.evaluate(el=>el.scrollTop);
  await groupPane.getByRole('button',{name:'Share with this group',exact:true}).tap();
  await groupPane.getByText('Shared with this group.',{exact:true}).waitFor();
  assert.equal(groupWrites,1);
  await a.screen.locator('.social-group-log[style*="--dm-shared-wallpaper"]').waitFor();
  await b.p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await b.screen.locator('.social-group-log[style*="--dm-shared-wallpaper"]').waitFor();
  assert.match(await b.screen.locator('.social-group-log').evaluate(el=>getComputedStyle(el).backgroundImage),/linear-gradient.*blob:/);
  if(process.env.EVERCRAFT_GROUP_WALL_SHOT)await b.p.screenshot({path:process.env.EVERCRAFT_GROUP_WALL_SHOT});
  assert.equal(await a.screen.getByRole('textbox',{name:'Message',exact:true}).inputValue(),'Still composing');
  assert(Math.abs(await log.evaluate(el=>el.scrollTop)-groupAnchor)<=1);
  await done(a);await details(b);await hub(b,'Customize');
  await b.screen.getByText('Chat background',{exact:true}).tap();
  await b.screen.getByRole('button',{name:'Clear shared wallpaper',exact:true}).tap();
  await b.screen.getByText('Shared wallpaper cleared.',{exact:true}).waitFor();
  assert.equal(groupWrites,2);
  await a.p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await a.screen.locator('.social-group-log[style*="--dm-shared-wallpaper"]').waitFor({state:'detached'});
  await details(a);
  const arrival=a.screen.locator('.chat-arrival');
  const inject=async seq=>{
    const body='Arrival '+seq;
    messages.unshift({seq,author:friend,body,sent_at:'2026-12-07T04:15:00.000Z'});
    await hub(a,'More actions');await hub(a,'Refresh messages');
    await log.getByText(body,{exact:true}).waitFor();
    await hub(a,'Back to details');
  };
  await hub(a,'Mute chat');await hub(a,'15 minutes');
  await inject(27);
  assert.equal(await arrival.isVisible(),false);
  await a.screen.getByRole('button',{name:/^Mute chat Until/}).tap();await hub(a,'Unmute');
  await inject(28);
  await arrival.waitFor({timeout:2000});
  await done(a);
  await hub(b,'Back to details');await hub(b,'Leave group');
  await b.screen.getByRole('button',{name:'Confirm leave group'}).tap();
  await b.screen.getByText('No group chats yet.',{exact:true}).waitFor();
  assert.equal(await b.screen.getByText('See you Friday.',{exact:true}).count(),0);
  // A departed member keeps no group wallpaper control, and the next read for that member is refused by the Worker.
  assert.equal(await b.screen.getByRole('button',{name:'Share with this group',exact:true}).count(),0);
  assert.equal(await b.screen.locator('.social-group-log').count(),0);
  const bReads=groupReads[friend];
  await b.p.waitForTimeout(4500);
  assert.equal(groupReads[friend],bReads,'no group wallpaper polling after leaving the thread');
  assert.equal(messages.length,28);
  await a.screen.getByRole('button',{name:'All group chats'}).tap();
  await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
  await a.screen.getByRole('button',{name:'New message',exact:true}).waitFor();
  await openDm(a.screen);
  await a.screen.locator('.social-header-avatar img').waitFor();
  await a.screen.locator('.social-bubble-avatar img').first().waitFor();
  const draft=a.screen.getByRole('textbox',{name:'Message',exact:true});
  const original=a.screen.locator('.social-thread .social-message-bubble').getByText('Existing private DM',{exact:true});
  await draft.fill('ab');
  await draft.evaluate(e=>e.setSelectionRange(1,1));
  await choose(a);
  await picker(a).getByRole('button',{name:'Skin tone',exact:true}).tap();
  await picker(a).getByRole('button',{name:'Medium dark skin tone'}).tap();
  await picker(a).getByPlaceholder('Search emojis').fill('thumbs up');
  await picker(a).getByRole('button',{name:'thumbs up',exact:true}).tap();
  assert.equal(await draft.inputValue(),'a👍🏾b');
  await draft.fill('');
  await choose(a);
  await picker(a).locator('.emoji-all').waitFor();
  assert((await picker(a).locator('.emoji-grid button').count())>80);
  await capture(a,'recent');
  await picker(a).getByText('👍🏾',{exact:true}).first().tap();
  await a.screen.getByRole('button',{name:'Send',exact:true}).tap();
  await a.screen.locator('[data-message-id] [data-emoji=one]').getByText('👍🏾',{exact:true}).waitFor();
  await draft.fill('👩🏾‍💻🇨🇦');
  await a.screen.getByRole('button',{name:'Send',exact:true}).tap();
  await a.screen.locator('[data-message-id] [data-emoji=few]').waitFor();
  if(testVotes){
    await hold(a,original);
    await a.screen.getByRole('button',{name:'More reactions'}).tap();
    await picker(a).getByRole('button',{name:'Smileys & Emotion'}).tap();
    if(process.env.EVERCRAFT_GROUP_WALL_SHOT)await a.p.screenshot({path:process.env.EVERCRAFT_GROUP_WALL_SHOT+'.picker.png'});
    await picker(a).getByPlaceholder('Search emojis').fill('rocket');
    await picker(a).getByRole('button',{name:'rocket',exact:true}).tap();
    await a.screen.getByRole('button',{name:'Remove 🚀, 1'}).waitFor();
    await hold(a,original);
    rejectNext=true;
    await a.screen.getByRole('button',{name:'React 😂',exact:true}).tap();
    await a.screen.getByText('Couldn’t save reaction. Try again.').waitFor();
    await a.screen.getByRole('button',{name:'Remove 🚀, 1'}).waitFor();
  }
  await hold(a,original);
  await a.screen.getByText('Pin for me',{exact:true}).tap();
  await details(a);
  await capture(a,'details');
  await hub(a,'Nicknames');
  const chatName=a.screen.getByLabel('Chat nickname · this device');
  await chatName.fill('Table captain');
  await hub(a,'Save nickname');
  assert.equal(await a.screen.locator('.social-thread-name').textContent(),'Table captain');
  await details(a);
  await a.screen.locator('.hub-hero small').filter({hasText:'Rowan'}).waitFor();
  await hub(a,'Nicknames');
  await chatName.fill('');await hub(a,'Save nickname');
  assert.equal(await a.screen.locator('.social-thread-name').textContent(),'Rowan');
  await details(a);
  await hub(a,'Search');
  const messageQuery=a.screen.getByRole('searchbox',{name:'Search conversation',exact:true});
  assert(await messageQuery.evaluate(el=>document.activeElement===el));
  await messageQuery.fill('EXISTING   private');
  const hit=a.screen.locator('.hub-matches mark');
  assert.equal(await hit.textContent(),'Existing private');
  await hub(a,'From me');
  assert.equal(await hit.count(),0);
  await hub(a,'From others');
  assert.equal(await hit.count(),1);
  await capture(a,'direct-search');
  await messageQuery.focus();
  await a.p.keyboard.press('Shift+Tab');await a.p.keyboard.press('Tab');
  assert(await messageQuery.evaluate(el=>document.activeElement===el));
  await a.p.keyboard.press('Enter');
  await a.screen.locator('.conversation-info[open]').waitFor({state:'detached'});
  await original.waitFor();
  assert(await original.evaluate(el=>document.activeElement===el.closest('[data-actions]')));
  await details(a);await hub(a,'Search');
  assert.equal(await messageQuery.inputValue(),'');
  await hub(a,'Back to details');
  await hub(a,'Pinned messages');
  await a.screen.getByText('Personal pins · 1').waitFor();
  await a.screen.getByText('Unpin',{exact:true}).tap();
  await done(a);
  await hold(a,original);
  await a.screen.getByText('Reply',{exact:true}).tap();
  await a.screen.locator('.reply-slot').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  await draft.fill('Keep this draft');
  const closing=await a.screen.locator('.reply-slot').evaluate((el,record)=>{
    el.querySelector('[aria-label="Cancel reply"]').click();
    if(record){
      const exit=el.getAnimations()[0];
      exit.pause();exit.currentTime=35;
    }
    return {visible:!!el.firstChild.offsetHeight,locked:el.firstChild.hasAttribute('inert'),height:el.offsetHeight};
  },!!process.env.EVERCRAFT_SOCIAL_EVIDENCE);
  console.log('Closing reply',closing);
  if(process.env.EVERCRAFT_SOCIAL_EVIDENCE){
    await capture(a,'closing');
    await a.screen.locator('.reply-slot').evaluate(el=>el.getAnimations()[0].play());
  }
  assert(closing.visible&&closing.locked&&closing.height>0);
  await a.screen.locator('.chat-reply').waitFor({state:'hidden',timeout:1200});
  assert.equal(await draft.inputValue(),'Keep this draft');
  assert(await draft.evaluate(el=>document.activeElement===el&&el.maxLength===2000));
  await draft.fill('');
  await interruptGesture(a,original);
  await swipe(a,original);
  await viewportJourney(a,false);
  await capture(a,'reply');
  assert(await a.screen.locator('.reply-slot').evaluate(el=>el.offsetHeight===el.firstChild.offsetHeight));
  assert.equal(await a.screen.locator('.chat-reply').evaluate(el=>getComputedStyle(el).borderBottomWidth),'0px');
  const replyControl=await a.screen.locator('.reply-source').elementHandle();
  await draft.fill('Reply test');
  await a.screen.getByRole('button',{name:/Existing private DM.*Show original message/}).tap();
  assert.equal(await draft.inputValue(),'Reply test');
  assert(await replyControl.evaluate(el=>el.isConnected));
  await original.waitFor();
  await a.screen.getByRole('button',{name:'Send',exact:true}).tap();
  await a.screen.locator('[data-message-id] .chat-quote').first().waitFor();
  assert.match(await a.screen.locator('.chat-quote').first().innerText(),/Existing private DM/);
  if(process.env.EVERCRAFT_GROUP_WALL_SHOT)await a.p.screenshot({path:process.env.EVERCRAFT_GROUP_WALL_SHOT+'.dm.png'});
  await a.p.emulateMedia({reducedMotion:'reduce'});
  await swipe(a,a.screen.getByText('Reply test',{exact:true}).last(),-1);
  assert(await replyControl.evaluate(el=>el.isConnected&&el.innerText.includes('Reply test')));
  await draft.evaluate(el=>el.blur());
  await a.screen.getByRole('button',{name:'Cancel reply',exact:true}).tap();
  assert(await draft.evaluate(el=>document.activeElement!==el),'touch cancel must not reopen the keyboard');
  assert(await replyControl.evaluate(el=>el.isConnected&&!el.textContent&&!el.hasAttribute('aria-label')));
  await a.p.emulateMedia({reducedMotion:'no-preference'});
  await draft.focus();
  const viewport=a.p.viewportSize();
  await a.p.setViewportSize({...viewport,height:450});
  await a.p.waitForFunction(()=>document.querySelector('.social-composer').getBoundingClientRect().bottom<=window.visualViewport.height+2);
  await a.p.setViewportSize(viewport);
  await checkGrowth(draft);
  await draft.fill(cardURL);
  await a.screen.getByRole('button',{name:'Send',exact:true}).tap();
  const link=a.screen.locator('.social-thread a.chat-link-card').first();
  await link.waitFor();assert.equal(await link.getAttribute('href'),cardURL);
  assert.equal(await link.getAttribute('referrerpolicy'),'no-referrer');
  await capture(a,'card-link');
  await details(a);await hub(a,'Media, links and files');await hub(a,'Links');
  await a.screen.locator('.hub-results a.chat-link-card').first().waitFor();
  await a.screen.locator('.hub-origin').first().tap();
  await a.screen.locator('.conversation-info[open]').waitFor({state:'detached'});
  // Inspect the running animation before screenshot encoding can outlast it.
  assert(await link.evaluate(el=>{
    const row=el.closest('li'),target=row.querySelector('.social-message-bubble');
    const text=el.querySelector('span');
    return target.getAnimations().some(a=>a.effect.getKeyframes().some(f=>f.filter))&&
      !row.getAnimations().some(a=>a.effect.getKeyframes().some(f=>f.backgroundColor))&&
      text.offsetHeight<=Math.ceil(3*parseFloat(getComputedStyle(text).lineHeight));
  }));
  await capture(a,'link-return');
  await draft.fill('Regular DM still sends');
  await a.screen.getByRole('button',{name:'Send',exact:true}).tap();
  await a.screen.getByText('Regular DM still sends',{exact:true}).waitFor();
  const dmRetry=a.screen.getByRole('button',{name:'Retry',exact:true});
  await dmRetry.waitFor({timeout:5000});
  await a.p.waitForFunction(el=>el.getBoundingClientRect().height>=44&&el.parentNode.textContent.includes('Delivery unconfirmed'),await dmRetry.elementHandle(),{timeout:3000});
  await capture(a,'dm-retry');
  await dmRetry.tap();
  await dmRetry.waitFor({state:'detached',timeout:5000});
  await a.p.waitForFunction(()=>!document.querySelector('li[data-pending],li[data-state="pending"]'),null,{timeout:6000});
  assert(!deliveryAttempts.has('messages.send'));
  await a.screen.locator('.social-dm-attachment input').setInputFiles({name:'fixture.gif',mimeType:'image/gif',buffer:gif});
  await a.screen.getByText('GIF ready to send.').waitFor();
  await draft.fill('A fixture GIF');
  await a.screen.getByRole('button',{name:'Send',exact:true}).tap();
  // No tap to view: the private media shows at once (local copy first, then the server's own copy).
  assert.equal(await draft.isEnabled(),true);
  await a.screen.getByAltText('Message attachment').waitFor();
  await a.p.waitForFunction(()=>document.querySelector('[data-message-id] .social-message-bubble:has(img)') && getComputedStyle(document.querySelector('[data-message-id] .social-message-bubble:has(img)')).backgroundImage==='none');
  const media=a.screen.getByAltText('Message attachment');
  await capture(a,'media');
  await details(a);await hub(a,'Media, links and files');
  const tiles=a.screen.locator('.hub-media-grid .hub-tile');
  await tiles.first().waitFor();
  const firstTile=await tiles.first().elementHandle();
  const earlier={id:id(58),sender:friend,body:'Earlier GIF',has_attachment:true,sent_at:'2026-12-07T04:00:58.000Z'};
  thumbBytes=Buffer.from(await a.p.evaluate(()=>document.createElement('canvas').toDataURL('image/jpeg').split(',')[1]),'base64');
  const denied={id:id(59),sender:friend,body:'Expired preview',has_attachment:true,sent_at:'2026-12-07T04:00:57.000Z'};
  dmRows.splice(1,0,earlier,denied);
  const restricted=a.screen.locator('.hub-tile[data-media-id="'+id(59)+'"]');
  await restricted.locator('img').waitFor({timeout:13000});
  const preview=await restricted.locator('img').getAttribute('src');
  await restricted.tap();
  await a.screen.locator('.chat-viewer[open]').waitFor();
  denyFull();
  await a.screen.locator('.chat-viewer[open]').waitFor({state:'detached'});
  await restricted.waitFor({state:'detached'});
  assert.equal(await a.p.evaluate(async url=>{try{await fetch(url);return true;}catch{return false;}},preview),false);
  denied.has_attachment=false;
  await tiles.nth(1).locator('img').waitFor({timeout:13000});
  assert(await firstTile.evaluate(el=>el.isConnected));
  assert(await tiles.first().evaluate(el=>Math.abs(el.clientWidth-el.clientHeight)<2&&el.clientWidth<innerWidth*.34));
  assert.equal(await arrival.isVisible(),false,'backfilled history must not announce an arrival');
  await capture(a,'gallery');
  await tiles.first().tap();
  const count=a.screen.locator('.chat-media-count');
  await count.waitFor();assert.equal(await count.textContent(),'1 of 2');
  const viewing=a.screen.locator('.chat-viewer[open] img:not(.chat-adjacent)');
  const latestUrl=await viewing.getAttribute('src');
  await a.p.keyboard.press('ArrowRight');
  assert.equal(await count.textContent(),'2 of 2');
  const earlierUrl=await viewing.getAttribute('src');
  assert.notEqual(earlierUrl,latestUrl);
  await a.p.keyboard.press('ArrowLeft');
  assert.equal(await viewing.getAttribute('src'),latestUrl);
  await viewing.evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)));
  await a.p.mouse.move(270,295);await a.p.mouse.down();
  const adjacent=a.screen.locator('.chat-adjacent');
  await a.p.mouse.move(340,295,{steps:4});
  assert.equal(await adjacent.count(),0);
  assert((await viewing.boundingBox()).x<48);
  await a.p.mouse.move(90,295,{steps:6});
  await adjacent.waitFor();
  assert.equal(await adjacent.getAttribute('src'),earlierUrl);
  const left=await viewing.boundingBox(),right=await adjacent.boundingBox();
  assert(Math.abs(left.x+180)<2&&Math.abs(right.x-left.x-left.width-12)<2);
  await capture(a,'page-drag');
  await a.p.mouse.move(248,295,{steps:4});await a.p.mouse.up();
  await adjacent.waitFor({state:'detached'});
  assert.equal(await count.textContent(),'1 of 2');
  await a.p.mouse.move(270,295);await a.p.mouse.down();
  await a.p.mouse.move(90,295,{steps:6});await a.p.mouse.up();
  await adjacent.waitFor({state:'detached'});
  assert.equal(await viewing.getAttribute('src'),earlierUrl);
  assert.equal(await count.textContent(),'2 of 2');
  // Revocation during a drag must discard both images before pointer release.
  await a.p.mouse.move(90,295);await a.p.mouse.down();
  await a.p.mouse.move(240,295,{steps:5});await adjacent.waitFor();
  assert.equal(await adjacent.getAttribute('src'),latestUrl);
  earlier.has_attachment=false;
  await viewing.waitFor({state:'detached',timeout:13000});
  await adjacent.waitFor({state:'detached'});
  await a.p.mouse.up();
  await a.screen.locator('.chat-viewer img[src]').waitFor({state:'detached'});
  assert.equal(await tiles.count(),1);
  assert(await firstTile.evaluate(el=>el.isConnected));
  await hub(a,'Files');
  await a.screen.locator('.hub-results .hub-result').filter({hasText:'A fixture GIF'}).waitFor();
  await hub(a,'Media');
  await tiles.first().tap();
  await a.screen.getByRole('button',{name:'Close attachment'}).tap();
  await done(a);
  await media.tap();
  const full=a.screen.locator('.chat-viewer[open] img:not(.chat-adjacent)');
  await full.waitFor();
  assert.equal(await full.getAttribute('src'),await media.getAttribute('src'));
  assert.equal(await a.screen.locator('.chat-actions[open]').count(),0);
  assert(await a.screen.locator('.chat-viewer[open] .chat-pager').isHidden(),'no navigation for a single attachment');
  await capture(a,'viewer');
  // A bounding box during the thumbnail transition is not the zoom surface.
  // Synchronize on the actual animations and deliberately pinch off center.
  await full.evaluate(el=>Promise.allSettled(el.closest('dialog').getAnimations({subtree:true}).map(a=>a.finished)));
  const rect=await full.boundingBox(),cx=rect.x+rect.width/2+18,cy=rect.y+rect.height/2;
  const reading=await a.screen.locator('.social-scrollbox').evaluate(el=>el.scrollTop);
  const appScale=await a.p.evaluate(()=>visualViewport.scale);
  if(!process.env.WEBKIT){
    const session=await a.ctx.newCDPSession(a.p);
    const pinch=(type,d)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:d?[{x:cx-d,y:cy,id:1},{x:cx+d,y:cy,id:2}]:[]});
    await pinch('touchStart',32);
    for(let d=40;d<=96;d+=8)await pinch('touchMove',d);
    await pinch('touchEnd',0);
    await session.detach();
  }else{
    // WebKit's automation API has no two-contact injection. Exercise the same pointer handler.
    await full.evaluate((el,{cx,cy})=>{
      function pointer(type,id,x){el.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:id,clientX:x,clientY:cy,bubbles:true,button:0}));}
      pointer('pointerdown',1,cx-32);pointer('pointerdown',2,cx+32);
      pointer('pointermove',1,cx-96);pointer('pointermove',2,cx+96);
      pointer('pointerup',1,cx-96);pointer('pointerup',2,cx+96);
    },{cx,cy});
  }
  const matrix=()=>full.evaluate(el=>{const m=new DOMMatrix(getComputedStyle(el).transform);return [m.a,m.e,m.f];});
  const [scale,initialX]=await matrix();
  assert(scale>2.5,'two contacts zoom just the attachment');
  assert.equal(await a.p.evaluate(()=>visualViewport.scale),appScale);
  await a.p.mouse.move(cx,cy);await a.p.mouse.down();
  await a.p.mouse.move(cx+55,cy+100,{steps:5});await a.p.mouse.up();
  const [endScale,endX]=await matrix();
  assert.equal(endScale,scale);
  assert(Math.abs(endX-initialX-55)<=2,'drag follows the finger from the existing zoom offset');
  await capture(a,'zoom');
  await a.p.keyboard.press('0');
  assert.equal((await matrix())[0],1);
  const pull=async dy=>{
    await a.p.mouse.move(cx,cy);await a.p.mouse.down();
    await a.p.mouse.move(cx,cy+dy,{steps:6});await a.p.mouse.up();
  };
  for(const dy of [-96,35]){
    await pull(dy);
    await full.evaluate(async el=>{
      const animations=el.closest('dialog').getAnimations({subtree:true});
      await Promise.race([
        Promise.all(animations.map(animation=>animation.finished)),
        new Promise((_,reject)=>setTimeout(()=>reject(Error('Media return stalled')),1500))
      ]);
    });
    assert(await full.isVisible());
  }
  const shade=()=>full.evaluate(el=>Number(getComputedStyle(el.parentNode.querySelector('.chat-shade')).opacity));
  assert.equal(await shade(),1);
  assert(await full.evaluate(el=>{const layer=el.parentNode.querySelector('.chat-shade');return getComputedStyle(layer).visibility==='visible'&&!getComputedStyle(layer).transitionProperty.includes('opacity')&&!layer.textContent&&layer.offsetHeight===el.parentNode.clientHeight&&getComputedStyle(layer).backgroundColor==='rgb(6, 7, 9)';}));
  await a.p.mouse.move(cx,cy);await a.p.mouse.down();
  await a.p.mouse.move(cx,cy+36,{steps:3});
  const partial=await shade();
  await a.p.mouse.move(cx,cy+118,{steps:6});
  assert(partial<1&&partial>await shade()&&await shade()>0);
  assert.equal(await full.evaluate(el=>getComputedStyle(el).opacity),'1');
  await capture(a,'pull');
  await a.p.mouse.up();await full.waitFor({state:'hidden',timeout:2000});
  assert.equal(await a.screen.locator('.social-scrollbox').evaluate(el=>el.scrollTop),reading);
  await media.tap();await full.waitFor();
  await a.screen.getByRole('button',{name:'Close attachment'}).tap();
  // Stress the transition from a modal hold to a moving thread. Chromium
  // could leave the entire visible list unreachable after several cycles.
  for(const delay of testVotes?[0,50,120,145,180,0,50,120]:[0]){
    await hold(a,media);
    await a.screen.getByText('Reply',{exact:true}).tap();
    await a.screen.getByRole('button',{name:'Cancel reply',exact:true}).tap();
    if(delay)await a.p.waitForTimeout(delay);
    await media.tap();await full.waitFor();await full.tap();
    await full.waitFor({state:'hidden'});
  }
  assert.equal(await a.screen.getByRole('button',{name:'Delete attachment'}).count(),0);
  await hold(a,media);
  await a.screen.getByRole('button',{name:'Delete attachment'}).tap();
  await a.screen.getByAltText('Message attachment').waitFor({state:'detached'});
  await a.screen.getByLabel('Chat background',{exact:true}).tap();
  await a.screen.locator('section section input[type=file]').setInputFiles({name:'fixture.gif',mimeType:'image/gif',buffer:gif});
  const share=a.screen.getByRole('button',{name:'Set for everyone',exact:true});
  await a.screen.getByAltText('Shared wallpaper preview').waitFor();
  assert.equal(wallRevision,0);
  await draft.fill('Unsent DM while sharing');
  await share.tap();
  await a.screen.getByText('Shared with this chat.',{exact:true}).waitFor();
  await b.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
  await b.p.emulateMedia({reducedMotion:'reduce'});
  const still=b.p.waitForResponse(r=>r.url().includes('/peer-avatar/')&&r.url().endsWith('/still'));
  await openDm(b.screen);
  assert.equal((await still).status(),200);
  await b.screen.locator('.social-header-avatar img').waitFor();
  if(testVotes)await b.screen.getByRole('button',{name:'React with 🚀, 1'}).waitFor();
  avatarRevoked=true;
  await b.p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await b.screen.locator('.social-header-avatar img').waitFor({state:'detached'});
  await b.screen.locator('.social-scrollbox[style*="--dm-shared-wallpaper"]').waitFor();
  await a.screen.locator('.social-scrollbox[style*="--dm-shared-wallpaper"]').waitFor();
  assert.equal(await draft.inputValue(),'Unsent DM while sharing');
  await a.screen.getByRole('button',{name:'Clear shared background',exact:true}).tap();
  await a.screen.getByText('Shared wallpaper cleared.',{exact:true}).waitFor();
  await b.p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await b.screen.locator('.social-scrollbox[style*="--dm-shared-wallpaper"]').waitFor({state:'detached'});
  if(testPins||testText)await a.screen.getByLabel('Chat background',{exact:true}).tap();
  if(testPins)await sharedPin(a,b,original);
  if(testText)await revise(a,b,'.social-thread','Regular DM still sends');
  await details(b);await hub(b,'Search');
  await b.screen.getByRole('searchbox',{name:'Search conversation',exact:true}).fill('Existing private DM');
  await b.screen.locator('.hub-matches mark').first().waitFor();
  revokeDirect=true;
  await b.p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await b.screen.getByText('This conversation isn’t available.',{exact:true}).waitFor({timeout:10000});
  assert.equal(await b.screen.locator('.social-thread,.conversation-info,.chat-dock').count(),0);
  await capture(b,'direct-denied');
  await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
  backlog=true;
  messages=Array.from({length:65},(_,i)=>({
    seq:229-i*2,author:friend,body:'Unread '+(229-i*2),sent_at:'2026-12-07T04:00:00.000Z'
  }));
  messages[1].body+=' '+cardURL;
  messages[23].body='↪ [101]\nUnread 183';
  await a.screen.getByRole('button',{name:'Group chats',exact:true}).tap();
  const openUnread=()=>a.screen.getByRole('button',{name:'Friday crew · 65 unread'}).tap();
  await openUnread();
  const firstUnread=log.getByText('Unread 101',{exact:true});
  await firstUnread.waitFor();
  assert.equal(await a.screen.getByText('Unread 229',{exact:true}).count(),0);
  assert.equal(await log.evaluate(el=>el.scrollTop),0);
  assert.equal(marked,0);
  const composer=a.screen.getByRole('textbox',{name:'Message',exact:true});
  await composer.fill('Kept while reopening');
  await details(a);await hub(a,'Media, links and files');
  await hub(a,'Newer');
  const entry=a.screen.locator('.hub-source a.chat-link-card');
  await entry.waitFor();
  assert.equal(await entry.getAttribute('href'),cardURL);
  await capture(a,'group-links');
  await a.screen.locator('.hub-origin').tap();
  await log.getByText('Unread 227 '+cardURL,{exact:true}).waitFor();
  await a.screen.getByRole('button',{name:'Return to conversation'}).tap();
  await firstUnread.waitFor();
  assert.equal(marked,0);
  await details(a);await hub(a,'Search');
  await messageQuery.fill('unread');
  assert.equal(await hit.count(),30);
  const firstMatch=await hit.first().elementHandle();
  await hub(a,'More results');
  assert.equal(await hit.count(),40);
  assert(await firstMatch.evaluate(el=>el.isConnected));
  await hub(a,'From me');assert.equal(await hit.count(),0);
  await hub(a,'From others');assert.equal(await hit.count(),30);
  await messageQuery.fill('unread 101');
  assert.equal(await hit.textContent(),'Unread 101');
  await capture(a,'group-search');
  await messageQuery.fill('Unread 229');
  await hub(a,'Newer');
  await hit.waitFor();
  assert.equal(await hit.textContent(),'Unread 229');
  await capture(a,'group-newer');
  assert.equal(await log.getByText('Unread 229',{exact:true}).count(),0);
  await hub(a,'Earlier');
  await hit.waitFor({state:'detached'});
  await messageQuery.fill('Unread 101');
  await hit.waitFor();
  await hub(a,'Current');
  await messageQuery.fill('Unread 229');
  await hub(a,'Newer');await hit.waitFor();
  rejectHistoryTarget=true;
  await hit.tap();
  await a.screen.getByText('Message changed or unavailable.',{exact:true}).waitFor();
  assert.equal(marked,0);
  assert.equal(await log.getByText('Unread 229',{exact:true}).count(),0);
  await hub(a,'Current');await hub(a,'Newer');await hit.waitFor();
  await hit.tap();
  await a.screen.locator('.conversation-info[open]').waitFor({state:'detached'});
  await log.getByText('Unread 229',{exact:true}).waitFor();
  assert.equal(marked,0);
  assert.equal(await composer.inputValue(),'Kept while reopening');
  await a.screen.getByRole('button',{name:'Return to conversation'}).tap();
  await firstUnread.waitFor();
  assert.equal(await log.evaluate(el=>el.scrollTop),0);
  assert.equal(marked,0);
  await details(a);await hub(a,'Search');
  await messageQuery.fill('Unread 101');
  await hit.tap();
  await a.screen.locator('.conversation-info[open]').waitFor({state:'detached'});
  assert.equal(marked,0);
  assert.equal(await composer.inputValue(),'Kept while reopening');
  await a.screen.getByRole('button',{name:'All group chats'}).tap();
  await openUnread();
  await firstUnread.waitFor();
  assert.equal(await composer.inputValue(),'Kept while reopening');
  assert.equal(await log.evaluate(el=>el.scrollTop),0);
  assert.equal(marked,0);
  await hold(a,firstUnread);
  await a.screen.getByText('Pin for me',{exact:true}).tap();
  await log.evaluate(el=>el.dispatchEvent(new Event('wheel')));
  await a.p.waitForFunction(()=>document.querySelector('.social-group-log')?.scrollTop===0);
  // Continue reading stays hidden until the reader reaches the newest loaded row (40 rows, ~4000 px here).
  assert.equal(await a.screen.getByRole('button',{name:'Continue reading'}).isVisible(),false);
  for(let i=0;i<200&&!await a.screen.getByRole('button',{name:'Continue reading'}).isVisible();i++){
    await log.evaluate(el=>{el.scrollTop+=35;el.dispatchEvent(new Event('scroll'));});
  }
  await a.screen.getByRole('button',{name:'Continue reading'}).tap();
  await a.screen.getByText('Unread 181',{exact:true}).waitFor();
  assert(marked<181);
  assert.equal(await composer.inputValue(),'Kept while reopening');
  const earlierReply=log.getByRole('button',{name:'View earlier message'});
  await earlierReply.tap();
  await firstUnread.waitFor();
  await a.screen.getByRole('button',{name:'Return to conversation'}).tap();
  await log.getByText('Unread 181',{exact:true}).waitFor();
  assert.equal(await composer.inputValue(),'Kept while reopening');
  const beforePersonalJump=marked;
  await details(a);await hub(a,'Pinned messages');
  await a.screen.getByRole('button',{name:'Find original message'}).tap();
  await firstUnread.waitFor();
  await a.screen.getByRole('button',{name:'Return to conversation'}).tap();
  await log.getByText('Unread 181',{exact:true}).waitFor();
  assert.equal(marked,beforePersonalJump);
  assert.equal(await composer.inputValue(),'Kept while reopening');
  assert.equal(sharedPins.has('group101'),false);
  if(testPins){
    for(const m of messages)sharedPins.set('group'+m.seq,true);
    await details(a);await hub(a,'Pinned messages');
    await a.screen.getByRole('button',{name:'More pins'}).tap();
    await a.screen.locator('.hub-shared .hub-result').nth(64).waitFor();
    const oldPin=a.screen.locator('.hub-shared .hub-result').filter({hasText:'Unread 101'});
    await oldPin.tap();
    await a.screen.locator('.conversation-info[open]').waitFor({state:'detached'});
    await firstUnread.waitFor();
    const lastMark=marked;
    await a.screen.getByRole('button',{name:'Return to conversation'}).tap();
    await log.getByText('Unread 181',{exact:true}).waitFor();
    assert.equal(marked,lastMark);
    assert.equal(await composer.inputValue(),'Kept while reopening');
  }
  await details(a);await hub(a,'Search');
  await messageQuery.fill('Unread 181');
  await hit.waitFor();
  revokeHistory=true;
  await hub(a,'Earlier');
  await a.screen.getByText('This group is no longer available.',{exact:true}).waitFor();
  await log.waitFor({state:'detached'});
  assert.equal(await a.screen.locator('.conversation-info').count(),0);
  assert.equal(await a.screen.getByText('Unread 181',{exact:true}).count(),0);
  await capture(a,'history-denied');
  console.log('Installed Home → Social → Messages: gated fallback; combined iPhone and Pixel fixtures exercised group unread, text DMs, attachment upload/read/delete, peer avatars, and shared wallpaper (1:1 and group).');
 }finally{await Promise.all(browser.contexts().map(ctx=>ctx.close()));await browser.close();await closed.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
