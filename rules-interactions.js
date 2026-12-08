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

  const resolvers = {triggerOrder, gandalfTriggers, triggerGroups, targetCheck, interveningIf, activatedMana, supports};
  if (typeof module === "object" && module.exports) module.exports = resolvers;
  else root.EvercraftRulesInteractions = resolvers;
})(globalThis);
