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
  function assessDeck({entries, declared = {}}) {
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
      minimumNotRuledOut:assessed.find(row=>row.status!==conflict)?.id??null};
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
 if(previous.policy.artifactSha256===current.policy.artifactSha256)return 'same-policy';
 if(previous.unresolvedIdentityCount!==0||current.unresolvedIdentityCount!==0||
    previous.membership?.count==null||current.membership?.count==null||
    !Array.isArray(previous.brackets)||!Array.isArray(current.brackets)||
    !Array.isArray(previous.namedBans)||!Array.isArray(current.namedBans))return 'unverified-identities';
 const checks=rows=>rows.map(row=>[row.id,row.status]).sort((a,b)=>a[0].localeCompare(b[0]));
 const projection=report=>({
  minimum:report.minimumNotRuledOut,count:report.membership.count,
  gameChangers:[...report.membership.confirmedOracleIds].sort(),
  categories:Object.entries(report.membership.categoryCounts??{}).sort(([a],[b])=>a.localeCompare(b)),
  bans:report.namedBans.map(row=>row.oracleId+':'+row.role).sort(),
  brackets:report.brackets.map(row=>[row.id,row.label,row.ordinal,row.status,checks(row.checks),checks(row.formatChecks)]),
 });
 try{return JSON.stringify(projection(previous))===JSON.stringify(projection(current))?'unchanged':'affected'}
 catch{return 'unverified-identities'}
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
