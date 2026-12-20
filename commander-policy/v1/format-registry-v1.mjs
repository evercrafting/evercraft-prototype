// Versioned, official policy data only. No analyzer decisions, fetching, or policy inference.
const ID = /^[a-z][a-z0-9_-]{0,95}$/;
const ORACLE = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const UTC = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const HOSTS = new Set(['magic.wizards.com', 'www.magic.wizards.com', 'media.wizards.com', 'www.wizards.com', 'wizards.com']);
const die = (path, message) => { throw new TypeError(path + ': ' + message); };
const record = (value, keys, path) => {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype ||
      Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k))) {
    die(path, 'expected exactly: ' + keys.join(', '));
  }
};
const array = (value, path, min = 0) => {
  if (!Array.isArray(value) || value.length < min || Object.keys(value).length !== value.length ||
      ![...value.keys()].every(i => Object.hasOwn(value, i))) die(path, 'expected dense array with minimum length ' + min);
};
const pattern = (value, re, path) => {
  if (typeof value !== 'string' || !re.test(value)) die(path, 'invalid format');
};
const label = (value, path) => {
  if (typeof value !== 'string' || value.trim() !== value || !value || value.length > 1500 ||
      /[\u0000-\u001f\u007f]/.test(value)) die(path, 'expected nonempty plain text');
};
const instant = (value, path) => {
  pattern(value, UTC, path);
  if (!Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) die(path, 'invalid calendar instant');
};
const enumValue = (value, choices, path) => {
  if (!choices.includes(value)) die(path, 'expected one of ' + choices.join(', '));
};
const unique = (set, value, path) => {
  if (set.has(value)) die(path, 'duplicate value');
  set.add(value);
};
const bounded = (value, min, path) => {
  if (!Number.isSafeInteger(value) || value < min) die(path, 'expected integer >= ' + min);
};
const authority = (value, path) => {
  let url;
  try { url = new URL(value); } catch { die(path, 'invalid source URL'); }
  if (typeof value !== 'string' || !value.startsWith('https://') || url.protocol !== 'https:' ||
      !HOSTS.has(url.hostname) || url.username || url.password || url.port || url.pathname === '/') {
    die(path, 'expected an HTTPS document on an approved Wizards host');
  }
};

