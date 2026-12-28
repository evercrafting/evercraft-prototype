// Shared, inactive policy boundary. Its caller must obtain the trusted receipt
// from an independently authorized publication channel, never from the payload.
import { validateFormatRegistry, validateRegistryAppendOnly } from './format-registry-v1.mjs';
import { prepareFormatPolicyView } from './format-policy-view-v1.mjs';

const sha256 = /^[a-f0-9]{64}$/;
const utc = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const MAX_BYTES = 512 * 1024;
const isInstant = value => typeof value === 'string' && utc.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;

async function verify(candidate, now, formatId) {
  if (candidate == null) return null;
  const {bytes, trustedReceipt} = candidate;
  const {artifactSha256, publishedAt, verifiedAt = publishedAt, formatId: sourceFormat} = trustedReceipt ?? {};
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1 || bytes.byteLength > MAX_BYTES ||
      typeof artifactSha256 !== 'string' || !sha256.test(artifactSha256) ||
      !isInstant(publishedAt) || !isInstant(verifiedAt) || publishedAt > verifiedAt || verifiedAt > now ||
      sourceFormat !== formatId) return null;
  try {
    // Copy before awaiting so the digest and JSON always describe the same bytes.
    const raw = Uint8Array.from(bytes);
    const digest = await globalThis.crypto.subtle.digest('SHA-256',raw);
    const hex = Array.from(new Uint8Array(digest),k=>k.toString(16).padStart(2,'0')).join('');
    if (hex !== artifactSha256) return null;
    const registry = validateFormatRegistry(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)));
    if (registry.formatId !== formatId ||
        registry.sources.some(source => source.verifiedAt > publishedAt)) return null;
    return {registry,artifactSha256,publishedAt,verifiedAt};
  } catch {
    return null;
  }
}

