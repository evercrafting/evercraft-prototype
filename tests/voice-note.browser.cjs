// Real MediaRecorder, decoder, waveform and player with a generated test tone.
// Neither microphone access nor network transmission is needed.
const {chromium,webkit}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch({executablePath:engine===webkit?process.env.WEBKIT_BIN:process.env.EVERCRAFT_QA_CHROMIUM});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>{throw e;});
    await page.route('**/*',r=>{
      if(r.request().url()==='https://local.invalid/')return r.fulfill({contentType:'text/html',body:'<main></main>'});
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
        osc.connect(dest);osc.start();await ctx.resume();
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
        for(let i=0;i<data.length;i++)data[i]=.2*Math.sin(i/15);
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
      await page.evaluate(()=>window.deny=false);
      await click('Record voice message');await page.getByText('Stop').waitFor();
      await page.waitForTimeout(2200);
      await click('Stop');
      await page.waitForFunction(()=>document.querySelector('button')?.textContent!=='Cancel'||document.querySelector('input'));
      console.log(await page.locator('main').innerText());
      assert.equal(await page.evaluate(()=>window.track.readyState),'ended');
    }else console.log('No MediaRecorder. Checking generated PCM playback only.');
    assert.equal(await page.locator('rect').count(),48);
    assert(await page.locator('rect').evaluateAll(nodes=>nodes.some(n=>Number(n.getAttribute('height'))>4)));
    await click('Play');await page.waitForTimeout(300);await click('Pause');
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
    await click('Send voice message');await click('Retry send');
    const [size,mime,cancelled]=await page.evaluate(()=>window.received);
    assert(size>0&&size<=2097152&&mime.startsWith('audio/')&&!cancelled);
    await page.evaluate(()=>window.ctx.close());
    await click('Record voice message');await page.getByText('Stop').waitFor();
    await page.evaluate(()=>window.controller.abort());
    assert.deepEqual(await page.evaluate(()=>[window.track.readyState,window.calls,document.querySelector('main').childElementCount]),['ended',2,0]);
  }finally{await browser.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
