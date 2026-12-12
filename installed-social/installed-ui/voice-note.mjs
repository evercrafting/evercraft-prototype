// Review module only. No installed entry point imports this until a protected
// transport is approved. Never persist microphone data in browser storage.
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
function control(root,label,click){
  const b=document.createElement('button');
  b.type='button';b.textContent=label;b.onclick=click;root.append(b);
  return b;
}
// A single audio graph handles recording preview, seek and playback. No blob
// URL, shared cache, network, or decoder dependency beyond the browser.
export function voicePlayer(root,context,buffer,signal){
  const wave=waveform(buffer);
  const track=document.createElement('input'),time=document.createElement('time');
  let source,playing=false,start=0,offset=0,frame,version=0;
  const play=control(root,'Play',()=>playing?pause():void begin());
  track.type='range';track.setAttribute('aria-label','Voice message position');
  track.min='0';track.max=String(buffer.duration);track.step='0.01';
  const bars=document.createElementNS('http://www.w3.org/2000/svg','svg');
  bars.setAttribute('viewBox','0 0 192 40');bars.setAttribute('aria-hidden','true');
  for(const [i,peak] of wave.entries()){
    const h=Math.max(3,peak*.38);
    const bar=document.createElementNS(bars.namespaceURI,'rect');
    for(const [name,val] of Object.entries({x:i*4,y:20-h/2,width:2.5,height:h,rx:1.25,fill:'currentColor'}))bar.setAttribute(name,val);
    bars.append(bar);
  }
  const scrub=document.createElement('div');
  scrub.style.cssText='position:relative;flex:1;min-width:72px';
  bars.style.cssText='display:block;width:100%;height:44px';
  track.style.cssText='position:absolute;inset:0;width:100%;height:100%;opacity:.01;margin:0';
  track.onfocus=()=>scrub.style.outline='2px solid currentColor';
  track.onblur=()=>scrub.style.outline='';
  scrub.append(bars,track);root.append(scrub,time);
  function position(){return source?Math.min(buffer.duration,context.currentTime-start):offset;}
  let last=-1;
  function draw(){
    const t=position(),passed=Math.floor(wave.length*t/buffer.duration);
    track.value=t;
    const elapsed=clock(Math.floor(t));
    if(track.getAttribute('aria-valuetext')!==elapsed)track.setAttribute('aria-valuetext',elapsed);
    if(passed!==last){
      for(let i=0;i<wave.length;i++)bars.children[i].style.opacity=i<passed?'1':'.52';
      last=passed;
    }
    const value=clock(Math.ceil(buffer.duration-t));
    if(time.textContent!==value)time.textContent=value;
    if(source)frame=requestAnimationFrame(draw);
  }
  function pause(reset=false){
    playing=false;version++;cancelAnimationFrame(frame);offset=reset?0:position();
    if(source){source.onended=null;try{source.stop();}catch{/* start failed */}source.disconnect();source=null;}
    play.textContent='Play';draw();
  }
  async function begin(){
    const v=++version;
    playing=true;play.textContent='Pause';
    try{
      await context.resume();
      if(v!==version||signal.aborted)return;
      if(offset>=buffer.duration)offset=0;
      source=context.createBufferSource();source.buffer=buffer;
      source.connect(context.destination);source.onended=()=>pause(true);
      start=context.currentTime-offset;source.start(0,offset);draw();
    }catch{if(v===version){pause();play.textContent='Retry playback';}}
  }
  track.oninput=()=>{
    // Several input events can arrive while resume() is still pending.
    const next=Number(track.value),resume=playing;
    pause();offset=next;draw();if(resume)void begin();
  };
  signal.addEventListener('abort',()=>{pause(true);play.remove();scrub.remove();time.remove();},{once:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();},{signal});
  draw();
}
export function mountVoice(root,{signal,send}){
  const mimeType=voiceFormat();
  if(signal.aborted||!mimeType||typeof send!=='function')return;
  const row=document.createElement('div');
  row.style.cssText='display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-variant-numeric:tabular-nums';
  root.append(row);
  let session;
  function clear(){
    const s=session;session=null;
    if(!s)return;
    clearTimeout(s.limit);clearInterval(s.timer);s.controller.abort();
    if(s.recorder?.state==='recording')s.recorder.stop();
    s.stream?.getTracks().forEach(t=>t.stop());
    if(s.context)void s.context.close().catch(()=>{});
    row.replaceChildren();
  }
  function idle(reason=''){
    clear();if(signal.aborted)return;
    row.replaceChildren();control(row,'Record voice message',record);
    if(reason){const status=document.createElement('span');status.setAttribute('role','status');status.textContent=reason;row.append(status);}
  }
  async function record(){
    const s=session={controller:new AbortController()};
    row.replaceChildren();control(row,'Cancel',()=>idle());
    const time=document.createElement('time');time.textContent='Waiting for microphone';row.append(time);
    try{
      s.context=new AudioContext();
      void s.context.resume().catch(()=>{});
      const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false});
      if(session!==s){stream.getTracks().forEach(t=>t.stop());return;}
      s.stream=stream;
      const r=s.recorder=new MediaRecorder(stream,{mimeType,audioBitsPerSecond:48000});
      const parts=[];let bytes=0;
      r.ondataavailable=e=>{
        if(session!==s)return;
        bytes+=e.data.size;
        if(bytes>maxBytes)return idle('Recording too large');
        parts.push(e.data);
      };
      r.onerror=()=>{if(session===s)idle('Recording interrupted');};
      r.onstop=async()=>{
        if(session!==s)return;
        stream.getTracks().forEach(t=>t.stop());clearTimeout(s.limit);clearInterval(s.timer);
        if(!s.stopped)return idle('Recording interrupted');
        time.textContent='Preparing audio';
        try{
          const audio=new Blob(parts,{type:r.mimeType||mimeType});
          const buffer=await s.context.decodeAudioData(await audio.arrayBuffer());
          if(session!==s)return;
          if(buffer.duration<.25||buffer.duration>61)return idle('Record between 1 and 60 seconds');
          time.remove();
          voicePlayer(row,s.context,buffer,s.controller.signal);
          const submit=control(row,'Send voice message',async()=>{
            submit.disabled=true;
            try{
              await send(audio,s.controller.signal);
              if(session===s)idle();
            }catch{if(session===s){submit.disabled=false;submit.textContent='Retry send';}}
          });
        }catch{if(session===s)idle('Cannot play this recording');}
      };
      const stop=control(row,'Stop',()=>{
        if(r.state!=='recording')return;
        s.stopped=true;stop.remove();r.stop();stream.getTracks().forEach(t=>t.stop());
      });
      r.start(1000);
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
}
