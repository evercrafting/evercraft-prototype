'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {attribution,marker}=require('./support/native-timeline-attribution.cjs');
const origin='http://127.0.0.1:12345';
test('attribution keeps native parent chain, local source coordinates and preceding invalidations; redacts unrelated URLs',()=>{
  const frame={url:origin+'/app.js?private=never-log',functionName:'updateRail',lineNumber:12,columnNumber:9};
  const records=[{type:'TimeStamp',startTime:1,data:{message:marker}},
    {type:'EventDispatch',startTime:1.005,endTime:1.030,stackTrace:[frame],data:{type:'wheel'},children:[
      {type:'ScheduleStyleRecalculation',startTime:1.009,data:{stackTrace:[frame,{url:'https://private.example/x.js',functionName:'never-log'}]}},
      {type:'RecalculateStyles',startTime:1.011,endTime:1.026,data:{}}]}];
  const a=attribution(records,{clock:{before:100,after:100},timestamps:[100,117,150]},origin);
  assert.equal(a.clock.status,'aligned-browser-timestamp-marker');
  assert.equal(a.costliestRenderWork[0].durationMs,15);
  assert.equal(a.costliestRenderWork[0].parent[0].type,'EventDispatch');
  assert.equal(a.costliestRenderWork[0].nearbyEarlierInvalidations[0].beforeMs,2);
  assert.deepEqual(a.invalidations[0].stack,[{path:'/app.js',line:12,column:9,name:'updateRail'}]);
  assert.equal(a.worstGaps[0].gapMs,33);
  assert.equal(a.worstGaps[0].matchingEvents,2);
  assert(!JSON.stringify(a).includes('never-log'));
  assert(!JSON.stringify(a).includes('private.example'));
});
test('missing, duplicate, or wide clock marker cannot produce gap attribution',()=>{
  const r={type:'TimeStamp',startTime:1,data:{message:marker}};
  for(const [records,clock] of [[[],{before:100,after:101}],[[r,r],{before:100,after:101}],[[r],{before:100,after:108}]]){
    const a=attribution(records,{clock,timestamps:[100,150]},origin);
    assert.equal(a.clock.status,'unavailable');assert.deepEqual(a.worstGaps,[]);
  }
});
test('native event source fallback and missing timestamps fail safely',()=>{
  const a=attribution([{type:'FunctionCall',data:{scriptName:origin+'/app.js',scriptLine:101,scriptColumn:7}},{type:'InvalidateLayout',data:{}},{type:'Paint',data:{}}],{},origin);
  assert.equal(a.recordsWithAppFrames,1);
  assert.equal(a.invalidations[0].durationMs,null);
  assert.deepEqual(a.costliestRenderWork,[]);
});
