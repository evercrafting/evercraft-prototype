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
