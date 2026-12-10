/* Shared group wallpaper inside the group pane: off unless the parent passes the released control, local preview,
   explicit share, cross-member refresh, removed-member and outsider denial, and teardown with the thread view. */
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=path.join(__dirname,'../installed-social/installed-ui');
const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const group=id(3), wallPath='/account/social/group-wallpaper/'+group;
const members=new Set([1,2]);
let photo=null,revision=0,writes=0;const reads={1:0,2:0,3:0},attempts={1:0,2:0,3:0},wrongPaths=[];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  async function actor(viewer,{withWallpaper=true,member=true}={}){
   const ctx=await browser.newContext({...devices['iPhone 13']});
   const errors=[];
   await ctx.route('https://group-wall.invalid/**',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.pathname.startsWith('/account/social/')){
     if(u.pathname!==wallPath){wrongPaths.push(u.pathname);return route.fulfill({status:400});}
     const headers={'Cache-Control':'private, no-store'};attempts[viewer]++;
     if(!members.has(viewer))return route.fulfill({status:404,headers});
     reads[viewer]++;
     if(req.method()==='PUT'||req.method()==='DELETE'){
      assert.equal(req.headers()['x-evercraft-share-wallpaper'],'yes');
      if(req.method()==='PUT'){assert.equal(req.headers()['content-type'],'image/jpeg');photo=req.postDataBuffer();assert.equal(photo.readUInt16BE(0),0xffd8);}
      else photo=null;
      writes++;revision++;
     }
     headers['X-Evercraft-Wallpaper-Revision']=String(revision);
     if(req.method()==='GET'&&photo)return route.fulfill({status:200,headers:{...headers,'Content-Type':'image/jpeg'},body:photo});
     return route.fulfill({status:204,headers});
    }
    if(/\.(mjs|css)$/.test(u.pathname))return route.fulfill({contentType:u.pathname.endsWith('.css')?'text/css':'application/javascript',body:await fs.readFile(path.join(root,u.pathname.slice(1)),'utf8')});
    return route.fulfill({contentType:'text/html',body:`<link rel="stylesheet" href="/group-dm-pane.css"><link rel="stylesheet" href="/dm-shared-wallpaper.css">
     <main id="staging-friends"><section class="social-group-pane" id="groups"></section></main><script type="module">
     import {mountGroupDmPane} from './group-dm-pane.mjs';
     import {groupDmTransport} from './group-dm-transport.mjs';
     import {mountSharedWallpaper} from './dm-shared-wallpaper.mjs';
     const ids=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
     const viewer=ids(${viewer});
     window.rows=[{author:ids(1),body:'Deck night is Friday',seq:1,sent_at:'2026-12-07T04:00:01.000Z'}];
     const api=groupDmTransport({enabled:true,action:async(action,p)=>{
      if(action==='group.list')return [{group_id:'${group}',title:'Friday Pod',owner_id:ids(1)}];
      if(action==='group.pending')return [];
      if(action==='group.members')return [{user_id:ids(1),display_name:'Mira'},{user_id:ids(2),display_name:'Rowan'}];
      if(action==='group.read')return [...rows].reverse();
      if(action==='group.mark')return null;
      if(action==='group.send'){const seq=rows.length+1;rows=[...rows,{author:viewer,body:p.body,seq,client:p.client_id,sent_at:'2026-12-07T04:00:0'+seq+'.000Z'}];return seq;}
      throw Error('unexpected fixture action '+action);
     }});
     window.lifecycle=new AbortController();
     window.mounted=0;
     const wallpaper=${withWallpaper}?(({menu,canvas,group,signal})=>{window.mounted++;return mountSharedWallpaper({menu,canvas,group,request:fetch,signal,enabled:true});}):null;
     mountGroupDmPane(document.querySelector('#groups'),{api,viewer,enabled:true,signal:lifecycle.signal,wallpaper,refreshMs:60000});
    </script>`});
   });
   const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
   await p.goto('https://group-wall.invalid/');
   await p.getByRole('button',{name:'Friday Pod'}).tap();
   await p.getByText(member?'Deck night is Friday':'This group is no longer available.',{exact:true}).waitFor();
   return {p,ctx,errors};
  }
  const fg=page=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  const painted=page=>page.locator('.social-group-log').evaluate(el=>getComputedStyle(el).backgroundImage);
  // 1. Without the released control (flag off / old broker) the group thread has no background UI and no requests.
  const off=await actor(1,{withWallpaper:false});
  assert.equal(await off.p.getByText('Chat background',{exact:true}).count(),0);
  assert.equal(await off.p.locator('.social-wallpaper-menu').count(),0);
  assert.equal(reads[1],0);
  await off.ctx.close();
  // 2. Two members and one outsider.
  const a=await actor(1),b=await actor(2),c=await actor(3,{member:false});
  // An outsider whose member list check fails never gets the control or sends a single wallpaper request.
  assert.equal(await c.p.getByText('Chat background',{exact:true}).count(),0);
  await fg(c.p);await c.p.waitForTimeout(3500);
  assert.equal(attempts[3],0);
  await a.p.getByText('Chat background',{exact:true}).tap();
  const png=Buffer.from(await a.p.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=1800;canvas.height=1200;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#2f6f5e';ctx.fillRect(0,0,1800,1200);ctx.fillStyle='#e0b04a';ctx.fillRect(300,200,900,600);
   return canvas.toDataURL('image/png').split(',')[1];
  }),'base64');
  await a.p.locator('.social-group-background input[type=file]').setInputFiles({name:'pod.png',mimeType:'image/png',buffer:png});
  await a.p.getByAltText('Shared wallpaper preview').waitFor();
  assert.equal(writes,0,'a local preview never writes');
  assert.equal(await painted(b.p),'none');
  await b.p.getByRole('textbox',{name:'Message',exact:true}).fill('Draft on the second phone');
  await a.p.getByRole('button',{name:'Share with this group',exact:true}).tap();
  await a.p.getByText('Shared with this group.',{exact:true}).waitFor();
  assert.equal(writes,1);
  assert.match(await painted(a.p),/linear-gradient.*blob:/);
  if(process.env.EVERCRAFT_GROUP_WALL_SHOT)await a.p.screenshot({path:process.env.EVERCRAFT_GROUP_WALL_SHOT,fullPage:true});
  await fg(b.p);
  await b.p.waitForFunction(()=>getComputedStyle(document.querySelector('.social-group-log')).backgroundImage.includes('blob:'));
  assert.equal(await b.p.getByRole('textbox',{name:'Message',exact:true}).inputValue(),'Draft on the second phone');
  // A removed member loses the photo on the next foreground refresh; the text log stays usable.
  members.delete(2);
  await fg(b.p);
  await b.p.waitForFunction(()=>getComputedStyle(document.querySelector('.social-group-log')).backgroundImage==='none');
  assert.equal(await b.p.locator('.social-group-log').evaluate(el=>el.style.getPropertyValue('--dm-shared-wallpaper')),'');
  members.add(2);
  // Re-added: the current photo comes back from the server, not from any cache.
  await fg(b.p);
  await b.p.waitForFunction(()=>getComputedStyle(document.querySelector('.social-group-log')).backgroundImage.includes('blob:'));
  // Clear by the other member removes it for both.
  await b.p.getByText('Chat background',{exact:true}).tap();
  await b.p.getByRole('button',{name:'Clear shared wallpaper',exact:true}).tap();
  await b.p.getByText('Shared wallpaper cleared.',{exact:true}).waitFor();
  await fg(a.p);
  await a.p.waitForFunction(()=>getComputedStyle(document.querySelector('.social-group-log')).backgroundImage==='none');
  assert.equal(writes,2);
  // Leaving the thread tears the control down and stops polling; returning mounts a fresh one.
  await a.p.getByRole('button',{name:'All group chats'}).tap();
  assert.equal(await a.p.locator('.social-group-background').count(),0);
  const before=reads[1];
  await fg(a.p);await a.p.waitForTimeout(3500);
  assert.equal(reads[1],before,'no wallpaper requests after leaving the thread');
  await a.p.getByRole('button',{name:'Friday Pod'}).tap();
  await a.p.locator('.social-group-background').waitFor();
  assert.equal(await a.p.evaluate(()=>mounted),2);
  await a.p.evaluate(()=>lifecycle.abort());
  assert.equal(await a.p.locator('#groups *').count(),0);
  const settled=reads[1];await fg(a.p);await a.p.waitForTimeout(300);assert.equal(reads[1],settled);
  assert.deepEqual(wrongPaths,[]);
  for(const x of [a,b,c])assert.deepEqual(x.errors,[]);
  console.log('Group pane shared wallpaper: off without the released control; local preview, explicit share, second member refresh, outsider (never mounted, zero requests) and removed-member denial, re-add, clear, and teardown with the thread view.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
