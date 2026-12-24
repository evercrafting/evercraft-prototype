const test=require("node:test"),assert=require("node:assert/strict");
const {readFileSync}=require("node:fs"),{runInNewContext}=require("node:vm");
const source=readFileSync("app.js","utf8");
const code=source.slice(source.indexOf("let magicFeedScrollScreen="),source.indexOf("function refreshMagicFeed(){"));
function fixture(){
  let now=0,seq=0,refreshes=0,loading=false;
  const screen={},target={isConnected:true,closest:()=>screen,querySelector:()=>loading?{}:null};
  let mounted=target;
  const timers=new Map(),M={base:"new"},location={hash:"#/new"};
  const api=runInNewContext(code+`
    function refreshMagicFeed(){cancelBackgroundMagicFeedRefresh();recordRefresh()}
    ({note:noteMagicFeedScroll,queue:queueBackgroundMagicFeedRefresh,explicit:refreshMagicFeed})
  `,{performance:{now:()=>now},M,location,Bt:{querySelector:()=>mounted},
    clearTimeout:id=>timers.delete(id),
    setTimeout:(callback,delay)=>{timers.set(++seq,{callback,at:now+delay});return seq},
    recordRefresh:()=>refreshes++});
  function advance(ms){
    const end=now+ms;
    while(true){
      const next=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next)break;
      now=next[1].at;timers.delete(next[0]);next[1].callback();
    }
    now=end;
  }
  return {...api,advance,screen,target,M,location,get refreshes(){return refreshes},get pending(){return timers.size},
    loading:v=>loading=v,replace:()=>mounted={...target}};
}
test("background feed bursts coalesce without DOM rendering during active scrolling",()=>{
  const f=fixture();f.note(f.screen);f.queue();f.queue();
  assert.equal(f.pending,1);assert.equal(f.refreshes,0);
  f.advance(150);f.note(f.screen);f.advance(50);
  assert.equal(f.refreshes,0);f.queue();assert.equal(f.pending,1);
  f.advance(160);assert.equal(f.refreshes,1);assert.equal(f.pending,0);
});
test("first content, quiet route, and explicit user actions are immediate",()=>{
  const f=fixture();f.queue();assert.equal(f.refreshes,1);
  f.note(f.screen);f.loading(true);f.queue();assert.equal(f.refreshes,2);
  f.loading(false);f.queue();assert.equal(f.pending,1);
  f.explicit();assert.equal(f.refreshes,3);f.advance(400);assert.equal(f.refreshes,3);
});
test("pending feed paint cannot replace a different route or a remounted result tree",()=>{
  for(const change of [f=>f.M.base="decks",f=>f.location.hash="#/new/sl",f=>f.target.isConnected=false,f=>f.replace()]){
    const f=fixture();f.note(f.screen);f.queue();change(f);f.advance(400);
    assert.equal(f.refreshes,0);assert.equal(f.pending,0);
  }
});
test("real feed integration applies settling only to background updates",()=>{
  assert.match(source,/M\.base==="new"\)\{if\(background\)queueBackgroundMagicFeedRefresh\(\);else refreshMagicFeed\(\);\}/);
  assert.match(source,/function refreshMagicFeed\(\)\{\s*cancelBackgroundMagicFeedRefresh\(\)/);
  assert.match(source,/noteMagicFeedScroll\(event\.target\);scheduleMagicReminderLayout\(\)/);
});
