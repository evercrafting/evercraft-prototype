const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=','base64');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  const context=await browser.newContext({...devices['iPhone 13']});
  const ui=path.join(__dirname,'../installed-social/installed-ui');
  const mod=await fs.readFile(path.join(ui,'dm-media-picker.mjs'),'utf8');
  const wallpaper=await fs.readFile(path.join(ui,'dm-wallpaper-messaging.mjs'),'utf8'); // photos are resized with the shared normalizer
  await context.route('https://dm-fixture.invalid/**',route=>route.request().url().endsWith('.mjs')
   ?route.fulfill({contentType:'application/javascript',body:route.request().url().endsWith('/dm-wallpaper-messaging.mjs')?wallpaper:mod})
   :route.fulfill({contentType:'text/html',body:`<form id="sealed"></form><form id="test"></form><script type="module">
       import {mountDmMediaPicker} from './picker.mjs';
       window.lifecycle=new AbortController();
       window.sealed=mountDmMediaPicker(document.querySelector('#sealed'));
       window.picker=mountDmMediaPicker(document.querySelector('#test'),{allow:true,signal:lifecycle.signal});
      </script>`}));
  const page=await context.newPage();await page.goto('https://dm-fixture.invalid/');
  await page.getByRole('button',{name:'Add photo or GIF'}).waitFor();
  assert.equal(await page.locator('#sealed input').count(),0);
  await page.locator('#test input[type=file]').setInputFiles({name:'photo.png',mimeType:'image/png',buffer:png});
  await page.getByRole('img',{name:'Attachment preview'}).waitFor();
  await page.getByText('Photo ready to send.',{exact:true}).waitFor();
  const id=await page.evaluate(()=>picker.current().clientId);
  // the PNG was re-encoded on the phone into a JPEG the private server accepts
  assert.deepEqual(await page.evaluate(()=>({type:picker.current().type,file:picker.current().file.type})),{type:'image/jpeg',file:'image/jpeg'});
  assert.match(id,/^[0-9a-f-]{36}$/);
  await page.getByRole('button',{name:'Remove attachment'}).click();
  assert.equal(await page.evaluate(()=>picker.current()),null);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('#test input[type=file]').setInputFiles({name:'reply.gif',mimeType:'image/gif',buffer:Buffer.from('GIF89a8O')});
  await page.getByText('GIF ready to send.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('img',{name:'Attachment preview'}).count(),0);
  assert.notEqual(await page.evaluate(()=>picker.current().clientId),id);
  await page.evaluate(()=>lifecycle.abort());
  assert.equal(await page.locator('#test input').count(),0);
  console.log('iPhone-width private-media picker: disabled by default, photo re-encoded to JPEG on the phone, local photo preview, remove, reduced-motion GIF, abort cleanup.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
