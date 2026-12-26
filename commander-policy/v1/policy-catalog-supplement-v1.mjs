// Supplement a provider-filtered catalog from one independently verified policy
// snapshot. Match scope, printability and role checks must be supplied by the
// caller. Do not mutate provider observations, scores, decks or saved history.
const oracle = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const sha256 = /^[0-9a-f]{64}$/;
const roles = new Set(['deck','commander','companion']);
const cap = 8;

export async function supplementVerifiedPolicyCatalog({
  policy, role, roleEligible, matchesQuery, identify, getProviderStatus, loadExactOracle,
  existingOracleIds = [], requestedOracleIds = [], signal,
}) {
  if (!roles.has(role) || ![roleEligible,matchesQuery,identify,getProviderStatus,loadExactOracle].every(f=>typeof f==='function') ||
      !Array.isArray(existingOracleIds) || !Array.isArray(requestedOracleIds)) throw new TypeError('Explicit catalog constraints required');
  const stopped=()=>signal?.aborted===true;
  if (stopped()) return { status:'aborted', policyVersion:null, candidates:[], failed:0 };
  const latest=policy?.latest;
  if (policy?.status!=='verified-current' || !latest || typeof latest.versionId!=='string' ||
      !sha256.test(latest.artifactSha256) || typeof policy.catalogUnbanCandidates!=='function' ||
      typeof policy.catalogBanFilter!=='function')
    return { status:'unverified', policyVersion:null, candidates:[], failed:0 };
  const policyVersion=Object.freeze({ versionId:latest.versionId, artifactSha256:latest.artifactSha256 });
  const existing=new Set(existingOracleIds);
  const allowed=new Set(policy.catalogUnbanCandidates(role));
  // Never issue an all-policy probe just because a filtered page was empty.
  // Caller first supplies exact identities it can justify for this query.
  const pending=[...new Set(requestedOracleIds)].filter(id=>typeof id==='string'&&oracle.test(id)&&
    allowed.has(id)&&!existing.has(id));
  if (pending.length>cap) return { status:'scope-limit', policyVersion, candidates:[], failed:0 };

  const results=await Promise.allSettled(pending.map(async oracleId=>{
    if (stopped()) return null;
    const record=await loadExactOracle(oracleId,{signal});
    if (!record || stopped() || identify(record)!==oracleId) return null;
    const providerStatus=getProviderStatus(record);
    if (providerStatus!=='banned'&&providerStatus!=='legal') return null;
    const adjudication=policy.catalogBanFilter({ oracleId, role, providerStatus });
    if (adjudication.report?.status!=='verified-current' || adjudication.report?.decision!=='named-ban-lifted' ||
        (providerStatus==='banned'&&adjudication.disposition!=='continue-non-ban-checks') ||
        (providerStatus==='legal'&&adjudication.disposition!=='preserve-provider-state')) return null;
    const candidate={ oracleId, record, providerStatus, disposition:adjudication.disposition };
    // These functions receive both the raw observation and official decision;
    // e.g. ordinary paper/commander checks can clear only the contradicted ban.
    if (matchesQuery(record,candidate)!==true || roleEligible(record,candidate)!==true) return null;
    return candidate;
  }));
  if (stopped()) return { status:'aborted', policyVersion:null, candidates:[], failed:0 };
  return { status:'verified', policyVersion,
    candidates:results.flatMap(result=>result.status==='fulfilled'&&result.value?[result.value]:[]),
    failed:results.filter(result=>result.status==='rejected').length };
}
