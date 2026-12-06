const identifier = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const plans = new Set(["tokens","aristocrats","combat","spells","lands","enchantments","artifacts","graveyard","other","unclear"]);
const roles = new Set(["ramp","draw","tutor","removal","wipe","wipe1","counter","protection","recursion","token","doubler","anthem","finisher","drain","stax","lifegain","payoff","rebuild","altwin","extra","mld"]);
const models = new Set(["plan-3.0.0"]);
const budgetKey = "evercraft.score-role-sample.week.v1";
const expected = ["card","model","plan","role"];

export function validRoleSample(value) {
  return !!value && Object.keys(value).sort().join(",") === expected.join(",") &&
    typeof value.card === "string" && identifier.test(value.card) && models.has(value.model) &&
    plans.has(value.plan) && roles.has(value.role);
}

// Pick one public card/role pair, never the full deck or a list of candidates.
export function sampleRoleFromAnalysis({ cards, evidence, model, plan, incomplete, manual },
                                      randomIndex) {
  if (!manual || incomplete || !models.has(model) || !Array.isArray(cards) || !evidence) return null;
  const normalized = plans.has(plan) ? plan : "other";
  const candidates = new Map();
  for (const card of cards) {
    if (!card || card.commander || card.basic) continue;
    const id = card.oracleId;
    if (typeof id !== "string" || !identifier.test(id) || candidates.has(id)) continue;
    if (!Object.hasOwn(evidence, card.key)) continue;
    const values = evidence[card.key]?.roles;
    if (!Array.isArray(values)) continue;
    const choices = [...new Set(values.filter(value => roles.has(value)))];
    if (choices.length) candidates.set(id, choices.sort());
  }
  // Skip narrow or incomplete pools rather than relying on a guess.
  if (candidates.size < 20) return null;
  const rows = [...candidates.entries()].sort(([x],[y]) => x.localeCompare(y));
  const selected = randomIndex(rows.length);
  if (!Number.isInteger(selected) || selected < 0 || selected >= rows.length) return null;
  const [card, choices] = rows[selected];
  const chosen = randomIndex(choices.length);
  const result = {card, model, plan:normalized, role:choices[chosen]};
  return validRoleSample(result) ? result : null;
}

export function reserveRoleSample(storage, { now = Date.now(), globalPrivacyControl } = {}) {
  if (globalPrivacyControl === true || !Number.isFinite(now) || now < 0) return false;
  // Calendar-independent seven-day window. Device budget is never sent to the server.
  const epoch = Math.floor(now / (7 * 24 * 60 * 60 * 1000)).toString();
  try {
    if (storage.getItem(budgetKey) === epoch) return false;
    storage.setItem(budgetKey, epoch);
    return storage.getItem(budgetKey) === epoch;
  } catch {
    return false;
  }
}

// Only give the reviewer statistically useful cells. Counts are submissions,
 // never independent players, observed gameplay outcomes or score quality.
export function prioritizeRoleEvidence(cells, { minSamples = 30, minShare = 0.15 } = {}) {
  const groups = new Map();
  for (const row of cells) {
    if (!row || !Number.isSafeInteger(row.total) || row.total < 1) continue;
    const {card, model, plan, role, total} = row;
    if (!validRoleSample({card, model, plan, role})) continue;
    const key = [card, model, plan].join("|");
    const group = groups.get(key) || {card, model, plan, roles:new Map()};
    const current = group.roles.get(role) || 0;
    if (!Number.isSafeInteger(current + total)) continue;
    group.roles.set(role, current + total);
    groups.set(key, group);
  }
  const result = [];
  for (const {card, model, plan, roles:counts} of groups.values()) {
    const support = [...counts.values()].reduce((sum,count) => sum + count,0);
    const candidates = [...counts.entries()].filter(([,count]) => count>=minSamples && count/support>=minShare)
      .sort(([r,a],[s,b]) => b-a || r.localeCompare(s));
    if (candidates.length < 2) continue;
    result.push({card, model, plan, observedRoles:candidates.map(([role,total])=>({role,total})),
      interpretation:"Multiple model-assigned roles; review against independent examples."});
  }
  return result.sort((a,b) => a.card.localeCompare(b.card) || a.plan.localeCompare(b.plan) || a.model.localeCompare(b.model));
}
