// Keep pin pagination independent of background message refreshes.
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const isWebKit=process.env.EVERCRAFT_QA_ENGINE==='webkit';
(async()=>{
  const browser=await (isWebKit?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
  try{
    const page=await browser.newPage(devices[isWebKit?'iPhone 13':'Pixel 7']);
    await page.route('**/*',async route=>{
      const {origin,pathname}=new URL(route.request().url());
      if(origin!=='https://chat.invalid')return route.abort();
      if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<header class="social-header"></header><dialog></dialog>'});
      if(!/^\/(conversation-info|chat-local|pins-release)\.mjs$/.test(pathname))return route.abort();
      const body=pathname==='/pins-release.mjs'?'export const sharedPinsReleased=true,textChangesReleased=false;':
        await readFile('installed-social/installed-ui'+pathname);
      await route.fulfill({contentType:'application/javascript',body});
    });
    await page.goto('https://chat.invalid/');
    for(const group of [false,true]){
      const counts=await page.evaluate(async group=>{
        const {conversationInfo}=await import('/conversation-info.mjs');
        const sheet=document.querySelector('dialog');
        const rows=Array.from({length:65},(_,i)=>({target:String(i),body:'Pin '+i,author:'other',sent_at:new Date().toISOString()}));
        let hold,release,deny=false,writes=0,fail;
        const request=async(action,{offset})=>{
          if(action==='pins.set'){
            writes++;
            return new Promise((_,reject)=>{fail=reject;});
          }
          if(action!=='pins.read'||deny)throw Error();
          const pageRows=rows.slice(offset,offset+41);
          if(offset===40&&hold){
            hold();hold=null;
            await new Promise(resolve=>{release=resolve;});
          }
          return pageRows;
        };
        const info=conversationInfo({host:document.body,sheet,signal:new AbortController().signal,group,
          name:'Chat',alerts:{refresh(){}},request,plainBody:s=>s,getRecords:()=>new Map()});
        info.identify('self','thread',new Map());
        info.open(true);
        await info.refresh();
        const count=()=>sheet.querySelectorAll('.hub-shared .hub-result').length;
        const initial=count();
        const pending=new Promise(resolve=>{hold=resolve;});
        sheet.querySelector('.hub-shared .hub-load').click();
        await Promise.race([pending,new Promise((_,reject)=>setTimeout(()=>reject(Error('No second page')),1500))]);
        // Simulate a newer poll during page two. A removed pin cannot reappear.
        rows.shift();
        await info.refresh();
        release();
        await new Promise(resolve=>requestAnimationFrame(resolve));
        const expanded=count(),removed=sheet.querySelector('.hub-shared .hub-label')?.textContent;
        const lastPage=new Promise(resolve=>{hold=resolve;});
        const stale=info.refresh();
        await Promise.race([lastPage,new Promise((_,reject)=>setTimeout(()=>reject(Error("Missing page revalidation")),1500))]);
        deny=true;
        await info.refresh();
        release();await stale;
        const revoked=count();
        if(!sheet.querySelector('.hub-shared .hub-load:not([hidden])')||!document.querySelector('.hub-banner').hidden)
          throw Error('Revoked pins must clear the banner and leave a retry');
        deny=false;
        const retry=sheet.querySelector('.hub-shared .hub-load:not([hidden])');
        retry.focus();retry.click();
        await new Promise(resolve=>requestAnimationFrame(resolve));
        const retried=count();
        const unpin=sheet.querySelector('.hub-shared .hub-text');
        unpin.click();unpin.click();
        sheet.close();fail(Error('Lost confirmation'));
        await new Promise(resolve=>requestAnimationFrame(resolve));
        const reopened=sheet.open;
        const cleared=count();
        const exposed=document.querySelector('.hub-banner').textContent.includes('Pin 1');
        info.dispose();sheet.close();sheet.replaceChildren();
        return {initial,expanded,removed,revoked,retried,writes,reopened,cleared,exposed};
      },group);
      console.log(group?'group':'direct',counts);
      assert.deepEqual(counts,{initial:40,expanded:64,removed:'Pin 1',revoked:0,retried:40,writes:1,reopened:false,cleared:0,exposed:false});
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
