const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';

(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  let browser;
  try{
    browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']}));
    for(const [width,motion] of [[320,'no-preference'],[390,'reduce']]){
      const context=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width,height:844},serviceWorkers:'block',reducedMotion:motion});
      try{
        await useLocalLibrary(context,'QA Owner',{profile:{name:'QA Owner',bio:''},decks:{
          retained:{id:'retained',kind:'personal',name:'Retained QA deck',cmd:['ghoulcaller-gisa'],cards:{'ghoulcaller-gisa':1,swamp:20},pr:{},status:'draft',runs:[],notes:[],tests:[],newAt:{},visibility:'private'}
        }});
        await context.route(url=>url.origin!==new URL(host.base).origin,route=>route.abort());
        await context.route('**/installed-social/auth/bootstrap.mjs?*',route=>route.fulfill({contentType:'text/javascript',body:`
          import {createAccountReleaseAdmission} from '../../account-sync/release-admission.mjs';
          import {connectRetainedDeviceBackup} from '../../account-sync/installed-shell-bootstrap.mjs';
          import {observeAccountProfile} from '../installed-ui/profile-account-avatar.mjs?v=profile-polish1-save-draft1-photo-editor2-privacy-rows1';
          const scope={subject:'45454545-4545-4545-8545-454545454545',generation:1};
          let current=scope,revision=1;
          let profile={name:'QA Owner',bio:'',handle:'qa_owner',theme:'teal',discoverable:false,acceptsRequests:true};
          const project=()=>({relationship:'self',id:scope.subject,display_name:profile.name,bio:profile.bio,
             handle:profile.handle,theme:profile.theme,discoverable:profile.discoverable,accepts_requests:profile.acceptsRequests});
          const rev=()=>String(revision).padStart(64,'0');
          const qa=window.profileQA={attempts:0,writes:0,deckWrites:0,deckMounts:0,legacyWrites:0,opens:0,hold:true,fail:false,mutationIds:[],mode:'canonical',project};
          const state={state:'signed-in',generation:1,handle:'qa_owner',discoverable:false};
          const account=window.EvercraftAccount={snapshot:()=>state,localAccess:()=>true,syncScope:()=>current,
            getStatus:async()=>state,profileSettings:()=>project()};
          const client={
            async verifiedAccountProfile(){return {data:{subject:scope.subject,data:{revision:rev(),profile:{...profile}}},isCurrent:()=>current===scope};},
            accountDeckSender(){
              const send=()=>{qa.deckWrites++;throw Error('Deck writes forbidden');};
              send.profile=async({session,mutation,isCurrent})=>{
                if(session.subject!==scope.subject||!isCurrent()||mutation.baseRevision!==rev())throw Error('Invalid revision or scope');
                qa.attempts++;qa.mutationIds.push(mutation.id);
                if(qa.hold)await new Promise(resolve=>qa.release=resolve);
                if(!isCurrent()||qa.fail)throw Error('Fixture unavailable');
                qa.writes++;profile={...mutation.profile};revision++;
                return {subject:scope.subject,mutationId:mutation.id,status:'applied',revision:rev()};
              };return send;
            }
          };
          const ports=()=>window.EvercraftAccountSyncPorts?Promise.resolve():new Promise(resolve=>window.addEventListener('evercraft:account-library-ports-ready',resolve,{once:true}));
          const admission=createAccountReleaseAdmission({currentScope:()=>current,deviceLibraryState:()=> 'present',
            readMode:async()=>({data:{subject:scope.subject,data:{mode:qa.mode}},isCurrent:()=>current===scope}),
            activate:()=>{qa.deckMounts++;throw Error('Deck activation forbidden');},
            retain:async(_,isCurrent)=>{qa.opens++;await ports();return connectRetainedDeviceBackup({account,client,window,isCurrent});}
          });
          Object.defineProperty(window,'EvercraftAccountSyncProfileWrite',{get:admission.profileWriter});
          Object.defineProperty(window,'EvercraftAccountLibraryAdmission',{value:admission.deviceWritable});
          qa.check=()=>admission.check();
          qa.switchAway=()=>{current=null;state.state='signed-out';state.generation++;return admission.check();};
          observeAccountProfile({snapshot:account.snapshot,api:async(url,data)=>{
            if(data){qa.legacyWrites++;throw Error('Legacy mutation forbidden');}
            return {data:project()};
          }});
          void admission.check();
        `}));
        const page=await context.newPage();page.setDefaultTimeout(12000);
        const errors=[];page.on('pageerror',error=>errors.push(error.message));
        await page.goto(host.base+'#/profile',{waitUntil:'domcontentloaded'});
        await page.getByRole('link',{name:'Edit Profile'}).tap();
        const requests=page.getByRole('switch',{name:'Allow friend requests',exact:true});
        const save=page.locator('[data-a=pfsave]');
        const bar=page.locator('.ec-context-save-bar');
        const status=page.locator('#profile-save-status');
        await requests.waitFor();
        await page.evaluate(()=>window.profileQA.check());
        assert(await requests.isChecked());
        const initialDeck=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.retained);
        assert(initialDeck);
        const box=locator=>locator.evaluate(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(n=>Math.round(n));});
        const paint=locator=>locator.evaluate(el=>{const s=getComputedStyle(el);return [s.backgroundColor,s.color,s.opacity,s.boxShadow];});
        async function readyGeometry(){
          await save.waitFor();
          await page.waitForFunction(()=>getComputedStyle(document.querySelector('.ec-context-save-bar')).opacity==='1');
          return {button:await box(save),bar:await box(bar),field:await paint(requests),buttonPaint:await paint(save)};
        }
        await requests.tap();
        const ready=await readyGeometry();
        await save.tap();
        await page.waitForFunction(()=>typeof window.profileQA.release==='function');
        assert(await save.isDisabled());assert(await requests.isDisabled());
        assert.equal(await save.getAttribute('aria-busy'),'true');
        assert.equal(await save.textContent(),'Saving…');
        assert.equal(await save.evaluate(el=>el.getAnimations().some(a=>a.id==='evercraft-shared-tap-feedback')),false);
        assert.deepEqual(await box(save),ready.button);
        assert.deepEqual(await box(bar),ready.bar);
        assert.deepEqual(await paint(requests),ready.field);
        const pendingPaint=await paint(save);
        assert.deepEqual(pendingPaint.slice(0,2),ready.buttonPaint.slice(0,2));
        assert.equal(pendingPaint[2],'1');assert.equal(pendingPaint[3],'none');
        assert.equal(await save.evaluate(el=>getComputedStyle(el,'::before').animationName),motion==='reduce'?'none':'ec-context-save-spin');
        await save.evaluate(el=>el.click()); // disabled duplicate activation
        assert.equal(await page.evaluate(()=>window.profileQA.attempts),1);
        assert.equal(await page.getByText('Profile updated',{exact:true}).count(),0);
        await page.evaluate(()=>{window.profileQA.hold=false;window.profileQA.release();});
        await page.waitForFunction(()=>document.getElementById('profile-save-status')?.dataset.tone==='success');
        await bar.waitFor({state:'hidden'});
        assert.equal(await page.evaluate(()=>window.profileQA.project().accepts_requests),false);
        assert.equal(await save.textContent(),'Save changes');

        // Failure retains the draft and an exact retry sends the same durable
        // mutation ID, then authoritative readback confirms the change.
        await requests.tap();
        await readyGeometry();
        await page.evaluate(()=>{window.profileQA.fail=true;});
        await save.tap();
        await page.waitForFunction(()=>document.getElementById('profile-save-status')?.textContent.includes('Your edits are still here'));
        assert(await requests.isChecked());assert(await save.isEnabled());
        assert.equal(await page.evaluate(()=>window.profileQA.project().accepts_requests),false);
        assert.equal(await page.getByText('Profile updated',{exact:true}).count(),0);
        await page.evaluate(()=>{window.profileQA.fail=false;});
        await save.tap();
        await page.waitForFunction(()=>document.getElementById('profile-save-status')?.dataset.tone==='success');
        await bar.waitFor({state:'hidden'});
        const result=await page.evaluate(()=>({writes:window.profileQA.writes,attempts:window.profileQA.attempts,ids:window.profileQA.mutationIds,
          deckMounts:window.profileQA.deckMounts,deckWrites:window.profileQA.deckWrites,legacyWrites:window.profileQA.legacyWrites,
          opens:window.profileQA.opens,requests:window.profileQA.project().accepts_requests,deck:JSON.parse(localStorage.ec5).decks.retained}));
        assert.equal(result.writes,2);assert.equal(result.attempts,3);
        assert.equal(result.ids[1],result.ids[2]);assert.notEqual(result.ids[0],result.ids[1]);
        assert.equal(result.deckMounts,0);assert.equal(result.deckWrites,0);assert.equal(result.legacyWrites,0);
        assert.equal(result.opens,1);assert.equal(result.requests,true);assert.deepEqual(result.deck,initialDeck);
        // Leaving and reopening the editor shows the verified persisted choice.
        await page.getByRole('link',{name:'Profile',exact:true}).tap();
        await page.getByRole('link',{name:'Edit Profile'}).tap();
        await requests.waitFor();assert(await requests.isChecked());assert(!await save.isVisible());
        assert.deepEqual(errors,[]);
        console.log(width+'px '+motion+': retained account profile, stable save geometry, duplicate tap, durable retry, persisted settings, unchanged deck');
      }finally{await context.close();}
    }
  }finally{await browser?.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
