// Active group component with its exact published stylesheet order.
// All group reads are synthetic, gated independently, and memory-only.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
(async()=>{
 const html=await fs.readFile('index.html','utf8');
 const links=[...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)]
   .map(m=>m[1]).filter(h=>h.startsWith('styles.css')||h.includes('installed-social/installed-ui/'));
 assert(links.some(h=>h.includes('group-dm-pane.css')));
 assert(links.some(h=>h.includes('group-premium.css')));
 assert(links.findIndex(h=>h.includes('group-dm-pane.css'))<links.findIndex(h=>h.includes('/chat.css')));
 assert(links.findIndex(h=>h.includes('group-premium.css'))>links.findIndex(h=>h.includes('/hub.css')));
 const fixture=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
 ${links.map(h=>'<link rel="stylesheet" href="'+h+'">').join('')}
 </head><body><dialog id="staging-friends" class="evercraft-social-screen" open aria-labelledby="heading">
 <div class="social-shell">
 <header class="social-header"><div class="social-header-inner"><button type="button" id="back" class="social-exit btn" aria-label="Back">Back</button><div class="social-heading"><h2 id="heading" tabindex="-1">Social</h2></div></div></header>
 <div class="social-scrollbox"><main class="social-reading-column"><div class="account-body"><section id="groups" class="social-group-pane group-premium"></section></div></main></div>
 </div></dialog></body></html>`;
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?fixture:bytes});
 let browser;
 try {
  browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  for(const reducedMotion of ['no-preference','reduce']){
   const context=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},reducedMotion,serviceWorkers:'block'});
   try{
    await context.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
    const p=await context.newPage();p.setDefaultTimeout(12000);
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.goto(host.base);
    await p.evaluate(async()=>{
     const {mountGroupDmPane}=await import('./installed-social/installed-ui/group-hub.mjs?v=group-premium1');
     const viewer='40000000-0000-4000-8000-000000000001',peer='40000000-0000-4000-8000-000000000002';
     const group='40000000-0000-4000-8000-000000000003',second='40000000-0000-4000-8000-000000000004';
     const list=[{id:group,title:'Friday Pod',owner:viewer},{id:second,title:'Saturday Crew',owner:viewer,unread:2}];
     const history={messages:[{seq:1,author:peer,body:'Ready for Friday?',sentAt:'2026-12-07T04:00:00.000Z'}],more:false};
     let releaseList,releaseMembers;let firstList=true,firstRead=true,deny=false;
     window.groupCase={calls:[],allowList:()=>releaseList(),allowMembers:()=>releaseMembers(),deny:()=>{deny=true;firstRead=true;}};
     const api={
      list:async()=>{if(firstList){firstList=false;await new Promise(r=>releaseList=r);}return list;},
      pending:async()=>[],
      members:async()=>{groupCase.calls.push('members');if(firstRead){firstRead=false;await new Promise(r=>releaseMembers=r);}
        return deny?[{id:peer,name:'Rowan'}]:[{id:viewer,name:'Mira'},{id:peer,name:'Rowan'}];},
      read:async()=>{groupCase.calls.push('read');return history;},
      send:async()=>2
     };
     const signal=new AbortController();window.groupCase.close=()=>signal.abort();
     mountGroupDmPane(document.querySelector('#groups'),{api,viewer,heading:document.querySelector('#heading'),back:document.querySelector('#back'),friendChoices:[{id:peer,name:'Rowan'}],signal:signal.signal,enabled:true});
    });
    const filter=p.getByRole('searchbox',{name:'Search group chats'});
    await filter.fill('Friday'); // The input is ready even before network data.
    await p.evaluate(()=>groupCase.allowList());
    const row=p.getByRole('button',{name:'Friday Pod',exact:true});
    await row.waitFor();
    assert.equal(await p.getByRole('button',{name:/Saturday Crew/}).count(),0);
    const paint=await filter.evaluate(el=>{
      const reference=document.createElement('span');reference.style.backgroundColor='var(--ec-search-background)';document.body.append(reference);
      const style=getComputedStyle(el),result={stroke:style.borderTopColor,radius:style.borderRadius,background:style.backgroundColor,reference:getComputedStyle(reference).backgroundColor};reference.remove();return result;
    });
    assert.equal(paint.stroke,'rgba(0, 0, 0, 0)');assert.equal(paint.radius,'14px');assert.equal(paint.background,paint.reference);
    await p.getByText('New group chat',{exact:true}).tap();
    const name=p.getByRole('textbox',{name:'Group name'});await name.waitFor();
    const createPaint=await name.evaluate(el=>({radius:getComputedStyle(el).borderRadius,stroke:getComputedStyle(el).borderTopColor}));
    assert.equal(createPaint.radius,'12px');assert.equal(createPaint.stroke,'rgba(0, 0, 0, 0)');
    await p.getByRole('checkbox',{name:'Rowan'}).check();
    await p.getByText('Friends to invite · 1 / 15',{exact:true}).waitFor();
    await p.getByText('New group chat',{exact:true}).tap();
    await filter.fill('nothing');await p.getByText('No matching group chats.').waitFor();
    await filter.fill('Friday');await row.tap();
    // Both private reads are started without awaiting the other, but not painted.
    await p.waitForFunction(()=>groupCase.calls.includes('members')&&groupCase.calls.includes('read'));
    assert.equal(await p.getByText('Ready for Friday?',{exact:true}).count(),0);
    assert.equal(await p.getByRole('textbox',{name:'Message',exact:true}).count(),0);
    await p.evaluate(()=>groupCase.allowMembers());
    await p.getByText('Ready for Friday?',{exact:true}).waitFor();
    const composer=p.getByRole('textbox',{name:'Message',exact:true});await composer.fill('Draft stays here');
    await p.getByRole('button',{name:'All group chats'}).tap();
    await row.waitFor();assert.equal(await filter.inputValue(),'Friday');
    await row.tap();await composer.waitFor();assert.equal(await composer.inputValue(),'Draft stays here');
    await p.getByRole('button',{name:'All group chats'}).tap();await row.waitFor();
    await p.evaluate(()=>groupCase.deny());await row.tap();
    await p.waitForFunction(()=>groupCase.calls.filter(x=>x==='members').length===3);
    assert.equal(await p.getByText('Ready for Friday?',{exact:true}).count(),0);
    await p.evaluate(()=>groupCase.allowMembers());await p.getByText('This group is no longer available.',{exact:true}).waitFor();
    assert.equal(await composer.count(),0);
    assert.equal(await p.getByText('Ready for Friday?',{exact:true}).count(),0);
    await p.evaluate(()=>groupCase.close());assert.equal(await p.locator('#groups *').count(),0);
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
  console.log(engine+': group shell paint, early inbox search, parallel authorized reads, draft/return state and membership denial PASS');
 }finally{await browser?.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
