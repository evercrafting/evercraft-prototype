# Deck Overview, artwork and Playtest acceptance

Target: installed Pages and exact previous rollback. Build scoped candidates and test a combined revision only when both lanes are ready.

| Area | Preserve | Required verification |
| --- | --- | --- |
| Overview | Exact cover/credit, names/colors, deck data, price disclosures, current-analysis invalidation, signature score and existing dock | Check very long names and rename Save/Cancel; artwork selection in header; Edit deck, Playtest, view/reanalyze and Upgrades; at-a-glance sources, mana curve including spell-front MDFCs, and evidence versus unavailable data. |
| Cover | Existing exact artist/printing/custom source and shared focal record, source rights, color and proportions | Inspect Gandalf, Gisa, Kaalia, Sephiroth, Venom, Doom and Skithiryx plus alternative/borderless/portrait/multiple-subject samples in mobile Chromium/WebKit. Check Home, Recent, Library, Decklist, Overview, and applicable thumbnails. A known source-edge crop cannot be repaired with another printing, fabricated art, or card text. Check low confidence, first render, reload/resize, local storage reuse, and color/clipping before removing manual action. |
| Migration | Preserve saved options and past crop bytes on all decks | Hide manual controls and migrate each displayed surface to auto only after visual acceptance; keep existing manual records readable on exact rollback. Verify exact Cover/Commander print re-selection, public preview rights, auth, old export and rapid switching. |
| Playtest | Existing simulator, no hidden underlying deck mutation | Verify first-free then London mulligans against official rules, independently check MDFCs and probability assumptions, and ensure repeat/interrupt, commander zone, tax, drawings and exact cards. Verify Trial Swap and notes stay tied to existing data, protected cuts fail closed, and saved decks remain byte-identical without explicit edit. |
| Release | Approved CI and exact Pages protections | Real rendered screenshots, handheld profiles not physical hardware; exact installed-shell/version and native upgrade/rollback smoke. Do not merge just to get a rendering environment. |

Status: Bounded automatic artwork was visually reviewed before the editor was retired. Existing crop records are left unchanged for rollback and no longer applied to display. See [Playtest acceptance](PLAYTEST-ACCEPTANCE.md) for the shared release checklist companion.
