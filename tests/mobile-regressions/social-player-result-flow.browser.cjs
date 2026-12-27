// Actual installed Social friend lookup and relationship controls on the
// normal app origin, with isolated synthetic account/broker data only.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
const home='https://evercrafting.github.io/evercraft-prototype/';
const owner='https://evercraft-owner-social.evercraft-app.workers.dev';
const root=process.cwd();
const id=n=>'50000000-0000-4000-8000-'+String(n).padStart(12,'0');
const types={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
const blue='rgb(62, 106, 225)';
(async()=>{
 const browser=await (engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']}));
 try{
  for(const [width,motion] of [[320,'no-preference'],[390,'reduce']]){
   const ctx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width,height:844},serviceWorkers:'block',reducedMotion:motion});
   try{
    const who={id:id(1),display_name:'Fixture owner',relationship:'self',handle:'fixture_owner',accepts_requests:true,discoverable:false};
    const rowan={id:id(2),display_name:'Rowan the wandering spellsmith',handle:'rowan_player',relationship:'none',accepts_requests:true,discoverable:true,bio:'Commander on Friday evenings.'};
    const incoming={id:id(3),display_name:'Mira',handle:'mira_player',relationship:'incoming',accepts_requests:true,discoverable:true};
    const closed={id:id(4),display_name:'Private player',handle:'closed_player',relationship:'none',accepts_requests:false,discoverable:false,bio:'Private fixture text'};
    const roster=Array.from({length:24},(_,i)=>({id:id(20+i),display_name:'Fixture mage '+(i+1),handle:'mage_'+(i+1),relationship:'friend',accepts_requests:true,discoverable:false,bio:'Private friend biography.'}));
    const requestPeer={id:id(60),display_name:'Awaiting player',handle:'awaiting_player',relationship:'outgoing',accepts_requests:true,discoverable:false,bio:'Do not disclose this bio.'};
    const players=[rowan,incoming,closed,...roster,requestPeer],writes=[],lookups=[];
    let holdSend=true,releaseSend,receiveSend,loseNext=false;
    const delayed=new Promise(resolve=>{releaseSend=resolve;});
    const received=new Promise(resolve=>{receiveSend=resolve;});
    await ctx.addInitScript(()=>{
     localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:'a'.repeat(43),expires:Date.now()+3600000}));
     localStorage.setItem('ec5',JSON.stringify({session:{name:'Fixture owner'},profile:{name:'Fixture owner'},decks:{fixture:{id:'fixture',name:'Disposable saved deck',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:10},pr:{},runs:[],status:'complete',newAt:{},created:1,edited:1,opened:1,visibility:'private',audiences:{friends:false,pods:[],discover:false}}}}));
    });
    await ctx.route('**/*',async route=>{
     const req=route.request(),u=new URL(req.url());
     if(u.origin===new URL(home).origin&&u.pathname.startsWith('/evercraft-prototype/')){
      const target=path.resolve(root,u.pathname.slice('/evercraft-prototype/'.length)||'index.html');
      if(!target.startsWith(root+path.sep))return route.abort();
      try{return route.fulfill({body:await fs.readFile(target),contentType:types[path.extname(target)]||'application/octet-stream'});}
      catch{return route.fulfill({status:404});}
     }
     if(u.origin===owner&&u.pathname==='/account/social/events'){
      return route.fulfill({status:req.method()==='OPTIONS'?204:200,headers:{'Access-Control-Allow-Origin':new URL(home).origin,'Access-Control-Allow-Headers':'Authorization','Access-Control-Allow-Methods':'GET,OPTIONS'},...(req.method()!=='OPTIONS'?{json:{cursor:'1',changed:false}}:{})});
     }
     if(u.origin===owner&&u.pathname==='/account/social/action'){
      const headers={'Access-Control-Allow-Origin':new URL(home).origin,'Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'private,no-store'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      const packet=req.postDataJSON();let data;
      switch(packet.action){
       case 'profile.read':data=packet.peer?players.filter(p=>p.id===packet.peer):[who];break;
       case 'friends.read':data=players.filter(p=>p.relationship!=='none');break;
       case 'friends.ownCode':data='AB12CD34EF56';break;
       case 'friends.find':
        lookups.push(packet.q);
        if(packet.q==='@slow_player'){await new Promise(r=>setTimeout(r,1100));data=[{...rowan,display_name:'Stale lookup'}];}
        else data=players.filter(p=>'@'+p.handle===packet.q);
        break;
       case 'friends.change':{
        writes.push(packet);
        const p=players.find(p=>p.id===packet.peer);
        assert(p,'must use exact verified peer');
        if(packet.verb==='send'){
         if(holdSend){holdSend=false;receiveSend();await delayed;}
         p.relationship='outgoing';
         if(loseNext){loseNext=false;return route.fulfill({status:503,headers,json:{}});}
        }else if(packet.verb==='cancel'||packet.verb==='decline'||packet.verb==='remove')p.relationship='none';
        else if(packet.verb==='accept')p.relationship='friend';
        else assert.fail('unexpected relationship verb');
        data=null;break;
       }
       case 'inbox.read':case 'messages.list':case 'messages.thread':case 'group.list':case 'group.pending':data=[];break;
       default:return route.fulfill({status:400,headers,json:{}});
      }
      try{return await route.fulfill({status:200,headers,json:{data}});}catch{return;}
     }
     return route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(15000);
    await page.goto(home+'#/home');
    await page.getByRole('button',{name:'Open menu'}).first().click();
    await page.getByRole('link',{name:'Social',exact:true}).click();
    const screen=page.locator('#staging-friends[open]');
    await screen.getByRole('button',{name:'Add a friend',exact:true}).tap();
    const lookup=screen.getByRole('textbox',{name:'Friend code, link, or @username'});
    const result=screen.locator('.social-player-result');
    const find=async(handle,name)=>{await lookup.fill('@'+handle);await result.getByRole('heading',{name,exact:true}).waitFor();};
    const action=name=>result.getByRole('button',{name,exact:true});
    await find(rowan.handle,rowan.display_name);
    assert.equal(await result.getByText(rowan.bio).count(),1);
    const send=action('Send request');
    assert.deepEqual(await send.evaluate(el=>{let s=getComputedStyle(el);return [s.backgroundColor,s.color]}),[blue,'rgb(255, 255, 255)']);
    const dimensions=await result.evaluate(el=>({overflow:el.scrollWidth>el.clientWidth+1,bounds:el.getBoundingClientRect().toJSON(),actions:[...el.querySelectorAll('button')].map(b=>b.getBoundingClientRect().toJSON())}));
    assert(!dimensions.overflow&&dimensions.bounds.left>=0&&dimensions.bounds.right<=width+1);
    assert(dimensions.actions.every(b=>b.width>=44&&b.height>=44&&b.right<=width+1));
    await send.evaluate(el=>{el.click();el.click()});
    await action('Sending…').waitFor();
    assert.equal(await result.getByText('Request pending').count(),0);
    await received;
    assert.equal(writes.length,1);
    releaseSend();
    await result.getByText('Request pending',{exact:true}).waitFor();
    assert.equal(await result.getByText('Friend request sent.').count(),1);
    await action('Cancel request').tap();
    await action('Send request').waitFor();
    assert.equal(await lookup.inputValue(),'@'+rowan.handle);
    assert.equal(writes.filter(p=>p.verb==='cancel').length,1);
    // A lost acknowledgement is reconciled by the existing verified Friends reader.
    loseNext=true;await action('Send request').tap();
    await result.getByText('Request pending',{exact:true}).waitFor();
    await action('Cancel request').tap();await action('Send request').waitFor();
    await find(incoming.handle,incoming.display_name);
    await result.getByText('Sent you a request',{exact:true}).waitFor();
    await action('Accept').tap();
    await result.getByText('Friends',{exact:true}).waitFor();
    assert.equal(await action('Message').evaluate(el=>getComputedStyle(el).backgroundColor),blue);
    assert.equal(await action('Decline').count(),0);
    assert.equal(await lookup.inputValue(),'@'+incoming.handle);
    await find(closed.handle,closed.display_name);
    await result.getByText('This player isn’t accepting friend requests.').waitFor();
    assert.equal(await result.getByText(closed.bio).count(),0);
    assert.equal(await action('Send request').count(),0);
    const count=writes.length;
    await lookup.fill('@slow_player');
    const deadline=Date.now()+5000;
    while(!lookups.includes('@slow_player')&&Date.now()<deadline)await page.waitForTimeout(25);
    assert(lookups.includes('@slow_player'));
    await lookup.fill('@missing_player');
    await screen.getByText('No match. Check the username, code, or link and try again.').waitFor();
    await page.waitForTimeout(1150);
    assert.equal(await screen.getByText('Stale lookup',{exact:true}).count(),0);
    assert.equal(writes.length,count,'lookup alone never writes');
    await lookup.fill('');
    assert.equal(await result.count(),0);
    await screen.getByRole('button',{name:'Back to Friends',exact:true}).tap();
    const filter=screen.getByRole('searchbox',{name:'Search friends'});
    await filter.fill('Fixture mage');
    const target=screen.getByRole('button',{name:'Fixture mage 19',exact:true});
    await target.scrollIntoViewIfNeeded();
    const listY=await screen.locator('.social-scrollbox').evaluate(el=>el.scrollTop);
    assert(listY>0,'must test nonzero scroll position');
    await target.tap();
    const profile=screen.locator('.social-player-profile');
    await profile.getByRole('heading',{name:'Fixture mage 19',exact:true}).waitFor();
    assert.equal(await profile.getByText('Private friend biography.').count(),1);
    const message=profile.getByRole('button',{name:'Message',exact:true});
    assert.equal(await message.evaluate(el=>getComputedStyle(el).backgroundColor),blue);
    const safety=profile.locator('.social-profile-safety');
    assert.equal(await safety.getAttribute('open'),null);
    await safety.locator('summary').tap();
    assert.equal(await safety.getByRole('button',{name:'Remove friend'}).count(),1);
    assert.equal(await profile.locator('.social-profile-actions').getByRole('button',{name:'Remove friend'}).count(),0);
    const fit=await profile.evaluate(el=>({overflow:el.scrollWidth>el.clientWidth+1,buttons:[...el.querySelectorAll('button')].map(b=>b.getBoundingClientRect().toJSON())}));
    assert(!fit.overflow&&fit.buttons.every(b=>b.width>=44&&b.height>=44&&b.right<=width+1));
    await safety.locator('summary').tap();
    await message.tap();
    await screen.getByRole('button',{name:'Back to Profile',exact:true}).waitFor();
    await screen.getByRole('button',{name:'Back to Profile',exact:true}).tap();
    await profile.getByRole('heading',{name:'Fixture mage 19',exact:true}).waitFor();
    await screen.getByRole('button',{name:'Back to Friends',exact:true}).tap();
    await target.waitFor();
    assert.equal(await filter.inputValue(),'Fixture mage');
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Fixture mage 19');
    const returnedY=await screen.locator('.social-scrollbox').evaluate(el=>el.scrollTop);
    assert(Math.abs(returnedY-listY)<=2,'profile return preserves exact scroll: '+returnedY+' != '+listY);
    await filter.fill('');
    await screen.getByRole('button',{name:/Requests/}).first().tap();
    await screen.getByRole('tab',{name:'Sent',exact:true}).tap();
    await screen.getByRole('button',{name:/Awaiting player/}).first().tap();
    await profile.getByRole('heading',{name:'Awaiting player'}).waitFor();
    assert.equal(await profile.getByText(requestPeer.bio).count(),0);
    await profile.getByRole('button',{name:'Cancel request',exact:true}).tap();
    await profile.getByRole('button',{name:'Send request',exact:true}).waitFor();
    assert.equal(await profile.getByText('Friend request canceled.').count(),1);
    await screen.getByRole('button',{name:'Back to Friend Requests',exact:true}).tap();
    await screen.getByRole('tab',{name:'Sent',exact:true}).waitFor();
    assert.equal(await screen.getByRole('tab',{name:'Sent',exact:true}).getAttribute('aria-selected'),'true');
    assert.equal(await screen.getByRole('button',{name:/Awaiting player/}).count(),0);
    console.log(engine+' '+width+'px '+motion+': lookup, profile identity and privacy, confirmed actions, lost-ack recovery, navigation, restored scroll and fit PASS');
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
