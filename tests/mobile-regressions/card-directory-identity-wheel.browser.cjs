// Real Card Directory sheet, native checkbox/radio semantics and mobile geometry.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  for(const [width,height] of [[320,568],[390,844],[430,932]]){
   const context=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
   try{
    await useLocalLibrary(context,'Directory identity QA');
    const requests=[],errors=[];
    await context.route('**/*',route=>{
     const url=new URL(route.request().url());
     if(url.origin===new URL(host.base).origin)return route.continue();
     if(url.hostname==='api.scryfall.com'&&url.pathname==='/cards/search'){
      requests.push(url.searchParams.get('q')||'');
      return route.fulfill({status:200,json:{object:'list',data:[],total_cards:0,has_more:false},headers:{'access-control-allow-origin':'*'}});
     }
     return route.fulfill({status:404,json:{},headers:{'access-control-allow-origin':'*'}});
    });
    const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
    await page.goto(host.base+'#/cards',{waitUntil:'domcontentloaded'});
    const waitQuery=async term=>{for(let i=0;i<200&&!requests.some(q=>q.includes(term));i++)await new Promise(r=>setTimeout(r,50));assert(requests.some(q=>q.includes(term)),'provider query: '+term)};
    const open=()=>page.getByRole('button',{name:/Advanced filters/}).tap();
    await open();
    const sheet=page.locator('.directory-card-filter-sheet'),form=sheet.locator('form'),wheel=sheet.locator('.commander-mana-wheel'),label=wheel.locator('[data-directory-wheel-label]');
    await label.waitFor();
    assert.equal(await label.innerText(),'Any identity');
    const geometry=await wheel.evaluate(el=>{
     const rect=el.getBoundingClientRect(),pips=[...el.querySelectorAll('label')].map(l=>l.getBoundingClientRect());
     return {left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,viewport:innerWidth,pips:pips.map(p=>({w:p.width,h:p.height,inside:p.left>=rect.left-3&&p.right<=rect.right+3&&p.top>=rect.top-3&&p.bottom<=rect.bottom+3})),overlap:pips.some((a,i)=>pips.slice(i+1).some(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top))};
    });
    assert.equal(geometry.pips.length,6);
    assert(geometry.left>=0&&geometry.right<=width+1&&!geometry.overlap&&geometry.pips.every(p=>p.w>=43.9&&p.h>=43.9&&p.inside),JSON.stringify(geometry));
    const pip=name=>wheel.getByRole('checkbox',{name,exact:true});
    await pip('White').tap();await pip('Black').tap();
    assert.equal(await label.innerText(),'White + Black');
    await form.locator('input[name="colorMode"][value="within"]').tap();
    assert.match(await form.locator('.directory-color-note').innerText(),/including colorless/);
    await pip('Colorless').tap();
    assert.equal(await label.innerText(),'Colorless');
    assert.equal(await pip('White').isChecked(),false);assert.equal(await pip('Black').isChecked(),false);
    await pip('White').tap();
    assert.equal(await pip('Colorless').isChecked(),false);
    await pip('Black').tap();
    await form.locator('[name=type]').selectOption('creature');
    await form.locator('[name=effect][value=lifegain]').check({force:true});
    await sheet.getByRole('button',{name:'Reset color identity'}).tap();
    assert.equal(await label.innerText(),'Any identity');
    assert.equal(await form.locator('[name=type]').inputValue(),'creature');
    assert.equal(await form.locator('[name=effect][value=lifegain]').isChecked(),true);
    await pip('White').tap();await pip('Black').tap();
    const footer=form.getByRole('button',{name:'Apply filters',exact:true});
    const scroll=sheet.locator('.sheet-scroll');
    for(const position of [0,0.5,1]){
     await scroll.evaluate((el,p)=>{el.scrollTop=(el.scrollHeight-el.clientHeight)*p},position);
     const visible=await footer.evaluate(el=>{
      const b=el.getBoundingClientRect(),s=el.closest('.sheet-scroll').getBoundingClientRect();
      const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
      return b.top>=s.top-1&&b.bottom<=s.bottom+1&&el.contains(hit);
     });
     assert(visible,'Apply filters stays fully clickable at scroll position '+position+' on '+width);
    }
    await footer.tap();
    await sheet.waitFor({state:'detached'});
    await page.waitForFunction(()=>document.querySelector('.directory-active-chips')?.textContent.includes('White + Black'));
    await waitQuery('id=wb');
    await open();await pip('White').waitFor();assert(await pip('White').isChecked()&&await pip('Black').isChecked());
    await form.locator('input[name="colorMode"][value="within"]').tap();
    await footer.tap();
    await sheet.waitFor({state:'detached'});
    await page.waitForFunction(()=>document.querySelector('.directory-active-chips')?.textContent.includes('Within White + Black'));
    await waitQuery('id<=wb');
    await open();await pip('Colorless').tap();await footer.tap();
    await sheet.waitFor({state:'detached'});
    await page.waitForFunction(()=>document.querySelector('.directory-active-chips')?.textContent.includes('Colorless'));
    await waitQuery('id=c');
    await open();await pip('Green').tap();
    await sheet.getByRole('button',{name:'Close',exact:true}).tap();await sheet.waitFor({state:'detached'});
    await open();assert.equal(await label.innerText(),'Colorless','closing a draft does not commit it');
    await form.getByRole('button',{name:'Reset filters',exact:true}).tap();
    assert.equal(await label.innerText(),'Any identity');assert.equal(await form.locator('[name=type]').inputValue(),'');
    assert.equal(await form.locator('[name=effect][value=lifegain]').isChecked(),false);
    assert.deepEqual(errors,[]);
    console.log((wk?'webkit':'chromium')+' '+width+' identity wheel, draft/reset, exact/within/colorless, sticky actions PASS');
   }finally{await context.close()}
  }
 }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
