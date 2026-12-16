/* Installed shell journey; all account and Worker requests intercepted. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const HOME='https://evercrafting.github.io/evercraft-prototype/';
const BROKER='https://evercraft-owner-social.evercraft-app.workers.dev';
const key='evercraft:installed-pilot:v1:session',root=process.cwd();
const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=id(1),friend=id(2),group=id(3),invite=id(4);
const names={[owner]:'Mira',[friend]:'Rowan'};
const dmRows=[{id:id(55),sender:friend,body:'Existing private DM',sent_at:'2026-12-07T04:00:00.000Z',read_at:'2026-12-07T04:00:00.000Z'}];
const gif=Buffer.from('R0lGODlhIAAgAPAAAIfO6wAAACH5BAAAAAAALAAAAAAgACAAAAIehI+py+0Po5y02ouz3rz7D4biSJbmiabqyrbuC5sFADs=','base64');
const testVotes=process.env.EVERCRAFT_REACTION_FIXTURE==='1';
const reactionRows=new Map();
let rejectNext=false;
let shared,wallRevision=0,privateCalls=0,avatarRevoked=false;
let groupShared=null,groupRevision=0,groupWrites=0,groupReads={};
let created=false,active=false, backlog=false, marked=0, messages=[],calls=[];
const types={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.html':'text/html','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
(async()=>{
 const capture=async(user,name)=>{
   if(!process.env.EVERCRAFT_SOCIAL_EVIDENCE)return;
   await user.p.waitForTimeout(260);
   await user.p.screenshot({path:process.env.EVERCRAFT_SOCIAL_EVIDENCE+'-'+name+'.png'});
 };
 const browser=process.env.WEBKIT?await webkit.launch({executablePath:process.env.WEBKIT_BIN}):await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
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
    if(u.origin===new URL(HOME).origin&&u.pathname.startsWith('/evercraft-prototype/')){
     const file=path.resolve(assets,u.pathname.slice('/evercraft-prototype/'.length)||'index.html');
     if(!file.startsWith(assets+path.sep))return route.abort();
     if(testVotes&&enable&&file.endsWith('/reaction-release.mjs'))
       return route.fulfill({contentType:'application/javascript',body:'export const reactionsReleased=true;'});
     if(!enable&&file.endsWith('/group-dm-release.mjs'))
       return route.fulfill({contentType:'application/javascript',body:(await fs.readFile(file,'utf8')).replace('messagingBundleReleased = true','messagingBundleReleased = false')});
     try{return route.fulfill({body:await fs.readFile(file),contentType:types[path.extname(file)]||'application/octet-stream'});}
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
      if(req.method()==='POST'){
       dmRows.unshift({id:id(57),sender:viewer,body:'A fixture GIF',has_attachment:true,sent_at:'2026-12-07T04:01:00.000Z'});
       return route.fulfill({headers,json:{messageId:id(57)}});
      }
      if(req.method()==='DELETE'){dmRows[0].has_attachment=false;return route.fulfill({status:204,headers});}
      return route.fulfill({headers,contentType:'image/gif',body:gif});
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
    let data;
    switch(p.action){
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
    case 'friends.read':data=[person];break;
    case 'messages.list':data=[{peer,display_name:names[peer],body:'Existing private DM',sent_at:dmRows[0].sent_at}];break;
    case 'messages.thread':
      data=serverHasBundle?dmRows.map(row=>({has_attachment:false,...row})):dmRows;
      break;
    case 'messages.read':data=null;break;
    case 'messages.send':data=id(60+dmRows.length);dmRows.unshift({id:data,sender:viewer,client_id:p.id,body:p.body,sent_at:'2026-12-07T04:02:00.000Z'});break;
    case 'inbox.read':data=[];break;
    case 'group.list':data=current?[backlog?{...list,unread:65,first_unread:101}:list]:[];break;
    case 'group.pending':data=created&&!active&&viewer===friend?[{invite_id:invite,group_id:group,inviter:owner,expires_at:'2026-12-07T10:00:00.000Z',title:list.title,inviter_display_name:names[owner]}]:[];break;
    case 'group.create':assert.equal(viewer,owner);assert.deepEqual(p.peers,[friend]);assert.equal(p.title,list.title);created=true;data=group;break;
    case 'group.accept':
      assert.equal(viewer,friend);assert.equal(p.invite_id,invite);active=true;data=group;
      messages=Array.from({length:24},(_,i)=>({seq:24-i,author:owner,body:'Earlier message '+(24-i),sent_at:'2026-12-07T04:00:00.000Z'}));
      break;
    case 'group.members':if(!current)return unavailable();data=[owner,...(active?[friend]:[])].map(user_id=>({user_id,display_name:names[user_id]}));break;
    case 'group.read':if(!current)return unavailable();data=backlog?messages.filter(row=>p.from===undefined||row.seq>=p.from)
      .slice(p.from===undefined?0:-41):messages;break;
    case 'group.mark':if(!current)return unavailable();if(backlog)marked=Math.max(marked,p.seq);data=null;break;
    case 'group.send':if(!current)return unavailable();data=messages.length+1;messages.unshift({seq:data,author:viewer,body:p.body,sent_at:'2026-12-07T04:00:00.000Z'});break;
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
     const sc=document.querySelector('#staging-friends');
     const events=new AbortController();
     const sample=now=>{frames.push(now);if(!events.signal.aborted)requestAnimationFrame(sample);};
     requestAnimationFrame(sample);
     sc.addEventListener('pointermove',()=>{
       const t=performance.now();
       requestAnimationFrame(()=>latencies.push(performance.now()-t));
     },{signal:events.signal});
     window.endSample=()=>{
       events.abort();
       const deltas=frames.slice(1).map((n,i)=>n-frames[i]);
       const median=a=>Math.round(a.sort((a,b)=>a-b)[a.length>>1]*10)/10;
       return {frames:frames.length,medianFrameMs:median(deltas),over34ms:deltas.filter(n=>n>34).length,moveToRafMs:median(latencies),worstFrameMs:Math.round(Math.max(...deltas))};
     };
   });
   const r=await el.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
   const session=process.env.WEBKIT?null:await ctx.newCDPSession(p);
   const touch=(type,dx)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+direction*dx,y}]});
   if(session)await touch('touchStart',0);
   else{await p.mouse.move(x,y);await p.mouse.down();}
   for(const dx of [10,19,30,43,55,66,82]){
     if(session)await touch('touchMove',dx);
     else await p.mouse.move(x+direction*dx,y);
     await p.waitForTimeout(22);
   }
   assert.equal(await screen.locator('[data-swipe][data-ready=true]').count(),1);
   assert((await el.boundingBox()).x*direction-r.x*direction>50);
   if(session){await touch('touchEnd');await session.detach();}
   else await p.mouse.up();
   await screen.locator('.chat-reply strong').waitFor({timeout:2000});
   assert(await screen.locator('.chat-dock textarea').evaluate(el=>document.activeElement===el));
   assert.equal(await screen.locator('[data-swipe],.chat-actions[open],.chat-viewer[open]').count(),0);
   await p.waitForTimeout(320);
   console.log('Swipe sample',idle,await p.evaluate(()=>window.endSample()));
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
  await b.screen.getByRole('button',{name:'Accept invitation'}).tap();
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
      await user.p.waitForFunction(()=>!document.querySelector('[data-swipe]')&&
        [...document.querySelectorAll('[data-actions]')].every(node=>!node.getAnimations().length),null,{timeout:2000});
      const resting=await displacement();
      assert.equal(await screen.locator('.chat-reply').isVisible(),false,'two short drags cannot send a reply to the composer');
      const repeat={returning,pressed,grabbed,resting};
      console.log('Interrupted return',groupChat?'group':'direct',repeat);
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
  const details=user=>user.screen.locator('.chat-title').tap();
  const done=user=>user.screen.locator('.chat-sheet[open]').getByRole('button',{name:'Done'}).tap();
  await details(a);
  await a.screen.getByText('Members · 2').waitFor();
  const nickname=a.screen.getByLabel('Group nickname · this device');
  await nickname.fill('Friday crew');
  await a.screen.getByRole('button',{name:'Save nickname'}).tap();
  assert.equal(await a.screen.locator('.chat-title span:last-child').innerText(),'Friday crew');
  assert.equal(await b.screen.locator('.chat-title span:last-child').innerText(),'Friday Pod');
  await details(a);
  await a.screen.getByRole('button',{name:'Refresh messages'}).tap();
  await done(a);
  await a.screen.getByText('Earlier message 1',{exact:true}).waitFor();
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
  await b.screen.getByText('Mira · Earlier message 24').tap();
  await swipe(b,source);
  await b.screen.getByRole('textbox',{name:'Message',exact:true}).fill('See you Friday.');
  await b.screen.getByRole('button',{name:'Send',exact:true}).tap();
  await b.screen.getByText('See you Friday.',{exact:true}).waitFor();
  await a.screen.getByText('See you Friday.',{exact:true}).waitFor({timeout:12000});
  assert.match(await log.locator('.chat-quote').textContent(),/Earlier message 24/);
  assert.equal(await a.screen.locator('.chat-pin-count:visible').count(),0);
  await a.screen.getByRole('button',{name:'New messages ↓',exact:true}).waitFor();
  assert.equal(await first.getAttribute('data-stability-fixture'),'same-node');
  assert(Math.abs(await log.evaluate(el=>el.scrollTop)-anchor)<=1);
  await a.screen.getByRole('button',{name:'New messages ↓',exact:true}).tap();
  assert(await log.evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight)<=2);
  assert.equal(await a.screen.getByRole('textbox',{name:'Message',exact:true}).inputValue(),'Still composing');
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
  // Shared group wallpaper: choosing a photo stays local; an explicit share reaches the other member's open thread
  // on its next foreground refresh; a clear removes it for both; the composer and scroll position are untouched.
  await details(a);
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
  await done(a);await details(b);
  await b.screen.getByText('Chat background',{exact:true}).tap();
  await b.screen.getByRole('button',{name:'Clear shared wallpaper',exact:true}).tap();
  await b.screen.getByText('Shared wallpaper cleared.',{exact:true}).waitFor();
  assert.equal(groupWrites,2);
  await a.p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await a.screen.locator('.social-group-log[style*="--dm-shared-wallpaper"]').waitFor({state:'detached'});
  await b.screen.getByText('Leave group',{exact:true}).tap();
  await b.screen.getByRole('button',{name:'Confirm leave group'}).tap();
  await b.screen.getByText('No group chats yet.',{exact:true}).waitFor();
  assert.equal(await b.screen.getByText('See you Friday.',{exact:true}).count(),0);
  // A departed member keeps no group wallpaper control, and the next read for that member is refused by the Worker.
  assert.equal(await b.screen.getByRole('button',{name:'Share with this group',exact:true}).count(),0);
  assert.equal(await b.screen.locator('.social-group-log').count(),0);
  const bReads=groupReads[friend];
  await b.p.waitForTimeout(4500);
  assert.equal(groupReads[friend],bReads,'no group wallpaper polling after leaving the thread');
  assert.equal(messages.length,25);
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
  await a.screen.getByText('Pinned messages · 1').waitFor();
  await a.screen.getByText('Unpin',{exact:true}).tap();
  await done(a);
  await hold(a,original);
  await a.screen.getByText('Reply',{exact:true}).tap();
  const firstCancel=await a.screen.getByRole('button',{name:'Cancel reply',exact:true}).elementHandle();
  await draft.evaluate(el=>el.blur());
  await a.screen.getByRole('button',{name:'Cancel reply',exact:true}).tap();
  assert(await draft.evaluate(el=>document.activeElement!==el),'touch cancel must not reopen the keyboard');
  assert.equal(await a.screen.locator('.chat-reply').isVisible(),false);
  await swipe(a,original);
  await capture(a,'reply');
  assert(await a.screen.locator('.reply-slot').evaluate(el=>el.offsetHeight===el.firstChild.offsetHeight));
  assert.equal(await a.screen.locator('.chat-reply').evaluate(el=>getComputedStyle(el).borderBottomWidth),'0px');
  assert(await firstCancel.evaluate(el=>el.isConnected));
  await draft.fill('Reply test');
  await a.screen.getByRole('button',{name:/Existing private DM.*Show original message/}).tap();
  assert.equal(await draft.inputValue(),'Reply test');
  await a.screen.getByRole('button',{name:'Send',exact:true}).tap();
  await a.screen.locator('[data-message-id] .chat-quote').first().waitFor();
  assert.match(await a.screen.locator('.chat-quote').first().innerText(),/Existing private DM/);
  if(process.env.EVERCRAFT_GROUP_WALL_SHOT)await a.p.screenshot({path:process.env.EVERCRAFT_GROUP_WALL_SHOT+'.dm.png'});
  await a.p.emulateMedia({reducedMotion:'reduce'});
  await swipe(a,a.screen.getByText('Reply test',{exact:true}).last(),-1);
  await a.screen.getByRole('button',{name:'Cancel reply',exact:true}).tap();
  await a.p.emulateMedia({reducedMotion:'no-preference'});
  await draft.focus();
  const viewport=a.p.viewportSize();
  await a.p.setViewportSize({...viewport,height:450});
  await a.p.waitForFunction(()=>document.querySelector('.social-composer').getBoundingClientRect().bottom<=window.visualViewport.height+2);
  await a.p.setViewportSize(viewport);
  await draft.fill('Regular DM still sends');
  await a.screen.getByRole('button',{name:'Send',exact:true}).tap();
  await a.screen.getByText('Regular DM still sends',{exact:true}).waitFor();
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
  await media.tap();
  const full=a.screen.locator('.chat-viewer[open] img');
  await full.waitFor();
  assert.equal(await full.getAttribute('src'),await media.getAttribute('src'));
  assert.equal(await a.screen.locator('.chat-actions[open]').count(),0);
  await capture(a,'viewer');
  const rect=await full.boundingBox(),cx=rect.x+rect.width/2,cy=rect.y+rect.height/2;
  const pull=async dy=>{
    await a.p.mouse.move(cx,cy);await a.p.mouse.down();
    await a.p.mouse.move(cx,cy+dy,{steps:6});await a.p.mouse.up();
  };
  await pull(35);await a.p.waitForTimeout(260);
  assert(await full.isVisible());
  await pull(118);await full.waitFor({state:'hidden',timeout:2000});
  await media.tap();await full.waitFor();
  await a.screen.getByRole('button',{name:'Close attachment'}).tap();
  await hold(a,media);
  await a.screen.getByText('Reply',{exact:true}).tap();
  await a.screen.getByRole('button',{name:'Cancel reply',exact:true}).tap();
  await media.tap();await full.waitFor();await full.tap();
  await full.waitFor({state:'hidden'});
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
  await a.screen.getByRole('button',{name:'Back to Messages',exact:true}).tap();
  backlog=true;
  messages=Array.from({length:65},(_,i)=>({
    seq:229-i*2,author:friend,body:'Unread '+(229-i*2),sent_at:'2026-12-07T04:00:00.000Z'
  }));
  await a.screen.getByRole('button',{name:'Group chats',exact:true}).tap();
  const openUnread=()=>a.screen.getByRole('button',{name:'Friday crew · 65 unread'}).tap();
  await openUnread();
  const firstUnread=a.screen.getByText('Unread 101',{exact:true});
  await firstUnread.waitFor();
  assert.equal(await a.screen.getByText('Unread 229',{exact:true}).count(),0);
  assert.equal(await log.evaluate(el=>el.scrollTop),0);
  assert.equal(marked,0);
  const composer=a.screen.getByRole('textbox',{name:'Message',exact:true});
  await composer.fill('Kept while reopening');
  await a.screen.getByRole('button',{name:'All group chats'}).tap();
  await openUnread();
  await firstUnread.waitFor();
  assert.equal(await composer.inputValue(),'Kept while reopening');
  assert.equal(await log.evaluate(el=>el.scrollTop),0);
  assert.equal(marked,0);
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
  console.log('Installed Home → Social → Messages: gated fallback; combined iPhone and Pixel fixtures exercised group unread, text DMs, attachment upload/read/delete, peer avatars, and shared wallpaper (1:1 and group).');
 }finally{await Promise.all(browser.contexts().map(ctx=>ctx.close()));await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
