// Regression: prototype #696 saves bracket: null (and engine gcCount: null) on a manual
// Analyze while the Commander policy is not published. The Library/Home deck tile printed
// run.bracket directly, so the tile read "null Bracket". The tile must never print a
// non-integer bracket, must keep a stable bracket slot with label-first copy, and
// must not invent a bracket number. #696's policy gating (null bracket while unverified)
// is intentionally left unchanged.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");
const test = require("node:test");

const app = readFileSync(join(__dirname, "../app.js"), "utf8");
const start = app.indexOf("function ca(e,t){");
const end = app.indexOf("function pc(", start);
assert(start >= 0 && end > start, "deck tile renderer ca() is present");
const tileSource = app.slice(start, end);
const materialStart = app.indexOf("const libraryPaletteTexture=");
const materialEnd = app.indexOf("function Mn(){", materialStart);
assert(materialStart >= 0 && materialEnd > materialStart, "deck material helper is present");
const materialSource = app.slice(materialStart, materialEnd);
const ordinalSource = app.slice(app.indexOf("function commanderRunNumber("), app.indexOf("function commanderRecommendationTarget("));

const escape = v => String(v).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

function tile(run, { status = "current", complete = true, count = 100, options = { library: true }, verifiedOrdinal = null, history = null, savedProfile = false, currentPolicy = true, matchingInputs = true } = {}) {
  if(savedProfile&&run){
    run={...run,commanderPlayProfileKey:"profile",inputsKey:matchingInputs?JSON.stringify(["exact-list",{noInfinite:true},"profile"]):"changed",engine:{...run.engine,scoreEvidence:{version:"fixture-score"}}};
  }
  const deck = { id: "gisa", name: "Ghoulcaller Gisa: The Endless Horde", kind: "sample", cmd: ["ghoulcaller-gisa"], cards: {}, runs: run ? [run] : [] };
  const context = {
    Rt: () => ({}),
    deckCommanderCoverPresentation: () => null,
    qs: () => "#000000",
    atob, btoa,
    ue: () => run,
    Ht: () => status,
    currentCommanderRuntime: () => currentPolicy?{}:null,
    commanderSavedBracketSnapshot: () => savedProfile?history:null,
    currentScoreModel: "fixture-score",
    it: () => "exact-list",
    Nl: () => ({noInfinite:true}),
    commanderHistoricalBracket: () => history,
    commanderDisplayReport: () => verifiedOrdinal === null ? null : {minimumNotRuledOut:"verified",brackets:[{id:"verified",ordinal:verifiedOrdinal}]},
    deckCoverState: () => ({ count, complete }),
    Ae: () => ["Ghoulcaller Gisa"],
    Ft: () => [],
    ee: () => null,
    deckCoverPriceChip: () => '<span class="chip price">$724.20</span>',
    Ja: () => "",
    o: escape,
    decorativeDeckImage: () => "",
    deckCommanderLabel: () => "",
    commanderCoverCaption: () => "",
    h: { pins: [] },
    m: { pin: "", more: "" },
  };
  return runInNewContext(materialSource+"\n"+ordinalSource+"\n"+tileSource + "\nca(deck, options)", { ...context, deck, options });
}

const meta = html => (html.match(/<div class="dt-meta">([\s\S]*?)<\/div>/) || [])[1] ?? "";
const manual = extra => ({ manual: true, from: "engine", score: 78.7, ...extra });

test("Library tile never renders 'null Bracket' when the saved manual bracket is null (#696 inactive policy)", () => {
  const html = tile(manual({ bracket: null, engine: { gcCount: null, commanderPolicy: null } }));
  const m = meta(html);
  assert.doesNotMatch(html, /null/i, "no literal null leaks into the tile markup");
  assert.doesNotMatch(html, /undefined|NaN/);
  assert.match(m, /data-deck-bracket="unavailable"[^>]*>Bracket <b class="n">—<\/b>/, "stable unavailable slot never invents an ordinal");
  assert.match(m, /<b class="n">78\.7<\/b> EverCraft Score/, "the saved score chip is preserved");
  assert.match(m, /\$724\.20/, "the price chip is preserved");
});

test("Library tile reserves a truthful unavailable slot for undefined or non-integer bracket values", () => {
  for (const bracket of [undefined, "3", NaN, 2.5, {}]) {
    const html = tile(manual({ bracket }));
    assert.doesNotMatch(html, /null|undefined|NaN|object Object/i, "bracket " + String(bracket));
    assert.match(meta(html), /data-deck-bracket="unavailable"[^>]*>Bracket <b class="n">—<\/b>/, "bracket " + String(bracket));
  }
});

test("Library tile shows only a current verified bracket in label-first order", () => {
  for (const bracket of [1, 2, 3, 4, 5]) {
    const m = meta(tile(manual({ bracket }),{verifiedOrdinal:bracket}));
    assert.match(m, new RegExp('data-deck-bracket="current" aria-label="Bracket '+bracket+'" title="Bracket '+bracket+'">Bracket <b class="n">'+bracket+'</b></span><span class="chip" data-deck-score><b class="n">78\\.7</b> EverCraft Score</span>'));
  }
});

