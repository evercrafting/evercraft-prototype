# Rules interaction review

## Fixtures for an independent reviewer

Record the rules effective date and document SHA, current Oracle text for any named cards, the relevant game state, expected outcome, and the rule numbers before comparing against the tool. Capture any missing facts that should prevent a result. Review only the scope of each check.

| Scenario | Expected outcome | Review against |
| --- | --- | --- |
| Active player controls an ordinary trigger and a later player controls another ordinary trigger | Active player's trigger is placed first. The later player's trigger is higher | CR 101.4, 603.3b, 405.2, 608.1 |
| Active player controls an ability triggered by another ability triggering. A nonactive player controls an ordinary trigger | Ordinary trigger is placed first, even though the active player controls the second-pass trigger | CR 603.3b |
| One player controls two triggers in the same pass | That player chooses the relative order | CR 603.3b |
| Marked triggers have an intervening response in the recorded stack | Request one uninterrupted batch. Leave all entries in place | CR 603.3b, 405.2 |
| Opponent's artifact leaves while Gandalf stays in play and an eligible permanent you control triggers once | It triggers twice | Gandalf Oracle ability, official release notes, CR 603.2d, 603.10a |
| A targeted instant has zero legal targets left | It does not resolve | CR 608.2b |
| An ability has one legal and one illegal target | It passes the target check. The effect cannot affect the illegal target for the part that targets it | CR 608.2b |
| An intervening-if condition is false at the event, then true later | The ability never triggered | CR 603.4 |
| An intervening-if condition is true at the event, then false on resolution | Remove the ability without effect | CR 603.4, 608.2a |
| Target legality is missing or the selected object is an Aura spell | Ask for the missing facts or identify the check as outside scope | CR 608.2b, 608.3a |

Independent judge review is pending. Automated checks compare both trigger-order interfaces across controller and trigger-condition combinations and test the target count boundaries. Passing automation does not record reviewer approval.

## Next fixtures

Add replacement effects with controller/affected-player choices and rechecking applicability, layer timestamps and dependencies, and multi-object triggers involving changes of zone or face. Require expected outcomes and game-state assumptions before extending the checker.


## December 8 audit of the installed app’s two Tools entries

