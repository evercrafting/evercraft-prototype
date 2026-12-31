// EverCraft's independent mechanical fit model. Public Oracle facts only.
// No popularity, price, historical rankings, LLM calls or external deck data.
export const SYNERGY_MODEL = 4;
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
  tapCreatureAbility: "creature tap abilities", tapArtifactAbility: "artifact tap abilities", blink: "enter-the-battlefield abilities", creatureRecursion: "creature cards in your graveyard",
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
  ["tapCreatureAbility", /untap (?:target|all|another|each|equipped|up to [^,]+target) creatures?\b|untap (?:target|all|another|each) (?:nonland )?permanents?\b/i, 5],
  ["tapArtifactAbility", /untap (?:target|all|another|each|up to [^,]+target) artifacts?\b|untap (?:target|all|another|each) (?:nonland )?permanents?\b/i, 5],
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
      const scopeRisk = /\b(?:opponent controls|opponents control|defending player controls|attacking player controls|target player controls|under (?:an |your )?opponent.s control|opponent.s graveyard|your opponents? (?:casts?|creates?|gains?|draws?))\b/i.test(line);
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
      if (/\{T\}[^:\n]{0,60}:\s*[^\n]+/i.test(line)&&!/^\{T\}: Add /i.test(line)) {
         emit("tapAbility",line,4,true);
         if(creature)emit("tapCreatureAbility",line,5,true);
         if(artifact)emit("tapArtifactAbility",line,5,true);
       }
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
// Estimate the resource that a *matched ability* actually delivers. Never
// credit unrelated text on the candidate or a trigger's input as its output.
function ownEffect(match) {
  const clause=match.direction==="provides"?match.source:match.payoff;
  const action=clause.includes(":")?clause.slice(clause.indexOf(":")+1):
    /^(?:when(?:ever)?|at the beginning of|if)\b/i.test(clause)&&clause.includes(",")?clause.slice(clause.indexOf(",")+1):clause;
  const actual=action.trim();
  const token=/\b(?:create|creates|created)\b[^.]{0,100}\btokens?\b|\btokens?\b[^.]{0,100}\b(?:twice|additional|three times)\b/i.test(actual);
  if(/\b(?:opponents?|each player|target player) draws?\b/i.test(actual))return null;
  if(/\b(?:draw|draws) (?:a|an|one|two|three|four|X|[0-9]+) cards?\b/i.test(actual))return {label:"Card draw",weight:1.28};
  if(token)return {label:/Zombie/i.test(actual)?"Zombie production":"Token production",weight:1.22};
  if(/\b(?:each opponent|target opponent|an opponent) loses?\b|\bdeals? [^.;]{0,45} damage (?:to each|to target|to that) (?:opponent|player)/i.test(actual))return {label:"Life loss & damage",weight:1.16};
  if(/\badd (?:\{|one mana|two mana|X mana|[0-9]+ mana)/i.test(actual))return {label:"Mana generation",weight:1.2};
  if(/\b(?:return|put)\b[^.]{0,100}\bfrom (?:your|a) graveyard\b/i.test(actual))return {label:"Graveyard recovery",weight:1.20};
  if(["tapCreatureAbility","tapArtifactAbility"].includes(match.key)&&match.direction==="benefits")return {label:"Untap engines",weight:1.25};
  if(match.key==="legendaryArtifactETB"||match.key==="artifactCreatureETB"||match.key==="attackTrigger")return {label:"Triggered abilities",weight:1.12};
  if(match.key==="sacrifice"&&match.direction==="benefits"){
    // Repeatedly sacrificing creatures for a temporary stat boost is a real
    // interaction, but not comparable to a resource engine or repeatable draw.
    return {label:"Sacrifice outlets",weight:/\bgets? [+-]\d|\bput [^.;]*\+1\/\+1 counters? on (?:it|this|[A-Z])/i.test(actual)?.62:.83};
  }
  if(["death","tokenDeath","nontokenDeath"].includes(match.key))return {label:"Death payoffs",weight:1};
  if(match.key.startsWith("tribal:"))return {label:topic(match.key),weight:1};
  if(match.key==="sacrifice")return {label:"Sacrifice support",weight:1};
  if(match.key==="creatureToken"||match.key==="token")return {label:"Token support",weight:1};
  return {label:topic(match.key),weight:1};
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
  const specialized=new Set(["counter","creatureToken","artifactToken","treasure","tokenDeath","nontokenDeath","equipment","aura","instSorcery","spellGraveyard","life","drain","discard","mill","exileCast","blink","artifactCreatureETB","legendaryArtifactETB","angelDemonDragon","attackTrigger","tapCreatureAbility","tapArtifactAbility"]);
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
    const output=ownEffect(match);
    const label=output?.label||topic(match.key);
    match.role=label.charAt(0).toUpperCase()+label.slice(1);
    const categories=[match.role];
    if(match.direction==="benefits"){
      if(["death","tokenDeath","nontokenDeath"].includes(match.key))categories.push("Death payoffs");
      if(["token","creatureToken","artifactToken","treasure"].includes(match.key))categories.push("Token payoffs");
      if(match.key==="sacrifice")categories.push("Sacrifice outlets");
    }else if(match.key==="sacrifice")categories.push("Sacrifice support");
    match.roles=[...new Set(categories)];
    if(match.explicit)match.weight*=output?.weight??.75;
    if(match.role==="Untap engines"){
      if(/\b(?:attack|attacks|combat damage)\b/i.test(clause))match.weight*=.82;
      if(/\buntap (?:all|each) creatures?\b/i.test(clause)&&!/you control/i.test(clause))match.weight*=.72;
      if(/\bwhenever (?:a player|an opponent|you) casts?\b/i.test(clause))match.weight*=.67;
      if(/\bpay \{[3-9]\}/i.test(clause))match.weight*=.69;
      const activationCost=clause.match(/^\s*\{(\d+)\}[^:]{0,50}:/);
      if(activationCost)match.weight*=1/(1+Math.max(0,Number(activationCost[1])-1)*.16);
      if(/\{TK\}/i.test(clause))match.weight*=.45;
      if(/\buntap target permanent\b/i.test(clause))match.weight*=.9;
    }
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
  const outletOnly=unique.some(m=>m.explicit&&m.key==="sacrifice"&&m.direction==="benefits")&&
     !unique.some(m=>m.explicit&&["Card draw","Mana generation","Zombie production","Token production","Life loss & damage","Graveyard recovery","Untap engines"].includes(m.role));
   const score=(best.weight + [...strongestByPartner.values()].slice(1,7).reduce((sum,w,i)=>sum+w/(4+i),0)
    + [...strongestByTopic.values()].slice(1,4).reduce((sum,w)=>sum+w*.18,0)) *
    (land&&!strongLand?.55:1) * (unsupported?Math.max(.5,1-.16*unsupported):1) *
    (best.key==="angelDemonDragon"?1:1/(1+cost*.045)) *(outletOnly?.76:1);
  const explicit=unique.filter(item=>item.explicit), top=explicit.slice(0,3), direct=explicit.find(item=>item.commander);
  if(!top.length)top.push(...unique.slice(0,3));
  if(direct&&!top.some(item=>item.commander))top[top.length-1]=direct;
  const evidence=top.map(item=>({...item,topic:topic(item.key)}));
  const first=evidence[0];
  const roles=[...new Set(evidence.filter(match=>match.explicit).flatMap(match=>match.roles))];
  return {score, evidence, roles, role:first.role, commanderFit:unique.some(item=>item.commander), partners:strongestByPartner.size,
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
  const candidates=evidenced.filter(row=>row.score>=floor);
   // Diversity only breaks near-ties in the first viewport/browse chunk.
   // A materially stronger match stays ahead; the complete evidence-ranked
   // tail is retained and there is no artificial quota of matching cards.
   const front=[],remaining=candidates.slice(),counts=new Map();
   while(front.length<12&&remaining.length){
     const ceiling=remaining[0].score;
     let best=0,bestValue=-Infinity;
     for(let i=0;i<remaining.length&&remaining[i].score>=ceiling*.85;i++){
       const row=remaining[i],value=row.score/(1+Math.min(3,counts.get(row.role)||0)*.09);
       if(value>bestValue){best=i;bestValue=value}
     }
     const [row]=remaining.splice(best,1);front.push(row);counts.set(row.role,(counts.get(row.role)||0)+1);
   }
   return {checked,results:front.concat(remaining)};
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
  },
  "7336a541-3ae9-4ab2-acb8-f574c0a5b3a9": {
    "name": "Vito, Thorn of the Dusk Rose",
    "type": "Legendary Creature — Vampire Cleric",
    "text": "Whenever you gain life, target opponent loses that much life. {3}{B}{B}: Creatures you control gain lifelink until end of turn."
  },
  "98e698ae-1a69-469c-9cfb-0e3fedeb71d4": {
    "name": "Enduring Tenacity",
    "type": "Enchantment Creature — Snake Glimmer",
    "text": "Whenever you gain life, target opponent loses that much life. When Enduring Tenacity dies, if it was a creature, return it to the battlefield under its owner's control. It's an enchantment."
  },
  "814b87fe-2a75-4ff2-8637-7e69e3fb285b": {
    "name": "Marauding Blight-Priest",
    "type": "Creature — Vampire Cleric",
    "text": "Whenever you gain life, each opponent loses 1 life."
  },
  "1915a311-209b-4628-8122-af3055a78fed": {
    "name": "Cliffhaven Vampire",
    "type": "Creature — Vampire Warrior Ally",
    "text": "Flying Whenever you gain life, each opponent loses 1 life."
  },
  "fd505c02-c59e-476d-8e88-35da862ddc23": {
    "name": "Bloodthirsty Conqueror",
    "type": "Creature — Vampire Knight",
    "text": "Flying, deathtouch Whenever an opponent loses life, you gain that much life."
  },
  "33666a98-812f-4892-9f8d-33e0cbecc340": {
    "name": "Niv-Mizzet, Parun",
    "type": "Legendary Creature — Dragon Wizard",
    "text": "This spell can't be countered. Flying Whenever you draw a card, Niv-Mizzet deals 1 damage to any target. Whenever a player casts an instant or sorcery spell, you draw a card."
  },
  "223fa044-d387-4884-bf4e-75f1b61c6a46": {
    "name": "Curiosity",
    "type": "Enchantment — Aura",
    "text": "Enchant creature Whenever enchanted creature deals damage to an opponent, you may draw a card."
  },
  "e83b8830-fa97-4e60-b042-005e552a3ceb": {
    "name": "Ophidian Eye",
    "type": "Enchantment — Aura",
    "text": "Flash Enchant creature Whenever enchanted creature deals damage to an opponent, you may draw a card."
  },
  "1576f031-57ca-4894-b461-8ea57b6cefdc": {
    "name": "Tandem Lookout",
    "type": "Creature — Human Scout",
    "text": "Soulbond As long as Tandem Lookout is paired with another creature, each of those creatures has \"Whenever this creature deals damage to an opponent, draw a card.\""
  },
  "959acb66-84ca-4535-bca2-ad591895735e": {
    "name": "Niv-Mizzet, the Firemind",
    "type": "Legendary Creature — Dragon Wizard",
    "text": "Flying Whenever you draw a card, Niv-Mizzet deals 1 damage to any target. {T}: Draw a card."
  },
  "8eb7c0a5-6190-40de-b473-2d1daa3bbe28": {
    "name": "Dualcaster Mage",
    "type": "Creature — Human Wizard",
    "text": "Flash When this creature enters, copy target instant or sorcery spell. You may choose new targets for the copy."
  },
  "83cf1169-5853-4332-b897-7b17d72d76ab": {
    "name": "Twinflame",
    "type": "Sorcery",
    "text": "Strive — This spell costs {2}{R} more to cast for each target beyond the first. Choose any number of target creatures you control. For each of them, create a token that's a copy of that creature, except it has haste. Exile those tokens at the beginning of the next end step."
  },
  "5c80d39e-f3af-4d24-bca0-19f0bd0f5082": {
    "name": "Heat Shimmer",
    "type": "Sorcery",
    "text": "Create a token that's a copy of target creature, except it has haste and \"At the beginning of the end step, exile this token.\""
  },
  "a34b7416-cfe3-4a1e-a8c1-a3056b747519": {
    "name": "Kiki-Jiki, Mirror Breaker",
    "type": "Legendary Creature — Goblin Shaman",
    "text": "Haste {T}: Create a token that's a copy of target nonlegendary creature you control, except it has haste. Sacrifice it at the beginning of the next end step."
  },
  "1dae6f39-2cbd-485c-b190-017a26401fd4": {
    "name": "Zealous Conscripts",
    "type": "Creature — Human Warrior",
    "text": "Haste When this creature enters, gain control of target permanent until end of turn. Untap that permanent. It gains haste until end of turn."
  },
  "83cf4235-eb4e-4c55-839a-f2740d41ed5e": {
    "name": "Pestermite",
    "type": "Creature — Faerie Rogue",
    "text": "Flash Flying When this creature enters, you may tap or untap target permanent."
  },
  "3c939ea6-68b7-4965-b1d3-af1d3dc79778": {
    "name": "Deceiver Exarch",
    "type": "Creature — Phyrexian Cleric",
    "text": "Flash When this creature enters, choose one — • Untap target permanent you control. • Tap target permanent an opponent controls."
  },
  "d7b50175-b473-452a-bb30-19a71c42e649": {
    "name": "Village Bell-Ringer",
    "type": "Creature — Human Scout",
    "text": "Flash When this creature enters, untap all creatures you control."
  },
  "dfbd3afc-9905-4cff-a4f4-df08a4d0a7fa": {
    "name": "Restoration Angel",
    "type": "Creature — Angel",
    "text": "Flash Flying When this creature enters, you may exile target non-Angel creature you control, then return that card to the battlefield under your control."
  },
  "2df3187b-4b91-4de9-9b26-d48a30700cec": {
    "name": "Splinter Twin",
    "type": "Enchantment — Aura",
    "text": "Enchant creature Enchanted creature has \"{T}: Create a token that's a copy of this creature, except it has haste. Exile that token at the beginning of the next end step.\""
  },
  "5f3fe679-aff1-41b3-8d75-c78c2c0636f0": {
    "name": "Saheeli Rai",
    "type": "Legendary Planeswalker — Saheeli",
    "text": "+1: Scry 1. Saheeli Rai deals 1 damage to each opponent. −2: Create a token that's a copy of target artifact or creature you control, except it's an artifact in addition to its other types. That token gains haste. Exile it at the beginning of the next end step. −7: Search your library for up to three artifact cards with different names, put them onto the battlefield, then shuffle."
  },
  "33869ba6-13e5-4e48-8963-92f7965648fb": {
    "name": "Felidar Guardian",
    "type": "Creature — Cat Beast",
    "text": "When this creature enters, you may exile another target permanent you control, then return that card to the battlefield under its owner's control."
  },
  "c3aafcdd-c890-4971-b8a9-5bfcad794c0b": {
    "name": "Altar of the Brood",
    "type": "Artifact",
    "text": "Whenever another permanent you control enters, each opponent mills a card."
  },
  "0bd67481-6bd9-48d6-92bd-8933b5ea1eae": {
    "name": "Peregrine Drake",
    "type": "Creature — Drake",
    "text": "Flying When this creature enters, untap up to five lands."
  },
  "ebef6d84-b724-4a84-bcde-8eb6dc06717d": {
    "name": "Deadeye Navigator",
    "type": "Creature — Spirit",
    "text": "Soulbond As long as Deadeye Navigator is paired with another creature, each of those creatures has \"{1}{U}: Exile this creature, then return it to the battlefield under your control.\""
  },
  "ad0070db-6454-41cb-861f-8f5b8fc2a3b8": {
    "name": "Ghostly Flicker",
    "type": "Instant",
    "text": "Exile two target artifacts, creatures, and/or lands you control, then return those cards to the battlefield under your control."
  },
  "a91a3266-cadd-47a0-9b20-160307f14c07": {
    "name": "Archaeomancer",
    "type": "Creature — Human Wizard",
    "text": "When this creature enters, return target instant or sorcery card from your graveyard to your hand."
  },
  "1de1b591-a73f-4974-b507-8c63e07a0868": {
    "name": "Thassa's Oracle",
    "type": "Creature — Merfolk Wizard",
    "text": "When this creature enters, look at the top X cards of your library, where X is your devotion to blue. Put up to one of them on top of your library and the rest on the bottom of your library in a random order. If X is greater than or equal to the number of cards in your library, you win the game."
  },
  "1a85ba2b-ae10-4917-954a-7709b75a9740": {
    "name": "Tainted Pact",
    "type": "Instant",
    "text": "Exile the top card of your library. You may put that card into your hand unless it has the same name as another card exiled this way. Repeat this process until you put a card into your hand or you exile two cards with the same name, whichever comes first."
  },
  "76b003e0-15af-4f22-bdf2-1ade5430964a": {
    "name": "Zulaport Cutthroat",
    "type": "Creature — Human Rogue Ally",
    "text": "Whenever this creature or another creature you control dies, each opponent loses 1 life and you gain 1 life."
  },
  "84ba3e2c-ea96-470b-92c6-b937dc87549b": {
    "name": "Saffi Eriksdotter",
    "type": "Legendary Creature — Human Scout",
    "text": "Sacrifice Saffi Eriksdotter: When target creature is put into your graveyard this turn, return that card to the battlefield."
  },
  "b2e950fb-cb7e-40a0-a311-5bbdd0477b29": {
    "name": "Sun Titan",
    "type": "Creature — Giant",
    "text": "Vigilance Whenever this creature enters or attacks, you may return target permanent card with mana value 3 or less from your graveyard to the battlefield."
  },
  "d64e9152-ef24-4394-aeb0-9c3befc56549": {
    "name": "Altar of Dementia",
    "type": "Artifact",
    "text": "Sacrifice a creature: Target player mills cards equal to the sacrificed creature's power."
  },
  "1be13ede-98f8-497e-800c-03e5802932b3": {
    "name": "Reveillark",
    "type": "Creature — Elemental",
    "text": "Flying When this creature leaves the battlefield, return up to two target creature cards with power 2 or less from your graveyard to the battlefield. Evoke {5}{W}"
  },
  "8c31fec9-e4b3-4761-990e-7be38eb05604": {
    "name": "Karmic Guide",
    "type": "Creature — Angel Spirit",
    "text": "Flying, protection from black Echo {3}{W}{W} When this creature enters, return target creature card from your graveyard to the battlefield."
  },
  "c53ba31a-ba27-4e17-9a92-311acb1cab29": {
    "name": "Myr Battlesphere",
    "type": "Artifact Creature — Myr Construct",
    "text": "When this creature enters, create four 1/1 colorless Myr artifact creature tokens. Whenever this creature attacks, you may tap X untapped Myr you control. If you do, this creature gets +X/+0 until end of turn and deals X damage to the player or planeswalker it's attacking."
  },
  "f15b3b76-d38a-48db-bb44-3296183c8641": {
    "name": "Chatterfang, Squirrel General",
    "type": "Legendary Creature — Squirrel Warrior",
    "text": "Forestwalk If one or more tokens would be created under your control, those tokens plus that many 1/1 green Squirrel creature tokens are created instead. {B}, Sacrifice X Squirrels: Target creature gets +X/-X until end of turn."
  },
  "c73c1d91-0163-49c6-832a-b9327e7a2c9b": {
    "name": "Mindcrank",
    "type": "Artifact",
    "text": "Whenever an opponent loses life, that player mills that many cards."
  },
  "d5ea905b-4bb6-48d0-9082-c472703db550": {
    "name": "Bloodchief Ascension",
    "type": "Enchantment",
    "text": "At the beginning of each end step, if an opponent lost 2 or more life this turn, you may put a quest counter on this enchantment. Whenever a card is put into an opponent's graveyard from anywhere, if this enchantment has three or more quest counters on it, you may have that player lose 2 life. If you do, you gain 2 life."
  },
  "13575cf9-65c1-4861-b21e-eb2155e07766": {
    "name": "Sensei's Divining Top",
    "type": "Artifact",
    "text": "{1}: Look at the top three cards of your library, then put them back in any order. {T}: Draw a card, then put this artifact on top of its owner's library."
  },
  "994bc16d-fdc6-475c-96df-beeb4d5aa03e": {
    "name": "Mystic Forge",
    "type": "Artifact",
    "text": "You may look at the top card of your library any time. You may cast artifact spells and colorless spells from the top of your library. {T}, Pay 1 life: Exile the top card of your library."
  },
  "18f22960-87ec-43cd-82ea-ec5cabf49ad3": {
    "name": "Foundry Inspector",
    "type": "Artifact Creature — Construct",
    "text": "Artifact spells you cast cost {1} less to cast."
  },
  "2bd111bb-ce02-414c-b5b7-e0e037d8d96b": {
    "name": "Bolas's Citadel",
    "type": "Legendary Artifact",
    "text": "You may look at the top card of your library any time. You may play lands and cast spells from the top of your library. If you cast a spell this way, pay life equal to its mana value rather than pay its mana cost. {T}, Sacrifice ten nonland permanents: Each opponent loses 10 life."
  },
  "5f15125e-ae89-471e-b055-226a783bc7c1": {
    "name": "Aetherflux Reservoir",
    "type": "Artifact",
    "text": "Whenever you cast a spell, you gain 1 life for each spell you've cast this turn. Pay 50 life: This artifact deals 50 damage to any target."
  },
  "ab26fbe2-e808-48b9-8d0d-3fbb6c3d554f": {
    "name": "Narset, Parter of Veils",
    "type": "Legendary Planeswalker — Narset",
    "text": "Each opponent can't draw more than one card each turn. −2: Look at the top four cards of your library. You may reveal a noncreature, nonland card from among them and put it into your hand. Put the rest on the bottom of your library in a random order."
  },
  "37abcc92-9466-47ea-9e0b-5eda2eb62c8e": {
    "name": "Teferi's Puzzle Box",
    "type": "Artifact",
    "text": "At the beginning of each player's draw step, that player puts the cards in their hand on the bottom of their library in any order, then draws that many cards."
  },
  "8586169f-cb8c-4424-ba64-a7c1cc00680e": {
    "name": "Possibility Storm",
    "type": "Enchantment",
    "text": "Whenever a player casts a spell from their hand, that player exiles it, then exiles cards from the top of their library until they exile a card that shares a card type with it. That player may cast that card without paying its mana cost. Then they put all cards exiled with this enchantment on the bottom of their library in a random order."
  },
  "aadd10d0-6dd0-4bdc-8d93-ff08e29a5863": {
    "name": "Drannith Magistrate",
    "type": "Creature — Human Wizard",
    "text": "Your opponents can't cast spells from anywhere other than their hands."
  },
  "cb53bd72-dee8-46fa-b0f9-1eee3a99379a": {
    "name": "Knowledge Pool",
    "type": "Artifact",
    "text": "Imprint — When this artifact enters, each player exiles the top three cards of their library. Whenever a player casts a spell from their hand, that player exiles it. If the player does, they may cast a spell from among other cards exiled with this artifact without paying its mana cost."
  },
  "2b6cbd55-5adc-4a34-ac45-8531705a7ee1": {
    "name": "Teferi, Mage of Zhalfir",
    "type": "Legendary Creature — Human Wizard",
    "text": "Flash Creature cards you own that aren't on the battlefield have flash. Each opponent can cast spells only any time they could cast a sorcery."
  },
  "ae7604bb-4818-45a3-960c-cf3d83f15964": {
    "name": "Teferi, Time Raveler",
    "type": "Legendary Planeswalker — Teferi",
    "text": "Each opponent can cast spells only any time they could cast a sorcery. +1: Until your next turn, you may cast sorcery spells as though they had flash. −3: Return up to one target artifact, creature, or enchantment to its owner's hand. Draw a card."
  },
  "f4e0b557-4f80-4b7c-bfcc-6d4c468faf2e": {
    "name": "Tivit, Seller of Secrets",
    "type": "Legendary Creature — Sphinx Rogue",
    "text": "Flying, ward {3} Council's dilemma — Whenever Tivit enters or deals combat damage to a player, starting with you, each player votes for evidence or bribery. For each evidence vote, investigate. For each bribery vote, create a Treasure token. While voting, you may vote an additional time."
  },
  "3da5977a-36d4-4f32-ab9b-8b93809d818d": {
    "name": "Time Sieve",
    "type": "Artifact",
    "text": "{T}, Sacrifice five artifacts: Take an extra turn after this one."
  },
  "88bef744-550e-4f33-b1ff-a8ee990ec754": {
    "name": "Thopter Foundry",
    "type": "Artifact",
    "text": "{1}, Sacrifice a nontoken artifact: Create a 1/1 blue Thopter artifact creature token with flying. You gain 1 life."
  },
  "215c287d-56a5-46da-b49e-8524b6d320a4": {
    "name": "Sword of the Meek",
    "type": "Artifact — Equipment",
    "text": "Equipped creature gets +1/+2. Equip {2} Whenever a 1/1 creature you control enters, you may return this card from your graveyard to the battlefield, then attach it to that creature."
  },
  "68e1f7e0-a9b3-437f-8086-0c0cb85f2880": {
    "name": "Krark-Clan Ironworks",
    "type": "Artifact",
    "text": "Sacrifice an artifact: Add {C}{C}."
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
  },
  {
    "id": "exquisite-vito",
    "kind": "win",
    "outcome": "Mandatory looping life loss",
    "setup": "Control both permanents. Start by gaining life or making an opponent lose life. Choose a legal opponent for each targeted trigger.",
    "steps": [
      "Life gain triggers Vito, Thorn of the Dusk Rose, making the targeted opponent lose that much life.",
      "Each opponent’s life loss triggers Exquisite Blood, gaining you that much life.",
      "New life gain triggers Vito, Thorn of the Dusk Rose again; the mandatory loop continues while the effects can resolve. The loop is not a guaranteed win through prevention, replacement effects or disruption."
    ],
    "impact": 100,
    "parts": [
      {
        "oracleId": "8f933fae-6c0c-42d7-a817-14760d8285cd",
        "name": "Exquisite Blood",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "7336a541-3ae9-4ab2-acb8-f574c0a5b3a9",
        "name": "Vito, Thorn of the Dusk Rose",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "exquisite-tenacity",
    "kind": "win",
    "outcome": "Mandatory looping life loss",
    "setup": "Control both permanents. Start by gaining life or making an opponent lose life. Choose a legal opponent for each targeted trigger.",
    "steps": [
      "Life gain triggers Enduring Tenacity, making the targeted opponent lose that much life.",
      "Each opponent’s life loss triggers Exquisite Blood, gaining you that much life.",
      "New life gain triggers Enduring Tenacity again; the mandatory loop continues while the effects can resolve. The loop is not a guaranteed win through prevention, replacement effects or disruption."
    ],
    "impact": 100,
    "parts": [
      {
        "oracleId": "8f933fae-6c0c-42d7-a817-14760d8285cd",
        "name": "Exquisite Blood",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "98e698ae-1a69-469c-9cfb-0e3fedeb71d4",
        "name": "Enduring Tenacity",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "exquisite-priest",
    "kind": "win",
    "outcome": "Mandatory looping life loss for each opponent",
    "setup": "Control both permanents. Start by gaining life or making an opponent lose life. Opponents must be able to lose life.",
    "steps": [
      "Life gain triggers Marauding Blight-Priest, making each opponent lose 1 life.",
      "Each opponent’s life loss triggers Exquisite Blood, gaining you that much life.",
      "New life gain triggers Marauding Blight-Priest again; the mandatory loop continues while the effects can resolve. The loop is not a guaranteed win through prevention, replacement effects or disruption."
    ],
    "impact": 100,
    "parts": [
      {
        "oracleId": "8f933fae-6c0c-42d7-a817-14760d8285cd",
        "name": "Exquisite Blood",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "814b87fe-2a75-4ff2-8637-7e69e3fb285b",
        "name": "Marauding Blight-Priest",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "exquisite-cliffhaven",
    "kind": "win",
    "outcome": "Mandatory looping life loss for each opponent",
    "setup": "Control both permanents. Start by gaining life or making an opponent lose life. Opponents must be able to lose life.",
    "steps": [
      "Life gain triggers Cliffhaven Vampire, making each opponent lose 1 life.",
      "Each opponent’s life loss triggers Exquisite Blood, gaining you that much life.",
      "New life gain triggers Cliffhaven Vampire again; the mandatory loop continues while the effects can resolve. The loop is not a guaranteed win through prevention, replacement effects or disruption."
    ],
    "impact": 100,
    "parts": [
      {
        "oracleId": "8f933fae-6c0c-42d7-a817-14760d8285cd",
        "name": "Exquisite Blood",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "1915a311-209b-4628-8122-af3055a78fed",
        "name": "Cliffhaven Vampire",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "conqueror-vito",
    "kind": "win",
    "outcome": "Mandatory looping life loss",
    "setup": "Control both permanents. Start by gaining life or making an opponent lose life. Choose a legal opponent for each targeted trigger.",
    "steps": [
      "Life gain triggers Vito, Thorn of the Dusk Rose, making the targeted opponent lose that much life.",
      "Each opponent’s life loss triggers Bloodthirsty Conqueror, gaining you that much life.",
      "New life gain triggers Vito, Thorn of the Dusk Rose again; the mandatory loop continues while the effects can resolve. The loop is not a guaranteed win through prevention, replacement effects or disruption."
    ],
    "impact": 100,
    "parts": [
      {
        "oracleId": "fd505c02-c59e-476d-8e88-35da862ddc23",
        "name": "Bloodthirsty Conqueror",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "7336a541-3ae9-4ab2-acb8-f574c0a5b3a9",
        "name": "Vito, Thorn of the Dusk Rose",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "conqueror-tenacity",
    "kind": "win",
    "outcome": "Mandatory looping life loss",
    "setup": "Control both permanents. Start by gaining life or making an opponent lose life. Choose a legal opponent for each targeted trigger.",
    "steps": [
      "Life gain triggers Enduring Tenacity, making the targeted opponent lose that much life.",
      "Each opponent’s life loss triggers Bloodthirsty Conqueror, gaining you that much life.",
      "New life gain triggers Enduring Tenacity again; the mandatory loop continues while the effects can resolve. The loop is not a guaranteed win through prevention, replacement effects or disruption."
    ],
    "impact": 100,
    "parts": [
      {
        "oracleId": "fd505c02-c59e-476d-8e88-35da862ddc23",
        "name": "Bloodthirsty Conqueror",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "98e698ae-1a69-469c-9cfb-0e3fedeb71d4",
        "name": "Enduring Tenacity",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "conqueror-priest",
    "kind": "win",
    "outcome": "Mandatory looping life loss for each opponent",
    "setup": "Control both permanents. Start by gaining life or making an opponent lose life. Opponents must be able to lose life.",
    "steps": [
      "Life gain triggers Marauding Blight-Priest, making each opponent lose 1 life.",
      "Each opponent’s life loss triggers Bloodthirsty Conqueror, gaining you that much life.",
      "New life gain triggers Marauding Blight-Priest again; the mandatory loop continues while the effects can resolve. The loop is not a guaranteed win through prevention, replacement effects or disruption."
    ],
    "impact": 100,
    "parts": [
      {
        "oracleId": "fd505c02-c59e-476d-8e88-35da862ddc23",
        "name": "Bloodthirsty Conqueror",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "814b87fe-2a75-4ff2-8637-7e69e3fb285b",
        "name": "Marauding Blight-Priest",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "conqueror-cliffhaven",
    "kind": "win",
    "outcome": "Mandatory looping life loss for each opponent",
    "setup": "Control both permanents. Start by gaining life or making an opponent lose life. Opponents must be able to lose life.",
    "steps": [
      "Life gain triggers Cliffhaven Vampire, making each opponent lose 1 life.",
      "Each opponent’s life loss triggers Bloodthirsty Conqueror, gaining you that much life.",
      "New life gain triggers Cliffhaven Vampire again; the mandatory loop continues while the effects can resolve. The loop is not a guaranteed win through prevention, replacement effects or disruption."
    ],
    "impact": 100,
    "parts": [
      {
        "oracleId": "fd505c02-c59e-476d-8e88-35da862ddc23",
        "name": "Bloodthirsty Conqueror",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "1915a311-209b-4628-8122-af3055a78fed",
        "name": "Cliffhaven Vampire",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "conqueror-bond",
    "kind": "win",
    "outcome": "Mandatory looping life loss",
    "setup": "Control both permanents. Start by gaining life or making an opponent lose life. Choose a legal opponent for each targeted trigger.",
    "steps": [
      "Life gain triggers Sanguine Bond, making the targeted opponent lose that much life.",
      "Each opponent’s life loss triggers Bloodthirsty Conqueror, gaining you that much life.",
      "New life gain triggers Sanguine Bond again; the mandatory loop continues while the effects can resolve. The loop is not a guaranteed win through prevention, replacement effects or disruption."
    ],
    "impact": 100,
    "parts": [
      {
        "oracleId": "fd505c02-c59e-476d-8e88-35da862ddc23",
        "name": "Bloodthirsty Conqueror",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "73089a39-a2f6-4aa2-a058-e6551475153d",
        "name": "Sanguine Bond",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "parun-curiosity",
    "kind": "engine",
    "outcome": "Library-limited damage and card draw",
    "setup": "Control Niv-Mizzet, Parun enchanted by Curiosity. Have cards remaining in your library and a legal opponent to damage. Start by drawing a card, for example when a player casts an instant or sorcery.",
    "steps": [
      "Draw a card.",
      "Niv triggers and deals 1 damage to an opponent. Curiosity triggers an optional draw.",
      "The additional draw triggers Niv again. To stop, decline the optional draw. This chain is limited by cards in your library, not infinite."
    ],
    "impact": 88,
    "suggestMissing": false,
    "parts": [
      {
        "oracleId": "33666a98-812f-4892-9f8d-33e0cbecc340",
        "name": "Niv-Mizzet, Parun",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "223fa044-d387-4884-bf4e-75f1b61c6a46",
        "name": "Curiosity",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "parun-eye",
    "kind": "engine",
    "outcome": "Library-limited damage and card draw",
    "setup": "Control Niv-Mizzet, Parun enchanted by Ophidian Eye. Have cards remaining in your library and a legal opponent to damage. Start by drawing a card, for example when a player casts an instant or sorcery.",
    "steps": [
      "Draw a card.",
      "Niv triggers and deals 1 damage to an opponent. Ophidian Eye triggers an optional draw.",
      "The additional draw triggers Niv again. To stop, decline the optional draw. This chain is limited by cards in your library, not infinite."
    ],
    "impact": 88,
    "suggestMissing": false,
    "parts": [
      {
        "oracleId": "33666a98-812f-4892-9f8d-33e0cbecc340",
        "name": "Niv-Mizzet, Parun",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "e83b8830-fa97-4e60-b042-005e552a3ceb",
        "name": "Ophidian Eye",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "parun-lookout",
    "kind": "engine",
    "outcome": "Library-limited damage and card draw",
    "setup": "Control Niv-Mizzet, Parun paired with Tandem Lookout. Have cards remaining in your library and a legal opponent to damage. Start by drawing a card, for example when a player casts an instant or sorcery.",
    "steps": [
      "Draw a card.",
      "Niv triggers and deals 1 damage to an opponent. Tandem Lookout triggers a mandatory draw.",
      "The additional draw triggers Niv again. To stop, aim the next Niv damage at yourself or a legal non-opponent target. This chain is limited by cards in your library, not infinite."
    ],
    "impact": 88,
    "suggestMissing": false,
    "parts": [
      {
        "oracleId": "33666a98-812f-4892-9f8d-33e0cbecc340",
        "name": "Niv-Mizzet, Parun",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "1576f031-57ca-4894-b461-8ea57b6cefdc",
        "name": "Tandem Lookout",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "firemind-curiosity",
    "kind": "engine",
    "outcome": "Library-limited damage and card draw",
    "setup": "Control Niv-Mizzet, the Firemind enchanted by Curiosity. Have cards remaining in your library and a legal opponent to damage. Niv must be able to tap to start using its draw ability.",
    "steps": [
      "Draw a card using Niv’s tap ability or another draw source.",
      "Niv triggers and deals 1 damage to an opponent. Curiosity triggers an optional draw.",
      "The additional draw triggers Niv again. To stop, decline the optional draw. This chain is limited by cards in your library, not infinite."
    ],
    "impact": 88,
    "suggestMissing": false,
    "parts": [
      {
        "oracleId": "959acb66-84ca-4535-bca2-ad591895735e",
        "name": "Niv-Mizzet, the Firemind",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "223fa044-d387-4884-bf4e-75f1b61c6a46",
        "name": "Curiosity",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "firemind-eye",
    "kind": "engine",
    "outcome": "Library-limited damage and card draw",
    "setup": "Control Niv-Mizzet, the Firemind enchanted by Ophidian Eye. Have cards remaining in your library and a legal opponent to damage. Niv must be able to tap to start using its draw ability.",
    "steps": [
      "Draw a card using Niv’s tap ability or another draw source.",
      "Niv triggers and deals 1 damage to an opponent. Ophidian Eye triggers an optional draw.",
      "The additional draw triggers Niv again. To stop, decline the optional draw. This chain is limited by cards in your library, not infinite."
    ],
    "impact": 88,
    "suggestMissing": false,
    "parts": [
      {
        "oracleId": "959acb66-84ca-4535-bca2-ad591895735e",
        "name": "Niv-Mizzet, the Firemind",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "e83b8830-fa97-4e60-b042-005e552a3ceb",
        "name": "Ophidian Eye",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "firemind-lookout",
    "kind": "engine",
    "outcome": "Library-limited damage and card draw",
    "setup": "Control Niv-Mizzet, the Firemind paired with Tandem Lookout. Have cards remaining in your library and a legal opponent to damage. Niv must be able to tap to start using its draw ability.",
    "steps": [
      "Draw a card using Niv’s tap ability or another draw source.",
      "Niv triggers and deals 1 damage to an opponent. Tandem Lookout triggers a mandatory draw.",
      "The additional draw triggers Niv again. To stop, aim the next Niv damage at yourself or a legal non-opponent target. This chain is limited by cards in your library, not infinite."
    ],
    "impact": 88,
    "suggestMissing": false,
    "parts": [
      {
        "oracleId": "959acb66-84ca-4535-bca2-ad591895735e",
        "name": "Niv-Mizzet, the Firemind",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "1576f031-57ca-4894-b461-8ea57b6cefdc",
        "name": "Tandem Lookout",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "dualcaster-twinflame",
    "kind": "infinite",
    "outcome": "Unbounded hasty creature tokens",
    "setup": "Have Twinflame and Dualcaster Mage available, a legal initial creature target other than Dualcaster Mage, enough mana to cast both, and a timing window to cast the sorcery.",
    "steps": [
      "Cast Twinflame targeting the other creature; retain priority while it is on the stack.",
      "Cast Dualcaster Mage with flash. Its entry trigger copies the original sorcery; change the copy’s target to Dualcaster Mage.",
      "The copy creates a hasty Dualcaster Mage token. Its entry trigger copies the original again; keep targeting Dualcaster Mage.",
      "To stop, target the original legal non-Dualcaster creature instead. Tokens are temporary; combat damage requires an available combat step and legal attacks."
    ],
    "impact": 94,
    "parts": [
      {
        "oracleId": "8eb7c0a5-6190-40de-b473-2d1daa3bbe28",
        "name": "Dualcaster Mage",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "83cf1169-5853-4332-b897-7b17d72d76ab",
        "name": "Twinflame",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "dualcaster-shimmer",
    "kind": "infinite",
    "outcome": "Unbounded hasty creature tokens",
    "setup": "Have Heat Shimmer and Dualcaster Mage available, a legal initial creature target other than Dualcaster Mage, enough mana to cast both, and a timing window to cast the sorcery.",
    "steps": [
      "Cast Heat Shimmer targeting the other creature; retain priority while it is on the stack.",
      "Cast Dualcaster Mage with flash. Its entry trigger copies the original sorcery; change the copy’s target to Dualcaster Mage.",
      "The copy creates a hasty Dualcaster Mage token. Its entry trigger copies the original again; keep targeting Dualcaster Mage.",
      "To stop, target the original legal non-Dualcaster creature instead. Tokens are temporary; combat damage requires an available combat step and legal attacks."
    ],
    "impact": 94,
    "parts": [
      {
        "oracleId": "8eb7c0a5-6190-40de-b473-2d1daa3bbe28",
        "name": "Dualcaster Mage",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "5c80d39e-f3af-4d24-bca0-19f0bd0f5082",
        "name": "Heat Shimmer",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "kiki-conscripts",
    "kind": "infinite",
    "outcome": "Unbounded hasty creature tokens",
    "setup": "Control Kiki-Jiki and Zealous Conscripts. Kiki-Jiki must be untapped and its ability usable; keep Zealous Conscripts as a legal nonlegendary target.",
    "steps": [
      "Tap Kiki-Jiki to create a hasty copy of Zealous Conscripts.",
      "Target Kiki-Jiki with the token’s entry trigger to untap it.",
      "Repeat Kiki-Jiki’s activation as many times as needed. Tokens are sacrificed at the next end step; they are not a guaranteed combat win."
    ],
    "impact": 95,
    "parts": [
      {
        "oracleId": "a34b7416-cfe3-4a1e-a8c1-a3056b747519",
        "name": "Kiki-Jiki, Mirror Breaker",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "1dae6f39-2cbd-485c-b190-017a26401fd4",
        "name": "Zealous Conscripts",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "kiki-pestermite",
    "kind": "infinite",
    "outcome": "Unbounded hasty creature tokens",
    "setup": "Control Kiki-Jiki and Pestermite. Kiki-Jiki must be untapped and its ability usable; keep Pestermite as a legal nonlegendary target.",
    "steps": [
      "Tap Kiki-Jiki to create a hasty copy of Pestermite.",
      "Choose to untap Kiki-Jiki with the token’s entry trigger.",
      "Repeat Kiki-Jiki’s activation as many times as needed. Tokens are sacrificed at the next end step; they are not a guaranteed combat win."
    ],
    "impact": 95,
    "parts": [
      {
        "oracleId": "a34b7416-cfe3-4a1e-a8c1-a3056b747519",
        "name": "Kiki-Jiki, Mirror Breaker",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "83cf4235-eb4e-4c55-839a-f2740d41ed5e",
        "name": "Pestermite",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "kiki-exarch",
    "kind": "infinite",
    "outcome": "Unbounded hasty creature tokens",
    "setup": "Control Kiki-Jiki and Deceiver Exarch. Kiki-Jiki must be untapped and its ability usable; keep Deceiver Exarch as a legal nonlegendary target.",
    "steps": [
      "Tap Kiki-Jiki to create a hasty copy of Deceiver Exarch.",
      "Choose its untap mode and target Kiki-Jiki.",
      "Repeat Kiki-Jiki’s activation as many times as needed. Tokens are sacrificed at the next end step; they are not a guaranteed combat win."
    ],
    "impact": 95,
    "parts": [
      {
        "oracleId": "a34b7416-cfe3-4a1e-a8c1-a3056b747519",
        "name": "Kiki-Jiki, Mirror Breaker",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "3c939ea6-68b7-4965-b1d3-af1d3dc79778",
        "name": "Deceiver Exarch",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "kiki-bell",
    "kind": "infinite",
    "outcome": "Unbounded hasty creature tokens",
    "setup": "Control Kiki-Jiki and Village Bell-Ringer. Kiki-Jiki must be untapped and its ability usable; keep Village Bell-Ringer as a legal nonlegendary target.",
    "steps": [
      "Tap Kiki-Jiki to create a hasty copy of Village Bell-Ringer.",
      "The token’s entry trigger untaps all your creatures, including Kiki-Jiki.",
      "Repeat Kiki-Jiki’s activation as many times as needed. Tokens are sacrificed at the next end step; they are not a guaranteed combat win."
    ],
    "impact": 95,
    "parts": [
      {
        "oracleId": "a34b7416-cfe3-4a1e-a8c1-a3056b747519",
        "name": "Kiki-Jiki, Mirror Breaker",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "d7b50175-b473-452a-bb30-19a71c42e649",
        "name": "Village Bell-Ringer",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "kiki-angel",
    "kind": "infinite",
    "outcome": "Unbounded hasty creature tokens",
    "setup": "Control Kiki-Jiki and Restoration Angel. Kiki-Jiki must be untapped and its ability usable; keep Restoration Angel as a legal nonlegendary target.",
    "steps": [
      "Tap Kiki-Jiki to create a hasty copy of Restoration Angel.",
      "Use the Angel token’s entry trigger to blink Kiki-Jiki, a non-Angel creature. It returns untapped and has haste.",
      "Repeat Kiki-Jiki’s activation as many times as needed. Tokens are sacrificed at the next end step; they are not a guaranteed combat win."
    ],
    "impact": 95,
    "parts": [
      {
        "oracleId": "a34b7416-cfe3-4a1e-a8c1-a3056b747519",
        "name": "Kiki-Jiki, Mirror Breaker",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "dfbd3afc-9905-4cff-a4f4-df08a4d0a7fa",
        "name": "Restoration Angel",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "splinter-conscripts",
    "kind": "infinite",
    "outcome": "Unbounded hasty creature tokens",
    "setup": "Enchant Zealous Conscripts with Splinter Twin. The original creature must be untapped and able to tap; its copy need not have the Aura.",
    "steps": [
      "Tap the enchanted original creature to create a hasty token copy.",
      "Use the token’s entry trigger to untap the original enchanted creature.",
      "Repeat using the original creature. Tokens are exiled at the next end step; attacking requires a combat step."
    ],
    "impact": 95,
    "parts": [
      {
        "oracleId": "2df3187b-4b91-4de9-9b26-d48a30700cec",
        "name": "Splinter Twin",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "1dae6f39-2cbd-485c-b190-017a26401fd4",
        "name": "Zealous Conscripts",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "splinter-pestermite",
    "kind": "infinite",
    "outcome": "Unbounded hasty creature tokens",
    "setup": "Enchant Pestermite with Splinter Twin. The original creature must be untapped and able to tap; its copy need not have the Aura.",
    "steps": [
      "Tap the enchanted original creature to create a hasty token copy.",
      "Use the token’s entry trigger to untap the original enchanted creature.",
      "Repeat using the original creature. Tokens are exiled at the next end step; attacking requires a combat step."
    ],
    "impact": 95,
    "parts": [
      {
        "oracleId": "2df3187b-4b91-4de9-9b26-d48a30700cec",
        "name": "Splinter Twin",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "83cf4235-eb4e-4c55-839a-f2740d41ed5e",
        "name": "Pestermite",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "splinter-exarch",
    "kind": "infinite",
    "outcome": "Unbounded hasty creature tokens",
    "setup": "Enchant Deceiver Exarch with Splinter Twin. The original creature must be untapped and able to tap; its copy need not have the Aura.",
    "steps": [
      "Tap the enchanted original creature to create a hasty token copy.",
      "Choose its untap mode and target the original enchanted creature.",
      "Repeat using the original creature. Tokens are exiled at the next end step; attacking requires a combat step."
    ],
    "impact": 95,
    "parts": [
      {
        "oracleId": "2df3187b-4b91-4de9-9b26-d48a30700cec",
        "name": "Splinter Twin",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "3c939ea6-68b7-4965-b1d3-af1d3dc79778",
        "name": "Deceiver Exarch",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "splinter-bell",
    "kind": "infinite",
    "outcome": "Unbounded hasty creature tokens",
    "setup": "Enchant Village Bell-Ringer with Splinter Twin. The original creature must be untapped and able to tap; its copy need not have the Aura.",
    "steps": [
      "Tap the enchanted original creature to create a hasty token copy.",
      "The token’s trigger untaps all your creatures, including the original.",
      "Repeat using the original creature. Tokens are exiled at the next end step; attacking requires a combat step."
    ],
    "impact": 95,
    "parts": [
      {
        "oracleId": "2df3187b-4b91-4de9-9b26-d48a30700cec",
        "name": "Splinter Twin",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "d7b50175-b473-452a-bb30-19a71c42e649",
        "name": "Village Bell-Ringer",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "saheeli-felidar",
    "kind": "infinite",
    "outcome": "Unbounded hasty Felidar tokens",
    "setup": "Control Saheeli Rai and Felidar Guardian during your main phase with an empty stack. Saheeli must have at least two loyalty and an available loyalty activation.",
    "steps": [
      "Use Saheeli’s −2 to create a hasty Felidar Guardian copy.",
      "The token’s entry trigger blinks Saheeli. She returns as a new permanent with her starting loyalty.",
      "Repeat the new Saheeli’s −2. Stop by declining the token’s blink trigger. Tokens expire at the next end step."
    ],
    "impact": 94,
    "parts": [
      {
        "oracleId": "5f3fe679-aff1-41b3-8d75-c78c2c0636f0",
        "name": "Saheeli Rai",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "33869ba6-13e5-4e48-8963-92f7965648fb",
        "name": "Felidar Guardian",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "felidar-angel-brood",
    "kind": "infinite",
    "outcome": "Repeatable opponent library mill",
    "setup": "Control Altar and either creature, with the other entering. The Angel must be able to target Felidar and Felidar must be able to target Angel.",
    "steps": [
      "Restoration Angel blinks Felidar Guardian, a non-Angel creature.",
      "Felidar’s entry trigger blinks Restoration Angel. Each returning permanent triggers Altar, milling each opponent one card.",
      "Repeat the optional blink triggers as needed. Empty libraries do not cause a loss until a player must draw from one."
    ],
    "impact": 88,
    "parts": [
      {
        "oracleId": "33869ba6-13e5-4e48-8963-92f7965648fb",
        "name": "Felidar Guardian",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "dfbd3afc-9905-4cff-a4f4-df08a4d0a7fa",
        "name": "Restoration Angel",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "c3aafcdd-c890-4971-b8a9-5bfcad794c0b",
        "name": "Altar of the Brood",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "drake-deadeye",
    "kind": "infinite",
    "outcome": "Unbounded mana from lands",
    "setup": "Pair Deadeye Navigator with Peregrine Drake. Control enough lands to produce more than {1}{U} each cycle, including blue mana.",
    "steps": [
      "Tap the lands for mana; pay {1}{U} for Drake’s ability granted by Deadeye.",
      "Drake returns and untaps up to five lands. Pair the two creatures again via soulbond.",
      "Tap those lands and repeat, accumulating the surplus. The mana colors depend on the lands you control."
    ],
    "impact": 91,
    "parts": [
      {
        "oracleId": "0bd67481-6bd9-48d6-92bd-8933b5ea1eae",
        "name": "Peregrine Drake",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "ebef6d84-b724-4a84-bcde-8eb6dc06717d",
        "name": "Deadeye Navigator",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "drake-flicker",
    "kind": "infinite",
    "outcome": "Unbounded mana and entry triggers",
    "setup": "Control Drake and Archaeomancer, have Ghostly Flicker in hand, and control lands that yield more than {2}{U} when tapped and can be untapped by Drake.",
    "steps": [
      "Tap lands for mana and cast Ghostly Flicker targeting Drake and Archaeomancer.",
      "Both return; Drake untaps up to five lands and Archaeomancer’s trigger returns the resolved Flicker from your graveyard to your hand.",
      "Repeat, keeping the surplus mana. Both creatures must remain legal targets and Flicker must reach the graveyard."
    ],
    "impact": 93,
    "parts": [
      {
        "oracleId": "0bd67481-6bd9-48d6-92bd-8933b5ea1eae",
        "name": "Peregrine Drake",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "ad0070db-6454-41cb-861f-8f5b8fc2a3b8",
        "name": "Ghostly Flicker",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "a91a3266-cadd-47a0-9b20-160307f14c07",
        "name": "Archaeomancer",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "oracle-tainted-pact",
    "kind": "win",
    "outcome": "Empty-library win",
    "setup": "Have both spells and mana for {U}{U}{1}{B}. No duplicate names may remain in your library if you intend to exile it completely. You must be able to cast Pact while Oracle’s entry trigger is on the stack.",
    "steps": [
      "Cast Thassa’s Oracle and let it enter. With its triggered ability on the stack, cast Tainted Pact.",
      "Decline to put cards into your hand, exiling the library one card at a time. If a duplicate name appears, Pact stops early.",
      "Resolve Oracle’s trigger. If the library has no more cards than your blue devotion (including an empty library), you win if the trigger resolves."
    ],
    "impact": 100,
    "requiresSingletonLibrary": true,
    "suggestMissing": false,
    "parts": [
      {
        "oracleId": "1de1b591-a73f-4974-b507-8c63e07a0868",
        "name": "Thassa's Oracle",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "1a85ba2b-ae10-4917-954a-7709b75a9740",
        "name": "Tainted Pact",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "mikaeus-ballista-seer",
    "kind": "win",
    "outcome": "Repeatable targeted damage",
    "setup": "Control all three. Mikaeus must grant Walking Ballista undying and +1/+1; Ballista must be able to die with no +1/+1 counters on it.",
    "steps": [
      "Remove every +1/+1 counter from Ballista to deal damage; Mikaeus’s +1/+1 keeps the zero-counter Ballista alive.",
      "Sacrifice the zero-counter Ballista to Viscera Seer. Undying returns it with a +1/+1 counter.",
      "Remove that counter to deal another 1 damage, then sacrifice Ballista again. Repeat while the death and return triggers can resolve."
    ],
    "impact": 100,
    "parts": [
      {
        "oracleId": "5d27c63e-d1ef-48af-b51d-01ebc6daeac9",
        "name": "Mikaeus, the Unhallowed",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "4b515bb0-f275-4400-8032-3173b799ab40",
        "name": "Walking Ballista",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "f82a4e85-526d-4456-b700-7760043a31be",
        "name": "Viscera Seer",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "mikaeus-ballista-feeder",
    "kind": "win",
    "outcome": "Repeatable targeted damage",
    "setup": "Control all three. Mikaeus must grant Walking Ballista undying and +1/+1; Ballista must be able to die with no +1/+1 counters on it.",
    "steps": [
      "Remove every +1/+1 counter from Ballista to deal damage; Mikaeus’s +1/+1 keeps the zero-counter Ballista alive.",
      "Sacrifice the zero-counter Ballista to Carrion Feeder. Undying returns it with a +1/+1 counter.",
      "Remove that counter to deal another 1 damage, then sacrifice Ballista again. Repeat while the death and return triggers can resolve."
    ],
    "impact": 100,
    "parts": [
      {
        "oracleId": "5d27c63e-d1ef-48af-b51d-01ebc6daeac9",
        "name": "Mikaeus, the Unhallowed",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "4b515bb0-f275-4400-8032-3173b799ab40",
        "name": "Walking Ballista",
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
    "id": "gravecrawler-soultrader-zulaport",
    "kind": "win",
    "outcome": "Repeatable all-opponent life loss",
    "setup": "Control all three. Have at least 2 life, and start when you can cast a creature spell. Soultrader must remain a Zombie.",
    "steps": [
      "Pay 1 life and sacrifice Gravecrawler to Warren Soultrader. The death trigger of Zulaport Cutthroat makes each opponent lose 1 life and restores your paid life.",
      "Soultrader creates a Treasure; sacrifice it for {B}.",
      "Because Soultrader is another Zombie, spend that {B} to recast Gravecrawler from your graveyard. Repeat while the required effects resolve."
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
        "oracleId": "ace86e56-efde-4eb7-8815-71456a4c3abe",
        "name": "Warren Soultrader",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "76b003e0-15af-4f22-bdf2-1ade5430964a",
        "name": "Zulaport Cutthroat",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "gravecrawler-soultrader-bastion",
    "kind": "win",
    "outcome": "Repeatable all-opponent life loss",
    "setup": "Control all three. Have at least 2 life, and start when you can cast a creature spell. Soultrader must remain a Zombie.",
    "steps": [
      "Pay 1 life and sacrifice Gravecrawler to Warren Soultrader. The death trigger of Bastion of Remembrance makes each opponent lose 1 life and restores your paid life.",
      "Soultrader creates a Treasure; sacrifice it for {B}.",
      "Because Soultrader is another Zombie, spend that {B} to recast Gravecrawler from your graveyard. Repeat while the required effects resolve."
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
        "oracleId": "ace86e56-efde-4eb7-8815-71456a4c3abe",
        "name": "Warren Soultrader",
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
    "id": "saffi-titan-dementia",
    "kind": "infinite",
    "outcome": "Repeatable targeted library mill",
    "setup": "Control all three. No effect may prevent creatures returning from the graveyard.",
    "steps": [
      "Sacrifice Saffi, targeting Sun Titan with her ability. Let the ability resolve.",
      "Sacrifice Titan to Altar. Saffi’s delayed trigger returns Titan, which can return Saffi from your graveyard.",
      "Repeat; Altar mills a chosen player based on Titan’s power each cycle. A player loses only when unable to draw a required card."
    ],
    "impact": 89,
    "parts": [
      {
        "oracleId": "84ba3e2c-ea96-470b-92c6-b937dc87549b",
        "name": "Saffi Eriksdotter",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "b2e950fb-cb7e-40a0-a311-5bbdd0477b29",
        "name": "Sun Titan",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "d64e9152-ef24-4394-aeb0-9c3befc56549",
        "name": "Altar of Dementia",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "lark-guide-dementia",
    "kind": "infinite",
    "outcome": "Repeatable targeted library mill",
    "setup": "Control all three. Karmic Guide must have power 2 or less in the graveyard and both creatures must be able to return from it.",
    "steps": [
      "Sacrifice Karmic Guide to Altar, then sacrifice Reveillark to Altar.",
      "Reveillark’s leave trigger returns Karmic Guide. Its entry trigger returns Reveillark.",
      "Repeat for arbitrarily many mill cards and creature entry/death triggers. Choose the mill targets; empty libraries alone do not immediately cause a loss."
    ],
    "impact": 89,
    "parts": [
      {
        "oracleId": "1be13ede-98f8-497e-800c-03e5802932b3",
        "name": "Reveillark",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "8c31fec9-e4b3-4761-990e-7be38eb05604",
        "name": "Karmic Guide",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "d64e9152-ef24-4394-aeb0-9c3befc56549",
        "name": "Altar of Dementia",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "deathmantle-myr-ashnod",
    "kind": "infinite",
    "outcome": "Unbounded colorless mana and Myr tokens",
    "setup": "Control all three, with Battlesphere and at least one expendable creature token or {2} available to complete the first return trigger.",
    "steps": [
      "Sacrifice Battlesphere to Altar for {C}{C}; Deathmantle triggers. Sacrifice one expendable creature for two more mana, or use available mana.",
      "Pay {4} to return Battlesphere. It creates four Myr.",
      "Repeat; one Myr per cycle covers the remaining return cost. Retain the extra Myr or sacrifice extras for surplus colorless mana."
    ],
    "impact": 93,
    "parts": [
      {
        "oracleId": "66d41377-626d-4ae6-ba86-17bf0c8b3362",
        "name": "Nim Deathmantle",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "c53ba31a-ba27-4e17-9a92-311acb1cab29",
        "name": "Myr Battlesphere",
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
    "id": "chatterfang-plunderer-ashnod",
    "kind": "infinite",
    "outcome": "Unbounded colorless mana and Treasure",
    "setup": "Control all three and an expendable Squirrel token. Chatterfang and Pitiless Plunderer must remain on the battlefield.",
    "steps": [
      "Sacrifice the Squirrel to Ashnod's Altar for {C}{C}.",
      "Pitiless Plunderer creates a Treasure; Chatterfang adds a new Squirrel to that token creation event.",
      "Repeat using the replacement Squirrel, accumulating Treasures and {C}{C}."
    ],
    "impact": 94,
    "parts": [
      {
        "oracleId": "f15b3b76-d38a-48db-bb44-3296183c8641",
        "name": "Chatterfang, Squirrel General",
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
    "id": "chatterfang-plunderer-feeder",
    "kind": "infinite",
    "outcome": "Unbounded Treasure and Carrion Feeder counters",
    "setup": "Control all three and an expendable Squirrel token. Chatterfang and Pitiless Plunderer must remain on the battlefield.",
    "steps": [
      "Sacrifice the Squirrel to Carrion Feeder for a +1/+1 counter on Carrion Feeder.",
      "Pitiless Plunderer creates a Treasure; Chatterfang adds a new Squirrel to that token creation event.",
      "Repeat using the replacement Squirrel, accumulating Treasures and a +1/+1 counter on Carrion Feeder."
    ],
    "impact": 94,
    "parts": [
      {
        "oracleId": "f15b3b76-d38a-48db-bb44-3296183c8641",
        "name": "Chatterfang, Squirrel General",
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
        "oracleId": "a1cc5e37-b09a-4b7f-afd5-77c1c35aa425",
        "name": "Carrion Feeder",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "mindcrank-ascension",
    "kind": "win",
    "outcome": "Library-limited life loss and mill chain",
    "setup": "Control both, with at least three quest counters on Bloodchief Ascension. Start when an opponent loses life or a card enters an opponent’s graveyard. That opponent must have cards remaining in their library.",
    "steps": [
      "Opponent life loss triggers Mindcrank, milling that player.",
      "Each card entering that opponent’s graveyard triggers Ascension; choose to make that player lose 2 life and gain 2 life.",
      "Each new life-loss event triggers Mindcrank again. The chain stops if the player runs out of cards or the effects stop; it is not inherently infinite or a guaranteed immediate win."
    ],
    "impact": 92,
    "suggestMissing": false,
    "parts": [
      {
        "oracleId": "c73c1d91-0163-49c6-832a-b9327e7a2c9b",
        "name": "Mindcrank",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "d5ea905b-4bb6-48d0-9082-c472703db550",
        "name": "Bloodchief Ascension",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "top-forge-inspector",
    "kind": "engine",
    "outcome": "Library-limited card draw",
    "setup": "Control all three. Top must be untapped; Inspector must reduce Top’s {1} artifact spell cost to zero. Have cards available to draw.",
    "steps": [
      "Tap Top to draw a card and place Top on top of your library.",
      "Mystic Forge lets you cast Top from there, and Foundry Inspector reduces its cost to zero.",
      "The recast Top enters untapped. Repeat for each card you wish to draw, stopping before an unrecoverable empty-library draw."
    ],
    "impact": 90,
    "parts": [
      {
        "oracleId": "13575cf9-65c1-4861-b21e-eb2155e07766",
        "name": "Sensei's Divining Top",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "994bc16d-fdc6-475c-96df-beeb4d5aa03e",
        "name": "Mystic Forge",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "18f22960-87ec-43cd-82ea-ec5cabf49ad3",
        "name": "Foundry Inspector",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "citadel-top-reservoir",
    "kind": "win",
    "outcome": "Library-limited life gain and 50-damage payoff",
    "setup": "Control all three, Top untapped, more than 1 life before casting Top via Citadel, and cards left in the library.",
    "steps": [
      "Tap Top to draw a card and place Top on top of the library.",
      "Cast Top from the library via Citadel, paying 1 life. Aetherflux Reservoir gains life according to your spell count this turn.",
      "Repeat while safe. At 51 or more life, pay 50 life for Reservoir’s damage ability. This depends on life, available draws, and legal targets, not an infinite loop."
    ],
    "impact": 96,
    "suggestMissing": false,
    "parts": [
      {
        "oracleId": "2bd111bb-ce02-414c-b5b7-e0e037d8d96b",
        "name": "Bolas's Citadel",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "13575cf9-65c1-4861-b21e-eb2155e07766",
        "name": "Sensei's Divining Top",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "5f15125e-ae89-471e-b055-226a783bc7c1",
        "name": "Aetherflux Reservoir",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "narset-puzzle-box",
    "kind": "lock",
    "outcome": "Opponent hand suppression",
    "setup": "Control Narset and Puzzle Box when an opponent’s draw step begins. Narset’s draw restriction must apply to that opponent.",
    "steps": [
      "The opponent takes their normal draw for the turn.",
      "Puzzle Box’s draw-step trigger puts their hand on the bottom of their library.",
      "Narset prevents further draws if that player has already drawn once this turn. Other card-to-hand effects, removal, and existing battlefield abilities remain available."
    ],
    "impact": 88,
    "suggestMissing": false,
    "parts": [
      {
        "oracleId": "ab26fbe2-e808-48b9-8d0d-3fbb6c3d554f",
        "name": "Narset, Parter of Veils",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "37abcc92-9466-47ea-9e0b-5eda2eb62c8e",
        "name": "Teferi's Puzzle Box",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "possibility-drannith",
    "kind": "lock",
    "outcome": "Opponent hand-spell casting lock",
    "setup": "Control both. Drannith’s restriction must apply and Possibility Storm’s trigger must resolve.",
    "steps": [
      "When an opponent casts a spell from their hand, Possibility Storm exiles the spell and reveals cards until a matching card type is found.",
      "Drannith prevents the opponent from casting the revealed spell from exile. It also prevents casting from other nonhand zones.",
      "This disrupts hand spells and command-zone casts, not activated or triggered abilities; removal or other effects can break the lock."
    ],
    "impact": 96,
    "suggestMissing": false,
    "parts": [
      {
        "oracleId": "8586169f-cb8c-4424-ba64-a7c1cc00680e",
        "name": "Possibility Storm",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "aadd10d0-6dd0-4bdc-8d93-ff08e29a5863",
        "name": "Drannith Magistrate",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "knowledge-mage",
    "kind": "lock",
    "outcome": "Opponent hand-spell casting lock",
    "setup": "Control Knowledge Pool and Teferi, Mage of Zhalfir. Its opponent casting restriction must apply.",
    "steps": [
      "An opponent casts a spell from their hand; Knowledge Pool’s trigger exiles that spell.",
      "The trigger would allow casting another exiled spell during its resolution. Teferi prevents that casting because it is not a time the opponent could cast a sorcery.",
      "Opponent hand spells are interrupted while the pieces remain; other zones, abilities and effects can still matter."
    ],
    "impact": 95,
    "suggestMissing": false,
    "parts": [
      {
        "oracleId": "cb53bd72-dee8-46fa-b0f9-1eee3a99379a",
        "name": "Knowledge Pool",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "2b6cbd55-5adc-4a34-ac45-8531705a7ee1",
        "name": "Teferi, Mage of Zhalfir",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "knowledge-raveler",
    "kind": "lock",
    "outcome": "Opponent hand-spell casting lock",
    "setup": "Control Knowledge Pool and Teferi, Time Raveler. Its opponent casting restriction must apply.",
    "steps": [
      "An opponent casts a spell from their hand; Knowledge Pool’s trigger exiles that spell.",
      "The trigger would allow casting another exiled spell during its resolution. Teferi prevents that casting because it is not a time the opponent could cast a sorcery.",
      "Opponent hand spells are interrupted while the pieces remain; other zones, abilities and effects can still matter."
    ],
    "impact": 95,
    "suggestMissing": false,
    "parts": [
      {
        "oracleId": "cb53bd72-dee8-46fa-b0f9-1eee3a99379a",
        "name": "Knowledge Pool",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "ae7604bb-4818-45a3-960c-cf3d83f15964",
        "name": "Teferi, Time Raveler",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "tivit-time-sieve",
    "kind": "engine",
    "outcome": "Repeatable conditional extra turns",
    "setup": "Control both. In a four-player game, all four players must vote and Tivit must take its extra vote; keep five expendable artifacts and Time Sieve untapped. Tivit must keep connecting with a player or entering.",
    "steps": [
      "Tivit enters or deals combat damage to a player. Four votes plus your extra vote produce five Clues/Treasures.",
      "Tap Time Sieve and sacrifice five artifacts for an extra turn.",
      "On that turn, untap Sieve and trigger Tivit again to replenish the five artifacts. Fewer players, blocked combat, or fewer artifact tokens can break the chain."
    ],
    "impact": 94,
    "suggestMissing": false,
    "parts": [
      {
        "oracleId": "f4e0b557-4f80-4b7c-bfcc-6d4c468faf2e",
        "name": "Tivit, Seller of Secrets",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "3da5977a-36d4-4f32-ab9b-8b93809d818d",
        "name": "Time Sieve",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "thopter-sword-kci",
    "kind": "infinite",
    "outcome": "Unbounded colorless mana and life gain",
    "setup": "Control all three, with {1} available for the first activation. Sword must be a nontoken artifact and the new Thopter must enter as a 1/1 creature.",
    "steps": [
      "Pay {1} and sacrifice Sword to Thopter Foundry. Create a 1/1 Thopter and gain 1 life.",
      "The Thopter’s entry triggers Sword’s return and attachment. Sacrifice the Thopter to Krark-Clan Ironworks for {C}{C}.",
      "Repeat, using one colorless mana to pay Foundry and retaining the other. Sword must remain able to return from the graveyard."
    ],
    "impact": 93,
    "parts": [
      {
        "oracleId": "88bef744-550e-4f33-b1ff-a8ee990ec754",
        "name": "Thopter Foundry",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "215c287d-56a5-46da-b49e-8524b6d320a4",
        "name": "Sword of the Meek",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "68e1f7e0-a9b3-437f-8086-0c0cb85f2880",
        "name": "Krark-Clan Ironworks",
        "quantity": 1,
        "commander": false
      }
    ]
  },
  {
    "id": "thopter-sword-ashnod",
    "kind": "infinite",
    "outcome": "Unbounded colorless mana and life gain",
    "setup": "Control all three, with {1} available for the first activation. Sword must be a nontoken artifact and the new Thopter must enter as a 1/1 creature.",
    "steps": [
      "Pay {1} and sacrifice Sword to Thopter Foundry. Create a 1/1 Thopter and gain 1 life.",
      "The Thopter’s entry triggers Sword’s return and attachment. Sacrifice the Thopter to Ashnod's Altar for {C}{C}.",
      "Repeat, using one colorless mana to pay Foundry and retaining the other. Sword must remain able to return from the graveyard."
    ],
    "impact": 93,
    "parts": [
      {
        "oracleId": "88bef744-550e-4f33-b1ff-a8ee990ec754",
        "name": "Thopter Foundry",
        "quantity": 1,
        "commander": false
      },
      {
        "oracleId": "215c287d-56a5-46da-b49e-8524b6d320a4",
        "name": "Sword of the Meek",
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
  const libraryNames=new Set();let singletonLibrary=true;
  for(const entry of entries){
    if(entry.board!=="main"||entry.commander||!(entry.qty>0))continue;
    const name=normalizeName(cardName(entry.card));
    if(!name||entry.qty!==1||libraryNames.has(name)){singletonLibrary=false;break}
    libraryNames.add(name);
  }
  for(const recipe of [...snapshotRecipes(snapshot,guides),...ownDeckComboRecipes]){
    if(recipe.requiresSingletonLibrary&&!singletonLibrary)continue;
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
    if(missing.length&&(recipe.suggestMissing===false||missing.length!==1||!verified||(!hasCommander&&ownedCount<2)||
      (recipe.kind!=="engine"&&!allowMissingInfinite)))continue;
    const key=parts.map(p=>p.oracleId).sort().join("|");
    if(seen.has(key))continue;seen.add(key);
    rows.push({...recipe,parts,missing:missing.length,verified,commanderFit:hasCommander,
      score:recipe.impact+(hasCommander?10:0)-Math.max(0,parts.length-2)*4});
  }
  return rows.sort((a,b)=>a.missing-b.missing||b.score-a.score||a.parts.length-b.parts.length||a.id.localeCompare(b.id));
}
