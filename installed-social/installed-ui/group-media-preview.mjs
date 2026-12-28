/* Default-off, memory-only group photo/GIF preview. The caller must provide
   authorized metadata and a thread/account lifetime. Dispose immediately when
   metadata/membership is withdrawn or the timeline entry is removed. */
import {verifiedGroupMediaMetadata} from './group-media-transport.mjs';

export function mountGroupMediaPreview(root,{enabled=false,group,metadata,transport,signal,env=root?.ownerDocument?.defaultView}={}){
  if(enabled!==true||!signal||signal.aborted)return null;
  const item=verifiedGroupMediaMetadata(group,metadata);
  if(!transport||typeof transport.read!=='function'||typeof transport.readThumb!=='function')
    throw TypeError('Verified group media transport required.');
  const doc=root.ownerDocument;
  const wrap=doc.createElement('div');
  wrap.className='social-dm-media group-media-preview';
  wrap.style.aspectRatio=item.width+' / '+item.height;
  wrap.style.width='min(68vw,18rem,'+(20*item.width/item.height)+'rem)';
  if(item.type==='image/gif')wrap.dataset.kind='gif';
  const motion=env.matchMedia('(prefers-reduced-motion: reduce)');
  let current,run=null,closed=false,url=null,generation=0;
  const allocated=new Set();

  function free(value){
    if(allocated.delete(value))env.URL.revokeObjectURL(value);
  }
  function clear(){
    wrap.replaceChildren();
    for(const value of allocated)free(value);
    url=null;delete wrap.dataset.still;
  }
  function label(message,retry){
    const el=doc.createElement(retry?'button':'span');
    el.className='social-dm-media-label';el.textContent=message;
    if(retry){el.type='button';el.addEventListener('click',load,{once:true,signal:run.signal});}
    else el.setAttribute('role','status');
    wrap.append(el);
  }
  // Decode away from the layout before swapping the visible image, retaining
  // the thumbnail until the full frame is ready. No URL outlives its view.
  async function paint(blob,state,canPaint,beforeCommit=()=>{}){
    if(!canPaint())return false;
    const next=env.URL.createObjectURL(blob);allocated.add(next);
    try{
      const img=doc.createElement('img');
      img.className='social-dm-image';img.alt='Group message attachment';
      img.decoding='async';img.draggable=false;img.src=next;
      await img.decode();
      if(!canPaint()){free(next);return false;}
      beforeCommit();const old=url;wrap.replaceChildren(img);url=next;
      free(old);wrap.dataset.state=state;return true;
    }catch(error){free(next);throw error;}
  }
  function dispose(){
    if(closed)return;closed=true;generation++;run?.abort();clear();wrap.remove();
    motion.removeEventListener('change',load);signal.removeEventListener('abort',dispose);
  }
  function load(){
    if(closed||signal.aborted)return;
    run?.abort();run=new AbortController();
    const version=++generation,at=run.signal;
    const live=()=>!closed&&!at.aborted&&!signal.aborted&&version===generation&&wrap.isConnected;
    clear();wrap.dataset.state='loading';
    const reduce=motion.matches;
    let full=false,failed=false;
    // Independent authorization for both. A denied full response removes any
    // painted thumbnail as well as pending decodes.
    const thumbnail=Promise.resolve().then(()=>transport.readThumb(group,item,{signal:at}));
    const media=Promise.resolve().then(()=>transport.read(group,item,{signal:at,reducedMotion:reduce}));
    const preview=thumbnail.then(async blob=>{
      if(await paint(blob,'preview',()=>live()&&!full&&!failed)&&reduce&&item.type==='image/gif')
        wrap.dataset.still='true';
    }).catch(()=>{});
    current=media.then(async result=>{
      if(!live())return;
      if(result.blob){
        await paint(result.blob,'ready',()=>live()&&!failed,()=>{full=true;});
      }else if(reduce&&item.type==='image/gif'){
        wrap.dataset.still='true';wrap.dataset.state=url?'preview':'ready';
        if(!url&&!wrap.firstChild)label('GIF',false);
        await preview;
      }else throw Error('Invalid attachment response.');
    }).catch(error=>{
      if(!live())return;
      failed=true;clear();
      const denied=[401,403,404].includes(error?.status);
      wrap.dataset.state=denied?'gone':'failed';
      if(denied){run.abort();label('This attachment is unavailable.',false);}
      else label('Couldn’t load. Tap to retry.',true);
    });
  }
  signal.addEventListener('abort',dispose,{once:true});
  motion.addEventListener('change',load);
  root.append(wrap);load();
  return Object.freeze({element:wrap,dispose,settled:()=>current});
}
