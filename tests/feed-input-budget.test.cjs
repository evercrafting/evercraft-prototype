const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const app=readFileSync('app.js','utf8');
const take=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
test('release rows use one local-day snapshot and one date parse for each eligible row',()=>{
 const mk=(s,age,preview,extra={})=>({s,released:age,preview,relState:'confirmed',legal:preview?'pending_release':'legal',...extra});
 const days=86400000,today=40*days;
 const future=mk('future',-1,true),recent=mk('recent',29,false),crossed=mk('crossed',0,true),old=mk('old',30,false),unknown=mk('unknown',NaN,false),reprint=mk('reprint',1,false,{reprint:true}),unconfirmed=mk('unconfirmed',1,false,{relState:'unconfirmed'});
 const cards=[future,recent,crossed,old,unknown,reprint,unconfirmed];
 let dayReads=0,parses=0;
 const f=runInNewContext(take('function xa(){','function discoveryDecks()')+'\nxa',{Se:Object.fromEntries(cards.map(c=>[c.s,c])),todayReleaseDay:()=>{dayReads++;return today},releaseWindows:{cards:30},releaseDayMs:days,releaseDay:age=>{parses++;return today-age*days}});
 const rows=f();assert.deepEqual(Array.from(rows,c=>c.s),['future','recent','crossed']);assert.equal(rows[0],future);assert.equal(rows[1],recent);
 assert.equal(rows[2].preview,false);assert.equal(rows[2].legal,'legal');assert.equal(rows[2].statusLabel,'New release');
 assert.equal(dayReads,1);assert.equal(parses,5);
});
test('native wheel intent postpones speculative work before the first scroll event',()=>{
 let now=0,seq=0;const timers=new Map(),listeners={},started=[];
 const location={hash:'#/home'},document={hidden:false},navigator={connection:{}},M={base:'home'};
 const ctx={performance:{now:()=>now},location,document,navigator,M,Bt:{addEventListener(n,fn,options){listeners[n]={fn,options}}},setTimeout(fn,delay){timers.set(++seq,{fn,at:now+delay});return seq}};
 const api=runInNewContext(take('function isToolsRoute()','function warmCardFeedArt()')+'\n({queueFeedWarmWork})',ctx);
 const advance=t=>{while(timers.size){const [id,v]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(v.at>t)break;now=v.at;timers.delete(id);v.fn()}now=t};
 api.queueFeedWarmWork('art',()=>started.push(now));advance(210);
 assert.equal(listeners.wheel.options.passive,true);listeners.wheel.fn({});advance(430);assert.deepEqual(started,[]);
 advance(440);assert.deepEqual(started,[440]);
});
test('unrelated routes do not compute exact printings solely for thumbnails; the active directory still warms them',()=>{
 const M={base:'home'},h={prefs:{cxView:'printings'}},calls=[];
 const f=runInNewContext(take('function warmCardFeedArt()','document.addEventListener("pointerover",warmDirectoryIntent')+'\nwarmCardFeedArt',{
  M,h,navigator:{},isToolsRoute:()=>false,queueFeedWarmWork:(key,work)=>{calls.push(key);work()},warmDirectoryThumbnails:(view)=>calls.push(view),
  releaseArtwork:{},Zn(){},warmMagicThumbnails(){}
 });
 f();assert(!calls.includes('printings'));calls.length=0;M.base='new';f();assert(!calls.includes('printings'));
 calls.length=0;M.base='cards';f();assert.deepEqual(calls,['directory-active','printings']);
});
test('empty saved reminder does not scan unrelated product catalog; loaded saved state is still represented',()=>{
 const h={feed:{alerts:{}}},G={};let calls=0;
 const f=runInNewContext(take('function magicSavedReminders(){','I["magic-reminder-remove"]')+'\nmagicSavedReminders',{
  h,G,magicReminderSources:()=>{calls++;return [['previews',[]]]}
 });
 assert.match(f(),/No upcoming reminders saved/);assert.equal(calls,0);
 h.feed.alerts.a=true;assert.match(f(),/No upcoming reminders saved/);assert.equal(calls,1);
});
