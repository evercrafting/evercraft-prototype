// Use precisely the same protected registry and publication binder as hosted.
// Match the executing Pages shell to the independently attested immutable
// Pages consumer commit; do not accept a revision string from localStorage.
import {resolvePublishedCommanderSource} from './commander-publication-source-v1.mjs';
import {bindCommanderPublication} from './commander-publication-binding-v1.mjs';
import {readPagesCommanderRoster} from './pages-commander-roster-v1.mjs';
import {compareCommanderPolicyReports,planCommanderRulesNotice,resolveCommanderRecommendationTarget,commanderPlayRosterKey,validateCommanderPlayProfile} from './commander-deck-policy-v1.mjs';

export {planCommanderRulesNotice};
export function assessPagesNoticePolicy(runtime,deck,resolveCard,previous){
 if(runtime?.status!=='current'||runtime.reader?.status!=='current'||!previous?.policy)return null;
 const roster=readPagesCommanderRoster(deck,resolveCard);
 if(!roster.length)return null;
 // Reuse prior confirmed facts only for the historical comparison, not
 // for a current recommendation, saved declaration or user's chosen bracket.
 const declared={...previous.playPatterns,...(massDenial(deck,resolveCard)?{massLandDenial:true}:{})};
 return runtime.reader.assessDeck({entries:roster,declared});
}

const repo='evercrafting/evercraft-prototype';
const revisionPattern=/^[a-f0-9]{40}$/;
const appPattern=/^5\.0\.release-[a-f0-9]{64}-diagnostics1(?:-[a-z0-9.-]+)?$/;
const unverified=reason=>({status:'unavailable',reason,policy:null,reader:null,canApplyCurrent:false});
const maxAgeMs=24*60*60*1000;

export function exactPagesShellMatches(html,{appBuild,shellVersion,workerVersion=null}={}){
 if(typeof html!=='string'||!appPattern.test(appBuild??'')||
    typeof shellVersion!=='string'||!shellVersion||
    workerVersion!==null&&workerVersion!==shellVersion)return false;
 const meta=[...html.matchAll(/<meta name="evercraft-shell-version" content="([^"]+)">/g)];
 const pins=[...html.matchAll(/"app\.js\?v=(5\.0\.release-[a-f0-9]{64}-diagnostics1(?:-[a-z0-9.-]+)?)"/g)];
 return meta.length===1&&meta[0][1]===shellVersion&&pins.length>=1&&pins.every(p=>p[1]===appBuild);
}


// Keep the last policy this browser verified, so a failed or rate-limited
// api.github.com read (unauthenticated, 60 requests/hour per IP) does not drop
// Game Changer badges. The stored bytes are re-bound through the same binder,
// which re-checks the seal pin, publisher proof, consumer revision and freshness,
// and only for the exact shell that verified them.
const lastVerifiedPolicyKey='evercraft:commander-policy:last-verified:v1';
const fallbackReasons=new Set(['protected-source-unavailable','pages-shell-proof-unavailable']);
function bytesToBase64(bytes){
 let binary='';
 for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
 return btoa(binary);
}
function base64ToBytes(text){
 const binary=atob(text),bytes=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 return bytes;
}
function rememberVerifiedPolicy({trustedPointer,payload,revision,appBuild,shellVersion}){
 try{
  localStorage.setItem(lastVerifiedPolicyKey,JSON.stringify({appBuild,shellVersion,revision,trustedPointer,
   payload:{publicationRevision:payload.publicationRevision,seal:bytesToBase64(payload.seal),commander:bytesToBase64(payload.commander),comprehensive:bytesToBase64(payload.comprehensive)}}));
 }catch{}
}
function readLastVerifiedPolicy(){
 try{
  const saved=JSON.parse(localStorage.getItem(lastVerifiedPolicyKey)||'null');
  if(!saved||!revisionPattern.test(saved.revision??''))return null;
  const payload={publicationRevision:saved.payload.publicationRevision,seal:base64ToBytes(saved.payload.seal),
   commander:base64ToBytes(saved.payload.commander),comprehensive:base64ToBytes(saved.payload.comprehensive)};
  return {saved,payload};
 }catch{return null;}
}
async function reuseLastVerifiedPolicy({appBuild,shellVersion,workerVersion,now}){
 const last=readLastVerifiedPolicy();
 if(!last)return null;
 const {saved}=last;
 if(saved.appBuild!==appBuild||saved.shellVersion!==shellVersion)return null;
 if(workerVersion!==null&&workerVersion!==shellVersion)return null;
 try{
  const bound=await bindCommanderPublication({trustedPointer:saved.trustedPointer,payload:last.payload,surface:'pages',consumerRevision:saved.revision,now,maxAgeMs});
  return bound?.status==='current'?bound:null;
 }catch{return null;}
}

