
const DB = 'evercraft-dm-wallpaper-v1';
const STORE = 'wallpapers';
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const dmWallpaperLimits = Object.freeze({ input: 12*1024*1024, pixels: 25*1024*1024, edge:1280, output:768*1024, perAccount:12 });
const check = signal => { if(signal?.aborted) throw new DOMException('Conversation closed','AbortError'); };
export function dmWallpaperScope(ownerId,peerId){
  if(typeof ownerId!=='string'||typeof peerId!=='string'||!UUID.test(ownerId)||!UUID.test(peerId))throw new TypeError('Verified account and conversation required.');
  const owner=ownerId.toLowerCase(),peer=peerId.toLowerCase();
  return {owner,key:owner+':'+peer};
}

function dimensions(bytes){
  const b=new Uint8Array(bytes), d=new DataView(bytes);
  const is=(offset,...numbers)=>numbers.every((n,i)=>b[offset+i]===n);
  const four=(offset,word)=>is(offset,...[...word].map(x=>x.charCodeAt(0)));
  if(b.length>=24&&is(0,137,80,78,71,13,10,26,10)&&four(12,'IHDR'))return [d.getUint32(16),d.getUint32(20)];
  if(b.length>=10&&(four(0,'GIF87a')||four(0,'GIF89a')))return [d.getUint16(6,true),d.getUint16(8,true)];
  if(b.length>=30&&four(0,'RIFF')&&four(8,'WEBP')){
    if(four(12,'VP8X')){
      const size=o=>1+b[o]+b[o+1]*256+b[o+2]*65536;
      return [size(24),size(27)];
    }
    if(four(12,'VP8L')&&b[20]===47){
      const n=d.getUint32(21,true);
      return [1+(n&16383),1+((n>>>14)&16383)];
    }
    if(four(12,'VP8 ')&&is(23,157,1,42))return [d.getUint16(26,true)&16383,d.getUint16(28,true)&16383];
  }
  if(is(0,255,216)){
    for(let i=2;i+4<=b.length;){
      if(b[i++]!==255)break;
      while(b[i]===255)i++;
      const m=b[i++];
      if(m===218||m===217||i+2>b.length)break;
      const len=d.getUint16(i);
      if(len<2||i+len>b.length)break;
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(m)&&len>=8)
        return [d.getUint16(i+5),d.getUint16(i+3)];
      i+=len;
    }
  }
  return null;
}

export async function normalizeDmWallpaper(file,{signal,env=globalThis,maxOutputBytes=dmWallpaperLimits.output,maxOutputPixels}={}){
  check(signal);
  if(!Number.isSafeInteger(maxOutputBytes)||maxOutputBytes<1||maxOutputBytes>dmWallpaperLimits.output)throw new TypeError('Invalid photo size limit.');
  if(maxOutputPixels!==undefined&&(!Number.isSafeInteger(maxOutputPixels)||maxOutputPixels<1||maxOutputPixels>dmWallpaperLimits.pixels))throw new TypeError('Invalid photo pixel limit.');
  if(!file||!Number.isSafeInteger(file.size)||file.size<8||file.size>dmWallpaperLimits.input)throw new TypeError('Choose a photo under 12 MB.');
  const bytes=await file.arrayBuffer();
  check(signal);
  const size=dimensions(bytes);
  if(!size)throw new TypeError('Choose a JPEG, PNG, WebP, or GIF photo.');
  if(size.some(n=>n<1)||size[0]*size[1]>dmWallpaperLimits.pixels)throw new TypeError('This photo is too large.');
  const source=env.URL.createObjectURL(file);
  const image=new env.Image();
  try{
    await new Promise((resolve,reject)=>{
      const done=(fn,arg)=>{image.onload=image.onerror=null;signal?.removeEventListener('abort',stop);fn(arg);};
      const stop=()=>done(reject,new DOMException('Conversation closed','AbortError'));
      image.onload=()=>done(resolve);
      image.onerror=()=>done(reject,new TypeError('This photo could not be read.'));
      signal?.addEventListener('abort',stop,{once:true});
      image.src=source;
    });
    check(signal);
    const w=image.naturalWidth,h=image.naturalHeight;
    if(w<1||h<1||w*h>dmWallpaperLimits.pixels)throw new TypeError('This photo is too large.');
    const factor=Math.min(1,dmWallpaperLimits.edge/Math.max(w,h),
      maxOutputPixels===undefined?1:Math.sqrt(maxOutputPixels/(w*h)));
    const round=maxOutputPixels===undefined?Math.round:Math.floor;
    const canvas=env.document.createElement('canvas');
    try{
      // Only shared uploads use the smaller second pass; local photos stay unchanged.
      for(const scale of maxOutputPixels===undefined?[1]:[1,.5]){
        canvas.width=Math.max(1,round(w*factor*scale));
        canvas.height=Math.max(1,round(h*factor*scale));
        if(maxOutputPixels!==undefined&&canvas.width*canvas.height>maxOutputPixels)continue;
        const ctx=canvas.getContext('2d',{alpha:false});
        if(!ctx)throw new Error('Unable to prepare this photo.');
        ctx.fillStyle='#151a20';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(image,0,0,canvas.width,canvas.height);
        for(const quality of [.8,.64,.48]){
          const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
          check(signal);
          if(blob?.type==='image/jpeg'&&blob.size>0&&blob.size<=maxOutputBytes)return blob;
        }
      }
      throw new Error('This photo could not be saved. Try a smaller one.');
    }finally{canvas.width=0;canvas.height=0;}
  }finally{ image.removeAttribute('src');env.URL.revokeObjectURL(source); }
}

