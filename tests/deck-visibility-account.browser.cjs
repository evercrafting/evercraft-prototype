// Signed-in Visibility menu and Library bulk selection, using the app's real sheet builder.
// The account visibility port is synthetic and exists only in this test.
const assert=require('node:assert/strict');
const fs=require('fs'),path=require('path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=process.cwd();
const mode='ui';
const {serveHomeScreen,useLocalLibrary}=require(path.join(root,'tests/support/local-home-screen.cjs'));
const out=process.env.EC_SHOTS||'';if(out)fs.mkdirSync(out,{recursive:true});
const LONG='The Absolutely Enormous Ghoulcaller Gisa Zombie Tribal Sacrifice Aristocrats Deck With A Very Long Name';
const all=[['webkit',320,568],['webkit',390,844],['chromium',360,800],['chromium',1363,900]];
const profiles=process.env.EVERCRAFT_QA_ENGINE?all.filter(p=>p[0]===process.env.EVERCRAFT_QA_ENGINE):all;
(async()=>{
const crypto=require('crypto');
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
   const decks={};
   for(let i=0;i<5;i++){const id='deck'+i;decks[id]={id,kind:'personal',name:i===1?LONG:'Deck '+(i+1),cmd:['ghoulcaller-gisa'],cards:{'ghoulcaller-gisa':1,'sol-ring':1,swamp:20},pr:{},status:'draft',runs:[],notes:[],visibility:'private'};}
   await useLocalLibrary(context,'Visibility QA',{decks});
   await context.route('**/*',route=>{
     const u=new URL(route.request().url());
     return route.request().method()==='GET'&&u.origin===new URL(host.base).origin?route.continue():route.abort();
   });
   const page=await context.newPage();page.setDefaultTimeout(10000);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(host.base+'#/decks');
   await page.locator('[data-dmore="deck0"]').first().waitFor();
   const tag=mode+'-'+engine+'-'+width;
   await page.evaluate(()=>{
    const state={};
    const qa=window.__qa;
    qa.calls=[];qa.state=state;
    const get=id=>state[id]||(state[id]={visibility:id==='deck1'?'private':'friends',active:false});
    const mounted={state:'ready',primary:'decks',states:Object.keys(window.__ids||{}).map(x=>x),guard:()=>true,editor:null,operation:null,actions:{
      refresh:async()=>{},
      async prepareVisibility(id){
        qa.calls.push(['prepare',id]);
        const s=get(id);
        return {visibility:s.visibility,active:s.active,async commit(choice){
          qa.calls.push(['commit',id,choice]);
          if(qa.failBulk&&id==='deck2')throw Object.assign(Error('conflict'),{status:409});
          s.visibility=choice;s.active=choice==='public';
          return {visibility:choice,version:2,currentVersion:2,currentVisibility:choice,publication:{status:choice==='public'?'published':'not-published',reason:'public-intent-absent'}};
        }};
      }
    }};
    mounted.states=[...new Set([...document.querySelectorAll('[data-dmore]')].map(b=>b.dataset.dmore))].map(id=>({deckId:id,editable:/^deck[0-3]$/.test(id)}));
    qa.setAccount(mounted);
    document.body.appendChild(document.createComment('qa'));
   });
   await page.evaluate(()=>{
    // Same admission rule as the signed-in window listener: only allowed controls receive events.
    for(const type of ['click','keydown'])window.addEventListener(type,event=>{
      const m=window.__qa.getAccount();if(!m)return;
      if(event.key==='Tab')return;
      const target=event.target?.closest?.('button,input,select,textarea,a,[role=button],[contenteditable][role=textbox],#dlist .library-cover[data-library-selectable] .dt-hit[role=checkbox]');
      if(target&&window.__qa.allowed(target))return;
      if(type==='click'||type==='keydown'){
        event.preventDefault();event.stopImmediatePropagation();
      }
    },true);
    window.__qa.restrict();
   });
   await page.waitForTimeout(700);
   const info=await page.evaluate(()=>({select:document.querySelectorAll('[data-library-select]').length,selectDisabled:document.querySelector('[data-library-select]')?.disabled}));

   await page.evaluate(()=>window.__qa.openMenu('deck1'));
   await page.locator('.account-library-operation').waitFor();
   await page.waitForTimeout(250);
   const menu=await page.evaluate(()=>[...document.querySelectorAll('.sheet:not([data-dismissing])')].map(s=>({cls:s.className,items:[...s.querySelectorAll('.dmore button,.dmore a')].map(b=>({text:b.innerText.replace(/\s+/g,' '),vis:b.matches('[data-a=vis],[data-account-op=visibility],[data-deck-visibility]'),bulk:b.matches('[data-account-op=bulk-visibility]'),disabled:b.disabled}))})));
   assert.equal(menu.length,1);
   assert.equal(menu[0].items.filter(item=>item.vis).length,1,'one Visibility entry per deck');
   assert.equal(menu[0].items.filter(item=>item.bulk).length,0,'bulk changes use Library selection');
   assert.equal(info.select,1);
   await page.locator('.sheet:not([data-dismissing]) :is([data-a=vis],[data-account-op=visibility],[data-deck-visibility])').first().click();
   const sheet=page.locator('.sheet:not([data-dismissing])').last();
   await sheet.locator(':is([data-visibility-choice],[data-account-op=visibility-choice])').first().waitFor();
   await page.waitForTimeout(500);
   const facts=await sheet.evaluate(s=>({cls:s.className,text:s.innerText,headers:[...s.querySelectorAll('h3')].map(h=>h.textContent),overflow:document.documentElement.scrollWidth>innerWidth||s.scrollWidth>s.clientWidth+1}));
   const mark=await sheet.locator('[aria-checked=true] .ec-visibility-mark').evaluate(e=>{const r=e.getBoundingClientRect(),svg=e.querySelector('svg'),b=e.closest('button').getBoundingClientRect(),label=e.closest('button').querySelector('b').getBoundingClientRect();return {width:r.width,height:r.height,opacity:getComputedStyle(e).opacity,svg:!!svg,right:r.right,buttonRight:b.right,afterLabel:r.left>=label.right};});
   assert(mark.svg&&mark.width>0&&mark.opacity==='1'&&mark.afterLabel&&mark.right<=mark.buttonRight);
   const visuals=await sheet.evaluate(s=>{
     const e=s.querySelector('[aria-checked=true] .ec-visibility-mark'),svg=e.querySelector('svg');
     const c=getComputedStyle(s);
     const fonts=[...s.querySelectorAll('*')].filter(n=>[...n.childNodes].some(t=>t.nodeType===3&&t.textContent.trim())).map(n=>{const q=getComputedStyle(n);return {text:n.textContent.trim().slice(0,40),size:parseFloat(q.fontSize),family:q.fontFamily.split(',')[0]};});
     const choice=s.querySelector('.ec-visibility-choice');
     return {color:getComputedStyle(e).color,stroke:getComputedStyle(svg).stroke,background:c.backgroundColor,backdrop:c.backdropFilter||c.webkitBackdropFilter,opacity:c.opacity,fonts,grid:getComputedStyle(choice).gridTemplateColumns,chrome:!!s.querySelector('.sheet-chrome')};
   });
   if(out)await page.screenshot({path:path.join(out,tag+'-single.png')});
   {
     assert.deepEqual(facts.headers,['Visibility']);assert(!facts.text.includes('Deck options'));
     await sheet.locator('[data-visibility-choice=public]').click();
     await page.waitForFunction(()=>/Visibility set to Public/.test(document.querySelector('[data-visibility-state]')?.textContent||''));
     await sheet.locator('[data-visibility-close]').click();
   }
   await page.waitForTimeout(300);
   await page.evaluate(()=>{const m=window.__qa.getAccount();window.__qa.restrict();});
   const lib=await page.evaluate(()=>[...document.querySelectorAll('[data-library-select]')].map(e=>({disabled:e.disabled,allowed:window.__qa.allowed(e)})));
   await page.locator('[data-library-select]').click();
   await page.locator('[data-library-selection-bar]').waitFor();
   await page.locator('#dt-deck0 .dt-hit').click();
   await page.locator('#dt-deck1 .dt-hit').click();
   await page.locator('#dt-deck2 .dt-hit').click();
   await page.locator('#dt-deck1').scrollIntoViewIfNeeded();
   const selectedStyle=await page.locator('#dt-deck1').evaluate(e=>({shadow:getComputedStyle(e).boxShadow,badge:getComputedStyle(e,'::after').backgroundColor,tabindex:e.querySelector('.dt-hit').getAttribute('tabindex')}));
   assert.equal(selectedStyle.badge,'rgb(238, 176, 109)');
   assert.equal(visuals.color,'rgb(238, 176, 109)');
   assert.equal(visuals.stroke,'rgb(238, 176, 109)');
   assert(visuals.fonts.length&&visuals.fonts.every(f=>f.size>=13&&/Inter/i.test(f.family)));
   if(out)await page.screenshot({path:path.join(out,tag+'-library.png')});
   await page.locator('[data-library-selection-visibility]').click();
   await page.locator('.ec-visibility-sheet [data-visibility-choice=public]').waitFor();
   await page.locator('.ec-visibility-sheet [data-visibility-choice=public]').click();
   await page.waitForTimeout(400);
   const bulk=page.locator('.ec-visibility-sheet:not([data-dismissing])');
   await bulk.locator('[data-visibility-apply]').scrollIntoViewIfNeeded();
   if(out)await page.screenshot({path:path.join(out,tag+'-bulk.png')});
   await page.evaluate(()=>window.__qa.failBulk=true);
   await bulk.locator('[data-visibility-apply]').click();
   await page.locator('[data-visibility-bulk-result]').waitFor();
   await page.waitForTimeout(300);
   if(out)await page.screenshot({path:path.join(out,tag+'-result.png')});
   const writes=await page.evaluate(()=>window.__qa.calls.filter(c=>c[0]==='commit'));
   assert.deepEqual(writes,[['commit','deck1','public'],['commit','deck0','public'],['commit','deck1','public'],['commit','deck2','public']]);
   await page.keyboard.press('Escape');
   await page.locator('.ec-visibility-sheet:not([data-dismissing])').waitFor({state:'hidden'});
   assert.equal(await page.locator('[data-library-selection-count]').innerText(),'1 selected');
   const readOnly=await page.locator('#dt-deck4 .dt-hit').getAttribute('aria-disabled');
   assert.equal(readOnly,'true');
   await page.locator('#dt-deck4 .dt-hit').dispatchEvent('click');
   assert.equal(await page.locator('[data-library-selection-count]').innerText(),'1 selected');
   await page.locator('[data-library-select-all]').click();
   assert.equal(await page.locator('[data-library-selection-count]').innerText(),'4 selected');
   await page.locator('[data-library-selection-visibility]').click();
   await page.locator('.ec-visibility-sheet [data-visibility-choice=private]').click();
   await page.evaluate(()=>window.__qa.failBulk=false);
   await page.locator('[data-visibility-apply]').click();
   await page.locator('[data-visibility-bulk-result]').waitFor();
   await page.waitForFunction(()=>!document.querySelector('[data-library-selection-bar]'));
   await page.locator('.ec-visibility-sheet .acts [data-visibility-close]').click();
   assert.equal(await page.locator('#dlist [data-library-selectable]').count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   console.log(tag,'PASS');
   assert.deepEqual(errors,[]);
   await context.close();
  }finally{await browser.close();}
 }
}finally{await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