export function validateFormatRegistry(registry) {
  record(registry, ['schemaVersion', 'formatId', 'sources', 'versions', 'historicalMappings'], 'registry');
  if (registry.schemaVersion !== 1) die('schemaVersion', 'unsupported schema');
  pattern(registry.formatId, ID, 'formatId');
  const sources = new Map(), versions = new Map();
  array(registry.sources, 'sources', 1);
  registry.sources.forEach((s, i) => {
    const p = 'sources[' + i + ']';
    record(s, ['id', 'kind', 'url', 'publishedOn', 'verifiedAt', 'sha256'], p);
    pattern(s.id, ID, p + '.id');
    if (sources.has(s.id)) die(p, 'duplicate source id');
    enumValue(s.kind, ['comprehensive-rules', 'format-policy', 'format-announcement'], p + '.kind');
    authority(s.url, p + '.url'); instant(s.verifiedAt, p + '.verifiedAt');
    if (s.publishedOn !== null) {
      pattern(s.publishedOn, /^\d{4}-\d\d-\d\d$/, p + '.publishedOn');
      instant(s.publishedOn + 'T00:00:00.000Z', p + '.publishedOn');
    }
    pattern(s.sha256, SHA256, p + '.sha256');
    sources.set(s.id, s);
  });
  const cite = (refs, path, versionRefs = null) => {
    array(refs, path, 1); const ids = new Set();
    refs.forEach(id => {
      if (!sources.has(id) || (versionRefs && !versionRefs.has(id))) die(path, 'unknown source reference');
      unique(ids, id, path);
    });
    return ids;
  };
  array(registry.versions, 'versions', 1);
  registry.versions.forEach((v, i) => {
    const p = 'versions[' + i + ']';
    record(v, ['id', 'effectiveFrom', 'sourceIds', 'cardRestrictions', 'gameChangers', 'brackets', 'formatRestrictions', 'mechanicalCompatibility',
      ...(v && Object.hasOwn(v, 'gameChangerCategories') ? ['gameChangerCategories'] : []),
      ...(v && Object.hasOwn(v, 'cardBanLifts') ? ['cardBanLifts'] : [])], p);
    pattern(v.id, ID, p + '.id'); instant(v.effectiveFrom, p + '.effectiveFrom');
    if (versions.has(v.id)) die(p, 'duplicate version id');
    if (i && v.effectiveFrom <= registry.versions[i - 1].effectiveFrom) die(p, 'effective instants must strictly increase');
    const refs = cite(v.sourceIds, p + '.sourceIds');
    const validateCardSet = (rows, path) => {
      array(rows, path); const ids = new Set();
      rows.forEach(row => {
        record(row, ['oracleId', 'sourceIds'], path);
        pattern(row.oracleId, ORACLE, path + '.oracleId');
        unique(ids, row.oracleId, path);
        cite(row.sourceIds, path + '.sourceIds', refs);
      });
    };
    const restrictions = (rows, path) => {
      array(rows, path); const ids = new Set();
      rows.forEach(r => {
        record(r, ['id', 'summary', 'constraint', 'sourceIds'], path);
        pattern(r.id, ID, path + '.id'); unique(ids, r.id, path);
        label(r.summary, path + '.summary');
        const c = r.constraint;
        switch (c?.kind) {
          case 'cap':
          case 'floor':
            record(c, ['kind', 'factId', 'count'], path + '.constraint');
            pattern(c.factId, ID, path + '.factId'); bounded(c.count, 0, path + '.count');
            break;
          case 'prohibited':
          case 'required':
            record(c, ['kind', 'factId'], path + '.constraint');
            pattern(c.factId, ID, path + '.factId');
            break;
          case 'review-only':
            // An official conditional or table-agreement rule, deliberately not machine-enforced.
            record(c, ['kind'], path + '.constraint');
            break;
          default: die(path + '.constraint', 'unknown executable constraint type; use review-only rather than guess');
        }
        cite(r.sourceIds, path + '.sourceIds', refs);
      });
    };
    const cardRestrictionPath = p + '.cardRestrictions';
    array(v.cardRestrictions, cardRestrictionPath);
    const cardScopes = new Map();
    v.cardRestrictions.forEach(r => {
      const isLimit = r?.kind === 'copy-limit';
      record(r, isLimit ? ['oracleId', 'kind', 'maxCopies', 'sourceIds']
        : ['oracleId', 'kind', 'sourceIds'], cardRestrictionPath);
      pattern(r.oracleId, ORACLE, cardRestrictionPath + '.oracleId');
      enumValue(r.kind, ['deck-ban', 'commander-ban', 'companion-ban', 'copy-limit'], cardRestrictionPath + '.kind');
      if (isLimit) bounded(r.maxCopies, 1, cardRestrictionPath + '.maxCopies');
      cite(r.sourceIds, cardRestrictionPath + '.sourceIds', refs);
      const scopes = cardScopes.get(r.oracleId) ?? new Set();
      if (scopes.has('deck-ban') || (r.kind === 'deck-ban' && scopes.size))
        die(cardRestrictionPath, 'deck-wide ban makes other scopes redundant');
      unique(scopes, r.kind, cardRestrictionPath);
      cardScopes.set(r.oracleId, scopes);
    });
    if (Object.hasOwn(v,'cardBanLifts')) {
      const q=p+'.cardBanLifts', seen=new Set();
      array(v.cardBanLifts,q);
      for(const row of v.cardBanLifts){
        record(row,['oracleId','kind','sourceIds'],q);
        pattern(row.oracleId,ORACLE,q+'.oracleId');
        enumValue(row.kind,['deck-ban','commander-ban','companion-ban'],q+'.kind');
        unique(seen,row.oracleId+'/'+row.kind,q);
        const citations=cite(row.sourceIds,q+'.sourceIds',refs);
        if (![...citations].some(id=>sources.get(id).kind==='format-announcement'&& sources.get(id).publishedOn!==null))
          die(q,'a dated format announcement is required');
        if (!i || !registry.versions[i-1].cardRestrictions.some(r=>r.oracleId===row.oracleId&&r.kind===row.kind) ||
            v.cardRestrictions.some(r=>r.oracleId===row.oracleId&&r.kind===row.kind))
          die(q,'a lift must remove a previously active named restriction');
      }
    }
    validateCardSet(v.gameChangers, p + '.gameChangers');
    // Optional for historical versions: absence is unknown, not zero.
    if (Object.hasOwn(v,'gameChangerCategories')) {
      const q = p + '.gameChangerCategories';
      const ids = new Set(), covered = new Set();
      const listed = new Set(v.gameChangers.map(row => row.oracleId));
      array(v.gameChangerCategories,q,1);
      for (const row of v.gameChangerCategories) {
        record(row, ['id','label','oracleIds','sourceIds'],q);
        pattern(row.id, ID, q + '.id'); unique(ids,row.id,q);
        label(row.label,q + '.label'); cite(row.sourceIds,q + '.sourceIds',refs);
        const inside = new Set();
        array(row.oracleIds,q + '.oracleIds');
        for (const oracleId of row.oracleIds) {
          pattern(oracleId, ORACLE, q + '.oracleId'); unique(inside,oracleId,q);
          if (!listed.has(oracleId)) die(q,'category card missing from Game Changers');
          covered.add(oracleId);
        }
      }
      if (covered.size !== listed.size) die(q,'categories must cover the full Game Changer list');
    }
    restrictions(v.formatRestrictions, p + '.formatRestrictions');
    array(v.brackets, p + '.brackets', 1);
    const bracketIds = new Set();
    v.brackets.forEach(b => {
      const q = p + '.brackets';
      record(b, ['id', 'label', 'summary', 'restrictions', 'sourceIds'], q);
      pattern(b.id, ID, q + '.id'); unique(bracketIds, b.id, q);
      label(b.label, q + '.label'); label(b.summary, q + '.summary');
      cite(b.sourceIds, q + '.sourceIds', refs);
      restrictions(b.restrictions, q + '.restrictions');
    });
    const c = v.mechanicalCompatibility;
    record(c, ['status', 'comprehensiveRulesSourceId', 'reviewId'], p + '.mechanicalCompatibility');
    enumValue(c.status, ['reviewed', 'unreviewed'], p + '.mechanicalCompatibility.status');
    if (c.comprehensiveRulesSourceId !== null &&
        (!refs.has(c.comprehensiveRulesSourceId) || sources.get(c.comprehensiveRulesSourceId).kind !== 'comprehensive-rules')) {
      die(p, 'mechanical compatibility requires an exact comprehensive rules source');
    }
    if (c.status === 'reviewed') {
      if (!c.comprehensiveRulesSourceId) die(p, 'reviewed compatibility requires a comprehensive rules source');
      pattern(c.reviewId, ID, p + '.mechanicalCompatibility.reviewId');
    } else if (c.reviewId !== null) die(p, 'unreviewed compatibility cannot carry a review id');
    versions.set(v.id, { at: v.effectiveFrom, bracketIds });
  });
  const mappings = new Set();
  array(registry.historicalMappings, 'historicalMappings');
  registry.historicalMappings.forEach(m => {
    const p = 'historicalMappings';
    record(m, ['fromVersionId', 'fromBracketId', 'toVersionId', 'status', 'candidateIds', 'reason'], p);
    const from = versions.get(m.fromVersionId), to = versions.get(m.toVersionId);
    if (!from?.bracketIds.has(m.fromBracketId) || !to || from.at >= to.at) die(p, 'invalid historical reference or direction');
    unique(mappings, [m.fromVersionId, m.fromBracketId, m.toVersionId].join(':'), p);
    enumValue(m.status, ['exact', 'ambiguous', 'retired', 'requires-review'], p + '.status');
    array(m.candidateIds, p + '.candidateIds');
    const expected = m.status === 'exact' ? m.candidateIds.length === 1
      : m.status === 'retired' ? m.candidateIds.length === 0 :
        m.status === 'requires-review' ? m.candidateIds.length >= 1 : m.candidateIds.length >= 2;
    if (!expected) die(p, 'invalid candidate count for status');
    const seen = new Set();
    m.candidateIds.forEach(id => {
      if (!to.bracketIds.has(id)) die(p, 'candidate missing from target version');
      unique(seen, id, p);
    });
    label(m.reason, p + '.reason');
  });
  return registry;
}

