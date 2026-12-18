const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const app=new URL('https://evercrafting.github.io/evercraft-prototype/');
const broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const root=process.cwd(), token='a'.repeat(43), receipt='60000000-0000-4000-8000-000000000001';
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};


(async()=>{
 const image=await fs.readFile(path.join(root,'icon-192.png'));
 const engine=process.argv[2]==='webkit'?webkit:chromium;
 const browser=await engine.launch(engine===webkit?{executablePath:process.env.EC_WEBKIT}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  for(const width of engine===webkit?[320,390]:[360,412]){
   const device=devices[engine===webkit?'iPhone 13':'Pixel 7'];
   const ctx=await browser.newContext({...device,viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
   const attempts=[];
   let release,ready;
   const gate=new Promise(resolve=>{release=resolve});
   const entered=new Promise(resolve=>{ready=resolve});
   try{
    await ctx.addInitScript(({token,isWebKit})=>{
     if(isWebKit)Object.defineProperty(navigator,'standalone',{value:true});
     localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:token,expires:Date.now()+120000}));
     window.feedbackObjectURLs=[];
     const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
     URL.createObjectURL=blob=>{const url=create(blob);if(blob instanceof File)window.feedbackObjectURLs.push(url);return url};
     URL.revokeObjectURL=url=>{window.feedbackObjectURLs=window.feedbackObjectURLs.filter(item=>item!==url);revoke(url)};
    },{token,isWebKit:engine===webkit});
    await ctx.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url());
     if(url.protocol==='blob:')return route.continue();
     if(url.origin===broker){
      const headers={'Access-Control-Allow-Origin':app.origin,'Access-Control-Allow-Headers':'Content-Type, Authorization',
       'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Cache-Control':'private, no-store'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      if(url.pathname==='/auth/providers')return route.fulfill({headers,json:{providers:['google','discord']}});
      if(url.pathname==='/account/social/action')return route.fulfill({headers,json:{data:req.postDataJSON().action==='profile.read'?
       [{id:receipt,relationship:'self',display_name:'QA',handle:'qa_owner',discoverable:true,accepts_requests:true}]:[]}});
      if(url.pathname!=='/account/feedback/submit')return route.fulfill({status:404,headers});
      assert.equal(req.headers().authorization,'Bearer '+token);
      const body=await new Request(req.url(),{method:'POST',body:req.postDataBuffer(),headers:{'Content-Type':req.headers()['content-type']}}).formData();
      attempts.push({id:body.get('submissionId'),category:body.get('category'),description:body.get('description'),
        shots:body.getAll('shots').map(file=>[file.name,file.type]),context:JSON.parse(body.get('context'))});
      if(attempts.length===1){ready();await gate;return route.fulfill({status:201,headers,json:{id:'invalid receipt'}});}
      return route.fulfill({status:201,headers,json:{id:receipt}});
     }
     if(url.origin!==app.origin||!url.pathname.startsWith(app.pathname))return route.abort();
     const file=path.resolve(root,url.pathname.slice(app.pathname.length)||'index.html');
     if(!file.startsWith(root+'/'))return route.abort();
     try{return route.fulfill({status:200,body:await fs.readFile(file),contentType:mime[path.extname(file)]||'application/octet-stream'});}
     catch{return route.fulfill({status:404});}
    });
    const page=await ctx.newPage();page.setDefaultTimeout(40000);
    page.on('pageerror',error=>console.error(error.message));
    await page.goto(app.href+'#/home',{waitUntil:'commit'});
    await page.waitForFunction(()=>window.EvercraftAccount?.snapshot().state==='signed-in');
    await page.getByRole('button',{name:'Open menu'}).first().tap();
    await page.getByRole('link',{name:'Help & Feedback'}).tap();
    const search=page.getByRole('searchbox',{name:'Search help topics'});
    await search.fill('printing');
    const details=page.locator('.feedback-topics>details:visible');
    assert.equal(await details.count(),1);
    await details.locator('summary').tap();
    await details.getByText(/Score and bracket use/).waitFor();
    await search.fill('test no results');
    await page.getByText('No matching topics.',{exact:false}).waitFor();
    await search.fill('');
    assert.equal(await details.count(),4);

    const form=page.locator('[data-installed-feedback]'),description=form.locator('.feedback-description');
    const send=form.getByRole('button',{name:'Submit feedback',exact:true});
    const before=(await description.boundingBox()).height;
    await description.fill('Synthetic multi-line feedback.\n'.repeat(8));
    assert((await description.boundingBox()).height>before,'description grows with content');
    const rawReport=form.getByRole('textbox',{name:'Diagnostic report'});
    assert.equal(await rawReport.isVisible(),false);
    await form.locator('.feedback-disclosure summary').tap();
    await form.getByRole('button',{name:'Show diagnostic report'}).tap();
    await page.waitForFunction(()=>document.querySelector('#diagnostic-report')?.value.includes('EverCraft diagnostics (this session)'));
    await form.locator('.feedback-disclosure summary').tap();
    const picker=form.locator('input[type=file]');
    const bytes={mimeType:'image/png',buffer:image};
    await picker.setInputFiles([{...bytes,name:'keep.png'},{...bytes,name:'remove.png'},
      {name:'wrong.txt',mimeType:'text/plain',buffer:Buffer.from('synthetic only')}]);
    await form.getByText('Use PNG, JPEG, WebP, or GIF images up to 4 MB each.',{exact:false}).waitFor();
    await page.waitForFunction(()=>document.querySelectorAll('.feedback-previews img').length===2).catch(async error=>{
      console.error(await page.evaluate(()=>({previews:document.querySelector('.feedback-previews').textContent,urls:window.feedbackObjectURLs.length})));throw error;
    });
    assert.equal(await page.evaluate(()=>window.feedbackObjectURLs.length),2);
    await form.getByRole('button',{name:'Remove remove.png'}).tap();
    assert.equal(await form.locator('.feedback-previews li').count(),1);
    assert.equal(await page.evaluate(()=>window.feedbackObjectURLs.length),1);
    if(process.env.EVERCRAFT_QA_SCREENSHOTS)await page.screenshot({path:'/tmp/ec-help-feedback-'+engine.name()+'-'+width+'.png',fullPage:true});
    await send.tap();
    await Promise.race([entered,new Promise((_,reject)=>{const id=setTimeout(()=>reject(Error('Feedback request was not intercepted')),10000);id.unref()})]);
    assert.equal(await send.isDisabled(),true);
    await form.evaluate(node=>node.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
    release();
    await form.getByText('Evercraft didn’t confirm the report. Your draft is still here.').waitFor();
    assert.equal(attempts.length,1);
    assert.equal(await form.locator('.feedback-previews li').count(),1);
    assert.match(await description.inputValue(),/Synthetic multi-line/);
    await send.tap();
    await page.locator('.ec-notice.ec-notice-compact-success').filter({hasText:'Feedback submitted'}).waitFor();
    await page.waitForFunction(()=>document.querySelector('[data-feedback-success]')?.textContent==='Feedback submitted');
    assert.equal(await form.locator('[data-feedback-submit-status]').textContent(),'');
    assert.deepEqual(attempts[0],attempts[1],'unchanged retry has identical request and ID');
    assert.deepEqual(attempts[1].shots,[['keep.png','image/png']]);
    assert.deepEqual(Object.keys(attempts[1].context).sort(),['route','viewport']);
    assert.match(attempts[1].description,/Synthetic multi-line/);
    assert.doesNotMatch(attempts[1].description,/EverCraft diagnostics/);
    assert.equal(await description.inputValue(),'');
    assert.equal(await page.evaluate(()=>window.feedbackObjectURLs.length),0);
   }finally{release();await ctx.close()}
  }
  console.log('PASS Help & Feedback virtual '+engine.name()+': search/FAQ/growth/screenshots/diagnostics, pending dedupe, verified receipt/retry');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
