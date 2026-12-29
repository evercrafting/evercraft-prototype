// Actual production Settings routes, real guest data and real interactions.
// An action face may be smaller than its effective label; test both independently.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine),'run the actual mobile engine');
const center=r=>r.top+r.height/2;
const near=(a,b,message)=>assert(Math.abs(a-b)<=1.5,message+' '+a+' vs '+b);
const inside=(inner,outer)=>inner.left>=outer.left-1.5&&inner.right<=outer.right+1.5&&inner.top>=outer.top-1.5&&inner.bottom<=outer.bottom+1.5;
const noOverlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1||
 Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)<=1;
const minTarget=(r,label)=>assert(r.width>=43.9&&r.height>=43.9,label+' '+JSON.stringify(r));

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{
  browser=engine==='webkit'?await webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}):
   await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  const device=devices[engine==='webkit'?'iPhone 13':'Pixel 7'];
  const profiles=[{width:320,height:568},{width:375,height:667},{width:390,height:844},
   {width:430,height:932},{width:667,height:320},{width:1280,height:800,desktop:true}];
  for(const {width,height,desktop} of profiles){
   const context=await browser.newContext({...(!desktop?device:{}),viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
   try{
    await useLocalLibrary(context,'Settings positioning QA');
    const origin=new URL(host.base).origin;
    await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    const page=await context.newPage();page.setDefaultTimeout(15000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const choose=(locator,pos)=>desktop?locator.click(pos?{position:pos}:{}):locator.tap(pos?{position:pos}:{});
    const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    const routeNames=['','account','privacy','notifications','deck','experience','recovery','resources','about'];
    for(const route of routeNames){
     const label=engine+' '+width+'x'+height+' Settings/'+(route||'home');
     await page.goto(host.base+'#/settings');
     const hub=page.locator('.settings-hub');
     await hub.waitFor();
     if(route){
      await choose(hub.locator('a[href="#/settings/'+route+'"]'));
      await page.waitForURL('**/#/settings/'+route);
      await page.locator('.settings-hub.settings-subpage').waitFor();
     }
     await settle();
     const header=await page.locator('header.bar .bar-row').evaluate(el=>{
      const box=n=>n.getBoundingClientRect().toJSON();
      const title=el.querySelector('.bar-title'),heading=title.querySelector('b'),range=document.createRange();
      range.selectNodeContents(heading);
      return {rect:box(el),title:box(title),heading:box(heading),
       text:[...range.getClientRects()].filter(r=>r.width&&r.height).map(r=>r.toJSON()),
       controls:[...el.querySelectorAll(':scope>a,:scope>button')].filter(n=>n.getClientRects().length).map(box)};
     });
     assert(header.controls.length>=2,label+' actual back and menu controls');
     for(const control of header.controls){
      minTarget(control,label+' header action');
      assert(noOverlap(control,header.title),label+' header action overlaps title');
      assert(inside(control,header.rect),label+' header action outside row');
     }
     for(const rect of header.text)assert(rect.left>=header.title.left-1.5&&rect.right<=header.title.right+1.5,label+' title clipped');
     const layout=await hub.evaluate(el=>{
      const box=n=>n.getBoundingClientRect().toJSON();
      const visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'&&!n.closest('[hidden],[inert]');
      const blocks=[...el.querySelectorAll(':scope > .settings-group,:scope > .settings-profile-entry,:scope > .settings-note,:scope > .settings-about')].filter(visible).map(box);
      const controls=[...el.querySelectorAll('.settings-row,.ec-switch-row,.settings-budget-options label,.settings-copy-diagnostics,.settings-note>summary,.settings-save-alerts,.settings-signout')].filter(visible);
      return {hub:box(el),innerWidth:window.innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,blocks,
       rows:controls.map(n=>{
        const copy=n.querySelector('.settings-row-copy')||(n.matches('.ec-switch-row')?n.querySelector(':scope>span'):null);
        const leading=n.querySelector('.settings-row-icon');
        const trailing=n.querySelector('.settings-row-next,input[role=switch]');
        const group=n.closest('.settings-group'),title=copy?.querySelector('b'),detail=copy?.querySelector('small');
        return {rect:box(n),name:n.textContent.trim().slice(0,100),kind:n.className,
         group:group&&box(group),copy:copy&&box(copy),leading:leading&&box(leading),trailing:trailing&&box(trailing),
         title:title&&box(title),detail:detail&&box(detail),isSwitch:n.matches('.ec-switch-row'),budget:n.matches('.settings-budget-options label'),
         budgetInput:n.matches('.settings-budget-options label')&&box(n.querySelector('input'))};
       }),
       text:[...el.querySelectorAll('.settings-group-label,.settings-row-copy>b,.settings-row-copy>small,.ec-switch-row>span>b,.ec-switch-row>span>small,.settings-note:not(details),.settings-budget legend,.settings-budget p')].filter(visible).flatMap(n=>{
        const range=document.createRange();range.selectNodeContents(n);
        return [...range.getClientRects()].filter(r=>r.width&&r.height).map(r=>({outer:box(n),line:r.toJSON(),value:n.textContent.trim().slice(0,80)}));
       })
      };
     });
     assert(layout.overflow<=1,label+' page overflow');
     assert(layout.hub.left>=-1&&layout.hub.right<=width+1,label+' hub fits');
     near((layout.hub.left+layout.hub.right)/2,width/2,label+' centered hub');
     assert(layout.blocks.length>0&&layout.rows.length>0||route==='experience'&&layout.blocks.length>0,label+' rendered route coverage');
     for(let i=1;i<layout.blocks.length;i++)assert(layout.blocks[i].top>=layout.blocks[i-1].bottom-1,label+' neighboring sections overlap');
     for(const row of layout.rows){
      const msg=label+' '+row.name;
      minTarget(row.rect,msg+' effective target');
      assert(row.rect.left>=layout.hub.left-1&&row.rect.right<=layout.hub.right+1,msg+' horizontal rail');
      if(row.group&&!row.budget&&(row.copy||row.kind.includes('settings-row'))){
       near(row.rect.left,row.group.left,msg+' group left rail');
       near(row.rect.right,row.group.right,msg+' group right rail');
      }
      for(const child of [row.copy,row.leading,row.trailing].filter(Boolean)){
       assert(inside(child,row.rect),msg+' child outside row '+JSON.stringify(child));
       near(center(child),center(row.rect),msg+' centered row child');
      }
      if(row.copy&&row.leading)assert(row.leading.right<=row.copy.left-1,msg+' leading icon/copy overlap');
      if(row.copy&&row.trailing)assert(row.copy.right<=row.trailing.left-1,msg+' trailing action/copy overlap');
      if(row.title&&row.detail)assert(row.title.bottom<=row.detail.top+1,msg+' title overlaps description');
      if(row.budgetInput){minTarget(row.budgetInput,msg+' actual budget input');assert(inside(row.budgetInput,row.rect),msg+' budget input clipped');}
     }
     for(let i=0;i<layout.rows.length;i++)for(let j=i+1;j<layout.rows.length;j++)
      assert(noOverlap(layout.rows[i].rect,layout.rows[j].rect),label+' neighboring targets overlap '+layout.rows[i].name+' / '+layout.rows[j].name);
     for(const {outer,line,value} of layout.text){
      assert(line.left>=outer.left-1.5&&line.right<=outer.right+1.5,label+' text crosses its own rail '+value);
      assert(line.left>=layout.hub.left-1.5&&line.right<=layout.hub.right+1.5,label+' text crosses hub '+value);
     }
     if(route==='notifications'||route==='deck'){
      const switches=hub.locator('.ec-switch-row:visible');
      assert((await switches.count())>=(route==='notifications'?2:1),label+' real switch fixtures');
      for(let i=0;i<await switches.count();i++){
       const row=switches.nth(i),control=row.locator('input[role=switch]');
       assert(!(await control.isDisabled()),label+' local switch enabled');
       const initial=await control.isChecked();
       await row.scrollIntoViewIfNeeded();
       // Text-side activation, not a tap on the small switch knob.
       await choose(row,{x:8,y:(await row.boundingBox()).height/2});
       assert.equal(await control.isChecked(),!initial,label+' entire switch row activates');
       await choose(row,{x:8,y:(await row.boundingBox()).height/2});
       assert.equal(await control.isChecked(),initial,label+' restore preference');
      }
     }
     if(route==='deck'){
      const radio=hub.locator('input[name=settings-budget][value="20"]');
      assert.equal(await hub.locator('input[name=settings-budget]').count(),4,label+' budget options');
      const before=await hub.locator('input[name=settings-budget]:checked').inputValue();
      await choose(radio);assert(await radio.isChecked(),label+' budget interaction');
      await choose(hub.locator('input[name=settings-budget][value="'+before+'"]'));
     }
     if(route==='privacy'){
      const detail=hub.locator('details.settings-note');
      await choose(detail.locator('summary'));assert.equal(await detail.getAttribute('open'),'');
      await choose(detail.locator('summary'));assert.equal(await detail.getAttribute('open'),null);
     }
     console.log(label+' actual route, content rails, text bounds, centering, target separation and interactions PASS');
    }
    assert.deepEqual(errors,[],engine+' '+width+'x'+height+' page errors');
   }finally{await context.close()}
  }
 }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
