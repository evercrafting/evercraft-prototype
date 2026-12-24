'use strict';
// Native inspector timestamps are in seconds. Only report nearby events and
// their actual parent chain; neither temporal overlap nor rAF is scanout proof.
const round=n=>Math.round(n*100)/100;
const finite=n=>Number.isFinite(n);
const marker='EC_NATIVE_FRAME_ORIGIN';
const relevant=new Set(['ScheduleStyleRecalculation','RecalculateStyles','InvalidateLayout','Layout','Paint','Composite','FunctionCall','EventDispatch','ObserverCallback','TimerFire','FireAnimationFrame','EvaluateScript','RenderingFrame']);
const invalidations=new Set(['ScheduleStyleRecalculation','InvalidateLayout']);
const renderWork=new Set(['RecalculateStyles','Layout','Paint','Composite']);
function sourceName(value,origin){
  if(typeof value!=='string'||!value)return null;
  try{
    const u=new URL(value,origin);
    if(u.origin!==origin)return null;
    // Do not log query strings, fragments, arbitrary local paths or inline text.
    return /^\/[\w./-]+\.(?:js|html|cjs|mjs)$/.test(u.pathname)?u.pathname:null;
  }catch{return null}
}
function sourceFrame(f,origin){
  if(!f||typeof f!=='object')return null;
  const path=sourceName(f.url??f.sourceURL??f.scriptName,origin);
  if(!path)return null;
  const name=f.functionName;
  return {path,line:finite(f.lineNumber??f.scriptLine)?(f.lineNumber??f.scriptLine):null,column:finite(f.columnNumber??f.scriptColumn)?(f.columnNumber??f.scriptColumn):null,name:typeof name==='string'&&/^[\w.$<> -]{1,100}$/.test(name)?name:null};
}
function flatten(records,origin){
  const events=[];
  function walk(r,ancestors){
    if(!r?.type)return;
    const d=r.data||{};
    const start=d.startTime??r.startTime??d.timestamp??r.timestamp;
    const end=d.endTime??r.endTime;
    const rawStack=r.stackTrace??d.stackTrace??r.callFrames??d.callFrames??d.stack;
    const frames=Array.isArray(rawStack)?rawStack:Array.isArray(rawStack?.callFrames)?rawStack.callFrames:[];
    const stack=[...frames, d].map(f=>sourceFrame(f,origin)).filter(Boolean).slice(0,6);
    const event={type:r.type,start:finite(start)?start*1000:null,end:finite(end)?end*1000:null,stack,
      parent:ancestors.slice(-4).map(a=>({type:a.type,stack:a.stack.slice(0,3)})),isMarker:r.type==='TimeStamp'&&(d.message===marker||d.name===marker||d.label===marker)};
    events.push(event);
    for(const child of r.children||[])walk(child,[...ancestors,event]);
  }
  records.forEach(r=>walk(r,[]));
  return events;
}
function attribution(records,raw,origin){
  const events=flatten(records,origin);
  const describe=e=>({type:e.type,durationMs:e.start!==null&&e.end!==null?round(Math.max(0,e.end-e.start)):null,stack:e.stack,parent:e.parent});
  // Invalidation records are useful even if WebKit omits stack/clock fields.
  const schedules=events.filter(e=>invalidations.has(e.type));
  const costly=events.filter(e=>renderWork.has(e.type)&&e.start!==null&&e.end!==null)
    .sort((a,b)=>(b.end-b.start)-(a.end-a.start)).slice(0,8).map(e=>{
      const previous=schedules.filter(s=>s.start!==null&&s.start<=e.start&&e.start-s.start<=50).sort((a,b)=>b.start-a.start).slice(0,3);
      return {...describe(e),nearbyEarlierInvalidations:previous.map(s=>({...describe(s),beforeMs:round(e.start-s.start)}))};
    });
  const mark=events.filter(e=>e.isMarker&&e.start!==null);
  const clock=raw?.clock;
  const aligned=mark.length===1&&finite(clock?.before)&&finite(clock?.after)&&clock.after>=clock.before&&clock.after-clock.before<=4;
  let worstGaps=[];
  if(aligned){
    const offset=mark[0].start-(clock.before+clock.after)/2;
    const ts=raw.timestamps||[];
    worstGaps=ts.slice(1).map((t,i)=>({begin:ts[i]+offset,end:t+offset,gap:t-ts[i]}))
      .filter(g=>finite(g.begin)&&finite(g.end)&&g.gap>0).sort((a,b)=>b.gap-a.gap).slice(0,3).map(g=>{
        // Overlaps are candidates for investigation, not additive elapsed time.
        const inside=events.filter(e=>relevant.has(e.type)&&e.start!==null&&e.end!==null&&e.end>=g.begin&&e.start<=g.end);
        const top=inside.filter(e=>e.type!=='RenderingFrame').sort((a,b)=>(b.end-b.start)-(a.end-a.start)).slice(0,5).map(describe);
        return {gapMs:round(g.gap),matchingEvents:inside.length,top,renderingFrames:inside.filter(e=>e.type==='RenderingFrame').map(describe).slice(0,3)};
      });
  }
  return {clock:aligned?{status:'aligned-browser-timestamp-marker',uncertaintyMs:round((clock.after-clock.before)/2)}:{status:'unavailable',markers:mark.length},recordsWithAppFrames:events.filter(e=>e.stack.length).length,
    invalidations:schedules.slice(0,12).map(describe),costliestRenderWork:costly,worstGaps,interpretation:'Temporal overlap and preceding invalidations are diagnostic, not causal attribution or presentation proof.'};
}
module.exports={attribution,marker};
