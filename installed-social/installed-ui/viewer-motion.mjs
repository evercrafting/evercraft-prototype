// Viewer geometry is relative to the untransformed, letterboxed image.
// A suspended touch may still generate a click after the app returns.
export function viewerMotion(viewer,image){
  let exit,suppress=false;
  viewer.addEventListener('pointerdown',e=>{if(e.isPrimary)suppress=false;},{capture:true});
  viewer.addEventListener('click',e=>{
    if(suppress&&e.detail&&(e.target===viewer||e.target===image))e.stopImmediatePropagation();
  },{capture:true});

  function reset(){
    exit=null;
    image.getAnimations().forEach(a=>a.cancel());
    image.style.transform='';
  }
  function frames(img){
    const thumb=img.getBoundingClientRect(),full=image.getBoundingClientRect();
    if(!thumb.width||!thumb.height||thumb.bottom<=0||thumb.top>=innerHeight)
      return [{opacity:0,transform:'scale(.96)'},{opacity:1,transform:'none'}];
    const x=thumb.left+thumb.width/2-full.left-full.width/2;
    const y=thumb.top+thumb.height/2-full.top-full.height/2;
    const aspect=img.naturalWidth/img.naturalHeight||thumb.width/thumb.height||1;
    const width=Math.min(full.width,full.height*aspect);
    const scale=Math.max(thumb.width/width,thumb.height*aspect/width);
    return [{transform:'translate('+x+'px,'+y+'px) scale('+scale+')'},{transform:'none'}];
  }
  function leave(origin){
    const current=getComputedStyle(image).transform;
    reset();
    const animation=exit=image.animate([{transform:current},frames(origin)[0]],
      {duration:165,easing:'ease-in',fill:'forwards'});
    animation.finished.catch(()=>{}).finally(()=>{
      // A revocation or a new opening invalidates the previous close.
      if(exit!==animation)return;
      exit=null;
      if(viewer.open)viewer.close();
      animation.cancel();
    });
  }
  return {reset,frames,leave,get leaving(){return !!exit;},consumeClick(){suppress=true;}};
}
