import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInThisContext} from 'node:vm';
import {preparePagesCommanderReader} from '../commander-policy/v1/pages-commander-reader-v1.mjs';
import {pagesEngineCommanderPolicy,assessPagesDeck,assessPagesReplacement,exactPagesShellMatches} from '../commander-policy/v1/pages-commander-runtime-v1.mjs';
// A synthetic test receipt is NOT a release activation. The genuine Pages
// engine bundle below consumes the same reviewed registry format as hosted.
const bytes=readFileSync(new URL('./fixtures/commander-dec14-policy.json',import.meta.url));
const fixture=JSON.parse(bytes),version=fixture.versions.at(-1);
const hash=createHash('sha256').update(bytes).digest('hex');
const instant=version.effectiveFrom,now=new Date(Date.parse(instant)+60000).toISOString();
const candidatePath=new URL('./fixtures/commander-dec14-candidate-receipt.json',import.meta.url);
if(existsSync(candidatePath)){
 const raw=readFileSync(candidatePath),candidate=JSON.parse(raw);
 assert.equal(candidate.kind,'candidate-not-admitted');
 assert.equal(candidate.registrySha256,hash);
 assert.equal(candidate.versionId,version.id);
 assert.equal(candidate.stagedAt,instant);
 assert.match(candidate.comprehensiveSha256,/^[a-f0-9]{64}$/);
 console.log('Exact Commander compatibility test candidate',candidate.registrySha256,candidate.comprehensiveSha256,createHash('sha256').update(raw).digest('hex'));
}
const reader=await preparePagesCommanderReader({published:{bytes,activation:{
 formatId:'commander',versionId:version.id,artifactSha256:hash,publishedAt:instant,verifiedAt:instant}},now,maxAgeMs:3600000});
assert.equal(reader.status,'current');
const runtime={status:'current',reader,policy:{versionId:version.id,artifactSha256:hash,lastVerifiedAt:instant}};
const engine=readFileSync(new URL('../evercraft-engine.js',import.meta.url),'utf8');
runInThisContext(engine+';globalThis.Evercraft=Evercraft;');
const groups=Object.fromEntries(version.gameChangerCategories.map(row=>[row.id,row.oracleIds]));
const fast=groups['permanent-fast-mana'];
const normal=groups.disruption;
const card=(id,name=String(id),ot='')=>({name,n:name,oid:id,oracle_id:id,ot,oracle_text:ot,layout:'normal',
 mana_cost:'{2}',cmc:2,type_line:'Artifact',keywords:[],color_identity:[],legal_commander:'legal',legal:'legal'});
