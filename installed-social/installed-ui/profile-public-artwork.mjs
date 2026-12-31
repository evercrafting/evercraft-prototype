// The bounded profile shelf borrows the existing exact-print resolver and
// renderer. No provider URLs, duplicated catalogue cache, guessed cards or
// speculative deck lookups. Commit a complete decoded one/two-print frame
// only while its exact authorized preview row is still current.
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const uid=value=>typeof value==='string'&&UUID.test(value)?value.toLowerCase():null;
const name=value=>typeof value==='string'&&value.trim()&&value.length<=256&&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);

export async function prepareProfileCommanderPresentation({refs,resolveCard,renderArtwork,frame,signal,isCurrent,onNames}={}){
  if(!signal||signal.aborted||typeof isCurrent!=='function'||typeof resolveCard!=='function'||
    !Array.isArray(refs)||refs.length<1||refs.length>2||
    refs.some(ref=>!uid(ref?.printingId)||!uid(ref?.oracleId)||!['nonfoil','foil','etched'].includes(ref?.finish))||
    new Set(refs.map(ref=>uid(ref.oracleId))).size!==refs.length)return false;
  const current=()=>{try{return !signal.aborted&&isCurrent()===true;}catch{return false;}};
  if(!current())return false;
  let records;
  try{records=await Promise.all(refs.map(ref=>resolveCard(ref.printingId,ref.oracleId,{signal})));}catch{return false;}
  if(!current()||records.some((record,i)=>!name(record?.name)||
    (record.printingId!==undefined&&uid(record.printingId)!==uid(refs[i].printingId))||
    (record.oracleId!==undefined&&uid(record.oracleId)!==uid(refs[i].oracleId))))return false;
  // The shared resolver validates the exact paper id/oracle pair even when
  // its minimal public return value contains just the verified card name.
  try{onNames?.(Object.freeze(records.map(record=>record.name)));}catch{return false;}
  if(!current())return false;
  if(typeof renderArtwork!=='function'||!frame?.isConnected)return true;
  const stage=frame.ownerDocument.createElement('span');
  stage.className='ec-profile-public-deck-art-content';
  stage.setAttribute('data-ec-profile-art-count',String(refs.length));
  stage.setAttribute('data-ec-profile-art-pending','');
  let ready=false;
  const remove=()=>stage.remove();
  signal.addEventListener('abort',remove,{once:true});
  try{
    // Attach a private staging slot: approved renderers can use real
    // geometry but a retired or slow renderer cannot touch the next row.
    frame.append(stage);
    await renderArtwork(stage,refs,{signal});
    if(!current()||!stage.isConnected)return false;
    const images=Array.from(stage.querySelectorAll('img'));
    if(images.length!==refs.length)return false;
    // At most six small exact artworks per confirmed profile. Decode the
    // complete pair before revealing either image; shared browse feeds keep
    // their own existing progressive artwork policy.
    await Promise.all(images.map(image=>{
      if(typeof image.decode==='function')return image.decode();
      if(image.complete&&image.naturalWidth>0)return Promise.resolve();
      return new Promise((resolve,reject)=>{
        const clean=()=>{image.removeEventListener('load',loaded);image.removeEventListener('error',failed);signal.removeEventListener('abort',failed);};
        const loaded=()=>{clean();image.naturalWidth>0?resolve():reject(Error('Artwork unavailable'));};
        const failed=()=>{clean();reject(Error('Artwork unavailable'));};
        image.addEventListener('load',loaded,{once:true});image.addEventListener('error',failed,{once:true});
        signal.addEventListener('abort',failed,{once:true});
        if(signal.aborted||image.complete)image.complete&&image.naturalWidth>0&&!signal.aborted?loaded():failed();
      });
    }));
    await Promise.all(images.map(image=>image.prepareArtworkCrop?.()).filter(Boolean));
    if(!current()||!stage.isConnected)return false;
    stage.removeAttribute('data-ec-profile-art-pending');ready=true;
    return true;
  }catch{return false;}
  finally{signal.removeEventListener('abort',remove);if(!ready)remove();}
}
