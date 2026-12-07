(function (root) {
  "use strict";

  const version = 2;
  const topics = [
    ["commander", /(?:commander|general).{0,65}(?:remov|kill|exil|counter|bounc|protect|tax)|(?:protect|target|remov|kill|exil|counter|bounc).{0,65}(?:commander|general)/i],
    ["wipe", /board\s*(?:wipe|clear)|wip(?:e|ed|es)|wrath|damnation|toxic deluge|farewell|rebuild/i],
    ["mana", /mana (?:screw|flood)|flood(?:ed|ing)?|miss(?:ed|ing)?.{0,12}land drops?|(?:not enough|ran out of|low on).{0,12}(?:lands?|mana)|stuck (?:on|at)|color.screw|too many lands/i],
    ["draw", /empty hand|ran out of cards|top.?deck|(?:couldn.t|didn.t|no|need more) draw|card draw/i],
    ["interaction", /combo|couldn.t (?:stop|interact|answer)|need.{0,20}(?:interaction|removal)|counterspell|opponent.{0,20}(?:won|win)/i],
    ["finish", /stall|close (?:the game|it out)|finish(?:er|ing)?|couldn.t win|durdl/i],
  ];

  function modesOf(card) {
    const faces = card.faces?.some(face => face.ot && face.tl)
      ? card.faces
      : [{ n: card.n, tl: card.tl?.split(" // ")[0], ot: card.ot?.split(" // ")[0] }];
    return faces.filter(face => face.n && face.tl && face.ot).map((face, index) => ({
      ...face,
      instant: /^Instant\b/.test(face.tl) &&
        (index === 0 || ["adventure", "modal_dfc", "split"].includes(card.layout)),
      text: face.ot.replace(/\([^)]*\)/g, ""),
      slug: card.s,
    }));
  }

  function examples(cards, predicate) {
    return cards.flatMap(modesOf).filter(predicate).slice(0, 3)
      .map(({ n, tl, slug }) => ({ name: n, type: tl, slug }));
  }

  function protectsTarget(mode) {
    return mode.instant && /(?:target creature you control|creatures you control|target permanent you control).{0,100}(?:hexproof|shroud|protection from|phase[sd]? out)/i.test(mode.text);
  }

  function preventsDestroy(mode) {
    return mode.instant && /(?:target creature|creatures you control|permanents you control).{0,100}(?:gain|gains) indestructible/i.test(mode.text);
  }

  function answersSpell(mode) {
    return mode.instant && /counter target (?:[a-z-]+ )?spell/i.test(mode.text);
  }

  function deathRecovery(mode) {
    return /(?:when(?:ever)? (?:this|that|enchanted) (?:creature|permanent) dies|when this (?:creature|permanent) dies).{0,130}return (?:it|that card|this card) to the battlefield/i.test(mode.text);
  }

  function rebuilds(mode) {
    return /(?:return|put) target creature card from (?:a|your) graveyard (?:on|un)?to the battlefield/i.test(mode.text);
  }

  function drawSpell(mode) {
    return /^(?:Instant|Sorcery)\b/.test(mode.tl) && /(?:^|\.\s+)you (?:may )?draw (?:a|one|two|three|four|X|\d+) cards?/im.test(mode.text);
  }

  function review(note, cards, mana, context = []) {
    let selected = topics.filter(([, pattern]) => pattern.test(note)).map(([id]) => id);
    const shortFollowup = !selected.length && /\b(?:exil\w*|destroy\w*|sacrific\w*|bounc\w*|counter\w*|toughness|destroy|graveyard|upkeep)\b/i.test(note);
    if(shortFollowup)selected=topics.filter(([,pattern])=>context.some(prior=>pattern.test(prior))).map(([id])=>id);
    const advice = [];
    const add = (title, body, evidence = []) => advice.push({ title, body, evidence });
    const lower = note.toLowerCase();
    if(shortFollowup&&selected.includes("commander")&&/\bexil\w*\b/.test(lower)){
      add("For exile removal", "If the spell targets your commander, use applicable protection or phase your commander out while it’s on the stack. For a non-targeting exile effect, keep the commander back if you can or look for a way to phase it out.", examples(cards,protectsTarget));
      add("Identify the spell", "Which card exiled your commander? Its targets and timing determine the response.");
      return {version,topics:selected,advice};
    }
    if(shortFollowup&&selected.includes("commander")&&/\bbounc\w*\b/.test(lower)){
      add("When your commander is bounced", "If it goes to your hand, you can leave it there and cast it from hand without commander tax. If you put it back in the command zone instead, the normal tax applies there.", examples(cards,protectsTarget));
      return {version,topics:selected,advice};
    }
    if (selected.includes("commander")) {
      const stopsTargeting = examples(cards, protectsTarget);
      const destroyOnly = examples(cards, preventsDestroy);
      const onStack = examples(cards, answersSpell);
      add("Identify what took your commander out",
        "If it was targeted removal, look for protection that makes your commander an illegal target or phases it out. Indestructible helps against destroy effects, but exile, bounce, sacrifice, and reducing toughness to zero can still get through. If the commander spell was countered, creature protection on the battlefield won’t help.",
        stopsTargeting);
      if (destroyOnly.length&&!/exil|bounc|sacrific|toughness/i.test(lower)) add("For destroy effects", "These instant spells can grant indestructible. Read the target restrictions and keep the mana open only when that line matters.", destroyOnly);
      const recover = examples(cards, deathRecovery);
      if (recover.length&&!/exil|bounc|counter/i.test(lower)) add("If your commander dies", "These effects can return a creature after it dies when their stated conditions are met. Read the spell type and setup. If you want it to return from the graveyard, leave it there for the ability.",recover);
      if (onStack.length) add("While the removal spell is on the stack", "These instants can counter a spell if it meets the conditions printed on the card. Check those conditions before committing your commander.", onStack);
      if (/\bexil\w*\b/i.test(lower)){
        add("For exile removal", "If the effect targets your commander, make the target illegal or phase the commander out before the spell resolves. If the effect exiles without targeting, consider phasing or holding your commander back until that effect has been used.");
      }
      add("Try a sequencing change", "When the table leaves mana open, wait a turn if you can deploy your commander with protection available. If the commander keeps getting answered, test an independent engine before paying commander tax again.");
    }
    if (selected.includes("wipe")) {
      add("Match protection to the wipe", "For a destroy wipe, indestructible can keep eligible creatures alive. Against exile or a toughness reduction, look for phasing or plan to rebuild. Hold back one engine or source of bodies if your current board already applies pressure.",
        examples(cards, mode => mode.instant && /(?:creatures|permanents) you control.{0,90}(?:indestructible|phase[sd]? out)/i.test(mode.text)));
      add("Plan your next turn", "Recursion needs a legal card in the graveyard and the timing printed on the card. A token-heavy deck may need a fresh token maker instead.", examples(cards, rebuilds));
    }
    if (selected.includes("mana")) {
      const flood = /flood|too many lands/.test(lower);
      add(flood ? "Check whether the excess mana had a use" : "Find the first missed land drop",
        mana.lands+" lands + "+mana.mdfc+" land-face MDFCs = "+mana.eff+" effective lands in this list. "+
        (flood ? "Track how often your hand runs out of spells while mana is available. Test a repeatable draw engine or mana sink before cutting lands based on one game."
          : "Record the keep, the first missed turn, and which color was short. An MDFC counts as a potential land, but using its spell side or playing a tapped land can still delay your play."));
    }
    if (selected.includes("draw")) add("Plan your next refill",
      "If you spent most of your hand setting up, hold back one threat and look for a way to refill. Check the timing and any extra costs on your draw spells.", examples(cards, drawSpell));
    if (selected.includes("interaction")) add("Find the last point you could intervene",
      "Name the winning spell or ability and the permanent it depended on. A spell counter can answer an eligible spell on the stack. Creature removal matters only if removing that creature changes the outcome.", examples(cards, answersSpell));
    if (selected.includes("finish")) add("Measure what your board can actually convert",
      "Write down the damage or life loss you could produce that turn and how much an opponent could block or interrupt. Test whether committing a payoff earlier beats saving it for a larger turn.");
    const virtue=cards.find(card=>card.s==="virtue-of-persistence"||card.n?.startsWith("Virtue of Persistence"));
    if(virtue&&selected.some(topic=>["commander","interaction","wipe"].includes(topic))){
      const modes=modesOf(virtue);
      if(modes.some(mode=>mode.n==="Virtue of Persistence"&&/^Enchantment\b/.test(mode.tl)&&/beginning of your upkeep/i.test(mode.text))&&
        modes.some(mode=>mode.n==="Locthwain Scorn"&&/^Sorcery\b/.test(mode.tl))){
        add("Timing check · Virtue of Persistence", "The enchantment returns a creature on your upkeep. Locthwain Scorn is a sorcery Adventure that gives a creature −3/−3. These are proactive plays and won’t protect your commander in response to removal.",
          modes.map(({ n, tl, slug })=>({name:n,type:tl,slug})));
      }
    }
    if (!selected.length && /\b(?:weakness(?:es)?|weak spots?|improve|upgrade)\b/i.test(note)) {
      add("Check the deck’s setup", mana.eff+" effective lands in the saved list, including "+mana.mdfc+" land-face MDFCs. Look at the turn you fell behind. Did you miss mana, run out of cards, or lose a key permanent?");
      add("Check your recovery options", "These spells are a starting point for rebuilding after a creature dies. Read the targeting, timing, and cost on each one.", examples(cards, rebuilds));
    }
    const namedModes=cards.flatMap(modesOf).filter(mode=>mode.n.length>=5 && lower.includes(mode.n.toLowerCase())).slice(0,3);
    if (!selected.length && namedModes.length) {
      for (const mode of namedModes) add(mode.n, mode.ot, [{name:mode.n,type:mode.tl,slug:mode.slug}]);
      add("Walk through the play", "What was on the battlefield or stack, and whose turn was it? If you’re checking a combo, include each card and what you expect to repeat.");
    }
    if (!advice.length) add("Add one detail from the game", "What card or ability resolved, what were you trying to do, and what mana or cards did you have available? That gives the next review a specific play to examine.");
    else if (selected.includes("commander") && !/exil|destroy|sacrifice|counter|bounc|-\d/i.test(lower))
      add("One detail would narrow this down", "Which card removed your commander? The answer changes if it destroyed, exiled, bounced, or forced a sacrifice.");
    return { version, topics: selected, advice };
  }

  const ruleTopics = [
    [/\bdouble strike\b/i, ["702.4b","510.4"]],
    [/\bfirst strike\b/i, ["702.7b","510.4"]],
    [/\btrample\b/i, ["702.19b"]],
    [/\bdeathtouch\b/i, ["702.2b","702.2c"]],
    [/\bindestructible\b/i, ["702.12b"]],
    [/\b(?:haste|summoning sickness)\b/i, ["302.6","702.10b"]],
    [/\bmulligan\b/i, ["103.5","103.5c"]],
  ];

  function ruleReferences(query) {
    return ruleTopics.flatMap(([pattern,ids])=>pattern.test(query)?ids:[]);
  }

  function swapRequest(query) {
    const clean=query.trim().replace(/[?!]+$/,"").trim();
    const replace=/\breplace\s+(.+?)\s+with\s+(.+)$/i.exec(clean);
    if(replace)return {cut:replace[1],add:replace[2]};
    const addFor=/\b(?:cut|remove|take out)(?:\s+(?:a card|something|a creature))?\s+for\s+(.+)$/i.exec(clean);
    if(addFor)return {add:addFor[1]};
    const swap=/\bswap\s+(.+?)\s+for\s+(.+)$/i.exec(clean);
    if(swap)return {cut:swap[1],add:swap[2]};
    const direct=/\bshould i (add|cut|remove)\s+(.+)$/i.exec(clean);
    if(direct&&!/^(?:more|less|some|another|a|an)\s|^(?:ramp|draw|interaction|removal|protection|recursion|lands?)$/i.test(direct[2])){
      return direct[1].toLowerCase()==="add"?{add:direct[2]}:{cut:direct[2]};
    }
    return {};
  }

  function deckIntent(question, context = []) {
    const query = question.toLowerCase();
    if (/\b(?:is my deck legal|check (?:my )?deck legality|why (?:isn.t|is not) my deck legal|why can.t i analyze)\b/.test(query)) return "legality";
    if(/\b[1-9]\d{2}\.\d{1,3}[a-z]{0,2}\b/.test(query)||
       /\b(?:how (?:does|do)|what (?:is|does)|explain)\b/.test(query)&&ruleReferences(query).length)return "rules";
    if (/\b(?:cr\s+\d{3}(?:\.\d+[a-z]{0,2})?|rules?\s+(?:for|about|say|question)|what (?:is|does) (?:ward|hexproof|commander tax|commander damage|priority)|how does (?:ward|hexproof|priority|commander tax|commander damage) work)\b/.test(query)) return "rules";
    if (/\b(?:does|do|what|which|show|find|check)\b.{0,55}\b(?:infinite|combos?|loops?)\b/.test(query) &&
        !/\b(?:stop|opponent|answer|interact)\b/.test(query)) return "combos";
    if (/\b(?:upgrade|upgrades|swaps?|replace|replacement|cuts?)\b|\b(?:what|which)\b.{0,35}\b(?:add|remove)\b|\bshould i (?:add|remove|cut)\b/.test(query)) return "swaps";
    if (/\b(?:weakness(?:es)?|weak spots?|deck health|deck check|game plan|improve my deck|what (?:does|should) my deck)\b/.test(query)) return "overview";
    if (/\b(?:what does|how does|how do i use|what role does)\b.{2,100}\b(?:do|work|fit|play)\b|\b(?:explain|tell me about)\b/.test(query)) return "card";
    if ((swapBudget(query)!==null||/\b(?:cheaper|instead|any alternatives?|lower mana value)\b/.test(query)) &&
        context.length&&deckIntent(context.at(-1),context.slice(0,-1))==="swaps") return "swaps";
    return "play";
  }

  function normalizedCardName(text) {
    return String(text||"").toLowerCase().normalize("NFKD").replace(/\p{M}/gu,"").replace(/[^\p{L}\p{N}]+/gu," ").trim();
  }

  function cardNameMatches(left,right) {
    return String(left||"").split(" // ").some(part=>String(right||"").split(" // ")
      .some(other=>normalizedCardName(part)===normalizedCardName(other)));
  }

  function namedDeckCards(query,cards) {
    const words=" "+normalizedCardName(query)+" ";
    return cards.filter(card=>String(card.n||"").split(" // ").some(part=>{
      const name=normalizedCardName(part);
      return name.length>=4&&words.includes(" "+name+" ");
    }));
  }

  function swapBudget(query) {
    const amount=/\b(?:under|below|up to|at most|max(?:imum)?|budget(?: of| is)?)[ :]*\$\s*(\d+(?:\.\d{1,2})?)(?!\d|[.,]\d)/i.exec(query);
    return amount?Number(amount[1]):null;
  }

  function swapRole(query) {
    if (/\b(?:draw|card advantage)\b/i.test(query)) return ["card draw"];
    if (/\b(?:ramp|mana rocks?)\b/i.test(query)) return ["ramp"];
    if (/\b(?:board wipes?|sweepers?)\b/i.test(query)) return ["board wipe"];
    if (/\b(?:removal|interaction)\b/i.test(query)) return ["removal","counterspell"];
    if (/\b(?:protection|protect)\b/i.test(query)) return ["protection"];
    if (/\b(?:recursion|reanimation)\b/i.test(query)) return ["recursion"];
    return null;
  }

  function distinctSwaps(rows, limit) {
    const adds=new Set(),cuts=new Set(),result=[];
    for(const row of rows){
      const add=normalizedCardName(row.add),cut=normalizedCardName(row.cut);
      if(!add||!cut||adds.has(add)||cuts.has(cut))continue;
      result.push(row);
      adds.add(add);
      cuts.add(cut);
      if(result.length===limit)break;
    }
    return result;
  }

  function roleGaps(counts={},targets={}) {
    const labels={ramp:"Ramp",draw:"Card draw",removal:"Removal",wipe:"Board wipes",protection:"Protection",recursion:"Recursion",counter:"Counterspells"};
    return Object.entries(labels).flatMap(([role,label])=>{
      const count=counts[role],target=targets[role];
      return Number.isFinite(count)&&Number.isFinite(target)&&count<target?[{label,count,target}]:[];
    }).sort((a,b)=>(b.target-b.count)-(a.target-a.count)).slice(0,3);
  }

  root.EvercraftGameNight = { version, review, deckIntent, swapRequest, ruleReferences, namedDeckCards, cardNameMatches, swapBudget, swapRole, distinctSwaps, roleGaps, protectsTarget, preventsDestroy, answersSpell, deathRecovery, rebuilds, drawSpell, modesOf };
  if (typeof module !== "undefined") module.exports = root.EvercraftGameNight;
})(globalThis);