async function withStore(env,mode,operation,signal){
  check(signal);
  if(!env.indexedDB)throw new Error('Device photo storage is unavailable.');
  const db=await new Promise((resolve,reject)=>{
    const open=env.indexedDB.open(DB,1);
    open.onupgradeneeded=()=>{
      if(!open.result.objectStoreNames.contains(STORE)){
        const store=open.result.createObjectStore(STORE,{keyPath:'key'});
        store.createIndex('owner','owner');
      }
    };
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>resolve(open.result);
  });
  try{
    check(signal);
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,mode);
      let value;
      const set=next=>{value=next;};
      const stop=()=>{try{tx.abort();}catch{}};
      tx.oncomplete=()=>{signal?.removeEventListener('abort',stop);resolve(value);};
      tx.onabort=tx.onerror=()=>{signal?.removeEventListener('abort',stop);reject(tx.error||new DOMException('Photo storage canceled','AbortError'));};
      signal?.addEventListener('abort',stop,{once:true});
      try{operation(tx.objectStore(STORE),set);}catch(error){stop();reject(error);}
    });
  }finally{db.close();}
}

export function mountDmWallpaper(container,{ownerId,peerId,signal,env=globalThis}={}){
  const scope=dmWallpaperScope(ownerId,peerId);
  const lifetime=new AbortController();
  const active=lifetime.signal;
  let displayed, queue=Promise.resolve();
  const apply=blob=>{
    check(active);
    const previous=displayed;
    displayed=blob?env.URL.createObjectURL(blob):undefined;
    if(displayed)container.style.setProperty('--dm-wallpaper','url("'+displayed+'")');
    else if(previous&&container.style.getPropertyValue('--dm-wallpaper')==='url("'+previous+'")')container.style.removeProperty('--dm-wallpaper');
    if(previous)env.URL.revokeObjectURL(previous);
    return Boolean(displayed);
  };
  const close=()=>{
    lifetime.abort();
    if(displayed){
      if(container.style.getPropertyValue('--dm-wallpaper')==='url("'+displayed+'")')container.style.removeProperty('--dm-wallpaper');
      env.URL.revokeObjectURL(displayed);displayed=undefined;
    }
    signal?.removeEventListener('abort',close);
  };
  if(signal?.aborted)close();
  else signal?.addEventListener('abort',close,{once:true});
  const serial=fn=>{
    const next=queue.then(()=>{check(active);return fn();});
    queue=next.catch(()=>{});
    return next;
  };
  const ready=serial(async()=>{
    const record=await withStore(env,'readonly',(store,set)=>{
      const get=store.get(scope.key);get.onsuccess=()=>set(get.result);
    },active);
    return apply(record?.owner===scope.owner&&record.blob?.type==='image/jpeg'&&record.blob.size<=dmWallpaperLimits.output?record.blob:null);
  });
  return {
    ready,
    choose:file=>serial(async()=>{
      if(!file)return Boolean(displayed);
      const blob=await normalizeDmWallpaper(file,{signal:active,env});
      await withStore(env,'readwrite',store=>{
        // Key and full account bucket are owned by the same transaction.
        const read=store.index('owner').getAll(scope.owner);
        read.onsuccess=()=>{
          const others=read.result.filter(x=>x.key!==scope.key).sort((a,b)=>(b.updated||0)-(a.updated||0));
          for(const old of others.slice(dmWallpaperLimits.perAccount-1))store.delete(old.key);
          store.put({...scope,blob,updated:Date.now()});
        };
      },active);
      return apply(blob);
    }),
    clear:()=>serial(async()=>{
      await withStore(env,'readwrite',store=>{store.delete(scope.key);},active);
      return apply(null);
    }),
    close
  };
}