const eq=(rows,floor)=>{
 const records=Object.fromEntries(rows.map((row,i)=>[String(i),row]));
 const deck={cards:Object.fromEntries(Object.keys(records).map(k=>[k,1])),cmd:[]};
 const resolve=key=>records[key];
 const policy=pagesEngineCommanderPolicy(runtime,deck,resolve);
 const report=assessPagesDeck(runtime,deck,resolve);
 assert.equal(report.brackets.length,5);
 assert.deepEqual(report.brackets.map(r=>r.label),['Exhibition','Battlecruiser','Clash','High-Power','Unlimited']);
 globalThis.EvercraftAnalyzePrefs={scoreOnly:true};
 const old=Evercraft.analyze(rows,[]);
 globalThis.EvercraftAnalyzePrefs={scoreOnly:true,commanderPolicy:policy};
 const actual=Evercraft.analyze(rows,[]);
 assert.equal(actual.bracket,floor);
 assert.equal(actual.score,old.score);
 assert.deepEqual(actual.roleCounts,old.roleCounts);
 assert.equal(report.brackets.find(r=>r.id===report.minimumNotRuledOut).ordinal,floor);
 globalThis.EvercraftAnalyzePrefs=null;
 return {deck,resolve,report,policy};
};
test('actual installed analysis uses one policy, all five bracket labels, exact GC and PFM caps, independent score',()=>{
 const sol=card('6ad8011d-3471-4369-9d68-b264cc027487','Sol Ring','{T}: Add {C}{C}.');
 const one=eq([sol],1);
 assert.equal(one.report.membership.count,0);
 assert.equal(one.report.brackets[1].checks.some(x=>x.status==='not-met'),false);
 eq([sol,...normal.slice(0,3).map(id=>card(id))],3);
 eq([...fast.slice(0,3).map(id=>card(id)),...normal.slice(0,3).map(id=>card(id))],4);
 eq([...fast.slice(0,4).map(id=>card(id)),...normal.slice(0,2).map(id=>card(id))],5);
 eq([...fast.slice(0,3).map(id=>card(id)),...normal.slice(0,4).map(id=>card(id))],5);
 eq([card('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','Armageddon','Destroy all lands.')],5);
 eq([card('cccccccc-cccc-cccc-cccc-cccccccccccc','Stone Rain','Destroy target land.')],1);
});
test('combined replacement rechecks complete roster; stale or incompatible policy never gains authority',()=>{
 const before=eq(normal.slice(0,3).map(id=>card(id)),3);
 const changed=Object.fromEntries([...normal.slice(0,2),fast[0]].map((id,i)=>[String(i),card(id)]));
 const after={cards:before.deck.cards,cmd:[]};
 const target={versionId:version.id,bracketId:'clash'};
 assert.equal(assessPagesReplacement(runtime,before.deck,after,before.resolve,k=>changed[k],target).status,'outside-policy');
 assert.equal(assessPagesReplacement({...runtime,status:'unavailable'},before.deck,after,before.resolve,k=>changed[k],target).status,'unavailable');
 assert.equal(assessPagesReplacement(runtime,before.deck,after,before.resolve,k=>changed[k],{...target,versionId:'legacy'}).status,'target-unconfirmed');
 assert.equal(assessPagesDeck({...runtime,status:'unavailable'},before.deck,before.resolve),null);
 assert.equal(reader.guide().find(r=>r.id==='high-power').checks.some(c=>c.id==='permanent-fast-mana-cap'),true);
});
test('different installed worker, script or shell cannot inherit verified policy',()=>{
 const appBuild='5.0.release-'+'a'.repeat(64)+'-diagnostics1',shellVersion='ec-test';
 const html='<meta name="evercraft-shell-version" content="'+shellVersion+'"><script>["app.js?v='+appBuild+'"]</script>';
 assert.equal(exactPagesShellMatches(html,{appBuild,shellVersion}),true);
 assert.equal(exactPagesShellMatches(html,{appBuild,shellVersion,workerVersion:'older'}),false);
 assert.equal(exactPagesShellMatches(html,{appBuild:appBuild+'-different',shellVersion}),false);
});

test('Legacy preferences cannot become ordinal targets; explicit stable targets constrain recommendations without changing assessment',async()=>{
 const {resolvePagesCommanderTarget}=await import('../commander-policy/v1/pages-commander-runtime-v1.mjs');
 const result=eq(normal.slice(0,3).map(id=>card(id)),3);
 const legacy={...result.deck,target:4};
 assert.equal(resolvePagesCommanderTarget(runtime,legacy,result.report).status,'target-unconfirmed');
 assert.equal(pagesEngineCommanderPolicy(runtime,legacy,result.resolve).recommendationsAllowed,false);
 const preserved={...legacy,commanderBracketTarget:{versionId:'commander-observed-20261214',bracketId:'optimized'}};
 assert.equal(resolvePagesCommanderTarget(runtime,preserved,result.report).status,'target-unconfirmed');
 const updated={...legacy,commanderBracketTarget:{versionId:version.id,bracketId:'high-power'}};
 const selected=pagesEngineCommanderPolicy(runtime,updated,result.resolve);
 assert.equal(selected.currentFloor,3);assert.equal(selected.recommendationsAllowed,true);
 assert.equal(selected.recommendationTargetOrdinal,4);
 const automatic={...legacy,commanderBracketTarget:{versionId:version.id,bracketId:null}};
 const target=resolvePagesCommanderTarget(runtime,automatic,result.report);
 assert.equal(target.status,'analysis-minimum');assert.equal(target.ordinal,3);
 assert.notEqual(target.key,selected.recommendationTargetKey);
 assert.equal(legacy.target,4);assert.equal(preserved.commanderBracketTarget.bracketId,'optimized');
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/run\.commanderRecommendationTargetKey===target\.key/);
 assert.match(app,/last\.commanderRecommendationTargetKey===r\.commanderRecommendationTargetKey/);
 const freshness=app.match(/function Ht\(e\)\{[^]*?\}function Oe/)[0];
 assert.doesNotMatch(freshness,/gameChangerCatalogChanged/);
});

