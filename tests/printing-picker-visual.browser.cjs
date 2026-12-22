const assert=require('node:assert/strict'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const prior=require('./fixtures/viewer-printings.json').find(card=>card.set==='fic');
const alt={...prior,id:'57a3da33-6d6a-417b-b088-8b621e563465',collector_number:'360',tcgplayer_id:882001,prices:{usd:'2.42',usd_foil:'7.52'}};
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  for(const [width,height,installed] of [[320,568,false],[390,844,true],[667,270,true],[1440,900,false]]){
   const ctx=await browser.newContext({...((width<1000)?devices[wk?'iPhone 13':'Pixel 7']:{hasTouch:true}),viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
   try{
    const art=prior.image_uris;
    await useLocalLibrary(ctx,'Printing visual QA',{decks:{picker:{id:'picker',name:'A very long private test deck name used for the printing viewport',cmd:['ghoulcaller-gisa'],cards:{'ghoulcaller-gisa':1,'sol-ring':1},kind:'built',status:'draft',created:1,edited:1,opened:1,pr:{'sol-ring':{id:prior.id,set:prior.set,set_name:prior.set_name,cn:prior.collector_number,finish:'foil',normal:art.normal,large:art.large,tcg:prior.tcgplayer_id}}}}});
    if(installed)await ctx.addInitScript(()=>Object.defineProperty(navigator,'standalone',{configurable:true,value:true}));
    await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>{
     const url=new URL(r.request().url());
     if(url.hostname==='api.scryfall.com'&&url.pathname.endsWith('/search'))return r.fulfill({json:{object:'list',data:[prior,alt],total_cards:2,has_more:false}});
     if(url.hostname==='api.scryfall.com'){
      const card=[prior,alt].find(x=>url.pathname.endsWith('/'+x.id)||url.pathname.endsWith('/'+x.set+'/'+x.collector_number));
      if(card)return r.fulfill({json:card});
     }
     if(url.hostname==='cards.scryfall.io')return r.fulfill({path:path.join(__dirname,'../img/sol-ring-lg.webp'),contentType:'image/webp'});
     return r.abort();
    });
    const p=await ctx.newPage();p.setDefaultTimeout(12000);
    await p.goto(host.base+'#/list/picker');
    if(installed)await p.evaluate(()=>document.documentElement.style.setProperty('--sab','34px'));
    const saved=()=>p.evaluate(()=>JSON.parse(localStorage.ec5).decks.picker),before=await saved();
    await p.getByRole('button',{name:/^Sol Ring.*open card detail/i}).tap();
    const viewer=p.getByRole('dialog',{name:'Card viewer'});
    await viewer.getByRole('button',{name:/Change printing/i}).tap();
    const picker=p.getByRole('dialog',{name:'Choose a printing'}),foot=picker.locator('.pk-foot');
    const current=foot.getByRole('status').filter({hasText:'Current printing'}),use=foot.locator('#pkuse');
    await current.waitFor();
    assert.equal(await current.evaluate(e=>e.tagName),'SPAN');
    assert.equal(await current.evaluate(e=>e.tabIndex),-1);
    assert(await use.isHidden()&&await use.isDisabled());
    const close=picker.getByRole('button',{name:'Close',exact:true});
    const chrome=await close.evaluate(e=>{const b=e.getBoundingClientRect(),s=getComputedStyle(e);
      return {target:b.width>=44&&b.height>=44&&e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),background:s.backgroundColor,ink:s.color,border:s.borderTopWidth,radius:s.borderTopLeftRadius,svg:e.querySelector('svg')?.getBoundingClientRect().width}});
    assert.deepEqual(chrome,{target:true,background:'rgba(25, 28, 31, 0.82)',ink:'rgb(243, 239, 231)',border:'0px',radius:'50%',svg:18});
    const gap=await foot.evaluate(e=>innerHeight-e.getBoundingClientRect().bottom);
    assert(Math.abs(gap-(installed?34:6))<1,JSON.stringify({gap,installed}));
    const preview=picker.locator('#pkprev');
    const selected=picker.locator('[data-pid="'+prior.id+'"]');
    assert.equal(await selected.getAttribute('aria-pressed'),'true');
    assert.equal(await preview.getByRole('radio',{name:/^Foil/}).getAttribute('aria-checked'),'true');
    for(const control of await picker.locator('#pkprev .fin>button, .pk-filter>button,#pkprev .tcgi,.pk-foot>button[data-a=closesheet]').all()){
      const state=await control.evaluate(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {w:r.width,h:r.height,bg:s.backgroundColor,border:s.borderTopColor,radius:s.borderTopLeftRadius,selected:e.matches('[aria-pressed=true],[aria-checked=true]')}});
      assert(state.w>=44&&state.h>=44,JSON.stringify(state));assert.equal(state.bg,state.selected?'rgb(44, 44, 44)':'rgb(31, 31, 31)');assert.equal(state.border,'rgba(0, 0, 0, 0)');assert.equal(state.radius,'12px');
    }
    const selectedStyle=await preview.getByRole('radio',{name:/^Foil/}).evaluate(e=>{const s=getComputedStyle(e);return [s.borderTopColor,s.backgroundColor]});
    assert.equal(selectedStyle[0],'rgba(0, 0, 0, 0)');
    assert.notEqual(selectedStyle[1],'rgb(31, 31, 31)');
    if(process.env.EC_PICKER_SHOTS)await p.screenshot({path:path.join(process.env.EC_PICKER_SHOTS,(wk?'webkit':'chromium')+'-'+width+'.png')});
    await preview.getByRole('radio',{name:/^Non-foil/}).tap();
    assert(await current.isHidden()&&await use.isEnabled());assert.equal(await use.innerText(),'Use this printing');
    await preview.getByRole('radio',{name:/^Foil/}).tap();
    await current.waitFor();
    await picker.locator('[data-pid="'+alt.id+'"]').tap();
    await preview.getByRole('radio',{name:/^Foil/}).tap();
    assert(await current.isHidden()&&await use.isEnabled());
    assert.match(await preview.innerText(),/7\.52/);
    const link=new URL(await preview.locator('.tcgi').getAttribute('href'));
    assert.match(link.pathname,/\/882001(?:\/|$)/);assert.equal(link.searchParams.get('Printing'),'Foil');
    await foot.getByRole('button',{name:'Cancel',exact:true}).tap();
    await picker.waitFor({state:'detached'});
    assert.deepEqual(await saved(),before);
    console.log(wk?'webkit':'chromium',width,height,'current state, alternate finish and price/cart, uncluttered close, exact footer inset and unchanged stored deck PASS');
   }finally{await ctx.close();}
  }
 }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
