# Analysis review evidence

Baseline `94e768293a3b8f4612040c4e325355f2379150cb`. Draft #40 remains at `5264892`. Main had independent synergies, alternate cuts, and a viewer update by the time of this review. This draft retains them and carries forward the tested Analysis snapshot changes where main still needed them. Neither public Pages nor the separate staging app was deployed.

## Browser checks

390 × 844 local Chromium with external data calls blocked and bundled fixture art. Gandalf, Kaalia and Gisa fresh and repeat button-to-ready samples were 308/86, 160/74 and 150/91 ms respectively. One saved run was checked for Score, Bracket, per-card evidence, visible swap entries and the independent Best Synergies list. A repeated click during a held response produced no second request. Changing the saved deck discarded the pending result, a failed fetch kept the preceding result, and a missing Oracle export labeled the result Incomplete. Budget and Focus changed the shortlist without rewriting the saved analysis.

Main and draft both held the fixed header while scrolling and preserved the vector marks, original avatar with reduced-motion still, menu, profile and 320 px fit. The same touch journey loaded a card, swiped both ways, scrolled vertically without switching, matched the same card image on return, pinched to 2.57×, and closed back to the last-viewed card in both builds. One local tap-to-open sample was 152 ms on main and 162 ms on the draft. These are local samples, and no handset performance conclusion follows from the 10 ms difference. The intermittent artwork-stall investigation was not repeated.

## Recommendation checks

| Deck and considered cut | Evidence and decision |
| --- | --- |
| Gandalf · Galadriel's Dismissal → Bennie Bracks | Bennie can add token-linked draw, while Galadriel supplies protection and kicked mass phasing. The draft shows that missing role. It excludes replacing Deafening Silence with Smothering Tithe because Tithe does not impose the noncreature spell limit. Fateful Absence's reminder text no longer triggers a Mondrak claim. |
| Kaalia · Windcrag Siege → Idol of Oblivion | Siege has a mode that doubles attack triggers. The protection regression keeps it when explicitly protected. Steel Hellkite's alternate line explains the combat-damage condition for its postcombat ability. |
| Gisa · Pact of the Serpent → Cemetery Reaper | Cemetery Reaper supports the Zombie package. Pact supplies creature-type draw, which Reaper does not replace. Warren Soultrader is a repeatable outlet. The known Gravecrawler interaction is filtered by default, with the existing opt-out tested. |
| Limit Break · Cloud's Limit Break → Caretaker's Talent | Talent does not replace the tapped-creature sweep. Equipment that can equip another attacker has a verified Cloud draw interaction. The test rejects crediting Fateful Absence as an Equipment payoff. |

Shared tags identify role overlap; they do not imply identical timing, targets, or scope. Protected cuts and off-color additions were tested. The current known-combo guards and bracket filters remain in place, with partial combo coverage disclosed.

## Local engine medians

Three runs per build, alternating order. Cold starts a new Node engine from disk; repeat analyzes a second time in that runtime. All eleven matched automatic scores, brackets, swap pairs, candidate evidence, independent synergy fits and role counts under the same inputs. The reviewed changes affect filtering and disclosure, and add explicit confirmed-plan handling. The scoring formula did not change.

| Fixture | Main cold / repeat ms | Draft cold / repeat ms |
| --- | ---: | ---: |
| Gandalf | 96 / 24 | 84 / 27 |
| Kaalia | 83 / 30 | 69 / 31 |
| Gisa | 59 / 29 | 70 / 29 |
| HeavenlyInferno_CMD | 60 / 23 | 60 / 24 |
| SwornToDarkness_C14 | 66 / 19 | 72 / 17 |
| LimitBreakFinalFantasyVii_FIC | 52 / 21 | 54 / 20 |
| ExplorersOfTheDeep_LCC | 40 / 15 | 34 / 11 |
| VelociRampTor_LCC | 51 / 20 | 51 / 17 |
| VirtueAndValor_WOC | 48 / 19 | 60 / 21 |
| DivineConvocation_MOC | 60 / 23 | 58 / 28 |
| EternalMight_DRC | 58 / 25 | 58 / 25 |

Use `tests/analysis-snapshot.bench.cjs BASELINE_DIR FIXTURES_JSON_GZ` and `tests/upgrade-role-evidence.cjs FIXTURES_JSON_GZ` with the existing eleven-deck fixture from draft #35. The physical viewer and Analysis performance, independent score and play-intent review, full combo coverage, and separate two-account app acceptance remain open. The prototype has a public Pages route. The existing private Worker is for the separate app, so this draft was verified locally without publishing a preview.
