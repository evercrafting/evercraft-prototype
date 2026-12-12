const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const app=new URL('https://evercrafting.github.io/evercraft-prototype/');
const broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const root=path.resolve(__dirname,'..');
const token='a'.repeat(43);
const receipt='60000000-0000-4000-8000-000000000001';
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  for(const device of ['iPhone 13','Pixel 7']){
   const ctx=await browser.newContext({...devices[device],serviceWorkers:'block',reducedMotion:'reduce'});
   const attempts=[];let authStarts=0;let screenshots=0;
   await ctx.addInitScript(({token,device})=>{
    if(device==='iPhone 13')Object.defineProperty(navigator,'standalone',{value:true});
    else {const mm=matchMedia.bind(window);window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true}:mm(q);}
    localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:token,expires:Date.now()+120000}));
   },{token,device});
   await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===broker){
     const headers={'Access-Control-Allow-Origin':app.origin,'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'POST','Cache-Control':'private, no-store'};
     if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
     if(url.pathname==='/account/social/action'){
      const action=req.postDataJSON().action;
      return route.fulfill({headers,json:{data:action==='profile.read'?[{id:receipt,relationship:'self',display_name:'QA owner',handle:'qa_owner'}]:[]}});
     }
     if(url.pathname.startsWith('/auth/')&&url.pathname!=='/auth/providers')authStarts++;
     if(url.pathname!=='/account/feedback/submit')return route.fulfill({status:404,headers});
     assert.equal(req.headers().authorization,'Bearer '+token);
     const body=await new Request(req.url(),{method:'POST',body:req.postDataBuffer(),headers:{'Content-Type':req.headers()['content-type']}}).formData();
     assert.deepEqual(JSON.parse(body.get('context')),{route:'/help'});
     assert.equal(body.has('email'),false);
     const image=body.get('shots');
     if(image){screenshots++;assert.equal(image.type,'image/png');assert.equal(image.name,'screenshot');}
     attempts.push([body.get('submissionId'),body.get('category'),body.get('description')]);
     if(attempts.length===1)return route.abort('failed');
     return route.fulfill({status:201,headers,json:{id:receipt}});
    }
    if(url.origin!==app.origin||!url.pathname.startsWith(app.pathname))return route.abort();
    const file=path.resolve(root,url.pathname.slice(app.pathname.length)||'index.html');
    if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
    return route.fulfill({status:200,path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
   });
   const page=await ctx.newPage();page.setDefaultTimeout(12000);
   await page.goto(app.href+'#/help',{waitUntil:'commit'});
   await page.waitForFunction(()=>window.EvercraftAccount?.snapshot().state==='signed-in');
   const form=page.locator('[data-installed-feedback]'), send=form.getByRole('button',{name:'Submit',exact:true}), draft=form.locator('textarea');
   assert.match(await form.locator('#feedback-disclosure').innerText(),/internal product improvement only/);
   await draft.fill('QA: dropped receipt');
   await form.locator('input[type=file]').setInputFiles({name:'qa.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')});
   await send.tap();
   await form.getByText('Couldn’t reach Evercraft. Your draft is still here.',{exact:true}).waitFor();
   assert.equal(await draft.inputValue(),'QA: dropped receipt');
   await send.tap();await form.getByText('Feedback submitted.',{exact:true}).waitFor();
   assert.equal(await draft.inputValue(),'');
   assert.deepEqual(attempts[0],attempts[1]);assert.equal(screenshots,2);
   await form.locator('select').selectOption('idea');
   await draft.fill('QA: idea');
   await send.tap();
   await form.getByText('Feedback submitted.',{exact:true}).waitFor();
   assert.deepEqual(attempts[2].slice(1),['idea','QA: idea']);
   assert.notEqual(attempts[1][0],attempts[2][0]);
   await page.goto(app.href+'#/deck/gandalf');
   await page.getByRole('button',{name:/Ask Caesar/}).click();
   const chat=page.getByRole('dialog',{name:'Ask Caesar'});
   await chat.getByRole('textbox',{name:'Ask Caesar'}).fill('What cards should I add or cut?');
   await chat.getByRole('button',{name:'Send',exact:true}).tap();
   await chat.getByText('Report an answer',{exact:true}).click();
   await chat.getByLabel('What should Caesar get right?').fill('QA: improve the advice');
   await chat.getByRole('button',{name:'Open feedback form'}).tap();
   const review=page.getByRole('dialog',{name:'Help & Feedback'});
   const report=await review.getByLabel('What should change?').inputValue();
   assert.match(report,/QA: improve the advice/);
   assert.equal(attempts.length,3);
   await review.getByRole('button',{name:'Submit',exact:true}).tap();
   await review.getByText('Feedback submitted.',{exact:true}).waitFor();
   assert.equal(attempts[3][1],'bug');
   assert.equal(attempts[3][2].replaceAll('\r\n','\n'),report);
   assert.equal(ctx.pages().length,1);
   await review.getByRole('button',{name:'Close',exact:true}).tap();
   await chat.waitFor({state:'visible'});
   assert.equal(authStarts,0);
   await ctx.close();
   console.log(device+': actual installed-mode form; signed-in session retained, dropped response keeps draft, retry stable, confirmed bug and idea.');
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
