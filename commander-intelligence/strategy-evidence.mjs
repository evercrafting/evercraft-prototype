// Additional public Oracle strategy signals; intentionally not a deck power,
// ranking, synergy, or popularity calculation. The existing commanderTags,
// commanderTribeTerms and commanderPotential remain authoritative for their
// original consumers. These evidence tags extend the public Discovery read model
// only, and each new tag has a specific rules-text clause behind it.
const RULES = Object.freeze([
  ["counters-plus","+1/+1 counters",/\b(?:put|add|move|double|enters? (?:the battlefield )?with)\b[^.\n]{0,85}\+1\/\+1 counters?\b|\b(?:when|whenever|if)\b[^.\n]{0,85}\+1\/\+1 counters? (?:is|are|would be) put\b/i],
  ["counters-minus","-1/-1 counters",/\b(?:put|add|move|double|enters? (?:the battlefield )?with)\b[^.\n]{0,85}-1\/-1 counters?\b|\b(?:when|whenever|if)\b[^.\n]{0,85}-1\/-1 counters? (?:is|are|would be) put\b/i],
  ["proliferate","Proliferate",/(?:^|[,.:;]\s*)(?:you may )?proliferate\b(?!\s+(?:abilities|twice as many))/i],
  ["lifegain","Life gain",/\b(?:when|whenever|if) (?:you gain life|you gained life|you would gain life)\b|\byou (?:may )?gain (?:\d+|X|that much|that many|an amount of) life\b/i],
  ["drain","Life drain",/\b(?:each|target|an) opponent loses? (?:\d+|X|that much|that many) life\b[^.\n]{0,75}\byou gain (?:\d+|X|that much|that many) life\b/i],
  ["landfall","Landfall",/^(?:landfall\s*[—-])|\bwhenever (?:a|another|one or more) lands? (?:you control enters?|enters? (?:the battlefield )?under your control)\b/i],
  ["extra-lands","Extra land plays",/\byou may play (?:an additional|one additional|two additional|any number of) lands?\b/i],
  ["land-recursion","Land recursion",/\byou may (?:play|cast) lands? from your graveyard\b|\breturn [^.\n]{0,65}\bland cards? from (?:your|a) graveyard to the battlefield\b/i],
  ["reanimation","Reanimation",/\breturn [^.\n]{0,65}\bcreature cards? from (?:your|a|any|target player's) graveyard to the battlefield\b|\bput [^.\n]{0,65}\bcreature cards? from (?:your|a|any) graveyard onto the battlefield\b/i],
  ["blink","Blink",/\bexile (?:up to (?:one|two) )?(?:another|target|any number of) [^.\n]{0,65}\b(?:creatures?|permanents?) (?:you control|you own)\b[^\n]{0,210}\breturn (?:it|them|that card|those cards) to the battlefield\b/i],
  ["self-mill","Self-mill",/\byou mill (?:\d+|X|that many|a|one|two|three) cards?\b|(?:^|[,.:;]\s*)(?:you may )?mill (?:\d+|X|that many|a|one|two|three) cards?\b/i],
  ["opponent-mill","Opponent mill",/\b(?:each|target|an) opponent mills (?:\d+|X|that many|a|one|two|three) cards?\b/i],
  ["discard-payoff","Discard payoffs",/\bwhenever (?:you discard|(?:an|each|one or more) opponents? discards?)\b/i],
  ["group-draw","Group draw",/\b(?:each|every) player draws (?:\d+|X|a|one|two|three|that many) cards?\b/i],
  ["auras","Auras",/\b(?:aura spells you cast (?:cost|have)|auras you control (?:have|get|gain)|whenever you cast an aura spell|whenever an aura enters (?:the battlefield )?under your control)\b/i],
  ["equipment","Equipment",/\b(?:equipment (?:spells you cast (?:cost|have)|you control (?:have|get|gain)|equipped to [^.\n]{1,40} (?:has|have|gets))|equip abilities you activate (?:cost|have)|attach (?:target|an?) equipment you control)\b/i],
  ["enchantments","Enchantment payoffs",/\b(?:enchantment spells you cast (?:cost|have)|enchantments you control (?:have|get|gain)|whenever you cast an enchantment spell|whenever (?:an? |another )?enchantment enters (?:the battlefield )?under your control)\b/i],
  ["legendary","Legendary payoffs",/\b(?:legendary spells you cast (?:cost|have)|legendary (?:creatures|permanents) you control (?:have|get|gain)|whenever you cast a legendary spell|whenever (?:a|another) legendary permanent enters (?:the battlefield )?under your control)\b/i],
  ["planeswalkers","Planeswalker payoffs",/\b(?:planeswalker spells you cast (?:cost|have)|planeswalkers you control (?:have|get|gain)|whenever you cast a planeswalker spell|whenever (?:a|another) planeswalker enters (?:the battlefield )?under your control|loyalty abilities of planeswalkers you control)\b/i],
  ["extra-combat","Extra combats",/\b(?:there is|there's|you get|you have) an additional combat phase\b|\bafter this phase, (?:there is|there's) an additional combat phase\b/i],
  ["extra-turn","Extra turns",/(?:^|[,.:;]\s*)(?:you may |you )?take an extra turn after this one\b/i],
  ["tax","Opponent taxes",/\bspells (?:your opponents|opponents) cast cost [^.\n]{1,40} more\b|\babilities (?:your opponents|opponents) activate cost [^.\n]{1,40} more\b/i],
  ["cast-limits","Casting restrictions",/\b(?:each player|players|your opponents|opponents) (?:can't|cannot) cast more than (?:one|two|three|\d+) spells? (?:each|per) turn\b/i],
  ["steal","Control theft",/\bgain control of (?:target|up to (?:one|two) target) [^.\n]{0,70}\b(?:creatures?|permanents?|artifacts?|planeswalkers?) (?:an opponent controls|you don't control)\b/i],
  ["spell-copy","Spell copying",/\bcopy (?:that|target|the next|an?) (?:instant or sorcery |instant |sorcery )?spells?\b/i],
  ["permanent-copy","Permanent copying",/\b(?:create a token that's a copy of|becomes? a copy of) (?:target|another|a|an) [^.\n]{0,52}\b(?:creature|permanent|artifact|enchantment|token)\b/i],
  ["exile-cast","Casting from exile",/\bwhenever you cast (?:a|an|your first|one or more) spells? from exile\b|\byou may cast [^.\n]{0,75}\bfrom exile\b/i],
  ["treasure","Treasure production",/(?:^|[,.:;]\s*)(?:you may |you )?create (?:a|an|one|two|three|four|X|that many|\d+) treasure tokens?\b/i],
  ["clue","Clues and investigate",/(?:^|[,.:;]\s*)(?:you may |you )?investigate\b|(?:^|[,.:;]\s*)(?:you may |you )?create (?:a|an|one|two|three|X|that many|\d+) clue tokens?\b/i],
  ["food","Food production",/(?:^|[,.:;]\s*)(?:you may |you )?create (?:a|an|one|two|three|X|that many|\d+) food tokens?\b/i],
  ["blood","Blood tokens",/(?:^|[,.:;]\s*)(?:you may |you )?create (?:a|an|one|two|three|X|that many|\d+) blood tokens?\b/i],
  ["energy","Energy",/\byou get (?:\{E\}\s*)+|\bpay (?:\{E\}\s*)+:/i],
  ["experience","Experience counters",/\byou get (?:an?|one|two|three|X|that many|\d+) experience counters?\b/i],
  ["poison","Poison counters",/\b(?:each|target|an|that) opponent gets? (?:a|one|two|three|X|that many|\d+) poison counters?\b/i],
  ["special-cast","Alternate casting payoffs",/\bwhenever you cast (?:a|an|one or more) spells? (?:without paying (?:its|their) mana costs?|from anywhere other than your hand)\b/i],
  ["facedown","Face-down payoffs",/\b(?:face-down (?:creatures|permanents) you control (?:have|get|gain)|whenever (?:a|another) permanent you control is turned face up|whenever you turn a permanent face up)\b/i]
].map(([id,label,pattern])=>Object.freeze({id,label,pattern})));
export const STRATEGY_EVIDENCE_VERSION=1;
export const STRATEGY_EVIDENCE_TAGS=Object.freeze(RULES.map(({id,label})=>Object.freeze({id,label})));
// Cheap literal dispatch keeps unrelated rules out of the hot path. Hints are
// deliberately broader than the actual evidence tests and never emit a tag.
const HINTS=Object.freeze({
 "counters-plus":["+1/+1 counter"],"counters-minus":["-1/-1 counter"],proliferate:["proliferate"],
 lifegain:["life"],drain:["life"],landfall:["land"],"extra-lands":["play"],"land-recursion":["graveyard"],reanimation:["graveyard"],
 blink:["exile"],"self-mill":["mill"],"opponent-mill":["mill"],"discard-payoff":["discard"],"group-draw":["player draws"],
 auras:["aura"],equipment:["equip"],enchantments:["enchant"],legendary:["legendary"],planeswalkers:["planeswalker"],"extra-combat":["combat phase"],
 "extra-turn":["extra turn"],tax:["cost"],"cast-limits":["cast more than"],steal:["gain control"],"spell-copy":["copy"],"permanent-copy":["copy"],
 "exile-cast":["exile"],treasure:["treasure"],clue:["investigate","clue"],food:["food"],blood:["blood"],energy:["{e}"],experience:["experience counter"],
 poison:["poison counter"],"special-cast":["spell"],facedown:["face-down","face up"]
});
const cleanText=s=>{
  // Drop reminder-text parentheticals but not other ability lines. Bounded scan,
  // balances nested parentheses, and stops safely if an unmatched opener occurs.
  let out="",depth=0;
  for(const c of s){if(c==="("){depth++;continue;}if(c===")"&&depth){depth--;continue;}if(!depth)out+=c;}
  return out.replace(/[’‘]/g,"'").trim();
};
function abilities(card){
  const faces=Array.isArray(card?.faces)?card.faces.map((face,index)=>({text:face?.ot,face:typeof face?.n==="string"?face.n:null,index})).filter(f=>typeof f.text==="string"&&f.text.trim()):[];
  const records=faces.length?faces:
    [{text:card?.ot,face:typeof card?.n==="string"?card.n:null,index:0}];
  return records.flatMap(({text,face,index})=>typeof text==="string"&&text.length<=10000?
    text.split(/\r?\n/).map(cleanText).filter(clause=>clause.length&&clause.length<=600).map(clause=>({face,index,clause})):[]);
}
const irregular={elf:"elves",dwarf:"dwarves",wolf:"wolves",werewolf:"werewolves",mouse:"mice",ox:"oxen"};
const spellings=type=>{
  const key=type.toLowerCase();
  const terms=[key,key+"s",key+"es"];
  if(/[^aeiou]y$/.test(key))terms.push(key.slice(0,-1)+"ies");
  if(irregular[key])terms.push(irregular[key]);
  return terms;
};
function typeRules(types){
  const alias=new Map();
  for(const type of types){
    if(typeof type!=="string"||!/^\p{L}[\p{L} '\-]{0,45}$/u.test(type))continue;
    for(const a of spellings(type)){
      const prior=alias.get(a);
      if(prior===undefined)alias.set(a,type);
      else if(prior!==type)alias.set(a,null); // ambiguous plural, never infer
    }
  }
  if(!alias.size||alias.size>3000)return [];
  // Capture a bounded candidate type phrase, then do an exact lookup against
  // the catalog aliases. Avoid compiling thousands of alternatives on-device.
  const word="[\\p{L}][\\p{L}'-]*";
  const term="("+word+"(?: "+word+"){0,2}?)";
  // Direct controller-aware tribal buff, cost reducer, or triggered reward.
  // Creating a creature token or being a creature type is not tribal support.
  const positive="(?:you (?:may )?(?:draw|gain|create|add)|draw|create|add|put (?:a|one|two|three|X|that many|[0-9]+) \\+1/\\+1 counters?)";
  const buff="(?:(?:get|gets) \\+(?:[0-9]+|X)/[+](?:[0-9]+|X)|(?:have|has|gain|gains) (?:flying|trample|haste|vigilance|lifelink|deathtouch|first strike|double strike|menace|ward|hexproof|indestructible|protection))";
  const definitions=[
    ["type-buff","(?:^|[.;:]\\s*)(?:other |all |each )?"+term+" (?:creatures? )?you control "+buff+"\\b"],
    ["type-spell-support","(?:^|[.;:]\\s*)(?:all |each )?"+term+" spells you cast cost [^.\\n]{1,45} less\\b"],
    ["type-cast-reward","\\bwhenever you cast (?:an? |one or more )?"+term+" (?:creature )?spells?[^.\\n]{0,45},\\s*"+positive+"\\b"],
    ["type-event-reward","\\bwhenever (?:an? |another |one or more )?"+term+" (?:creatures? )?(?:you control (?:enters?|dies|die|attacks?)|enters? (?:the battlefield )?under your control)[^.\\n]{0,45},\\s*"+positive+"\\b"]
  ];
  return definitions.map(([id,pattern])=>({id,pattern:new RegExp(pattern,"giu"),alias}));
}
// A keyword on the commander and a commander that rewards that keyword
// are different facts. Use the actual observed public keyword vocabulary,
// with reviewed, controller-aware contexts and explicit verb aliases.
// No mechanic inference from incidental mentions or reminder text.
export const MECHANIC_EVIDENCE_VERSION=1;
const mechanicVerbs=Object.freeze({
  cycle:"cycling", proliferate:"proliferate", investigate:"investigate",
  connive:"connive", venture:"venture into the dungeon", cascade:"cascade",
  discover:"discover", explore:"explore", scry:"scry", surveil:"surveil"
});
function mechanicRules(keywords){
  const vocabulary=new Map();
  for(const name of keywords){
    if(typeof name!=="string"||!/^\p{L}[\p{L} '\-]{0,49}$/u.test(name))continue;
    const key=name.toLowerCase();
    if(vocabulary.has(key)&&vocabulary.get(key)!==name)vocabulary.set(key,null);
    else if(!vocabulary.has(key))vocabulary.set(key,name);
  }
  if(!vocabulary.size||vocabulary.size>2000)return ()=>[];
  // Capture bounded words, resolve against exact known terms, not a huge
  // regex compiled from the catalog. The trigger must reward the controller.
  const word="[\\p{L}][\\p{L}'-]*";
  const term="("+word+"(?: "+word+"){0,4}?)";
  const start="(?:^|[.;:]\\s*)";
  const reward="(?:you (?:may )?(?:draw|gain|create|add)|draw|create|add|put (?:a|one|two|three|X|that many|[0-9]+) \\+1/\\+1 counters?)";
  const buff="(?:(?:get|gets) \\+(?:[0-9]+|X)/[+](?:[0-9]+|X)|(?:have|gain) (?:flying|trample|haste|vigilance|lifelink|deathtouch|first strike|double strike|menace|ward|hexproof|indestructible))";
  const reduction="(?:\\{(?:[0-9]+|X|[WUBRGC])\\}\\s*)+ less\\b";
  const definitions=[
    ["mechanic-cost",start+term+" abilities you activate cost "+reduction],
    ["mechanic-cost",start+"spells with "+term+" you cast cost "+reduction],
    ["mechanic-cost",start+"spells you cast with "+term+" cost "+reduction],
    ["mechanic-buff",start+"(?:other )?creatures you control with "+term+" "+buff+"\\b"],
    ["mechanic-buff",start+"(?:other )?creatures with "+term+" you control "+buff+"\\b"],
    ["mechanic-trigger","\\bwhenever you activate (?:an? |one or more )?"+term+" (?:ability|abilities)[^.\\n]{0,35},\\s*"+reward+"\\b"],
    ["mechanic-trigger","\\bwhenever you cast (?:a|an) spell for its "+term+" cost[^.\\n]{0,35},\\s*"+reward+"\\b"],
    ["mechanic-trigger","\\bwhenever you cast (?:a|an) spell with "+term+",\\s*"+reward+"\\b"],
    ["mechanic-trigger","\\bwhenever (?:a|another|one or more) creatures? you control with "+term+" (?:attacks?|dies|die|enters?|deal(?:s)? combat damage)\\b[^.\\n]{0,55},\\s*"+reward+"\\b"],
    ["mechanic-trigger","\\bwhenever (?:a|another|one or more) creatures? with "+term+" you control (?:attacks?|dies|die|enters?|deal(?:s)? combat damage)\\b[^.\\n]{0,55},\\s*"+reward+"\\b"],
    ["mechanic-trigger","\\bwhenever you ("+Object.keys(mechanicVerbs).join("|")+")\\b[^.\\n]{0,55},\\s*"+reward+"\\b",true]
  ].map(([id,pattern,verb=false])=>({id,pattern:new RegExp(pattern,"giu"),verb}));
  // A defined, explicitly granted ability is useful to discover separately
  // from a buff/discount. Require the whole clause, not a partial keyword in a
  // cost, restriction, conditional, list or ability word.
  const grant=new RegExp("^(?:Other )?creatures you control (?:have|gain) "+term+"[.]?$","iu");
  return data=>{
    const lower=data.clause.toLowerCase();
    if(!/(?:you control|you activate|you cast|whenever you)/.test(lower))return [];
    const out=[];
    for(const {id,pattern,verb} of definitions){
      pattern.lastIndex=0;
      for(const m of data.clause.matchAll(pattern)){
        const candidate=m[1]?.toLowerCase(), mechanic=vocabulary.get(verb?mechanicVerbs[candidate]:candidate);
        if(mechanic)out.push({id,mechanic,...data});
      }
    }
    const g=grant.exec(data.clause),mechanic=g&&vocabulary.get(g[1].toLowerCase());
    if(mechanic)out.push({id:"mechanic-grant",mechanic,...data});
    return out;
  };
}
export function createCommanderEvidenceClassifier(observedCreatureTypes=[],observedMechanics=[]){
  const tribal=typeRules(observedCreatureTypes),mechanics=mechanicRules(observedMechanics);
  return card=>{
    const strategy=new Map(),typeSupport=new Map(),mechanicSupport=new Map();
    for(const data of abilities(card)){
      // Explicit prohibitions or prevention clauses cannot turn a negative
      // mention into a positive signal. Casting-restriction rule is intentional.
      const lower=data.clause.toLowerCase();
      const negative=/\b(?:can't|cannot|can't be|would (?:create|put)|instead (?:of|don't)|prevent(?:s)?|don't|doesn't)\b/.test(lower);
      for(const {id,label,pattern} of RULES){
        if(strategy.has(id)||negative&&id!=="cast-limits"||!HINTS[id].some(hint=>lower.includes(hint)))continue;
        if(pattern.test(data.clause))strategy.set(id,{id,label,...data});
      }
      if(!negative)for(const item of mechanics(data)){
        if(!mechanicSupport.has(item.mechanic))mechanicSupport.set(item.mechanic,item);
      }
      if(negative||!/(?:you control|under your control|spells you cast|whenever you cast)/.test(lower))continue;
      for(const {id,pattern,alias} of tribal){
        pattern.lastIndex=0;
        for(const match of data.clause.matchAll(pattern)){
          const type=alias.get(match[1].toLowerCase());
          if(type&&!typeSupport.has(type))typeSupport.set(type,{id,type,...data});
        }
      }
    }
    return {strategy:[...strategy.values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0),
      typeSupport:[...typeSupport.values()].sort((a,b)=>a.type<b.type?-1:a.type>b.type?1:0),
      mechanicSupport:[...mechanicSupport.values()].sort((a,b)=>a.mechanic<b.mechanic?-1:a.mechanic>b.mechanic?1:0)};
  };
}
