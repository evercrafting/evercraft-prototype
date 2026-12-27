// EverCraft's independent mechanical fit model. Public Oracle facts only.
// No popularity, price, historical rankings, LLM calls or external deck data.
export const SYNERGY_MODEL = 3;
const cache = new WeakMap();
const event = {
  token: "token production", creatureToken: "creature tokens", treasure: "Treasure tokens",
  artifactToken: "artifact tokens", creatureEntry: "creatures entering", artifactEntry: "artifacts entering",
  enchantmentEntry: "enchantments entering", legendaryEntry: "legendary permanents entering",
  death: "your creature deaths", tokenDeath: "your creature-token deaths", nontokenDeath: "nontoken creature deaths",
  sacrifice: "creatures to sacrifice", artifactSacrifice: "artifacts to sacrifice",
  artifactCreatureETB: "creature or artifact enter triggers", legendaryArtifactETB: "legendary or artifact enter/leave triggers",
  attackTrigger: "attack triggers", creatureAttack: "creatures attacking", equippedAttack: "equipped attackers",
  equipment: "Equipment", aura: "Auras", instSorcery: "instant and sorcery spells",
  noncreatureSpell: "noncreature spells", artifactCast: "artifact spells", enchantmentCast: "enchantment spells",
  creatureCast: "creature spells", landEntry: "lands entering", counter: "+1/+1 counters",
  life: "life gain", drain: "opponents losing life", discard: "cards discarded",
  mill: "cards put into your graveyard", spellGraveyard: "instant or sorcery cards in your graveyard",
  draw: "cards drawn", exileCast: "spells cast from exile", tapAbility: "tap abilities",
  blink: "enter-the-battlefield abilities", creatureRecursion: "creature cards in your graveyard",
  zombie: "Zombies", angelDemonDragon: "Angels, Demons or Dragons",
};
const clean = value => String(value || "").replace(/\([^)]*\)/g, "").trim();
const cardName = card => String(card?.name || card?.n || "");
const normalizeName = name => String(name).toLocaleLowerCase().replace(/[’']/g, "").trim();
const identity = card => card.oracle_id || card.oid || normalizeName(cardName(card));
const topic = (key) => event[key] || key.replace(/^tribal:/, "") + " creatures";
const typeLine = card => String(card.type_line || card.tl || "");
const rulesText = card => String(card.oracle_text || card.ot || "");
// The reverse of a transforming permanent is not an independently castable card.
// Split/modal faces can be chosen, but never assume both are present together.
function castableFaces(card) {
  const faces = card.faces || card.card_faces;
  if (Array.isArray(faces) && faces.length) {
    return /^(modal_dfc|split|adventure)$/.test(card.layout || "") ? faces : faces.slice(0, 1);
  }
  return [card];
}
function addFact(map, key, clause, weight, conditional = false) {
  const fact = { key, clause: clean(clause).slice(0, 175), weight, conditional };
  if (!map.has(key) || map.get(key).weight < weight) map.set(key, fact);
}
function ownCreate(text) {
  return /(?:^|[;:.]\s*|,\s*|\byou (?:may )?)create\b/i.test(text) &&
    !/\b(?:opponent|opponents|target player|that player|its controller|each player)\s+(?:may\s+)?creates?\b/i.test(text);
}
const payoffRules = [
  ["token", /(?:tokens? (?:would be created|you create|under your control)|you create (?:one or more|a|an) tokens?)[^.]{0,110}(?:twice|three times|additional)|whenever (?:you create|one or more tokens? (?:enter|are created))/i, 5],
  ["creatureToken", /(?:whenever (?:a|another|one or more) creature tokens? (?:you control )?(?:enters?|are created)|creature tokens? you control (?:get|have|gain)|for each creature token you control)/i, 4],
  ["artifactToken", /(?:artifact tokens? you control (?:get|have|gain)|whenever (?:a|another|one or more) artifact tokens? (?:enters?|are created))/i, 4],
  ["creatureEntry", /whenever (?:a|another|one or more) (?:nontoken )?creatures? (?:you control )?(?:enters?|enter the battlefield) (?:under your control)?/i, 3],
  ["artifactEntry", /whenever (?:an|another|one or more) (?:nontoken )?artifacts? (?:you control )?(?:enters?|enter the battlefield)/i, 4],
  ["legendaryEntry", /whenever (?:a|another|one or more) (?:nontoken )?legendary permanents? (?:you control )?(?:enters?|enter the battlefield)/i, 4],
  ["enchantmentEntry", /whenever (?:an|another|one or more) enchantments? (?:you control )?(?:enters?|enter the battlefield)/i, 4],
  ["death", /whenever (?:a|another|one or more) (?:creatures?|Zombies?) (?:you control )?die(?:s)?\b/i, 4],
  ["nontokenDeath", /whenever (?:a|another|one or more) nontoken creatures? (?:you control )?die(?:s)?\b/i, 4],
  ["tokenDeath", /whenever (?:a|another|one or more) creature tokens? (?:you control )?die(?:s)?\b/i, 5],
  ["sacrifice", /(?:^|[,{]\s*|\}: |, )sacrifice (?:a|another) creature\s*:/i, 5],
  ["artifactSacrifice", /(?:^|,\s*|\}: )sacrifice (?:an|another) artifact\s*:|whenever you sacrifice (?:an|one or more) artifacts?/i, 5],
  ["attackTrigger", /(?:creature|permanent)[^.\n]{0,80}attacking causes a triggered ability[^.\n]{0,65}(?:additional time|twice)/i, 6],
  ["creatureAttack", /whenever (?:a|one or more|another) creatures? (?:you control )?attacks?\b/i, 3],
  ["equippedAttack", /whenever (?:an|one or more) equipped creatures? (?:you control )?attacks?\b|for each equipped creature (?:you control )?attacking/i, 4],
  ["equipment", /(?:Equipment you control (?:have|cost|enter)|whenever you (?:cast|attach) an Equipment|for each Equipment you control|whenever an Equipment enters)/i, 4],
  ["aura", /whenever (?:you cast an? Aura|an Aura enters)|for each Aura (?:you control|attached)/i, 4],
  ["instSorcery", /whenever you (?:cast|cast or copy) an instant or sorcery spell|instant and sorcery spells you cast cost/i, 5],
  ["noncreatureSpell", /whenever you cast a noncreature spell|noncreature spells you cast cost/i, 4],
  ["artifactCast", /whenever you cast an artifact spell|artifact spells you cast cost/i, 4],
  ["enchantmentCast", /whenever you cast an enchantment spell|enchantment spells you cast cost/i, 4],
  ["creatureCast", /whenever you cast a creature spell|creature spells you cast cost/i, 3],
  ["landEntry", /landfall\b|whenever (?:a|one or more) lands? enter(?:s)? (?:the battlefield )?under your control/i, 4],
  ["counter", /whenever (?:one or more |a )?\+1\/\+1 counters? (?:are |is )?put|creatures? (?:you control )?with \+1\/\+1 counters? (?:on (?:them|it) )?(?:have|get|can't)|for each \+1\/\+1 counter/i, 4],
  ["life", /whenever you gain life\b|if you would gain life/i, 4],
  ["drain", /whenever (?:an opponent|a player|one or more opponents) loses? life/i, 4],
  ["discard", /whenever you discard|whenever (?:a|one or more) cards? (?:are|is) discarded/i, 4],
  ["mill", /whenever (?:one or more |a )?cards? (?:are|is) put into your graveyard from (?:anywhere|your library)|whenever you mill/i, 4],
  ["spellGraveyard", /(?:target instant or sorcery card|instant or sorcery spell)[^.\n]{0,65}(?:in|from) your graveyard/i, 5],
  ["creatureRecursion", /(?:return|put)[^.\n]{0,100}(?:target|a) creature card[^.\n]{0,45}from your graveyard/i, 4],
  ["draw", /whenever you draw (?:a card|your second card)|whenever you draw one or more cards/i, 4],
  ["exileCast", /whenever you cast a spell from exile|whenever you cast a spell from anywhere other than your hand/i, 4],
  ["tapAbility", /untap (?:target|all|another) (?:creature|permanent|artifact)|untap each (?:creature|permanent|artifact)/i, 4],
  ["blink", /exile (?:another |target |up to [^,]+target )?(?:creature|permanent|artifact)[^.\n]{0,100}(?:you control)?[^.\n]{0,100}(?:then return|return (?:it|that card))|exile[^.\n]{0,110}you control[^.\n]{0,110}\. Return (?:it|that card)/i, 5],
  ["artifactCreatureETB", /(?:artifact|creature) entering (?:the battlefield )?causes a triggered ability[^.\n]{0,80}additional time/i, 6],
  ["legendaryArtifactETB", /(?:legendary|artifact)[^.\n]{0,70}(?:entering|leaving)[^.\n]{0,90}causes a triggered ability[^.\n]{0,90}additional time/i, 7],
  ["angelDemonDragon", /whenever [^.\n]{0,70} attacks an opponent[^.\n]{0,150}(?:Angel|Demon|Dragon)[^.\n]{0,130}(?:tapped and attacking|onto the battlefield)/i, 7],
];
function classify(card) {
  if (cache.has(card)) return cache.get(card);
  const gives = new Map(), uses = new Map();
  const emit = (key, text, weight, conditional = false) => addFact(gives,key,text,weight,conditional);
  const need = (key,text,weight,conditional = false) => addFact(uses,key,text,weight,conditional);
  const typed = (key,label) => emit(key,label,1);
  for (const face of castableFaces(card)) {
    const type = typeLine(face), rule = clean(rulesText(face));
    const front = type.split(" // ")[0], creature = /\bCreature\b/.test(front), artifact = /\bArtifact\b/.test(front),
      enchantment = /\bEnchantment\b/.test(front), legendary = /\bLegendary\b/.test(front);
    if (creature) {
      typed("creatureEntry","Creature"); typed("creatureCast","Creature spell"); typed("sacrifice","Creature");
      typed("creatureAttack","Creature can attack");
      if (/\b(?:Angel|Demon|Dragon)\b/i.test(front.split(" — ")[1]||"")||/^(?:Changeling)(?:\s|$)/im.test(rule)) {
        // Cheating in a high-cost creature yields real mana advantage; a
        // low-cost body is eligible but is not equivalent to a seven-drop.
        const mana=Number(card.cmc??card.mv)||0;
        emit("angelDemonDragon",front,Math.min(5,Math.max(1,mana-2)),true);
      }
      const subtypes = front.split(" — ")[1]?.match(/[A-Za-z][A-Za-z'-]*/g)||[];
      for (const tribe of subtypes) if (/^[A-Za-z'-]{2,32}$/.test(tribe)) typed("tribal:"+tribe.toLowerCase(),front);
    }
    if (artifact) {typed("artifactEntry","Artifact"); typed("artifactCast","Artifact spell"); typed("artifactSacrifice","Artifact");}
    if (enchantment) {typed("enchantmentEntry","Enchantment"); typed("enchantmentCast","Enchantment spell");}
    if (legendary && /\b(?:Creature|Artifact|Enchantment|Land|Planeswalker|Battle)\b/.test(front)) typed("legendaryEntry",front);
    if (/\b(?:Instant|Sorcery)\b/.test(front)) {typed("instSorcery","Instant or sorcery spell");typed("spellGraveyard","Instant or sorcery card");}
    if (!creature && !/\bLand\b/.test(front)) typed("noncreatureSpell","Noncreature spell");
    if (/\bLand\b/.test(front)) typed("landEntry","Land");
    if (/\bEquipment\b/.test(front) && /\bequip\b/i.test(rule)) {emit("equipment",front,3);emit("equippedAttack","Equipment can equip an attacker",2,true);}
    if (/\bAura\b/.test(front)) emit("aura",front,2);
    if (creature) typed("creatureRecursion","Creature card");
    // Split complete abilities into sentences only after recognizing triggers;
    // keep the entire matched ability so costs and conditions are visible.
    for (const line of rule.split(/\n+/).filter(Boolean)) {
      const conditional = /\b(?:if|unless|may|only|once|first|during|while|as long as|for each|pay|target|another)\b/i.test(line);
      const trigger = /^(?:when(?:ever)?|at the beginning of|if)\b/i.test(line);
      const action = trigger && line.includes(",") ? line.slice(line.indexOf(",")+1).trim() : trigger ? "" : line;
      const scopeRisk = /\b(?:opponent controls|opponents control|under (?:an |your )?opponent.s control|opponent.s graveyard|your opponents? (?:casts?|creates?|gains?|draws?))\b/i.test(line);
      if (!scopeRisk) for (const [key,pattern,weight] of payoffRules) {
        if (!pattern.test(line)) continue;
        // A Zombie-only death payoff must not imply that all sacrificed
        // creatures trigger it; keep the more specific typed evidence.
        if(key==="death" && /Zombies?/i.test(line.split(",")[0])) {need("tribal:zombie",line,4,true);continue;}
        if (/\bnontoken\b/i.test(line.split(",")[0]) && /Entry$/.test(key)) continue;
        need(key,line,weight,conditional);
      }
      if (ownCreate(action) && /\bcreate\b[^.\n]{0,150}\btokens?\b/i.test(action)) {
        emit("token",line,4,conditional);
        if (/\bcreature tokens?\b/i.test(line)) {emit("creatureToken",line,5,conditional);emit("sacrifice",line,4,conditional);emit("creatureEntry",line,3,conditional);
          if (/\bZombie creature tokens?\b/i.test(line)) emit("tribal:zombie",line,4,conditional);}
        if (/\b(?:Treasure|Food|Clue|Blood|Map|Powerstone|Gold|artifact) tokens?\b/i.test(line)) {
          emit("artifactToken",line,4,conditional);emit("artifactEntry",line,3,conditional);emit("artifactSacrifice",line,4,conditional);
          if (/\bTreasure tokens?\b/i.test(line)) emit("treasure",line,5,conditional);
        }
      }
      if (/(?:^|,\s*|\}: )sacrifice (?:a|another) creature\s*:/i.test(line)) {
        emit("death",line,5,true);emit("tokenDeath",line,4,true);emit("nontokenDeath",line,4,true);
      }
      if (/\b(?:when|whenever) (?:this (?:creature|artifact|permanent)|[~]) (?:enters|leaves the battlefield|dies)\b/i.test(line)||
          (/\b(?:when|whenever) /i.test(line)&&normalizeName(line).startsWith("when "+normalizeName(cardName(card))+" enters"))) {
        if (!/leaves the battlefield|dies\b/i.test(line)) {
          if(creature||artifact) emit("artifactCreatureETB",line,5,conditional);
          if(creature||artifact||enchantment||legendary) emit("blink",line,5,conditional);
        }
        if(artifact||legendary) emit("legendaryArtifactETB",line,6,conditional);
      }
      if (/\bwhenever (?:this creature|this permanent) attacks(?: an opponent)?[, ]/i.test(line)||
        normalizeName(line).startsWith("whenever "+normalizeName(cardName(card))+" attacks")) emit("attackTrigger",line,4,conditional);
      if (/\b(?:put|enters with)[^.\n]{0,70}\+1\/\+1 counters?\b/i.test(action)&&!scopeRisk&&
          !/\b(?:remove|move|without|opponent)\b[^.\n]{0,65}\+1\/\+1 counters?/i.test(action)) emit("counter",line,4,conditional);
      if (/\b(?:you gain|gain) (?:[0-9X]+|one|two|three|that much|life equal to) (?:life\b|to\b)|\blifelink\b/i.test(line)&&!scopeRisk) emit("life",line,4,conditional);
      if (/\b(?:each opponent|target opponent|an opponent) loses? (?:[0-9X]+|one|two|three|that much|life equal to) (?:life\b|to\b)/i.test(line)) emit("drain",line,4,conditional);
      if (/\b(?:you discard|discard (?:a|an|one|two|three|X|[0-9]+) cards?)\b/i.test(line)&&!scopeRisk&&!/target player discards|opponent discards/i.test(line)) emit("discard",line,4,conditional);
      if (/\b(?:you mill|mill (?:one|two|three|[0-9X]+) cards?)\b|put (?:the top|cards?)[^.\n]{0,80}from your library into your graveyard/i.test(line)&&!scopeRisk&&!/target player mills|opponent mills/i.test(line)) emit("mill",line,4,conditional);
      if (/\b(?:you (?:may )?draw|draw (?:a|one|two|three|[0-9X]+) cards?)\b/i.test(line)&&!scopeRisk&&!/(?:opponent|each player|target player) draws/i.test(line)) emit("draw",line,3,conditional);
      if (/\b(?:play|cast)[^.\n]{0,80}(?:cards? exiled|that card|those cards)[^.\n]{0,60}\b/i.test(line)&&/exile/i.test(rule)) emit("exileCast",line,4,true);
      if (/\{T\}[^:\n]{0,60}:\s*[^\n]+/i.test(line)&&!/^\{T\}: Add /i.test(line)) emit("tapAbility",line,4,true);
      if (/\b(?:play an additional land|put [^.\n]{0,70}land cards?[^.\n]{0,70}onto the battlefield|search your library for [^.\n]{0,70}land card[^.\n]{0,70}battlefield)/i.test(line)&&!scopeRisk) emit("landEntry",line,4,true);
      const tribal = /(?:other |another |for each |whenever you cast a |whenever an? )([A-Z][a-zA-Z'-]{1,24}) (?:creatures? you control|creatures? enters?|spell|you control|dies)/g;
      for(const match of line.matchAll(tribal)) if(!["Creature","Artifact","Legendary","Enchantment","Land","Permanent","Token","Other"].includes(match[1]))
        need("tribal:"+match[1].toLowerCase(),line,4,conditional);
    }
  }
  const result = { gives:[...gives.values()], uses:[...uses.values()] };
  cache.set(card,result);
  return result;
}
function deckIndex(roster) {
  const gives=new Map(),uses=new Map();
  for(const row of roster) {
    const card=row.card||row, facts=classify(card);
    for(const [list,index] of [[facts.gives,gives],[facts.uses,uses]]) for(const fact of list) {
      if(!index.has(fact.key))index.set(fact.key,[]);
      index.get(fact.key).push({name:cardName(card),id:identity(card),commander:!!row.commander,fact});
    }
  }
  return {gives,uses};
}
function combine(candidate,index) {
  const facts=classify(candidate),matches=[];
  for(const [list,partners,incomingGives] of [[facts.gives,index.uses,true],[facts.uses,index.gives,false]]) for(const fact of list) {
    for(const partner of partners.get(fact.key)||[]) {
      const explicit = Math.min(fact.weight,partner.fact.weight)>=2;
      const weight = (fact.weight+partner.fact.weight)*(partner.commander?2.4:1)*(explicit?1:.48);
      const source = incomingGives ? fact : partner.fact, payoff = incomingGives ? partner.fact : fact;
      matches.push({key:fact.key,partner:partner.name,commander:partner.commander,
        direction:incomingGives?"provides":"benefits",weight,explicit,conditional:fact.conditional||partner.fact.conditional,
        source:source.clause,payoff:payoff.clause});
    }
  }
  matches.sort((a,b)=>b.weight-a.weight||a.partner.localeCompare(b.partner)||a.key.localeCompare(b.key));
  // Keep distinct card/topic relationships; count actual partners and distinct
  // mechanisms, not repeated keywords, printed editions or token quantities.
  const distinct=new Map();
  for(const item of matches) {
    const key=item.partner+"\0"+item.key;
    if(!distinct.has(key))distinct.set(key,item);
  }
  const unique=[...distinct.values()];
  if(!unique.length)return null;
  const specialized=new Set(["counter","creatureToken","artifactToken","treasure","tokenDeath","nontokenDeath","equipment","aura","instSorcery","spellGraveyard","life","drain","discard","mill","exileCast","blink","artifactCreatureETB","legendaryArtifactETB","angelDemonDragon","attackTrigger"]);
  const isSpecific=key=>specialized.has(key)||key.startsWith("tribal:");
  const generic=new Set(["creatureEntry","creatureCast","creatureAttack","sacrifice","creatureRecursion","landEntry","noncreatureSpell","artifactCast","artifactEntry","enchantmentCast","enchantmentEntry","legendaryEntry"]);
  const countSources=key=>(index.gives.get(key)||[]).filter(row=>row.fact.weight>=2).length;
  const unsupported=facts.uses.filter(fact=>isSpecific(fact.key)&&!countSources(fact.key)&&!(index.gives.get(fact.key)||[]).some(row=>row.commander)).length;
  // Reweight each evidenced relationship by specificity, real support in the
  // roster and conditionality. A generic creature typing or ubiquitous land
  // entry must never crowd out a supported engine or direct trigger doubler.
  for(const match of unique){
    const support=(match.direction==="benefits"?index.gives:index.uses).get(match.key)||[];
    const active=support.filter(row=>row.fact.weight>=2).length;
    match.weight*= (match.explicit?1:generic.has(match.key)?.56:.82) *
      (match.conditional?.88:1) *
      (isSpecific(match.key)&&active?1+Math.min(.3,Math.log2(active+1)*.10):1);
    // A costly, tap-limited sacrifice outlet is not equivalent to a freely
    // repeatable engine. Use the candidate's own evidenced ability (not its
    // partner's costs) so direct death payoffs are not penalized for Gisa's cost.
    const clause=match.direction==="benefits"?match.payoff:match.source;
    if(/(?:^|,\s*|\}: )sacrifice (?:a|another) creature\s*:/i.test(clause)){
      if(/\{T\}/i.test(clause))match.weight*=.72;
      if(/\{(?:[0-9]+|[WUBRG])\}[^:]*sacrifice/i.test(clause))match.weight*=.85;
      if(/activate only|only once/i.test(clause))match.weight*=.8;
    }
  }
  unique.sort((a,b)=>b.weight-a.weight||a.partner.localeCompare(b.partner)||a.key.localeCompare(b.key));
  const best=unique[0];
  if(!best.explicit&&!best.commander&&new Set(unique.map(m=>m.partner)).size<2)return null;
  const strongestByPartner=new Map(), strongestByTopic=new Map();
  for(const match of unique){
    if(!strongestByPartner.has(match.partner))strongestByPartner.set(match.partner,match.weight);
    if(!strongestByTopic.has(match.key))strongestByTopic.set(match.key,match.weight);
  }
  const mana=Number(candidate.cmc??candidate.mv);
  const cost=Number.isFinite(mana)?Math.max(0,mana-3):0;
  const land=/\bLand\b/.test(typeLine(castableFaces(candidate)[0]));
  const strongLand=unique.some(m=>m.explicit&&m.key==="landEntry");
  const score=(best.weight + [...strongestByPartner.values()].slice(1,7).reduce((sum,w,i)=>sum+w/(4+i),0)
    + [...strongestByTopic.values()].slice(1,4).reduce((sum,w)=>sum+w*.18,0)) *
    (land&&!strongLand?.55:1) * (unsupported?Math.max(.5,1-.16*unsupported):1) *
    (best.key==="angelDemonDragon"?1:1/(1+cost*.045));
  const top=unique.slice(0,3), direct=unique.find(item=>item.commander);
  if(direct&&!top.some(item=>item.commander))top[top.length-1]=direct;
  const evidence=top.map(item=>({...item,topic:topic(item.key)}));
  const first=evidence[0];
  return {score, evidence, commanderFit:unique.some(item=>item.commander), partners:strongestByPartner.size,
    reason:first.direction==="provides" ? "Provides "+first.topic+" for "+first.partner+"." :
      "Benefits from "+first.topic+" supplied by "+first.partner+".",
    conditional:evidence.some(item=>item.conditional)||!first.explicit};
}
export async function rankDeckSynergies({catalog, roster, colors, eligible=()=>true, guard=()=>true, signal, onProgress=()=>{}, yieldTask=()=>new Promise(resolve=>setTimeout(resolve,0))}) {
  const ownedIds=new Set(roster.map(row=>identity(row.card||row)));
  const ownedNames=new Set(roster.map(row=>normalizeName(cardName(row.card||row))));
  const allowed=new Set(colors),index=deckIndex(roster),seen=new Set(),results=[];
  let checked=0, slice=performance.now();
  for(const candidate of catalog) {
    if(signal?.aborted)return null;
    checked++;
    const name=cardName(candidate), id=identity(candidate), ci=candidate.color_identity||candidate.ci;
    if(name&&id&&!seen.has(id)&&!ownedIds.has(id)&&!ownedNames.has(normalizeName(name))&&Array.isArray(ci)&&
       ci.every(color=>allowed.has(color))&&eligible(candidate)) {
      seen.add(id);
      const fit=combine(candidate,index);
      if(fit&&guard(candidate,fit))results.push({card:candidate,name,id,...fit});
    }
    if(performance.now()-slice>=7||checked%160===0) {
      if(checked%960<160)onProgress(checked,catalog.length);
      await yieldTask();slice=performance.now();
    }
  }
  if(signal?.aborted)return null;
  const ranked=results.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)||String(a.id).localeCompare(String(b.id)));
  // A generic type match (e.g. any creature to sacrifice) is not enough to
  // enter discovery. Admit only actual mechanical interactions, then discard
  // the low-evidence tail relative to this roster, not a fixed card quota.
  const evidenced=ranked.filter(row=>row.evidence.some(match=>match.explicit));
  const floor=Math.max(6.5,(evidenced[0]?.score||0)*.40);
  return {checked,results:evidenced.filter(row=>row.score>=floor)};
}

// Mechanical interactions among cards already in the saved roster. Unlike
// discovery this is not a recommendation or a legality verdict. Exclude the
// subject from its partner index so a card cannot match its own ability.
export function rankOwnedDeckSynergies(roster) {
  const results=[],seen=new Set();
  for(const row of roster){
    const card=row.card||row,id=identity(card),name=cardName(card);
    if(!id||!name||seen.has(id)||row.commander)continue;
    seen.add(id);
    const partners=roster.filter(other=>identity(other.card||other)!==id);
    const fit=combine(card,deckIndex(partners));
    if(fit&&fit.evidence.some(e=>e.explicit))results.push({card,name,id,...fit});
  }
  return results.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)||String(a.id).localeCompare(String(b.id)));
}

// Independently reviewed exact Oracle recipes; full text/type guards are from the existing bundled catalog.
const comboOracleGuards = {
  "0dd894cb-1968-471c-af08-ea7ec5ce8428": {
    "name": "Ghoulcaller Gisa",
    "type": "Legendary Creature — Human Wizard",
    "text": "{B}, {T}, Sacrifice another creature: Create X 2/2 black Zombie creature tokens, where X is the sacrificed creature's power."
  },
  "973c49a1-8425-40b9-8bdc-2c2434222314": {
    "name": "Sting, the Glinting Dagger",
    "type": "Legendary Artifact — Equipment",
    "text": "Equipped creature gets +1/+1 and has haste. At the beginning of each combat, untap equipped creature. Equipped creature has first strike as long as it's blocking or blocked by a Goblin or Orc. Equip {2}"
  },
  "4dc5726e-2f7e-4c2b-9616-c3301d212f78": {
    "name": "Thousand-Year Elixir",
    "type": "Artifact",
    "text": "You may activate abilities of creatures you control as though those creatures had haste. {1}, {T}: Untap target creature."
  },
  "ad95eac2-5b48-4102-9988-a6d7b1ec30e0": {
    "name": "Patriar's Seal",
    "type": "Artifact",
    "text": "{T}: Add one mana of any color. {1}, {T}: Untap target legendary creature you control."
  },
  "f3654fbd-16a5-4953-84ac-534e8421032f": {
    "name": "Champion of the Perished",
    "type": "Creature — Zombie",
    "text": "Whenever another Zombie you control enters, put a +1/+1 counter on this creature."
  },
  "6f4ac4a4-53ec-4bc9-8f5c-d4b801d867b2": {
    "name": "Grave Pact",
    "type": "Enchantment",
    "text": "Whenever a creature you control dies, each other player sacrifices a creature of their choice."
  },
  "16f75a65-d067-4f79-81b9-833c373cf4d2": {
    "name": "Cryptbreaker",
    "type": "Creature — Zombie",
    "text": "{1}{B}, {T}, Discard a card: Create a 2/2 black Zombie creature token. Tap three untapped Zombies you control: You draw a card and lose 1 life."
  },
  "65986c1b-8e51-4604-b685-d82fa7d1263a": {
    "name": "Skullclamp",
    "type": "Artifact — Equipment",
    "text": "Equipped creature gets +1/-1. Whenever equipped creature dies, draw two cards. Equip {1}"
  },
  "69d4ecac-4735-4667-bfc1-c8800b436d08": {
    "name": "Endless Ranks of the Dead",
    "type": "Enchantment",
    "text": "At the beginning of your upkeep, create X 2/2 black Zombie creature tokens, where X is half the number of Zombies you control, rounded down."
  },
  "a784481f-eccb-4112-bb38-04a659319660": {
    "name": "Pitiless Plunderer",
    "type": "Creature — Human Pirate",
    "text": "Whenever another creature you control dies, create a Treasure token."
  },
  "c7f33cea-2ec8-4081-9208-a5b1d86721b3": {
    "name": "Bastion of Remembrance",
    "type": "Enchantment",
    "text": "When this enchantment enters, create a 1/1 white Human Soldier creature token. Whenever a creature you control dies, each opponent loses 1 life and you gain 1 life."
  },
  "c26887e1-27f4-4550-921b-53460e43c079": {
    "name": "Undead Augur",
    "type": "Creature — Zombie Wizard",
    "text": "Whenever this creature or another Zombie you control dies, you draw a card and lose 1 life."
  },
  "5e958212-6a5b-4288-8d31-f1572619d7dc": {
    "name": "Liliana, Dreadhorde General",
    "type": "Legendary Planeswalker — Liliana",
    "text": "Whenever a creature you control dies, draw a card. +1: Create a 2/2 black Zombie creature token. −4: Each player sacrifices two creatures of their choice. −9: Each opponent chooses a permanent they control of each permanent type and sacrifices the rest."
  },
  "fb3defc0-c93a-4423-9ff9-c399f8a8ef1f": {
    "name": "Jadar, Ghoulcaller of Nephalia",
    "type": "Legendary Creature — Human Wizard",
    "text": "At the beginning of your end step, if you control no creatures with decayed, create a 2/2 black Zombie creature token with decayed."
  },
  "a1cc5e37-b09a-4b7f-afd5-77c1c35aa425": {
    "name": "Carrion Feeder",
    "type": "Creature — Zombie",
    "text": "This creature can't block. Sacrifice a creature: Put a +1/+1 counter on this creature."
  },
  "5b3b5f6a-375e-4479-9384-a942eda83f9b": {
    "name": "Gandalf the White",
    "type": "Legendary Creature — Avatar Wizard",
    "text": "Flash You may cast legendary spells and artifact spells as though they had flash. If a legendary permanent or an artifact entering or leaving the battlefield causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time."
  },
  "00c0543c-2a1f-4425-8283-4062d74a1637": {
    "name": "Solemn Simulacrum",
    "type": "Artifact Creature — Golem",
    "text": "When this creature enters, you may search your library for a basic land card, put that card onto the battlefield tapped, then shuffle. When this creature dies, you may draw a card."
  },
  "b3d81980-76f2-44e2-b1c9-01e30c726312": {
    "name": "Loran of the Third Path",
    "type": "Legendary Creature — Human Artificer",
    "text": "Vigilance When Loran enters, destroy up to one target artifact or enchantment. {T}: You and target opponent each draw a card."
  },
  "76678885-3674-443d-b9a2-2a460cf6aac0": {
    "name": "Panharmonicon",
    "type": "Artifact",
    "text": "If an artifact or creature entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time."
  },
  "38515f89-348b-4cf3-b7bd-1f6fe4ce2fba": {
    "name": "Adeline, Resplendent Cathar",
    "type": "Legendary Creature — Human Knight",
    "text": "Vigilance Adeline's power is equal to the number of creatures you control. Whenever you attack, for each opponent, create a 1/1 white Human creature token that's tapped and attacking that player or a planeswalker they control."
  },
  "fe83087d-c6c1-40be-9295-baaa1c6b2db1": {
    "name": "Mondrak, Glory Dominus",
    "type": "Legendary Creature — Phyrexian Horror",
    "text": "If one or more tokens would be created under your control, twice that many of those tokens are created instead. {1}{W/P}{W/P}, Sacrifice two other artifacts and/or creatures: Put an indestructible counter on Mondrak."
  },
  "7246d45b-2185-4cdd-981b-5419b7d52bce": {
    "name": "Anointed Procession",
    "type": "Enchantment",
    "text": "If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead."
  },
  "55eca80c-dcd8-4c2f-aa0f-fb0aec7b80f7": {
    "name": "Ophiomancer",
    "type": "Creature — Human Shaman",
    "text": "At the beginning of each upkeep, if you control no Snakes, create a 1/1 black Snake creature token with deathtouch."
  },
  "8d11aa49-d4cd-48b1-aa0f-8548fa733416": {
    "name": "Kinnan, Bonder Prodigy",
    "type": "Legendary Creature — Human Druid",
    "text": "Whenever you tap a nonland permanent for mana, add one mana of any type that permanent produced. {5}{G}{U}: Look at the top five cards of your library. You may put a non-Human creature card from among them onto the battlefield. Put the rest on the bottom of your library in a random order."
  },
  "6b8cf2a0-b045-4d91-9d91-c602d40c6237": {
    "name": "Basalt Monolith",
    "type": "Artifact",
    "text": "This artifact doesn't untap during your untap step. {T}: Add {C}{C}{C}. {3}: Untap this artifact."
  },
  "7b515c56-7b1e-42a8-82b0-1b30201fb162": {
    "name": "Zirda, the Dawnwaker",
    "type": "Legendary Creature — Elemental Fox",
    "text": "Companion — Each permanent card in your starting deck has an activated ability. Abilities you activate that aren't mana abilities cost {2} less to activate. This effect can't reduce the mana in that cost to less than one mana. {1}, {T}: Target creature can't block this turn."
  },
  "229d6627-1292-4ae1-8849-b0f956fa6540": {
    "name": "Grim Monolith",
    "type": "Artifact",
    "text": "This artifact doesn't untap during your untap step. {T}: Add {C}{C}{C}. {4}: Untap this artifact."
  },
  "a9946ea0-bf0e-4c9c-a3c6-21337a5029ab": {
    "name": "Zaxara, the Exemplary",
    "type": "Legendary Creature — Nightmare Hydra",
    "text": "Deathtouch {T}: Add two mana of any one color. Whenever you cast a spell with {X} in its mana cost, create a 0/0 green Hydra creature token, then put X +1/+1 counters on it."
  },
  "03d32ace-dd99-48c6-bcae-9b915d041aef": {
    "name": "Freed from the Real",
    "type": "Enchantment — Aura",
    "text": "Enchant creature {U}: Tap enchanted creature. {U}: Untap enchanted creature."
  },
  "ada2f380-bca7-4d64-9587-bab11c776ba8": {
    "name": "Pemmin's Aura",
    "type": "Enchantment — Aura",
    "text": "Enchant creature {U}: Untap enchanted creature. {U}: Enchanted creature gains flying until end of turn. {U}: Enchanted creature gains shroud until end of turn. {1}: Enchanted creature gets +1/-1 or -1/+1 until end of turn."
  },
  "caeb39ee-f0bb-4305-9e8b-b30ba0a74c78": {
    "name": "Arixmethes, Slumbering Isle",
    "type": "Legendary Creature — Kraken",
    "text": "Arixmethes enters tapped with five slumber counters on it. As long as Arixmethes has a slumber counter on it, it's a land. Whenever you cast a spell, you may remove a slumber counter from Arixmethes. {T}: Add {G}{U}."
  },
  "9dbc3530-b278-4c8d-b2cc-a09dfac9d5e5": {
    "name": "Reassembling Skeleton",
    "type": "Creature — Skeleton Warrior",
    "text": "{1}{B}: Return this card from your graveyard to the battlefield tapped."
  },
  "4d18bcba-a346-445e-a182-6cc30b7e066d": {
    "name": "Ashnod's Altar",
    "type": "Artifact",
    "text": "Sacrifice a creature: Add {C}{C}."
  },
  "09ff28b1-b6c9-48e6-b12e-2f0e644f709f": {
    "name": "Gravecrawler",
    "type": "Creature — Zombie",
    "text": "This creature can't block. You may cast this card from your graveyard as long as you control a Zombie."
  },
  "8d02b297-97c4-4379-9862-0a462400f66f": {
    "name": "Phyrexian Altar",
    "type": "Artifact",
    "text": "Sacrifice a creature: Add one mana of any color."
  },
  "f086a82d-8dbe-4d02-a076-03789704e9d4": {
    "name": "Plague Belcher",
    "type": "Creature — Zombie Beast",
    "text": "Menace When this creature enters, put two -1/-1 counters on target creature you control. Whenever another Zombie you control dies, each opponent loses 1 life."
  },
  "66d41377-626d-4ae6-ba86-17bf0c8b3362": {
    "name": "Nim Deathmantle",
    "type": "Artifact — Equipment",
    "text": "Equipped creature gets +2/+2, has intimidate, and is a black Zombie. Whenever a nontoken creature is put into your graveyard from the battlefield, you may pay {4}. If you do, return that card to the battlefield and attach this Equipment to it. Equip {4}"
  },
  "d1a60f44-7696-49ee-91fb-cab5b3102962": {
    "name": "Wurmcoil Engine",
    "type": "Artifact Creature — Phyrexian Wurm",
    "text": "Deathtouch, lifelink When this creature dies, create a 3/3 colorless Phyrexian Wurm artifact creature token with deathtouch and a 3/3 colorless Phyrexian Wurm artifact creature token with lifelink."
  },
  "63e596a2-9126-4af6-8782-c38687d664ad": {
    "name": "Heliod, Sun-Crowned",
    "type": "Legendary Enchantment Creature — God",
    "text": "Indestructible As long as your devotion to white is less than five, Heliod isn't a creature. Whenever you gain life, put a +1/+1 counter on target creature or enchantment you control. {1}{W}: Another target creature gains lifelink until end of turn."
  },
  "4b515bb0-f275-4400-8032-3173b799ab40": {
    "name": "Walking Ballista",
    "type": "Artifact Creature — Construct",
    "text": "This creature enters with X +1/+1 counters on it. {4}: Put a +1/+1 counter on this creature. Remove a +1/+1 counter from this creature: It deals 1 damage to any target."
  },
  "5d27c63e-d1ef-48af-b51d-01ebc6daeac9": {
    "name": "Mikaeus, the Unhallowed",
    "type": "Legendary Creature — Zombie Cleric",
    "text": "Intimidate Whenever a Human deals damage to you, destroy it. Other non-Human creatures you control get +1/+1 and have undying."
  },
  "74f67dcf-5afb-45aa-8d4b-3cdb23f6f2a1": {
    "name": "Triskelion",
    "type": "Artifact Creature — Construct",
    "text": "This creature enters with three +1/+1 counters on it. Remove a +1/+1 counter from this creature: It deals 1 damage to any target."
  },
  "73089a39-a2f6-4aa2-a058-e6551475153d": {
    "name": "Sanguine Bond",
    "type": "Enchantment",
    "text": "Whenever you gain life, target opponent loses that much life."
  },
  "8f933fae-6c0c-42d7-a817-14760d8285cd": {
    "name": "Exquisite Blood",
    "type": "Enchantment",
    "text": "Whenever an opponent loses life, you gain that much life."
  },
  "ace86e56-efde-4eb7-8815-71456a4c3abe": {
    "name": "Warren Soultrader",
    "type": "Creature — Zombie Goblin Wizard",
    "text": "Pay 1 life, Sacrifice another creature: Create a Treasure token."
  },
  "310f141c-7f37-4729-aed6-dd9c09db448d": {
    "name": "Blood Artist",
    "type": "Creature — Vampire",
    "text": "Whenever this creature or another creature dies, target player loses 1 life and you gain 1 life."
  },
  "5470dcfa-4eff-43da-abf7-19922841f719": {
    "name": "Kitchen Finks",
    "type": "Creature — Ouphe",
    "text": "When this creature enters, you gain 2 life. Persist"
  },
  "f82a4e85-526d-4456-b700-7760043a31be": {
    "name": "Viscera Seer",
    "type": "Creature — Vampire Wizard",
    "text": "Sacrifice a creature: Scry 1."
  },
  "868882d2-ed4e-4171-a17c-478a341080fb": {
    "name": "Prossh, Skyraider of Kher",
    "type": "Legendary Creature — Dragon",
    "text": "When you cast this spell, create X 0/1 red Kobold creature tokens named Kobolds of Kher Keep, where X is the amount of mana spent to cast it. Flying Sacrifice another creature: Prossh gets +1/+0 until end of turn."
  },
  "5c8e5092-962e-49ef-ab82-8434e475e4e7": {
    "name": "Food Chain",
    "type": "Enchantment",
    "text": "Exile a creature you control: Add X mana of any one color, where X is 1 plus the exiled creature's mana value. Spend this mana only to cast creature spells."
  },
  "da46904c-8fb8-44c2-b2ab-775a1cc12ec3": {
    "name": "Dramatic Reversal",
    "type": "Instant",
    "text": "Untap all nonland permanents you control."
  },
  "ddd649f4-dbaf-48ec-8ff7-95581257772d": {
    "name": "Isochron Scepter",
    "type": "Artifact",
    "text": "Imprint — When this artifact enters, you may exile an instant card with mana value 2 or less from your hand. {2}, {T}: You may copy the exiled card. If you do, you may cast the copy without paying its mana cost."
  }
};
const ownDeckComboRecipes = [
  {
    "id": "gisa-sting",
    "kind": "engine",
    "outcome": "Repeated token bursts",
    "setup": "Equip Sting to Gisa. Have black mana and another creature to sacrifice for each activation.",
    "steps": [
      "Activate Gisa before combat to create Zombies equal to the sacrificed creature’s power.",
      "Sting untaps Gisa at the beginning of each combat, including opponents’ combats.",
      "Pay {B} and sacrifice another creature each time you activate Gisa again. This is not an infinite loop."
    ],
    "impact": 76,
    "parts": [
      {
        "oracleId": "0dd894cb-1968-471c-af08-ea7ec5ce8428",
        "name": "Ghoulcaller Gisa",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "973c49a1-8425-40b9-8bdc-2c2434222314",
        "name": "Sting, the Glinting Dagger",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gisa-elixir",
    "kind": "engine",
    "outcome": "Immediate and extra token production",
    "setup": "Control the Elixir and Gisa, have {1}{B}{B} and two other creatures to sacrifice.",
    "steps": [
      "The Elixir lets Gisa use her tap ability even if she just entered.",
      "Activate Gisa for {B} and sacrifice another creature.",
      "Pay {1} and tap the Elixir to untap Gisa; pay {B} and sacrifice another creature for a second activation."
    ],
    "impact": 72,
    "parts": [
      {
        "oracleId": "0dd894cb-1968-471c-af08-ea7ec5ce8428",
        "name": "Ghoulcaller Gisa",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "4dc5726e-2f7e-4c2b-9616-c3301d212f78",
        "name": "Thousand-Year Elixir",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gisa-seal",
    "kind": "engine",
    "outcome": "Extra token production",
    "setup": "Control untapped Gisa and Seal; Gisa must be able to tap. Have {1}{B}{B} and two other creatures to sacrifice.",
    "steps": [
      "Activate Gisa for {B} and sacrifice a creature.",
      "Pay {1} and tap Seal to untap Gisa.",
      "Activate Gisa again with the second creature. Seal cannot also tap for mana in the same sequence."
    ],
    "impact": 64,
    "parts": [
      {
        "oracleId": "0dd894cb-1968-471c-af08-ea7ec5ce8428",
        "name": "Ghoulcaller Gisa",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "ad95eac2-5b48-4102-9988-a6d7b1ec30e0",
        "name": "Patriar's Seal",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gisa-champion",
    "kind": "engine",
    "outcome": "Scaling Zombie burst",
    "setup": "Control both; Gisa must be able to tap. Have {B} and other expendable creatures. Champion needs time to accumulate counters.",
    "steps": [
      "Use Gisa to produce Zombies; each entering Zombie adds one counter to Champion.",
      "On a later activation, sacrifice the large Champion to Gisa.",
      "Create Zombies equal to Champion’s power as it last existed. Champion is sacrificed, so this is a cash-out, not a self-repeating loop."
    ],
    "impact": 61,
    "parts": [
      {
        "oracleId": "0dd894cb-1968-471c-af08-ea7ec5ce8428",
        "name": "Ghoulcaller Gisa",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "f3654fbd-16a5-4953-84ac-534e8421032f",
        "name": "Champion of the Perished",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gisa-grave-pact",
    "kind": "engine",
    "outcome": "Creature removal and Zombie production",
    "setup": "Control both, with {B}, usable Gisa and another creature to sacrifice; opponents must have creatures for removal value.",
    "steps": [
      "Activate Gisa, sacrificing another creature.",
      "Grave Pact triggers: each other player sacrifices a creature of their choice.",
      "Resolve Gisa to produce Zombies equal to the sacrificed creature’s power. Repeat only when Gisa is untapped and you can pay the cost."
    ],
    "impact": 75,
    "parts": [
      {
        "oracleId": "0dd894cb-1968-471c-af08-ea7ec5ce8428",
        "name": "Ghoulcaller Gisa",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "6f4ac4a4-53ec-4bc9-8f5c-d4b801d867b2",
        "name": "Grave Pact",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gisa-cryptbreaker",
    "kind": "engine",
    "outcome": "Token-powered card draw",
    "setup": "Control both, with {B}, usable Gisa, and another creature to sacrifice. Have three untapped Zombies after resolution.",
    "steps": [
      "Activate Gisa to produce Zombies.",
      "Tap three untapped Zombies you control to pay Cryptbreaker’s draw ability; newly created tokens can pay this cost.",
      "Draw a card and lose 1 life; repeat with additional sets of three untapped Zombies."
    ],
    "impact": 66,
    "parts": [
      {
        "oracleId": "0dd894cb-1968-471c-af08-ea7ec5ce8428",
        "name": "Ghoulcaller Gisa",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "16f75a65-d067-4f79-81b9-833c373cf4d2",
        "name": "Cryptbreaker",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gisa-skullclamp",
    "kind": "engine",
    "outcome": "Two cards and an extra Zombie",
    "setup": "Control usable Gisa and Skullclamp; equip an expendable creature for {1} at sorcery speed. It must survive equipping and you need {B}.",
    "steps": [
      "Activate Gisa by sacrificing the equipped creature.",
      "Skullclamp triggers to draw two cards.",
      "Gisa creates Zombies using its last power, including Skullclamp’s +1 power bonus. A 1-toughness creature dies to Skullclamp before it can pay Gisa’s cost."
    ],
    "impact": 69,
    "parts": [
      {
        "oracleId": "0dd894cb-1968-471c-af08-ea7ec5ce8428",
        "name": "Ghoulcaller Gisa",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "65986c1b-8e51-4604-b685-d82fa7d1263a",
        "name": "Skullclamp",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gisa-ranks",
    "kind": "engine",
    "outcome": "Compounding Zombie army",
    "setup": "Control both; grow a Zombie board and keep at least two Zombies through your upkeep. Gisa needs {B} and another creature for each activation.",
    "steps": [
      "Use Gisa to increase your Zombie count.",
      "At your upkeep, Endless Ranks creates half as many Zombies as you control, rounded down.",
      "Keep the increased board for future upkeep triggers. This is turn-limited and depends on surviving Zombies."
    ],
    "impact": 62,
    "parts": [
      {
        "oracleId": "0dd894cb-1968-471c-af08-ea7ec5ce8428",
        "name": "Ghoulcaller Gisa",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "69d4ecac-4735-4667-bfc1-c8800b436d08",
        "name": "Endless Ranks of the Dead",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gisa-pitiless",
    "kind": "engine",
    "outcome": "Treasure-supported token production",
    "setup": "Control both, have usable Gisa and {B}, and sacrifice a creature other than Pitiless Plunderer.",
    "steps": [
      "Pay {B}, tap Gisa and sacrifice another creature.",
      "Pitiless Plunderer triggers and creates a Treasure, which can provide one mana for a later activation.",
      "Gisa creates Zombies equal to the sacrificed creature’s power. Gisa still needs to untap and have another creature each time."
    ],
    "impact": 65,
    "parts": [
      {
        "oracleId": "0dd894cb-1968-471c-af08-ea7ec5ce8428",
        "name": "Ghoulcaller Gisa",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "a784481f-eccb-4112-bb38-04a659319660",
        "name": "Pitiless Plunderer",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gisa-bastion",
    "kind": "engine",
    "outcome": "Life drain and sacrifice value",
    "setup": "Control both; have {B}, usable Gisa and another creature to sacrifice.",
    "steps": [
      "Activate Gisa with a creature as the sacrifice.",
      "Bastion makes each opponent lose 1 life and you gain 1 life.",
      "Gisa creates Zombies for later sacrifices; the drain is once per death, not once per token created."
    ],
    "impact": 59,
    "parts": [
      {
        "oracleId": "0dd894cb-1968-471c-af08-ea7ec5ce8428",
        "name": "Ghoulcaller Gisa",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "c7f33cea-2ec8-4081-9208-a5b1d86721b3",
        "name": "Bastion of Remembrance",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gisa-augur",
    "kind": "engine",
    "outcome": "Zombie-powered draw",
    "setup": "Control both and have usable Gisa, {B}, a Zombie to sacrifice and sufficient life.",
    "steps": [
      "Sacrifice a Zombie to activate Gisa.",
      "Undead Augur triggers; draw a card and lose 1 life.",
      "Use Gisa’s created Zombies as future sacrifice fuel. The draw requires a Zombie death, not merely a Zombie entering."
    ],
    "impact": 60,
    "parts": [
      {
        "oracleId": "0dd894cb-1968-471c-af08-ea7ec5ce8428",
        "name": "Ghoulcaller Gisa",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "c26887e1-27f4-4550-921b-53460e43c079",
        "name": "Undead Augur",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gisa-liliana",
    "kind": "engine",
    "outcome": "Token production and death-trigger draw",
    "setup": "Control both, usable Gisa, {B} and another creature to sacrifice.",
    "steps": [
      "Activate Gisa by sacrificing another creature.",
      "Liliana draws a card for the death.",
      "Gisa produces Zombies; Liliana’s +1 can supply more fuel on your turns."
    ],
    "impact": 67,
    "parts": [
      {
        "oracleId": "0dd894cb-1968-471c-af08-ea7ec5ce8428",
        "name": "Ghoulcaller Gisa",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "5e958212-6a5b-4288-8d31-f1572619d7dc",
        "name": "Liliana, Dreadhorde General",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "jadar-feeder",
    "kind": "engine",
    "outcome": "Repeatable sacrifice fuel",
    "setup": "Control both, and have no creatures with decayed when your end step begins and when Jadar’s trigger resolves.",
    "steps": [
      "Jadar makes a decayed Zombie at your end step.",
      "Sacrifice that Zombie to Carrion Feeder for a +1/+1 counter before your next end step.",
      "Jadar can make another if you control no decayed creatures. This is once per own end step, not infinite."
    ],
    "impact": 52,
    "parts": [
      {
        "oracleId": "fb3defc0-c93a-4423-9ff9-c399f8a8ef1f",
        "name": "Jadar, Ghoulcaller of Nephalia",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "a1cc5e37-b09a-4b7f-afd5-77c1c35aa425",
        "name": "Carrion Feeder",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "jadar-pact",
    "kind": "engine",
    "outcome": "Repeatable board control",
    "setup": "Control all three. Have no other creatures with decayed when Jadar’s end-step trigger checks; opponents must have creatures.",
    "steps": [
      "Create a decayed Zombie with Jadar.",
      "Sacrifice it to Carrion Feeder, growing Feeder and triggering Grave Pact.",
      "Each other player sacrifices a creature. Jadar can replenish the Zombie at your next end step."
    ],
    "impact": 74,
    "parts": [
      {
        "oracleId": "fb3defc0-c93a-4423-9ff9-c399f8a8ef1f",
        "name": "Jadar, Ghoulcaller of Nephalia",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "a1cc5e37-b09a-4b7f-afd5-77c1c35aa425",
        "name": "Carrion Feeder",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "6f4ac4a4-53ec-4bc9-8f5c-d4b801d867b2",
        "name": "Grave Pact",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "jadar-clamp",
    "kind": "engine",
    "outcome": "Repeatable two-card draw",
    "setup": "Control all three; have {1} to equip during your main phase and a decayed Zombie from Jadar.",
    "steps": [
      "Equip the decayed 2/2 Zombie with Skullclamp; it is 3/1, not dead.",
      "Sacrifice it to Carrion Feeder; draw two cards with Skullclamp and grow Feeder.",
      "Jadar can make a replacement at your next end step if you have no decayed creatures."
    ],
    "impact": 73,
    "parts": [
      {
        "oracleId": "fb3defc0-c93a-4423-9ff9-c399f8a8ef1f",
        "name": "Jadar, Ghoulcaller of Nephalia",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "a1cc5e37-b09a-4b7f-afd5-77c1c35aa425",
        "name": "Carrion Feeder",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "65986c1b-8e51-4604-b685-d82fa7d1263a",
        "name": "Skullclamp",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gandalf-solemn",
    "kind": "engine",
    "outcome": "Double land search and death draw",
    "setup": "Control Gandalf while Solemn enters or dies. Have enough basic lands remaining for the searches.",
    "steps": [
      "Solemn entering as an artifact causes its land-search trigger to trigger an additional time.",
      "Resolve up to two searches for tapped basic lands.",
      "If Solemn dies while Gandalf’s ability applies, its artifact-leaving death trigger also triggers twice: draw up to two cards."
    ],
    "impact": 71,
    "parts": [
      {
        "oracleId": "5b3b5f6a-375e-4479-9384-a942eda83f9b",
        "name": "Gandalf the White",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "00c0543c-2a1f-4425-8283-4062d74a1637",
        "name": "Solemn Simulacrum",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gandalf-loran",
    "kind": "engine",
    "outcome": "Double targeted removal",
    "setup": "Control Gandalf and have Loran enter with legal artifact/enchantment targets available.",
    "steps": [
      "Loran enters as a legendary permanent; its removal trigger triggers an additional time.",
      "Choose up to one legal artifact or enchantment for each trigger.",
      "Resolve the triggers separately; up to two targets can be destroyed. Loran’s activated draw ability is not doubled."
    ],
    "impact": 62,
    "parts": [
      {
        "oracleId": "5b3b5f6a-375e-4479-9384-a942eda83f9b",
        "name": "Gandalf the White",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "b3d81980-76f2-44e2-b1c9-01e30c726312",
        "name": "Loran of the Third Path",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gandalf-solemn-pan",
    "kind": "engine",
    "outcome": "Three land-search triggers",
    "setup": "Control Gandalf and Panharmonicon when Solemn enters; have enough basic lands in the library.",
    "steps": [
      "Solemn’s artifact-creature entry triggers its land search. Gandalf and Panharmonicon each add one trigger.",
      "Resolve up to three searches for tapped basic lands, not four.",
      "When Solemn dies, Gandalf can add one death trigger; Panharmonicon only affects entering, not dying."
    ],
    "impact": 77,
    "parts": [
      {
        "oracleId": "5b3b5f6a-375e-4479-9384-a942eda83f9b",
        "name": "Gandalf the White",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "00c0543c-2a1f-4425-8283-4062d74a1637",
        "name": "Solemn Simulacrum",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "76678885-3674-443d-b9a2-2a460cf6aac0",
        "name": "Panharmonicon",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "adeline-mondrak",
    "kind": "engine",
    "outcome": "Double attacking tokens",
    "setup": "Control both and declare an attack; at least one opponent must remain.",
    "steps": [
      "Adeline triggers when you attack and would create one tapped attacking Human for each opponent.",
      "Mondrak doubles each creation event, including the attacking tokens.",
      "In a four-player game with three opponents, create six Humans instead of three; they enter attacking rather than being declared as attackers."
    ],
    "impact": 72,
    "parts": [
      {
        "oracleId": "38515f89-348b-4cf3-b7bd-1f6fe4ce2fba",
        "name": "Adeline, Resplendent Cathar",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "fe83087d-c6c1-40be-9295-baaa1c6b2db1",
        "name": "Mondrak, Glory Dominus",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "adeline-procession",
    "kind": "engine",
    "outcome": "Double attacking tokens",
    "setup": "Control both and declare an attack; at least one opponent must remain.",
    "steps": [
      "Adeline creates a tapped attacking Human for each opponent.",
      "Anointed Procession doubles the tokens created.",
      "With three opponents, create six attacking Humans."
    ],
    "impact": 69,
    "parts": [
      {
        "oracleId": "38515f89-348b-4cf3-b7bd-1f6fe4ce2fba",
        "name": "Adeline, Resplendent Cathar",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "7246d45b-2185-4cdd-981b-5419b7d52bce",
        "name": "Anointed Procession",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "ophiomancer-feeder",
    "kind": "engine",
    "outcome": "Sacrifice fuel on every upkeep",
    "setup": "Control both; no Snakes at each upkeep trigger’s checks.",
    "steps": [
      "Ophiomancer makes a Snake at the beginning of each upkeep if you control no Snakes.",
      "Sacrifice the Snake to Carrion Feeder before the next upkeep.",
      "Repeat on each player’s upkeep, gaining counters and enabling death triggers; limited by upkeep opportunities."
    ],
    "impact": 67,
    "parts": [
      {
        "oracleId": "55eca80c-dcd8-4c2f-aa0f-fb0aec7b80f7",
        "name": "Ophiomancer",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "a1cc5e37-b09a-4b7f-afd5-77c1c35aa425",
        "name": "Carrion Feeder",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "kinnan-basalt",
    "kind": "infinite",
    "outcome": "Unbounded colorless mana",
    "setup": "Control both and have Basalt Monolith untapped. No effect may stop the untap ability.",
    "steps": [
      "Tap Basalt Monolith for {C}{C}{C}; Kinnan adds another {C}.",
      "Spend {3} to untap Basalt Monolith.",
      "Repeat, netting one colorless mana per cycle."
    ],
    "impact": 86,
    "parts": [
      {
        "oracleId": "8d11aa49-d4cd-48b1-aa0f-8548fa733416",
        "name": "Kinnan, Bonder Prodigy",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "6b8cf2a0-b045-4d91-9d91-c602d40c6237",
        "name": "Basalt Monolith",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "zirda-basalt",
    "kind": "infinite",
    "outcome": "Unbounded colorless mana",
    "setup": "Control both and have Basalt Monolith untapped.",
    "steps": [
      "Tap Basalt Monolith for {C}{C}{C}.",
      "Zirda reduces the {3} untap activation to {1}. Pay it to untap Monolith.",
      "Repeat, netting two colorless mana per cycle."
    ],
    "impact": 86,
    "parts": [
      {
        "oracleId": "7b515c56-7b1e-42a8-82b0-1b30201fb162",
        "name": "Zirda, the Dawnwaker",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "6b8cf2a0-b045-4d91-9d91-c602d40c6237",
        "name": "Basalt Monolith",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "zirda-grim",
    "kind": "infinite",
    "outcome": "Unbounded colorless mana",
    "setup": "Control both and have Grim Monolith untapped.",
    "steps": [
      "Tap Grim Monolith for {C}{C}{C}.",
      "Zirda reduces the {4} untap activation to {2}. Pay it to untap Monolith.",
      "Repeat, netting one colorless mana per cycle."
    ],
    "impact": 85,
    "parts": [
      {
        "oracleId": "7b515c56-7b1e-42a8-82b0-1b30201fb162",
        "name": "Zirda, the Dawnwaker",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "229d6627-1292-4ae1-8849-b0f956fa6540",
        "name": "Grim Monolith",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "zaxara-freed",
    "kind": "infinite",
    "outcome": "Unbounded mana of any color",
    "setup": "Enchant Zaxara with Freed from the Real; Zaxara must be able to tap.",
    "steps": [
      "Tap Zaxara for two blue mana.",
      "Spend one blue to untap Zaxara with Freed from the Real.",
      "Repeat to accumulate blue mana. Use some blue for later untaps while tapping Zaxara for two mana of another color."
    ],
    "impact": 88,
    "parts": [
      {
        "oracleId": "a9946ea0-bf0e-4c9c-a3c6-21337a5029ab",
        "name": "Zaxara, the Exemplary",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "03d32ace-dd99-48c6-bcae-9b915d041aef",
        "name": "Freed from the Real",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "zaxara-pemmin",
    "kind": "infinite",
    "outcome": "Unbounded mana of any color",
    "setup": "Enchant Zaxara with Pemmin’s Aura; Zaxara must be able to tap.",
    "steps": [
      "Tap Zaxara for two blue mana.",
      "Spend one blue to untap Zaxara with the Aura.",
      "Repeat to accumulate blue, then use surplus blue to untap while producing another color."
    ],
    "impact": 88,
    "parts": [
      {
        "oracleId": "a9946ea0-bf0e-4c9c-a3c6-21337a5029ab",
        "name": "Zaxara, the Exemplary",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "ada2f380-bca7-4d64-9587-bab11c776ba8",
        "name": "Pemmin's Aura",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "arixmethes-freed",
    "kind": "infinite",
    "outcome": "Unbounded green mana",
    "setup": "Arixmethes must be a creature with no slumber counters, enchanted by Freed from the Real and able to tap.",
    "steps": [
      "Tap Arixmethes for {G}{U}.",
      "Spend {U} to untap it with the Aura.",
      "Repeat for one net green mana each cycle."
    ],
    "impact": 85,
    "parts": [
      {
        "oracleId": "caeb39ee-f0bb-4305-9e8b-b30ba0a74c78",
        "name": "Arixmethes, Slumbering Isle",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "03d32ace-dd99-48c6-bcae-9b915d041aef",
        "name": "Freed from the Real",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "arixmethes-pemmin",
    "kind": "infinite",
    "outcome": "Unbounded green mana",
    "setup": "Arixmethes must be a creature with no slumber counters, enchanted by Pemmin’s Aura and able to tap.",
    "steps": [
      "Tap Arixmethes for {G}{U}.",
      "Spend {U} to untap it with the Aura.",
      "Repeat for one net green mana each cycle."
    ],
    "impact": 85,
    "parts": [
      {
        "oracleId": "caeb39ee-f0bb-4305-9e8b-b30ba0a74c78",
        "name": "Arixmethes, Slumbering Isle",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "ada2f380-bca7-4d64-9587-bab11c776ba8",
        "name": "Pemmin's Aura",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "skeleton-plunderer-ashnod",
    "kind": "infinite",
    "outcome": "Unbounded colorless mana and death triggers",
    "setup": "Control all three with Skeleton on the battlefield. No effect can prevent it returning from the graveyard.",
    "steps": [
      "Sacrifice Skeleton to Ashnod’s Altar for {C}{C}. Pitiless Plunderer creates a Treasure.",
      "Sacrifice Treasure for {B} and spend {1}{B} to return Skeleton tapped.",
      "Repeat, keeping one colorless mana each cycle. Tapped Skeleton can still be sacrificed."
    ],
    "impact": 89,
    "parts": [
      {
        "oracleId": "9dbc3530-b278-4c8d-b2cc-a09dfac9d5e5",
        "name": "Reassembling Skeleton",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "a784481f-eccb-4112-bb38-04a659319660",
        "name": "Pitiless Plunderer",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "4d18bcba-a346-445e-a182-6cc30b7e066d",
        "name": "Ashnod's Altar",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gravecrawler-altar-belcher",
    "kind": "win",
    "outcome": "Repeatable all-opponent life loss",
    "setup": "Control all three and start at a time you can cast a creature spell. Plague Belcher must survive its own entry trigger.",
    "steps": [
      "Sacrifice Gravecrawler to Phyrexian Altar for {B}. Belcher causes each opponent to lose 1 life.",
      "Belcher is another Zombie, allowing you to cast Gravecrawler from your graveyard for {B}.",
      "Repeat until opponents lose; no net mana is produced."
    ],
    "impact": 100,
    "parts": [
      {
        "oracleId": "09ff28b1-b6c9-48e6-b12e-2f0e644f709f",
        "name": "Gravecrawler",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "8d02b297-97c4-4379-9862-0a462400f66f",
        "name": "Phyrexian Altar",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "f086a82d-8dbe-4d02-a076-03789704e9d4",
        "name": "Plague Belcher",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gravecrawler-altar-carrion",
    "kind": "infinite",
    "outcome": "Unbounded Zombie cast and death triggers",
    "setup": "Control all three. Start when you can cast a creature spell.",
    "steps": [
      "Sacrifice Gravecrawler to Phyrexian Altar for {B}.",
      "Because Carrion Feeder is another Zombie, spend that {B} to cast Gravecrawler from your graveyard.",
      "Repeat for arbitrarily many death and entry triggers; Feeder is an enabler here, not the sacrifice outlet, and does not gain counters from these sacrifices."
    ],
    "impact": 80,
    "parts": [
      {
        "oracleId": "09ff28b1-b6c9-48e6-b12e-2f0e644f709f",
        "name": "Gravecrawler",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "8d02b297-97c4-4379-9862-0a462400f66f",
        "name": "Phyrexian Altar",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "a1cc5e37-b09a-4b7f-afd5-77c1c35aa425",
        "name": "Carrion Feeder",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "deathmantle-wurmcoil-ashnod",
    "kind": "infinite",
    "outcome": "Unbounded colorless mana and Wurm tokens",
    "setup": "Control all three. Start with Wurmcoil on the battlefield; no effect can prevent its return from the graveyard.",
    "steps": [
      "Sacrifice Wurmcoil to Ashnod’s Altar for {C}{C}. Put the Deathmantle return trigger below the Wurmcoil token trigger.",
      "Resolve the token trigger; sacrifice enough Wurms to generate {4} and pay Deathmantle to return Wurmcoil.",
      "Repeat the cycle. You can sacrifice one token per cycle to pay {4}, retaining the other, or sacrifice both to net {2}."
    ],
    "impact": 91,
    "parts": [
      {
        "oracleId": "66d41377-626d-4ae6-ba86-17bf0c8b3362",
        "name": "Nim Deathmantle",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "d1a60f44-7696-49ee-91fb-cab5b3102962",
        "name": "Wurmcoil Engine",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "4d18bcba-a346-445e-a182-6cc30b7e066d",
        "name": "Ashnod's Altar",
        "quantity": 1,
        "commander": false
      }
    ]
  }
];

// Exact recipe matching, never a pairwise similarity score. Only the reviewed
// recipe's whole set of requirements can produce a combo row.
const comboGuardText=value=>String(value||"").replace(/\([^)]*\)/g,"").replace(/[’]/g,"'").replace(/\s+/g," ").trim();
const comboOid=card=>card?.oracle_id||card?.oid;
const comboColor=card=>card?.color_identity??card?.ci;
const comboLegal=card=>card?.legal_commander??card?.legal;
const comboCatalogIndex=new WeakMap();
function comboCanonicalIndex(catalog){
  if(!Array.isArray(catalog))return new Map();
  if(comboCatalogIndex.has(catalog))return comboCatalogIndex.get(catalog);
  const index=new Map();
  for(const card of catalog){
    const oid=comboOid(card);
    if(!Object.hasOwn(comboOracleGuards,oid))continue;
    index.set(oid,index.has(oid)?null:card);
  }
  comboCatalogIndex.set(catalog,index);
  return index;
}
function comboOracleMatches(card,id){
  const guard=comboOracleGuards[id];
  return !!guard&&comboOid(card)===id&&normalizeName(cardName(card))===normalizeName(guard.name)&&
    comboGuardText(typeLine(card))===guard.type&&comboGuardText(rulesText(card))===guard.text;
}
const snapshotImpact=detail=>{
  if(/infinite (?:damage|lifeloss)/i.test(detail))return {kind:"win",impact:100};
  if(/infinite (?:colored |colorless )?mana|infinite creature tokens/i.test(detail))return {kind:"infinite",impact:90};
  return {kind:"infinite",impact:78};
};
function snapshotRecipes(snapshot,guides){
  if(!Array.isArray(snapshot?.variants))return [];
  return snapshot.variants.flatMap(variant=>{
    const guide=guides?.[variant.id];
    if(!Array.isArray(variant.parts)||!variant.parts.length||!guide?.setup||!guide.steps?.length||
      !variant.sourceSha256||!variant.source?.startsWith("https://commanderspellbook.com/combo/"))return [];
    return [{id:"reviewed-"+variant.id,parts:variant.parts,
      outcome:variant.detail,setup:guide.setup,steps:guide.steps,source:variant.source,
      sourceDate:snapshot.date,prerequisites:variant.prerequisites||[],...snapshotImpact(variant.detail)}];
  });
}
// No external deck data, popularity, price or speculative substitution.
// Current policy is optional for viewing conditional owned mechanics, but
// mandatory for one-card-away discovery; the preference never recommends
// new infinite combos by default. Missing pieces must have a verified legal
// catalog record and the rest of the exact recipe must be in the deck.
export function rankDeckCombos({entries=[],snapshot,guides,catalog=null,colors=[],legal=null,allowMissingInfinite=false}={}){
  const canonical=comboCanonicalIndex(catalog),owned=new Map(),rosterIds=new Set(),rows=[],seen=new Set();
  const allowedColors=new Set(colors);
  for(const entry of entries){
    const id=comboOid(entry.card);
    if(entry.board!=="main"||!Number.isSafeInteger(entry.qty)||entry.qty<1||!Object.hasOwn(comboOracleGuards,id))continue;
    rosterIds.add(id);
    const guard=comboOracleGuards[id];
    if(normalizeName(cardName(entry.card))!==normalizeName(guard.name))continue;
    // A canonical record that changed or is ambiguous must withhold the proof.
    const ruleCard=canonical.has(id)?canonical.get(id):entry.card;
    if(!comboOracleMatches(ruleCard,id)||!comboOracleMatches(entry.card,id))continue;
    const list=owned.get(id)||[];list.push(entry);owned.set(id,list);
  }
  for(const recipe of [...snapshotRecipes(snapshot,guides),...ownDeckComboRecipes]){
    const parts=[];let rejected=false,hasCommander=false,verified=typeof legal==="function",ownedCount=0;
    for(const part of recipe.parts){
      const id=part.oracleId,guard=comboOracleGuards[id];
      if(!guard||!Number.isSafeInteger(part.quantity)||part.quantity<1){rejected=true;break}
      const entriesForPart=(owned.get(id)||[]).filter(entry=>!part.commander||entry.commander);
      const quantity=entriesForPart.reduce((sum,entry)=>sum+entry.qty,0);
      const actual=entriesForPart[0],present=quantity>=part.quantity;
      const card=canonical.has(id)?canonical.get(id):actual?.card;
      if(!comboOracleMatches(card,id)||!present&&(part.commander||part.quantity!==1||quantity!==0||rosterIds.has(id))){rejected=true;break}
      const cardColors=comboColor(card),provider=comboLegal(card);
      if(!Array.isArray(cardColors)||cardColors.some(color=>!allowedColors.has(color))){rejected=true;break}
      const role=actual?.commander?"commander":"deck";
      const disposition=typeof legal==="function"?legal(card,role):null;
      if(provider==="banned"||provider==="not_legal"||provider==="restricted"||disposition==="banned"||disposition==="not_legal"){rejected=true;break}
      if(provider!=="legal"||disposition!=="legal")verified=false;
      if(present){ownedCount++;hasCommander||=!!actual?.commander}
      parts.push({oracleId:id,name:guard.name,card:present?actual.card:card,present,commander:!!actual?.commander,quantity:part.quantity,zones:part.zones||["B"],states:part.states||{}});
    }
    if(rejected||!ownedCount||parts.length!==recipe.parts.length)continue;
    const missing=parts.filter(p=>!p.present);
    if(missing.length&&(missing.length!==1||!verified||(!hasCommander&&ownedCount<2)||
      (recipe.kind!=="engine"&&!allowMissingInfinite)))continue;
    const key=parts.map(p=>p.oracleId).sort().join("|");
    if(seen.has(key))continue;seen.add(key);
    rows.push({...recipe,parts,missing:missing.length,verified,commanderFit:hasCommander,
      score:recipe.impact+(hasCommander?10:0)-Math.max(0,parts.length-2)*4});
  }
  return rows.sort((a,b)=>a.missing-b.missing||b.score-a.score||a.parts.length-b.parts.length||a.id.localeCompare(b.id));
}