export async function resolveFormatConsumer({published, retained, formatId, now, maxAgeMs}) {
  if (typeof formatId !== 'string' || !/^[a-z][a-z0-9_-]{0,95}$/.test(formatId) ||
      !isInstant(now) || !Number.isSafeInteger(maxAgeMs) || maxAgeMs < 0)
    throw new TypeError('Expected format, review time and explicit freshness limit');
  const [previous, incoming] = await Promise.all([verify(retained,now,formatId),verify(published,now,formatId)]);
  const validIncoming = incoming && (() => {
    if (!previous) return retained == null;
    if (incoming.publishedAt < previous.publishedAt || incoming.verifiedAt < previous.verifiedAt ||
        (incoming.publishedAt === previous.publishedAt && incoming.artifactSha256 !== previous.artifactSha256))
      return false;
    try { validateRegistryAppendOnly(previous.registry,incoming.registry); return true; }
    catch { return false; }
  })();
  const current = validIncoming && Date.parse(now) - Date.parse(incoming.verifiedAt) <= maxAgeMs ? incoming : null;
  // Once history exists, invalid retained bytes require repair from a trusted
  // checkpoint instead of silently treating an incoming file as genesis.
  // Freshness controls claims about the current policy, not the order of
  // authenticated append-only history. Do not downgrade to an older cached
  // version merely because the newest verified receipt aged out.
  const selected = (validIncoming ? incoming : null) ?? previous;
  const coverage = selected ? prepareFormatPolicyView(selected.registry,now) : null;
  const status = coverage ? (current ? 'verified-current' : 'verified-last-known') : 'unavailable';
  const inspect = (oracleId,role) => {
    if (!coverage) return {status:'unavailable',card:null,usableForCurrentPolicy:false};
    const card = coverage.inspectCard(oracleId,role);
    return {status:card.status === 'unknown-identity' ? 'unknown-identity' : status,card,
      usableForCurrentPolicy:status === 'verified-current' && card.status !== 'unknown-identity'};
  };
  // A live count must come from this same verified snapshot. Catalog flags,
  // display names and a last-known registry are not current membership proof.
  // Callers supply verified Oracle IDs and exact roles for the whole deck.
  const inspectGameChangers = entries => {
    if (!Array.isArray(entries) || entries.length > 1000 ||
        !Array.from(entries).every(entry => entry && ['deck','commander','companion'].includes(entry.role)))
      throw new TypeError('Expected complete entries with confirmed card roles');
    if (status !== 'verified-current') return {
      status, artifactSha256:null, versionId:null, count:null, categoryCounts:null, confirmedOracleIds:[], unresolvedEntries:null
    };
    const found = new Set();
    let unresolvedEntries = 0;
    for (const {oracleId,role} of entries) {
      if (role === 'companion') continue;
      const result = coverage.inspectCard(oracleId,role);
      if (result.status === 'unknown-identity') { unresolvedEntries++; continue; }
      if (result.gameChanger.listed) found.add(oracleId);
    }
    const categories = coverage.listGameChangerCategories();
    const categoryCounts = unresolvedEntries || !categories ? null : Object.fromEntries(
      categories.map(({id,oracleIds})=>[id,oracleIds.filter(oracleId=>found.has(oracleId)).length]));
    return {
      status:unresolvedEntries ? 'incomplete-identities' : status,
      artifactSha256:current.artifactSha256, versionId:coverage.versionId,
      count:unresolvedEntries ? null : found.size, categoryCounts,
      confirmedOracleIds:[...found].sort(), unresolvedEntries
    };
  };
  // Callers can describe explicit confirmed play patterns for this deck
  // revision, not guess them from an opponent's card or a standalone card.
  // Bracket expectations are separate from legality, score, and power.
  const assessBracket = ({ entries, bracketId, declared = {} }) => {
    if (!declared || Object.getPrototypeOf(declared) !== Object.prototype)
      throw new TypeError('Expected explicit confirmed play-pattern facts');
    const playableFacts = new Map([
      ['massLandDenial','mass-land-denial'],
      ['plannedTwoCardCombo','planned-two-card-combo'],
      ['plannedMultipleExtraTurns','planned-multiple-extra-turns'],
    ]);
    for (const key of Object.keys(declared)) {
      if (!playableFacts.has(key) || typeof declared[key] !== 'boolean')
        throw new TypeError('Unconfirmed play-pattern fact: '+key);
    }
    const membership=inspectGameChangers(entries);
    if (status !== 'verified-current') return {status, membership, expectations:[], formatChecks:[]};
    const facts=new Map(), minimums=new Map();
    if (membership.count !== null) facts.set('game-changer-count',membership.count);
    const fast=membership.categoryCounts?.['permanent-fast-mana'];
    if (Number.isSafeInteger(fast)) facts.set('permanent-fast-mana-count',fast);
    if (membership.unresolvedEntries > 0) {
      const confirmed=new Set(membership.confirmedOracleIds);
      minimums.set('game-changer-count',confirmed.size);
      const fastIds=coverage.listGameChangerCategories()?.find(row=>row.id==='permanent-fast-mana')?.oracleIds;
      if (fastIds) minimums.set('permanent-fast-mana-count',fastIds.filter(id=>confirmed.has(id)).length);
    }
    for (const [key,id] of playableFacts) {
      if (Object.hasOwn(declared,key)) facts.set(id,Number(declared[key]));
    }
    const report=coverage.evaluateRestrictions(facts,bracketId,minimums);
    if(report.status==='unknown-bracket') return {status:'unknown-bracket',membership,expectations:[],formatChecks:[]};
    const expectations=report.results.filter(r=>r.scope==='bracket');
    const formatChecks=report.results.filter(r=>r.scope==='format');
    return {
      status:expectations.some(r=>r.status==='not-met')?'outside-default-expectations'
        :expectations.some(r=>r.status!=='met')?'expectations-unconfirmed':'no-default-expectation-conflict-found',
      membership,expectations,formatChecks,
    };
  };
  // An official override is an exact role-specific named change; neither a
  // stale provider flag nor absence from a named list proves general legality.
  // Caller still evaluates color, paper availability, eligibility, and other rules.
  const inspectNamedBan = (oracleId,role) => {
    const result=inspect(oracleId,role);
    const unknown = {status:result.status, decision:null, evidence:[], lastKnownDecision:null};
    if(!result.card||result.status==='unknown-identity')return unknown;
    const report = (decision,evidence) => result.usableForCurrentPolicy
      ? {...unknown,decision,evidence}
      : {...unknown,lastKnownDecision:{versionId:coverage.versionId,decision,evidence}};
    const applies=kind=>kind==='deck-ban'||(kind==='commander-ban'&&role==='commander')||
      (kind==='companion-ban'&&role==='companion');
    const restrictions=result.card.restrictions.filter(row=>applies(row.kind));
    if(restrictions.length) return report('named-ban',restrictions);
    const registry=selected.registry;
    const active=registry.versions.filter(v=>v.effectiveFrom<=now);
    for(let i=active.length-1;i>=0;i--){
      if(active[i].cardRestrictions.some(row=>row.oracleId===oracleId&&applies(row.kind))) break;
      const lift=active[i].cardBanLifts?.find(row=>row.oracleId===oracleId&&applies(row.kind));
      if(lift) return report('named-ban-lifted',lift.sourceIds.map(id=>
        structuredClone(registry.sources.find(s=>s.id===id))));
    }
    return unknown;
  };
  // Provider-filtered searches can omit newly unbanned cards before the
  // legality adapter sees them. Fetch these exact Oracle identities alongside
  // the ordinary query; callers still apply text, color, printability and
  // commander eligibility constraints. No last-known expansion when offline.
  const catalogUnbanCandidates = role => {
    if (!['deck','commander','companion'].includes(role)) throw new TypeError('Expected a confirmed card role');
    if (status !== 'verified-current') return [];
    const ids = new Set(selected.registry.versions
      .filter(v => v.effectiveFrom <= now)
      .flatMap(v => (v.cardBanLifts ?? []).map(row => row.oracleId)));
    return [...ids].filter(id => inspectNamedBan(id,role).decision === 'named-ban-lifted').sort();
  };
  // Only supersede the provider's *named ban* signal. Missing or ambiguous
  // Oracle identities, genuine restricted/not-legal states and all other
  // eligibility checks must reach the existing consumer unchanged. A cleared
  // ban filter is not a deck-legality, search relevance or eligibility pass.
  const catalogBanFilter = ({ oracleId, role, providerStatus } = {}) => {
    if (!['deck','commander','companion'].includes(role)) throw new TypeError('Expected a confirmed card role');
    const report = inspectNamedBan(oracleId,role);
    if (report.decision === 'named-ban') return { disposition:'exclude-named-ban', report };
    if (report.decision === 'named-ban-lifted' && providerStatus === 'banned')
      return { disposition:'continue-non-ban-checks', report };
    if (report.status !== 'verified-current') return { disposition:'official-status-unverified', report };
    return { disposition:'preserve-provider-state', report };
  };
  const versionAt = at => {
    if (!isInstant(at) || at > now) throw new TypeError('Expected a non-future analysis time');
    return selected ? prepareFormatPolicyView(selected.registry,at) : null;
  };
  const policyHistory = () => selected ? selected.registry.versions.filter(v=>v.effectiveFrom<=now).map(v=>({
    versionId:v.id,effectiveFrom:v.effectiveFrom,brackets:v.brackets.map(({id,label})=>({id,label})),
    announcements:selected.registry.sources.filter(source=>v.sourceIds.includes(source.id)&&source.kind==='format-announcement')
      .map(({url,publishedOn})=>({url,publishedOn}))
  })).reverse():[];
  return Object.freeze({
    status, latest: coverage ? Object.freeze({
      versionId:coverage.versionId,artifactSha256:selected.artifactSha256,publishedAt:selected.publishedAt,
      lastVerifiedAt:selected.verifiedAt
    }) : null,
    inspect, inspectGameChangers, assessBracket, inspectNamedBan, catalogUnbanCandidates, catalogBanFilter, versionAt, policyHistory,
  });
}
