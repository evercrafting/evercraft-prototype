// Mounted only behind the paired protected voice capability. Never persist
// microphone data in browser storage.
import {canonicalVoiceFromBuffer,decodeCanonicalVoice,PCM_TYPE} from './voice-canonical.mjs';
const maxBytes=2*1024*1024;
const formats=['audio/mp4','audio/webm;codecs=opus','audio/ogg;codecs=opus'];
export function voiceFormat(){
  if(!globalThis.MediaRecorder||!globalThis.AudioContext||!navigator.mediaDevices?.getUserMedia)return;
  return formats.find(type=>MediaRecorder.isTypeSupported(type));
}
export function waveform(buffer,count=48){
  const samples=buffer.getChannelData(0);
  const sizes=[];
  for(let i=0;i<count;i++){
    let peak=0;
    const stop=Math.floor((i+1)*samples.length/count);
    for(let j=Math.floor(i*samples.length/count);j<stop;j++)peak=Math.max(peak,Math.abs(samples[j]));
    sizes.push(Math.round(Math.min(1,peak)*100));
  }
  return sizes;
}
function clock(seconds){
  const n=Math.floor(seconds);
  return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
}
const icons={
  'Record voice message':'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4',
  Cancel:'M6 6l12 12 M18 6 6 18',
  Stop:'M6 6h12v12H6z',
  Play:'M8 5v14l11-7z',
  Pause:'M8 5v14 M16 5v14',
  'Send voice message':'M12 20V4 M5 11l7-7 7 7',
  'Retry send':'M3 4v6h6 M3 10a9 9 0 1 1 1 7',
  'Retry playback':'M3 4v6h6 M3 10a9 9 0 1 1 1 7',
  Sending:'M5 12h1 M12 12h1 M19 12h1'
};
function labelControl(button,label){
  button.title=label;
  button.setAttribute('aria-label',label);
  button.querySelector('path').setAttribute('d',icons[label]);
}
function control(root,label,click){
  const b=document.createElement('button');
  b.type='button';b.onclick=click;
  b.style.cssText='display:grid;place-items:center;flex:0 0 44px;width:44px;height:44px;border:0;border-radius:50%;padding:0;background:#303033;color:#fafafa';
  if(label==='Send voice message'){b.style.background='#eee';b.style.color='#141414';}
  if(label==='Cancel')b.style.background='transparent';
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [key,value] of Object.entries({width:22,height:22,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))icon.setAttribute(key,value);
  icon.append(document.createElementNS(icon.namespaceURI,'path'));
  b.append(icon);labelControl(b,label);root.append(b);
  return b;
}
function setPeak(bar,peak){
  const height=Math.max(3,peak*.38);
  bar.setAttribute('height',height);
  bar.setAttribute('y',20-height/2);
}
function waveBars(){
  const bars=document.createElementNS('http://www.w3.org/2000/svg','svg');
  bars.setAttribute('preserveAspectRatio','none');bars.setAttribute('viewBox','0 0 192 40');bars.setAttribute('aria-hidden','true');
  for(let i=0;i<48;i++){
    const bar=document.createElementNS(bars.namespaceURI,'rect');
    for(const [name,val] of Object.entries({x:i*4,width:2.5,rx:1.25,fill:'currentColor'}))bar.setAttribute(name,val);
    bars.append(bar);
  }
  bars.style.cssText='display:block;width:100%;height:44px';
  return bars;
}
// Only retain the displayed peak levels. Never route the microphone to speakers.
function monitor(row,time,context,stream){
  if(!context.createMediaStreamSource||!context.createAnalyser||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const source=context.createMediaStreamSource(stream),meter=context.createAnalyser();
  meter.fftSize=1024;
  const samples=new Float32Array(meter.fftSize);
  const bars=waveBars();
  for(const bar of bars.children)setPeak(bar,0);
  bars.style.cssText='flex:1;min-width:40px;height:36px';
  source.connect(meter);
  time.style.flex='0 0 4ch';
  row.insertBefore(bars,time);
  let left=0;
  const timer=setInterval(()=>{
    meter.getFloatTimeDomainData(samples);
    let peak=0;
    for(const sample of samples)peak=Math.max(peak,Math.abs(sample));
    const bar=bars.firstElementChild;
    setPeak(bar,Math.min(1,peak)*100);
    bar.setAttribute('x',left+192);
    bars.append(bar);
    left+=4;
    bars.setAttribute('viewBox',left+' 0 192 40');
  },80);
  return ()=>{
    clearInterval(timer);
    source.disconnect();
    bars.remove();
    time.style.flex='1';
  };
}
// Only the current note may play or resume after a scrub. Keep the
// pending resume in the same ownership check as an audible source.
let pauseActive;
// Permission can resolve after a second composer or player has mounted.
// Share capture ownership within the document and release only the owner.
let capture;
const audioControls=new Set();
function syncAvailability(button){
  button.disabled=!!capture;
  button.style.opacity=capture?'.45':'';
}
function audioControl(root,label,click,signal){
  const button=control(root,label,click);
  audioControls.add(button);
  signal.addEventListener('abort',()=>audioControls.delete(button),{once:true});
  syncAvailability(button);
  return button;
}
function releaseCapture(session){
  if(capture!==session)return;
  capture=null;
  audioControls.forEach(syncAvailability);
}
// A single audio graph handles recording preview, seek and playback. No blob
// URL, shared cache, network, or decoder dependency beyond the browser.
export function voicePlayer(root,context,buffer,signal){
  if(signal.aborted)return;
  const wave=waveform(buffer);
  const track=document.createElement('input'),time=document.createElement('time');
  let source,playing=false,start=0,offset=0,frame,version=0,drag,resumeTimer;
  const play=audioControl(root,'Play',()=>{cancelDrag();if(playing)pause();else void begin();},signal);
  track.type='range';track.setAttribute('aria-label','Voice message position');
  // A decoder's duration rarely lands exactly on a native range step.
  // Map the last reachable tick to the actual end, including partial frames.
  const endTick=Math.max(.01,Math.floor(buffer.duration*100)/100);
  track.min='0';track.max=String(endTick);track.step='0.01';
  const bars=waveBars();
  wave.forEach((peak,i)=>setPeak(bars.children[i],peak));
  time.style.cssText='min-width:4ch;font:500 var(--ec-type-subhead) var(--font);font-variant-numeric:tabular-nums;text-align:center';
  const scrub=document.createElement('div');
  scrub.style.cssText='position:relative;flex:1;min-width:72px;border-radius:10px;outline-offset:1px';
  track.style.cssText='position:absolute;inset:0;width:100%;height:100%;opacity:.01;margin:0';
  track.onfocus=()=>{if(!drag&&track.matches(':focus-visible'))scrub.style.outline='2px solid currentColor';};
  // Preserve fine pointer tracking without making a keyboard user press
  // the arrow key a hundred times to advance one second.
  track.onkeydown=event=>{
    scrub.style.outline='2px solid currentColor';
    if(drag||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    const at=position();
    let next;
    switch(event.key){
      case 'ArrowLeft':case 'ArrowDown':next=at-1;break;
      case 'ArrowRight':case 'ArrowUp':next=at+1;break;
      case 'Home':next=0;break;
      case 'End':next=buffer.duration;break;
      default:return;
    }
    event.preventDefault();
    seek(Math.max(0,Math.min(buffer.duration,next)));
  };
  track.onblur=()=>scrub.style.outline='';
  scrub.append(bars,track);root.append(scrub,time);
  function position(){return source?Math.min(buffer.duration,context.currentTime-start):offset;}
  let last=-1;
  function draw(){
    const t=position(),passed=Math.floor(wave.length*t/buffer.duration);
    track.value=t;
    const elapsed=clock(t>=buffer.duration?Math.ceil(t):t)+' of '+clock(Math.ceil(buffer.duration));
    if(track.getAttribute('aria-valuetext')!==elapsed)track.setAttribute('aria-valuetext',elapsed);
    if(passed!==last){
      // Only update the bars crossed since the last frame.
      const first=last<0?0:Math.min(passed,last),end=last<0?wave.length:Math.max(passed,last);
      for(let i=first;i<end;i++)bars.children[i].style.opacity=i<passed?'1':'.45';
      last=passed;
    }
    const value=clock(Math.ceil(buffer.duration-t));
    if(time.textContent!==value)time.textContent=value;
    if(source)frame=requestAnimationFrame(draw);
  }
  function pause(reset=false){
    if(pauseActive===suspend&&!drag?.resume)pauseActive=null;
    clearTimeout(resumeTimer);
    playing=false;version++;cancelAnimationFrame(frame);offset=reset?0:position();
    if(source){source.onended=null;try{source.stop();}catch{/* start failed */}source.disconnect();source=null;}
    labelControl(play,'Play');draw();
  }
  async function begin(){
    if(signal.aborted||document.hidden||capture)return;
    if(pauseActive!==suspend)pauseActive?.();
    pauseActive=suspend;
    const v=++version;
    playing=true;labelControl(play,'Pause');
    // A suspended context may resolve much later, after the user has
    // stopped expecting audio. Require a fresh gesture to retry.
    const failed=()=>{if(v===version){pause();labelControl(play,'Retry playback');}};
    resumeTimer=setTimeout(failed,5000);
    try{
      await context.resume();
      if(v!==version||signal.aborted)return;
      clearTimeout(resumeTimer);
      if(offset>=buffer.duration)offset=0;
      source=context.createBufferSource();source.buffer=buffer;
      source.connect(context.destination);source.onended=()=>pause(true);
      start=context.currentTime-offset;source.start(0,offset);draw();
    }catch{failed();}
  }
  // Keep the native range control tracking the finger while audio is paused.
  // Resume once at release, and never restart from a cancelled contact.
  function cancelDrag(){
    if(drag&&pauseActive===suspend)pauseActive=null;
    drag?.events.abort();
    drag=null;
  }
  function finishDrag(event){
    if(!drag||event.pointerId!==drag.id)return;
    const resume=drag.resume&&offset<buffer.duration&&event.type==='pointerup';
    cancelDrag();
    if(resume&&!document.hidden&&!signal.aborted)void begin();
  }
  track.onpointerdown=event=>{
    if(!event.isPrimary||event.button!==0||drag)return;
    scrub.style.outline='';
    const events=new AbortController();
    drag={id:event.pointerId,resume:playing,events};
    for(const type of ['pointerup','pointercancel'])window.addEventListener(type,finishDrag,{capture:true,signal:events.signal});
    window.addEventListener('blur',cancelDrag,{signal:events.signal});
    if(playing)pause();
  };
  function seek(next){
    // Several input events can arrive while resume() is still pending.
    const resume=playing&&next<buffer.duration;
    if(drag){offset=next;draw();return;}
    pause();offset=next;draw();if(resume)void begin();
  }
  track.oninput=()=>seek(track.valueAsNumber>=endTick?buffer.duration:track.valueAsNumber);
  signal.addEventListener('abort',()=>{cancelDrag();pause(true);play.remove();scrub.remove();time.remove();},{once:true});
  const suspend=()=>{cancelDrag();pause();};
  // Calls and audio route changes can interrupt Web Audio without hiding
  // the page. Discard the source so system recovery cannot resume a note.
  context.addEventListener('statechange',()=>{
    if(context.state!=='running'&&(source||drag?.resume))suspend();
  },{signal});
  window.addEventListener('pagehide',suspend,{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();},{signal});
  draw();
  return {play:()=>begin()};
}
export function mountVoice(root,{signal,send,canRecord=()=>true}){
  const mimeType=voiceFormat();
  if(signal.aborted||!mimeType||typeof send!=='function')return;
  const row=document.createElement('div');
  row.style.cssText='display:flex;align-items:center;gap:4px;flex:1;min-width:0;flex-wrap:wrap;padding:4px;background:#202022;color:#fafafa;border-radius:26px;font:var(--ec-type-subhead) var(--font);font-variant-numeric:tabular-nums';
  row.className='ec-voice-recorder';
  root.append(row);
  let session;
  const microphone=audioControl(row,'Record voice message',record,signal);
  function clear(){
    const s=session;session=null;
    if(!s)return;
    s.stopMeter?.();clearTimeout(s.finalize);clearTimeout(s.limit);clearInterval(s.timer);s.controller.abort();
    if(s.recorder?.state==='recording'){
      try{s.recorder.stop();}catch{/* An OS interruption may have already stopped it. */}
    }
    s.stream?.getTracks().forEach(t=>t.stop());
    releaseCapture(s);
    if(s.context)void s.context.close().catch(()=>{});
    row.replaceChildren();
  }
  function idle(reason=''){
    clear();if(signal.aborted)return;
    row.dataset.stage=reason?'notice':'idle';
    row.replaceChildren(microphone);
    if(reason){const status=document.createElement('span');status.setAttribute('role','status');status.textContent=reason;row.append(status);}
  }
  async function record(){
    if(signal.aborted||document.hidden||session||capture)return;
    if(!canRecord())return idle('Finish the current reply or attachment first.');
    pauseActive?.();
    row.dataset.stage='active';
    const s=session={controller:new AbortController()};
    capture=s;audioControls.forEach(syncAvailability);
    row.replaceChildren();control(row,'Cancel',()=>idle());
    const time=document.createElement('time');time.style.flex='1';time.textContent='Waiting for microphone';row.append(time);
    try{
      s.context=new AudioContext();
      void s.context.resume().catch(()=>{});
      const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false});
      if(session!==s){stream.getTracks().forEach(t=>t.stop());return;}
      s.stream=stream;
      const audio=stream.getAudioTracks()[0];
      if(!audio||audio.readyState==='ended'||audio.muted)return idle('Microphone unavailable');
      // A call or OS privacy control can mute a live track without ending it.
      const interrupted=()=>{if(session===s&&!s.stopped)idle('Recording interrupted');};
      for(const event of ['mute','ended'])audio.addEventListener(event,interrupted,{signal:s.controller.signal});
      const r=s.recorder=new MediaRecorder(stream,{mimeType,audioBitsPerSecond:48000});
      const parts=[];let bytes=0;
      r.ondataavailable=e=>{
        if(session!==s)return;
        bytes+=e.data.size;
        if(bytes>maxBytes)return idle('Recording too large');
        parts.push(e.data);
      };
      r.onerror=()=>{if(session===s)idle('Recording interrupted');};
      r.onstop=()=>{
        if(session!==s)return;
        clearTimeout(s.finalize);
        s.stopMeter?.();s.stopMeter=null;
        stream.getTracks().forEach(t=>t.stop());clearTimeout(s.limit);clearInterval(s.timer);
        releaseCapture(s);
        if(!s.stopped)return idle('Recording interrupted');
        const audio=new Blob(parts,{type:r.mimeType||mimeType});
        parts.length=0;
        void prepare(audio);
      };
      async function prepare(audio){
        if(session!==s)return;
        time.textContent='Preparing audio';
        // Retain only the in-memory clip for retry. A late decoder cannot
        // replace a newer preview, even within this same recording session.
        let active=true;
        const failed=()=>{
          if(session!==s||!active)return;
          active=false;
          clearTimeout(s.finalize);
          time.textContent='Cannot play this recording';
          const retry=control(row,'Retry playback',()=>{
            retry.remove();
            void prepare(audio);
          });
        };
        s.finalize=setTimeout(failed,10000);
        let buffer;
        try{
          buffer=await s.context.decodeAudioData(await audio.arrayBuffer());
        }catch{return failed();}
        if(session!==s||!active)return;
        try{
          if(buffer.duration<.25||buffer.duration>61)return idle('Record between 1 and 60 seconds');
          const canonical=await canonicalVoiceFromBuffer(
            buffer,
            globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext,
          );
          if(session!==s||!active)return;
          active=false;
          clearTimeout(s.finalize);
          const decoded=decodeCanonicalVoice(canonical);
          const preview=s.context.createBuffer(1,decoded.samples.length,decoded.sampleRate);
          preview.copyToChannel(decoded.samples,0);
          time.remove();
          voicePlayer(row,s.context,preview,s.controller.signal);
          // Retain this exact immutable Blob for the same-ID retry contract.
          const clip=new Blob([canonical],{type:PCM_TYPE});
          const submit=control(row,'Send voice message',async()=>{
            submit.disabled=true;labelControl(submit,'Sending');status.hidden=true;
            try{
              await send(clip,s.controller.signal);
              if(session===s)idle();
            }catch{
              if(session!==s)return;
              submit.disabled=false;labelControl(submit,'Retry send');
              status.hidden=false;status.textContent='Could not send. Retry or cancel.';
            }
          });
          const status=document.createElement('span');
          status.setAttribute('role','status');
          status.style.cssText='text-align:center;flex-basis:100%';
          status.hidden=true;row.append(status);
        }catch{if(session===s)idle('Cannot play this recording');}
      }
      const stop=control(row,'Stop',()=>{
        if(session!==s||s.stopped)return;
        if(r.state!=='recording')return idle('Recording interrupted');
        s.stopped=true;stop.remove();
        clearTimeout(s.limit);clearInterval(s.timer);
        s.stopMeter?.();s.stopMeter=null;
        time.textContent='Preparing audio';
        // Release the microphone immediately, even if the OS drops the final event.
        s.finalize=setTimeout(()=>{if(session===s)idle('Recording interrupted');},5000);
        try{r.stop();}catch{return idle('Recording interrupted');}
        stream.getTracks().forEach(t=>t.stop());
        releaseCapture(s);
      });
      r.start(1000);
      try{s.stopMeter=monitor(row,time,s.context,stream);}catch{/* Metering is optional. */}
      const start=performance.now();
      time.textContent='0:00';
      s.timer=setInterval(()=>{time.textContent=clock((performance.now()-start)/1000);},250);
      s.limit=setTimeout(()=>stop.click(),60000);
    }catch{if(session===s)idle('Microphone unavailable');}
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&session&&!session.stopped)idle();},{signal});
  window.addEventListener('pagehide',()=>idle(),{signal});
  signal.addEventListener('abort',()=>{clear();row.remove();},{once:true});
  idle();
  return row;
}
