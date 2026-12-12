// Real MediaRecorder, decoder, waveform and player with a generated test tone.
// Neither microphone access nor network transmission is needed.
const {chromium,webkit}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const evidence=process.env.EVERCRAFT_VOICE_EVIDENCE;
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch({executablePath:engine===webkit?process.env.WEBKIT_BIN:process.env.EVERCRAFT_QA_CHROMIUM});
  try{
    const viewport={width:390,height:844};
    const page=await browser.newPage({viewport,recordVideo:evidence?{dir:evidence,size:viewport}:undefined});
    const capture=async name=>{
      if(evidence)await page.screenshot({path:path.join(evidence,engine.name()+'-'+name+'.png')});
    };
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>{throw e;});
    await page.route('**/*',r=>{
      if(r.request().url()==='https://local.invalid/')return r.fulfill({contentType:'text/html',body:'<style>body{background:#101010;color:#fff;font:16px system-ui;margin:12px}main{display:flex;align-items:center;gap:4px}</style><main></main>'});
      if(r.request().url()==='https://local.invalid/voice-note.mjs')return r.fulfill({contentType:'application/javascript',path:path.resolve('installed-social/installed-ui/voice-note.mjs')});
      return r.abort();
    });
    await page.goto('https://local.invalid/');
    const type=await page.evaluate(async()=>{
      const {mountVoice,voiceFormat,voicePlayer}=await import('/voice-note.mjs');
      const root=document.querySelector('main');
      window.controller=new AbortController();
      window.calls=0;
      Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{
        if(window.deny)throw Error();
        const ctx=window.ctx=new AudioContext();
        const osc=ctx.createOscillator(),dest=ctx.createMediaStreamDestination();
        const gain=ctx.createGain();
        for(let i=0;i<30;i++)gain.gain.linearRampToValueAtTime(.1+.64*Math.sin(i*1.12)**2,i/10);
        osc.connect(gain);gain.connect(dest);osc.start();await ctx.resume();
        if(window.delay)await new Promise(resolve=>window.grant=resolve);
        window.track=dest.stream.getTracks()[0];return dest.stream;
      }}});
      mountVoice(root,{signal:controller.signal,send:async(blob,signal)=>{
        if(!window.calls++)throw Error();
        window.received=[blob.size,blob.type,signal.aborted];
      }});
      if(!voiceFormat()){
        if(root.childElementCount)throw Error('Recording control exposed on unsupported browser');
        const ctx=window.ctx=new AudioContext();
        const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
        const data=buffer.getChannelData(0);
        for(let i=0;i<data.length;i++)data[i]=(.1+.64*Math.sin(i/ctx.sampleRate*10)**2)*Math.sin(i/15);
        voicePlayer(root,ctx,buffer,controller.signal);
      }
      return voiceFormat();
    });
    console.log(engine.name(),type);
    if(engine===chromium)assert(type);
    const click=name=>page.getByRole('button',{name,exact:true}).click();
    if(type){
      await page.evaluate(()=>window.deny=true);
      await click('Record voice message');await page.getByText('Microphone unavailable').waitFor();
      await page.evaluate(()=>{window.deny=false;window.delay=true;});
      await click('Record voice message');
      await page.waitForFunction(()=>window.grant);
      await click('Cancel');
      await page.evaluate(()=>{window.grant();window.delay=false;});
      await page.waitForFunction(()=>window.track?.readyState==='ended');
      await page.evaluate(()=>window.ctx.close());
      for(const event of ['mute','ended']){
        await click('Record voice message');
        await page.getByRole('button',{name:'Stop',exact:true}).waitFor();
        await page.evaluate(type=>window.track.dispatchEvent(new Event(type)),event);
        await page.getByText('Recording interrupted').waitFor();
        assert.deepEqual(await page.evaluate(()=>[track.readyState,calls]),['ended',0]);
        await page.evaluate(()=>window.ctx.close());
      }
      console.log('Late permission, mute and ended cleaned up without sending.');
      await click('Record voice message');await page.getByRole('button',{name:'Stop',exact:true}).waitFor();
      await capture('record');
      await page.waitForTimeout(2200);
      await click('Stop');
      await page.waitForFunction(()=>document.querySelector('button')?.getAttribute('aria-label')!=='Cancel'||document.querySelector('input'));
      console.log(await page.locator('main').innerText());
      assert.equal(await page.evaluate(()=>window.track.readyState),'ended');
    }else console.log('No MediaRecorder. Checking generated PCM playback only.');
    assert.equal(await page.locator('rect').count(),48);
    assert(await page.locator('rect').evaluateAll(nodes=>nodes.some(n=>Number(n.getAttribute('height'))>4)));
    const sizes=[];
    for(const width of [390,320]){
      await page.setViewportSize({...viewport,width});
      await capture('preview-'+width);
      sizes.push(await page.evaluate(()=>{
        const rects=Array.from(document.querySelectorAll('button,input,time'),el=>el.getBoundingClientRect());
        const controls=Array.from(document.querySelectorAll('button,input'),el=>el.getBoundingClientRect());
        return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,
          spread:Math.max(...rects.map(r=>r.y+r.height/2))-Math.min(...rects.map(r=>r.y+r.height/2)),
          target:Math.min(...controls.map(r=>Math.min(r.height,r.width)))};
      }));
    }
    console.log('Preview geometry',JSON.stringify(sizes));
    assert(sizes.every(s=>s.overflow===0&&s.spread<1&&s.target>=44));
    await click('Play');await page.waitForTimeout(300);await capture('playing');
    if(type){
      // Page teardown discards a local recording. Backgrounding only pauses preview.
      await page.evaluate(()=>{
        Object.defineProperty(document,'hidden',{configurable:true,value:true});
        try{document.dispatchEvent(new Event('visibilitychange'));}
        finally{delete document.hidden;}
      });
    }else await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
    await page.getByRole('button',{name:'Play',exact:true}).waitFor();
    assert(Number(await page.locator('input').inputValue())>0);
    await page.locator('input').evaluate(el=>{el.value='1';el.dispatchEvent(new Event('input'));});
    assert.equal(await page.locator('input').inputValue(),'1');
    await click('Play');
    await page.locator('input').evaluate(el=>{
      for(const value of ['0.2','0.4','0.6']){
        el.value=value;el.dispatchEvent(new Event('input'));
      }
    });
    await page.waitForFunction(()=>Number(document.querySelector('input').value)>.7,null,{timeout:3000});
    await click('Pause');
    assert(await page.locator('input').getAttribute('aria-valuetext'));
    if(!type){await page.evaluate(()=>{controller.abort();return ctx.close();});continue;}
    await click('Send voice message');
    await page.getByText('Could not send. Retry or cancel.').waitFor();
    await capture('retry');await click('Retry send');
    const [size,mime,cancelled]=await page.evaluate(()=>window.received);
    assert(size>0&&size<=2097152&&mime.startsWith('audio/')&&!cancelled);
    await page.evaluate(()=>window.ctx.close());
    await click('Record voice message');await page.getByRole('button',{name:'Stop',exact:true}).waitFor();
    await page.evaluate(()=>window.controller.abort());
    assert.deepEqual(await page.evaluate(()=>[window.track.readyState,window.calls,document.querySelector('main').childElementCount]),['ended',2,0]);
  }finally{
    for(const context of browser.contexts()){
      const video=context.pages()[0]?.video();
      await context.close();
      if(video)console.log(engine.name(),path.basename(await video.path()));
    }
    await browser.close();
  }
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