test('exact deck-specific impact distinguishes changed facts from a publication refresh without changing stored history',async()=>{
 const {assessPagesPolicyImpact}=await import('../commander-policy/v1/pages-commander-runtime-v1.mjs');
 const {deck,resolve,report}=eq(normal.slice(0,3).map(id=>card(id)),3);
 const earlier=structuredClone(report);
 earlier.policy.artifactSha256='a'.repeat(64);earlier.policy.versionId='commander-previous';
 const saved=structuredClone(earlier);
 assert.equal(assessPagesPolicyImpact(runtime,deck,resolve,earlier).status,'unchanged');
 const affected=structuredClone(earlier);affected.membership.confirmedOracleIds=[];
 assert.equal(assessPagesPolicyImpact(runtime,deck,resolve,affected).status,'affected');
 assert.equal(assessPagesPolicyImpact(runtime,deck,resolve,null).status,'legacy-unverified');
 assert.deepEqual(earlier,saved);
});
test('installed engine consumes exact saved declarations and supports Battlecruiser separately from the rules floor',async()=>{
 const {pagesCommanderPlayRosterKey,pagesCommanderPlayProfile}=await import('../commander-policy/v1/pages-commander-runtime-v1.mjs');
 const sol=card('6ad8011d-3471-4369-9d68-b264cc027487','Sol Ring','{T}: Add {C}{C}.');
 const extra=card(fast[0]);
 const records={sol,extra},resolve=key=>records[key];
 const deck={cards:{sol:1},cmd:[]};
 const rosterKey=pagesCommanderPlayRosterKey(deck,resolve),declared={massLandDenial:false,plannedTwoCardCombo:false,plannedMultipleExtraTurns:false};
 deck.commanderPlayProfile={versionId:version.id,rosterKey,intendedBracketId:'battlecruiser',declared};
 const saved=structuredClone(deck.commanderPlayProfile);
 const report=assessPagesDeck(runtime,deck,resolve);
 assert.equal(report.minimumNotRuledOut,'exhibition');
 assert.deepEqual(report.intended,{bracketId:'battlecruiser',status:'no-default-expectation-conflict-found'});
 assert.deepEqual(pagesCommanderPlayProfile(runtime,deck,resolve),saved);
 globalThis.EvercraftAnalyzePrefs={scoreOnly:true};const old=Evercraft.analyze([sol],[]);
 globalThis.EvercraftAnalyzePrefs={scoreOnly:true,commanderPolicy:pagesEngineCommanderPolicy(runtime,deck,resolve)};
 const actual=Evercraft.analyze([sol],[]);
 assert.equal(actual.score,old.score);assert.equal(actual.bracket,1);
 globalThis.EvercraftAnalyzePrefs=null;
 const changed={...deck,cards:{sol:1,extra:1}};
 assert.equal(pagesCommanderPlayProfile(runtime,changed,resolve),null);
 assert.equal(assessPagesDeck(runtime,changed,resolve).intended,null);
 assert.deepEqual(deck.commanderPlayProfile,saved);
});

test('installed rules inbox uses opt-in and exact roster, deduplicates distinct policy revisions, preserves existing notices',async()=>{
 const {planCommanderRulesNotice}=await import('../commander-policy/v1/pages-commander-runtime-v1.mjs');
 const {report}=eq(normal.slice(0,3).map(id=>card(id)),3);
 const old=structuredClone(report);
 old.policy={...old.policy,versionId:'old-policy',artifactSha256:'a'.repeat(64)};
 old.membership.confirmedOracleIds=[];
 const options={ownerId:'local-library',verifiedOwnerId:'local-library',deckId:'deck',rosterUnchanged:true,enabled:true,
   previous:old,current:report,receipts:new Set()};
 const notice=planCommanderRulesNotice(options);assert.ok(notice);
 assert.equal(planCommanderRulesNotice({...options,enabled:false}),null);
 assert.equal(planCommanderRulesNotice({...options,rosterUnchanged:false}),null);
 assert.equal(planCommanderRulesNotice({...options,receipts:new Set([notice.key])}),null);
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/run\.commanderRosterKey!==commanderRuntimeModule\.pagesCommanderPlayRosterKey\(deck,ee\)/);
 assert.match(app,/h\.feed\.commanderPolicyNoticesEnabled!==true/);
 assert.match(app,/h\.feed\.inboxCommanderPolicy=previous/);
 assert.match(app,/entries\.push\(\.\.\.localCommanderPolicyNotices\(\)\)/);
});

