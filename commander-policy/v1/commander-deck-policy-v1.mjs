// Shared read-only deck policy for the hosted and Pages adapters. This derives
// boundaries, not play intent, a bracket preference, a score or whole-deck legality.
const allowedRoles = new Set(['deck','commander','companion']);
const ready = 'verified-current';
const conflict = 'outside-default-expectations';
const met = 'no-default-expectation-conflict-found';
const provenance = policy => policy.latest ? {
  versionId: policy.latest.versionId,
  artifactSha256: policy.latest.artifactSha256,
  lastVerifiedAt: policy.latest.lastVerifiedAt,
} : null;
const issueKeys = report => report.checks
  .filter(({status}) => status === 'not-met').map(({id}) => id);

function inputs(entries) {
  if (!Array.isArray(entries) || !entries.length || entries.length > 1000)
    throw new TypeError('Expected a full nonempty deck roster');
  return Array.from(entries, entry => {
    if (!entry || !allowedRoles.has(entry.role))
      throw new TypeError('Expected a verified role for every deck entry');
    return {oracleId: entry.oracleId, role: entry.role};
  });
}

export function prepareCommanderDeckPolicy(consumer, at) {
  if (!consumer || !['verified-current','verified-last-known','unavailable'].includes(consumer.status) ||
      typeof consumer.versionAt !== 'function' || typeof consumer.assessBracket !== 'function' ||
      typeof consumer.inspectNamedBan !== 'function') throw new TypeError('Expected the shared format consumer');
  const policy = provenance(consumer);
  const view = consumer.versionAt(at);
  // Fail closed if the caller supplies a different effective instant.
  const aligned = Boolean(policy && view?.versionId === policy.versionId);
  const current = aligned && consumer.status === ready;
  const freshness = current ? ready : aligned ? 'verified-last-known' : 'unavailable';
  const labels = () => aligned ? view.listBrackets() : null;
  const detail = entries => {
    const missing = new Set(), bans = new Map();
    entries.forEach(({oracleId,role}, index) => {
      const r = consumer.inspectNamedBan(oracleId,role);
      if (r.status === 'unknown-identity') missing.add(index);
      if (r.decision === 'named-ban') bans.set(oracleId+':'+role,{oracleId,role,evidence:r.evidence});
    });
    return {namedBans:[...bans.values()],unresolvedIdentityCount:missing.size};
  };
  function assessDeck({entries, declared = {}, intendedBracketId = null}) {
    const roster = inputs(entries);
    if (!current) return {status:freshness, policy:aligned?{...policy}:null, membership:null,
      brackets:[], minimumNotRuledOut:null, namedBans:null, unresolvedIdentityCount:null};
    const brackets = labels();
    const assessed = brackets.map(({id,label},index) => {
      const findings = consumer.assessBracket({entries:roster, bracketId:id, declared});
      return {id,label,ordinal:index+1,status:findings.status,checks:findings.expectations,
        formatChecks:findings.formatChecks,membership:findings.membership};
    });
    const info=detail(roster);
    return {status:ready,policy:{...policy},membership:assessed[0]?.membership??null,
      ...info, brackets:assessed.map(({membership,...row})=>row),
      // This is a rule-evidence floor. Exhibition and Battlecruiser can have
      // identical checks, and an unknown pattern can still move the floor.
      minimumNotRuledOut:assessed.find(row=>row.status!==conflict)?.id??null,
      intended:assessCommanderIntent(assessed,info,intendedBracketId),
      playPatterns:Object.fromEntries(playPatternKeys.filter(key=>Object.hasOwn(declared,key)).map(key=>[key,declared[key]]))};
  }
  function evaluateReplacement({before,after,bracketId,beforeDeclared,afterDeclared}) {
    const prior=assessDeck({entries:before,declared:beforeDeclared});
    const proposed=assessDeck({entries:after,declared:afterDeclared});
    const from=prior.brackets.find(row=>row.id===bracketId);
    const to=proposed.brackets.find(row=>row.id===bracketId);
    if(!from||!to) return {status:current?'unknown-bracket':freshness,policy:proposed.policy,
      prior,proposed,newConflicts:[],newNamedBans:[]};
    const previousConflicts = new Set(issueKeys(from));
    const previousBans = new Set(prior.namedBans.map(({oracleId,role})=>oracleId+':'+role));
    const newConflicts=issueKeys(to).filter(key=>!previousConflicts.has(key));
    const newNamedBans=proposed.namedBans.filter(({oracleId,role})=>!previousBans.has(oracleId+':'+role));
    return {
      status:proposed.namedBans.length||to.status===conflict?'outside-policy':
        proposed.unresolvedIdentityCount||to.status!==met?'unconfirmed':'no-default-conflict-found',
      policy:proposed.policy,prior,proposed,newConflicts,newNamedBans,
    };
  }
  return Object.freeze({status:freshness,labels,assessDeck,evaluateReplacement});
}

