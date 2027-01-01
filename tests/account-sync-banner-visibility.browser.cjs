// Real visibility client and installed adapter, plus real account banner,
// in the app UI with an isolated synthetic broker.
const assert=require('node:assert/strict');
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=process.cwd();
const {serveHomeScreen,useLocalLibrary}=require(path.join(root,'tests/support/local-home-screen.cjs'));
const out=process.env.EC_SHOTS||'';if(out)fs.mkdirSync(out,{recursive:true});
const all=[['webkit',390,844],['chromium',360,800]];
const profiles=process.env.EVERCRAFT_QA_ENGINE?all.filter(p=>p[0]===process.env.EVERCRAFT_QA_ENGINE):all;
const decks={};
for(let i=0;i<6;i++){const id='deck'+i;decks[id]={id,kind:'personal',name:i<3?'Alpha '+(i+1):'Beta '+(i-2),cmd:['ghoulcaller-gisa'],cards:{'ghoulcaller-gisa':1,'sol-ring':1,swamp:20},pr:{},status:'draft',runs:[],notes:[],visibility:'private'};}
(async()=>{
const original=fs.readFileSync(path.join(root,'app.js'),'utf8');
const mark='// #1125 deck visibility UI. Loads only';
const insertion="window.__qa={setAccount(v){accountShellDocument=v;},getAccount(){return accountShellDocument;},openMenu(id){startAccountOperation(accountShellDocument,document.querySelector('[data-dmore=\"'+id+'\"]'),'options');},restrict:restrictMountedAccountControls,allowed:n=>accountEditorControls(n),setMessage:mountedAccountMessage,sync:refreshMountedAccountSyncMessage};\n";
if(!original.includes(mark))throw Error('missing mark');
const modified=original.replace(mark,()=>insertion+mark);
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const host=await serveHomeScreen(()=>root,{transform:(name,bytes)=>{
 if(name==='/app.js')return Buffer.from(modified);
 if(name==='/index.html')return Buffer.from(bytes.toString().split(hash(original)).join(hash(modified)));
 return bytes;
}});
try{
 for(const [engine,width,height] of profiles){
  const browser=await(engine==='webkit'?webkit:chromium).launch(engine==='chromium'?{args:['--no-sandbox']}:{});
  try{
   const context=await browser.newContext({...(width<1000?devices[engine==='webkit'?'iPhone 13':'Pixel 7']:{}),viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
   await useLocalLibrary(context,'Visibility combined QA',{decks});
   await context.route('**/*',route=>{const u=new URL(route.request().url());return route.request().method()==='GET'&&u.origin===new URL(host.base).origin?route.continue():route.abort();});
   const page=await context.newPage();page.setDefaultTimeout(10000);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(host.base+'#/decks');
   await page.locator('[data-dmore="deck0"]').first().waitFor();
   const tag=engine+'-'+width;
   await page.evaluate(async()=>{
    const {createCommunityDeckClient}=await import('/installed-social/community-decks-client.mjs');
    const {prepareInstalledVisibilitySelection}=await import('/account-sync/installed-shell-bootstrap.mjs');
    const qa=window.__qa,A='00000000-0000-4000-8000-000000000001',D='00000000-0000-4000-8000-000000000002';
    let visibility='public',version=1;
    qa.writes=[];
    const client=createCommunityDeckClient({enabled:true,brokerURL:'https://broker.invalid/',appOrigin:'https://app.invalid/',
      currentContext:()=>({state:'member',subject:A,generation:1}),
      verifiedSession:async()=>({access:'a'.repeat(43),device:'b'.repeat(43)}),sameSession:()=>true,
      transport:async(url,options)=>{
       const b=JSON.parse(options.body);
       if(b.action==='communityDecks.visibilityState')return Response.json({data:{revision:'a'.repeat(64),visibility,version,active:false}});
       qa.writes.push(b);
       if(b.expectedVersion!==version)return Response.json({error:'stale_publication'},{status:409});
       visibility=b.visibility;version++;
       return Response.json({data:{version,visibility,currentVersion:version,currentVisibility:visibility,
         publication:{status:'not-published',reason:visibility==='public'?'analysis-not-current':'public-intent-absent'}}});
      }});
    qa.syncStates=['queued'];
    qa.setAccount({state:'ready',primary:'decks',message:'',savedMessage:'',
      states:[...new Set([...document.querySelectorAll('[data-dmore]')].map(b=>b.dataset.dmore))].map(id=>({deckId:id,editable:true})),
      guard:()=>true,editor:null,operation:null,actions:{
       refresh:async()=>{},
       readSyncStates:async()=>[...qa.syncStates],
       prepareVisibility:()=>prepareInstalledVisibilitySelection({enabled:true,currentScope:()=>({subject:A,generation:1}),
         client:{communityDeckClient:async()=>client},deckId:D})
      }});
    document.body.appendChild(document.createComment('qa'));
   });
   await page.evaluate(()=>window.__qa.restrict());
   await page.locator('[data-library-select]').waitFor();
   await page.evaluate(()=>window.__qa.openMenu('deck0'));
   const menu=page.locator('.account-library-operation:not([data-dismissing])');
   await menu.locator('[data-deck-visibility]').click();
   const sheet=page.locator('.sheet.ec-visibility-sheet:not([data-dismissing])');
   await sheet.locator('[data-visibility-choice]').first().waitFor();
   for(const [choice,label] of [['private','Private'],['public','Public'],['friends','Friends only']]){
    await sheet.locator('[data-visibility-choice="'+choice+'"]').click();
    try{
     await page.waitForFunction(l=>(document.querySelector('[data-visibility-state]')?.textContent||'').startsWith('Visibility set to '+l+'.'),label,{timeout:5000});
    }catch(e){throw Error(label+': '+await sheet.innerText());}
   }
   assert.deepEqual(await page.evaluate(()=>window.__qa.writes.map(w=>[w.visibility,w.expectedVersion])),
     [['private',1],['public',2],['friends',3]]);
   await sheet.locator('.pk-head [data-visibility-close]').click();
   await sheet.waitFor({state:'detached'});
   for(const [pending,state,synced,editor] of [
      ['Saved on this device · cloud sync pending','queued','Saved to cloud',true],
      ['Deletion saved on this device · cloud sync pending','delete-pending','Deletion synced to cloud',false]]){
    await page.evaluate(({pending,state,editor})=>{
      const qa=window.__qa;
      let banner=document.querySelector('[data-account-library-message]');
      if(!banner){banner=document.createElement('p');banner.dataset.accountLibraryMessage='';document.querySelector('main').prepend(banner);}
      qa.syncStates=[state];qa.getAccount().editor=editor?{phase:'editing'}:null;
      qa.setMessage(pending);
    },{pending,state,editor});
    await page.waitForTimeout(100);
    assert.equal(await page.locator('[data-account-library-message]').textContent(),pending);
    await page.evaluate(async editor=>{
      window.__qa.syncStates=[editor?'synced-awaiting-read':'deleted'];
      await window.__qa.sync();
    },editor);
    assert.equal(await page.locator('[data-account-library-message]').textContent(),synced);
   }
   assert.deepEqual(errors,[]);
   console.log(engine+' PASS repeated visibility and sync banner');
   await context.close();
  }finally{await browser.close();}
 }
}finally{await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