test('installed score text fusion retains saved Oracle identities and exact quantities for recommendations',async()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const body=app.match(/function commanderEngineCard\(card,oracle\)\{[^]*?\}function \$s/)[0].replace(/function \$s$/,'');
 const fuse=new Function('Vs',body+';return commanderEngineCard;')(value=>({...value,oracle_id:value.oid}));
 const sol=card('6ad8011d-3471-4369-9d68-b264cc027487','Sol Ring','{T}: Add {C}{C}.');
 const oldOracle={name:sol.name,type_line:sol.type_line,oracle_text:sol.ot};
 assert.equal(fuse(sol,oldOracle).oracle_id,sol.oid);
 assert.equal(fuse(sol,{...oldOracle,oracle_id:normal[0]}).oracle_id,sol.oid);
 assert.equal(oldOracle.oracle_id,undefined);
 const deck={cards:{one:1,two:2},cmd:[]};
 const resolver=()=>sol;
 const adapter=pagesEngineCommanderPolicy(runtime,deck,resolver);
 const entries=[{board:'main',commander:false,qty:3,card:fuse(sol,oldOracle)}];
 assert.equal(adapter.compatible(entries),true);
 assert.equal(adapter.compatible([{...entries[0],qty:2}]),false);
 assert.equal(adapter.compatible([{...entries[0],card:oldOracle}]),false);
 assert.ok(adapter.bracket(entries)?.report);
});

test('bracket presentation uses Bracket before the ordinal without changing policy or saved values',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.ok(app.includes(`>Bracket <b class="n">'+(ordinal??"—")+'</b></span>`));
 assert.ok(app.includes(`Number.isInteger(bracketInfo.ordinal)?'Bracket <span id="anbracket">'+bracketInfo.ordinal+'</span>'`));
 assert.ok(app.includes(`const ordinal=row?.ordinal??(official?commanderRunNumber(run,deck):lastBracket?.ordinal);`));
 assert.ok(app.includes(`bracketInfo.minimum?" minimum":""`));
 assert.doesNotMatch(app, /<\/b> Bracket<\/span>/);
 const source=app.match(/function upgradeBracketLabel\(before,after\)\{[^]*?\n\}/)[0];
 const label=new Function(source+';return upgradeBracketLabel;')();
 for(let i=1;i<=5;i++){
  assert.equal(label(i,i),'Stays at Bracket '+i);
  assert.equal(label(1,i),i===1?'Stays at Bracket 1':'Bracket 1 → Bracket '+i);
 }
 assert.equal(label(null,4),'Unavailable');
});


