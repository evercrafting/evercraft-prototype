const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync("app.js","utf8");
function section(first,last){
  const start=source.indexOf(first),end=source.indexOf(last,start+first.length);
  assert(start>=0&&end>start,first);
  return source.slice(start,end);
}
const code=[
  section("function publicHttpsUrl(","const scryfallHosts="),
  section("const releaseDayMs=","function Qr()"),
  section("function releaseDatePassed(","function releaseSource("),
  section("function secretLairBrowseGroups(","function au()"),
  section("function inboxItems()","// Opt in per browser."),
  section("let secretLairReminderTimer;","window.addEventListener(\"pageshow\""),
  "hooks={secretLairBrowseGroups,secretLairBrowseDate,secretLairReleaseStatus,magicSecretLairCountdown,secretLairSchedule,secretLairCanRemind,secretLairReminderAt,releaseReminder,visibleSecretDrops,inboxItems,syncSecretLairReminders};"
].join("\n");
const known={id:"secret_lair:timed",title:"Timed fixture",status:"upcoming_sale",source:"https://example.invalid/",start:"2026-12-18T09:30:00-08:00"};
const pending={...known,id:"secret_lair:date_only",title:"Date only fixture",start:"2026-12-19"};
const dayless={...known,id:"secret_lair:tba",title:"Announced drop",status:"announced",start:null};
function fixture(drops,now=Date.parse("2026-12-17T16:00:00Z")){
  let active, timerCount=0, bell=[], save=true;
  class CurrentDate extends Date {
    constructor(...args){super(...(args.length?args:[now]));}
    static now(){return now;}
  }
  const feed={alerts:{},inboxRead:{},inboxReleases:{}};
  const document={hidden:false,querySelector:()=>null};
  const box={I:{},Date:CurrentDate,URL,document,G:{sl:drops,precons:[],previews:[]},h:{feed},
    mo:String,
    o:String,notificationBell:"<svg aria-hidden='true'></svg>",P:()=>save,Bt:{querySelector:()=>null,querySelectorAll:()=>[]},refreshInboxBell:items=>{bell=items;},
    clearTimeout:()=>{active=null;},setTimeout(fn,delay){active={fn,delay};return ++timerCount;},hooks:null};
  vm.runInNewContext(code,box);
  return {feed,document,box,...box.hooks,get active(){return active;},get bell(){return bell;},stopSave(){save=false;},advance(to){now=Date.parse(to);}};
}
test("future timed and date-only listed drops show truthful per-drop reminders",()=>{
  const otherStatus={...known,id:"future-listed",status:"listed_in_store"};
  const cancelled={...known,status:"cancelled"};
  const invalid={...known,start:"2026-02-30T12:00:00Z"};
  const ambiguous={...known,start:"2026-12-19T09:00:00"};
  const past={...known,start:"2026-12-16T09:30:00-08:00"};
  const f=fixture([known,pending,otherStatus,cancelled,invalid,ambiguous,past,dayless]);
  for(const drop of [known,pending,otherStatus,dayless])assert.match(f.releaseReminder(drop,drop.start,true),/Remind me at release/);
  assert.match(f.releaseReminder(pending,pending.start,true),/once the time is confirmed/);
  for(const drop of [cancelled,invalid,ambiguous,past,{...dayless,status:"on_sale"},{...dayless,source:null}])
    assert.equal(f.releaseReminder(drop,drop.start,true),"");
  assert(f.visibleSecretDrops().includes(dayless));
});
test("one due item appears at the known start time and survives revisits without duplication",()=>{
  const f=fixture([known,pending,dayless],Date.parse("2026-12-18T17:29:58Z"));
  f.feed.alerts[known.id]=f.feed.alerts[pending.id]=f.feed.alerts[dayless.id]=true;
  f.syncSecretLairReminders();
  assert.equal(f.active.delay,2000);
  assert.equal(f.bell.some(item=>item.type==="Release"),false);
  const fire=f.active.fn;
  f.advance("2026-12-18T17:30:00Z");
  fire();
  assert.equal(f.bell.filter(item=>item.type==="Release").length,1);
  assert.equal(f.bell.find(item=>item.type==="Release").href,"#/new/sl?release=secret_lair%3Atimed");
  f.advance("2026-12-25T16:00:00Z");
  f.syncSecretLairReminders();
  assert.equal(f.bell.filter(item=>item.type==="Release").length,1);
  assert.equal(f.active,null);
});
test("no phantom alert for a past unarmed drop, an opted-out reminder or an unknown time",()=>{
  const f=fixture([known,pending],Date.parse("2026-12-19T22:00:00Z"));
  f.feed.alerts[known.id]=false;
  f.feed.alerts[pending.id]=true;
  f.document.hidden=true;
  f.syncSecretLairReminders();
  assert.equal(f.active,null);
  f.document.hidden=false;
  f.syncSecretLairReminders();
  assert.equal(f.bell.filter(item=>item.type==="Release").length,0);
});
test("a previously saved reminder becomes due on return; failed storage does not claim delivery",()=>{
  const missed=fixture([known],Date.parse("2026-12-18T18:30:00Z"));
  missed.feed.alerts[known.id]=true;
  missed.document.hidden=true;
  missed.syncSecretLairReminders();
  assert.equal(Object.keys(missed.feed.inboxReleases).length,0);
  missed.document.hidden=false;
  missed.syncSecretLairReminders();
  assert.equal(Object.keys(missed.feed.inboxReleases).length,1);
  const failed=fixture([known],Date.parse("2026-12-18T18:30:00Z"));
  failed.feed.alerts[known.id]=true;
  failed.stopSave();
  assert.equal(failed.inboxItems().filter(item=>item.type==="Release").length,0);
  assert.equal(Object.keys(failed.feed.inboxReleases).length,0);
});

