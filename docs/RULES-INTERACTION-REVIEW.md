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