test('import quick analysis never inherits the legacy bracket, GC list or stale cached policy',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const helpers=app.slice(app.indexOf('function quickCommanderAssessment('),app.indexOf('function $e('));
 let state=null;
 const {quickCommanderAssessment:quick,quickCommanderPreviewLabel:label}=new Function('currentCommanderRuntime','commanderRuntimeModule',helpers+';return {quickCommanderAssessment,quickCommanderPreviewLabel};')(()=>state,{assessPagesDeck});
 const old={score:78.7,bracket:4,bwhy:['old threshold'],gc:['old Game Changer'],missing:[]};
 const snapshots=[[],normal.slice(0,3),[...fast.slice(0,3),...normal.slice(0,3)],fast.slice(0,4)];
 for(const [i,ids] of snapshots.entries()){
  const rows=Object.fromEntries((ids.length?ids:["6ad8011d-3471-4369-9d68-b264cc027487"]).map((id,index)=>[String(index),card(id)]));
  const qty=Object.fromEntries(Object.keys(rows).map(k=>[k,1])),deck={cards:qty,cmd:[]};
  state=null;let unavailable=quick(old,deck,qty,key=>rows[key]);
  assert.equal(unavailable.bracket,null);assert.deepEqual(unavailable.gc,[]);assert.equal(unavailable.score,78.7);assert.equal(label(unavailable),'Commander bracket unavailable');
  state=runtime;const verified=quick(old,deck,qty,key=>rows[key]);
  assert.equal(verified.bracket,[1,3,4,5][i]);assert.equal(verified.score,78.7);assert.equal(label(verified),'Bracket '+verified.bracket);
  state=null;assert.equal(label(verified),'Commander bracket unavailable');
  assert.equal(old.bracket,4);assert.deepEqual(old.gc,['old Game Changer']);
 }
 assert.match(app,/quickCommanderAssessment\(s,t,e,key=>/);
 assert.match(app,/quickCommanderPreviewLabel\(B.run\)/);
});

test('card viewer legality reflects the verified policy and keeps missing policy separate',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const legal=app.slice(app.indexOf('function commanderLegalFor('),app.indexOf('function currentCommanderPlayProfile('));
 const badge=app.slice(app.indexOf('function Xs('),app.indexOf('function Zs('));
 let state=runtime;
 const {Xs:badgeFor,commanderLegalFor:legalFor}=new Function('currentCommanderRuntime','Xl','Ot',legal+badge+';return {Xs,commanderLegalFor};')(()=>state,()=>null,()=>null);
 const banned=card(version.cardRestrictions.find(x=>x.kind==='deck-ban').oracleId);
 assert.equal(badgeFor(banned).t,'Banned');assert.equal(legalFor(banned,'commander'),'banned');
 const lifted={...card(version.cardBanLifts[0].oracleId),legal:'banned'};
 assert.equal(badgeFor(lifted).t,'Legal');assert.equal(legalFor(lifted,'commander'),'legal');
 state=null;assert.equal(badgeFor(lifted).t,'Banned');assert.equal(badgeFor(banned).t,'Legal');
});

