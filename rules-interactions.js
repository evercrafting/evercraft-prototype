(function (root) {
  "use strict";

  const verifiedRules = "524f5195a1e5f54bb13c735edf399ac717a4458e2713f398d1a3e6877186b829";
  const gandalfAbility = "If a legendary permanent or an artifact entering or leaving the battlefield causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.";
  const gandalfNotes = "https://magic.wizards.com/en/news/feature/the-lord-of-the-rings-tales-of-middle-earth-release-notes";
  const triggerCitations = ["101.4", "603.3b", "405.2", "608.1"];

  function triggerOrder(snapshot, facts) {
    if (snapshot.sha256 !== verifiedRules) return {error:"Trigger ordering needs review against this edition of the rules."};
    const seats = [facts.seatA, facts.seatB];
    const groups = [facts.groupA, facts.groupB];
    if (!seats.every(seat => Number.isInteger(seat) && seat >= 0 && seat <= 7) ||
        !groups.every(group => group === "ordinary" || group === "triggering")) {
      return {error:"Choose both controllers and both trigger conditions."};
    }
    if (groups[0] === groups[1] && seats[0] === seats[1]) {
      return {
        title:"The controller chooses the order",
        detail:"Both abilities go on the stack in the same pass. The one their controller puts on top resolves ahead of the other if both stay on the stack and all players pass.",
        citations:triggerCitations
      };
    }
    const first = groups[0] === groups[1] ? (seats[0] < seats[1] ? "A" : "B") :
      (groups[0] === "ordinary" ? "A" : "B");
    const second = first === "A" ? "B" : "A";
    return {
      title:"Trigger "+second+" resolves ahead of trigger "+first,
      detail:"Put trigger "+first+" on the stack first. Trigger "+second+" goes above it. This is their relative order, assuming both stay on the stack and players pass.",
      reason:groups[0] === groups[1] ?
        "Within the same pass, the controller earlier in turn order from the active player puts their trigger on the stack first." :
        "Abilities that trigger because another ability triggered are put on the stack in the second pass, after the ordinary triggers.",
      citations:triggerCitations
    };
  }

  function gandalfTriggers(snapshot, oracleText, facts) {
    if (snapshot.sha256 !== verifiedRules) return {error:"Gandalf’s interaction needs review against this edition of the rules."};
    if (!["enter", "leave"].includes(facts.event) ||
        ![facts.qualifying, facts.controls].every(value => value === "yes" || value === "no")) {
      return {error:"Choose the event, the permanent’s type, and who controls the ability’s source."};
    }
    if (!oracleText?.split(/\r?\n/).some(line => line.trim() === gandalfAbility)) {
      return {needsOracle:true,error:"Gandalf’s current Oracle ability could not be verified. No trigger count was calculated."};
    }
    const qualifies = facts.qualifying === "yes", controls = facts.controls === "yes";
    const doubles = qualifies && controls;
    return {
      title:doubles ? "The ability triggers twice" : "The ability triggers once",
      detail:doubles ? "Gandalf adds one trigger to the original. You don’t need to control the permanent that entered or left." :
        !qualifies ? "The permanent was neither legendary nor an artifact at the relevant time, so Gandalf adds no trigger." :
          "The ability’s source isn’t a permanent you control, so Gandalf adds no trigger.",
      citations:facts.event === "enter" ? ["603.2d", "603.6a"] : ["603.2d", "603.6c", "603.10a"],
      cardSource:gandalfNotes
    };
  }

  function triggerGroups(items, players, activePlayer) {
    const active = players.indexOf(activePlayer);
    if (active < 0 || items.some(item => !players.includes(item.ctrl) ||
        !["ordinary", "triggering"].includes(item.tg))) return null;
    const turnOrder = players.slice(active).concat(players.slice(0, active));
    return ["ordinary", "triggering"].flatMap(group =>
      turnOrder.map(player => items.filter(item => item.tg === group && item.ctrl === player))
        .filter(items => items.length));
  }

  function targetCheck(snapshot, facts) {
    if (snapshot.sha256 !== verifiedRules) return {error:"Target checks need review against this edition of the rules."};
    if (facts.kind !== "instant-sorcery-ability") return {error:"Confirm this is an instant, sorcery, or ability. Permanent spells use different resolution rules."};
    if (!Number.isSafeInteger(facts.total) || facts.total < 1 ||
        !Number.isSafeInteger(facts.legal) || facts.legal < 0 || facts.legal > facts.total) {
      return {error:"Enter the total targets and how many are still legal. Unknown legality needs to be checked first."};
    }
    return {
      title:facts.legal === 0 ? "It does not resolve" : "It passes the target check",
      detail:facts.legal === 0 ?
        "Every target is illegal. Remove the spell or ability from the stack. If it’s a spell, put it into its owner’s graveyard." :
        "At least one target is still legal. Apply the instructions that can still be followed. The spell or ability can’t affect an illegal target for the part that targets it. Other resolution conditions can still matter.",
      citations:["608.2a", "608.2b"]
    };
  }

  function interveningIf(snapshot, facts) {
    if (!supports(snapshot)) return {error:"Intervening-if checks need review against this edition of the rules."};
    if (!["true","false"].includes(facts.atEvent)) return {error:"Confirm whether the condition was true at the trigger event."};
    if (facts.atEvent === "false") return {
      title:"The ability never triggers",
      detail:"The intervening condition was false when the event happened. A later change cannot make that event trigger this ability.",
      citations:["603.4"]
    };
    if (!["true","false"].includes(facts.atResolution)) return {error:"Confirm whether the condition is true as the ability would resolve."};
    return facts.atResolution === "false" ? {
      title:"The ability is removed without effect",
      detail:"It triggered, but the intervening condition is now false. Remove the ability from the stack.",
      citations:["603.4","608.2a"]
    } : {
      title:"It passes the intervening-if check",
      detail:"The condition was true both times. Continue checking any targets and other requirements for resolution.",
      citations:["603.4","608.2a"]
    };
  }

  function activatedMana(snapshot, facts) {
    if (!supports(snapshot)) return {error:"Mana abilities need review against this rules edition."};
    const criteria={mana:"yes",target:"no",loyalty:"no",library:"no"};
    const disqualified=Object.entries(criteria).some(([key,expected])=>
      ["yes","no"].includes(facts[key]) && facts[key]!==expected);
    if(disqualified)return {title:"This activated ability uses the stack",
      detail:"A player with priority can respond after activation, subject to any restrictions on that response.",
      citations:["605.1a","605.5","117.4"]};
    if(Object.keys(criteria).some(key=>!["yes","no"].includes(facts[key])))return {error:"Check the remaining conditions before deciding whether anyone can respond."};
    return {title:"This activated mana ability resolves immediately",
      detail:"Players cannot respond between activation and resolution. It still qualifies if the current board makes it produce zero mana.",
      citations:["605.1a","605.2","605.3b"]};
  }

  function supports(snapshot){return snapshot?.sha256===verifiedRules}

  // A phrase selects questions to offer. Only an explicit fact choice selects an explanation.
  const playGuides = [
    {id:"mana", matches:/\b(?:mana abilit|mana dork\b.*?\b(?:taps?|mana)|taps? for (?:white|blue|black|red|green|colorless)\b|tap(?:ping)? .*?(?:mana|sol ring)|(?:stifle|counter|respond).*?sol ring)/i,
      question:"Which object or action are you asking about?", citations:["605.1a","605.3b","605.1b","605.4a","115.1"],
      choices:[
        ["Casting the artifact spell","The artifact spell goes on the stack. A response must be legal for that spell. An effect that targets only an activated or triggered ability cannot target the spell."],
        ["Activating an ability","Check the four activated-mana criteria below, using the ability’s actual cost and effect."],
        ["A triggered ability that adds mana","Check its trigger event, whether it requires a target, and whether it could produce mana. A nontargeted ability that could add mana and triggers from mana being added or from activating or resolving an activated mana ability resolves immediately. Other triggered abilities follow the normal stack rules."]]},
    {id:"targets", matches:/\b(?:blink(?:ed|ing)?|flicker(?:ed|ing)?|came back|leaves? and returns?|illegal targets?|targets?.*illegal|fizzl)/i,
      question:"At resolution, which of the original targets are still legal?",citations:["400.7","608.2b"],
      choices:[["All targets became illegal","For a targeted instant, sorcery or ability, remove it without resolving. Ordinarily an object that left and returned is a new object."],
        ["At least one target remains legal","For a targeted instant, sorcery or ability, continue the other resolution checks. Resolve as far as possible for the remaining legal targets. Check each targeting clause separately."]]},
    {id:"priority",matches:/\b(?:priority|chance to act|who (?:acts|goes) next|gets? to respond)\b/i,
      question:"What has just happened?",citations:["117.3b","117.3c","117.3d","117.4","117.5"],
      choices:[["A nonmana spell or ability resolved","Check state-based actions and put waiting triggers on the stack. The active player gets priority first."],
        ["The priority holder cast a spell or activated an ability","After required checks, that player gets priority again. They may pass or take another legal action."],
        ["Someone passed","The next player in turn order gets priority unless everyone has now passed in succession. With all passes, resolve one top object or end the step or phase if the stack is empty."]]},
    {id:"source",matches:/\b(?:kill|destroy|remove|bounce|dies?).*\b(?:source|pinger|activated ability|(?:its|their|that creature.s) (?:triggered |activated )?ability|trigger already|damage is waiting)|\b(?:source|pinger).*\b(?:dies|destroyed|removed)\b/i,
      question:"Was the activated or triggered ability already on the stack?",citations:["113.7a","608.2b"],
      choices:[["Yes, only its source was removed","The ability stays on the stack. Check its targets and instructions at resolution. Some effects need information about the source or direct that source to act."],
        ["No ability was on the stack yet","Check the activation timing or the exact trigger event. Some leaves-the-battlefield triggers look back at the prior game state."]]},
    {id:"toughness",matches:/\b(?:0\/0|zero toughness|0 toughness|toughness (?:is |of )?(?:0|zero))\b/i,
      question:"When would the creature have zero or less toughness?",citations:["704.5f","704.3","117.5"],
      choices:[["When a player would receive priority","Put the creature into its owner’s graveyard during state-based actions. There is no priority window to pump it first."],
        ["Partway through a resolving spell or ability","Finish resolving that object first. Recheck the creature’s toughness when state-based actions are next performed."]]},
    {id:"commander",matches:/\bcommander\b.*\b(?:exil\w*|died|dies|graveyard|special zone)\b/i,
      question:"Where did the commander actually go?",citations:["903.9a","903.9b","603.3","704.3"],
      choices:[["It entered a graveyard or exile","If it entered that zone since the last state-based action check and is still there, its owner may move it to the command zone at that check. A death trigger can already have triggered."],
        ["It would enter a hand or library","Its owner may apply the command-zone replacement effect instead. The move to hand or library then does not happen."]]},
    {id:"replacement",matches:/\b(?:replacement effects?|both .*instead|instead.*(?:pick|choose|first)|two .*instead)\b/i,
      question:"Do multiple replacement or prevention effects still apply to the same event?",citations:["616.1","616.1a","616.1b","616.1c","616.1d","616.1e","616.1f"],
      choices:[["Yes, to one affected player or object","That player or the affected object’s controller (owner if there is no controller) chooses among eligible effects in the first applicable category in CR 616.1a–e. Apply one, then reevaluate the modified event."],["One effect has already changed the event","Check the revised event again. An effect may cease to apply or become applicable. The original list of effects is insufficient to determine the next choice."]]},
    {id:"triggers",matches:/\btriggers?\b.*\b(?:together|order|first|last|simultaneous)|\b(?:upkeep|simultaneous|same time)\b.*\btriggers?\b/i,
      question:"Were the triggers waiting at the same priority check?",citations:["603.3b","101.4","405.2","608.1"],
      choices:[["Yes, individual player turns","Use the trigger-order checker for the active player, controllers and trigger conditions. Controllers place ordinary triggers in turn order first, then triggers caused by another ability triggering."],["They were put on the stack at different times","Keep their actual placement order. The most recently placed object is on top unless something subsequently changes the stack."]]},
    {id:"layers",matches:/\b(?:layers?|dependencies|timestamp)\b/i,question:"Are the continuous effects in the same layer and sublayer?",citations:["613.1","613.7","613.8","613.8a","613.8b"],
      choices:[["Different layers or sublayers","Apply the applicable layer and sublayer order first."],["Same layer and sublayer","Test the dependency criteria in CR 613.8a using both effects’ exact text. Apply a dependency before its dependent effect. Timestamp order settles independent effects and dependency loops as specified by CR 613.8b."]]},
    {id:"copy",matches:/\bcop(?:y|ied|ying)\b.*\b(?:spell|cast)\b/i,question:"What exactly is being copied?",citations:["707.10","707.12"],
      choices:[["A spell already on the stack","The copy is placed on the stack. Creating it does not cast it or trigger abilities that require casting a spell."],["A card that an effect lets me cast","Follow that permission. If you actually cast the copy of the card, that is a casting event."]]}
  ];
  function guidesFor(question,snapshot){
    return supports(snapshot)?playGuides.filter(guide=>guide.matches.test(question)):[];
  }
  function targetState(targets){
    if(!targets?.length)return "none";
    if(targets.some(target=>target.state==="unchecked"))return "unchecked";
    return targets.some(target=>target.state==="legal")?"some":"all-illegal";
  }
  function passPriority(stack){
    if(!stack.guided||stack.pend||stack.passes>=stack.players.length)return false;
    const index=stack.players.indexOf(stack.priority);
    if(index<0)return false;
    stack.passes++;
    stack.priority=stack.players[(index+1)%stack.players.length];
    return true;
  }

  // Reconstruct explicit response chains, not an inferred game state. Every
  // event after the first must explicitly be a response. Exact Oracle identity
  // is required for every name; no guessed names, timing, or targets.
  const actor = "(?:i|you|they|(?:(?:my|your|an|the) )?opponent(?: [1-3])?|player [1-4])";
  const verb = "(?:casts?|responds? with)";
  const questionPattern = "(?:what happens|what resolves first|which spell resolves first|what(?:'s| is) the (?:stack|resolution) order|how does the stack resolve)";
  const responsePrefix = "(?:in response,?\\s*)?";
  const eventHead = new RegExp("^("+responsePrefix+")("+actor+")\\s+("+verb+")\\s+", "i");
  const separator = new RegExp("(?:\\s*[,.;]\\s*|\\s+(?:and then|and|then)\\s+)(?:(?:and then|and|then)\\s+)?(?="+responsePrefix+actor+"\\s+"+verb+"\\s+)", "i");
  const querySuffix = new RegExp("[,.;]?\\s+"+questionPattern+"[?.!]*$", "i");
  const queryPrefix = new RegExp("^"+questionPattern+"\\s+if\\s+", "i");
  function describedSpellEvents(question,contextNames=[]){
    let text=String(question||"").trim().replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g," ");
    if(text.length>900)return null;
    if(queryPrefix.test(text))text=text.replace(queryPrefix,"").replace(/[?.!]+$/,"");
    else if(querySuffix.test(text))text=text.replace(querySuffix,"").replace(/^if\s+/i,"");
    else return null;
    // Keep a response prefix with its action, not a separate comma-delimited event.
    text=text.replace(/\bin response,\s*/gi,"in response ");
    const chunks=text.split(separator);
    if(chunks.length<2||chunks.length>5)return null;
    const events=[];
    const cleanName=value=>{
      const n=value.trim().replace(/^"([^"]+)"$/,"$1");
      const reference=n.toLowerCase();
      const ordinal=reference.match(/^(?:the )?(first|second|third|fourth|fifth) (?:card|one)$/);
      const numbered=reference.match(/^card ([1-5])$/);
      const index=ordinal?["first","second","third","fourth","fifth"].indexOf(ordinal[1]):numbered?Number(numbered[1])-1:-1;
      if(index>=0)return contextNames[index]||null;
      if(/^(?:this|that|the scanned) (?:card|one|spell)$/.test(reference))return contextNames.length===1?contextNames[0]:null;
      return n.length>0&&n.length<=100&&!/[.!?;\n"]/.test(n)?n:null;
    };
    for(const [index,chunk] of chunks.entries()){
      const head=chunk.match(eventHead);
      if(!head)return null;
      let rest=chunk.slice(head[0].length).trim();
      const suffix=/\s+in response(?:\s+to (?:it|that spell))?$/i;
      const response=!!head[1]||/^respond/i.test(head[3])||suffix.test(rest);
      if((index===0&&response)||(index>0&&!response))return null;
      rest=rest.replace(suffix,"");
      const target=rest.match(/^(.+?)\s+targeting\s+(.+)$/i);
      const name=cleanName(target?target[1]:rest);
      const targetName=target&&cleanName(target[2]);
      if(!name||target&&!targetName)return null;
      events.push({name,target:targetName||null});
    }
    return events;
  }
  function describedSpellNames(question,contextNames=[]){
    return describedSpellEvents(question,contextNames)?.map(event=>event.name)||null;
  }
  function describedSpellOrder(question,cards,snapshot,contextNames=[]){
    const events=describedSpellEvents(question,contextNames);
    if(!supports(snapshot)||!events||!Array.isArray(cards)||cards.length!==events.length)return null;
    const normalize=name=>String(name||"").trim().toLowerCase().replace(/[’‘]/g,"'");
    const types=card=>(card.tl||"").split(" — ")[0];
    if(!cards.every((card,index)=>card&&!card.oracleCached&&normalize(card.n)===normalize(events[index].name)&&
      (!card.faces||card.faces.length<=1)&&/\b(?:Instant|Sorcery|Creature|Artifact|Enchantment|Planeswalker|Battle)\b/i.test(types(card))&&
      !/\bLand\b/i.test(types(card))))return null;
    const citations=["405.2","405.5","117.4","608.1"];
    const top=cards[cards.length-1],targetName=events[events.length-1].target;
    const targets=targetName?cards.slice(0,-1).filter(card=>normalize(card.n)===normalize(targetName)):[];
    const target=targets.length===1?targets[0]:null;
    // Only these simple, unconditional counter instructions are reviewed.
    // Never infer a target, predict the full chain, or ignore effects that
    // could prevent the counter. Unknown target/Oracle stays order-only.
    const text=String(top.ot||"").trim();
    const canTarget=target&&(
      text==="Counter target spell."||
      text==="Counter target noncreature spell."&&!/\bCreature\b/i.test(types(target))||
      text==="Counter target instant spell."&&/\bInstant\b/i.test(types(target))||
      text==="Counter target instant or sorcery spell."&&/\b(?:Instant|Sorcery)\b/i.test(types(target)));
    const counter=canTarget?{spell:top.n,target:target.n,oracle:text}:null;
    if(counter)citations.push("608.2b","701.6a","101.2");
    return {topFirst:cards.slice().reverse(),citations,counter};
  }

  // Direct answers for explicitly stated common rules questions. Unlike a
  // keyword hit, these fully matched intents select a reviewed proposition.
  // Explanations are conditional where additional facts could matter.
  function directRulesQuestion(question,snapshot){
    if(!supports(snapshot))return null;
    const q=String(question||"").trim().toLowerCase().replace(/[’‘]/g,"'").replace(/[?.!]+$/,"").replace(/\s+/g," ");
    if(/^(?:who (?:gets|receives|has) priority after (?:a |the )?(?:(?:nonmana|non-mana) )?(?:spell|ability|spell or ability) resolves|after (?:a |the )?(?:spell|ability|spell or ability) resolves,? who (?:gets|receives|has) priority)$/.test(q))return {
      title:"The active player gets priority",
      detail:"After a nonmana spell or ability resolves, perform state-based actions and put waiting triggers on the stack. Then the player whose turn it is gets priority. A mana ability is different: it doesn't start a new priority round.",
      citations:["117.3b","117.5","605.3b","605.4a"]};
    if(/^(?:can (?:i|you|they|my opponent|an opponent|players) respond to (?:a |an )?(?:activated )?mana ability|do (?:activated )?mana abilities use the stack)$/.test(q))return {
      title:"Mana abilities resolve immediately",
      detail:"A qualifying activated mana ability doesn't use the stack, so no player can respond between activation and resolution. Casting a mana-producing artifact or creature is still casting a spell and can be responded to normally. Confirm that the particular ability meets the mana-ability criteria.",
      citations:["605.1a","605.3b","605.4a"]};
    if(/^(?:does (?:destroying|removing|killing) (?:the |its |a )?(?:source|creature) (?:stop|counter|remove) (?:the |its |an )?(?:activated|triggered) ability(?: on the stack)?|if (?:the |its )?source (?:dies|is destroyed|is removed),? does (?:the |its )?(?:activated|triggered) ability still resolve)$/.test(q))return {
      title:"Removing the source doesn't remove its ability",
      detail:"Once a triggered or activated ability is on the stack, it exists independently of its source. It can still resolve if its targets and other resolution requirements are satisfied. If the ability wasn't activated or hadn't triggered yet, check the actual event or timing.",
      citations:["113.7a","608.2b"]};
    if(/^(?:can (?:i|you|they) (?:respond|save (?:it|the creature)) (?:to|when|if) (?:a |the )?creature (?:has|gets|reaches) (?:0|zero) toughness|what happens (?:if|when) (?:a |an |the )?(?:indestructible )?creature has (?:0|zero) toughness)$/.test(q))return {
      title:"Zero toughness puts the creature in the graveyard",
      detail:"When state-based actions are next checked, a creature with toughness zero or less goes to its owner's graveyard, even if it's indestructible. No player can respond to that state-based action. If toughness changes during a resolving effect, finish that effect before checking.",
      citations:["704.5f","704.3","117.5"]};
    if(/^(?:does (?:a |my |the )?commander (?:still )?die if (?:i|you|its owner) (?:put|move) (?:it|the commander) (?:in|into|to) the command zone|can (?:i|you) (?:put|move) (?:my |your |a |the )?commander (?:back )?(?:in|into|to) the command zone (?:after|when) it dies)$/.test(q))return {
      title:"Yes, if it actually went to the graveyard",
      detail:"A commander that is put into a graveyard from the battlefield dies, so death triggers can trigger. Its owner may move it from the graveyard to the command zone at the next state-based action check if it is still there. An effect replacing the graveyard move changes whether it died.",
      citations:["700.4","903.9a","704.3"]};
    if(/^(?:what happens if all (?:the |its )?targets (?:are|become) illegal|does (?:a |the )?(?:spell|ability) resolve if all (?:the |its )?targets (?:are|become) illegal)$/.test(q))return {
      title:"It doesn't resolve if every target is illegal",
      detail:"For a targeted instant, sorcery or ability, check its targets at resolution. If all are illegal, remove it from the stack without resolving. If at least one remains legal, continue the other resolution checks and apply the effect where possible.",
      citations:["608.2b"]};
    if(/^(?:what order do simultaneous triggers go on the stack|how (?:do|are) simultaneous triggers (?:go on|put on|ordered on) the stack|who orders simultaneous triggered abilities)$/.test(q))return {
      title:"The active player puts their triggers on first",
      detail:"Ordinary triggers waiting for the same priority check are placed on the stack by controllers in turn order starting with the active player. Each controller chooses the order of their own triggers. Then place abilities that triggered because another ability triggered in a second pass. The last object put on top is checked first if everyone passes.",
      citations:["101.4","603.3b","405.2","117.4"]};
    if(/^(?:can (?:i|you|they) respond after (?:a|the) spell resolves|can (?:i|you|they) respond between spells (?:on the stack|resolving))$/.test(q))return {
      title:"Yes, if you have priority",
      detail:"Only the top object resolves after everyone passes. Perform state-based actions, put waiting triggers on the stack, and give the active player priority. Other players can act when they receive priority, before the next object resolves.",
      citations:["117.3b","117.4","117.5"]};
    return null;
  }
  function reviewedCardQuestion(question,cards,snapshot){
    if(!supports(snapshot)||!cards.length||cards.some(card=>card.oracleCached))return null;
    const q=String(question||"").trim().toLowerCase().replace(/[?.!]+$/,"").replace(/[’‘]/g,"'");
    if(cards.length===1){
      const card=cards[0],name=String(card.n||"").toLowerCase();
      const subject=q.replaceAll(name,"this card");
      const mana=String(card.ot||"").split(/\r?\n/).map(line=>line.trim()).filter(line=>/^\{T\}: Add (?:\{[WUBRGC]\})+\.$/.test(line));
      if(mana.length===1&&/^(?:can (?:i|you|they|my opponent|an opponent) respond (?:to|when) (?:i |you )?(?:tap|tapping) this card(?: for mana)?|does tapping this card for mana use the stack|can (?:i|you|they) counter this card's mana ability)$/.test(subject)){
        return {title:"This mana ability resolves immediately",detail:"The current Oracle ability "+mana[0]+" adds mana, has no target, is not a loyalty ability, and does not require looking at a library. Players cannot respond to its activation. Casting the card itself is a separate action.",citations:["605.1a","605.3b"],cardSource:card};
      }
      if(String(card.ot||"").trim()==="Counter target spell."&&/^(?:can (?:i|you|they) (?:use|cast) this card to counter (?:a |an )?(?:triggered|activated) ability|can this card counter (?:a |an )?(?:triggered|activated) ability)$/.test(subject)){
        return {title:"No — this card counters spells, not abilities",detail:"The current Oracle instruction targets a spell. An activated or triggered ability on the stack is not a spell; choose an effect that can target that ability instead.",citations:["112.1","113.1c","115.1a","701.6a"],cardSource:card};
      }
    }
    return null;
  }
  function cardOverviewIntent(question,cards=[]){
    const q=String(question||"").trim().toLowerCase().replace(/[?.!]+$/,"");
    if(/^(?:what (?:does|do) (?:this|that|these|the scanned) (?:card|cards) do|explain (?:this|that|these|the scanned) (?:card|cards)|what are (?:these|the scanned) cards)$/.test(q))return true;
    const name=cards.length===1?String(cards[0].n||"").toLowerCase():"";
    return !!name&&[name,"what does "+name+" do","how does "+name+" work","explain "+name].includes(q);
  }
  const resolvers = {reviewedCardQuestion,cardOverviewIntent,describedSpellEvents,describedSpellNames,describedSpellOrder,directRulesQuestion,guidesFor,targetState,passPriority,triggerOrder, gandalfTriggers, triggerGroups, targetCheck, interveningIf, activatedMana, supports};
  if (typeof module === "object" && module.exports) module.exports = resolvers;
  else root.EvercraftRulesInteractions = resolvers;
})(globalThis);
