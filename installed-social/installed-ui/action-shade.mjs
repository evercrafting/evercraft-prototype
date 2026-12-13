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
    const h=menu.offsetHeight,w=menu.offsetWidth;
    // Limit the clear area to the visible portion of a tall message.
    const start=Math.max(pane.top,box.top),end=Math.min(pane.bottom,box.bottom);
    if(end<=start){menu.close();return;}
    Object.assign(opening.style,{left:box.left+'px',top:start+'px',width:box.width+'px',height:end-start+'px',
      borderRadius:getComputedStyle(source).borderRadius});
    const below=box.bottom+7+h<=bottom||box.top-7-h<top&&box.top-top<bottom-box.bottom;
    menu.style.top=Math.max(top,Math.min(bottom-h,below?box.bottom+7:box.top-h-7))+'px';
    menu.style.left=Math.max(left,Math.min(right-w,box.left+box.width/2>innerWidth/2?box.right-w:box.left))+'px';
    menu.style.transformOrigin=(box.left+box.width/2>innerWidth/2?'right ':'left ')+(below?'top':'bottom');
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
