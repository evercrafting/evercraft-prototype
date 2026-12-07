(function (root) {
  "use strict";

  const version = 1;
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

  root.EvercraftGameNight = { version, review, protectsTarget, preventsDestroy, answersSpell, deathRecovery, rebuilds, drawSpell, modesOf };
  if (typeof module !== "undefined") module.exports = root.EvercraftGameNight;
})(globalThis);
