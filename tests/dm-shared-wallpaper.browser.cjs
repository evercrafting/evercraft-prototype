const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');

(async()=>{
 let value=null,rev=0,writes=0;const downloads=[0,0,0];
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  async function actor(viewer){
   const ctx=await browser.newContext({...devices['iPhone 13']});
   const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
   await ctx.route('https://wall-fixture.invalid/**',async route=>{
    const u=new URL(route.request().url());
    if(u.pathname.startsWith('/account/social/wallpaper/')){
      assert.equal(u.pathname,'/account/social/wallpaper/'+id(3-viewer));
      if(route.request().method()==='HEAD')return route.fulfill({status:204,headers:{'Cache-Control':'private, no-store','X-Evercraft-Wallpaper-Revision':String(rev)}});
      if(route.request().method()!=='GET'){
       assert.equal(route.request().headers()['x-evercraft-share-wallpaper'],'yes');
       if(route.request().method()==='PUT'){
        value=route.request().postDataBuffer();
        assert.equal(route.request().headers()['content-type'],'image/jpeg');
        assert.equal(value.readUInt16BE(0),0xffd8);
       }else value=null;
       writes++;rev++;
       return route.fulfill({status:204,headers:{'Cache-Control':'private, no-store','X-Evercraft-Wallpaper-Revision':String(rev)}});
      }
      if(value)downloads[viewer]++;
      return route.fulfill({status:value?200:204,headers:{'Cache-Control':'private, no-store','X-Evercraft-Wallpaper-Revision':String(rev),...(value&&{'Content-Type':'image/jpeg'})},...(value&&{body:value})});
    }
    if(/\.(mjs|css)$/.test(u.pathname))return route.fulfill({contentType:u.pathname.endsWith('.css')?'text/css':'application/javascript',body:await fs.readFile(path.join(__dirname,'../installed-social/installed-ui',u.pathname.slice(1)),'utf8')});
    return route.fulfill({contentType:'text/html',body:`<style>.social-scrollbox{height:200px;overflow:auto;background-color:#151619}</style><link rel="stylesheet" href="/dm-shared-wallpaper.css"><main id="staging-friends" data-thread="true"><section class="social-scrollbox" style="--dm-wallpaper: none"><div class="fixture-message" style="height:800px">Existing messages</div></section><textarea aria-label="Message"></textarea><div class="social-wallpaper-menu"></div></main>
      <script type="module">
      import {mountSharedWallpaper} from './dm-shared-wallpaper.mjs';
      const canvas=document.querySelector('.social-scrollbox'),menu=document.querySelector('.social-wallpaper-menu');
      window.lifetime=new AbortController();
      window.shared=mountSharedWallpaper({enabled:true,canvas,menu,peer:'${id(3-viewer)}',request:fetch,signal:lifetime.signal});
      shared.refresh();
      </script>`});
   });
   const p=await ctx.newPage();await p.goto('https://wall-fixture.invalid/');
   await p.getByText('Shared wallpaper',{exact:true}).waitFor();
   return p;
  }
  const a=await actor(1),b=await actor(2);
  const png=Buffer.from(await a.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=2400;canvas.height=2400;
    const ctx=canvas.getContext('2d');
    const gradient=ctx.createLinearGradient(0,0,2400,2400);
    gradient.addColorStop(0,'orange');gradient.addColorStop(1,'purple');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,2400,2400);
    return canvas.toDataURL('image/png').split(',')[1];
  }),'base64');
  await a.locator('input[type=file]').setInputFiles({name:'camera-private.png',mimeType:'image/png',buffer:png});
  await a.getByRole('img',{name:'Shared wallpaper preview'}).waitFor();
  assert.deepEqual(await a.getByRole('img',{name:'Shared wallpaper preview'}).evaluate(async img=>{
    await img.decode();return [img.naturalWidth,img.naturalHeight];
  }),[1024,1024]);
  assert.equal(writes,0);
  assert.equal(await b.locator('.social-scrollbox').evaluate(el=>getComputedStyle(el).backgroundImage),'none');
  await b.getByRole('textbox',{name:'Message'}).fill('A draft on the second phone');
  await b.evaluate(()=>{
    const canvas=document.querySelector('.social-scrollbox');
    canvas.scrollTop=143;
    window.originalMessage=canvas.firstChild;
    Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});
  });
  await a.getByRole('button',{name:'Set for everyone'}).tap();
  await a.getByText('Shared with this chat.',{exact:true}).waitFor();
  await b.evaluate(()=>{
    Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await b.waitForFunction(()=>getComputedStyle(document.querySelector('.social-scrollbox')).backgroundImage.includes('blob:'),{timeout:10000});
  assert.deepEqual(await b.evaluate(()=>{
    const canvas=document.querySelector('.social-scrollbox');
    return [canvas.scrollTop,canvas.firstChild===window.originalMessage];
  }),[143,true]);
  assert.equal(await b.getByRole('textbox',{name:'Message'}).inputValue(),'A draft on the second phone');
  const down=downloads[2];await b.evaluate(()=>shared.refresh());assert.equal(downloads[2],down);
  assert.match(await b.locator('.social-scrollbox').evaluate(el=>getComputedStyle(el).backgroundImage),/linear-gradient.*blob:/);
  await b.getByRole('button',{name:'Clear shared background'}).tap();
  await b.getByText('Shared wallpaper cleared.',{exact:true}).waitFor();
  await a.evaluate(()=>shared.refresh());
  assert.equal(await a.locator('.social-scrollbox').evaluate(el=>getComputedStyle(el).backgroundImage),'none');
  assert.equal(await a.locator('.social-scrollbox').evaluate(el=>el.style.getPropertyValue('--dm-wallpaper').trim()),'none');
  assert.equal(writes,2);
  await a.evaluate(()=>lifetime.abort());
  assert.equal(await a.locator('input[type=file]').count(),0);
  console.log('Two dummy mobile contexts: preview does not share; explicit Set for everyone, dim layer, other participant clear, and independent local background.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