test("unverified historical saved bracket stays out of current Home and Library tiles",()=>{
  for(const bracket of [1,2,3,4,5]){
    assert.match(meta(tile(manual({bracket}))),/data-deck-bracket="unavailable"[^>]*>Bracket <b class="n">—<\/b>/);
    assert.doesNotMatch(meta(tile(manual({bracket}),{status:"stale",verifiedOrdinal:bracket})),/Bracket/);
    assert.match(meta(tile(manual({bracket:1}),{verifiedOrdinal:5})),/Bracket <b class="n">5<\/b>/);
  }
});

test("Home Last Opened tile uses the same null-safe bracket pill", () => {
  const html = tile(manual({ bracket: null }), { options: { lead: true, resume: true } });
  assert.match(html, /home-resume-tile/);
  assert.doesNotMatch(html, /null/i);
  assert.match(meta(html), /data-deck-bracket="unavailable"[^>]*>Bracket <b class="n">—<\/b>/);
});

test("draft and unanalyzed tiles are unchanged", () => {
  assert.match(meta(tile(null, { complete: false })), /<span class="chip draft"><b class="n">100<\/b> \/ 100 · Draft<\/span>/);
  const none = meta(tile(null, { status: "none" }));
  assert.doesNotMatch(none, /Bracket|EverCraft Score/);
});

test("while policy is inactive, manual analysis keeps the engine-computed bracket and Game Changers but clears policy-bound recommendations", () => {
  // Spec change (Jan 2, 2027): the Analysis tab shows the real computed bracket and
  // Game Changers count even when the protected policy is unavailable.
  const start = app.indexOf("a.commanderPolicy=null;\n    if(!Number.isInteger(a.bracket))a.bracket=null;");
  assert.ok(start >= 0, "policy-unavailable branch keeps computed bracket facts");
  const branch = app.slice(start, app.indexOf("}", start));
  assert.match(branch, /a\.bracketReasons=\[\];a\.upgrades=\[\];a\.synergyCandidates=\[\];a\.synergyFits=\[\];/);
  assert.doesNotMatch(branch, /a\.bracket=null;a\.gcCount=null/);
});

test("Home and Library explicitly label the historical verified ordinal, never as current",()=>{
  for(const options of [{library:true},{lead:true,resume:true}]){
    const html=tile(manual({bracket:null}),{options,history:{ordinal:4}});
    assert.match(meta(html),/data-deck-bracket="last" aria-label="Bracket 4 · Last verified" title="Bracket 4 · Last verified">Bracket <b class="n">4<\/b>/);
    assert.match(meta(html),/EverCraft Score/);
    assert.doesNotMatch(meta(tile(manual({bracket:null}),{status:"stale",options,history:{ordinal:4}})),/Bracket/);
  }
});

test("a delayed policy boot does not hide the exact saved score or last verified bracket, but changed inputs cannot inherit them",()=>{
 const opts={status:"stale",history:{ordinal:4},savedProfile:true,currentPolicy:false};
 const html=meta(tile(manual({bracket:4}),opts));
 assert.match(html,/data-deck-bracket="last" aria-label="Bracket 4 · Last verified" title="Bracket 4 · Last verified">Bracket <b class="n">4<\/b>/);
 assert.match(html,/78\.7<\/b> EverCraft Score/);
 assert.doesNotMatch(meta(tile(manual({bracket:4}),{...opts,matchingInputs:false})),/Bracket|EverCraft Score/);
 assert.doesNotMatch(meta(tile(manual({bracket:4}),{...opts,currentPolicy:true})),/Bracket|EverCraft Score/);
});

test("the exact same saved and current bracket/score use identical visible text and chip topology",()=>{
 const previous=meta(tile(manual({bracket:4}),{status:"stale",history:{ordinal:4},savedProfile:true,currentPolicy:false}));
 const current=meta(tile(manual({bracket:4}),{verifiedOrdinal:4}));
 assert.equal(previous.replace(/<[^>]+>/g,""),current.replace(/<[^>]+>/g,""));
 assert.equal(previous.replace(/data-deck-bracket="last" aria-label="Bracket 4 · Last verified" title="Bracket 4 · Last verified"/,'data-deck-bracket="current" aria-label="Bracket 4" title="Bracket 4"'),current);
});

test("Vincent compact uses actual count and existing draft state, never replaces Gallery metadata",()=>{
 for(const [count,complete] of [[0,false],[1,false],[4,false],[99,false],[100,true],[100,false],[101,false]]){
   const m=meta(tile(manual({bracket:4}),{count,complete,verifiedOrdinal:4}));
   const expected='<span class="chip dt-compact-count'+(complete?'':' draft')+'"><b class="n">'+count+'</b> / 100'+(complete?'':' · Draft')+'</span>';
   assert(m.includes(expected),'actual count and truthful draft semantics '+count+' '+complete);
   assert.equal((m.match(/dt-compact-count/g)||[]).length,1);
   if(complete){assert.match(m,/Bracket/);assert.match(m,/EverCraft Score/);assert.match(m,/\$724\.20/);}
 }
 const home=meta(tile(manual({bracket:4}),{options:{lead:true,resume:true},verifiedOrdinal:4}));
 assert.doesNotMatch(home,/dt-compact-count/);assert.match(home,/EverCraft Score/);
});