test("the announced date stays eligible through the official store's full calendar day",()=>{
  const f=fixture([pending]);
  assert.equal(f.secretLairCanRemind(pending,Date.parse("2026-12-20T07:59:59Z")),true);
  assert.equal(f.secretLairCanRemind(pending,Date.parse("2026-12-20T08:00:00Z")),false);
  assert(Number.isNaN(f.secretLairReminderAt(pending)));
});
test("a saved announcement delivers after a verified time is published for the same drop",()=>{
  const f=fixture([dayless]);
  f.feed.alerts[dayless.id]=true;
  assert.match(f.releaseReminder(dayless,null,true),/Reminder set/);
  assert.equal(f.inboxItems().filter(item=>item.type==="Release").length,0);
  f.box.G.sl=[{...dayless,start:known.start}];
  f.advance("2026-12-18T17:30:00Z");
  assert.deepEqual([...f.inboxItems().filter(item=>item.type==="Release").map(item=>item.id)],
    ["release:"+dayless.id]);
});

test("Secret Lair countdown never invents a time for a date-only drop",()=>{
  const f=fixture([known,pending,dayless]);
  assert.equal(f.magicSecretLairCountdown(f.secretLairSchedule(dayless)),"");
  assert.equal(f.magicSecretLairCountdown(f.secretLairSchedule(pending),Date.parse("2026-12-19T07:00:00Z")),"Tomorrow");
  assert.equal(f.magicSecretLairCountdown(f.secretLairSchedule(pending),Date.parse("2026-12-19T08:00:01Z")),"");
  assert.equal(f.magicSecretLairCountdown(f.secretLairSchedule(known),Date.parse("2026-12-18T17:00:00Z")),"Within an hour");
  assert.equal(f.magicSecretLairCountdown(f.secretLairSchedule(known),Date.parse("2026-12-18T17:30:00Z")),"");
});

test("Secret Lair browse groups distinguish confirmed, unknown and recent timing",()=>{
  const sold={...known,id:"sold",start:"2026-12-17T09:30:00-08:00",status:"sold_out"};
  const expired={...known,id:"expired",start:"2026-12-16T09:30:00-08:00"};
  const now=Date.parse("2026-12-18T16:00:00Z");
  const postponed={...known,id:"postponed",start:"2026-12-24",status:"postponed"};
  const f=fixture([expired,pending,sold,dayless,known,postponed],now);
  const groups=f.secretLairBrowseGroups([expired,pending,sold,dayless,known,postponed],now);
  assert.equal(JSON.stringify(groups.map(([name,items])=>[name,items.map(i=>i.id)])),
    JSON.stringify([["Scheduled drops",[known.id,pending.id]],["Drop announcements",[dayless.id]],["Recent drops",[sold.id,expired.id]],["Other drops",[postponed.id]]]));
  assert.equal(f.secretLairBrowseDate(dayless,now),"");
  assert.match(f.secretLairBrowseDate(pending,now),/<span>Sale date<\/span>/);
  assert.match(f.secretLairBrowseDate(known,now),/<span>Starts<\/span>/);
  assert.match(f.secretLairBrowseDate(expired,now),/<span>Started<\/span>/);
  assert.equal(f.secretLairReleaseStatus(sold,now),"Sold out");
});

test("sale state uses explicit publisher status, time, and the store calendar without guessing stock",()=>{
  const f=fixture([known,pending,dayless]);
  const dateEnd={...known,end:"2026-12-20"};
  const timeEnd={...known,end:"2026-12-20T09:30:00-08:00"};
  const at=value=>Date.parse(value);
  assert.equal(f.secretLairReleaseStatus(known,at("2026-12-18T17:29:59Z")),"Upcoming");
  assert.equal(f.secretLairReleaseStatus(known,at("2026-12-18T17:30:00Z")),"Check the official page for availability");
  assert.equal(f.secretLairReleaseStatus(dateEnd,at("2026-12-21T07:59:59Z")),"Check the official page for availability");
  assert.equal(f.secretLairReleaseStatus(dateEnd,at("2026-12-21T08:00:00Z")),"Sale ended");
  assert.equal(f.secretLairReleaseStatus(timeEnd,at("2026-12-20T17:29:59Z")),"Check the official page for availability");
  assert.equal(f.secretLairReleaseStatus(timeEnd,at("2026-12-20T17:30:00Z")),"Sale ended");
  assert.equal(f.secretLairReleaseStatus(pending,at("2026-12-20T07:59:59Z")),"Sale time not listed");
  assert.equal(f.secretLairReleaseStatus(pending,at("2026-12-20T08:00:00Z")),"Check the official page for availability");
  assert.equal(f.secretLairReleaseStatus(dayless,at("2026-12-20T08:00:00Z")),"See the official page for sale details");
  assert.equal(f.secretLairReleaseStatus({...dayless,source:"invalid"},at("2026-12-20T08:00:00Z")),"Sale schedule unavailable");
  assert.equal(f.secretLairReleaseStatus({...dayless,status:"listed_in_store"},at("2026-12-20T08:00:00Z")),"Check the official page for availability");
  assert.equal(f.secretLairReleaseStatus({...dayless,status:"sold_out"},at("2026-12-20T08:00:00Z")),"Sold out");
});
