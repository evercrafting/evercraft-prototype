'use strict';
// Test-only candidate for modern native nested scrolling; not runtime code.
// Keep visible artwork handling independent. A speculative image never sets
// eager/high priority, replaces a source, or initiates unresolved srcset work.
function createBoundedArtworkLookahead({Observer,requestIdle,cancelIdle,warm,isPaused=()=>false,maxPending=6,maxWarm=6}){
  if(typeof Observer!=='function'||!('scrollMargin' in Observer.prototype)||
     typeof requestIdle!=='function'||typeof cancelIdle!=='function')return null;
  const targets=new Set(),queue=new Set();
  let idle=null,disposed=false,warmed=0;
  const source=image=>image.isConnected&&image.loading==='lazy'&&!(image.complete&&image.naturalWidth)&&
    (image.currentSrc||(!image.getAttribute('srcset')&&image.getAttribute('src')));
  const schedule=()=>{
    if(disposed||warmed>=maxWarm||idle!==null||!queue.size||isPaused())return;
    idle=requestIdle(deadline=>{
      idle=null;
      // No deadline forcing a speculative decode into an input frame.
      if(disposed||isPaused()||deadline.timeRemaining()<4)return;
      const image=queue.values().next().value;
      if(!image)return;
      queue.delete(image);
      const url=targets.has(image)&&source(image);
      if(url){warmed++;warm(url)} // Existing bounded LOW-priority loader only.
      retire(image);
      if(warmed>=maxWarm){observer.disconnect();targets.clear();queue.clear();return}
      schedule();
    });
  };
  function retire(image){
    queue.delete(image);
    if(targets.delete(image))observer.unobserve(image);
  }
  const observer=new Observer(entries=>{
    if(disposed||warmed>=maxWarm)return;
    for(const entry of entries){
      const image=entry.target;
      if(!targets.has(image))continue;
      if(!image.isConnected){retire(image);continue}
      if(!entry.isIntersecting){queue.delete(image);continue}
      if(source(image)&&queue.size<maxPending)queue.add(image);
    }
    schedule();
  },{rootMargin:'0px',scrollMargin:'50% 0px'});
  return {
    observe(image){if(!disposed&&warmed<maxWarm&&image.isConnected&&image.loading==='lazy'&&!targets.has(image)){targets.add(image);observer.observe(image)}},
    retire,
    // Call only from a bounded existing quiet-input/route lifecycle, not a
    // new scroll pump. It also prunes stale owner targets on remount.
    resume(){for(const image of targets)if(!image.isConnected)retire(image);schedule()},
    dispose(){disposed=true;if(idle!==null)cancelIdle(idle);idle=null;targets.clear();queue.clear();observer.disconnect()},
    stats(){return {targets:targets.size,queued:queue.size,idle:idle!==null,warmed}}
  };
}
module.exports={createBoundedArtworkLookahead};
