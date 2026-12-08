// lib/engine/text.ts
function norm(text) {
  return (text || "").replace(/\u2212/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
}
function facesOf(card) {
  if (card.faces && card.faces.length) return card.faces;
  return [
    {
      name: card.name,
      mana_cost: card.mana_cost || "",
      type_line: card.type_line || "",
      oracle_text: card.oracle_text || ""
    }
  ];
}
function frontType(card) {
  return (card.type_line || "").split(" // ")[0];
}
function isLandFront(card) {
  return frontType(card).includes("Land");
}

// lib/engine/strategy-evidence.ts
function evidence(text, plan, typeLine) {
  switch (plan.strategy) {
    case "sacrifice":
      return {
        enabler: /\bsacrifice (?:another |a |any number of )?(?:creature|permanent|artifact)s?\b[^:\n]*:/i.test(text),
        payoff: /\bwhenever\b[^.\n]*(?:creature|permanent|artifact)[^.\n]*(?:dies|is sacrificed|you sacrifice)|\bwhenever you sacrifice\b/i.test(text)
      };
    case "creature-tokens":
      return {
        enabler: /\bcreate\b[^.\n]*\b(?:creature tokens?|tokens? (?:with|that's|that are))\b/i.test(text),
        payoff: /\b(?:creature tokens|tokens) you control (?:get|gain|have)\b|\b(?:twice|three times) that many (?:of those )?tokens\b/i.test(text)
      };
    case "reanimation":
      return {
        enabler: /\b(?:mill \d+ cards?|discard (?:a|one|two) cards?)\b/i.test(text),
        payoff: /\breturn\b[^.\n]*\b(?:creature card|permanent card)s?\b[^.\n]*\bfrom your graveyard\b[^.\n]*\bto the battlefield\b/i.test(text)
      };
    case "spellslinger":
      return {
        enabler: /^(?:Instant|Sorcery)\b/i.test(typeLine),
        payoff: /\bwhenever you cast\b[^.\n]*\b(?:instant|sorcery|noncreature)\b[^.\n]*\bspell\b/i.test(text)
      };
    case "lifegain":
      return {
        enabler: /\b(?:you (?:may )?gain (?:\d+|that much|X) life|lifelink)\b/i.test(text),
        payoff: /\bwhenever you gain life\b/i.test(text)
      };
    case "tribal": {
      const tribe = plan.creatureType.trim();
      if (!/^[A-Za-z][A-Za-z -]{0,40}$/.test(tribe)) throw new Error("invalid creature type");
      const escaped = tribe.replace(/[.*+?^$${}()|[\]\\]/g, "\\$&");
      const creature = /\bCreature\b/.test(typeLine.split("\u2014")[0]);
      const subtype = typeLine.split("\u2014")[1] || "";
      return {
        enabler: creature && new RegExp("\\b" + escaped + "\\b", "i").test(subtype),
        payoff: new RegExp("\\b(?:other )?" + escaped + "s? you control (?:get|have|gain)\\b", "i").test(text)
      };
    }
  }
}
function strategyEvidence(entries, plan) {
  const cards = entries.filter((e) => e.board === "main" && !isLandFront(e.card)).map((e) => {
    const face = facesOf(e.card)[0];
    return { name: e.card.name, qty: e.qty, commander: e.commander, ...evidence(norm(face.oracle_text), plan, face.type_line) };
  }).sort((a, b) => a.name.localeCompare(b.name) || Number(a.commander) - Number(b.commander));
  const library = cards.filter((c) => !c.commander);
  return {
    status: "shadow-evidence",
    plan,
    cards,
    independent: {
      enablers: library.filter((c) => c.enabler).reduce((sum, c) => sum + c.qty, 0),
      payoffs: library.filter((c) => c.payoff).reduce((sum, c) => sum + c.qty, 0),
      distinctSupport: library.filter((c) => c.enabler || c.payoff).reduce((sum, c) => sum + c.qty, 0)
    },
    commanderEvidence: cards.filter((c) => c.commander && (c.enabler || c.payoff))
  };
}

// lib/engine/strategy-targets.ts
var PILOT_PROFILES = {
  sacrifice: { enablers: { floor: 0, target: 6 }, payoffs: { floor: 0, target: 6 }, support: { floor: 0, target: 12 } },
  "creature-tokens": { enablers: { floor: 0, target: 10 }, payoffs: { floor: 0, target: 5 }, support: { floor: 0, target: 15 } },
  reanimation: { enablers: { floor: 0, target: 6 }, payoffs: { floor: 0, target: 6 }, support: { floor: 0, target: 12 } },
  spellslinger: { enablers: { floor: 0, target: 20 }, payoffs: { floor: 0, target: 6 }, support: { floor: 0, target: 24 } },
  lifegain: { enablers: { floor: 0, target: 8 }, payoffs: { floor: 0, target: 5 }, support: { floor: 0, target: 12 } },
  tribal: { enablers: { floor: 0, target: 20 }, payoffs: { floor: 0, target: 5 }, support: { floor: 0, target: 22 } }
};
function pilotProfile(strategy) {
  if (strategy === null || !Object.prototype.hasOwnProperty.call(PILOT_PROFILES, strategy)) return null;
  const p = PILOT_PROFILES[strategy];
  return { enablers: { ...p.enablers }, payoffs: { ...p.payoffs }, support: { ...p.support } };
}

// lib/engine/score-normalization.ts
function normalizeEvidence(value, target) {
  if (value === null || !target || !Number.isFinite(value) || value < 0) return null;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  if (target.kind === "minimum") {
    if (![target.floor, target.target].every(Number.isFinite) || target.floor < 0 || target.target <= target.floor) return null;
    return 100 * clamp((value - target.floor) / (target.target - target.floor));
  }
  if (target.kind !== "range") return null;
  const { floor, low, high, ceiling } = target;
  if (![floor, low, high, ceiling].every(Number.isFinite) || floor < 0 || floor >= low || low > high || high >= ceiling) return null;
  return 100 * (value < low ? clamp((value - floor) / (low - floor)) : value > high ? clamp((ceiling - value) / (ceiling - high)) : 1);
}
function accessProbability(library, qualifying, draws) {
  if (![library, qualifying, draws].every(Number.isSafeInteger) || library < 1 || qualifying < 0 || qualifying > library || draws < 0 || draws > library) return null;
  let miss = 1;
  for (let i = 0; i < draws; i++) {
    if (library - qualifying - i <= 0) return 1;
    miss *= (library - qualifying - i) / (library - i);
  }
  return Math.max(0, Math.min(1, 1 - miss));
}
function jointAccessProbability(library, a, b, union, draws) {
  if (![library, a, b, union, draws].every(Number.isSafeInteger) || library < 1 || a < 0 || b < 0 || union < Math.max(a, b) || union > Math.min(library, a + b) || draws < 0 || draws > library) return null;
  if (draws < 2 || a === 0 || b === 0) return 0;
  const pa = accessProbability(library, a, draws);
  const pb = accessProbability(library, b, draws);
  const pu = accessProbability(library, union, draws);
  const overlap = a + b - union;
  let lone = overlap * draws / library;
  for (let i = 0; i < draws - 1; i++) {
    if (library - union - i <= 0) {
      lone = 0;
      break;
    }
    lone *= (library - union - i) / (library - 1 - i);
  }
  return Math.min(1, Math.max(0, pa + pb - pu - lone));
}

// lib/engine/functional-evidence.ts
function functionalEvidence(entries) {
  const rows = entries.filter((e) => e.board === "main" && !isLandFront(e.card)).map((e) => {
    const text = norm(facesOf(e.card).filter((f) => !f.type_line.includes("Land")).map((f) => f.oracle_text).join("\n"));
    const lines = text.split(/\n+/);
    const drawLines = lines.filter((s) => /\b(?:you (?:may )?draw|draw) (?:a|one|two|three|four|five|X|\d+) cards?\b/i.test(s) && !/\b(?:opponent|each player|target player|that player|its controller) draws?\b/i.test(s));
    const repeatableDraw = drawLines.some((s) => /^(?:whenever|at the beginning of)|:\s*(?:you (?:may )?)?draw\b/i.test(s));
    const selection = drawLines.some((s) => /\bdiscard\b/i.test(s)) || /\b(?:scry|surveil) \d+/i.test(text);
    const multiDraw = drawLines.some((s) => /\bdraw (?:two|three|four|five|[2-9]|\d{2,}) cards?\b/i.test(s) && !/\bdiscard\b/i.test(s));
    const recursion = /\breturn (?:up to )?(?:one |two |three |any number of )?(?:target )?[^.\n]*\b(?:card|cards)\b[^.\n]*\bfrom your graveyard\b[^.\n]*\b(?:to your hand|to the battlefield)\b/i.test(text);
    const protection = /\b(?:creatures|permanents|tokens) you control (?:gain|have)\b[^.\n]*\b(?:hexproof|indestructible|shroud)\b|\bpermanents you control phase out\b/i.test(text);
    const interaction = [...new Set(lines.flatMap((s) => {
      const hits = [];
      if (/\breturn\b[^.]*\bgraveyard\b/i.test(s)) s = s.replace(/\breturn\b[^.]*\bgraveyard\b[^.]*/gi, "");
      for (const kind of ["creature", "artifact", "enchantment", "planeswalker", "permanent"]) {
        if (new RegExp("\\b(?:destroy|exile|return) (?:up to one )?target " + kind + "\\b", "i").test(s)) hits.push(kind);
      }
      if (/\bcounter target (?:noncreature |creature )?spell\b/i.test(s)) hits.push("spell");
      if (/\bexile (?:all cards from|target card from) (?:a|target player's|your opponent's) graveyard\b/i.test(s)) hits.push("graveyard");
      return hits;
    }))].sort();
    const symmetricalWipe = lines.some((line) => /(?:^|[.!]\s+)(?:destroy|exile) all creatures(?:[.!]|$)/i.test(line.trim()));
    return { name: e.card.name, qty: e.qty, commander: e.commander, repeatableDraw, multiDraw, selection, recursion, protection, interaction, symmetricalWipe };
  }).sort((a, b) => a.name.localeCompare(b.name) || Number(a.commander) - Number(b.commander));
  const library = rows.filter((r) => !r.commander);
  const count = (test) => library.filter(test).reduce((sum, r) => sum + r.qty, 0);
  return {
    status: "shadow-evidence",
    rows,
    independent: {
      repeatableDraw: count((r) => r.repeatableDraw),
      multiDraw: count((r) => r.multiDraw),
      selection: count((r) => r.selection),
      recovery: count((r) => r.recursion),
      protection: count((r) => r.protection),
      symmetricalWipes: count((r) => r.symmetricalWipe),
      interaction: [...new Set(library.flatMap((r) => r.interaction))].sort()
    }
  };
}

// lib/engine/win-structure-evidence.ts
function evidence2(text) {
  const paths = /* @__PURE__ */ new Set();
  if (/\b(?:creatures|tokens) you control (?:get|gain)\b[^.\n]*(?:\+\d+\/\+\d+|double strike|trample)/i.test(text)) paths.add("combat");
  if (/\beach opponent loses (?:\d+|X|that much) life\b/i.test(text)) paths.add("drain");
  if (/\bdeals? (?:\d+|X|that much) damage to each opponent\b/i.test(text)) paths.add("direct-damage");
  if (/\byou win the game\b/i.test(text) && !/\byou (?:can't|cannot) win the game\b/i.test(text)) paths.add("alternate-win");
  if (/\beach opponent mills (?:\d+|X) cards?\b/i.test(text)) paths.add("mill");
  return [...paths].sort();
}
function winStructureEvidence(entries) {
  const main = entries.filter((e) => e.board === "main");
  const library = main.filter((e) => !e.commander);
  const cards = main.filter((e) => !isLandFront(e.card)).map((e) => {
    const face = facesOf(e.card)[0];
    return { name: e.card.name, qty: e.qty, commander: e.commander, paths: evidence2(norm(face.oracle_text)) };
  }).sort((a, b) => a.name.localeCompare(b.name) || Number(a.commander) - Number(b.commander));
  const counts = /* @__PURE__ */ new Map();
  for (const e of library) counts.set(e.card.name, (counts.get(e.card.name) || 0) + e.qty);
  const paths = [...new Set(cards.flatMap((c) => c.paths))].sort().map((path) => ({
    path,
    independent: cards.filter((c) => !c.commander && c.paths.includes(path)).reduce((n, c) => n + c.qty, 0),
    commander: cards.some((c) => c.commander && c.paths.includes(path))
  }));
  return {
    status: "shadow-evidence",
    paths,
    cards: cards.filter((c) => c.paths.length),
    structure: {
      mainSlots: main.reduce((n, e) => n + e.qty, 0),
      librarySlots: library.reduce((n, e) => n + e.qty, 0),
      commanderSlots: main.filter((e) => e.commander).reduce((n, e) => n + e.qty, 0),
      landSlots: library.filter((e) => isLandFront(e.card)).reduce((n, e) => n + e.qty, 0),
      modalLandSlots: library.filter((e) => !isLandFront(e.card) && e.card.layout === "modal_dfc" && facesOf(e.card).some((f) => f.type_line.includes("Land"))).reduce((n, e) => n + e.qty, 0),
      distinctLibraryCards: counts.size
    }
  };
}

// lib/engine/score-config.ts
var EVERCRAFT_SCORE_V1 = {
  id: "evercraft-score",
  version: "v1",
  status: "partial",
  applied: true,
  categories: [
    {
      id: "strategic-cohesion",
      label: "Strategic Cohesion",
      weight: 0.2,
      submetrics: [
        { id: "primary-strategy", label: "Primary strategy contribution", weight: 0.3 },
        { id: "enabler-payoff", label: "Enabler/payoff balance", weight: 0.25 },
        { id: "engine-completeness", label: "Engine completeness", weight: 0.2 },
        { id: "commander-synergy", label: "Commander and independent synergy", weight: 0.15 },
        { id: "conflicts", label: "Absence of strategic conflicts", weight: 0.1 }
      ]
    },
    {
      id: "mana-reliability",
      label: "Mana Reliability",
      weight: 0.15,
      submetrics: [
        { id: "land-drops", label: "Land-drop reliability", weight: 0.3 },
        { id: "colored-mana", label: "Colored mana availability", weight: 0.2 },
        { id: "ramp", label: "Ramp accessibility", weight: 0.2 },
        { id: "curve", label: "Curve compatibility", weight: 0.15 },
        { id: "commander-access", label: "Commander accessibility", weight: 0.1 },
        { id: "conditional-mana", label: "Conditional mana reliability", weight: 0.05 }
      ]
    },
    {
      id: "resource-sustainability",
      label: "Resource Sustainability",
      weight: 0.15,
      submetrics: [
        { id: "advantage", label: "Card advantage accessibility", weight: 0.3 },
        { id: "repeatable", label: "Repeatable resource engines", weight: 0.3 },
        { id: "efficiency", label: "Resource efficiency", weight: 0.2 },
        { id: "dependency", label: "Dependency and cost management", weight: 0.2 }
      ]
    },
    {
      id: "execution-consistency",
      label: "Execution Consistency",
      weight: 0.15,
      submetrics: [
        { id: "essential", label: "Access to essential effects", weight: 0.35 },
        { id: "redundancy", label: "Functional redundancy", weight: 0.25 },
        { id: "opening-hand", label: "Opening-hand playability", weight: 0.2 },
        { id: "setup", label: "Setup and dependency reliability", weight: 0.2 }
      ]
    },
    {
      id: "interaction-coverage",
      label: "Interaction Coverage",
      weight: 0.1,
      submetrics: [
        { id: "threats", label: "Relevant threat coverage", weight: 0.4 },
        { id: "efficiency", label: "Interaction efficiency", weight: 0.25 },
        { id: "access", label: "Accessibility", weight: 0.2 },
        { id: "timing", label: "Timing flexibility", weight: 0.15 }
      ]
    },
    {
      id: "recovery-protection",
      label: "Recovery & Protection",
      weight: 0.1,
      submetrics: [
        { id: "recovery", label: "Recovery following disruption", weight: 0.35 },
        { id: "protection", label: "Protection accessibility", weight: 0.25 },
        { id: "independent", label: "Independent engine availability", weight: 0.25 },
        { id: "dependency", label: "Dependency management", weight: 0.15 }
      ]
    },
    {
      id: "win-conversion",
      label: "Win Conversion",
      weight: 0.1,
      submetrics: [
        { id: "viability", label: "Viability of win conditions", weight: 0.35 },
        { id: "conversion", label: "Resource-to-win conversion", weight: 0.25 },
        { id: "finishers", label: "Finisher accessibility", weight: 0.2 },
        { id: "multiplayer", label: "Multiplayer effectiveness", weight: 0.2 }
      ]
    },
    {
      id: "structural-efficiency",
      label: "Structural Efficiency",
      weight: 0.05,
      submetrics: [
        { id: "roles", label: "Functional role balance", weight: 0.35 },
        { id: "opportunity", label: "Slot opportunity cost", weight: 0.25 },
        { id: "sequencing", label: "Curve and sequencing efficiency", weight: 0.2 },
        { id: "dead-draws", label: "Excessive redundancy and dead draws", weight: 0.2 }
      ]
    }
  ]
};

// lib/engine/candidate-score.ts
function calculateCandidate(input) {
  const known = /* @__PURE__ */ new Map();
  const duplicates = /* @__PURE__ */ new Set();
  const values = /* @__PURE__ */ new Map();
  for (const category of EVERCRAFT_SCORE_V1.categories) for (const metric of category.submetrics) known.set(category.id + "/" + metric.id, category.weight * metric.weight);
  const errors = /* @__PURE__ */ new Set();
  for (const row of input) {
    const key = row.category + "/" + row.metric;
    if (!known.has(key)) {
      errors.add("unknown-metric");
      continue;
    }
    if (values.has(key)) {
      duplicates.add(key);
      errors.add("duplicate-metric");
    }
    if (row.value !== null && (!Number.isFinite(row.value) || row.value < 0 || row.value > 100 || !row.evidence.trim())) {
      errors.add("invalid-evidence");
      continue;
    }
    values.set(key, row);
  }
  const metrics = [...known].map(([key, weight]) => {
    const [category, metric] = key.split("/");
    const row = duplicates.has(key) ? void 0 : values.get(key);
    return { category, metric, weight, value: row?.value ?? null, evidence: row?.evidence ?? null };
  });
  const measured = metrics.filter((m) => m.value !== null);
  const coverage = measured.reduce((n, m) => n + m.weight, 0);
  const lower = measured.reduce((n, m) => n + (m.value ?? 0) * m.weight, 0);
  const upper = lower + 100 * Math.max(0, 1 - coverage);
  const round = (n) => Math.round(n * 1e6) / 1e6;
  const complete = errors.size === 0 && metrics.every((m) => m.value !== null);
  return {
    score: complete ? round(lower) : null,
    coverage: round(coverage),
    bounds: [round(lower), round(upper)],
    metrics,
    errors: [...errors].sort(),
    eligibleForProduction: false
  };
}

// lib/engine/constants.ts
var BLUEPRINT = {
  ramp: 10,
  draw: 12,
  removal: 12,
  wipe: 6,
  lands: 38,
  protection: 6,
  stax: 6,
  tutor: 3
};
var FAST_MANA = [
  "Ancient Tomb",
  "Chrome Mox",
  "City of Traitors",
  "Elvish Spirit Guide",
  "Grim Monolith",
  "Jeweled Lotus",
  "Lion's Eye Diamond",
  "Lotus Petal",
  "Mana Crypt",
  "Mana Vault",
  "Mox Amber",
  "Mox Diamond",
  "Mox Opal",
  "Simian Spirit Guide",
  "Sol Ring"
];
var PREMIUM_DRAW = [
  "Consecrated Sphinx",
  "Mystic Remora",
  "Necropotence",
  "Rhystic Study",
  "Skullclamp",
  "The One Ring",
  "Trouble in Pairs"
];
var PILLARS = [
  { id: "flow", name: "Flow", max: 15, target: BLUEPRINT.draw },
  { id: "mana", name: "Mana", max: 15, target: BLUEPRINT.ramp },
  { id: "answers", name: "Answers", max: 15, target: BLUEPRINT.removal },
  { id: "sweeps", name: "Sweeps", max: 5, target: BLUEPRINT.wipe },
  { id: "shields", name: "Shields", max: 10, target: BLUEPRINT.protection },
  { id: "friction", name: "Friction", max: 10, target: BLUEPRINT.stax },
  { id: "consistency", name: "Consistency", max: 10, target: BLUEPRINT.tutor },
  { id: "tempo", name: "Tempo", max: 15, target: 0 },
  { id: "colors", name: "Colors", max: 5, target: 0 }
];

// lib/engine/rating.ts
var FAST = new Set(FAST_MANA);
var PREMIUM = new Set(PREMIUM_DRAW);

// lib/engine/analyze.ts
function logChoose(n, k) {
  if (k < 0 || k > n) return Number.NEGATIVE_INFINITY;
  let s = 0;
  for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i);
  return s;
}
function hypergeometric(N, K, n, k) {
  if (k < 0 || k > n || k > K || n - k > N - K) return 0;
  return Math.exp(logChoose(K, k) + logChoose(N - K, n - k) - logChoose(N, n));
}

// lib/engine/land-drop-evidence.ts
function consecutiveLandDrops(size, lands) {
  if (!Number.isSafeInteger(size) || !Number.isSafeInteger(lands) || size < 11 || lands < 0 || lands > size) return null;
  let mass = Array.from({ length: 8 }, (_, k) => hypergeometric(size, lands, 7, k));
  const result = [];
  for (let turn = 1; turn <= 4; turn++) {
    const seen = 7 + turn - 1;
    const next = Array(mass.length + 1).fill(0);
    for (const [k, p] of mass.entries()) {
      if (p === 0) continue;
      const chance = (lands - k) / (size - seen);
      if (k >= turn) next[k] += p * (1 - chance);
      if (k + 1 >= turn) next[k + 1] += p * chance;
    }
    result.push(Math.min(1, next.reduce((sum, p) => sum + p, 0)));
    mass = next;
  }
  return result;
}

// lib/engine/analyzer-beta.ts
function analyzerBeta(entries, plan) {
  const library = entries.filter((row) => row.board === "main" && !row.commander);
  const size = library.reduce((sum, row) => sum + row.qty, 0);
  if (size < 11 || size > 100 || entries.some((row) => !Number.isSafeInteger(row.qty) || row.qty < 1)) return null;
  const targets = pilotProfile(plan.strategy);
  if (!targets) return null;
  const counts = strategyEvidence(entries, plan).independent;
  const functional = functionalEvidence(entries);
  const structure = winStructureEvidence(entries);
  const land = consecutiveLandDrops(size, structure.structure.landSlots + structure.structure.modalLandSlots);
  const count = (n, target) => normalizeEvidence(n, { kind: "minimum", ...target });
  const opening = (slots) => 100 * accessProbability(size, slots, 7);
  const metrics = [];
  function measure(category, metric, value, evidence3) {
    metrics.push({ category, metric, value, evidence: evidence3 });
  }
  measure("strategic-cohesion", "primary-strategy", count(counts.distinctSupport, targets.support), "Plan support against the pilot target");
  measure("strategic-cohesion", "enabler-payoff", Math.min(count(counts.enablers, targets.enablers), count(counts.payoffs, targets.payoffs)), "Lower of enabler and payoff target attainment");
  measure("execution-consistency", "essential", 100 * jointAccessProbability(size, counts.enablers, counts.payoffs, counts.distinctSupport, 7), "Opening access to a distinct enabler and payoff");
  if (land) measure("mana-reliability", "land-drops", 100 * land[3], "Four consecutive land drops, reserving modal lands");
  const interaction = functional.rows.filter((r) => !r.commander && (r.interaction.length || r.symmetricalWipe)).reduce((sum, r) => sum + r.qty, 0);
  measure("interaction-coverage", "access", opening(interaction), "Opening access to a detected answer");
  measure("resource-sustainability", "repeatable", opening(functional.independent.repeatableDraw), "Opening access to detected repeatable draw");
  measure("recovery-protection", "protection", opening(functional.independent.protection), "Opening access to detected protection");
  const weighted = calculateCandidate(metrics);
  const measured = weighted.metrics.filter((m) => m.value !== null);
  const points = measured.reduce((sum, m) => sum + m.weight * m.value, 0);
  const weight = measured.reduce((sum, m) => sum + m.weight, 0);
  const finishers = structure.cards.filter((c) => !c.commander && c.paths.length).reduce((sum, c) => sum + c.qty, 0);
  return {
    version: "plan-beta-1",
    score: Math.round(points / weight),
    coverage: Math.round(100 * weight),
    counts,
    measured: measured.length,
    total: weighted.metrics.length,
    threats: [3, 5, 7].map((turn) => ({ turn, chance: finishers ? Math.round(100 * accessProbability(size, finishers, Math.min(size, 7 + turn))) : null })),
    paths: structure.paths.map((p) => p.path)
  };
}

// lib/engine/analyzer-beta-view.ts
var choices = [
  ["creature-tokens", "Creature tokens"],
  ["sacrifice", "Sacrifice"],
  ["lifegain", "Life gain"],
  ["reanimation", "Reanimation"],
  ["spellslinger", "Spellslinger"],
  ["tribal", "Creature type"]
];
var aliases = { tokens: "creature-tokens", aristocrats: "sacrifice", spells: "spellslinger", graveyard: "reanimation" };
function mountAnalyzerBeta(root, entries, bracket, initialPlan) {
  const el = (tag, text = "") => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  const planLabel = el("label", "Deck plan ");
  const select = el("select");
  select.append(new Option("Choose your plan", ""), ...choices.map(([id, label]) => new Option(label, id)));
  select.value = aliases[initialPlan] ?? initialPlan;
  planLabel.append(select);
  const tribeLabel = el("label", " Creature type ");
  const tribe = el("input");
  tribe.maxLength = 41;
  tribe.placeholder = "Angel";
  tribeLabel.append(tribe);
  const output = el("div");
  output.setAttribute("aria-live", "polite");
  root.replaceChildren(el("p", "Experimental results. Independent calibration is pending."), planLabel, tribeLabel, output);
  function show() {
    tribeLabel.hidden = select.value !== "tribal";
    output.replaceChildren();
    const strategy = select.value;
    if (!pilotProfile(strategy)) return;
    if (strategy === "tribal" && !/^[A-Za-z][A-Za-z -]{0,40}$/.test(tribe.value.trim())) return;
    const plan = strategy === "tribal" ? { strategy, creatureType: tribe.value.trim() } : { strategy };
    const result = analyzerBeta(entries, plan);
    if (!result) {
      output.append(el("p", "Insufficient library evidence."));
      return;
    }
    const threat = result.threats[0].chance === null ? "No supported threat pattern detected." : "Chance of drawing a card with a detected finishing effect: " + result.threats.map((t) => "turn " + t.turn + " \xB7 " + t.chance + "%").join(", ") + ".";
    output.append(
      el("h3", "EverCraft Score beta \xB7 " + result.score + "/100"),
      el("p", result.counts.enablers + " plan enablers and " + result.counts.payoffs + " payoffs detected. The estimate uses " + result.measured + " of " + result.total + " metrics (" + result.coverage + "% of rubric weight), scaled to 100."),
      el("h3", "Power profile"),
      el("p", threat + " Assumes seven opening cards and one draw per turn. Winning turn remains unknown."),
      el("h3", "Commander Bracket"),
      el("p", "Assessed table-fit floor: Bracket " + bracket + ".")
    );
  }
  select.onchange = show;
  tribe.oninput = show;
  show();
}
export {
  mountAnalyzerBeta
};