// Require a caller-supplied UTC instant. Never apply a future release early or use local wall time.
export function formatVersionAt(registry, at) {
  validateFormatRegistry(registry);
  instant(at, 'at');
  for (let i = registry.versions.length - 1; i >= 0; i--)
    if (registry.versions[i].effectiveFrom <= at) return registry.versions[i];
  return null;
}

// Do not overwrite the historical value. Stable ids preserve identity through rename/reorder,
// but do not imply equivalent historical policy. Missing mappings never guess by rank/label.
export function describeHistoricalBracket(registry, fromVersionId, fromBracketId, toVersionId) {
  validateFormatRegistry(registry);
  const from = registry.versions.find(v => v.id === fromVersionId);
  const to = registry.versions.find(v => v.id === toVersionId);
  const original = from?.brackets.find(b => b.id === fromBracketId) ?? null;
  if (!original || !to || from.effectiveFrom > to.effectiveFrom)
    return { original, status: 'unknown', candidateIds: [], reason: null };
  const m = registry.historicalMappings.find(m => m.fromVersionId === fromVersionId &&
    m.fromBracketId === fromBracketId && m.toVersionId === toVersionId);
  if (m) return { original, status: m.status, candidateIds: [...m.candidateIds], reason: m.reason };
  if (to.brackets.some(b => b.id === fromBracketId))
    return { original, status: 'same-id', candidateIds: [fromBracketId], reason: null };
  return { original, status: 'unmapped', candidateIds: [], reason: null };
}

