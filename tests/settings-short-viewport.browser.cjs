const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=process.env.EC_ROOT||path.resolve(__dirname,'..');
const {localDenyProxy,stripNetworkHints}=require(root+'/tests/support/profile-deny-proxy.cjs');
const {useLocalLibrary}=require(root+'/tests/support/local-home-screen.cjs');
const dest=new URL('https://joinevercraft.com/');
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
(async()=>{
 const deny=await localDenyProxy();
 try {
  for(const [label,engine,profile,bin] of [['Chromium',chromium,'Pixel 7',process.env.EVERCRAFT_QA_CHROMIUM],['WebKit',webkit,'iPhone 13',process.env.EC_WEBKIT]]){
   const b=await engine.launch({proxy:deny.proxy,executablePath:bin,...engine===chromium&&{args:['--no-sandbox','--disable-background-networking','--disk-cache-size=8388608']}});
   try{
    for(const dim of [[320,559],[390,664],[754,342],[1440,900]]){
     const c=await b.newContext({...dim[0]<1000?devices[profile]:{},viewport:{width:dim[0],height:dim[1]},serviceWorkers:'block',reducedMotion:'reduce'});
     try {
      await useLocalLibrary(c,'Settings viewport QA');
      await c.route('**/*',async r=>{
       const u=new URL(r.request().url());if(u.origin!==dest.origin)return r.abort();
       const file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!file.startsWith(root+path.sep))return r.abort();
       try{const buf=await fs.readFile(file);return r.fulfill({body:file.endsWith('/index.html')?stripNetworkHints(buf.toString()):buf,contentType:types[path.extname(file)]||'application/octet-stream'});}catch{return r.fulfill({status:404,body:''});}
      });
      const p=await c.newPage();p.setDefaultTimeout(8500);const errors=[];p.on('pageerror',e=>errors.push(e.message));
      await p.goto(dest.href+'#/home',{waitUntil:'domcontentloaded'});
      const notice=p.getByRole('region',{name:'EverCraft address'});await notice.waitFor({state:'visible'});
      await p.getByRole('button',{name:'Open menu'}).click();
      const menu=p.getByRole('dialog',{name:'Menu'});await menu.getByRole('link',{name:'Settings',exact:true}).click();
      const about=p.getByRole('link',{name:/^About EverCraft/});await about.waitFor();
      const dismissKey='evercraft:move:v1:notice-dismissed';
      const before=await p.evaluate(k=>localStorage.getItem(k),dismissKey);
      const bottom=await about.evaluate(async el=>{
       const scroll=el.closest('main');scroll.scrollTop=scroll.scrollHeight;
       await new Promise(a=>requestAnimationFrame(()=>requestAnimationFrame(a)));
       const n=document.querySelector('#ec-move-notice'),s=el.getBoundingClientRect(),q=n.getBoundingClientRect();
       const hit=document.elementFromPoint(s.x+s.width/2,s.y+s.height/2);
       return {link:[s.top,s.bottom],notice:[q.top,q.bottom],inside:el.contains(hit),at:hit?.closest('#ec-move-notice')?.id,scrolled:scroll.scrollTop,available:scroll.scrollHeight-scroll.clientHeight,noticeVisible:getComputedStyle(n).visibility};
      });
      console.log(label,dim.join('x'),'about',JSON.stringify(bottom));
      assert.equal(bottom.noticeVisible,'visible','Settings index must retain the undismissed address notice');
      assert(bottom.inside,JSON.stringify(bottom));await about.click();await p.waitForURL(/settings\/about/);
      await p.goto(dest.href+'#/settings',{waitUntil:'domcontentloaded'});
      await p.getByRole('link',{name:/^Deck analysis & recommendations/}).click();
      const budget=p.getByRole('group',{name:'Upgrade budget'});
      await budget.waitFor();
      const radio=budget.getByRole('radio',{name:'$20',exact:true});
      const box=await radio.boundingBox();
      const hit=await radio.evaluate(el=>{const b=el.getBoundingClientRect();return el===document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);});
      console.log(label,dim.join('x'),'budget',JSON.stringify({box,hit}));
      assert(box.width>=44&&box.height>=44);
      const isShort=dim[1]<=500&&dim[0]>dim[1];
      assert.equal(await notice.isVisible(),!isShort,'address notice on a Settings subpage should yield only in short landscape');
      const targetHits=await budget.getByRole('radio').evaluateAll(items=>items.map(el=>{
       const r=el.getBoundingClientRect();return [r.width,r.height,el===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)];
      }));
      assert.equal(targetHits.length,4);
      assert(targetHits.every(([w,h,clickable])=>w>=44&&h>=44&&clickable),JSON.stringify(targetHits));
      assert(hit);await radio.click();assert(await radio.isChecked());
      if(isShort){
       await p.setViewportSize({width:390,height:664});await notice.waitFor({state:'visible'});
       assert(await radio.isChecked(),'rotating retains the selected preference');
      }
      await p.goto(dest.href+'#/home',{waitUntil:'domcontentloaded'});await notice.waitFor({state:'visible'});
      assert.equal(await p.evaluate(k=>localStorage.getItem(k),dismissKey),before);assert.deepEqual(errors,[]);
     }finally{await c.close();}
    }
   }finally{await b.close();}
  }
 }finally{await deny.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
