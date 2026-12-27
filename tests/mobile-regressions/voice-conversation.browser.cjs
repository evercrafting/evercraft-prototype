// Isolated installed-conversation integration; no real microphone or provider.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium,webkit}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {localDenyProxy}=require('../support/local-deny-proxy.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE==='webkit'?webkit:chromium;
const html='<link rel="stylesheet" href="/voice-conversation.css"><style>body{margin:0;background:#101011;color:white}#staging-friends{width:100%;--chat-accent:#355dc3}.scroll{height:210px;overflow:auto}li{padding:8px;list-style:none}.social-composer{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:end}.social-composer textarea{min-width:0}.social-composer>button{width:44px;height:44px}</style><div id="staging-friends" data-thread="true"><div class="scroll"><ul><li data-message-id="1">Voice message</li><li data-message-id="2">Voice message</li></ul></div><div class="chat-dock"><form class="social-composer"><textarea aria-label="Message"></textarea><button type="button">Emoji</button><button type="button">Send</button></form></div></div>';
(async()=>{
 const closed=await localDenyProxy();let browser;
 try{
  browser=await engine.launch({proxy:closed.proxy,executablePath:engine===webkit?process.env.WEBKIT_BIN:process.env.EVERCRAFT_QA_CHROMIUM,...(engine===chromium?{args:['--no-sandbox','--disable-background-networking']}:{} )});
  for(const [kind,width] of [['direct',320],['group',320],['group',390]]){
   const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,serviceWorkers:'block'});
   const page=await context.newPage(),errors=[];page.setDefaultTimeout(7000);page.on('pageerror',e=>errors.push(e.message));
   try{
    await page.route('**/*',r=>{
     const u=new URL(r.request().url());
     if(u.origin!=='https://local.invalid')return r.abort();
     if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:html});
     if(/^\/voice-(canonical|conversation|note|thread)\.mjs$/.test(u.pathname))return r.fulfill({contentType:'application/javascript',path:path.join(process.cwd(),'installed-social/installed-ui',u.pathname)});
     if(u.pathname==='/voice-conversation.css')return r.fulfill({contentType:'text/css',path:path.join(process.cwd(),'installed-social/installed-ui',u.pathname)});
     return r.abort();
    });
    await page.goto('https://local.invalid/');
    await page.evaluate(async kind=>{
     // The layout must exercise the recorder even on runners without a usable microphone.
     Object.defineProperty(window,'MediaRecorder',{configurable:true,value:class{static isTypeSupported(){return true;}}});
     Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia(){throw Error('unexpected microphone access');}}});
     const {mountVoiceConversation}=await import('/voice-conversation.mjs');
     const thread='40000000-0000-4000-8000-000000000001';
     const ids=kind==='direct'?['40000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000003']:['18','19'];
     const attachments=['40000000-0000-4000-8000-000000000004','40000000-0000-4000-8000-000000000005'];
     const ctl=window.life=new AbortController();
     window.counts={metadata:0,read:0,revoke:0};
     const scroll=document.querySelector('.scroll'),rows=[...scroll.querySelectorAll('li')].map((host,i)=>({id:ids[i],body:'Voice message',host}));
     const transport={async metadata(_kind,_thread,targets){window.counts.metadata++;return targets.map(target=>({target,id:attachments[ids.indexOf(target)],durationMs:2500}));},
      async read(){window.counts.read++;return {samples:new Float32Array(80000),sampleRate:32000};},
      async revoke(){window.counts.revoke++;},async send(){throw Error('unexpected send');}};
     const view=window.view=mountVoiceConversation({enabled:true,kind,thread,transport,signal:ctl.signal,scroll});
     if(mountVoiceConversation({enabled:false,kind,thread,transport,signal:ctl.signal,scroll}))throw Error('disabled capability mounted');
     window.rows=rows;window.ids=ids;
     view.composer(document.querySelector('form'));view.observe(rows);
    },kind);
    assert.equal(await page.evaluate(()=>counts.metadata),0,'No metadata from cached/unverified history');
    assert.equal(await page.locator('.ec-voice-recorder:visible').count(),0);
    await page.evaluate(()=>view.authorize());
    await page.getByRole('button',{name:'Record voice message'}).waitFor();
    await page.getByRole('button',{name:'Play voice message'}).first().waitFor();
    assert.equal(await page.locator('.ec-voice-clip').count(),2);
    assert.deepEqual(await page.evaluate(()=>counts),{metadata:1,read:0,revoke:0});
    await page.evaluate(()=>{view.observe(rows);view.observe(rows);});
    assert.equal(await page.evaluate(()=>counts.metadata),1,'unchanged history must not request metadata again');
    const dimensions=await page.evaluate(()=>{const form=document.querySelector('form'),bounds=form.getBoundingClientRect();return {width:innerWidth,body:document.body.scrollWidth,form:form.scrollWidth,children:[...form.children].filter(el=>!el.hidden).map(el=>{const r=el.getBoundingClientRect();return {tag:el.tagName,left:r.left-bounds.left,right:r.right-bounds.right,width:r.width};})};});
    assert(dimensions.body<=dimensions.width+1&&dimensions.form<=dimensions.width+1,JSON.stringify(dimensions));
    assert(dimensions.children.every(c=>c.left>=-1&&c.right<=1),JSON.stringify(dimensions));
    assert(dimensions.children.find(c=>c.tag==='DIV').width>=43,JSON.stringify(dimensions));
    await page.getByRole('button',{name:'Play voice message'}).first().tap();
    await page.getByRole('slider',{name:'Voice message position'}).waitFor();
    assert.equal(await page.evaluate(()=>counts.read),1);
    await page.getByRole('button',{name:'Play voice message'}).tap();
    await page.waitForFunction(()=>counts.read===2&&document.querySelectorAll('.ec-voice-clip input').length===1);
    await page.evaluate(async()=>{if(view.action(ids[1],false)!==null)throw Error('foreign revoke');await view.action(ids[1],true).revoke();});
    assert.equal(await page.locator('.ec-voice-clip').count(),1);
    assert.equal(await page.evaluate(()=>counts.revoke),1);
    await page.evaluate(()=>{view.observe([]);life.abort();});
    assert.equal(await page.locator('.ec-voice-clip,.ec-voice-recorder').count(),0);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),kind,width,'private admission, tap-only read, one player, revoke and cleanup PASS');
   }finally{await context.close();}
  }
 }finally{await browser?.close();await closed.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
