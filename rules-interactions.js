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

  const resolvers = {triggerOrder, gandalfTriggers};
  if (typeof module === "object" && module.exports) module.exports = resolvers;
  else root.EvercraftRulesInteractions = resolvers;
})(globalThis);