/** Compare only deck-specific confirmed outcomes, not artifact/source clocks.
 * A new publication or a refreshed release receipt is not itself an impact.
 * Never infer a prior assessment from an unversioned legacy number. The caller
 * independently proves that the saved roster has not changed. */
export function compareCommanderPolicyReports(previous,current){
 if(current?.status!==ready||!current.policy?.artifactSha256)return 'unavailable';
 if(previous?.status!==ready||!previous.policy?.artifactSha256)return 'legacy-unverified';
 if(previous.policy.artifactSha256===current.policy.artifactSha256){
  return JSON.stringify([previous.intended?.bracketId??null,previous.playPatterns??{}])===
    JSON.stringify([current.intended?.bracketId??null,current.playPatterns??{}])?'same-policy':'play-profile-changed';
 }
 if(previous.unresolvedIdentityCount!==0||current.unresolvedIdentityCount!==0||
    previous.membership?.count==null||current.membership?.count==null||
    !Array.isArray(previous.brackets)||!Array.isArray(current.brackets)||
    !Array.isArray(previous.namedBans)||!Array.isArray(current.namedBans))return 'unverified-identities';
 const checks=rows=>rows.map(row=>[row.id,row.status]).sort((a,b)=>a[0].localeCompare(b[0]));
 const projection=report=>({
  minimum:report.minimumNotRuledOut,intended:report.intended??null,count:report.membership.count,
  gameChangers:[...report.membership.confirmedOracleIds].sort(),
  categories:Object.entries(report.membership.categoryCounts??{}).sort(([a],[b])=>a.localeCompare(b)),
  bans:report.namedBans.map(row=>row.oracleId+':'+row.role).sort(),
  brackets:report.brackets.map(row=>[row.id,row.label,row.ordinal,row.status,checks(row.checks),checks(row.formatChecks)]),
 });
 try{return JSON.stringify(projection(previous))===JSON.stringify(projection(current))?'unchanged':'affected'}
 catch{return 'unverified-identities'}
}

/** Rules notifications require distinct effective policy versions, a proven
 * unchanged own saved roster, identifiable cards, opt-in and a new version
 * receipt. A changed play declaration alone is not an official policy event. */
export function planCommanderRulesNotice({ownerId, verifiedOwnerId, deckId, rosterUnchanged, enabled, previous, current, receipts}={}){
 const valid=id=>typeof id==='string'&&id.length>0&&id.length<=200;
 const oldVersion=previous?.policy?.versionId,newVersion=current?.policy?.versionId;
 const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 if(enabled!==true||rosterUnchanged!==true||!valid(ownerId)||ownerId!==verifiedOwnerId||!valid(deckId)||
    !valid(oldVersion)||!valid(newVersion)||oldVersion===newVersion||
    !digest(previous.policy.artifactSha256)||!digest(current.policy.artifactSha256)||
    !(receipts instanceof Set)||compareCommanderPolicyReports(previous,current)!=='affected')return null;
 const ownedFacts=report=>JSON.stringify([
    report.membership.count,[...report.membership.confirmedOracleIds].sort(),
    Object.entries(report.membership.categoryCounts??{}).sort(([a],[b])=>a.localeCompare(b)),
    report.namedBans.map(row=>row.role+':'+row.oracleId).sort()]);
 const patterns=report=>JSON.stringify(Object.entries(report.playPatterns??{}).sort(([a],[b])=>a.localeCompare(b)));
 // Policy-dependent cap/label/check differences are comparable only when
 // the same play facts were supplied. Explicit intent is not migrated.
 const changed=ownedFacts(previous)!==ownedFacts(current)||
    patterns(previous)===patterns(current)&&compareCommanderPolicyReports(
      {...previous,intended:null},{...current,intended:null})==='affected';
 if(!changed)return null;
 const key=JSON.stringify(['commander-policy-notice-v1',ownerId,deckId,newVersion]);
 return receipts.has(key)?null:{key,versionId:newVersion,previousVersionId:oldVersion};
}

