// Keep clear actions on the original input and its existing search lifecycle.
export function bindSocialSearchClear(input,host,{signal,active=()=>true,onClear}={}){
  const doc=input.ownerDocument;
  const button=doc.createElement('button');
  button.type='button';
  button.className='social-search-clear';
  button.setAttribute('aria-label','Clear search');
  const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 20 20');
  svg.setAttribute('aria-hidden','true');
  const path=doc.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d','M6 6l8 8m0-8-8 8');
  svg.append(path);button.append(svg);host.append(button);
  const sync=()=>{button.hidden=!input.value||input.hidden||input.disabled||input.readOnly||!!signal?.aborted;};
  const opts=signal?{signal}:undefined;
  input.addEventListener('input',sync,opts);
  // Keep the current keyboard state on touch; keyboard activation restores input focus.
  const retainFocus=e=>{if(e.button===0)e.preventDefault();};
  button.addEventListener('pointerdown',retainFocus,opts);
  button.addEventListener('mousedown',retainFocus,opts);
  button.addEventListener('click',e=>{
    if(signal?.aborted||!active()||!input.isConnected||input.hidden||input.disabled||input.readOnly||!input.value)return;
    input.value='';
    if(e.detail===0&&doc.activeElement===button)input.focus({preventScroll:true});
    sync();
    if(onClear)onClear();
    else input.dispatchEvent(new Event('input',{bubbles:true}));
  },opts);
  signal?.addEventListener('abort',sync,{once:true});
  sync();
  return {sync};
}