// After a release, the published seal still names the previous Pages revision
// until the protected renewal runs, so the new shell is refused as
// incompatible. The seal binds the Pages consumer revision to the policy
// artifact it was compatibility-checked against (compatiblePolicySha256), not
// to particular shell bytes. While that renewal is pending, keep showing the
// policy this browser verified earlier only when the published source is
// itself verified now and carries the identical Commander registry and
// Comprehensive Rules artifacts. The stored bytes
// are re-bound through the same binder (seal pin, publisher proof, artifact
// hashes, freshness). Nothing is remembered for the new shell here: only an
// exact verified shell match may store a policy.
const sameBytes=(a,b)=>a instanceof Uint8Array&&b instanceof Uint8Array&&a.byteLength===b.byteLength&&a.every((v,i)=>v===b[i]);
async function reuseUnchangedPolicyAcrossShells({source,now}){
 const last=readLastVerifiedPolicy();
 if(!last||source?.status!=='verified-source')return null;
 const current=source.payload;
 if(!sameBytes(last.payload.commander,current?.commander)||!sameBytes(last.payload.comprehensive,current?.comprehensive))return null;
 const revision=source.consumerProof?.pages?.revision;
 if(!revisionPattern.test(revision??''))return null;
 try{
  const bound=await bindCommanderPublication({trustedPointer:source.trustedPointer,payload:current,surface:'pages',consumerRevision:revision,now,maxAgeMs});
  if(bound?.status!=='current')return null;
  const stored=await bindCommanderPublication({trustedPointer:last.saved.trustedPointer,payload:last.payload,surface:'pages',consumerRevision:last.saved.revision,now,maxAgeMs});
  return stored?.status==='current'?bound:null;
 }catch{return null;}
}

export async function bootPagesCommanderPolicy({appBuild,shellVersion,workerVersion=null,now=new Date().toISOString(),fetcher=globalThis.fetch,signal}={}){
 const source=await resolvePublishedCommanderSource({now,fetcher,signal});
 if(source.status!=='verified-source'){
  if(fallbackReasons.has(source.reason)){
   const reused=await reuseLastVerifiedPolicy({appBuild,shellVersion,workerVersion,now});
   if(reused)return reused;
  }
  return source;
 }
 const revision=source.consumerProof?.pages?.revision;
 if(!revisionPattern.test(revision??''))return unverified('missing-pages-consumer-proof');
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),5000);
 const abort=()=>controller.abort();
 if(signal?.aborted)abort();
 signal?.addEventListener('abort',abort,{once:true});
 try{
  const response=await fetcher('https://raw.githubusercontent.com/'+repo+'/'+revision+'/index.html',{
   cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});
  if(!response.ok){
   const reused=await reuseLastVerifiedPolicy({appBuild,shellVersion,workerVersion,now});
   return reused??unverified('pages-shell-proof-unavailable');
  }
  const length=Number(response.headers?.get('content-length')??0);
  if(length>512*1024)return unverified('pages-shell-proof-oversized');
  let html;
  if(response.body?.getReader){
   const reader=response.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
   let count=0;html='';
   try{while(true){const {value,done}=await reader.read();if(done)break;
    count+=value.length;if(count>512*1024){await reader.cancel();return unverified('pages-shell-proof-oversized');}
    html+=decoder.decode(value,{stream:true});
   }html+=decoder.decode();}finally{reader.releaseLock();}
  }else{
   html=await response.text();
   if(new TextEncoder().encode(html).length>512*1024)return unverified('pages-shell-proof-oversized');
  }
  if(!exactPagesShellMatches(html,{appBuild,shellVersion,workerVersion})){
   const reused=await reuseUnchangedPolicyAcrossShells({source,now});
   return reused??unverified('incompatible-running-pages-shell');
  }
  const bound=await bindCommanderPublication({trustedPointer:source.trustedPointer,payload:source.payload,
   surface:'pages',consumerRevision:revision,now,maxAgeMs});
  if(bound?.status==='current')rememberVerifiedPolicy({trustedPointer:source.trustedPointer,payload:source.payload,revision,appBuild,shellVersion});
  return bound;
 }catch{
  const reused=await reuseLastVerifiedPolicy({appBuild,shellVersion,workerVersion,now});
  return reused??unverified('pages-shell-proof-unavailable');
 }
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}