The Wizards rules page linked the November 6, 2026 Comprehensive Rules. The bundled edition and the published rules-data status agreed on the source hash. The publisher recorded its last check at 01:44 UTC on December 8. Ask refreshes its index and displays the edition, can fall back to saved data, and distinguishes a missing card ruling from an empty result. Structured checkers require a reviewed edition and display the rule text they use. Preserve those behaviors. [Wizards rules](https://magic.wizards.com/en/rules) · [Reviewed edition](https://media.wizards.com/2026/downloads/MagicCompRules%2020261106.txt)

### What happens when a player types a question

I opened Tools → Ask a Rules Question in an iPhone-sized Chromium session and entered each question without attaching cards. This table gives the position of the first expected rule in the eight visible references. The first pass used the previous ranking and the second used the revised ranking. Both used the same bundled edition with remote requests blocked. These ten English questions were used to diagnose and tune retrieval. They measure reference coverage on these examples, not general ruling accuracy.

| Question | Expected rule(s) | Before | After |
| --- | --- | ---: | ---: |
| Can I respond to a mana ability? | 605.1a, 605.3b | 7 | 1 |
| My commander died. Can its dies trigger happen before I move it to the command zone? | 903.9a | 2 | 2 |
| What happens when all targets are illegal? | 608.2b | 1 | 1 |
| Two replacement effects apply to my creature. Who chooses which applies first? | 616.1 | Outside first 8 | 1 |
| Can I respond to playing a land? | 305.1, 116.2a | 2 | 2 |
| Does destroying the source stop its activated ability? | 113.7a | 4 | 4 |
| Who gets priority after a spell resolves? | 117.3b | 6 | 1 |
| How do dependencies change the order of continuous effects in layers? | 613.8 | 5 | 1 |
| If I copy a spell did I cast it? | 707.10 | 1 | 1 |
| Does a creature die from zero toughness before the next player can respond? | 704.5f | Outside first 8 | 1 |

Exact rule lookup and glossary definitions give direct answers. General play questions return references and sometimes a follow-up. Asking about responding to a mana ability now opens a shared fact checker. Its four conditions include movement to or from a library and distinguish activated mana abilities from ordinary targeted and loyalty abilities. Triggered mana abilities have different criteria. The checker deliberately asks the user to identify an activated ability.

### Fresh table-language questions

After the ranking changes, I ran a separate eight-question set through the same UI with no cards attached. Each question had an expected rule selected before running it. Two of eight surfaced an expected rule among the first eight. This is a small diagnostic set written by the auditor. It is separate from the ten tuning examples and has no independent judge labels. A miss means the expected reference was absent, even if a broader reference appeared. The UI marked these interactions unresolved.

| Typed question | Expected rule(s) | First matching rank |
| --- | --- | ---: |
| I bolt their only creature and they blink it. Does my Lightning Bolt hit the creature that came back? | 400.7, 608.2b | Outside first 8 |
| Can I Stifle the tap ability of Sol Ring? | 605.3b, 605.1a | Outside first 8 |
| After my opponent's Counterspell finishes, whose chance to act is next? | 117.3b | Outside first 8 |
| If I kill the pinger while its damage is waiting, will I still take the damage? | 113.7a | Outside first 8 |
| My creature is a 0/0. Can I pump it before it goes to the graveyard? | 704.5f, 117.5 | 1 |
| My commander got exiled. When do I get to put it back in its special zone? | 903.9a | 1 |
| Both my enchantments say instead. Do I pick which one changes the event? | 616.1 | Outside first 8 |
| Two players get an upkeep trigger together. Which one happens last? | 603.3b | Outside first 8 |

### What happens when a player builds a stack

The existing tracker supports touch and button ordering, controller selection, bounded previews for simultaneous triggers, a history and a pause between resolutions. Within an uninterrupted batch, it handles both APNAP passes and the controller’s choice within a pass. Tests compare all controller and trigger-condition combinations at a four-player table. Name and camera entry, saved ordering, interrupted drags, success and nonresolution use disposable browser state.

The audit found that the picker offered Sol Ring’s printed tap ability as an ordinary activation, defaulted lands to spells, and suppressed target reminders as soon as the user entered any notes. The patch disables unambiguous tap-for-mana entries, explains the land special action and blocks recording a normal single-face land spell, and keeps the target check at resolution. The spell-text check now accepts a single normalized face and Kindred instants or sorceries. A player can still record abilities from lands. Unusual wordings and multi-face choices still need confirmation.

### Recommended overhaul and acceptance criteria

1. **Start from the player’s question.** Route high-frequency questions to the shared checked scenarios. Ask for the one missing game fact that changes the answer. Distinguish casting a card, activating it and triggering it. Require a cited result or an explicit unresolved outcome. Keyword matching alone can retrieve the right paragraph without applying it to the board.
2. **Give each stack object an explicit identity.** Select the face and the spell, ability or copy before placing it. Store the source separately from the object, plus controller, mode, chosen targets and zone changes. Today a note can say a target left, but the tracker cannot tell whether a returning card is a new object.
3. **Make priority optional and explicit.** Keep fast manual recording for experienced tables. In guided mode, track the priority holder and consecutive passes, reset passes on a response, resolve one object, then check state-based actions and waiting triggers. Ask has rules about this sequence already. Stack currently relies on the players to carry it out.
4. **Expand only with testable game states.** Next cover triggered mana, choices among replacement effects and their re-evaluation, multiple target clauses, and continuous-effect dependencies. Have an independent rules reviewer label a held-out set with missing-fact and exception cases. Score correct rulings, incorrect confident rulings, appropriate abstention and first useful citation separately. Repeat on physical iOS and Android with a stale cache and offline card data before making an installed-device accuracy claim.

The current design is suitable for source lookup, bounded interactions and table recordkeeping. Reliable general adjudication would require the shared game-state work above. A language model could help interpret a question or propose a clarification, but the rules, Oracle text and recorded facts should determine the result.

## Shipped guided flow and evaluation

The two Tools entries share card, face, spell and ability choices. A supported question offers factual alternatives before showing a conditional answer with rule references. Guided stack mode records players in turn order, priority passes, responses, pending triggers and individual target status. Players supply the actual game state and resolve card instructions. Manual recording remains available for unusual interactions.

In browser checks the expected rule appeared among the first eight results for 10 of 10 original questions, 8 of 8 conversational regression questions and 6 of 8 additional first-use questions. Two misses involved a bounced archer’s ability and a creature tapping for green mana. These measurements cover rule retrieval. Independent adjudication of complete answers and physical handset testing remain open.

The follow-up reran the same eight first-use prompts after fixing the two misses. All eight now return an expected citation. This rerun is regression evidence on known questions.
