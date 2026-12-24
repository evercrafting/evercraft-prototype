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
    return {coarse:matchMedia("(any-pointer: coarse)").matches,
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
  assert.equal(result.hash,result.after,label+" hold does not navigate");
  return result;
}
module.exports={assertNativeTouchCallout};
