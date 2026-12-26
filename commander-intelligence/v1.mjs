// Public, read-only projection over the existing EverCraft card catalog and rules
// classifiers. No I/O, private deck data, storage, analytics writes, or new ranking engine.
import {createCommanderEvidenceClassifier,STRATEGY_EVIDENCE_VERSION,MECHANIC_EVIDENCE_VERSION} from "./strategy-evidence.mjs";
export const SCHEMA = 1;
const DAY = 86400000;
const COLORS = "WUBRG";
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const DAY_TEXT = /^\d{4}-\d{2}-\d{2}$/;
const ELIGIBILITY = new Set(["solo", "optional-pair", "pair", "preview"]);
const PUBLIC_SOURCES = Object.freeze({
  catalog: "https://scryfall.com/docs/api/bulk-data",
  releases: "https://scryfall.com/docs/api",
  rules: "https://magic.wizards.com/en/rules",
  firstPaperReleases: "https://scryfall.com/docs/api/bulk-data"
});
const EXTERNAL = Object.freeze({
  commanderPopularity: ["authorization-required", "No approved commander-specific public dataset"],
  commanderTrending: ["authorization-required", "Requires comparable authorized dated commander-specific samples"],
  overallCardPopularity: ["authorization-required", "Scryfall carries edhrec_rank; downstream display/analytics scope is not confirmed"],
  competitiveMeta: ["authorization-required", "No approved tournament ingestion/derived public analytics agreement"],
  communityPopularity: ["unavailable", "No admitted opt-in public aggregate dataset"],
  expandedComboCoverage: ["authorization-required", "New Commander Spellbook data use requires written clarification"]
});
export const COLOR_IDENTITIES = Object.freeze(Array.from({length: 32}, (_, mask) =>
  [...COLORS].filter((_, i) => mask & (1 << i)).join("") || "C"));
export function colorIdentity(colors) {
  if (!Array.isArray(colors) || colors.some(c => typeof c!=="string" || c.length!==1 || !COLORS.includes(c)) ||
      new Set(colors).size !== colors.length) return null;
  return [...COLORS].filter(c => colors.includes(c)).join("") || "C";
}
const id = value => typeof value === "string" && UUID.test(value) ? value.toLowerCase() : null;
function validDate(value) {
  if (typeof value !== "string" || !DAY_TEXT.test(value)) return null;
  const ms = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? value : null;
}
function revisionDate(revision) {
  if (typeof revision !== "string" || !/^\d{14}$/.test(revision)) return null;
  const [, y, m, d, h, min, s] = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(revision);
  const value = `${y}-${m}-${d}T${h}:${min}:${s}Z`;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,19) === value.slice(0,19) ? value : null;
}
function freshness(verifiedAt, now, maxAge, source) {
  const ms = Date.parse(verifiedAt ?? "");
  if (!Number.isFinite(ms) || ms > now + 5 * 60000) return {status:"unavailable",asOf:null,source};
  return {status:now-ms>maxAge?"stale":"current",asOf:verifiedAt,source};
}
// Strict optional 90-day evidence from the already validated default-cards
// daily stream. Unknown or corrupt evidence never invalidates the live release
// lane. Revocation overrides any retained data; freshness is independent.
function* firstPaperEvidence(input, now, today, revoked) {
  const source=PUBLIC_SOURCES.firstPaperReleases;
  const unavailable=(status="unavailable")=>({receipt:{status,asOf:null,source,coverage:"unavailable",windowStart:null,windowEnd:null},records:new Map()});
  if(revoked)return unavailable("revoked");
  const exact=(obj,keys)=>obj&&typeof obj==="object"&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
  if(!exact(input,["schema","source","asOf","windowStart","windowEnd","coverage","rows"])||input.schema!==1||
     input.source!=="scryfall-default-cards"||!["complete","partial"].includes(input.coverage)||
     !Array.isArray(input.rows)||input.rows.length>5000||!validDate(input.windowStart)||!validDate(input.windowEnd)||
     input.windowEnd>today||Date.parse(input.windowEnd)-Date.parse(input.windowStart)!==89*DAY||
     typeof input.asOf!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(input.asOf)) return unavailable();
  const receipt=freshness(input.asOf,now,2*DAY,source);
  if(receipt.status==="unavailable"||!validDate(input.asOf.slice(0,10))||new Date(input.asOf).toISOString().slice(0,19)!==input.asOf.slice(0,19)||Math.abs(Date.parse(input.asOf)-Date.parse(input.windowEnd))>4*DAY)return unavailable();
  const records=new Map();
  for(const row of input.rows){
    yield;
    if(!exact(row,["oracleId","earliestPaperDate","firstNonReprintPrintingId"]))return unavailable();
    const oracle=id(row.oracleId),date=validDate(row.earliestPaperDate),printing=id(row.firstNonReprintPrintingId);
    if(!oracle||row.oracleId!==oracle||records.has(oracle)||
       (row.earliestPaperDate!==null&&(!date||date>input.windowEnd))||
       (row.firstNonReprintPrintingId!==null&&(!printing||row.firstNonReprintPrintingId!==printing||!date)))return unavailable();
    records.set(oracle,{date,printing});
  }
  return {receipt:{...receipt,coverage:input.coverage,windowStart:input.windowStart,windowEnd:input.windowEnd},records};
}
function firstReleaseFor(oracle, feed, daily, today) {
  const fromFeed=feed&&!feed.conflict&&feed.date<=today?feed.date:null;
  const proof=daily.get(oracle);
  if(!proof)return {date:fromFeed,source:fromFeed?"release-feed":null,printingId:null};
  // A full-history candidate with unknown earliest or no explicit non-reprint
  // evidence must not be promoted by a conflicting recent feed. If the live
  // feed claims an even earlier date than the older complete snapshot, do not
  // manufacture an authoritative answer from the disagreement.
  if(!proof.date||!proof.printing||(fromFeed&&fromFeed<proof.date)||feed?.conflict)return {date:null,source:null,printingId:null};
  return {date:proof.date,source:"scryfall-default-cards",printingId:proof.printing};
}
const cleanTerms = values => Array.isArray(values)
  ? [...new Set(values.filter(v=>typeof v==="string"&&v.trim()).map(v=>v.trim()))].sort() : [];
