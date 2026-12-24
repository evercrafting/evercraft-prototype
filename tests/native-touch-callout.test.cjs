const assert=require("node:assert/strict");
const {test}=require("node:test");
const fs=require("node:fs");
const vm=require("node:vm");
const app=fs.readFileSync("app.js","utf8");
const css=fs.readFileSync("styles.css","utf8");
const fragment=app.slice(app.indexOf("const touchCalloutSurface="),app.indexOf('document.addEventListener("contextmenu",suppressOrdinaryTouchCallout);')+'document.addEventListener("contextmenu",suppressOrdinaryTouchCallout);'.length);
assert(fragment.startsWith("const touchCalloutSurface=")&&fragment.endsWith("suppressOrdinaryTouchCallout);"));
function run({pointerType="touch",sourceCapabilities,defaultPrevented=false,cancelable=true,surface=true,native=false,mounted=true}={}){
  const body={}, listeners=[];
  const document={body,getElementById:()=>mounted?{parentElement:body}:null,
    addEventListener:(type,handler)=>listeners.push({type,handler})};
  vm.runInNewContext(fragment,{document});
  assert.deepEqual(listeners.map(l=>l.type),["contextmenu"],"only the default context event is registered");
  const target={closest(selector){return selector.startsWith("input,")?native?target:null:surface?target:null;}};
  const event={pointerType,sourceCapabilities,defaultPrevented,cancelable,target,
    preventDefault(){this.defaultPrevented=true;this.preventCount=(this.preventCount||0)+1},
    stopPropagation(){assert.fail("other component handlers must still receive the event")},
    stopImmediatePropagation(){assert.fail("other component handlers must still receive the event")}};
  listeners[0].handler(event);
  return event.preventCount||0;
}
test("only a cancelable touch-originated default on a mounted app tap surface is prevented",()=>{
  assert.equal(run(),1);
  assert.equal(run({pointerType:"",sourceCapabilities:{firesTouchEvents:true}}),1);
  for(const options of [{pointerType:"mouse"},{pointerType:"pen"},{pointerType:""},{defaultPrevented:true},{cancelable:false},{surface:false},{native:true},{mounted:false}])
    assert.equal(run(options),0,JSON.stringify(options));
});
test("touch callout paint is coarse-pointer scoped, covers internal routes and art, and leaves native text/external escape hatches",()=>{
  const start=css.indexOf("/* Installed-shell touch affordances");
  assert(start>=0);
  const block=css.slice(start,css.indexOf(".upgrade-filter-note",start));
  for(const token of ["@media (any-pointer:coarse)","body:has(> #app)",'a[href^="#/"]',"button","summary",'[role="tab"]',"img","input,textarea,select","[contenteditable]",'a[href]:not([href^="#/"])',"[data-ec-native-callout]","-webkit-touch-callout:none","-webkit-user-select:none","-webkit-user-drag:none"])
    assert(block.includes(token),"missing contract: "+token);
  assert(!/touch-action:|pointer-events:|animation:|transition:/.test(block),"do not change gesture, hit testing or motion");
  assert(!/stop(?:Immediate)?Propagation\(|addEventListener\("(?:click|pointer|touch)/.test(fragment),"leave every activation and component hold owner untouched");
});
