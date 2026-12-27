// Keep one dimming surface per conversation. Never copy private message
// content into the overlay or transition every other row in the history.
export function placeActions(menu,scroll){
  const controller=new AbortController(),{signal}=controller;
  const shade=document.createElement('div');
  shade.className='chat-action-shade';
  shade.setAttribute('aria-hidden','true');
  const opening=document.createElement('div');
  shade.append(opening);
  menu.before(shade);
  let source,frame;
  function position(){
    if(!menu.open||!source)return;
    if(!source.isConnected){menu.close();return;}
    const box=source.getBoundingClientRect(),pane=scroll.getBoundingClientRect();
    const v=window.visualViewport;
    const top=(v?.offsetTop||0)+12,left=(v?.offsetLeft||0)+12;
    const bottom=top+(v?.height||innerHeight)-24,right=left+(v?.width||innerWidth)-24;
    // Layout viewport units don't shrink with pinch zoom or the iOS keyboard.
    // Constrain before measuring so wrapping and scrolling inform placement.
    const maxWidth=Math.max(1,right-left)+'px',maxHeight=Math.max(1,bottom-top)+'px';
    if(menu.style.maxWidth!==maxWidth)menu.style.maxWidth=maxWidth;
    if(menu.style.maxHeight!==maxHeight)menu.style.maxHeight=maxHeight;
    const h=menu.offsetHeight,w=menu.offsetWidth;
    const alignRight=box.left+box.width/2>(left+right)/2;
    // Limit the clear area to the visible portion of a tall message.
    const start=Math.max(pane.top,box.top),end=Math.min(pane.bottom,box.bottom);
    if(end<=start){menu.close();return;}
    Object.assign(opening.style,{left:box.left+'px',top:start+'px',width:box.width+'px',height:end-start+'px',
      borderRadius:getComputedStyle(source).borderRadius});
    const below=box.bottom+7+h<=bottom||box.top-7-h<top&&box.top-top<bottom-box.bottom;
    const menuTop=Math.max(top,Math.min(bottom-h,below?box.bottom+7:box.top-h-7));
    const menuLeft=Math.max(left,Math.min(right-w,alignRight?box.right-w:box.left));
    menu.style.top=menuTop+'px';menu.style.left=menuLeft+'px';
    menu.style.transformOrigin='0 0';
    // Same source-to-panel expansion as the Library picker. Keep the actual
    // dialog and its native focus/close ownership; only the visual pose moves.
    menu.style.setProperty('--ec-popup-anchor-transform',
      'translate3d('+(box.left-menuLeft)+'px,'+(start-menuTop)+'px,0) scale('+
      Math.max(.01,box.width/Math.max(1,w))+','+Math.max(.01,(end-start)/Math.max(1,h))+')');
  }
  function schedule(){
    if(menu.open&&!frame)frame=requestAnimationFrame(()=>{frame=0;position();});
  }
  const observer=new ResizeObserver(schedule);
  function clear(){
    cancelAnimationFrame(frame);frame=0;
    observer.disconnect();source=null;
  }
  menu.addEventListener('close',()=>{if(!menu.open)clear();},{signal});
  for(const target of [scroll,window.visualViewport])target?.addEventListener('scroll',schedule,{signal,passive:true});
  window.visualViewport?.addEventListener('resize',schedule,{signal});
  signal.addEventListener('abort',()=>{clear();shade.remove();},{once:true});
  function show(button){
    clear();
    source=button;
    menu.showModal();
    position();
    for(const node of [source,scroll,menu])observer.observe(node);
  }
  return {show,schedule,dispose:()=>controller.abort()};
}
