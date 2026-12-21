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
      question:"Which object or action are you asking about?", citations:["605.1a","605.3b","605.1b","605.4a","115.1","305.1","116.2a"],
      choices:[
        ["Casting a spell","A spell goes on the stack; a response must be legal for that spell. An effect that targets only an activated or triggered ability cannot target it."],
        ["Playing a land","Playing a land is a special action that does not use the stack. Its separate abilities may or may not use the stack."],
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
  const questionPattern = "(?:what happens(?: next)?|what resolves first|which spell resolves first|walk me through the stack|what(?:'s| is) the (?:stack|resolution) order|how does the stack resolve)";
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
  // Only extend a previously verified explicit scenario when the next
  // question explicitly supplies exactly one additional response. Never
  // treat a new scan, a request to predict the future, or a resolved spell
  // as evidence of an additional cast.
  function extendDescribedSpellQuestion(prior,reply,contextNames=[]){
    const previous=describedSpellEvents(prior,contextNames);
    if(!previous||previous.length>=5)return null;
    let base=String(prior).trim().replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g," ");
    if(queryPrefix.test(base))base=base.replace(queryPrefix,"").replace(/[?.!]+$/,"");
    else if(querySuffix.test(base))base=base.replace(querySuffix,"").replace(/^if\s+/i,"");
    else return null;
    let clause=String(reply||"").trim().replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g," ");
    if(!/^(?:then |what if |in response[, ]|i respond(?:s)? with |my opponent responds? with |they respond(?:s)? with )/i.test(clause))return null;
    clause=clause.replace(/^(?:then |what if )/i,"").replace(querySuffix,"").replace(/[?.!]+$/,"");
    const combined=base+". "+clause+". What happens next?";
    const events=describedSpellEvents(combined,contextNames);
    return events?.length===previous.length+1&&previous.every((event,i)=>event.name===events[i].name&&event.target===events[i].target)?combined:null;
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
      text==="Counter target creature spell."&&/\bCreature\b/i.test(types(target))||
      text==="Counter target instant spell."&&/\bInstant\b/i.test(types(target))||
      text==="Counter target instant or sorcery spell."&&/\b(?:Instant|Sorcery)\b/i.test(types(target)));
    const cannotCounter=card=>String(card?.ot||"").replace(/[’‘]/g,"'").split(/\r?\n/).some(line=>line.trim()==="This spell can't be countered.");
    const counter=canTarget?{spell:top.n,target:target.n,oracle:text,...(cannotCounter(target)?{uncounterable:true}:{})}:null;
    if(counter)citations.push("608.2b","701.6a","101.2");
    const chain=conditionalCounterChain(events,cards,normalize,types,cannotCounter);
    if(chain)citations.push("608.2b","701.6a","101.2");
    return {topFirst:cards.slice().reverse(),citations:[...new Set(citations)],counter,...(chain?{chain}:{})};
  }
  // Model only reviewed unconditional counter instructions against explicit
  // unique spell targets. Stop at the next unmodeled resolution; never infer
  // spell effects, extra triggers, responses, cost payments, or target changes.
  function conditionalCounterChain(events,cards,normalize,types,cannotCounter){
    if(cards.length<3||new Set(cards.map(card=>normalize(card.n))).size!==cards.length||
       cards.some(card=>typeof card.ot!=="string"||!card.ot.trim()&&!card.oracleTextVerified))return null;
    const remaining=cards.map((card,index)=>({card,event:events[index],index}));
    const removed=new Set(),steps=[];
    let modeled=0;
    const matchType=(kind,card)=>!kind||
      kind==="noncreature"&&!/\bCreature\b/i.test(types(card))||
      kind==="creature"&&/\bCreature\b/i.test(types(card))||
      kind==="instant"&&/\bInstant\b/i.test(types(card))||
      kind==="instant or sorcery"&&/\b(?:Instant|Sorcery)\b/i.test(types(card));
    while(remaining.length){
      const {card,event,index}=remaining.pop();
      if(removed.has(index))continue;
      const instruction=card.ot.trim().match(/^Counter target (?:(noncreature|creature|instant|instant or sorcery) )?spell\.$/);
      if(!instruction||!event.target){
        if(!modeled)return null;
        steps.push({kind:"check",spell:card.n});
        break;
      }
      const targets=cards.map((item,i)=>({item,i})).filter(({item,i})=>i<index&&normalize(item.n)===normalize(event.target));
      if(targets.length!==1)return null;
      const {item:target,i:targetIndex}=targets[0];
      if(!matchType(instruction[1],target))return null;
      if(removed.has(targetIndex)){
        steps.push({kind:"illegal",spell:card.n,target:target.n,oracle:card.ot});modeled++;
      }else if(cannotCounter(target)){
        steps.push({kind:"resists",spell:card.n,target:target.n,oracle:card.ot});modeled++;
      }else{
        // Other wording can be conditional; do not guess its outcome.
        if(/can[’']t be countered|cannot be countered/i.test(target.ot))return null;
        removed.add(targetIndex);modeled++;
        steps.push({kind:"counter",spell:card.n,target:target.n,oracle:card.ot});
      }
    }
    return modeled&&steps.length>1?steps:null;
  }

  // Direct answers for explicitly stated common rules questions. Unlike a
  // keyword hit, these fully matched intents select a reviewed proposition.
  // Explanations are conditional where additional facts could matter.
  function statedCount(value){
    const phrase=String(value||"").trim().toLowerCase();
    const words={zero:0,none:0,never:0,one:1,once:1,two:2,twice:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
    if(Object.prototype.hasOwnProperty.call(words,phrase))return words[phrase];
    if(!/^\d{1,4}$/.test(phrase))return null;
    const n=Number(phrase);return Number.isSafeInteger(n)?n:null;
  }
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
    // Explicit APNAP facts can create a relative stack preview without
    // inventing the identity of a trigger or treating a scan as a game event.
    const apnap=q.match(/^(?:my trigger and my opponent's trigger|my opponent's trigger and my trigger|my triggered ability and my opponent's triggered ability|my opponent's triggered ability and my triggered ability) (?:happen|trigger) at the same time(?: on (my|my opponent's) turn)?[,.]? (?:which (?:resolves|goes) first|what is the stack order)$/);
    if(apnap){
      const active=apnap[1];
      if(!active)return {
        title:"Turn order determines which trigger resolves first",
        detail:"In a game with individual turns, if both are ordinary triggered abilities waiting for the same priority check, the player earlier in turn order from the active player puts their trigger on first. The other player's trigger goes above it and can resolve first if everyone passes and both remain on the stack. Abilities that trigger because another ability triggered are placed in a second pass. Whose turn is it? Reply in the same question box.",
        clarify:"apnap-turn",citations:["101.4","603.3b","405.2","117.4"]};
      const first=active==="my"?"Your triggered ability":"Opponent's triggered ability";
      const top=active==="my"?"Opponent's triggered ability":"Your triggered ability";
      return {title:active==="my"?"Your opponent's trigger is above yours":"Your trigger is above your opponent's",
        detail:first+" is put on the stack first; "+top.toLowerCase()+" goes above it. This is the relative order in a game with individual turns if both are ordinary triggers waiting for the same priority check, the triggers stay on the stack, and all players pass. Abilities that trigger because another ability triggered are placed in a second pass and can change this order.",
        relativeOrder:[top,first],citations:["101.4","603.3b","405.2","117.4"]};
    }
    if(/^(?:i control both triggers and they trigger at the same time[,.]? (?:which resolves first|what is the stack order)|who chooses the order of simultaneous triggers i control|can i choose the order of my simultaneous triggers)$/.test(q))return {
      title:"You choose the order of your ordinary triggers",
      detail:"If both abilities are ordinary triggers waiting for the same priority check, you choose how to order them on the stack. The ability you put on top is checked first if all players pass. Triggers that occur because another ability triggered are placed in a separate second pass.",
      citations:["603.3b","405.2","117.4"]};
    // Whole-question, reviewed intent matches. Do not interpret fragments of
    // a card-specific scenario as a verified outcome of that entire scenario.
    if(/^(?:can (?:i|you|they) (?:sacrifice (?:my|your|a|the) (?:creature|blocker)|sac (?:my|your|a|the) (?:creature|blocker)) (?:after (?:i |you )?(?:block(?:ing)?|declar(?:e|ing) blockers)|before combat damage)|can (?:i|you|they) block (?:with a creature )?and (?:then )?sacrifice (?:it|the blocker)(?: before damage)?|can (?:i|you|they) block and sac(?:rifice)?(?: it)?(?: before damage)?)$/.test(q))return {
      title:"Yes — after blockers, before damage",
      detail:"You can activate a legal sacrifice outlet when you receive priority after blockers are declared. The sacrificed creature leaves combat and deals no combat damage. If it was blocking, the attacker is still blocked; without trample it assigns no damage if no blockers remain. Sacrificing requires a cost or effect that allows it.",
      citations:["509.1h","509.2","117.1b","701.21a","506.4","510.1c","702.19d"]};
    if(/^(?:can (?:i|you|they) (?:respond to combat damage|cast (?:a |an )?instant between damage assignment and damage)|does combat damage use the stack|does damage go on the stack)$/.test(q))return {
      title:"Combat damage does not use the stack",
      detail:"There is a priority window after blockers are declared, before the combat damage step starts. Once combat damage is assigned, it is dealt simultaneously without a response window. If first strike or double strike creates two damage steps, there is a priority window between those steps.",
      citations:["509.2","510.1","510.2","510.3","510.4"]};
    if(/^(?:can (?:i|you|they) (?:cast (?:a |an )?instant|activate abilities) (?:after attackers are declared|after declaring attackers|after attackers|after blockers are declared|after declaring blockers|after blockers|before combat damage)|can (?:i|you|they) respond to attackers being declared)$/.test(q))return {
      title:"Yes — when you receive priority",
      detail:"Declaring attackers and blockers are turn-based actions, not things you can interrupt. Players can act when they receive priority after attackers are declared and after blockers are declared. Normal timing restrictions still apply.",
      citations:["508.1","508.2","509.1","509.2","117.1a","117.1b"]};
    if(/^(?:if (?:i|you) remove (?:the |a )?blocker,? does (?:the |my |your )?attacker deal damage|does (?:a |the )?blocked creature (?:still )?deal damage (?:if|when) (?:the |its |all )?blockers? (?:die|dies|are removed|is removed)|is (?:a |the )?creature still blocked (?:if|when) (?:the |its )?blocker (?:dies|is removed))$/.test(q))return {
      title:"It is still blocked",
      detail:"Removing blockers after declaration does not make an attacker unblocked. If no blockers remain and the attacking creature has no trample, it assigns no combat damage. Trample can let the damage go to the attacked player or other applicable object instead.",
      citations:["509.1h","510.1c","702.19b","702.19d"]};
    if(/^(?:can (?:i|you|they) respond (?:to|before) (?:a |the )?creature being sacrificed (?:as a cost|to pay a cost)|can (?:i|you|they) (?:respond to|stop) (?:a |the )?sacrifice cost|can (?:i|you|they) (?:respond to|interrupt) (?:someone|my opponent) paying a cost)$/.test(q))return {
      title:"No — costs are paid before you can respond",
      detail:"Paying a sacrifice cost is part of casting the spell or activating the ability. Players do not receive priority during that process. You can respond to the spell or nonmana ability on the stack afterward, but countering it does not undo the already paid cost.",
      citations:["601.2h","601.2i","602.2b","117.3c","701.21a","701.6a"]};
    if(/^(?:can (?:i|you|they) respond (?:during|while) (?:a |the )?(?:spell|ability) (?:is resolving|resolves)|can (?:i|you|they) interrupt (?:a |the )?(?:spell|ability) while it resolves)$/.test(q))return {
      title:"No — wait until resolution finishes",
      detail:"No player has priority while a spell or ability is resolving. Follow the resolving instructions, including any legal choices or specifically permitted mana abilities. State-based actions and waiting triggers are handled before the active player receives priority afterward.",
      citations:["117.2e","117.3b","117.5"]};
    if(/^(?:can (?:i|you|they) sacrifice (?:a |an |my |your |the )?indestructible (?:creature|permanent)|does indestructible prevent sacrifice|does sacrifice work on (?:an |a )?indestructible (?:creature|permanent))$/.test(q))return {
      title:"Yes — indestructible does not stop sacrifice",
      detail:"Sacrifice is not destruction. If a legal cost or effect directs you to sacrifice a permanent you control, indestructible does not prevent that permanent from moving to the graveyard.",
      citations:["701.21a","701.8b","702.12b"]};
    if(/^(?:does deathtouch (?:kill|destroy|work on) (?:an |a )?indestructible creature|can deathtouch (?:kill|destroy) (?:an |a )?indestructible creature)$/.test(q))return {
      title:"No — deathtouch does not bypass indestructible",
      detail:"Damage from a source with deathtouch normally causes a creature to be destroyed when state-based actions are checked. Indestructible prevents that destruction. Other effects, such as reducing toughness to zero or sacrifice, are separate.",
      citations:["702.2b","704.5h","702.12b","704.5f","701.21a"]};
    if(/^(?:can (?:i|you|they) target (?:my|your) own (?:hexproof creature|creature with hexproof)|does hexproof stop (?:my|your) own spells(?: and abilities)?|can (?:i|you) target (?:my|your) own permanent with hexproof)$/.test(q))return {
      title:"Yes — your own spells can target it",
      detail:"Hexproof prevents targeting by opponents' spells and abilities, not your own. Your proposed target must still satisfy every other targeting restriction.",
      citations:["702.11b","115.1a","608.2b"]};
    if(/^(?:does hexproof (?:stop|prevent|protect (?:it|creatures) from) (?:board wipes|a board wipe|nontargeting effects)|do board wipes (?:work on|affect) (?:hexproof creatures|creatures with hexproof))$/.test(q))return {
      title:"Hexproof does not stop nontargeting effects",
      detail:"Hexproof only prevents certain targeting. An effect that affects all creatures without targeting them can still affect a creature with hexproof. The actual effect and other protections determine whether it is destroyed or otherwise affected.",
      citations:["702.11b","115.10a"]};
    if(/^(?:can (?:i|you|they) target (?:my|your) own (?:shroud creature|creature with shroud)|does shroud stop (?:my|your) own spells(?: and abilities)?)$/.test(q))return {
      title:"No — shroud also stops your own targeting",
      detail:"A permanent or player with shroud cannot be targeted by spells or abilities, regardless of controller. It may still be affected by an effect that does not target.",
      citations:["702.18a","115.10a"]};
    if(/^(?:can (?:i|you|they) respond to ward|does ward use the stack|does ward prevent targeting|is ward (?:the same as|like) hexproof)$/.test(q))return {
      title:"Ward is a triggered ability, not hexproof",
      detail:"An opponent may target a permanent with ward if it is otherwise a legal target. Ward then triggers and goes above that spell or ability. Players can respond to the ward trigger. If ward resolves, it counters the original spell or ability unless its controller pays the ward cost.",
      citations:["702.21a","603.3","405.2","117.4"]};
    if(/^(?:do tokens (?:still )?(?:die|trigger death triggers|trigger dies abilities) (?:when|if) (?:they are |they get )?(?:sacrificed|destroyed)|do tokens go to the graveyard(?: when they die)?|do tokens trigger (?:death|dies) triggers)$/.test(q))return {
      title:"Yes — a token can die",
      detail:"A token that moves from the battlefield to the graveyard dies and can cause matching dies triggers. It ceases to exist at the next state-based action check. If an effect replaces that move with exile instead, it did not die.",
      citations:["700.4","111.7","704.5d","614.1"]};
    if(/^(?:can (?:i|you|they) (?:flicker|blink) (?:a |my |your |the )?token|does (?:a |the )?token (?:come back|return) (?:if|when) (?:it is |you )?(?:exiled|flickered|blinked|exile it))$/.test(q))return {
      title:"A token cannot return after leaving the battlefield",
      detail:"A token may be exiled by a legal blink effect, but once it has left the battlefield it cannot move to another zone or return. It ceases to exist at the next state-based action check.",
      citations:["111.7","111.8"]};
    if(/^(?:do (?:creatures|tokens|creature tokens) (?:that enter|entering|put onto the battlefield) (?:tapped and )?attacking trigger (?:attack triggers|when (?:this|a) creature attacks abilities)|do tokens entering attacking count as attacking for attack triggers|does a creature entering tapped and attacking trigger attack abilities)$/.test(q))return {
      title:"No — entering attacking is not declaring an attacker",
      detail:"A creature put onto the battlefield attacking is an attacking creature, but did not attack for trigger events. Its entry may still trigger matching enters-the-battlefield abilities. Its being tapped or attacking does not by itself prevent those entry triggers.",
      citations:["508.1m","508.4","603.6a"]};
    if(/^(?:can (?:i|you|they) block with (?:a |my |your |the )?(?:summoning sick creature|creature with summoning sickness)|does summoning sickness prevent blocking|can (?:a |the )?creature block (?:the turn it enters|with summoning sickness))$/.test(q))return {
      title:"Yes — summoning sickness does not prevent blocking",
      detail:"Summoning sickness limits attacking and activating that creature's own abilities with the tap or untap symbol in the cost. An untapped creature can block if it meets the other blocking restrictions, even if it just entered or changed controller.",
      citations:["302.6","509.1"]};
    const tax=q.match(/^how much commander tax (?:do i pay|is added) (?:after|if) (?:i (?:have )?)?cast (?:my|the) commander from the command zone (zero|one|two|three|four|five|six|seven|eight|nine|ten|once|twice|never|\d{1,4})(?: times?)?$/);
    if(tax){
      const prior=statedCount(tax[1]);if(prior!==null)return {
        title:prior?"Add "+prior*2+" generic mana":"No commander tax yet",
        detail:"The next cast from the command zone adds "+prior*2+" generic mana because this commander has been cast from that zone "+prior+" time"+(prior===1?"":"s")+" by you this game. This is only the tax component; start with the chosen spell cost and apply other cost increases and reductions normally. Casting from another zone does not add this tax.",
        citations:["903.8","601.2f"]};
    }
    if(/^(?:how much (?:is (?:my |the )?)?commander tax|how much commander tax (?:do i pay|is added)|what is my commander tax)$/.test(q))return {
      title:"Add 2 generic mana for each previous command-zone cast",
      detail:"The tax applies when you cast your commander from the command zone. How many times have you already cast this commander from the command zone this game? Reply with the number in the same question box.",
      clarify:"commander-tax-count",citations:["903.8"]};
    if(/^(?:how does commander tax work|what (?:is|does) commander tax(?: mean)?|does commander tax apply (?:from|when casting from) (?:my |your |the )?hand)$/.test(q))return {
      title:"Commander tax applies to casts from the command zone",
      detail:"A commander cast from the command zone costs an additional two generic mana for each previous time that player cast it from the command zone this game. Casting the commander from hand or another zone does not incur or increase that tax.",
      citations:["903.8"]};
    if(/^(?:can (?:i|you) (?:put|move) (?:my|your|the) commander (?:back )?(?:in|into|to) the command zone (?:after|if|when) (?:it is exiled|it gets exiled|it goes to exile)|if (?:my|the) commander (?:is|gets) exiled,? can (?:i|you) (?:put|move) it (?:back )?(?:in|into|to) the command zone)$/.test(q))return {
      title:"Yes — after it enters exile",
      detail:"If your commander actually enters exile, its owner can move it to the command zone the next time state-based actions are checked, provided it is still there and entered since the previous check. This is a state-based action, not a spell or a replacement of the exile event.",
      citations:["903.9a","117.5"]};
    if(/^(?:can (?:i|you) (?:put|move) (?:my|your|the) commander (?:in|into|to) the command zone instead of (?:my |your |the )?(?:hand|library)|if (?:my|the) commander (?:is|gets) bounced,? can (?:i|you) (?:put|move) it (?:in|into|to) the command zone)$/.test(q))return {
      title:"Yes — you may replace the hand or library move",
      detail:"If your commander would go to its owner's hand or library, that owner may put it in the command zone instead. Unlike moving a commander from exile or a graveyard, this is a replacement effect and the commander never enters the original destination if the replacement is applied.",
      citations:["903.9b","614.1a"]};
    if(/^(?:can (?:i|you|they) sacrifice (?:a |the |my |your )?(?:summoning sick creature|creature with summoning sickness)|does summoning sickness prevent sacrifice)$/.test(q))return {
      title:"Yes — summoning sickness does not prevent sacrifice",
      detail:"Summoning sickness restricts attacking and that creature's own activated abilities with tap or untap symbols in their costs. It does not prevent sacrificing a creature you control to a legal effect or cost, unless that specific cost or effect has another restriction.",
      citations:["302.6","701.21a"]};
    if(/^(?:can (?:i|you|they) (?:tap|use) (?:a |the |my |your )?(?:summoning sick creature|creature with summoning sickness) (?:for|to pay for|to) (convoke|crew)(?: (?:a |the )?(?:spell|vehicle))?|does summoning sickness prevent (convoke|crew))$/.test(q)){
      const convoke=q.includes("convoke");
      return {title:convoke?"Yes — summoning-sick creatures can convoke":"Yes — summoning-sick creatures can crew",
        detail:convoke?"Convoke lets you tap untapped creatures you control while paying for a spell; this is not an activation of those creatures' own tap-symbol abilities. The chosen creatures must meet convoke's color and other requirements.":"Crew lets you tap other untapped creatures you control as the Vehicle's activation cost. This is not an activation of the tapped creatures' own tap-symbol abilities; meet the required total power and any other restrictions.",
        citations:convoke?["302.6","702.51a"]:["302.6","702.122a"]};
    }
    if(/^(?:can (?:i|you|they) equip (?:a |the |my |your )?(?:creature with shroud|shroud creature)|does shroud prevent equip)$/.test(q))return {
      title:"No — ordinary equip targets the creature",
      detail:"Equip targets a creature you control. A creature with shroud cannot be targeted even by its own controller's ability. An effect that attaches Equipment without targeting may still work if it meets its other requirements.",
      citations:["702.6a","702.18a","115.10a"]};
    if(/^(?:does copying a spell count as casting (?:it|a spell)|do copies of spells trigger cast triggers|does a spell copy trigger (?:when you cast a spell|cast triggers))$/.test(q))return {
      title:"A copied spell was not cast",
      detail:"Copying a spell puts a copy on the stack without casting it, so that copy does not cause a matching cast trigger. If an effect instead instructs you to cast a copy of a card, that is a cast and can trigger appropriate abilities.",
      citations:["707.10","707.12","601.2i","603.2"]};
    if(/^(?:can (?:i|you|they) respond to (?:a |an )?(?:activated|triggered) ability|can (?:i|you|they) respond to (?:an? |the )?(?:etb|enters-the-battlefield) trigger|can (?:i|you|they) counter (?:an? |the )?(?:activated|triggered) ability)$/.test(q))return {
      title:"Yes, if the ability uses the stack",
      detail:"Triggered and activated abilities that use the stack can be responded to when you have priority. Countering an ability requires an effect that can counter that kind of ability, not just a spell. Mana abilities that resolve immediately cannot be responded to.",
      citations:["113.1c","603.3","117.4","701.6a","605.3b","605.4a"]};
    if(/^(?:can (?:i|you|they|my opponent|an opponent) respond to (?:me |you )?playing (?:a |the )?land|does playing a land use the stack|can (?:i|you|they) counter (?:a |the )?land being played)$/.test(q))return {
      title:"Playing a land does not use the stack",
      detail:"Playing a land is a special action, not casting a spell. Players cannot respond to the land play itself. Abilities triggered by that land entering may go onto the stack, and players can act in a later priority window.",
      citations:["305.1","116.2a","603.3","117.5"]};
    if(/^(?:does (?:a |the )?(?:spell|ability) (?:still )?resolve if (?:only |at least )?one target (?:is still legal|remains legal|is legal)|what happens if (?:only |at least )?one target (?:is still legal|remains legal|is legal))$/.test(q))return {
      title:"One legal target can be enough",
      detail:"If a targeted spell or ability still has at least one legal target, it is not removed merely for illegal targets. It continues its resolution checks and does not affect illegal targets where the effect requires those targets to be legal. Other resolution conditions can still matter.",
      citations:["608.2b"]};
    if(/^(?:how does (?:an? |the )?intervening if (?:clause|trigger) work|what (?:is|does) (?:an? |the )?intervening if clause(?: mean)?|when (?:does|is) (?:an? |the )?intervening if (?:condition|clause) (?:check|checked))$/.test(q.replace(/"/g,"")))return {
      title:"An intervening if checks twice",
      detail:"For a trigger written When/Whenever/At [event], if [condition], the condition must be true when the event occurs for it to trigger. It must be true again on resolution. An if elsewhere in a card's text does not necessarily have this rule.",
      citations:["603.4"]};
    if(/^(?:does (?:blinking|flickering) (?:a |the )?(?:creature|permanent) (?:remove|reset) (?:its |the )?counters|do counters (?:stay|remain) (?:when|if) (?:i|you) (?:blink|flicker) (?:a |the )?(?:creature|permanent))$/.test(q))return {
      title:"Ordinarily, a blinked permanent loses its old counters",
      detail:"A permanent that leaves and returns normally becomes a new object. Counters do not follow it between zones. An effect that explicitly causes counters to be placed on or retained by the new object can change what the returned permanent has.",
      citations:["400.7","122.2"]};
    if(/^(?:does phasing out (?:a |the )?permanent remove (?:its |the )?counters|do counters (?:stay|remain) (?:when|if) (?:a |the )?permanent phases out|does phasing trigger (?:etb|enters-the-battlefield) triggers?)$/.test(q))return {
      title:"Phasing is not a zone change",
      detail:"Phasing out does not move the permanent to another zone; its counters remain. Phasing in or out does not cause zone-change triggers, including enters-the-battlefield triggers.",
      citations:["702.26b","702.26d"]};
    if(/^(?:does ward (?:stop|prevent|protect (?:it|creatures) from) (?:board wipes|a board wipe|nontargeting effects)|do board wipes (?:work on|affect) (?:creatures with ward|ward creatures))$/.test(q))return {
      title:"Ward does not stop a nontargeting board wipe",
      detail:"Ward triggers only when a permanent becomes the target of an opponent's spell or ability. A wipe that does not target that permanent does not trigger ward. Other protections, restrictions and the actual wording of the wipe can still matter.",
      citations:["702.21a","115.10a"]};
    if(/^(?:can (?:i|you|they) exile (?:an |a )?indestructible (?:creature|permanent)|does exile (?:work on|remove) (?:an |a )?indestructible (?:creature|permanent)|does indestructible (?:stop|prevent) exile)$/.test(q))return {
      title:"Yes — indestructible does not prevent exile",
      detail:"Indestructible prevents destruction, not exile. An effect that exiles the permanent can work if its targets and other instructions are legal, and no other effect prevents or replaces the exile.",
      citations:["702.12b","701.13a"]};
    if(/^(?:does protection from (?:a color|all colors|white|blue|black|red|green|everything) (?:stop|prevent|protect (?:it|creatures) from) (?:a board wipe|board wipes)|do board wipes (?:work on|affect) (?:creatures with protection|creatures with protection from everything))$/.test(q))return {
      title:"Protection does not prevent every board wipe",
      detail:"Protection prevents damage from sources with the stated quality and stops matching targeted effects. A wipe that destroys or exiles all creatures without targeting or dealing damage can still affect a creature with protection. Indestructible and other applicable effects are separate.",
      citations:["702.16b","702.16e","702.16j","115.10a","702.12b"]};
    if(/^(?:can (?:i|you|they) (?:equip (?:a |the |my |your )?creature|activate equip|use equip) at instant speed|can (?:i|you|they) equip (?:a |the |my |your )?creature in response|can (?:i|you|they) respond to (?:an? |the )?equip ability)$/.test(q))return {
      title:"Ordinary equip is sorcery-speed and uses the stack",
      detail:"Equip is an activated ability with a target. Normally you can activate it only when you could cast a sorcery. Once activated, players can respond when they gain priority. Other abilities or explicit timing permissions may attach equipment at different times.",
      citations:["702.6a","117.4"]};
    if(/^(?:can (?:i|you|they) (?:respond|cast (?:a |an )?instant|activate (?:an )?ability) between first strike (?:damage )?and (?:regular|normal|second) (?:combat )?damage|can (?:i|you|they) respond after first strike damage)$/.test(q))return {
      title:"Yes — between the two combat damage steps",
      detail:"When first strike or double strike creates two combat damage steps, players receive priority after damage in the first step. You can act then, before damage is assigned in the second step, if you have priority and the action is legal. The first damage is already dealt.",
      citations:["510.3","510.4","702.7b","702.4b"]};
    if(/^(?:can (?:i|you|they) sacrifice (?:a |the |my |your )?tapped (?:creature|permanent)|does tapping a creature prevent sacrifice)$/.test(q))return {
      title:"Yes — tapping does not prevent sacrifice",
      detail:"Sacrificing moves a permanent you control to its owner's graveyard. Being tapped alone does not prevent it. You still need a legal cost or effect permitting sacrifice and must satisfy any specific restrictions.",
      citations:["701.21a"]};
    if(/^(?:can (?:a |the )?tapped creature block|can (?:i|you|they) block with (?:a |my |your |the )?tapped creature)$/.test(q))return {
      title:"Normally, a tapped creature cannot be declared as a blocker",
      detail:"A creature must be untapped when blockers are declared. If an already declared blocker becomes tapped afterward, tapping alone doesn't remove it from combat. Card effects may explicitly produce a different situation.",
      citations:["509.1a","506.4"]};
    if(/^(?:when can (?:i|you|they) cast (?:an? |my |a )?instants?|can (?:i|you|they) cast (?:an? |my |a )?instants? (?:on someone else's turn|on my opponent's turn|during my opponent's turn|on an opponent's turn))$/.test(q))return {
      title:"You can cast an instant whenever you have priority",
      detail:"Normally you can cast an instant from your hand on any player's turn when you have priority, including in response to a spell or ability. Check any card-specific restrictions, alternate permissions and costs.",
      citations:["117.1a","304.1","101.2"]};
    if(/^(?:can (?:i|you|they) cast (?:a |my |the )?sorcery (?:in response|on (?:my |an )?opponent's turn|at instant speed)|when can (?:i|you|they) cast (?:a |my |the )?sorcery)$/.test(q))return {
      title:"Normally, only during your main phase with an empty stack",
      detail:"A sorcery from your hand normally requires your own main phase, an empty stack, and priority. Flash or a specific instruction can permit different timing; another effect may restrict it.",
      citations:["307.1","117.1a","702.8a","101.2"]};
    if(/^(?:does lifelink (?:trigger|use the stack|trigger on damage)|can (?:i|you|they) respond to lifelink|is lifelink a triggered ability)$/.test(q))return {
      title:"Lifelink is not a triggered ability",
      detail:"Life is gained as part of the damage being dealt, not in a separate stack object. If damage is prevented or no damage is dealt, that prevented damage does not cause lifelink life gain. A separate ability that triggers on life gain can go on the stack.",
      citations:["702.15a","702.15b","120.3f","120.8","603.2"]};
    if(/^(?:when can (?:i|you|they) activate (?:a |my |the )?planeswalker's? (?:loyalty )?abilit(?:y|ies)|can (?:i|you|they) activate (?:a |my |the )?planeswalker's? (?:loyalty )?abilit(?:y|ies) (?:in response|on (?:my |an )?opponent's turn|at instant speed)|can (?:i|you|they) activate (?:a |the )?loyalty ability (?:in response|at instant speed))$/.test(q))return {
      title:"Ordinarily, loyalty abilities are main-phase actions",
      detail:"You normally need priority during your main phase with an empty stack, and no loyalty ability of that permanent may already have been activated by any player this turn. An explicit effect can change timing or the number of activations.",
      citations:["606.2","606.3"]};
    if(/^(?:can (?:i|you|they) respond to the legend rule|does the legend rule use the stack|can (?:i|you|they) sacrifice (?:a |one )?legendary permanent in response to the legend rule)$/.test(q))return {
      title:"No — the legend rule does not use the stack",
      detail:"When you control two or more legendary permanents with the same name, choose one to keep at the next state-based action check. The rest go to their owners' graveyards simultaneously. No player can respond to that check. A legal sacrifice outlet can only be activated at a separate permitted time.",
      citations:["704.5j","704.3","117.5"]};
    if(/^(?:can (?:i|you|they) respond to (?:my |an )?opponent drawing (?:a |the )?card (?:for their turn|in their draw step)|can (?:i|you|they) respond to (?:the |my |your )?draw step draw|does (?:the |my |your )?draw for turn use the stack)$/.test(q))return {
      title:"The regular draw-step draw does not use the stack",
      detail:"The active player draws their regular card as a turn-based action before receiving priority during their draw step. Players can act when they receive priority afterward, or in the preceding upkeep when they have priority. Abilities that trigger from drawing are separate.",
      citations:["504.1","504.2","503.1","603.3"]};
    if(/^(?:if (?:i|you) (?:blink|flicker) (?:my|your|the) commander,? can (?:i|you) (?:put|move) it (?:in|into|to) the command zone|can (?:i|you) (?:put|move) (?:my|your|the) commander (?:in|into|to) the command zone (?:during|while) (?:an? |the )?(?:blink|flicker) (?:spell|effect) resolves)$/.test(q))return {
      title:"It depends on whether it is still exiled at the next check",
      detail:"If a resolving effect exiles and immediately returns the commander without an intervening state-based action check, its owner cannot move it to the command zone between those instructions. If the effect leaves it in exile until a later time, the owner may choose the command zone at the next state-based action check while it is still there.",
      citations:["903.9a","704.3","704.4","117.2e"]};
    if(/^(?:do (?:i|you|they) get (?:my|your|their) mana back (?:if|when) (?:my|your|their) spell is countered|if (?:my|your) spell is countered,? do (?:i|you) get (?:my|your) mana back|are (?:costs|mana costs) refunded when a spell is countered)$/.test(q))return {
      title:"No — paid costs are not refunded",
      detail:"Countering a spell removes it from the stack without resolving its effects. You do not get back the mana or other costs you paid to cast it. An unrelated effect may grant mana or resources separately.",
      citations:["701.6a","701.6b"]};
    if(/^(?:can (?:i|you|they) tap (?:a |my |your |the )?(?:summoning sick creature|creature with summoning sickness) for mana|can (?:i|you|they) tap (?:a |my |your |the )?mana dork (?:the turn it enters|with summoning sickness)|does summoning sickness stop (?:a |the )?mana dork from tapping for mana)$/.test(q))return {
      title:"Normally, no — its own tap-symbol ability is restricted",
      detail:"If the creature's mana ability has the tap symbol or untap symbol in its activation cost, it normally cannot activate that ability until you've controlled it continuously since your most recent turn began. Haste permits it sooner. A different legal mana ability without either symbol is not restricted by summoning sickness.",
      citations:["302.6","702.10c","605.1a"]};
    if(/^(?:can (?:i|you|they) respond to (?:a |an |the )?replacement effect|do replacement effects use the stack|is (?:a |the )?replacement effect (?:a trigger|a triggered ability))$/.test(q))return {
      title:"Replacement effects do not use the stack",
      detail:"A replacement effect modifies an event as it would happen; it is not a separate triggered ability to respond to. You can act earlier when you have priority, and triggered abilities caused by the resulting event may use the stack.",
      citations:["614.1","614.6","117.1a","603.2","603.3"]};
    if(/^(?:who chooses (?:the )?order of (?:multiple |simultaneous )?replacement effects|who chooses which replacement effect applies first|how do (?:i|you|players) order (?:multiple |simultaneous )?replacement effects)$/.test(q))return {
      title:"The affected player or object's controller chooses",
      detail:"When multiple replacement or prevention effects modify an event, the affected player or the affected object's controller (owner if it has no controller) chooses one following the priority categories in CR 616.1. Apply it, then reevaluate which effects are still applicable. Each replacement effect can apply only once to the event and its modified versions.",
      citations:["616.1","616.1f","614.5"]};
    if(/^(?:does (?:a |the )?creature (?:die|trigger death triggers) if (?:it is |it gets )?exiled|does exiling (?:a |the )?creature (?:count as dying|trigger death triggers|trigger dies abilities)|does exile count as (?:dying|death))$/.test(q))return {
      title:"No — exile is not dying",
      detail:"A creature dies only when it is put into a graveyard from the battlefield. Moving it directly to exile does not cause dies triggers, though other leave-the-battlefield triggers may trigger. If it actually entered a graveyard before being exiled, the initial move was a death.",
      citations:["700.4","603.6c","614.6"]};
    if(/^(?:can (?:i|you|they) (?:sacrifice|sac) (?:a |my |your |the )?creature in response to (?:a |the )?(?:removal|destroy spell|exile spell|removal spell)|can (?:i|you|they) (?:sacrifice|sac) (?:a |my |your |the )?creature before (?:a |the )?(?:removal|destroy spell|exile spell|removal spell) resolves)$/.test(q))return {
      title:"Yes — with a legal sacrifice outlet and priority",
      detail:"If a spell or ability is waiting on the stack and you receive priority, you may activate a legal sacrifice outlet or cast a legal spell that lets you sacrifice a creature you control. If the creature is sacrificed and the original effect later has no legal target, it doesn't resolve. Nontargeting removal and any other targets or instructions must be evaluated separately.",
      citations:["117.1a","117.1b","117.4","701.21a","608.2b"]};
    return null;
  }
  // A reviewed two-card interaction must match both identities and their
  // current Oracle text. It never infers control or an unmentioned game event.
  function pairIntent(question){
    const q=String(question||"").trim().replace(/[?.!]+$/,"").replace(/[’‘]/g,"'");
    let m=q.match(/^can (.+?) counter (.+?)(?: (on the stack|on the battlefield))?$/i);
    if(m&&!/^(?:i|you|they|my opponent|an opponent)$/i.test(m[1])&&!/^(?:(?:an?|the) )?(?:spell|creature spell|noncreature spell|activated ability|triggered ability)$/i.test(m[2]))return {kind:"counter-pair",modifier:m[1],source:m[2],zone:m[3]?.toLowerCase()};
    m=q.match(/^does (.+?) double (.+?)'s (tokens|attack trigger)$/i);
    if(m)return {kind:m[3].toLowerCase()==="tokens"?"token-double":"attack-trigger",modifier:m[1],source:m[2]};
    m=q.match(/^how many tokens does (.+?) (?:make|create) with (.+?)(?: (?:against|with) (one|two|three|four|five|six|seven|[1-7]) opponents?)?$/i);
    if(m)return {kind:"token-count",modifier:m[2],source:m[1],opponents:m[3]};
    m=q.match(/^i (?:have|control) (.+?) and (.+?)[,.] ?(?:when|if) i attack[,.]? how many tokens (?:do i (?:get|make|create)|are created)(?: (?:against|with) (one|two|three|four|five|six|seven|[1-7]) opponents?)?$/i);
    if(m)return {kind:"token-count",modifier:m[1],source:m[2],opponents:m[3],unordered:true};
    return null;
  }
  const oracleLines=card=>String(card?.ot||"").replace(/[’‘]/g,"'").split(/\r?\n/).map(x=>x.trim());
  const adelineAttack="Whenever you attack, for each opponent, create a 1/1 white Human creature token that's tapped and attacking that player or a planeswalker they control.";
  function verifiedTokenDoubler(card){
    return !!card&&!card.oracleCached&&!/\b(?:Instant|Sorcery)\b|\/\//.test(card.tl||"")&&(!card.faces||card.faces.length<=1)&&
      /\b(?:Artifact|Creature|Enchantment|Planeswalker|Battle)\b/.test(card.tl||"")&&oracleLines(card).some(line=>[
        "If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead.",
        "If one or more tokens would be created under your control, twice that many of those tokens are created instead."
      ].includes(line));
  }
  function tokenCombinationIntent(question){
    const m=String(question||"").trim().replace(/[?.!]+$/,"").match(/^how many tokens does (.+?) (?:make|create) with (.+?)(?: (?:against|with) (one|two|three|four|five|six|seven|[1-7]) opponents?)?$/i);
    return m&&/\s+(?:and|\+)\s+/i.test(m[2])?{source:m[1],modifiers:m[2],opponents:m[3]}:null;
  }
  function reviewedTokenCombination(question,cards,snapshot){
    const intent=tokenCombinationIntent(question);
    if(!intent||!supports(snapshot))return null;
    const resolve=name=>{
      const key=String(name).trim().toLowerCase();
      const exact=cards.filter(card=>String(card.n||"").toLowerCase()===key);
      if(exact.length)return exact.length===1?exact[0].n:null;
      const aliases=cards.filter(card=>card.n?.includes(",")&&card.n.split(",")[0].toLowerCase()===key);
      return aliases.length===1?aliases[0].n:null;
    };
    const sourceName=resolve(intent.source);
    const source=cards.find(card=>card.n===sourceName);
    if(!source||source.oracleCached||sourceName.toLowerCase()!=="adeline, resplendent cathar"||!oracleLines(source).includes(adelineAttack))return null;
    const names=typedCardList(intent.modifiers,resolve);
    if(!names||names.includes(sourceName))return null;
    const modifiers=names.map(name=>cards.find(card=>card.n===name));
    if(!modifiers.every(verifiedTokenDoubler))return null;
    const factor=2**modifiers.length,opponents=intent.opponents?statedCount(intent.opponents):null;
    return {title:opponents?"Adeline creates "+opponents*factor+" attacking tokens":factor+" attacking tokens per opponent",
      detail:"If all "+modifiers.length+" listed replacement abilities apply to the same token-creation event from one Adeline attack trigger, each doubles the current number once. One becomes "+factor+" per opponent"+(opponents?", so "+opponents+" opponent"+(opponents===1?"":"s")+" means "+opponents*factor+" tokens":"")+". The tokens enter tapped and attacking. These are replacement effects, not additional attack triggers. Other applicable effects or changes to the board can alter the actual result.",
      citations:["614.1a","614.5","616.1","616.1f","111.2","508.4"],cardSources:[source,...modifiers]};
  }
    function reviewedPair(question,cards,snapshot){
    const intent=pairIntent(question);if(!intent||!supports(snapshot))return null;
    function find(subject){
      const phrase=subject.trim().toLowerCase();
      const ord=phrase.match(/^the (first|second|third|fourth|fifth) card$/);
      if(ord)return cards[["first","second","third","fourth","fifth"].indexOf(ord[1])];
      const exact=cards.filter(card=>card.n?.toLowerCase()===phrase);
      if(exact.length===1)return exact[0];
      // A short legendary name is accepted only when its full identity is
      // already uniquely attached; typed unverified aliases are not guessed.
      const alias=cards.filter(card=>card.n?.includes(",")&&card.n.split(",")[0].toLowerCase()===phrase);
      return alias.length===1?alias[0]:null;
    }
    let modifier=find(intent.modifier),source=find(intent.source);
    if(!modifier||!source||modifier===source||modifier.oracleCached||source.oracleCached)return null;
    const text=oracleLines,tokenDoubler=verifiedTokenDoubler;
    if(intent.unordered&&modifier.n.toLowerCase()==="adeline, resplendent cathar"&&tokenDoubler(source))[modifier,source]=[source,modifier];
    if(intent.kind==="counter-pair"){
      if(!/\b(?:Instant|Sorcery)\b/.test(modifier.tl||"")||modifier.faces?.length>1||source.faces?.length>1||/\/\//.test((modifier.tl||"")+(source.tl||"")))return null;
      const counter=String(modifier.ot||"").trim().match(/^Counter target (?:(noncreature|creature) )?spell\.$/);
      if(!counter||!source.tl||typeof source.ot!=="string")return null;
      const cardSources=[modifier,source];
      if(intent.zone==="on the battlefield"&&/\b(?:Instant|Sorcery)\b/.test(source.tl))return null;
      if(intent.zone==="on the battlefield")return {
        title:"No — a permanent on the battlefield is not a spell",
        detail:modifier.n+" counters a spell on the stack, not "+source.n+" once it is on the battlefield. It cannot counter that permanent or its abilities just because it was cast earlier.",
        citations:["112.1","110.1","701.6a"],cardSources};
      if(/\bLand\b/.test(source.tl))return {
        title:"No — playing a land is not casting a spell",
        detail:"A land play does not use the stack. "+modifier.n+" cannot counter the land play. A separate ability from a land may use the stack, but this spell counters spells, not abilities.",
        citations:["305.1","116.2a","701.6a"],cardSources};
      if(!/\b(?:Artifact|Battle|Creature|Enchantment|Instant|Planeswalker|Sorcery|Kindred)\b/.test(source.tl))return null;
      const creature=/\bCreature\b/.test(source.tl);
      const eligible=!counter[1]||counter[1]==="creature"&&creature||counter[1]==="noncreature"&&!creature;
      if(!eligible)return {
        title:"No — that spell type is not an eligible target",
        detail:modifier.n+" requires a "+counter[1]+" spell. "+source.n+" is "+(creature?"a creature":"not a creature")+" on its verified single-face type line. This does not assume any type-changing effects.",
        citations:["112.1","601.2c","608.2b"],cardSources};
      if(text(source).includes("This spell can't be countered."))return {
        title:"No — it cannot be countered",
        detail:source.n+" has current Oracle text stating that the spell cannot be countered. It may still be a legal target for "+modifier.n+", but the counter instruction cannot counter it while that restriction applies.",
        citations:["101.2","112.1","701.6a"],cardSources};
      return {
        title:"Eligible target — if the spell can be countered",
        detail:modifier.n+" can target "+source.n+" while it is a spell on the stack, based on the verified single-face Oracle type and counter text. If the target remains legal and the spell can be countered, the counter removes it from the stack without resolving it. Effects changing the type, targets or whether it can be countered can change the result.",
        citations:["112.1","601.2c","608.2b","701.6a"],cardSources};
    }
    if(source.n.toLowerCase()!=="adeline, resplendent cathar"||!text(source).includes(adelineAttack))return null;
    const cardSources=[modifier,source];
    if(intent.kind==="attack-trigger"&&modifier.n.toLowerCase()==="gandalf the white"&&text(modifier).includes(gandalfAbility))return {
      title:"No — Gandalf does not double Adeline's attack trigger",
      detail:"If you attack while controlling Adeline, her attack ability triggers once before any other applicable effects. Gandalf's ability adds triggers caused by legendary permanents or artifacts entering or leaving the battlefield; declaring attackers is not such an event. Tokens entering attacking can cause separate matching entry triggers.",
      citations:["603.2","603.2d","508.1m","508.4"],cardSources};
    if(!["token-double","token-count"].includes(intent.kind)||!tokenDoubler(modifier))return null;
    const count=intent.opponents?["one","two","three","four","five","six","seven"].indexOf(intent.opponents.toLowerCase())+1||Number(intent.opponents):null;
    return {
      title:count?"Adeline creates "+count*2+" tokens with "+modifier.n:"Two attacking tokens per opponent",
      detail:"If you control "+modifier.n+" and it has this ability when Adeline's attack trigger resolves and would create the tokens under your control, it replaces that token creation with twice as many. "+(count?"With "+count+" opponent"+(count===1?"":"s")+", that is "+count*2+" tokens. ":"One becomes two for each opponent. ")+"They are still tapped and attacking. This is a replacement effect, not a second attack trigger. Other replacement effects or changes to the game state can change the final result.",
      citations:["614.1a","614.5","616.1","111.2","508.4"],cardSources};
  }
  // When exactly two cards were scanned/attached without a described play,
  // surface only a unique reviewed potential interaction, never a stack
  // order or assertion that either card is currently a spell or permanent.
  function automaticPair(cards,snapshot){
    if(!supports(snapshot)||cards.length!==2||cards.some(c=>!c.n||c.oracleCached))return null;
    const matches=[];
    for(const [a,b] of [cards,[cards[1],cards[0]]]){
      for(const question of ["Can "+a.n+" counter "+b.n+"?","Does "+a.n+" double "+b.n+"'s tokens?","Does "+a.n+" double "+b.n+"'s attack trigger?"]){
        const answer=reviewedPair(question,cards,snapshot);
        if(answer)matches.push(answer);
      }
    }
    return matches.length===1?{...matches[0],automaticPair:true}:null;
  }
  function automaticPairs(cards,snapshot){
    if(!supports(snapshot)||cards.length<2||cards.length>16)return [];
    const pairs=[];
    for(let i=0;i<cards.length;i++)for(let j=i+1;j<cards.length;j++){
      const answer=automaticPair([cards[i],cards[j]],snapshot);
      if(answer)pairs.push(answer);
    }
    return pairs;
  }
  function reviewedCardQuestion(question,cards,snapshot){
    if(!supports(snapshot)||!cards.length)return null;
    const combined=reviewedTokenCombination(question,cards,snapshot);if(combined)return combined;
    const pair=reviewedPair(question,cards,snapshot);if(pair)return pair;
    const q=String(question||"").trim().toLowerCase().replace(/[?.!]+$/,"").replace(/[’‘]/g,"'");
    // An explicit name or unique ordinal selects one attached source.
    // "This card" alone is not resolved when several cards are attached.
    const ordinal=q.match(/\bthe (first|second|third|fourth|fifth) card\b/);
    const ordinalIndex=ordinal?["first","second","third","fourth","fifth"].indexOf(ordinal[1]):-1;
    const answers=cards.map((card,index)=>{
      if(card.oracleCached)return null;
      const name=String(card.n||"").toLowerCase();
      let subject;
      if(ordinal&&index===ordinalIndex)subject=q.replace(ordinal[0],"this card");
      else if(name&&q.includes(name))subject=q.replace(name,"this card");
      else if(cards.length===1&&!ordinal)subject=q;
      else return null;
      const oracle=String(card.ot||"").trim();
      const mana=oracle.split(/\r?\n/).map(line=>line.trim()).filter(line=>/^\{T\}: Add (?:\{[WUBRGC]\})+\.$/.test(line));
      const basic=(!card.faces||card.faces.length<=1)&&String(card.tl||"").match(/^Basic(?: Snow)? Land — (Plains|Island|Swamp|Mountain|Forest)$/);
      const symbol=basic&&{Plains:"W",Island:"U",Swamp:"B",Mountain:"R",Forest:"G"}[basic[1]];
      const inherent=symbol&&"{T}: Add {"+symbol+"}.";
      const basicMana=inherent&&(oracle===""||oracle===inherent||oracle==="("+inherent+")");
      const manaQuestion=/^(?:can (?:i|you|they|my opponent|an opponent) respond (?:to|when) (?:i |you )?(?:tap|tapping) this card(?: for mana)?|does tapping this card for mana use the stack|can (?:i|you|they) counter this card's mana ability)$/.test(subject);
      if(basicMana&&manaQuestion)return {title:"This mana ability resolves immediately",detail:"A land with the "+basic[1]+" type intrinsically has "+inherent+" If it has that ability when activated, it is a mana ability; it resolves immediately and cannot be responded to or countered. Playing the land itself is a separate special action, not casting a spell.",citations:["305.6","605.1a","605.3b","305.1","116.2a"],cardSource:card};
      if(mana.length===1&&manaQuestion){
        return {title:"This mana ability resolves immediately",detail:"The current Oracle ability "+mana[0]+" adds mana, has no target, is not a loyalty ability, and does not require looking at a library. Players cannot respond to its activation. Putting this card onto the battlefield is a separate action.",citations:["605.1a","605.3b"],cardSource:card};
      }
      if(name==="gandalf the white"&&oracle.split(/\r?\n/).some(line=>line.trim()===gandalfAbility)){
        const trigger=subject.match(/^does this card (?:double|add) (?:my |a |the |my opponent's )?(?:etb |death |dies )?triggers? (?:when|if) (?:a |an )?(legendary permanent|legendary creature|artifact|artifact creature|nonlegendary nonartifact creature) (enters|leaves|dies)(?: the battlefield)?$/);
        if(trigger){
          const other=subject.includes("my opponent's"),qualifies=trigger[1]!=="nonlegendary nonartifact creature";
          const event=trigger[2]==="enters"?"enter":"leave";
          const explanation=gandalfTriggers(snapshot,oracle,{event,qualifying:qualifies?"yes":"no",controls:other?"no":"yes"});
          if(!explanation.error)return {
            title:!qualifies||other?"Gandalf adds no trigger for that event":"Gandalf adds one qualifying trigger",
            detail:!qualifies?"If the permanent is neither legendary nor an artifact at the relevant time, Gandalf does not add a trigger.":other?"Gandalf only affects triggered abilities of permanents you control; it does not double your opponent's independently controlled abilities.":"If Gandalf has this ability on the battlefield at the relevant time and that event causes a triggered ability of a permanent you control to trigger, Gandalf makes that ability trigger one additional time. He does not create a trigger if the ability did not trigger in the first place. Other effects can change the final count.",
            citations:explanation.citations,cardSource:card};
        }
        if(/^does this card double (?:my |a |the )?cast triggers$/.test(subject))return {
          title:"No — Gandalf does not double a cast trigger",
          detail:"His verified Oracle ability concerns triggered abilities of permanents you control caused by legendary permanents or artifacts entering or leaving the battlefield. Casting a spell is a separate event. If it later enters and causes a qualifying trigger, that entry trigger is a different ability.",
          citations:["603.2d","601.2i","603.6a"],cardSource:card};
      }
      if(/\bcreat(?:e|es) [^.]*\btokens? (?:that(?:'s| are| is) )?tapped and attacking\b/i.test(oracle.replace(/[’‘]/g,"'"))&&/^(?:do tokens from this card trigger attack triggers|do tokens created by this card trigger (?:attack triggers|attacks abilities)|does this card's token entering attacking trigger attack triggers)$/.test(subject))return {
        title:"No — those tokens entered attacking",
        detail:"If the currently verified instruction creates tokens already attacking, those tokens were not declared as attackers. They do not cause abilities that trigger from declaring an attacker to trigger. They can cause matching enters-the-battlefield triggers.",
        citations:["508.1m","508.4","603.6a"],cardSource:card};
      if(!/\b(?:Instant|Sorcery)\b/.test(card.tl||""))return null;
      const spellCounter=oracle.match(/^Counter target (?:(noncreature|creature) )?spell\.$/);
      const abilityCounter=oracle.replace(/’/g,"'").match(/^Counter target (activated or triggered|triggered or activated|activated|triggered) ability\.(?: \(Mana abilities can't be targeted\.\))?$/);
      const requested=subject.match(/^(?:can (?:i|you|they) (?:use|cast) this card to counter|can this card counter) (?:a |an )?(triggered ability|activated ability|noncreature spell|creature spell|spell)$/);
      if((spellCounter||abilityCounter)&&requested){
        const kind=requested[1],ability=kind.endsWith("ability");
        if(spellCounter&&ability)return {title:"No — this card counters spells, not abilities",detail:"The current Oracle instruction targets a spell. An activated or triggered ability on the stack is not a spell; choose an effect that can target that ability instead.",citations:["112.1","113.1c","115.1a","701.6a"],cardSource:card};
        if(abilityCounter&&!ability)return {title:"No — this card counters abilities, not spells",detail:"Its current Oracle instruction targets "+abilityCounter[1]+" abilities, not spells. A spell on the stack is a different kind of object.",citations:["112.1","113.1c","115.1a","701.6a"],cardSource:card};
        if(abilityCounter&&ability){
          const type=kind.split(" ")[0],allowed=abilityCounter[1].includes(type);
          return {title:allowed?"Yes — it can target that kind of ability":"No — it targets a different kind of ability",detail:allowed?"A legal "+kind+" on the stack can be targeted. If this spell resolves with the target still legal and that ability can be countered, the ability is countered. Mana abilities that resolve immediately are not eligible.":"The current Oracle specifies "+abilityCounter[1]+" abilities, so a "+kind+" is not an eligible target.",citations:["113.1c","115.1a","608.2b","701.6a","605.3b","605.4a"],cardSource:card};
        }
        if(spellCounter&&!ability){
          const restriction=spellCounter[1]||"";
          if(kind==="spell"&&restriction)return {title:"Only a "+restriction+" spell",detail:"This Oracle instruction requires that target type. A spell of another type is not eligible. The actual target must remain legal and be counterable as this resolves.",citations:["115.1a","608.2b","701.6a"],cardSource:card};
          const allowed=!restriction||kind===restriction+" spell";
          return {title:allowed?"Yes — it can target that spell type":"No — that spell type is not an eligible target",detail:allowed?"If the target is legal as this spell resolves and can be countered, it is countered. This applies to a spell on the stack, not a permanent on the battlefield.":"The current Oracle requires a "+restriction+" spell, not a "+kind+".",citations:["112.1","115.1a","608.2b","701.6a","101.2"],cardSource:card};
        }
      }
      // Match complete reviewed instructions and exact companion sentence,
      // never discard arbitrary text that could change target or resolution.
      const removal=oracle.replace(/’/g,"'").match(/^(Destroy|Exile) target creature\.$/)||
        oracle.replace(/’/g,"'").match(/^(Return) target creature to its owner's hand\.$/)||
        oracle.match(/^(Exile) target creature\. Its controller gains life equal to its power\.$/)||
        oracle.match(/^(Exile) target creature\. Its controller may search their library for a basic land card, put that card onto the battlefield tapped, then shuffle\.$/);
      const wipe=/^Destroy all creatures\.(?: They can['’]t be regenerated\.)?$/.test(oracle);
      if((removal||wipe)&&/^(?:can (?:i|you|they) (?:use|cast) this card (?:on|against) (?:an? )?indestructible creature|does this card (?:affect|work on) (?:an? )?indestructible creature|can this card (?:remove|kill|destroy) (?:an? )?indestructible creature)$/.test(subject)){
        if(wipe||removal[1]==="Destroy")return {title:"It cannot destroy an indestructible creature",detail:oracle+" Indestructible prevents destruction. Indestructible itself does not make the creature an illegal target of a targeted destroy spell.",citations:["702.12b","701.8a","115.1a","608.2b"],cardSource:card};
        // Do not equate exile or returning a creature with dying.
        return {title:removal[1]==="Exile"?"Exile bypasses indestructible; it does not destroy":"Returning to hand bypasses indestructible; it does not destroy",detail:"Indestructible prevents destruction, not this Oracle instruction. If the creature is a legal target when the spell resolves, it can be moved out of the battlefield. That move is not dying.",citations:["702.12b","701.8a","700.4","608.2b"],cardSource:card};
      }
      if((removal||wipe)&&/^(?:does this card (?:affect|work on) (?:an? )?(?:creature with hexproof|hexproof creature)|can this card (?:target|affect) (?:an? )?(?:creature with hexproof|hexproof creature))$/.test(subject)){
        if(wipe)return {title:"Hexproof does not prevent this nontargeting effect",detail:"This exact Oracle text does not target creatures. A creature with hexproof can therefore be affected; indestructible or another protection may still prevent its destruction.",citations:["702.11b","115.10a","702.12b"],cardSource:card};
        return {title:"It depends on who controls the creature",detail:"This spell targets a creature. Hexproof prevents targeting by opponents' spells or abilities but not by its controller's own spells. The other target restrictions must also be satisfied.",citations:["702.11b","115.1a","608.2b"],cardSource:card};
      }
      return null;
    }).filter(Boolean);
    return answers.length===1?answers[0]:null;
  }
  // A known question slot can hold a one-word card title. The caller must
  // confirm the entire capture against its unique exact-title catalog.
  // No arbitrary single-word dictionary matches or fuzzy title invention.
  function reviewedCardSubjects(question){
    const pair=pairIntent(question);if(pair)return [pair.modifier,pair.source].filter(name=>name.length<=100&&!/^the (first|second|third|fourth|fifth) card$/i.test(name));
    const q=String(question||"").trim().replace(/[?.!]+$/,"");
    const patterns=[
      /^(?:what does|how does) (.+?) (?:do|work)$/i,
      /^explain (.+)$/i,
      /^can (?:i|you|they) (?:use|cast) (.+?) to counter (?:a |an )?(?:triggered ability|activated ability|noncreature spell|creature spell|spell)$/i,
      /^can (.+?) counter (?:a |an )?(?:triggered ability|activated ability|noncreature spell|creature spell|spell)$/i,
      /^(?:does|can) (.+?) (?:affect|work on|target|remove|kill|destroy) (?:an? )?(?:indestructible creature|creature with hexproof|hexproof creature)$/i,
      /^can (?:i|you|they) (?:use|cast) (.+?) (?:on|against) (?:an? )?indestructible creature$/i,
      /^(?:can (?:i|you|they|my opponent|an opponent) respond (?:to|when) (?:i |you )?(?:tap|tapping)|does tapping) (.+?) for mana(?: use the stack)?$/i,
      /^can (?:i|you|they) counter (.+?)'s mana ability$/i,
      /^does (.+?) (?:double|add) (?:my |a |the |my opponent's )?(?:etb |death |dies )?triggers? (?:when|if) (?:a |an )?(?:legendary permanent|legendary creature|artifact|artifact creature|nonlegendary nonartifact creature) (?:enters|leaves|dies)(?: the battlefield)?$/i,
      /^does (.+?) double (?:my |a |the )?cast triggers$/i,
      /^do tokens (?:from|created by) (.+?) trigger (?:attack triggers|attacks abilities)$/i
    ];
    for(const pattern of patterns){
      const match=q.match(pattern);
      if(!match)continue;
      const name=match[1].trim();
      if(name.length>100||/^(?:i|you|they|my opponent|an opponent|it|this|that|these|this card|that card|these cards|the scanned cards?|the (?:first|second|third|fourth|fifth) card)$/i.test(name))return [];
      return [name];
    }
    return [];
  }
  function clarifyQuestion(kind,reply){
    if(kind==="commander-tax-count"){
      const input=String(reply||"").trim().toLowerCase().replace(/[.?!]+$/,"").replace(/ times?$/,"");
      const count=statedCount(input);
      return count===null?null:"How much commander tax do I pay after I cast my commander from the command zone "+count+" times?";
    }
    if(kind!=="apnap-turn")return null;
    const phrase=String(reply||"").trim().toLowerCase().replace(/[’‘]/g,"'").replace(/[.?!]+$/,"");
    const own=/^(?:(?:it is|it's|on) )?my turn$/.test(phrase);
    const other=/^(?:(?:it is|it's|on) )?(?:my )?opponent's turn$/.test(phrase);
    if(!own&&!other)return null;
    return "My trigger and my opponent's trigger happen at the same time on "+(own?"my":"my opponent's")+" turn. Which resolves first?";
  }
  function namedCardOverview(question,card){
    const normalize=s=>String(s||"").trim().toLowerCase().replace(/[’‘]/g,"'").replace(/[?.!]+$/,"");
    const q=normalize(question),name=normalize(card?.n);
    return !!name&&[name,"what does "+name+" do","how does "+name+" work","explain "+name].includes(q);
  }
  // A bare typed list is an overview request, not evidence of a play.
  // Only accept a unique complete partition into 2–5 distinct catalog
  // identities. The resolver is supplied by the exact-title catalog.
  // A title containing "and" may itself occupy several list segments.
  function typedCardList(question,resolveTitle){
    const input=String(question||"").trim().replace(/[?.!]+$/,"");
    if(!input||input.length>400||typeof resolveTitle!=="function"||resolveTitle(input))return null;
    const body=input.replace(/^(?:I have\s+|Cards:\s*)/i,"");
    if(resolveTitle(body))return null;
    const parts=body.split(/(\s+(?:and|\+)\s+)/i);
    if(parts.length<3||parts.length>19)return null;
    const matches=[],memo=new Map();
    const exact=(left,right)=>{
      const key=left+":"+right;
      if(!memo.has(key))memo.set(key,resolveTitle(parts.slice(left,right+1).join("").trim())||null);
      return memo.get(key);
    };
    function visit(left,names){
      if(matches.length>1)return;
      if(left===parts.length){
        if(names.length>=2&&names.length<=5&&new Set(names).size===names.length)matches.push(names);
        return;
      }
      if(names.length>=5)return;
      for(let right=left;right<parts.length;right+=2){
        const name=exact(left,right);
        if(name)visit(Math.min(right+2,parts.length),[...names,name]);
      }
    }
    visit(0,[]);
    return matches.length===1?matches[0]:null;
  }
  function cardOverviewIntent(question,cards=[]){
    const q=String(question||"").trim().toLowerCase().replace(/[?.!]+$/,"");
    if(/^(?:what (?:does|do) (?:this|that|these|the scanned) (?:card|cards) do|explain (?:this|that|these|the scanned) (?:card|cards)|what are (?:these|the scanned) cards)$/.test(q))return true;
    return cards.length===1&&namedCardOverview(question,cards[0]);
  }
  const resolvers = {namedCardOverview,automaticPairs,automaticPair,clarifyQuestion,reviewedCardSubjects,reviewedCardQuestion,tokenCombinationIntent,cardOverviewIntent,typedCardList,extendDescribedSpellQuestion,describedSpellEvents,describedSpellNames,describedSpellOrder,directRulesQuestion,guidesFor,targetState,passPriority,triggerOrder, gandalfTriggers, triggerGroups, targetCheck, interveningIf, activatedMana, supports};
  if (typeof module === "object" && module.exports) module.exports = resolvers;
  else root.EvercraftRulesInteractions = resolvers;
})(globalThis);
