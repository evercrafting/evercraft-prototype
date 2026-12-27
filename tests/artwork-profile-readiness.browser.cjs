/* Existing protected mobile check: synthetic self receipt and delayed art only. */
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit:chromium).launch(wk?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']});
 let releaseArt;
 const artGate=new Promise(resolve=>{releaseArt=resolve});
 try{
  const context=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},serviceWorkers:'block'});
  try{
   await useLocalLibrary(context,'Ready owner',{profile:{name:'Ready owner',banner:'./img/profile/night.webp',avatar:'./img/profile/ember.webp'}});
   await context.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
   // Only the exact synthetic bootstrap and the next route's artwork are delayed.
   await context.route('**/installed-social/auth/bootstrap.mjs?*',route=>route.fulfill({contentType:'text/javascript',body:`
    import {createAppAccount} from './app-account.mjs?v=phone-signin1-profile-polish1';
    import {observeAccountProfile} from '../installed-ui/profile-account-avatar.mjs?v=profile-polish1-save-draft1-photo-editor2-privacy-rows1-syncwriter1-synconboarding1';
    const owner={relationship:'self',id:'45454545-4545-4545-8545-454545454545',display_name:'Ready owner',handle:'ready_owner',bio:'',discoverable:false,accepts_requests:true};
    window.readinessQA={reads:0};
    const account=createAppAccount({client:{action:async()=>[owner]},storage:localStorage,localByDefault:true,notify:detail=>window.dispatchEvent(new CustomEvent('evercraft:account-changed',{detail}))});
    window.EvercraftAccount=account;
    observeAccountProfile({snapshot:account.snapshot,api:async()=>{window.readinessQA.reads++;await new Promise(r=>setTimeout(r,2500));return {data:{...owner}}}});
    await account.getStatus();
   `}));
   let delayed=0;
   await context.route('**/img/primary-3x2/forgotten-realm-*.webp',async route=>{delayed++;await artGate;try{await route.continue()}catch{}});
   await context.addInitScript(()=>{
    const animate=Element.prototype.animate;
    window.entryQA=[];
    Element.prototype.animate=function(frames,options){
      const result=animate.call(this,frames,options);
      if(result.id==='evercraft-text-reveal'||this.closest('.primary-five-banner'))window.entryQA.push({route:location.hash,target:this});
      return result;
    };
   });
   const page=await context.newPage();
   await page.goto(host.base+'#/profile',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.EvercraftAccount?.profileSettings?.()?.handle==='ready_owner');
   let geometry;
   for(let i=0;i<3;i++){
    await page.getByRole('link',{name:'Edit Profile',exact:true}).tap();
    // The first rendered editor frame must already contain the verified fields.
    const ready=await page.evaluate(()=>new Promise(resolve=>{
      const read=()=>{
        const editor=document.querySelector('main.profile-editor');
        if(!editor){requestAnimationFrame(read);return;}
        const handle=editor.querySelector('[data-evercraft-profile-username] input');
        const privacy=editor.querySelector('[aria-label="Private profile"]');
        const requests=editor.querySelector('[aria-label="Allow friend requests"]');
        resolve({value:handle?.value,privacy:privacy?.checked,requests:requests?.checked,
          disabled:privacy?.disabled,loading:editor.textContent.includes('Loading Social settings'),bio:editor.querySelector('#pfbio').getBoundingClientRect().top});
      };
      requestAnimationFrame(read);
    }));
    assert.equal(ready.value,'ready_owner');assert.equal(ready.privacy,true);
    assert.equal(ready.requests,true);assert.equal(ready.disabled,false);assert.equal(ready.loading,false);
    if(geometry===undefined)geometry=ready.bio;else assert(Math.abs(geometry-ready.bio)<=1,'editor geometry shifted on repeat entry');
    await page.evaluate(()=>{location.hash='#/profile'});
    await page.getByRole('link',{name:'Edit Profile',exact:true}).waitFor();
   }
   assert.equal(await page.evaluate(()=>window.readinessQA.reads),0,'already verified receipt must not trigger another private read');
   await page.evaluate(()=>{location.hash='#/home'});
   await page.getByRole('heading',{name:'Home',exact:true}).waitFor();
   await page.getByRole('link',{name:'Cards',exact:true}).tap();
   // The current screen stays intact while the deliberately held destination
   // bitmap is unavailable. The release is explicit, not a sleep for paint.
   await page.waitForFunction(()=>location.hash==='#/cards');
   assert(delayed>0,'the route really requested held artwork');
   assert.equal(await page.locator('.directory-hero h1').count(),0,'never expose an unready new header');
   assert.equal(await page.locator('.home-original-art img').evaluate(img=>img.complete&&img.naturalWidth>0),true);
   releaseArt();
   const title=page.locator('.directory-hero h1');await title.waitFor();
   const firstRoute=await title.evaluate(el=>{const img=el.closest('.primary-five-banner').querySelector('img'),style=getComputedStyle(el);return {ready:img.complete&&img.naturalWidth>0,opacity:style.opacity,transform:style.transform}});
   assert(firstRoute.ready,'first visible Directory must have its decoded artwork');
   await page.waitForFunction(()=>window.entryQA.filter(r=>r.route==='#/cards'&&r.target.matches('.primary-banner-caption h1')).length===1);
   console.log((wk?'WebKit':'Chromium')+': verified profile controls and held destination artwork commit atomically, with the approved title cue');
  }finally{releaseArt();await context.close()}
  // Real cold Home and retained-document reload, with only the exact policy
  // import held. The unavailable result exercises the ordinary reconciliation
  // path without asserting any fabricated current policy or bracket.
  const launch=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},serviceWorkers:'block'});
  try{
   const deck={id:'launch-ready',name:'Launch readiness fixture',kind:'personal',cmd:['ghoulcaller-gisa'],cards:{'ghoulcaller-gisa':1,swamp:10},pr:{'ghoulcaller-gisa':{id:'bbd9aba4-6db6-417b-8515-5617f0acdc9b',set:'c14',lang:'en'}},newAt:{},notes:[],runs:[],visibility:'private',status:'draft',opened:1765000000000};
   await useLocalLibrary(launch,'Launch fixture',{profile:{name:'Local launch owner'},decks:{[deck.id]:deck},pins:[deck.id]});
   await launch.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
   let requests=0,authorityRequests=0,releaseAuthority;
   let authorityGate=new Promise(resolve=>releaseAuthority=resolve);
   await launch.route('**/data/commander-artwork-rights.json?*',async route=>{
    authorityRequests++;await authorityGate;try{await route.continue()}catch{}
   });
   // Fulfill the exact reviewed cover with a local test bitmap; no external
   // provider or account traffic. Its URL remains the actual catalog source.
   const coverOrigin='https://cards.scryfall.io';
   await launch.route(url=>url.origin===coverOrigin&&url.pathname.includes('bbd9aba4-6db6-417b-8515-5617f0acdc9b'),route=>route.fulfill({path:'img/ghoulcaller-gisa-art.webp',contentType:'image/webp',headers:{'Access-Control-Allow-Origin':'*'}}));
   // WebKit may reuse the already loaded module bytes on reload. Hold its
   // actual async boot on each fresh document, not the HTTP request.
   await launch.addInitScript(()=>{
    Object.defineProperty(navigator,'standalone',{configurable:true,value:true});
    window.launchQAPolicyGate=new Promise(resolve=>{window.launchQAReleasePolicy=resolve});
    window.launchQACues=[];
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(frames,timing){
      if(this.matches('#home-title,#greet,#home-greeting-time,#home-greeting-name,.deck-library-label,.deck-library-display-name,.directory-hero h1,.tools-hero h1,.magic-original-art h1,.magic-kicker,#explore-title'))
        window.launchQACues.push({target:this.id||this.className,route:location.hash,surface:this.closest(".primary-five-banner")?.className||null,frames,timing,stamp:performance.now()});
      const animation=animate.call(this,frames,timing);
      if(this.matches('#greet,#home-greeting-name')){
        (window.launchQAHomeAnimations||={})[this.id]=animation;
      }
      return animation;
    };
    window.launchQAFrames=[];
    window.launchQAStatus=[];
    function sampleLaunchStatus(){
      const status=document.getElementById("evercraft-launch-check");
      if(status&&getComputedStyle(status).display!=="none")window.launchQAStatus.push(status.querySelector("[role=status]").textContent);
      if(!window.launchQAFirst)requestAnimationFrame(sampleLaunchStatus);
    }
    requestAnimationFrame(sampleLaunchStatus);
    let scheduled=false;const seen=new WeakSet();
    function capture(){
     if(scheduled)return;scheduled=true;
     requestAnimationFrame(()=>{
      scheduled=false;
      for(const header of document.querySelectorAll('main.primary-five > .primary-five-banner,#explore-layer .explore-header')){
       if(seen.has(header)||header.closest('#explore-layer:not(.explore-open)'))continue;seen.add(header);
       const art=header.querySelector('img'),title=header.querySelector('[data-illustrated-title],h1,h2');
       const cs=getComputedStyle(title),hs=getComputedStyle(header);
       window.launchQAFrames.push({surface:header.className,route:location.hash,ready:art.complete&&art.naturalWidth>0,opacity:Number(cs.opacity),transform:cs.transform,headerTransform:hs.transform,headerOpacity:Number(hs.opacity)});
      }
     });
    }
    new MutationObserver(capture).observe(document,{childList:true,subtree:true});
    capture();
    window.launchQAFirst=null;
    const sample=()=>{
     const tile=document.querySelector('.home-resume-tile'),title=document.querySelector('#home-title');
     const launch=document.getElementById('evercraft-launch-check');
     if(!tile||!title||document.hidden||launch&&getComputedStyle(launch).display!=='none'){requestAnimationFrame(sample);return}
     const art=tile.querySelector('img[data-deck-decoration]');
     window.launchQAFirst={name:document.querySelector('#home-greeting-name')?.textContent,source:art?.getAttribute('src')||null,pending:title.hasAttribute('data-primary-entry-pending'),opacity:Number(getComputedStyle(title).opacity),artWidth:art?.naturalWidth||0,
       stamp:performance.now(),cues:window.launchQACues.length,heroWidth:document.querySelector(".home-original-art img")?.naturalWidth||0,titleOpacity:Number(getComputedStyle(title).opacity),titleTransform:getComputedStyle(title).transform};
    };
    requestAnimationFrame(sample);
   });
   await launch.route('**/commander-policy/v1/pages-commander-runtime-v1.mjs',async route=>{
    requests++;
    await route.fulfill({contentType:'text/javascript',body:`
      export async function bootPagesCommanderPolicy(){
        window.launchQAPolicyEntered=true;
        await window.launchQAPolicyGate;
        window.launchQAPolicyReturned=true;
        return {status:'unavailable',reason:'synthetic-delayed-policy'};
      }
    `});
   });
   const page=await launch.newPage();
   for(let i=0;i<3;i++){
    if(i>0)authorityGate=new Promise(resolve=>releaseAuthority=resolve);
    if(i===0)await page.goto(host.base+'#/home',{waitUntil:'domcontentloaded'});
    else await page.reload({waitUntil:'domcontentloaded'});
    await page.getByRole('heading',{name:'Home',exact:true}).waitFor();
    await page.locator('.home-resume-tile').waitFor();
    await page.waitForFunction(()=>window.launchQAFirst!==null);
    const first=await page.evaluate(()=>window.launchQAFirst);
    assert.equal(first.name,'Local launch owner','local profile name belongs to first Home frame');
    assert.match(first.source||'',/bbd9aba4-6db6-417b-8515-5617f0acdc9b/,'first mounted frame needs the approved exact artwork even while the large catalog is blocked');
    await page.waitForFunction(()=>['greet','home-greeting-name'].every(id=>window.launchQACues.filter(c=>c.target===id).length===1));
    const [cue,nameCue]=await page.evaluate(()=>['greet','home-greeting-name'].map(id=>window.launchQACues.find(c=>c.target===id)));
    assert(first.heroWidth>0&&first.artWidth>0,'first Home frame has both decoded pictures');
    assert.deepEqual(await page.evaluate(()=>window.launchQAStatus),[],'normal opening must not flash a status or loading screen');
    assert(first.titleOpacity>=0&&first.titleOpacity<=1);
    assert.equal(first.pending,true,'first title pose must be primed, not flash at resting opacity');
    assert.equal(first.cues,0,'first visible app-shell frame must precede the text entrance');
    assert(cue.stamp>=first.stamp,'header animation starts after the app opens, not during pre-paint mount');
    assert.equal(cue.timing.duration,1500);assert.equal(cue.timing.delay,0);assert.equal(cue.frames[0].opacity,0);
    assert.deepEqual(cue.frames,[{opacity:0,transform:'translate(-8px,-4px)'},{opacity:.55,transform:'translate(-1px,-3px)',offset:.57},{opacity:1,transform:'translate(0,0)'}],'preserve the original single greeting movement');
    assert.deepEqual(nameCue.frames,[{opacity:0},{opacity:1}],'name must fade without independent translation');
    assert.deepEqual(nameCue.timing,{delay:700,duration:800,easing:'cubic-bezier(.25,.55,.3,1)',fill:'backwards'},'a perceptible greeting-first interval and a soft name reveal');
    assert.equal(await page.evaluate(()=>window.launchQACues.filter(c=>c.target==='home-greeting-time').length),0,'never animate a clipped greeting row separately');
    // Sample actual browser-computed poses on the entry clock (not just the
    // requested keyframes); then restore the original animation time.
    if(i===0){
      const poses=await page.evaluate(()=>{
        const {greet,name}= {greet:document.querySelector('#greet'),name:document.querySelector('#home-greeting-name')};
        const greeting=document.querySelector('#home-greeting-time');
        const animations=[window.launchQAHomeAnimations.greet,window.launchQAHomeAnimations['home-greeting-name']];
        const times=animations.map(a=>a.currentTime);
        animations.forEach(a=>a.pause());
        const poses=[0,350,650,900,1200,1500].map(t=>{
          animations.forEach(a=>a.currentTime=t);
          const g=getComputedStyle(greet),n=getComputedStyle(name),r=getComputedStyle(greeting);
          const gb=greeting.getBoundingClientRect(),nb=name.getBoundingClientRect();
          return {greeting:Number(g.opacity)*Number(r.opacity),name:Number(g.opacity)*Number(n.opacity),nameTransform:n.transform,greetingTransform:r.transform,rowGap:nb.top-gb.top};
        });
        animations.forEach((a,j)=>{a.currentTime=times[j]??0;a.play()});
        return poses;
      });
      assert.equal(poses[0].greeting,0);assert.equal(poses[0].name,0);
      assert(poses[1].greeting>0&&poses[2].greeting>poses[1].greeting,'greeting is already arriving while name is invisible');
      assert.equal(poses[1].name,0);assert.equal(poses[2].name,0);
      assert(poses[3].name>0&&poses[3].name<poses[3].greeting,'name starts only after the greeting');
      assert(poses[4].name>poses[3].name,'name reveal progresses smoothly');
      assert.equal(poses[5].name,1);assert.equal(poses[5].greeting,1);
      for(const pose of poses){assert.equal(pose.nameTransform,'none');assert.equal(pose.greetingTransform,'none');assert(Math.abs(pose.rowGap-poses[0].rowGap)<.1,'rows share one fixed translation');}
    }
    assert.equal(await page.locator('[data-primary-entry-pending]').count(),0,'no stranded launch pose');
    assert.equal(await page.evaluate(()=>window.launchQAPolicyReturned===true),false,'text cue must not depend on the policy');
    await page.waitForFunction(()=>document.querySelector('.home-resume-tile img[data-deck-decoration]')?.naturalWidth>0);
    await page.waitForFunction(()=>document.querySelector('.home-original-art img')?.naturalWidth>0);
    await page.evaluate(()=>{
      window.launchQANodes=['main.home-page','#home-title','#greet','.home-original-art img','.home-resume-tile','.home-resume-tile img[data-deck-decoration]','#capnav'].map(selector=>document.querySelector(selector));
      window.launchQAMutations=0;
      const roots=window.launchQANodes;
      new MutationObserver(()=>{if(roots.some(node=>!node?.isConnected))window.launchQAMutations++}).observe(document.querySelector('#app'),{childList:true,subtree:true});
    });
    await page.waitForFunction(()=>window.launchQAPolicyEntered===true);
    assert.equal(await page.evaluate(()=>window.launchQAPolicyReturned===true),false,'policy must still be held');
    assert(requests>0,'cold document must request the actual policy module');
    assert(authorityRequests>0,'delayed authority was requested');
    releaseAuthority();
    await page.evaluate(()=>window.launchQAReleasePolicy());
    await page.waitForFunction(()=>window.launchQAPolicyReturned===true);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.evaluate(()=>{document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('pageshow'));});
    assert.deepEqual(await page.evaluate(()=>({mounted:window.launchQANodes.every(node=>node?.isConnected),remounts:window.launchQAMutations})),{mounted:true,remounts:0},'policy refresh must preserve the painted Home shell and cue nodes');
    assert.equal(await page.evaluate(()=>window.launchQACues.filter(c=>c.target==='greet').length),1,'late receipts and resume cannot replay Home');
    assert.equal(await page.evaluate(()=>window.launchQACues.filter(c=>c.target==='home-greeting-name').length),1,'late receipts and resume cannot replay the player name');
    assert.equal(await page.evaluate(()=>window.launchQACues.filter(c=>c.target==='home-title').length),1,'one Home title cue on cold launch');
    await page.getByRole('link',{name:'Decks',exact:true}).tap();
    await page.locator('#deck-library-title').waitFor();
    await page.waitForFunction(()=>window.launchQACues.filter(c=>c.target==='deck-library-label').length===1);
    await page.waitForFunction(()=>window.launchQAFrames.some(c=>c.surface.includes('library-original-art')));
    // Repeated Decks tab switching must reuse the actual decoded lead bitmap,
    // not discard it and initiate a second decode in the click-to-paint path.
    // The exact image and header stay ready on every first visible frame.
    await page.evaluate(()=>{
      const library=document.querySelector('main.decks-screen');
      window.libraryQAArt=library.querySelector('#dt-launch-ready img:is([data-deck-decoration],[data-commander-full-card]:not([hidden]))');
      window.libraryQAHeader=library.querySelector('.primary-five-banner img');
      window.libraryQABox=library.querySelector('.primary-five-banner').getBoundingClientRect().toJSON();
    });
    const lead=await page.evaluate(()=>({ready:window.libraryQAArt?.naturalWidth>0,source:window.libraryQAArt?.getAttribute("src"),tile:document.querySelector("#dlist>.library-cover")?.id,html:document.querySelector("#dt-launch-ready .deck-tile-art")?.outerHTML.slice(0,600)}));
    assert(lead.ready&&lead.tile==='dt-launch-ready'&&lead.source?.includes('bbd9aba4-6db6-417b-8515-5617f0acdc9b'),'Library first exact cover must already be decoded '+JSON.stringify(lead));
    for(let repeat=0;repeat<3;repeat++){
      await page.getByRole('link',{name:'Home',exact:true}).tap();
      await page.getByRole('heading',{name:'Home',exact:true}).waitFor();
      await page.waitForFunction(n=>window.launchQACues.filter(c=>c.target==='home-title').length===n,repeat+2);
      await page.getByRole('link',{name:'Decks',exact:true}).tap();
      await page.locator('#deck-library-title').waitFor();
      await page.waitForFunction(n=>window.launchQACues.filter(c=>c.target==='deck-library-label').length===n,repeat+2);
      const result=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
        const library=document.querySelector('main.decks-screen');
        const header=library.querySelector('.primary-five-banner');
        const art=library.querySelector('#dt-launch-ready img:is([data-deck-decoration],[data-commander-full-card]:not([hidden]))');
        const box=header.getBoundingClientRect(),prior=window.libraryQABox;
        resolve({sameArt:art===window.libraryQAArt,sameHeader:header.querySelector('img')===window.libraryQAHeader,
          ready:art?.naturalWidth>0,stable:['x','y','width','height'].every(k=>Math.abs(box[k]-prior[k])<1),
          fade:getComputedStyle(header,'::after').backgroundImage.includes('data:image/png;base64,')});
      })));
      assert.deepEqual(result,{sameArt:true,sameHeader:true,ready:true,stable:true,fade:true},'no duplicate decode or Library header shift on warm revisit');
    }
    await page.getByRole('link',{name:'Forge',exact:true}).tap();
    await page.locator('.tools-hero h1').waitFor();
    await page.waitForFunction(()=>window.launchQACues.some(c=>c.route==='#/tools'&&c.timing.duration===600));
    await page.waitForFunction(()=>window.launchQAFrames.some(c=>c.surface.includes('tools-original-art')));
    await page.getByRole('button',{name:'Explore',exact:true}).tap();
    const explore=page.getByRole('dialog',{name:'Explore',exact:true});
    await explore.waitFor();
    await page.waitForFunction(()=>window.launchQAFrames.some(c=>c.surface==='explore-header'));
    // The decoded art is stationary on entry, but the whole
    // illustrated header must fade with the tiles on exit, not snap away
    // after they finish. Sample the actual CSS transition at its midpoint.
    for(let repeat=0;repeat<2;repeat++){
      await page.waitForFunction(n=>window.launchQAFrames.filter(c=>c.surface==='explore-header').length>=n,repeat+1);
      await page.waitForFunction(()=>{const title=document.querySelector('#explore-title');return title&&title.getAnimations().length===0});
      const departure=await explore.evaluate(root=>{
        const header=root.querySelector('.explore-header'),art=header.querySelector('img'),title=header.querySelector('h2');
        const before=+getComputedStyle(header).opacity;
        root.querySelector('.explore-exit').click();
        getComputedStyle(header).opacity;
        const fade=header.getAnimations().find(a=>a.transitionProperty==='opacity');
        if(!fade)return {before,fade:false,opacity:+getComputedStyle(header).opacity};
        const duration=fade.effect.getTiming().duration;
        fade.pause();fade.currentTime=duration/2;
        const midpoint=+getComputedStyle(header).opacity;
        const stationary=getComputedStyle(header).transform==='none'&&getComputedStyle(title).transform==='none';
        fade.play();
        return {before,fade:true,midpoint,stationary,decoded:art.naturalWidth>0};
      });
      assert(departure.before===1&&departure.fade&&departure.midpoint>0&&departure.midpoint<1&&departure.stationary&&departure.decoded,'Explore art must fade during close without a separate text or geometry motion '+JSON.stringify(departure));
      await explore.waitFor({state:'detached'});
      await page.getByRole('button',{name:'Explore',exact:true}).tap();await explore.waitFor();
      await page.waitForFunction(()=>document.querySelector('#explore-layer.explore-open'));
    }

    assert.equal(await page.evaluate(()=>window.launchQACues.filter(c=>c.target==='explore-title').length),3,'every new Explore mount gets exactly one title cue');
    await explore.getByRole('link',{name:'New Releases',exact:true}).tap();
    await page.locator('.magic-original-art h1').waitFor();
    await page.waitForFunction(()=>window.launchQACues.some(c=>c.target==='cards-title'&&c.route==='#/new'));
    await page.waitForFunction(()=>window.launchQAFrames.some(c=>c.surface.includes('magic-original-art')));
    await page.getByRole('link',{name:'Cards',exact:true}).tap();
    await page.locator('.directory-hero h1').waitFor();
    await page.waitForFunction(()=>window.launchQACues.some(c=>c.route==='#/cards'&&c.timing.duration===600));
    await page.waitForFunction(()=>window.launchQAFrames.some(c=>c.surface.includes('directory-hero')));
    await page.getByRole('button',{name:'Explore',exact:true}).tap();await explore.waitFor();
    await explore.getByRole('link',{name:'Commander Discovery',exact:true}).tap();
    await page.waitForURL('**/#/cards/commanders');
    await page.waitForFunction(()=>window.launchQACues.some(c=>c.route==='#/cards/commanders'&&c.timing.duration===600));
    await page.getByRole('link',{name:'Home',exact:true}).tap();
    await page.getByRole('heading',{name:'Home',exact:true}).waitFor();
    await page.waitForFunction(()=>window.launchQACues.filter(c=>c.target==='home-title').length===5);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const frames=await page.evaluate(()=>window.launchQAFrames);
    assert(frames.length>=6,JSON.stringify(frames));
    for(const frame of frames)assert(frame.ready&&frame.headerOpacity===1&&frame.headerTransform==='none','first-frame decoded artwork/geometry failure '+JSON.stringify(frame));
    const cues=await page.evaluate(()=>window.launchQACues);
    for(const cue of cues.filter(c=>c.timing.duration===600))assert.equal(cue.frames[0].transform,'translateY(7px)');
    assert.equal(cues.filter(c=>c.target==='home-title').length,5);
    assert.equal(cues.filter(c=>c.target==='deck-library-label').length,4);
    assert.equal(cues.filter(c=>c.target==='explore-title').length,4);
    assert(cues.some(c=>c.route==='#/tools'&&c.timing.duration===600)&&cues.some(c=>c.route==='#/cards'&&c.timing.duration===600)&&cues.some(c=>c.route==='#/new'&&c.timing.duration===600),'all actual routes retain their title cue');
   }
   console.log((wk?'WebKit':'Chromium')+': cold entry and retained reload preserve the painted Home shell through delayed policy and immediate navigation');
  }finally{await launch.close()}
 }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
