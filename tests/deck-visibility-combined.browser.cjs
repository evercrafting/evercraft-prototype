// Combined deck visibility client regression (#1125): existing-deck copy,
// Library "Select all" limited to the current search, and the signed-in menu
// with the release flag off. The account visibility port is synthetic and
// exists only in this test.
const assert=require('node:assert/strict');
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=process.cwd();
const {serveHomeScreen,useLocalLibrary}=require(path.join(root,'tests/support/local-home-screen.cjs'));
const out=process.env.EC_SHOTS||'';if(out)fs.mkdirSync(out,{recursive:true});
const all=[['webkit',390,844],['chromium',360,800],['chromium',1363,900]];
const profiles=process.env.EVERCRAFT_QA_ENGINE?all.filter(p=>p[0]===process.env.EVERCRAFT_QA_ENGINE):all;
const decks={};
for(let i=0;i<6;i++){const id='deck'+i;decks[id]={id,kind:'personal',name:i<3?'Alpha '+(i+1):'Beta '+(i-2),cmd:['ghoulcaller-gisa'],cards:{'ghoulcaller-gisa':1,'sol-ring':1,swamp:20},pr:{},status:'draft',runs:[],notes:[],visibility:'private'};}
(async()=>{
const original=fs.readFileSync(path.join(root,'app.js'),'utf8');
const mark='// #1125 deck visibility UI. Loads only';
const insertion="window.__qa={setAccount(v){accountShellDocument=v;},getAccount(){return accountShellDocument;},openMenu(id){startAccountOperation(accountShellDocument,document.querySelector('[data-dmore=\"'+id+'\"]'),'options');},restrict:restrictMountedAccountControls,allowed:n=>accountEditorControls(n)};\n";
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
   // Release flag off: the account exposes no visibility port.
   await page.evaluate(()=>{window.__qa.setAccount({state:'ready',primary:'decks',states:[...document.querySelectorAll('[data-dmore]')].map(b=>({deckId:b.dataset.dmore,editable:/^deck/.test(b.dataset.dmore)})),guard:()=>true,editor:null,operation:null,actions:{refresh:async()=>{}}});window.__qa.restrict();});
   await page.waitForTimeout(700);
   assert.equal(await page.locator('[data-library-select]').count(),0,'no Select while the feature is off');
   await page.evaluate(()=>window.__qa.openMenu('deck0'));
   await page.locator('.account-library-operation').waitFor();await page.waitForTimeout(300);
   assert.equal(await page.locator('.sheet:not([data-dismissing]) :is([data-deck-visibility],[data-account-op="visibility"],[data-account-op="bulk-visibility"],[data-a="vis"])').count(),0,'no Visibility control while the feature is off');
   await page.keyboard.press('Escape');await page.waitForTimeout(400);
   // Feature on in the mock. deck0 is an existing deck with no new setting.
   await page.evaluate(()=>{
    const qa=window.__qa;qa.calls=[];
    const get=id=>state[id]||(state[id]={visibility:'unknown',active:false});
    // Saved visibility survives a reload through the mock's localStorage.
    const saved=JSON.parse(localStorage.getItem('qaVisibility')||'null');
    const state=saved||{deck0:{visibility:'unknown',active:false}};
    for(let i=1;i<6;i++)if(!state['deck'+i])state['deck'+i]={visibility:i%2?'friends':'private',active:false,version:1};
    qa.setAccount({state:'ready',primary:'decks',states:[...new Set([...document.querySelectorAll('[data-dmore]')].map(b=>b.dataset.dmore))].map(id=>({deckId:id,editable:/^deck/.test(id)})),guard:()=>true,editor:null,operation:null,actions:{
     refresh:async()=>{},
     async prepareVisibility(id){const s=get(id);return {visibility:s.visibility,active:s.active,async commit(choice){qa.calls.push([id,choice]);
       if(qa.offline)throw Object.assign(Error('offline'),{status:0});
       if(qa.conflict){qa.conflict=false;s.visibility='friends';s.version=(s.version||1)+1;throw Object.assign(Error('stale'),{status:409});}
       s.visibility=choice;s.version=(s.version||1)+1;localStorage.setItem('qaVisibility',JSON.stringify(state));
       return {visibility:choice,version:s.version,currentVersion:s.version,currentVisibility:choice,publication:{status:'not-published',reason:'analysis-not-current'}};}}}}});
    document.body.appendChild(document.createComment('qa'));
   });
   await page.evaluate(()=>{for(const type of ['click','keydown'])window.addEventListener(type,event=>{const m=window.__qa.getAccount();if(!m||event.key==='Tab')return;const target=event.target?.closest?.('button,input,select,textarea,a,[role=button],[contenteditable][role=textbox],#dlist .library-cover[data-library-selectable] .dt-hit[role=checkbox]');if(target&&window.__qa.allowed(target))return;event.preventDefault();event.stopImmediatePropagation();},true);window.__qa.restrict();});
   await page.locator('[data-library-select]').waitFor();
   await page.evaluate(()=>window.__qa.openMenu('deck0'));
   const menu=page.locator('.account-library-operation:not([data-dismissing])');
   await menu.locator('[data-deck-visibility]').waitFor();
   assert.equal(await menu.locator('[data-deck-visibility],[data-account-op="visibility"],[data-a="vis"]').count(),1);
   assert.equal(await menu.locator('[data-account-op="bulk-visibility"]').count(),0,'no separate Bulk visibility entry');
   await menu.locator('[data-deck-visibility]').click();
   const sheet=page.locator('.sheet.ec-visibility-sheet:not([data-dismissing])');
   await sheet.locator('[data-visibility-choice]').first().waitFor();
   const copy=await sheet.locator('[data-visibility-state]').innerText();
   assert.match(copy,/No visibility is set for this deck yet/);
   assert.match(copy,/earlier sharing with friends, a pod or a link stays as it was/);
   assert(!/Private\./.test(copy),'unknown existing deck is not claimed Private');
   assert.equal(await sheet.locator('[aria-checked="true"]').count(),0,'no choice marked for an unset deck');
   assert.deepEqual(await sheet.locator('[data-visibility-choice] b').allTextContents(),['Public','Friends only','Private']);
   if(out)await page.screenshot({path:path.join(out,tag+'-existing-unset.png')});
   await sheet.locator('.pk-head [data-visibility-close]').click();await sheet.waitFor({state:'detached'});
   // Select all covers only the current search results.
   await page.locator('[data-library-select]').click();
   await page.locator('[data-library-selection-bar]').waitFor();
   assert.equal(await page.locator('[data-library-select-all]').innerText(),'Select all decks');
   await page.locator('#dq').fill('Alpha');
   await page.waitForFunction(()=>document.querySelectorAll('#dlist .library-cover').length===3);
   await page.waitForTimeout(300);
   assert.equal(await page.locator('[data-library-select-all]').innerText(),'Select all results');
   await page.locator('[data-library-select-all]').click();
   assert.equal(await page.locator('[data-library-selection-count]').innerText(),'3 selected · 3 results');
   if(out)await page.screenshot({path:path.join(out,tag+'-select-results.png')});
   await page.locator('#dq').fill('');
   await page.waitForFunction(()=>document.querySelectorAll('#dlist .library-cover[id^="dt-deck"]').length===6);
   await page.waitForTimeout(300);
   assert.equal(await page.locator('[data-library-select-all]').innerText(),'Select all decks');
   assert.equal(await page.locator('[data-library-select-all]').isDisabled(),false,'clearing the search lets the user select every deck');
   await page.locator('[data-library-select-all]').click();
   assert.equal(await page.locator('[data-library-selection-count]').innerText(),'6 selected');
   await page.locator('[data-library-select-done]').click();
   const openDeck=async id=>{await page.locator('[data-dmore="'+id+'"]').first().click().catch(()=>{});
     if(!await page.locator('.account-library-operation:not([data-dismissing]) [data-deck-visibility]').count())await page.evaluate(id=>window.__qa.openMenu(id),id);
     const m=page.locator('.account-library-operation:not([data-dismissing])');await m.locator('[data-deck-visibility]').waitFor();await m.locator('[data-deck-visibility]').click();
     await sheet.locator('[data-visibility-choice]').first().waitFor();};
   const closeSheet=async()=>{await sheet.locator('.pk-head [data-visibility-close]').click();await sheet.waitFor({state:'detached'});};
   // Each option saves and is confirmed.
   await openDeck('deck1');
   for(const [choice,label] of [['public','Public'],['friends','Friends only'],['private','Private']]){
     await sheet.locator('[data-visibility-choice="'+choice+'"]').click();
     await page.waitForFunction(l=>(document.querySelector('[data-visibility-state]')?.textContent||'').startsWith('Visibility set to '+l+'.'),label);
     assert.equal(await sheet.locator('[aria-checked="true"]').getAttribute('data-visibility-choice'),choice);
   }
   await closeSheet();
   // Version conflict: nothing claimed, latest state shown after reopening.
   await page.evaluate(()=>window.__qa.conflict=true);
   await openDeck('deck2');
   await sheet.locator('[data-visibility-choice="public"]').click();
   await page.waitForFunction(()=>/changed elsewhere/.test(document.querySelector('[data-visibility-state]')?.textContent||''));
   await closeSheet();
   await openDeck('deck2');
   assert.equal(await sheet.locator('[aria-checked="true"]').getAttribute('data-visibility-choice'),'friends');
   await closeSheet();
   // Offline: unconfirmed, deck unchanged.
   await page.evaluate(()=>window.__qa.offline=true);
   await openDeck('deck3');
   const before=await sheet.locator('[aria-checked="true"]').getAttribute('data-visibility-choice');
   await sheet.locator('[data-visibility-choice="public"]').click();
   await page.waitForFunction(()=>/could not be confirmed/.test(document.querySelector('[data-visibility-state]')?.textContent||''));
   assert.equal(await sheet.locator('[aria-checked="true"]').getAttribute('data-visibility-choice'),before);
   await page.evaluate(()=>window.__qa.offline=false);
   await closeSheet();
   // Reload persistence: deck1 was saved Private.
   await page.reload();
   await page.locator('[data-dmore="deck1"]').first().waitFor();
   await page.evaluate(()=>{
    const state=JSON.parse(localStorage.getItem('qaVisibility')||'{}');const qa=window.__qa;
    qa.setAccount({state:'ready',primary:'decks',states:[...new Set([...document.querySelectorAll('[data-dmore]')].map(b=>b.dataset.dmore))].map(id=>({deckId:id,editable:/^deck/.test(id)})),guard:()=>true,editor:null,operation:null,actions:{refresh:async()=>{},
     async prepareVisibility(id){const s=state[id]||{visibility:'unknown',active:false};return {visibility:s.visibility,active:s.active,async commit(){throw Error('unused')}};}}});
    document.body.appendChild(document.createComment('qa2'));
   });
   await page.waitForTimeout(600);
   await openDeck('deck1');
   assert.equal(await sheet.locator('[aria-checked="true"]').getAttribute('data-visibility-choice'),'private','saved Private persists across reload');
   await closeSheet();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.deepEqual(errors,[]);
   console.log(tag,'PASS combined: flag off shows no control, unset deck copy truthful, Select all scoped to search results');
   await context.close();
  }finally{await browser.close();}
 }
}finally{await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
