// Only the isolated release-date viewer test installs this advancing wall
// clock before its first document. Native fetch, timers and performance.now
// stay real. A frozen Date.now accumulates the provider scheduler's slots;
// moving a mock wall clock backwards can leave those slots weeks ahead.
function installViewerReleaseClock(initialMs){
  if(!Number.isFinite(initialMs))throw new TypeError("Invalid viewer release clock");
  const NativeDate=window.Date;
  const monotonic=window.performance.now.bind(window.performance);
  let anchor=monotonic(),epoch=initialMs;
  const now=()=>Math.floor(epoch+monotonic()-anchor);
  const date=new Proxy(NativeDate,{
    apply(){return new NativeDate(now()).toString()},
    construct(target,args,newTarget){return Reflect.construct(target,args.length?args:[now()],newTarget)},
    get(target,key,receiver){return key==="now"?now:Reflect.get(target,key,receiver)},
  });
  Object.defineProperty(window,"Date",{value:date,writable:true,configurable:true});
  Object.defineProperty(window,"__ecViewerReleaseClock",{value:Object.freeze({
    advanceTo(ms){
      if(!Number.isFinite(ms)||ms<now())throw new RangeError("Viewer release clock may only advance");
      epoch=ms;anchor=monotonic();
      return now();
    }
  })});
}
module.exports={installViewerReleaseClock};