// Compare against a trusted previous snapshot. Order matters for arrays (not JSON object keys).
const canonical = value => {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort()
    .map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  return JSON.stringify(value);
};

export function validateRegistryAppendOnly(previous, candidate) {
  validateFormatRegistry(previous);
  validateFormatRegistry(candidate);
  if (previous.formatId !== candidate.formatId) die('formatId', 'cannot switch format');
  const compare = (field, keyOf) => {
    const next = new Map(candidate[field].map(value => [keyOf(value), value]));
    for (const accepted of previous[field]) {
      if (canonical(next.get(keyOf(accepted))) !== canonical(accepted))
        die(field, 'accepted history changed or was removed: ' + keyOf(accepted));
    }
  };
  compare('sources', row => row.id);
  compare('versions', row => row.id);
  const key = row => [row.fromVersionId, row.fromBracketId, row.toVersionId].join(':');
  compare('historicalMappings', key);
  const alreadyAccepted = new Set(previous.versions.map(row => row.id));
  const previousLatest = previous.versions[previous.versions.length - 1].effectiveFrom;
  for (const row of candidate.versions)
    if (!alreadyAccepted.has(row.id) && row.effectiveFrom <= previousLatest)
      die('versions', 'new version cannot be backdated into accepted history');
  const oldMappings = new Set(previous.historicalMappings.map(key));
  for (const row of candidate.historicalMappings)
    if (!oldMappings.has(key(row)) && alreadyAccepted.has(row.toVersionId))
      die('historicalMappings', 'cannot add mappings into an already accepted target');
  return candidate;
}
