// Real MediaRecorder, decoder, waveform and player with a generated test tone.
// Neither microphone access nor network transmission is needed.
const {chromium,webkit}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {localDenyProxy}=require('./support/local-deny-proxy.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const evidence=process.env.EVERCRAFT_VOICE_EVIDENCE;
 for(const engine of [chromium,webkit]){
  const closed=await localDenyProxy();let browser;
  try{browser=await engine.launch({proxy:closed.proxy,executablePath:engine===webkit?process.env.WEBKIT_BIN:process.env.EVERCRAFT_QA_CHROMIUM,...(engine===chromium?{args:['--no-sandbox','--disable-background-networking']}:{} )});}
  catch(error){await closed.close();throw error;}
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
      if(r.request().url()==='https://local.invalid/voice-canonical.mjs')return r.fulfill({contentType:'application/javascript',path:path.resolve('installed-social/installed-ui/voice-canonical.mjs')});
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
        if(!window.calls++){window.firstClip=blob;throw Error();}
        window.received=[blob.size,blob.type,signal.aborted,blob===window.firstClip];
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
      // A note may arrive while permission is pending or a recording is live.
      // Neither a tap nor another composer may inject audio into that recording.
      await page.evaluate(async()=>{
        const {voicePlayer,mountVoice}=await import('/voice-note.mjs');
        const other=document.createElement('section');
        other.style.cssText='display:flex;align-items:center;margin-top:20px';
        document.body.append(other);
        const ctl=new AbortController(),ctx=new AudioContext();
        const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
        const start=ctx.createBufferSource.bind(ctx);
        window.otherStarts=0;
        ctx.createBufferSource=()=>{window.otherStarts++;return start();};
        voicePlayer(other,ctx,buffer,ctl.signal);
        const extra=document.createElement('aside');
        document.body.append(extra);
        mountVoice(extra,{signal:ctl.signal,send:()=>{throw Error('Unexpected send');}});
        window.clearOthers=()=>{ctl.abort();other.remove();extra.remove();return ctx.close();};
        window.delay=true;window.grant=null;
      });
      const record=page.locator('main [aria-label="Record voice message"]');
      const other=page.locator('section button');
      const extra=page.locator('aside button');
      await record.click();
      await page.waitForFunction(()=>window.grant);
      const waiting=[await other.isDisabled(),await extra.isDisabled()];
      await page.evaluate(()=>{window.delay=false;window.grant();});
      await page.getByRole('button',{name:'Stop',exact:true}).waitFor();
      await other.evaluate(button=>button.click());
      await page.waitForTimeout(200);
      await capture('capture-isolation');
      const blocked=[await other.isDisabled(),await extra.isDisabled(),await page.evaluate(()=>window.otherStarts)];
      console.log('Pending and active capture isolation',waiting,blocked);
      await click('Cancel');
      await page.evaluate(()=>window.ctx.close());
      assert.deepEqual(waiting,[true,true]);
      assert.deepEqual(blocked,[true,true,0]);
      assert(await other.isEnabled()&&await extra.isEnabled());
      await other.click();
      await page.waitForFunction(()=>window.otherStarts===1);
      await record.click();
      await page.getByRole('button',{name:'Stop',exact:true}).waitFor();
      assert.equal(await other.getAttribute('aria-label'),'Play');
      await page.evaluate(()=>window.track.dispatchEvent(new Event('mute')));
      await page.getByText('Recording interrupted').waitFor();
      assert(await other.isEnabled()&&await extra.isEnabled());
      assert.equal(await page.evaluate(()=>window.calls),0);
      await page.evaluate(async()=>{await window.clearOthers();await window.ctx.close();});
      for(const event of ['mute','ended']){
        await click('Record voice message');
        await page.getByRole('button',{name:'Stop',exact:true}).waitFor();
        await page.evaluate(type=>window.track.dispatchEvent(new Event(type)),event);
        await page.getByText('Recording interrupted').waitFor();
        assert.deepEqual(await page.evaluate(()=>[track.readyState,calls]),['ended',0]);
        await page.evaluate(()=>window.ctx.close());
      }
      for(const failure of ['throw','lost-event']){
        await click('Record voice message');
        await page.getByRole('button',{name:'Stop',exact:true}).waitFor();
        await page.evaluate(mode=>{
          const stop=MediaRecorder.prototype.stop;
          MediaRecorder.prototype.stop=function(){
            MediaRecorder.prototype.stop=stop;
            if(mode==='throw')throw new DOMException('Recorder interrupted','InvalidStateError');
            this.onstop=null;
            return stop.call(this);
          };
        },failure);
        await click('Stop');
        assert.deepEqual(await page.evaluate(()=>[track.readyState,calls]),['ended',0]);
        await page.getByText('Recording interrupted').waitFor({timeout:7000});
        await page.getByRole('button',{name:'Record voice message',exact:true}).waitFor();
        await page.evaluate(()=>window.ctx.close());
      }
      console.log('Failed stop and missing stop event both released the track without sending.');
      // A decoder can remain pending after the OS has released the microphone.
      await page.evaluate(()=>{
        const decode=AudioContext.prototype.decodeAudioData;
        AudioContext.prototype.decodeAudioData=function(){
          AudioContext.prototype.decodeAudioData=decode;
          return new Promise(resolve=>window.finishDecode=()=>resolve(new AudioBuffer({length:44100,sampleRate:44100})));
        };
      });
      await click('Record voice message');
      await page.getByRole('button',{name:'Stop',exact:true}).waitFor();
      await page.waitForTimeout(450);
      await click('Stop');
      await page.waitForFunction(()=>window.finishDecode);
      await capture('pending');
      assert.deepEqual(await page.evaluate(()=>[track.readyState,calls]),['ended',0]);
      await page.getByText('Cannot play this recording').waitFor({timeout:12000});
      await capture('recovered');
      await click('Retry playback');
      await page.getByRole('button',{name:'Send voice message'}).waitFor();
      await page.evaluate(()=>window.finishDecode());
      assert.equal(await page.locator('input').count(),1);
      assert.equal(await page.getByRole('button',{name:'Send voice message'}).count(),1);
      await capture('recovered-preview');
      await click('Cancel');
      await page.evaluate(()=>window.ctx.close());
      console.log('Late permission, mute and ended cleaned up without sending.');
      await click('Record voice message');await page.getByRole('button',{name:'Stop',exact:true}).waitFor();
      assert.equal(await page.locator('input').count(),0);
      assert.deepEqual(await page.evaluate(()=>[track.readyState,calls]),['live',0]);
      console.log('Late decoder completion did not duplicate the retried preview or send audio.');
      await page.waitForFunction(()=>document.querySelectorAll('rect[height]').length===48&&
        [...document.querySelectorAll('rect')].filter(bar=>Number(bar.getAttribute('height'))>4).length>=8);
      await page.waitForTimeout(1200);
      await capture('record');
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
    const seek=page.getByRole('slider',{name:'Voice message position'});
    await seek.press('ArrowRight');
    console.log('Keyboard seek',await seek.inputValue(),await seek.getAttribute('aria-valuetext'));
    assert.equal(await seek.inputValue(),'1');
    assert.equal(await seek.getAttribute('aria-valuetext'),'0:01 of 0:'+String(Math.ceil(Number(await seek.getAttribute('max')))).padStart(2,'0'));
    await capture('keyboard');
    await seek.press('ArrowLeft');
    assert.equal(await seek.inputValue(),'0');
    await seek.press('End');
    assert.equal(await page.locator('time').textContent(),'0:00');
    const [elapsed,total]=(await seek.getAttribute('aria-valuetext')).split(' of ');
    assert.equal(elapsed,total);
    await seek.press('Home');
    await click('Play');await page.waitForTimeout(300);await capture('playing');
    // Drag across several frames while audio is playing. Scrubbing should
    // move the indicator without decoding or starting a source per sample.
    await page.evaluate(()=>{
      const create=AudioContext.prototype.createBufferSource;
      window.starts=0;
      AudioContext.prototype.createBufferSource=function(){
        window.starts++;window.playbackContext=this;
        return create.call(this);
      };
    });
    const range=page.locator('input'),bounds=await range.boundingBox();
    const move=f=>page.mouse.move(bounds.x+bounds.width*f,bounds.y+bounds.height/2);
    await move(.18);await page.mouse.down();
    for(const f of [.28,.38,.48,.58,.68,.55]){
      await move(f);await page.waitForTimeout(55);
    }
    await capture('scrubbing');
    const progress=await range.evaluate(el=>Number(el.value)/Number(el.max));
    assert(progress>.45&&progress<.65,'the waveform follows the current contact');
    const during=await page.evaluate(()=>window.starts);
    await page.mouse.up();
    await page.waitForTimeout(180);
    const after=await page.evaluate(()=>window.starts);
    console.log('Scrub source allocations',during,after);
    assert.deepEqual([during,after],[0,1]);
    // A released scrub at the right edge must stop, like keyboard End.
    await move(.35);await page.mouse.down();await move(1);await page.mouse.up();
    await page.waitForTimeout(180);
    await capture('end');
    const end=await page.evaluate(()=>[window.starts,document.querySelector('time').textContent]);
    console.log('End of waveform',end);
    assert.deepEqual(end,[after,'0:00']);
    await click('Play');
    await page.waitForFunction(()=>Number(document.querySelector('input').value)<.6);
    await page.evaluate(()=>playbackContext.suspend());
    await page.getByRole('button',{name:'Play',exact:true}).waitFor();
    await page.evaluate(()=>playbackContext.resume());
    const atRest=await range.inputValue();
    await page.waitForTimeout(150);
    assert.equal(await range.inputValue(),atRest,'system resume must not restart private audio');
    await page.evaluate(()=>{
      playbackContext.resume=()=>new Promise(resolve=>window.finishResume=resolve);
    });
    await click('Play');
    await page.getByRole('button',{name:'Retry playback'}).waitFor({timeout:7000});
    await capture('retry-playback');
    await page.evaluate(()=>{
      delete playbackContext.resume;
      window.finishResume();
    });
    assert.equal(await page.evaluate(()=>window.starts),2,'late resume must stay silent');
    console.log('Stalled resume required an explicit playback retry.');
    await click('Retry playback');
    await page.waitForFunction(()=>window.starts===3);
    const restarted=await page.evaluate(()=>window.starts);
    await move(.25);await page.mouse.down();await move(.5);
    if(type){
      // Page teardown discards a local recording. Backgrounding only pauses preview.
      await page.evaluate(()=>{
        Object.defineProperty(document,'hidden',{configurable:true,value:true});
        try{document.dispatchEvent(new Event('visibilitychange'));}
        finally{delete document.hidden;}
      });
    }else await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
    await page.mouse.up();
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(()=>window.starts),restarted,'no resume after backgrounding mid-seek');
    await page.getByRole('button',{name:'Play',exact:true}).waitFor();
    assert(Number(await range.inputValue())>0);
    await move(.2);await page.mouse.down();await move(.4);await page.mouse.up();
    await page.waitForTimeout(120);
    assert.equal(await page.evaluate(()=>window.starts),restarted,'paused seek stays paused');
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
    // Switching notes while the first is being scrubbed must cancel its
    // pending resume, even if the second player is dismissed immediately.
    await seek.press('Home');
    await click('Play');
    await page.waitForTimeout(120);
    await move(.3);await page.mouse.down();
    await page.evaluate(async()=>{
      const {voicePlayer}=await import('/voice-note.mjs');
      const other=document.createElement('section');
      other.style.display='flex';
      document.body.append(other);
      const ctl=new AbortController();
      const ctx=window.playbackContext;
      voicePlayer(other,ctx,ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),ctl.signal);
      window.disposeOther=()=>{ctl.abort();other.remove();};
      other.querySelector('button').click();
    });
    await page.mouse.up();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('main [aria-label="Play"]').count(),1);
    assert.equal(await page.locator('section [aria-label="Pause"]').count(),1);
    await capture('switch');
    await page.locator('main [aria-label="Play"]').click();
    assert.equal(await page.locator('section [aria-label="Play"]').count(),1);
    await page.evaluate(()=>window.disposeOther());
    await click('Pause');
    if(!type){await page.evaluate(()=>{controller.abort();return ctx.close();});continue;}
    const cdp=await page.context().newCDPSession(page);
    const touch=(type,f)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:f?[{x:bounds.x+bounds.width*f,y:bounds.y+bounds.height/2}]:[]});
    await click('Play');
    await page.waitForTimeout(120);
    const prior=await page.evaluate(()=>window.starts);
    await touch('touchStart',.25);
    for(const f of [.36,.44,.58,.72]){await touch('touchMove',f);await page.waitForTimeout(55);}
    await capture('touch');
    assert.equal(await page.evaluate(()=>window.starts),prior);
    assert(await range.evaluate(el=>Number(el.value)/Number(el.max)>.6));
    await touch('touchEnd');await cdp.detach();
    await page.waitForFunction(n=>window.starts>n,prior);
    assert.equal(await page.evaluate(()=>window.starts),prior+1);
    await click('Pause');
    await click('Send voice message');
    await page.getByText('Could not send. Retry or cancel.').waitFor();
    await capture('retry');await click('Retry send');
    const [size,mime,cancelled,sameClip]=await page.evaluate(()=>window.received);
    assert(size>0&&size<=2097152&&mime.startsWith('audio/')&&!cancelled&&sameClip);
    await page.evaluate(()=>window.ctx.close());
    await page.emulateMedia({reducedMotion:'reduce'});
    await click('Record voice message');await page.getByRole('button',{name:'Stop',exact:true}).waitFor();
    assert.equal(await page.locator('rect').count(),0,'no moving meter with reduced motion');
    await page.evaluate(()=>window.controller.abort());
    assert.deepEqual(await page.evaluate(()=>[window.track.readyState,window.calls,document.querySelector('main').childElementCount]),['ended',2,0]);
  }finally{
    for(const context of browser.contexts()){
      const video=context.pages()[0]?.video();
      await context.close();
      if(video)console.log(engine.name(),path.basename(await video.path()));
    }
    await browser.close();await closed.close();
  }
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