test('outage recovery uses a fresh verified report for the same manually analyzed roster, preserving history',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const source=app.slice(app.indexOf('const commanderImpactCache='),app.indexOf('function commanderRecommendationTarget('));
 const {deck,resolve,report}=eq(normal.slice(0,3).map(id=>card(id)),3);
 let state=null; const inputKey=()=>'exact inputs', key=()=> 'exact deck';
 const {display,historical,snapshot,number}=new Function('currentCommanderRuntime','commanderRuntimeModule','it','analysisInputsKey','commanderPlayProfileKey','ee','Ht','Nl',source+';return {display:commanderDisplayReport,historical:commanderHistoricalBracket,snapshot:commanderSavedBracketSnapshot,number:commanderRunNumber};')(()=>state,{assessPagesPolicyImpact:(state,deck,resolve,saved)=>({status:saved?'affected':'legacy-unverified',current:assessPagesDeck(state,deck,resolve)})},key,inputKey,()=>null,resolve,()=> 'current',()=>({}));
 const earlier={manual:true,from:'engine',key:key(),inputsKey:inputKey(),list:{...deck.cards},incomplete:false,engine:{commanderPolicy:report},bracket:3,score:75.8,commanderPlayProfileKey:null};
 const saved=JSON.stringify(earlier);
 assert.equal(display(deck,earlier),null);
 const last=historical(deck,earlier);assert.equal(last.ordinal,3);
 assert.equal(number(earlier,deck),'—'); // historic value cannot enter current-only consumers
 assert.equal(JSON.stringify(earlier),saved);
 const during={...earlier,engine:{commanderPolicy:null},bracket:null,lastVerifiedCommanderBracket:last};
 assert.equal(historical(deck,during).ordinal,3);
 assert.equal(historical({...deck,cards:{...deck.cards,x:1}},during),null);
 assert.equal(historical(deck,{...earlier,engine:{commanderPolicy:null}}),null);
 assert.equal(historical(deck,{...earlier,manual:false}),null);
 assert.equal(historical(deck,{...earlier,engine:{commanderPolicy:{...report,unresolvedIdentityCount:1}}}),null);
 state=runtime;
 assert.equal(historical(deck,during),null); // current report is available
 assert.equal(display(deck,during).minimumNotRuledOut,report.minimumNotRuledOut);
 assert.equal(number(during,deck),3);
 assert.equal(number({...earlier,engine:{commanderPolicy:{...report,unresolvedIdentityCount:1}}},deck),3,'retain existing current partial assessment display; do not persist as verified historical receipt');
 assert.equal(during.bracket,null);
 assert.equal(during.score,75.8);
 assert.equal(display(deck,{...during,inputsKey:'changed'}),null);
 assert.equal(display(deck,{...during,list:{}}),null);
 assert.equal(display(deck,{...during,bracket:4}),null);
 assert.equal(display(deck,{...during,manual:false}),null);
 assert.equal(display(deck,{...during,engine:{}}),null);
 assert.equal(snapshot({...deck,commanderPlayProfile:{changed:true}},during),null);
 state={...runtime,policy:{...runtime.policy,artifactSha256:"f".repeat(64)}};
 assert.equal(display(deck,earlier),null,"new policy affects old floor");
 assert.equal(historical(deck,earlier).ordinal,3,"affected policy cannot erase last verified evidence");
 state=null;assert.equal(display(deck,during),null);assert.equal(historical(deck,during).ordinal,3);
});
test('foreground recovery retries on the existing rate limit and includes actual Library route',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/commanderRetryTimer=setTimeout\(\(\)=>void reconcileCommanderPolicy\(\),Math.max\(1000,commanderRuntimeNext-Date.now\(\)\)\)/);
 assert.match(app,/if\(document.hidden\|\|navigator.onLine===false\)return;/);
 assert.match(app,/\["deck","list","analysis","upgrades","guide","cards","home","decks"\]/);
 const backoff=new Function(app.match(/function commanderRuntimeRetryDelay\(failures\)\{[^}]+\}/)[0]+';return commanderRuntimeRetryDelay')();
 assert.deepEqual([0,1,2,3,4,5].map(backoff),[900000,120000,240000,480000,900000,900000]);
});

test('recovered exact-list bracket is retained across another outage and reload without changing canonical run',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const source=app.slice(app.indexOf('const commanderImpactCache='),app.indexOf('function commanderRecommendationTarget('));
 const {deck:original,resolve,report}=eq(normal.slice(0,3).map(id=>card(id)),3);
 const deck={...original,id:'hero-fixture'};
 const run={manual:true,from:'engine',at:1234,key:'exact',inputsKey:'exact inputs',list:{...deck.cards},incomplete:false,engine:{commanderPolicy:null},bracket:null,score:73.1,commanderPlayProfileKey:null};
 const stored=new Map(),storage={getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)};
 let state=runtime;
 const build=()=>new Function('currentCommanderRuntime','commanderRuntimeModule','it','analysisInputsKey','commanderPlayProfileKey','ee','Ht','Nl','localStorage',source+';return {display:commanderDisplayReport,historical:commanderHistoricalBracket,number:commanderRunNumber};')(()=>state,{assessPagesPolicyImpact:(state,deck,resolve)=>({status:'legacy-unverified',current:assessPagesDeck(state,deck,resolve)})},()=> 'exact',()=> 'exact inputs',()=>null,resolve,()=> 'current',()=>({}),storage);
 const first=build(),canonical=JSON.stringify(run);
 assert.equal(first.number(run,deck),3);
 assert.equal(stored.size,1);
 state=null;
 assert.equal(first.historical(deck,run).ordinal,3);
 const restarted=build();
 assert.equal(restarted.number(run,deck),'—','no historical policy authority');
 assert.equal(restarted.historical(deck,run).ordinal,3,'exact recovered historical display survives a cold reload');
 assert.equal(restarted.historical({...deck,id:'different'},run),null);
 assert.equal(restarted.historical({...deck,cards:{...deck.cards,x:1}},run),null);
 assert.equal(restarted.historical({...deck,commanderPlayProfile:{changed:true}},run),null);
 assert.equal(restarted.historical(deck,{...run,at:999}),null);
 assert.equal(JSON.stringify(run),canonical);
});
