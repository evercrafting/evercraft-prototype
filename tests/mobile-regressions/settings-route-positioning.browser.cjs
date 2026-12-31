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
  const profiles=[{width:320,height:568},{width:360,height:800},{width:375,height:667},{width:390,height:844},
   {width:412,height:915},{width:430,height:932},{width:440,height:932},{width:667,height:320},{width:1280,height:800,desktop:true}];
  for(const {width,height,desktop} of profiles){
   const context=await browser.newContext({...(!desktop?device:{}),viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
   try{
    await useLocalLibrary(context,'Settings positioning QA');
    const origin=new URL(host.base).origin;
    await context.route('**/*',r=>{
     const req=r.request(),u=new URL(req.url());
     if(u.origin===origin)return r.continue();
     const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']||'accept,content-type'};
     if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
     if(u.hostname==='api.scryfall.com'&&u.pathname==='/cards/collection')return r.fulfill({json:{object:'list',data:[],not_found:[],has_more:false},headers});
     return r.fulfill({status:404,contentType:'application/json',body:'{}',headers});
    });
    const page=await context.newPage();page.setDefaultTimeout(15000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const choose=(locator,pos)=>desktop?locator.click(pos?{position:pos}:{}):locator.tap(pos?{position:pos}:{});
    const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    const routeNames=['','account','privacy','notifications','deck','experience','recovery','resources','about'];
    let iconRows=0,wrappedRows=0;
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
        const trailing=n.querySelector('.settings-row-next,:scope>.ec-icon:last-child,input[role=switch]');
        const group=n.closest('.settings-group'),title=copy?.querySelector('b'),detail=copy?.querySelector('small');
        const titleStyle=title&&getComputedStyle(title),detailStyle=detail&&getComputedStyle(detail);
        return {rect:box(n),name:n.textContent.trim().slice(0,100),kind:n.className,
         group:group&&box(group),copy:copy&&box(copy),leading:leading&&box(leading),trailing:trailing&&box(trailing),
         title:title&&box(title),detail:detail&&box(detail),titleLine:titleStyle&&parseFloat(titleStyle.lineHeight),
         titleFont:titleStyle&&parseFloat(titleStyle.fontSize),detailFont:detailStyle&&parseFloat(detailStyle.fontSize),
         nav:n.matches('.settings-row'),leadGlyph:leading&&box(leading.querySelector('svg')),nextGlyph:trailing?.matches('.settings-row-next,.ec-icon')&&box(trailing.matches('svg')?trailing:trailing.querySelector('svg')),isSwitch:n.matches('.ec-switch-row'),budget:n.matches('.settings-budget-options label'),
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
       // Switch controls retain their centered full-row hit geometry.
       // Navigation glyphs instead align to the first title line, per owner.
       if(!row.nav||child===row.copy)near(center(child),center(row.rect),msg+' centered row child');
       else if(row.title)near(center(child),row.title.top+row.titleLine/2,msg+' glyph aligns with title first line');
      }
      if(row.nav&&row.title){
       assert.equal(row.titleFont,17,msg+' standard primary label');
       if(row.detail){
        assert.equal(row.detailFont,15,msg+' standard secondary label');
        near(row.title.left,row.detail.left,msg+' title and description start on same rail');
        near(row.detail.top-row.title.bottom,2,msg+' consistent title-to-description spacing');
       }
       if(row.title.height>row.titleLine+1)wrappedRows++;
       if(row.leadGlyph){
        iconRows++;
        near(row.leadGlyph.width,20,msg+' standard leading icon size');
        near(row.leadGlyph.height,20,msg+' standard leading icon size');
        near(center(row.leadGlyph),row.title.top+row.titleLine/2,msg+' actual icon aligned to first title line');
       }
       if(row.nextGlyph){
        near(row.nextGlyph.width,14,msg+' standard chevron size');
        near(row.nextGlyph.height,14,msg+' standard chevron size');
        near(center(row.nextGlyph),row.title.top+row.titleLine/2,msg+' actual chevron aligned to first title line');
       }
      }
      if(row.copy&&row.leading)assert(row.leading.right<=row.copy.left-1,msg+' leading icon/copy overlap');
      if(row.copy&&row.trailing)assert(row.copy.right<=row.trailing.left-1,msg+' trailing action/copy overlap');
      if(row.title&&row.detail)assert(row.title.bottom<=row.detail.top+1,msg+' title overlaps description');
      if(row.budgetInput){minTarget(row.budgetInput,msg+' actual budget input');assert(inside(row.budgetInput,row.rect),msg+' budget input clipped');}
     }
     const navigation=layout.rows.filter(r=>r.nav&&r.leading);
     for(const row of navigation.slice(1)){
      near(row.leading.left,navigation[0].leading.left,label+' all leading glyphs have one rail');
      near(row.copy.left,navigation[0].copy.left,label+' all titles have one rail');
      near(row.trailing.right,navigation[0].trailing.right,label+' all chevrons have one rail');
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
    // Follow the actual Settings links deeper rather than only measuring
    // the index. Nothing here submits feedback, deletes data or alters an account.
    const verifyTargets=async(root,selectors,label)=>{
     await root.waitFor();
     await settle();
     const controls=await root.locator(selectors).evaluateAll(nodes=>nodes.filter(n=>n.getClientRects().length&&!n.closest('[hidden],[inert]')).map(n=>{
      const r=n.getBoundingClientRect(),s=getComputedStyle(n);
      return {name:n.getAttribute('aria-label')||n.textContent.trim().slice(0,60)||n.id,
       width:r.width,height:r.height,left:r.left,right:r.right,scrollWidth:n.scrollWidth,clientWidth:n.clientWidth,font:parseFloat(s.fontSize)};
     }));
     assert(controls.length,label+' actual nested controls');
     for(const c of controls){
      minTarget(c,label+' '+c.name);
      assert(c.left>=-1&&c.right<=width+1,label+' nested control inside viewport '+JSON.stringify(c));
      assert(c.scrollWidth<=c.clientWidth+1,label+' nested control no horizontal clipping '+JSON.stringify(c));
     }
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' nested route no overflow');
    };
    for(const [route,link] of [['','a[href="#/profile/edit"]'],['account','a[href*="from=settings-account"]'],['privacy','a[href*="from=settings-privacy"]']]){
     await page.goto(host.base+'#/settings'+(route?'/'+route:''));
     await choose(page.locator('.settings-hub '+link));
     const editor=page.locator('main.profile-editor');
     await verifyTargets(editor,'#pfname,#pfbio,.profile-edit-mark',engine+' '+width+' edit profile from '+(route||'home'));
    }
    await page.goto(host.base+'#/settings/experience');
    await page.getByText('Storage & offline',{exact:true}).waitFor({state:'visible'});
    const clear=page.getByRole('button',{name:/Clear cached artwork/});
    if(await clear.isVisible()){
     await choose(clear);
     const sheet=page.locator('.settings-cache-sheet');
     await verifyTargets(sheet,'.settings-confirm-actions>.btn',engine+' '+width+' cache confirmation');
     await choose(sheet.getByRole('button',{name:'Cancel',exact:true}));
     await sheet.waitFor({state:'hidden'});
    }
    await page.goto(host.base+'#/settings/notifications');
    await choose(page.getByRole('button',{name:/Notification Inbox/}));
    const inbox=page.locator('.notification-sheet');
    await verifyTargets(inbox,'.notify-actions>button,.notify-header-actions>button',engine+' '+width+' notification inbox');
    await choose(inbox.getByRole('button',{name:'Notification options'}));
    await verifyTargets(inbox,'.notify-options button',engine+' '+width+' nested notification action menu');
    await choose(inbox.getByRole('button',{name:'Notification options'}));
    await choose(inbox.getByRole('button',{name:'Close notifications'}));
    await inbox.waitFor({state:'hidden'});
    await page.goto(host.base+'#/settings');
    await choose(page.locator('.settings-hub a[href="#/help"]'));
    const help=page.locator('main.help-feedback');
    await verifyTargets(help,'.feedback-search,.feedback-topics summary,.feedback-field select,.feedback-field textarea,.feedback-picker,.feedback-disclosure summary,.feedback-submit',engine+' '+width+' Help & Feedback');
    const attachment=await help.locator('.feedback-picker').evaluate(n=>{
      const box=e=>e.getBoundingClientRect().toJSON(),title=n.querySelector('b'),detail=n.querySelector('small');
      return {icon:box(n.querySelector('svg')),plus:box(n.querySelector('.feedback-add')),title:box(title),detail:box(detail),line:parseFloat(getComputedStyle(title).lineHeight)};
    });
    near(center(attachment.icon),attachment.title.top+attachment.line/2,engine+' '+width+' attachment icon/title alignment');
    near(center(attachment.plus),attachment.title.top+attachment.line/2,engine+' '+width+' attachment plus/title alignment');
    near(attachment.title.left,attachment.detail.left,engine+' '+width+' attachment detail rail');
    assert.equal(attachment.icon.width,20,engine+' '+width+' attachment icon width');
    assert.equal(attachment.icon.height,20,engine+' '+width+' attachment icon height');
    const verifyDisclosures=async(selector,label)=>{
     await settle();
     const rows=await page.locator(selector).evaluateAll(nodes=>nodes.map(n=>{
      const box=e=>e.getBoundingClientRect().toJSON(),s=getComputedStyle(n),rect=box(n),title=n.querySelector('strong');
      const line=parseFloat((title?getComputedStyle(title):s).lineHeight);
      const rowHeight=parseFloat(s.gridTemplateRows);
      const top=rect.top+parseFloat(s.borderTopWidth)+parseFloat(s.paddingTop);
      const contentHeight=rect.height-parseFloat(s.borderTopWidth)-parseFloat(s.borderBottomWidth)-parseFloat(s.paddingTop)-parseFloat(s.paddingBottom);
      const first=title?title.getBoundingClientRect().top:top+(contentHeight-rowHeight)/2;
      const text=title?null:[...n.childNodes].find(t=>t.nodeType===3&&t.textContent.trim());
      let textCenter=null;
      if(text){const range=document.createRange();range.setStart(text,0);range.setEnd(text,1);const r=range.getBoundingClientRect();textCenter=r.top+r.height/2;}
      return {name:n.textContent.trim(),rect,first,line,textCenter,
       glyphs:[...n.querySelectorAll(':scope>svg,:scope>.reference-badge,:scope>.reference-chevron')].map(box)};
     }));
     assert(rows.length>0,label+' disclosure rows');
     for(const row of rows){
      const msg=label+' '+row.name;
      assert.equal(row.line,22,msg+' title line');
      assert(row.glyphs.length>0,msg+' disclosure glyphs');
      if(row.textCenter!==null)assert(Math.abs(row.textCenter-(row.first+row.line/2))<=3,msg+' first text line');
      for(const glyph of row.glyphs){
       near(center(glyph),row.first+row.line/2,msg+' disclosure glyph on first title line');
       assert(inside(glyph,row.rect),msg+' disclosure glyph inside row');
      }
     }
    };
    await verifyDisclosures('.help-feedback :is(.feedback-topics,.feedback-disclosure) summary',engine+' '+width+' Help disclosures');
    await choose(help.locator('.feedback-topics summary').first());
    await choose(help.locator('.feedback-disclosure summary'));
    await verifyTargets(help,'.feedback-local-report',engine+' '+width+' nested feedback diagnostics');
    for(const route of ['brackets','score']){
     await page.goto(host.base+'#/settings/resources');
     await choose(page.locator('.settings-hub a[href="#/guide/'+route+'"]'));
     await page.getByRole('heading',{name:route==='brackets'?'Commander Brackets Guide':'How EverCraft Score Works',exact:true}).waitFor();
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),engine+' '+width+' '+route+' guide no overflow');
     if(route==='brackets')await verifyTargets(page.locator('main'),'.reference-bracket summary',engine+' '+width+' nested bracket disclosures');
     if(route==='brackets')await verifyDisclosures('.reference-bracket>summary',engine+' '+width+' bracket disclosures');
    }
    assert(iconRows>=20,engine+' '+width+' all Settings navigation destinations covered');
    if(width===320)assert(wrappedRows>0,engine+' narrow title wrapping actually exercised');
    assert.deepEqual(errors,[],engine+' '+width+'x'+height+' page errors');
   }finally{await context.close()}
  }
 }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
