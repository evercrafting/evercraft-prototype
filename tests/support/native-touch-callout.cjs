const assert=require("node:assert/strict");

// Test the actual mounted element and delegated DOM policy. Synthetic
// contextmenu does not claim to render the physical OS's context sheet.
async function assertNativeTouchCallout(locator, blocked, label,{mouseNative=true,checkSelection=true}={}){
  await locator.waitFor({state:"attached"});
  const result=await locator.evaluate(el=>{
    const style=getComputedStyle(el);
    const context=pointerType=>!el.dispatchEvent(new PointerEvent("contextmenu",{
      bubbles:true,cancelable:true,composed:true,pointerType,button:pointerType==="mouse"?2:0
    }));
    const hash=location.hash,touch=context("touch"),mouse=context("mouse");
    const route=el.closest('a[href^="#/"]:not([download],[target],[data-ec-native-callout])');
    const nativeDrag=!el.dispatchEvent(new Event("dragstart",{bubbles:true,cancelable:true}));
    const selectionStart=!el.dispatchEvent(new Event("selectstart",{bubbles:true,cancelable:true}));
    const root=document.documentElement,prior=root.getAttribute("data-ec-input-pointer");
    root.setAttribute("data-ec-input-pointer","touch");
    const legacyMenu=!el.dispatchEvent(new Event("contextmenu",{bubbles:true,cancelable:true}));
    if(prior===null)root.removeAttribute("data-ec-input-pointer");else root.setAttribute("data-ec-input-pointer",prior);
    return {route:!!route,draggable:route?.draggable,dragAttr:route?.getAttribute("draggable"),
      nativeDrag,selectionStart,legacyMenu,dragCSS:style.getPropertyValue("-webkit-user-drag"),
      supportsDrag:CSS.supports("-webkit-user-drag","none"),coarse:matchMedia("(any-pointer: coarse)").matches,
      selection:style.getPropertyValue("user-select")||style.getPropertyValue("-webkit-user-select"),
      supportsCallout:CSS.supports("-webkit-touch-callout","none"),
      callout:style.getPropertyValue("-webkit-touch-callout").trim(),
      touch,mouse,hash,after:location.hash};
  });
  assert(result.coarse,label+" uses a touch profile "+JSON.stringify(result));
  assert.equal(result.touch,blocked,label+" touch contextmenu default "+JSON.stringify(result));
  if(mouseNative)assert.equal(result.mouse,false,label+" mouse contextmenu remains native");
  if(checkSelection)assert.equal(result.selection==="none",blocked,label+" selection policy "+JSON.stringify(result));
  if(result.supportsCallout)assert.equal(result.callout==="none",blocked,label+" WebKit native callout property "+JSON.stringify(result));
  if(result.route&&blocked){
    assert.equal(result.dragAttr,"false",label+" actual href has native drag disabled");
    assert.equal(result.draggable,false,label+" native link drag property");
    assert(result.nativeDrag&&result.selectionStart&&result.legacyMenu,label+" Safari link lift defaults blocked "+JSON.stringify(result));
    if(result.supportsDrag)assert.equal(result.dragCSS,"none",label+" native link/descendant drag CSS");
  }else if(!blocked){
    assert(!result.nativeDrag&&!result.selectionStart&&!result.legacyMenu,label+" native source/text operations untouched "+JSON.stringify(result));
  }
  assert.equal(result.hash,result.after,label+" hold does not navigate");
  return result;
}

async function assertTouchRouteAdmission(page){
  const result=await page.evaluate(async()=>{
    const link=document.createElement("a");link.href="#/decks";link.textContent="Fixture";
    const excluded=document.createElement("a");excluded.href="#/decks";excluded.dataset.ecNativeCallout="";
    document.getElementById("app").append(link,excluded);
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    await frame();
    const first={drag:link.draggable,attr:link.getAttribute("draggable"),href:link.getAttribute("href"),excluded:excluded.getAttribute("draggable")};
    link.href="https://example.invalid/";
    await frame();
    const restored=link.getAttribute("draggable");
    link.remove();excluded.remove();
    return {first,restored};
  });
  assert.deepEqual(result,{first:{drag:false,attr:"false",href:"#/decks",excluded:null},restored:null});
}

