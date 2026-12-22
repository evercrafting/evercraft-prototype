// Device-only profile artwork, isolated from the guest library and from
// other verified accounts. No credentials, server writes or guest adoption.
const same=(a,b)=>!!a&&!!b&&a.subject===b.subject&&a.generation===b.generation;
const validScope=s=>!!s&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s.subject)&&Number.isSafeInteger(s.generation);
const image=v=>typeof v==='string'&&v.length<=6000000&&/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(v);
const gif=v=>typeof v==='string'&&/^[a-zA-Z0-9]{1,100}$/.test(v);
export function deviceProfileMedia(profile){
  const out={};
  for(const key of ['avatar','banner']){
    for(const field of [key,key+'Poster'])if(image(profile?.[field]))out[field]=profile[field];
    const id=profile?.[key+'GiphyId'];if(gif(id))out[key+'GiphyId']=id;
  }
  const c=profile?.bannerCrop;
  if(c&&Number.isFinite(c.x)&&Number.isFinite(c.y)&&Number.isFinite(c.zoom)&&c.x>=0&&c.x<=100&&c.y>=0&&c.y<=100&&c.zoom>=1&&c.zoom<=2.5)
    out.bannerCrop={x:c.x,y:c.y,zoom:c.zoom};
  return out;
}
export function createDeviceProfileMedia({indexedDB,currentScope}){
  let closed=false,dbPromise;
  const capture=()=>{
    const s=currentScope();
    if(closed||!validScope(s))throw Error('Verified profile media unavailable');
    return {...s};
  };
  const current=s=>!closed&&same(s,currentScope());
  function open(){
    if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
      const req=indexedDB.open('evercraft-account-profile-media-v1',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('media',{keyPath:'subject'});
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{if(closed){req.result.close();reject(Error('Profile media closed'));}else resolve(req.result);};
    });
    return dbPromise;
  }
  async function transact(expected,desired){
    const s=capture(),db=await open();
    if(!current(s))throw Error('Account changed');
    const write=desired!==undefined;
    const row=await new Promise((resolve,reject)=>{
      const tx=db.transaction('media',write?'readwrite':'readonly'),store=tx.objectStore('media'),get=store.get(s.subject);
      let value, failure;
      tx.oncomplete=()=>resolve(value);
      tx.onabort=tx.onerror=()=>reject(failure||tx.error||Error('Profile media unavailable'));
      get.onsuccess=()=>{
        if(!current(s)){failure=Error('Account changed');tx.abort();return;}
        const old=deviceProfileMedia(get.result?.media);
        if(write){
          if(JSON.stringify(old)!==JSON.stringify(deviceProfileMedia(expected))){failure=Error('Profile media changed elsewhere');tx.abort();return;}
          value=deviceProfileMedia(desired);store.put({subject:s.subject,media:value});
        }else value=old;
      };
    });
    if(!current(s))throw Error('Account changed');
    return row;
  }
  return {read:()=>transact(),save:(expected,desired)=>transact(expected,desired),close(){closed=true;dbPromise?.then(db=>db.close(),()=>{});}};
}
