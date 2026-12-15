// Isolated refresh contract for the shared reaction dialog. No external requests.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
(async()=>{
 for(const engine of [chromium,webkit]){
  const mobile=engine===webkit;
  const browser=await engine.launch(mobile?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM});
  try{
   const page=await browser.newPage(devices[mobile?'iPhone 13':'Pixel 7']);
   await page.route('**/*',route=>{
     const url=route.request().url();
     if(url==='https://chat.invalid/')return route.fulfill({contentType:'text/html',body:'<main><article><button>Message</button></article></main>'});
     if(url==='https://chat.invalid/emoji.mjs')return route.fulfill({contentType:'application/javascript',path:'installed-social/installed-ui/emoji-conversation.mjs'});
     return route.abort();
   });
   for(const group of [false,true]){
    await page.goto('https://chat.invalid/');
    const result=await page.evaluate(async group=>{
      const {reactions}=await import('/emoji.mjs');
      const root=document.querySelector('main'),row=root.firstChild;
      const controller=new AbortController();
      const own={target:'1',actor:'self',symbol:'🔥'},peer={...own,actor:'other'};
      let data=[own,peer],write;
      const request=async(action,params)=>{
        if(action==='reactions.set'){write=params.symbol;return;}
        if(!data)throw Error('Access revoked');
        return data;
      };
      const api=reactions({host:root,group,request,scroll:root,menu:root,picker:{remember(){}},signal:controller.signal});
      api.identify('self','chat',new Map([['other','Member']]));
      api.update(new Map([['1',{row,trigger:row.firstChild}]]));
      await api.refresh();
      const open=()=>row.querySelector('[aria-label="View reactions"]').click();
      const dialog=root.querySelector('dialog');
      const remove=()=>dialog.querySelector('[aria-label="Remove reaction"]');
      open();remove().focus();
      let changes=0;
      const observer=new MutationObserver(records=>changes+=records.length);
      observer.observe(dialog,{attributes:true,subtree:true,childList:true,characterData:true});
      for(let i=0;i<100;i++){data.reverse();await api.refresh();}
      observer.disconnect();
      data=[peer,{...own,symbol:'👍🏽'}];await api.refresh();
      const retained=document.activeElement===remove()&&dialog.textContent.includes('👍🏽');
      remove().click();
      data=[own,peer];await api.refresh();
      open();remove().focus();
      data=[peer];await api.refresh();
      const fallback=document.activeElement===dialog.querySelector('[aria-label="Done"]');
      data=null;await api.refresh();
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const cleared=!dialog.open&&!dialog.querySelector('.reaction-person')&&!row.querySelector('.reaction-counts');
      controller.abort();api.dispose();
      return {changes,retained,write,fallback,cleared};
    },group);
    console.log(engine.name(),group?'group':'direct',JSON.stringify(result));
    assert.deepEqual(result,{changes:0,retained:true,write:'',fallback:true,cleared:true});
   }
  }finally{await browser.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