/** Stable recommendation preference resolution shared by both engines.
 * Neither a saved ordinal nor a stale version is an authorized target.
 * Without a confirmed explicit target, the assessed minimum is the default. */
export function resolveCommanderRecommendationTarget({versionId,brackets,minimumId,preference,legacyOrdinal}={}){
 if(typeof versionId!=='string'||!Array.isArray(brackets)||!brackets.length)return {status:'unavailable'};
 if(preference!==undefined&&preference!==null){
  if(preference.versionId!==versionId||preference.bracketId!==null&&!brackets.some(row=>row.id===preference.bracketId))
   return {status:'target-unconfirmed',versionId};
  if(preference.bracketId!==null)return {status:'confirmed',versionId,bracketId:preference.bracketId,
   ordinal:brackets.findIndex(row=>row.id===preference.bracketId)+1,key:JSON.stringify([versionId,preference.bracketId])};
 }else if(Number.isInteger(legacyOrdinal)&&legacyOrdinal>=1&&legacyOrdinal<=5)return {status:'target-unconfirmed',versionId};
 const floor=brackets.findIndex(row=>row.id===minimumId);
 return floor>=0?{status:'analysis-minimum',versionId,bracketId:minimumId,ordinal:floor+1,key:JSON.stringify([versionId,null,minimumId])}
  :{status:'analysis-required',versionId};
}

// Intent is an explicit, roster-bound declaration; a construction floor alone
// cannot distinguish Exhibition from Battlecruiser or certify table fit.
const playPatternKeys=['massLandDenial','plannedTwoCardCombo','plannedMultipleExtraTurns'];
export function assessCommanderIntent(brackets,info,bracketId){
 const intended=brackets.find(row=>row.id===bracketId);
 if(!intended)return null;
 return {bracketId:intended.id,status:info.namedBans.length||intended.status===conflict?'outside-default-expectations':
  info.unresolvedIdentityCount||intended.status!==met?'expectations-unconfirmed':'no-default-expectation-conflict-found'};
}

/** Saved preferences are accepted only for their exact complete roster and
 * policy version. Boolean false is known; omission means unknown. */
export function validateCommanderPlayProfile(profile,{versionId,rosterKey,brackets}={}){
 if(!profile||typeof versionId!=='string'||typeof rosterKey!=='string'||!rosterKey||
    profile.versionId!==versionId||profile.rosterKey!==rosterKey||!Array.isArray(brackets)||
    (profile.intendedBracketId!==null&&!brackets.some(row=>row.id===profile.intendedBracketId))||
    !profile.declared||typeof profile.declared!=='object'||Array.isArray(profile.declared)||
    Object.keys(profile.declared).some(key=>!playPatternKeys.includes(key)||typeof profile.declared[key]!=='boolean'))return null;
 const declared=Object.fromEntries(playPatternKeys.filter(key=>Object.hasOwn(profile.declared,key)).map(key=>[key,profile.declared[key]]));
 return {versionId,rosterKey,intendedBracketId:profile.intendedBracketId,declared};
}

/** Canonical roster fingerprint for play declarations. Printings, order,
 * and transport-specific entry IDs do not affect the represented cards. */
export function commanderPlayRosterKey(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>1000)return null;
 const grouped=new Map();
 for(const row of rows){
  if(!row||!allowedRoles.has(row.role)||typeof row.oracleId!=='string'||
     !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(row.oracleId)||
     row.oracleId==='00000000-0000-0000-0000-000000000000'||
     !Number.isSafeInteger(row.qty)||row.qty<1||row.qty>1000)return null;
  const key=row.role+':'+row.oracleId;
  grouped.set(key,(grouped.get(key)||0)+row.qty);
 }
 return JSON.stringify([...grouped].sort(([a],[b])=>a.localeCompare(b)));
}
