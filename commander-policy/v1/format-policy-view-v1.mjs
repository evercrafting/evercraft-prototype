// Pure read model for both product surfaces. This does not interpret Oracle
// text, derive bracket intent, or treat absence of a restriction as legality.
import { formatVersionAt } from './format-registry-v1.mjs';

const oracleIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const factIdPattern = /^[a-z][a-z0-9_-]{0,95}$/;
const roles = new Set(['deck', 'commander', 'companion']);

export function prepareFormatPolicyView(registry, at) {
  const effective = formatVersionAt(registry, at);
  if (!effective) return null;
  // Caller-owned parsed data must not be able to change the version between
  // a UI check and recommendation generation.
  const data = structuredClone(effective);
  const sourceById = new Map(registry.sources.map(row => [row.id, structuredClone(row)]));
  const cards = new Map();
  const changers = new Map(data.gameChangers.map(row => [row.oracleId, row]));
  const brackets = new Map(data.brackets.map(row => [row.id, row]));
  const categories = data.gameChangerCategories ?? null;
  for (const row of data.cardRestrictions) {
    const list = cards.get(row.oracleId) ?? [];
    list.push(row);
    cards.set(row.oracleId,list);
  }
  const exactSources = ids => ids.map(id => structuredClone(sourceById.get(id)));

  function inspectCard(oracleId, slot) {
    if (!roles.has(slot)) throw new TypeError('Expected a confirmed card role');
    if (typeof oracleId !== 'string' || !oracleIdPattern.test(oracleId))
      return {status:'unknown-identity',restrictions:[],gameChanger:null};
    const restrictions = (cards.get(oracleId) ?? []).filter(({kind}) =>
      kind === 'deck-ban' || (kind === 'commander-ban' && slot === 'commander') ||
      (kind === 'companion-ban' && slot === 'companion') || (kind === 'copy-limit' && slot !== 'companion'));
    const changer = changers.get(oracleId);
    return {
      status:'evaluated-registry-only',
      restrictions:restrictions.map(row => ({...structuredClone(row),sources:exactSources(row.sourceIds)})),
      gameChanger: slot === 'companion' ? null
        : {listed:Boolean(changer),sources:changer ? exactSources(changer.sourceIds) : []},
    };
  }

  function evaluateRestrictions(facts, bracketId = null, minimums = new Map()) {
    for (const values of [facts,minimums]) {
      if (!(values instanceof Map)) throw new TypeError('Expected confirmed facts keyed by stable fact id');
      for (const [id,value] of values) {
        if (typeof id !== 'string' || !factIdPattern.test(id) ||
            !Number.isSafeInteger(value) || value < 0) throw new TypeError('Invalid confirmed fact');
      }
    }
    if (bracketId !== null && !brackets.has(bracketId))
      return {status:'unknown-bracket',results:[]};
    const rows = [
      ...data.formatRestrictions.map(row => ({scope:'format',row})),
      ...(brackets.get(bracketId)?.restrictions ?? []).map(row => ({scope:'bracket',row})),
    ];
    const results = rows.map(({scope,row}) => {
      const {kind,factId,count} = row.constraint;
      const value = facts.get(factId);
      let status = 'unknown';
      if (kind === 'review-only') status = 'needs-review';
      else if (value !== undefined) {
        const passes = kind === 'cap' ? value <= count : kind === 'floor' ? value >= count
          : kind === 'prohibited' ? value === 0 : value > 0;
        status = passes ? 'met' : 'not-met';
      } else {
        // An incomplete count can prove a cap is exceeded, never a pass.
        const minimum = minimums.get(factId);
        if ((kind === 'cap' && minimum > count) || (kind === 'prohibited' && minimum > 0))
          status = 'not-met';
      }
      return {scope,id:row.id,summary:row.summary,status,sources:exactSources(row.sourceIds)};
    });
    return {status:'evaluated-registry-only',results};
  }

  return Object.freeze({
    formatId:registry.formatId,
    versionId:data.id,
    effectiveFrom:data.effectiveFrom,
    getSourceEvidence:() => exactSources(data.sourceIds),
    getMechanicalCompatibility:() => structuredClone(data.mechanicalCompatibility),
    listBrackets:() => data.brackets.map(({id,label,summary}) => ({id,label,summary})),
    inspectCard,
    listGameChangerCategories: () => categories?.map(({id,label,sourceIds,oracleIds}) =>
      ({id,label,oracleIds:[...oracleIds],sources:exactSources(sourceIds)})) ?? null,
    evaluateRestrictions,
  });
}

// Notification adapters compare the effective role, not raw policy events.
// If another format condition is unknown, expansion of eligibility must not
// be presented to a user as a complete deck-legality verdict.
export function compareCardPolicy(before, after, oracleId, slot) {
  if (!before || !after || before.formatId !== after.formatId ||
      before.effectiveFrom > after.effectiveFrom) throw new TypeError('Expected ordered policy views for one format');
  const previous = before.inspectCard(oracleId,slot);
  const current = after.inspectCard(oracleId,slot);
  if (current.status === 'unknown-identity') return {status:'unknown-identity',changes:[]};
  const banned = view => view.restrictions.some(row => row.kind !== 'copy-limit');
  const banBefore = banned(previous), banAfter = banned(current);
  const gcBefore = previous.gameChanger?.listed, gcAfter = current.gameChanger?.listed;
  const changes = [];
  if (banBefore !== banAfter) changes.push(banAfter ? 'role-ban-added' : 'role-ban-lifted');
  if (gcBefore !== gcAfter) changes.push(gcAfter ? 'game-changer-added' : 'game-changer-removed');
  return {status:'evaluated-registry-only',changes,previous,current};
}