function massDenial(deck,resolveCard){
 return Object.entries(deck.cards).some(([key,n])=>n>0&&
 /(?:^|[.\n]\s*)(?:destroy all lands|exile all lands|return all lands to their owners['’] hands)\./i.test(resolveCard(key)?.ot||resolveCard(key)?.oracle_text||''));
}

export function pagesCommanderPlayRosterKey(deck,resolveCard){
 const roster=readPagesCommanderRoster(deck,resolveCard);
 const quantities=Object.entries(deck.cards).filter(([,qty])=>qty>0).map(([,qty])=>qty);
 return commanderPlayRosterKey(roster.map((row,i)=>({...row,qty:quantities[i]})));
}
export function pagesCommanderPlayProfile(runtime,deck,resolveCard,profile=deck?.commanderPlayProfile){
 if(runtime?.status!=='current'||runtime.reader?.status!=='current')return null;
 const rosterKey=pagesCommanderPlayRosterKey(deck,resolveCard);
 return validateCommanderPlayProfile(profile,{versionId:runtime.policy.versionId,rosterKey,brackets:runtime.reader.brackets()});
}
function deckDeclared(runtime,deck,resolveCard){
 const profile=pagesCommanderPlayProfile(runtime,deck,resolveCard);
 return {intendedBracketId:profile?.intendedBracketId??null,
  declared:{...profile?.declared,...(massDenial(deck,resolveCard)?{massLandDenial:true}:{})}};
}

/** Read-only actual Pages roster analysis. A stale reader has no current verdict.
 * Keep the independent legacy score and evidence object untouched. */
export function assessPagesDeck(runtime,deck,resolveCard){
 if(runtime?.status!=='current'||runtime.reader?.status!=='current')return null;
 const roster=readPagesCommanderRoster(deck,resolveCard);
 if(!roster.length)return null;
 return runtime.reader.assessDeck({entries:roster,...deckDeclared(runtime,deck,resolveCard)});
}

export function assessPagesPolicyImpact(runtime,deck,resolveCard,savedReport){
 const current=assessPagesDeck(runtime,deck,resolveCard);
 return {status:compareCommanderPolicyReports(savedReport,current),current};
}

export function assessPagesReplacement(runtime,before,after,resolveBefore,resolveAfter,target){
 if(runtime?.status!=='current'||runtime.reader?.status!=='current')return {status:'unavailable'};
 if(!target||target.versionId!==runtime.policy.versionId)return {status:'target-unconfirmed'};
 return runtime.reader.evaluateReplacement({
  before:readPagesCommanderRoster(before,resolveBefore),after:readPagesCommanderRoster(after,resolveAfter),
  bracketId:target.bracketId,beforeDeclared:deckDeclared(runtime,before,resolveBefore).declared,
  afterDeclared:deckDeclared(runtime,after,resolveAfter).declared,
 });
}

/** A legacy ordinal is never a current target. Saved explicit stable IDs
 * require review if the policy version changes. The analysis floor is not
 * changed by the user's recommendation preference. */
export function resolvePagesCommanderTarget(runtime,deck,report=null){
 if(runtime?.status!=='current'||runtime.reader?.status!=='current')return {status:'unavailable'};
 return resolveCommanderRecommendationTarget({versionId:runtime.policy.versionId,brackets:runtime.reader.brackets(),
  minimumId:report?.minimumNotRuledOut,preference:deck?.commanderBracketTarget,legacyOrdinal:deck?.target});
}

/** Synchronous adapter for the existing Pages score/recommendation engine.
 * It is scoped to one already verified analysis; no new list or thresholds. */
export function pagesEngineCommanderPolicy(runtime,completeDeck,resolveCard){
 const report=assessPagesDeck(runtime,completeDeck,resolveCard);
 if(!report)return null;
 const trusted=runtime.reader;
 const ids=report.membership.confirmedOracleIds;
 const identity=card=>card?.oracle_id??card?.oid??null;
 const roster=entries=>entries.filter(row=>row.board==='main').map(row=>({oracleId:identity(row.card),role:row.commander?'commander':'deck'}));
 const key=rows=>rows.map(row=>row.role+':'+(row.oracleId??'?')).sort().join('|');

 const originalPlayKey=pagesCommanderPlayRosterKey(completeDeck,resolveCard);
 const enginePlayKey=entries=>commanderPlayRosterKey(entries.filter(row=>row.board==='main').map(row=>({oracleId:identity(row.card),role:row.commander?'commander':'deck',qty:row.qty??row.count??1})));
 const cache=new Map();
 const patterns=entries=>entries.some(row=>row.board==='main'&&
 /(?:^|[.\n]\s*)(?:destroy all lands|exile all lands|return all lands to their owners['’] hands)\./i.test(row.card.oracle_text||''))?{massLandDenial:true}:{};
 const floor=report.brackets.find(row=>row.id===report.minimumNotRuledOut);
 const target=resolvePagesCommanderTarget(runtime,completeDeck,report);
 return Object.freeze({
  report,
  // Use the complete saved roster for the initial result. Proposed swaps
  // must have the same number of identities and command roles before use.
  compatible:entries=>!report.unresolvedIdentityCount&&!!originalPlayKey&&enginePlayKey(entries)===originalPlayKey,
  bracket: entries=>{
   const rows=roster(entries);
   if(!enginePlayKey(entries)||rows.some(row=>!row.oracleId))return null;
   const expectedQty=Object.values(completeDeck.cards).reduce((n,qty)=>n+qty,0);
   if(entries.filter(row=>row.board==='main').reduce((n,row)=>n+(row.qty??row.count??1),0)!==expectedQty)return null;
   const declared=patterns(entries),cacheKey=key(rows)+'|'+enginePlayKey(entries)+'|'+JSON.stringify(declared);
   if(cache.has(cacheKey))return cache.get(cacheKey);
   const assessed=originalPlayKey&&enginePlayKey(entries)===originalPlayKey?report:trusted.assessDeck({entries:rows,declared});
   const minimum=assessed.brackets.find(row=>row.id===assessed.minimumNotRuledOut);
   if(!minimum)return null;
   const reasons=assessed.brackets.flatMap(row=>row.checks.filter(check=>check.status==='not-met')
    .map(check=>({label:check.id,detail:check.summary,cards:[]})));
   const result={floor:minimum.ordinal,reasons,report:assessed};
   if(cache.size<1000)cache.set(cacheKey,result);
   return result;
  },
  currentFloor:floor?.ordinal??null,
  recommendationsAllowed:['confirmed','analysis-minimum'].includes(target.status),
  recommendationTargetOrdinal:target.ordinal??null,
  recommendationTargetKey:target.key??null,
  gameChanger:card=>trusted.card(identity(card),'deck',null).gameChanger===true,
  namedLegal:card=>{
   const provider=card.legal_commander;
   const choice=trusted.card(identity(card),'deck',provider);
   return choice.disposition==='exclude-named-ban'?'banned':
    choice.disposition==='continue-non-ban-checks'&&provider==='banned'?'legal':provider;
  },
  initialGameChangers:ids,
 });
}