// Inspect the real delegated animation without waiting for navigation or
// dispatching a fake click. The actual tap route is asserted independently.
async function assertSharedTapFeedback(locator,faceSelector=null,{excluded=false,children=[]}={}){
  await locator.waitFor({state:"attached"});
  const result=await locator.evaluate(async(el,{faceSelector,excluded,children})=>{
    const face=faceSelector?el.closest(faceSelector):el;
    const descendants=children.map(selector=>face.querySelector(selector));
    const style=()=>{const s=getComputedStyle(face);return [s.scale,s.opacity,s.transform]};
    const rest=style();
    const widths=()=>[face,...descendants].map(el=>el.getBoundingClientRect().width);
    const baseline=widths();
    const send=(type,x)=>el.dispatchEvent(new PointerEvent(type,{
      bubbles:true,cancelable:true,composed:true,isPrimary:true,pointerType:"touch",pointerId:812,button:0,clientX:x,clientY:100
    }));
    const current=()=>face.getAnimations().find(a=>a.id==="evercraft-shared-tap-feedback");
    const accepted=send("pointerdown",100),animation=current();
    if(excluded){send("pointercancel",100);return {accepted,absent:!animation}}
    if(!animation)return {accepted,missing:true,reduce:matchMedia("(prefers-reduced-motion: reduce)").matches,
      control:el.outerHTML.slice(0,260),face:face.outerHTML.slice(0,220),hidden:document.hidden,inert:!!el.closest("[inert]"),
      faceVisible:face.getClientRects().length>0,animationAPI:typeof face.animate,
      other:face.getAnimations().map(a=>({id:a.id,state:a.playState}))};
    const frames=animation.effect.getKeyframes(),timing=animation.effect.getTiming(),hash=location.hash;
    animation.currentTime=80;
    const pressed=widths(),complete=pressed.every((w,i)=>baseline[i]>0&&Math.abs(w/baseline[i]-.97)<.012);
    const childOnly=descendants.some(el=>el.getAnimations().some(a=>a.id==="evercraft-shared-tap-feedback"));
    const moved=send("pointermove",120);
    const canceled=animation.playState==="idle"&&!current();
    // An immediate repeat starts a fresh effect and releases without blocking
    // click. Confirm a real pointer-cancel removes it before the route test.
    const repeat=send("pointerdown",100),next=current(),up=send("pointerup",100);
    if(next){await next.finished.catch(()=>{});}
    const settled=!current()&&next?.playState==="idle";
    const restored=style().every((value,i)=>value===rest[i])&&widths().every((w,i)=>Math.abs(w-baseline[i])<1);
    // An interrupted physical contact must release its compositor effect.
    send("pointerdown",100);const interrupted=current();if(interrupted)interrupted.currentTime=80;
    send("pointercancel",100);
    const interruptionRestored=!!interrupted&&!current()&&interrupted.playState==="idle"&&style().every((value,i)=>value===rest[i]);
    return {accepted,complete,childOnly,restored,interruptionRestored,frames:frames.map(f=>[parseFloat(f.scale),parseFloat(f.opacity)]),duration:timing.duration,moved,canceled,repeat,up,restarted:!!next,settled,hash,after:location.hash};
  },{faceSelector,excluded,children});
  if(excluded){assert.deepEqual(result,{accepted:true,absent:true});return;}
  assert(result.accepted&&result.moved&&result.repeat&&result.up&&result.restarted&&result.canceled&&result.settled&&result.complete&&!result.childOnly&&result.restored&&result.interruptionRestored&&result.hash===result.after,JSON.stringify(result));
  assert.equal(result.duration,230);
  assert.deepEqual(result.frames,[[1,1],[.97,.96],[1,1]]);
}
async function assertSharedTapRestored(locator){
  await locator.waitFor();
  const result=await locator.evaluate(el=>{const s=getComputedStyle(el);return {
    scale:s.scale,opacity:s.opacity,transform:s.transform,
    owned:el.getAnimations({subtree:true}).some(a=>a.id==="evercraft-shared-tap-feedback")
  }});
  assert(!result.owned&&["none","1"].includes(result.scale)&&result.opacity==="1"&&result.transform==="none",JSON.stringify(result));
}
module.exports={assertNativeTouchCallout,assertTouchRouteAdmission,assertSharedTapFeedback,assertSharedTapRestored};
