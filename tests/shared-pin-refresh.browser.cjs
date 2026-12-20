// Keep pin pagination independent of background message refreshes.
const {localDenyProxy}=require('./support/local-deny-proxy.cjs');
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const isWebKit=process.env.EVERCRAFT_QA_ENGINE==='webkit';
(async()=>{
  const closed=await localDenyProxy();let browser;
  try{browser=await (isWebKit?webkit.launch({proxy:closed.proxy}):chromium.launch({proxy:closed.proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']}));}
  catch(error){await closed.close();throw error;}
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
        // An action lookup must neither inflate the history nor reactivate
        // a dismissed menu when an older page arrives late.
        const menu=document.body.appendChild(document.createElement('dialog'));
        const show=id=>{menu.replaceChildren();info.options(menu,id);menu.showModal();};
        const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
        const lookup=new Promise(resolve=>{hold=resolve;});
        show('64');
        await lookup;
        if(!menu.querySelector('.hub-share-pin').disabled)throw Error('Pin state guessed before lookup');
        menu.close();show('other');
        await tick();
        release();await tick();
        if(menu.textContent!=='Pin for everyone'||count()!==40)throw Error('Stale menu update');
        menu.close();
        rows.push(...Array.from({length:150},(_,i)=>({...rows[0],target:'older'+i})));
        show('older149');await tick();
        const action=menu.querySelector('.hub-share-pin');
        if(action.textContent!=='Check older pins')throw Error('Lookup was not bounded');
        action.click();await tick();
        if(action.textContent!=='Unpin for everyone'||count()!==40)throw Error('Incorrect deep pin action');
        rows.length=65;
        const lookupDenied=new Promise(resolve=>{hold=resolve;});
        menu.close();show('64');await lookupDenied;
        deny=true;await info.refresh();release();await tick();
        if(menu.querySelector('.hub-share-pin')||count()||writes)throw Error('Denied action survived revocation');
        menu.close();menu.remove();deny=false;await info.refresh();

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
  }finally{await browser.close();await closed.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