// Oracle type line, not a tribal affinity prediction. Face types stay distinct.
function creatureTypes(typeLine) {
  const results=[];
  for (const face of String(typeLine || "").split("//")) {
    const [types,subtypes] = face.split("—",2);
    if (!/\bCreature\b/.test(types) && !/\bKindred\b/.test(types)) continue;
    if (!subtypes) continue;
    // Time Lord is a single Magic creature subtype; hyphenated names remain intact.
    results.push(...(subtypes.trim().match(/Time Lord|[^\s]+/g) || []));
  }
  return cleanTerms(results);
}
function normalizeOracle(row) {
  const oid=id(row?.oracle_id);
  if (!oid || typeof row.name!=="string" || !row.name.trim() ||
      typeof row.type_line!=="string" || colorIdentity(row.color_identity)===null ||
      row.legal_commander!=="legal") return null;
  const faces=Array.isArray(row.faces)?row.faces.map(face=>({
    n:face.name,tl:face.type_line,ot:face.oracle_text,mc:face.mana_cost,
    pt:face.power!=null&&face.toughness!=null?`${face.power}/${face.toughness}`:""
  })):[];
  return {n:row.name,s:oid,oid,tl:row.type_line,ot:typeof faces[0]?.ot==="string"?faces[0].ot:row.oracle_text||"",ci:row.color_identity,
    kw:cleanTerms(row.keywords),mv:row.cmc,mc:row.mana_cost,legal:"legal",faces,
    pt:row.power!=null&&row.toughness!=null?`${row.power}/${row.toughness}`:faces[0]?.pt||"",
    layout:row.layout,preview:false,usd:Number.isFinite(row.price)&&row.price>=0?row.price:null};
}
// Independent, intentionally narrow mana-loop proofs. These are derived from
// admitted Oracle text + mana arithmetic, not an imported combo database.
// Exact full-text guards make a future rules-text change withhold the proof
// until the family is reviewed again. The existing deck combo checker is not
// replaced: these are public commander build-around candidates, not deck matches.
const OWN_COMBO_SCOPE="reviewed-self-untap-and-aura-mana-loops-v1";
const MAX_OWN_MANA_PIECES=64;
const ownComboRules=Object.freeze({
  "8d11aa49-d4cd-48b1-aa0f-8548fa733416":{kind:"bonus",lines:[
    "Whenever you tap a nonland permanent for mana, add one mana of any type that permanent produced.",
    "{5}{G}{U}: Look at the top five cards of your library. You may put a non-Human creature card from among them onto the battlefield. Put the rest on the bottom of your library in a random order."
  ],ability:0},
  "7b515c56-7b1e-42a8-82b0-1b30201fb162":{kind:"discount",lines:[
    "Companion — Each permanent card in your starting deck has an activated ability. (If this card is your chosen companion, you may put it into your hand from outside the game for {3} as a sorcery.)",
    "Abilities you activate that aren't mana abilities cost {2} less to activate. This effect can't reduce the mana in that cost to less than one mana.",
    "{1}, {T}: Target creature can't block this turn."
  ],ability:1},
  "a9946ea0-bf0e-4c9c-a3c6-21337a5029ab":{kind:"aura",lines:[
    "Deathtouch","{T}: Add two mana of any one color.",
    "Whenever you cast a spell with {X} in its mana cost, create a 0/0 green Hydra creature token, then put X +1/+1 counters on it."
  ],ability:1,gain:"U",produced:"{U}{U}",creatureGate:null},
  "caeb39ee-f0bb-4305-9e8b-b30ba0a74c78":{kind:"aura",lines:[
    "Arixmethes enters tapped with five slumber counters on it.",
    "As long as Arixmethes has a slumber counter on it, it's a land. (It's not a creature.)",
    "Whenever you cast a spell, you may remove a slumber counter from Arixmethes.",
    "{T}: Add {G}{U}."
  ],ability:3,gain:"G",produced:"{G}{U}",creatureGate:"Arixmethes has no slumber counters and is a creature."}
});
const ownAuraRules=Object.freeze({
  "03d32ace-dd99-48c6-bcae-9b915d041aef":[
    "Enchant creature","{U}: Tap enchanted creature.","{U}: Untap enchanted creature."],
  "ada2f380-bca7-4d64-9587-bab11c776ba8":[
    "Enchant creature","{U}: Untap enchanted creature.","{U}: Enchanted creature gains flying until end of turn.",
    "{U}: Enchanted creature gains shroud until end of turn. (It can't be the target of spells or abilities.)",
    "{1}: Enchanted creature gets +1/-1 or -1/+1 until end of turn."]
});
const oracleLines=card=>String(card?.ot||"").replace(/’/g,"'").trim().split(/\r?\n/);
const sameLines=(a,b)=>a.length===b.length&&a.every((line,i)=>line===b[i]);
const ordinaryFace=card=>card?.layout==="normal"&&card.faces.length===0;
function ownManaPiece(card){
  if(!ordinaryFace(card))return null;
  if(card.tl==="Artifact"&&colorIdentity(card.ci)==="C"){
    const lines=oracleLines(card),noUntap="This artifact doesn't untap during your untap step.";
    const actions=lines.filter(line=>line!==noUntap&&line!==card.n+" doesn't untap during your untap step.");
    if(actions.length!==2||lines.length>3)return null;
    const tap=/^\{T\}: Add ((?:\{C\}){2,8})\.$/.exec(actions[0]);
    const untap=/^\{([1-9])\}: Untap (.+)\.$/.exec(actions[1]);
    if(!tap||!untap||!["this artifact",card.n].includes(untap[2]))return null;
    return {kind:"rock",card,produced:tap[1].length/3,cost:Number(untap[1]),tap:actions[0],untap:actions[1]};
  }
  const aura=ownAuraRules[card.oid];
  if(aura&&card.tl==="Enchantment — Aura"&&colorIdentity(card.ci)==="U"&&sameLines(oracleLines(card),aura))
    return {kind:"aura",card,untap:"{U}: Untap enchanted creature."};
  return null;
}
function createOwnManaLoop(commander,rule,piece){
  const card=piece.card;
  const setup=["Control both permanents on the battlefield."],steps=[],oracleEvidence=[
    {oracleId:commander.oid,clause:rule.lines[rule.ability]},
    {oracleId:card.oid,clause:piece.untap}
  ];
  let netSymbol,netAmount;
  if(rule.kind==="aura"){
    if(piece.kind!=="aura"||!commander.ci.includes("U"))return null;
    setup.push(card.n+" is attached to "+commander.n+".",commander.n+" is untapped and can activate its tap ability (controlled continuously since your turn began, or has haste).");
    if(rule.creatureGate)setup.push(rule.creatureGate);
    netSymbol=rule.gain;netAmount=1;
    steps.push("Tap "+commander.n+" for "+rule.produced+".","Spend {U} to activate "+card.n+"'s untap ability and let it resolve.","Repeat with the extra {"+netSymbol+"} left in your mana pool.");
  }else{
    if(piece.kind!=="rock")return null;
    const produced=piece.produced+(rule.kind==="bonus"?1:0),cost=rule.kind==="discount"?Math.max(1,piece.cost-2):piece.cost;
    netSymbol="C";netAmount=produced-cost;
    if(netAmount<=0)return null;
    setup.push(card.n+" is untapped and noncreature, and its abilities can be activated.");
    oracleEvidence.push({oracleId:card.oid,clause:piece.tap});
    steps.push("Tap "+card.n+" for "+produced+" colorless mana"+(rule.kind==="bonus"?" including the extra mana from "+commander.n:"")+".");
    steps.push("Spend {"+cost+"} to activate "+card.n+"'s untap ability"+(rule.kind==="discount"?", after "+commander.n+"'s cost reduction":"")+", then let it resolve.");
    steps.push("Repeat with "+netAmount+" additional colorless mana each time.");
  }
  setup.push("No other effect prevents the activation, untap, mana production or payment.");
  const part=(c,command)=>({name:c.n,oracleId:c.oid,quantity:1,commander:command,zones:["B"],face:null,states:{}});
  return {id:"evercraft-mana-loop-v1:"+[commander.oid,card.oid].sort().join("+"),method:OWN_COMBO_SCOPE,
    cards:[commander.n,card.n],parts:[part(commander,true),part(card,false)],prerequisites:setup,
    detail:"Arbitrarily large "+(netSymbol==="C"?"colorless":netSymbol==="U"?"blue":"green")+" mana",
    netMana:{symbol:netSymbol,amount:netAmount},steps,oracleEvidence,source:PUBLIC_SOURCES.rules};
}
const cardTypeLines=card=>[card?.tl,...(Array.isArray(card?.faces)?card.faces:[]).map(f=>f?.tl)].filter(Boolean);
// The existing partner parser reads top-level name and rules. For a DFC the
// command zone uses the front, not a combined display name or reverse Oracle
// text. Keep the public Oracle row/printing identity unchanged.
const commandFace=card=>{
  const front=Array.isArray(card?.faces)?card.faces[0]:null;
  return front?{...card,n:typeof front.n==="string"&&front.n?front.n:card.n,
    ot:typeof front.ot==="string"?front.ot:card.ot}:card;
};
function project(card, classify, source, recency, deriveEvidence, releaseSource=null, firstPrintingId=null) {
  const oracleId=id(card?.oid), color=colorIdentity(card?.ci);
  if (!oracleId || !color || typeof card.n!=="string" || !card.n.trim()) return null;
  const eligibility=classify.eligibility(commandFace(card));
  if (!ELIGIBILITY.has(eligibility)) return null;
  const potential=classify.potential(card);
  const typeLines=cardTypeLines(card);
  const evidence=deriveEvidence(card);
  return {oracleId,name:card.n,colorIdentity:color,eligibility,
    creatureTypes:cleanTerms(typeLines.flatMap(creatureTypes)),
    mechanics:cleanTerms(card.kw),
    strategies:cleanTerms([...cleanTerms(classify.tags(card)),...evidence.strategy.map(item=>item.label)]),
    tribalAffinity:cleanTerms([...cleanTerms(classify.tribes(card)),...evidence.typeSupport.map(item=>item.type)]),
    strategyEvidence:evidence.strategy,tribalEvidence:evidence.typeSupport,mechanicEvidence:evidence.mechanicSupport,
    buildAround:potential?.high===true,focused:potential?.hidden===true,
    evidence:Array.isArray(potential?.evidence)?potential.evidence.map(({axis,label,clause})=>({axis,label,clause})):[],
    firstReleaseDate:recency,firstReleaseSource:releaseSource,firstReleasePrintingId:firstPrintingId,source,
    referencePriceUSD:Number.isFinite(card.usd)&&card.usd>=0?card.usd:null,
    commanderPopularity:null,commanderTrending:null,overallCardPopularity:null,competitiveMeta:null};
}
// Inputs must be public records from the existing validated loader + release feed,
// never commanderLocalPool(), account decks, h.cardDB, or a personalized recommendation result.
// classify is the existing engine (commanderEligibility, commanderTags,
// commanderTribeTerms, commanderPotential, and nr), not a replacement classifier.
function* buildSteps({
  catalogCards=[],catalogRevision=null,releaseCards=[],releaseAsOf=null,firstPaperReleases=null,
  rulesVerifiedAt=null,now=Date.now(),today=new Date(now).toISOString().slice(0,10),
  revokedSources=[],classify
}={}) {
  if (!Number.isFinite(now) || !validDate(today) || !classify ||
      ["eligibility","tags","tribes","potential","pair"].some(k=>typeof classify[k]!=="function"))
    throw new TypeError("Existing Commander engine callbacks and clock required");
  if (!Array.isArray(catalogCards) || !Array.isArray(releaseCards) || !Array.isArray(revokedSources) ||
      revokedSources.some(source=>!["scryfall","wizards"].includes(source))) throw new TypeError("Public snapshots and trusted source restrictions required");
  const catalog=freshness(revisionDate(catalogRevision),now,2*DAY,PUBLIC_SOURCES.catalog);
  const releaseDay=validDate(releaseAsOf);
  const releases=freshness(releaseDay&&releaseDay+"T00:00:00Z",now,2*DAY,PUBLIC_SOURCES.releases);
  const rules=freshness(rulesVerifiedAt,now,DAY,PUBLIC_SOURCES.rules);
  // A disclosed revocation takes precedence over a retained snapshot. This is a
  // deny-only input, not a way to grant/enable an external provider.
  const stopCards=revokedSources.includes("scryfall")||revokedSources.includes("wizards");
  if(stopCards){for(const info of [catalog,releases])Object.assign(info,{status:"revoked",asOf:null});}
  if(revokedSources.includes("wizards"))Object.assign(rules,{status:"revoked",asOf:null});
  const firstPaper=yield* firstPaperEvidence(firstPaperReleases,now,today,stopCards);
  const records=new Map(), invalid=new Set(), released=new Map(), previews=new Map();
  let malformed=0;
  // A recent reprint cannot become a "new commander". Conflicting identity/date
  // data is not recency evidence. Never infer an original release from an Oracle
  // bulk record's selected printing date.
  if (!stopCards && releases.status!=="unavailable") for (const card of releaseCards) {
    yield;
    const oid=id(card?.oid), date=validDate(card?.released);
    if (!oid || !date || card.relState!=="confirmed" || card.reprint!==false) continue;
    const dest=card.preview===true?previews:released;
    const old=dest.get(oid);
    if (old && old.date!==date) dest.set(oid,{conflict:true});
    else if (!old) dest.set(oid,{date,card});
  }
  if (!stopCards && catalog.status!=="unavailable") for (const row of catalogCards) {
    yield;
    const card=normalizeOracle(row);
    if (!card) { malformed++; continue; }
    if (records.has(card.oid)) { invalid.add(card.oid); continue; }
    records.set(card.oid,card);
  }
  for(const oid of invalid)records.delete(oid);
  catalog.coverage=["unavailable","revoked"].includes(catalog.status)?"unavailable":catalogCards.length>=20000&&!invalid.size&&!malformed?"complete":"partial";
  // Build the type-support vocabulary from the same validated public catalog,
  // not a static list or the personal deck pool. Yield between records.
  const observedTypes=new Set(),observedMechanics=new Set(),ownManaPieces=[];
  let ownManaOverflow=false;
  const takeTypes=card=>{for(const line of cardTypeLines(card))for(const type of creatureTypes(line))observedTypes.add(type);
    for(const mechanic of cleanTerms(card.kw))observedMechanics.add(mechanic);};
  for(const card of records.values()){yield;takeTypes(card);const piece=ownManaPiece(card);
    if(piece){if(ownManaPieces.length<MAX_OWN_MANA_PIECES)ownManaPieces.push(piece);else ownManaOverflow=true;}}
  for(const lane of [released,previews])for(const [oid,evidence] of lane){yield;if(!invalid.has(oid)&&!evidence.conflict)takeTypes(evidence.card);}
  const deriveEvidence=createCommanderEvidenceClassifier(observedTypes,observedMechanics);
  const rows=[], byId=new Map();
  for (const [oid,card] of records) {
    yield;
    // A contradictory preview for an existing public Oracle identity does not
    // replace the released catalog record.
    const first=firstReleaseFor(oid,released.get(oid),firstPaper.records,today);
    const projected=project(card,classify,"catalog",first.date,deriveEvidence,first.source,first.printingId);
    if (!projected || projected.eligibility==="preview") continue;
    rows.push(projected);byId.set(oid,{card,row:projected});
  }
  for (const [oid,evidence] of released) {
    yield;
    if (records.has(oid) || invalid.has(oid) || evidence.conflict || evidence.date>today) continue;
    const first=firstReleaseFor(oid,evidence,firstPaper.records,today);
    const projected=project(evidence.card,classify,"release-feed",first.date,deriveEvidence,first.source,first.printingId);
    if (!projected || projected.eligibility==="preview") continue;
    rows.push(projected);byId.set(oid,{card:evidence.card,row:projected});
  }
  for (const [oid,evidence] of previews) {
    yield;
    if (records.has(oid) || invalid.has(oid) || evidence.conflict || evidence.date<=today || firstPaper.records.has(oid)) continue;
    const projected=project(evidence.card,classify,"release-feed",evidence.date,deriveEvidence,"release-feed",null);
    if (!projected || projected.eligibility!=="preview") continue;
    rows.push(projected);byId.set(oid,{card:evidence.card,row:projected});
  }
  // Deterministic and repeatable. No rank disguised as alphabetical order.
  rows.sort((a,b)=>a.name.localeCompare(b.name,"en")||a.oracleId.localeCompare(b.oracleId,"en"));
  const index={
    colorIdentity:Object.fromEntries(COLOR_IDENTITIES.map(key=>[key,[]])),
    creatureType:Object.create(null),mechanic:Object.create(null),strategy:Object.create(null),tribalSupport:Object.create(null),mechanicSupport:Object.create(null)
  };
  for(const row of rows){
    yield;
    index.colorIdentity[row.colorIdentity].push(row.oracleId);
    for(const [field,keys] of [["creatureType",row.creatureTypes],["mechanic",row.mechanics],["strategy",row.strategies],["tribalSupport",row.tribalEvidence.map(item=>item.type)],["mechanicSupport",row.mechanicEvidence.map(item=>item.mechanic)]])
      for(const key of keys)(index[field][key]??=[]).push(row.oracleId);
  }
  // Use the very same pair validator for exact validation and discovery.
  // The readiness check is shared; release-feed-only candidates require their
  // own current verified lane. No quadratic pair table or provider query.
  const pairReady=()=>rules.status==="current"&&catalog.status==="current"&&catalog.coverage==="complete";
  const combinedColor=(first,second)=>colorIdentity([...new Set([...first.card.ci,...second.card.ci])]);
  function checkPair(first,second,releaseCurrent=releases.status==="current") {
    if(!pairReady())return {status:"unavailable",valid:null};
    if(!first||!second||first===second||[first,second].some(x=>x.row.eligibility==="preview"))return {status:"current",valid:false};
    if([first,second].some(x=>x.row.source==="release-feed")&&!releaseCurrent)return {status:"unavailable",valid:null};
    const result=classify.pair(commandFace(first.card),commandFace(second.card));
    return {status:"current",valid:result?.ok===true,rule:result?.ok===true?result.rule??null:null,
      label:result?.ok===true?result.label??null:null,colorIdentity:result?.ok===true?combinedColor(first,second):null};
  }
  // Query one selected commander against the verified rows, including solo
  // commanders who legally pair with another card (e.g. Doctor's companion).
  // Current-generation guard is a trusted service/route callback, never a
  // preference or an override of provider/rules authorization. Abort on nav.
  async function partnerCandidates(oracleId,{combinedColorIdentity=null,isCurrent,clock=Date.now,signal,
      yieldControl=()=>new Promise(resolve=>setTimeout(resolve,0)),sliceMs=5}={}) {
    const empty=(reason)=>({status:"unavailable",reason,oracleId:id(oracleId),coverage:"unavailable",candidates:null});
    const abort=()=>{if(signal?.aborted)throw signal.reason??new Error("Commander partner lookup canceled");};
    if(combinedColorIdentity!==null&&!COLOR_IDENTITIES.includes(combinedColorIdentity))throw new TypeError("Exact combined color identity required");
    if(!Number.isFinite(sliceMs)||sliceMs<=0||sliceMs>8||typeof yieldControl!=="function"||typeof clock!=="function")throw new TypeError("Invalid bounded partner lookup");
    const current=()=>{
      abort();
      if(typeof isCurrent!=="function"||!pairReady())return false;
      let currentTime;
      try {if(isCurrent()!==true)return false;currentTime=clock();}catch{return false;}
      return Number.isFinite(currentTime)&&currentTime>=now-5*60000&&
        freshness(catalog.asOf,currentTime,2*DAY,PUBLIC_SOURCES.catalog).status==="current"&&
        freshness(rules.asOf,currentTime,DAY,PUBLIC_SOURCES.rules).status==="current";
    };
    const releaseCurrent=()=>{
      let t;
      try{t=clock();}catch{return false;}
      return Number.isFinite(t)&&releases.status==="current"&&freshness(releases.asOf,t,2*DAY,PUBLIC_SOURCES.releases).status==="current";
    };
    if(!current())return empty("source-or-policy-not-current");
    const selected=byId.get(id(oracleId));
    if(!selected||selected.row.eligibility==="preview")return empty("selected-commander-not-eligible");
    const feedReady=releaseCurrent();
    if(selected.row.source==="release-feed"&&!feedReady)return empty("selected-release-not-current");
    const candidates=[];
    let complete=feedReady, start=performance.now();
    for(const row of rows) {
      abort();
      if(performance.now()-start>=sliceMs){
        await yieldControl();
        if(!current()||feedReady!==releaseCurrent())return empty("source-or-policy-changed");
        start=performance.now();
      }
      const other=byId.get(row.oracleId);
      if(other===selected||row.eligibility==="preview")continue;
      if(row.source==="release-feed"&&!feedReady)continue;
      if(combinedColorIdentity!==null&&combinedColor(selected,other)!==combinedColorIdentity)continue;
      let result;
      try{result=checkPair(selected,other,feedReady);}catch{return empty("pair-validator-unavailable");}
      if(result.status!=="current") {complete=false;continue;}
      if(!result.valid)continue;
      // Every offered pair includes the actual rule evidence from the existing
      // validator. Withhold any incomplete proof rather than invent a label.
      if(typeof result.rule!=="string"||!result.rule.trim()||result.colorIdentity===null){complete=false;continue;}
      candidates.push({oracleId:row.oracleId,name:row.name,rule:result.rule,
        label:typeof result.label==="string"?result.label:null,combinedColorIdentity:result.colorIdentity});
    }
    if(!current()||feedReady!==releaseCurrent())return empty("source-or-policy-changed");
    return {status:complete?"current":"partial",reason:complete?null:"release-lane-or-pair-evidence-incomplete",
      oracleId:selected.row.oracleId,coverage:complete?"verified-catalog-and-release-feed":"verified-catalog-or-partial-evidence",
      candidates};
  }
  function ownComboCandidates(oracleId,{isCurrent,clock=Date.now}={}){
    const selectedId=id(oracleId),receipt={method:OWN_COMBO_SCOPE,catalogAsOf:catalog.asOf,rulesAsOf:rules.asOf,
      catalogRevision:stopCards?null:catalogRevision,coverage:"one-reviewed-mana-loop-family; not comprehensive",
      sources:[PUBLIC_SOURCES.catalog,PUBLIC_SOURCES.rules]};
    const unavailable=(reason,status="unavailable")=>({...receipt,status,reason,oracleId:selectedId,candidates:null});
    if(stopCards)return unavailable("source-revoked","revoked");
    if(typeof isCurrent!=="function"||typeof clock!=="function"||typeof classify.legal!=="function")return unavailable("trusted-source-and-legality-check-required");
    const sourceStatus=()=>{
      try{
        const t=clock();
        if(isCurrent()!==true||!Number.isFinite(t)||t<now-5*60000)return "unavailable";
        const statuses=[catalog.status,rules.status,
          freshness(catalog.asOf,t,2*DAY,PUBLIC_SOURCES.catalog).status,
          freshness(rules.asOf,t,DAY,PUBLIC_SOURCES.rules).status];
        return statuses.includes("unavailable")?"unavailable":statuses.includes("stale")?"stale":"current";
      }catch{return "unavailable";}
    };
    // Keep the raw prior authorized catalog for ordinary browsing, but do not
    // present a new conditional legality proof from stale rules or a stale catalog.
    const state=sourceStatus();
    if(state!=="current")return unavailable("source-or-policy-not-current",state);
    const found=byId.get(selectedId),rule=ownComboRules[selectedId];
    if(!found||found.row.source!=="catalog"||!["solo","optional-pair"].includes(found.row.eligibility))return unavailable("selected-commander-not-eligible");
    const card=found.card;
    if(!rule)return unavailable("outside-reviewed-proof-family");
    if(ownManaOverflow)return unavailable("proof-piece-bound-exceeded");
    if(!ordinaryFace(card)||!sameLines(oracleLines(card),rule.lines))return unavailable("reviewed-oracle-text-changed");
    try{
      if(classify.legal(card,"commander")!=="legal")return unavailable("selected-commander-legality-not-verified");
      const candidates=[];
      let partial=catalog.coverage!=="complete";
      for(const piece of ownManaPieces){
        if(piece.card.oid===selectedId||!piece.card.ci.every(color=>card.ci.includes(color)))continue;
        const variant=createOwnManaLoop(card,rule,piece);
        if(!variant)continue;
        const legality=classify.legal(piece.card,"deck");
        if(legality==="banned")continue;
        if(legality!=="legal"){partial=true;continue;}
        candidates.push(variant);
      }
      const latest=sourceStatus();
      if(latest!=="current")return unavailable("source-or-policy-changed",latest);
      candidates.sort((a,b)=>a.cards[1].localeCompare(b.cards[1],"en")||a.id.localeCompare(b.id,"en"));
      return {...receipt,status:partial?"partial":"current",reason:partial?"catalog-or-card-legality-incomplete":null,oracleId:selectedId,candidates};
    }catch{return unavailable("legality-validator-unavailable");}
  }
  const external=Object.fromEntries(Object.entries(EXTERNAL).map(([key,[status,reason]])=>[key,{status,reason,asOf:null,data:null}]));
  return {schema:SCHEMA,strategyEvidenceVersion:STRATEGY_EVIDENCE_VERSION,mechanicEvidenceVersion:MECHANIC_EVIDENCE_VERSION,sources:{catalog:{...catalog,revision:stopCards?null:catalogRevision},releases:{...releases,knownReleasedWindowDays:30},firstPaperReleases:firstPaper.receipt,rules},
    external,rows,index,
    recent:rows.filter(r=>r.eligibility!=="preview"&&r.firstReleaseDate&&now-Date.parse(r.firstReleaseDate)<=90*DAY)
      .sort((a,b)=>b.firstReleaseDate.localeCompare(a.firstReleaseDate)).map(r=>r.oracleId),
    upcoming:rows.filter(r=>r.eligibility==="preview").sort((a,b)=>a.firstReleaseDate.localeCompare(b.firstReleaseDate)).map(r=>r.oracleId),
    // On-demand only; no quadratic eager pair matrix or new network work.
    // A stale/unavailable official-policy receipt cannot authorize new pairings.
    pairing(a,b){
      // Preserve the existing synchronous return shape. Consumers must discard
      // the model when its exact source/policy generation changes.
      const {label,...result}=checkPair(byId.get(id(a)),byId.get(id(b)));
      return result;
    },
    partnerCandidates,ownComboCandidates
  };
}

// Synchronous entry is for tests/isolated workers, never the rendering thread.
export function buildCommanderIntelligence(inputs) {
  const steps=buildSteps(inputs);
  let result;do { result=steps.next(); } while (!result.done);
  return result.value;
}
// Same implementation, cooperatively sliced on the foreground route. No idle
// polling, no permanent timer, no duplicate network work. Cancel on navigation
// or a changed catalog/policy generation.
export async function buildCommanderIntelligenceAsync(inputs,{signal,yieldControl=()=>new Promise(resolve=>setTimeout(resolve,0)),sliceMs=5}={}) {
  if (!Number.isFinite(sliceMs) || sliceMs<=0 || sliceMs>8 || typeof yieldControl!=="function") throw new TypeError("Invalid bounded work slice");
  const steps=buildSteps(inputs);
  let result,start=performance.now();
  try {
    while (true) {
      if (signal?.aborted) throw signal.reason ?? new Error("Commander projection canceled");
      result=steps.next();
      if(result.done)return result.value;
      if(performance.now()-start>=sliceMs){await yieldControl();start=performance.now();}
    }
  } finally { steps.return(); }
}
