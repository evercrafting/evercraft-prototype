// Regression for #1126: the exact current public release feed remains the
// authority when the outage fallback becomes eligible. No provider, account,
// or stored-deck writes; execute the live recommendation source in isolation.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const app=fs.readFileSync('app.js','utf8');
const slice=(start,end)=>{
  const i=app.indexOf(start),j=app.indexOf(end,i);
  assert(i>=0&&j>i,`missing source: ${start}`);
  return app.slice(i,j);
};
const day=86400000,now=Date.parse('2026-12-30T12:00:00Z');
const today=Date.parse('2026-12-30');
const oid='00000000-0000-4000-8000-000000000001';
const card=(overrides={})=>({oid,s:'same-oracle',sid:'00000000-0000-4000-8000-000000000002',n:'Confirmed Preview',
  preview:true,relState:'confirmed',released:'2027-01-15',legal:'pending_release',reprint:false,
  ot:'Creates a token.',ci:[],set:'QA',cn:'1',feedId:'preview-fixture',pv:{previewed_at:'2026-12-29'},...overrides});
const legacy=card({n:'Legacy cached release',preview:false,released:'2026-12-20',legal:'legal',sid:'00000000-0000-4000-8000-000000000003'});
const current=card();
function setup({released=[],previews=[current],cache=[legacy],fits={},denied=false,edited=false}={}){
  const deck={name:'Fixture Deck',cmd:['commander'],cards:{},id:'fixture-deck'};
  const scope={deck,run:{at:Date.parse('2026-12-24'),recommendations:{fits,checkedReveals:[]}},cards:[],colors:[],owned:new Set(),adopted:new Set(),matches:new WeakMap()};
  const ctx={G:{error:0},homeReleaseRenderDay:undefined,homeExactCards:new Map(),releaseWindows:{cards:30},
    Date:class extends Date{static now(){return now}},todayReleaseDay:()=>today,
    releaseDay:value=>Date.parse(value),recentlyReleased:(value,days)=>today-Date.parse(value)>=0&&today-Date.parse(value)<days*day,
    lo:()=>released,Ma:()=>previews,sharedReleaseStale:false,getHomeReleaseCache:()=>({cards:ctx.sharedReleaseStale?cache:[]}),
    homeDiscoveryDecks:()=>edited?[]:[scope],commanderIdentityKeys:c=>[c.oid,c.s],
    commanderLegalFor:c=>denied&&c===current?'banned':c.legal,
    commanderRecommendationReport:()=>true,commanderRunFit:()=>({status:'no-default-conflict-found'}),
    upgradeComboIssues:()=>[],upgradeDeckEvidence:c=>c.preview?'Confirmed reveal evidence':null,
    discoveryPackageEvidence:()=>null,M:{base:'home'},Aa(){throw Error('unexpected fetch')},
    m:{next:''},o:String,Ot:String,be:c=>'<img data-print="'+c.sid+'">',feedThumbnail:c=>c.sid,
    directoryCardStrategy:()=>({}),cardPrintMetadata:()=>'',releaseReminder:()=>'',ee:()=>null};
  vm.createContext(ctx);
  vm.runInContext(slice('function discoveryAfterAnalysis(','function deckCreatureSacrificeOutlet(')+
    slice('function homeDiscoveryMatches(','const homeExactCards=new Map();'),ctx);
  return ctx;
}
test('same retained preview and HTML survive healthy -> stale -> recovered feed, despite a conflicting legacy cache row',()=>{
  const c=setup();
  const fresh=c.Xd();
  assert.match(fresh,/Confirmed Preview/);
  assert.equal(c.homeExactCards.get(current.sid),current);
  c.sharedReleaseStale=true;
  assert.equal(c.Xd(),fresh,'legacy fallback must not mask the authoritative preview on transient outage');
  assert.equal(c.homeExactCards.get(current.sid),current);
  assert.equal(c.homeExactCards.has(legacy.sid),false);
  c.sharedReleaseStale=false;
  assert.equal(c.Xd(),fresh);
});
test('non-conflicting eligible legacy rows remain available during outage and disappear when authoritative feed resumes',()=>{
  const fallback=card({oid:'00000000-0000-4000-8000-000000000005',s:'fallback-only',sid:'00000000-0000-4000-8000-000000000006',
    n:'Unique fallback',preview:false,released:'2026-12-20',legal:'legal'});
  const c=setup({previews:[],cache:[fallback],fits:{'fallback-only':{why:'Saved evidence',strength:'strong',score:2}}});
  assert.equal(c.Xd(),'');
  c.sharedReleaseStale=true;
  assert.match(c.Xd(),/Unique fallback/);
  assert.equal(c.homeExactCards.get(fallback.sid),fallback);
  c.sharedReleaseStale=false;
  assert.equal(c.Xd(),'');
});
test('current released Oracle identity continues to win over a current preview and fallback',()=>{
  const release=card({n:'Verified released printing',preview:false,released:'2026-12-25',legal:'legal',sid:'00000000-0000-4000-8000-000000000007'});
  const c=setup({released:[release],fits:{'same-oracle':{why:'Saved evidence',strength:'strong',score:2}}});
  c.sharedReleaseStale=true;
  assert.match(c.Xd(),/Verified released printing/);
  assert.equal(c.homeExactCards.get(release.sid),release);
  assert.equal(c.homeExactCards.has(current.sid),false);
});
test('fallback cannot replace a current preview that policy rejects; ineligible deck never gets a recommendation',()=>{
  const c=setup({denied:true,fits:{'same-oracle':{why:'Saved evidence',strength:'strong',score:2}}});
  c.sharedReleaseStale=true;
  assert.equal(c.Xd(),'');
  assert.equal(c.homeExactCards.size,0);
  const edit=setup({edited:true});
  edit.sharedReleaseStale=true;
  assert.equal(edit.Xd(),'');
});
