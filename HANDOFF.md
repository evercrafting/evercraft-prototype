# EverCraft handoff

Updated December 2, 2026. Work on `evercrafting/evercraft-prototype`, branch `main`. Preview: https://evercrafting.github.io/evercraft-prototype/#/home. The separate application repository has its own release path. The current draft stack starts at PR #27 and ends on `codex/effective-land-playtest`. Use that branch when continuing a change that depends on the stack.

## P05 exact printing and app source checkpoint · December 2, 2026

- Prototype 19z follows 19y on draft PR #35. The focused browser matrix used Chrome at 390 × 844, a separate storage key, disposable copies for Decklist and New in Magic, and captured Scryfall printing responses. The test release feed included existing real editions as fixture rows. The owner's saved decks were untouched.
- All fifteen openings selected the same UUID, set, collector number, nonfoil finish, and exact TCGplayer product link per deck. The matrix measured focus and the originating row's viewport position on close. Upgrades showed analyzed role evidence for each incoming card, including Morbid Opportunist's draw role.
- In 19y, a deep New in Magic return could restore the Decklist scroll offset onto the feed. In 19z, the card viewer closes before feed scroll is restored and the release history entry uses manual restoration. Focus returns to the originating feed link.
- The five targeted browser regression tests passed. A clean Chrome shell check observed an active 19z service worker and matching 19z cached JS, CSS and owner data. Public Pages still serves 18i. The physical device pass and independent score/bracket acceptance remain open.

| List | Eligible upgrade | Exact printing UUID | Edition | Product |
| --- | --- | --- | --- | --- |
| Gandalf | Smothering Tithe | `861b5889-0183-4bee-afeb-a4b2aa700a8e` | CMM #57 nonfoil | 504559 |
| Kaalia | Morbid Opportunist | `08838865-a9b6-4323-96a2-0d3a7aba9d3d` | SOC #219 nonfoil | 687440 |
| Gisa | Cemetery Reaper | `9008e94a-cfec-473f-ae75-57586e45098d` | MIC #108 nonfoil | 248744 |

### Separate app fallback

- Cloudflare Builds identifies Cursor codebase `jonathan-adam/evercraft`, production branch `main`. Build history and the public version endpoint agree on `f5f2d75eecfe2360de6a7e12a021c301fd3eeb4f`, served at 100% by Worker version `59be020a`. The corresponding GitHub commit lookup is 404. Opening the Cursor commit redirected to its authenticator, where automated approval review required separate authorization for the sign-in flow. The connected app repo returns 422 for this SHA. Its main at `55a9b4b` matches an earlier successful build, so it can support local trials. The live code needs readable Cursor source or an authorized export of the deployed commit.
- The local app trial `cbbb9d5`, based on connected main `55a9b4b`, shares an effective-land display helper across Overview and Decklist. All 75 tests passed against a disposable local catalog, including three owner lists and eight public precons for applied score and bracket stability across card order and printing-only edits. Local Chrome at 390 × 844 verified unmatched import gating, a 100-card import, the land split, Undo/Redo, save and reopen, exact printing confirmation and persistence, and manual analysis. Cold import was 10.7 seconds with first Next.js dev compilation. The hydrated analysis route took 1.3 seconds including its dev request. These are dev observations and no performance fix was applied.
- The trial patch, file-by-file port plan, grouped three-surface device pass, and two-account staging checklist were delivered separately. No application row is closed on the older source. Review the authoritative printing, fixture, score preview and bracket commits before porting. Fold open app PR #6 into Analysis and app PR #7 into Pods.
- Next batch after source access is restored is the authoritative mobile deck and exact-printing flow, then Q2 and Q6–Q10 together. Confirm one scoring path for preview and saved analysis, stale history handling, role evidence, and legal protected budget/focus-aware swaps. Then run one candidate SHA on physical iPhone Safari, the installed iPhone PWA and Android Chrome. Account acceptance requires an independently verified staging binding and two authorized identities.

## Integrated draft QA and remaining work · December 2, 2026

PR #35, `codex/effective-land-playtest`, resumed at `3dcdf9b` (19y). Queue baseline is main at `48ef3de`. This checkpoint changes the handoff only.

- `node --test tests/*.test.cjs` passed all 30 tests, including the eleven complete deck fixtures, exact-identity combo matching and opt-out, supported Commander pairings and copy limits, token faces, backup validation and analysis timeouts.
- Managed Chrome, 390 × 844, used a fresh `localhost` origin with default local state. The preview's shell, worker, engine and primary assets matched the checked-out files byte for byte. Home and deck overview loaded, the MDFC fixture reported 36 lands + 2 MDFCs, Playtest toggled 38 → 36 → 38 land options and drew seven cards, and a fresh manual Gandalf analysis returned 85.9, bracket floor 4 and no matches in the checked combo variants. The console showed managed-browser extension errors only.
- Chrome showed `sw.js` activated and controlling the preview. The only shell cache was `ec5-mobilepolish19y`, with matching JS and CSS entries. The separate `ec5-card-art-v1` and `ec5-tile-art-v1` caches were present. Offline recovery and artwork retention across a phone restart belong to the device pass.

### Prototype queue · 6 draft-verified, 21 blocked

| Row | Status | Evidence or remaining gate |
| --- | --- | --- |
| P01 Featured swap audit | Draft-verified | Analysis and Upgrades milestone and `analysis-upgrades.test.cjs` exercise Gandalf stax, Kaalia protection, Gisa sacrifice, and Limit Break Equipment cases. |
| P02 Mechanic token regressions | Draft-verified | Named Role and exact two-faced Incubator fixtures passed. The 19w Chrome checkpoint toggled front and reverse on the same row. |
| P03 Top five and Browse Synergy | Draft-verified | Eleven fixture runs and prior phone-width acceptance cover role preservation, legal unique candidates, tradeoffs, Budget, Focus, Apply and Undo. The reviewed eight-variant combo snapshot is finite in scope. |
| P04 Score and bracket calibration | Blocked | Reproducible tests already cover three owner decks and eight complete precons, repeat and reverse-order stability and bounded swap movement. Full acceptance needs independent expected score and play-intent bracket judgments for those lists before evaluating against them. |
| P05 Workspace and exact printings | Draft-verified | 19z Chrome checks all five paths for the same exact printing in three deck contexts, plus retailer link, focus and row scroll return. |
| P06 Commander legality and token variants | Draft-verified | 19w and the full suite cover the tested named pairings, incompatible pairs, bounded and named unlimited copies, and distinct mechanic/token-art variants. |
| P07 Recent backup migration | Draft-verified | Prior Chrome checkpoints verified deck, exact printings, history, preferences, Price Check and opt-in profile restore. Full regression also exercised malformed and unsafe inputs. |
| P08 Price scanner | Blocked | Device pass. Scan real and similar-name cards to exact printing. |
| P09 Camera deck import | Blocked | Device pass. Assign commander and confirm duplicate, unknown and saved-list behavior from physical scans. |
| P10 Scanner fallback | Blocked | Device pass. Exercise permission denial, denial recovery, actual photos, recognition failure and network interruption. Name fallback passed in Chrome. |
| P11 Rules attachments | Blocked | Device pass. Attach via camera and phone photo library. Name fallback passed in Chrome. |
| P12 Build the Stack touch | Blocked | Device pass. Drag, cancel and select via camera. Name search and priority controls passed in Chrome. |
| P13 Artwork and cache | Blocked | Device pass. Measure first opens and scroll, then cold relaunch and restart to verify retained art. |
| P14 Card gestures | Blocked | Device pass. Swipe, pull-to-close, flip, zoom and restore scroll on touch hardware. |
| P15 iPhone acceptance | Blocked | Device pass. Run Safari and a separately installed iPhone PWA on physical iPhone hardware. |
| P16 Android acceptance | Blocked | Device pass. Run Android Chrome on physical Android hardware. |
| P17 Release artwork | Blocked | Device pass. Verify Card Previews, Commander Precons and Secret Lair after phone restart. Sampled Chrome rendering passed. |
| P18 Mobile layout and motion | Blocked | Device pass. Check safe areas, software keyboard, scroll reset, navigation, greeting replay and Reduce Motion. |
| P19 Google session | Blocked | Accounts gate. Google sign-in, reload and sign-out need the verified staging binding and two authorized identities. |
| P20 Deck and profile sync | Blocked | Accounts gate plus P19. Verify cross-device writes, conflict handling and persistence across sessions. |
| P21 Notifications | Blocked | Accounts gate plus P19. Verify persisted preferences and release, printing, upgrade and social destinations. |
| P22 Friends | Blocked | Accounts gate plus P19. Verify lookup, codes or QR, send, accept, decline, removal and presence privacy. |
| P23 Read-only sharing | Blocked | Accounts gate plus P19. Verify public/private links, access, revocation and watched updates. |
| P24 Pods | Blocked | Accounts gate plus P19. Verify bound invites, membership, deck visibility and access enforcement. Shares acceptance with app PR #7. |
| P25 Direct messages | Blocked | Accounts gate plus P22. Verify access, private previews and notification destinations. |
| P26 Production release | Blocked | Requires authoritative repo and branch, verified staging SHA, actual database binding, release acceptance, and explicit approval for custom-domain routing. |
| P27 Desktop polish | Blocked | Physical iPhone and Android acceptance precedes the desktop pass. Pair with Q11 and Q18. |

**One device pass for P08–P18.** Run the same candidate SHA in iPhone Safari, the separately installed iPhone PWA and Android Chrome. Record OS/browser version, permission state, true cold launch and phone restart, exercised cards and photos, and pass/fail evidence for each row. Test a real card, similar names and a duplicate basic. Use a reachable secure candidate origin. Physical devices and a candidate URL reachable from them were unavailable in this run.

**Accounts gate.** Identify the authoritative build source, confirm a staging deployment is bound to the intended test Supabase project, and obtain two isolated authorized Google test identities. Use those identities to verify both allowed and denied actions. The prototype uses browser-local state.

### Separate app queue and next batch

The current app `docs/QUEUE.md` lists 22 rows, 7 Done and 15 open or deferred. The prototype queue additionally tracks app PRs #6 and #7. Both are open against the connected app's `main`, so the combined app worklist is 7 done and 17 remaining across 24 tracked entries. PR #6 overlaps analysis work and PR #7 overlaps Pods. Count those as tracked entries and schedule each with its parent work.

**Production evidence.** The prior read-only Cloudflare inspection recorded version `59be020a` serving 100% and the Worker version endpoint returned `f5f2d75`. The Cloudflare-linked GitHub repository returned 404. A fresh GitHub check confirms `evercrafting/evercraft` cannot resolve `f5f2d75`. Its README describes a main-branch setup and its Wrangler config names the Worker, but these are repository files rather than active build metadata. The authoritative repository and branch remain unconfirmed. The missing evidence is read access to the Worker build's actual linked repository and production branch, or a deployment record tying the live version to that exact repo/ref/SHA.

| Batch | Open app scope | Shared work or gating |
| --- | --- | --- |
| Core mobile and decks | Q1 visual rebuild, Q2 Score v1, Q5 printing/art, Q6 Analysis, Q7 Bracket Profile, Q8 scan history, Q9 synergy, Q10 swaps, Q12 parity, Q13 deck organization, Q15 offline edits, and app PR #6 analysis badge | Keep one app analysis surface and implement Q6–Q10 together. Reuse P01–P04 calibration, swap and role fixtures and prior analysis-history evidence on the authoritative app. Share exact-printing acceptance between Q5/Q12 and P05. Share local persistence and conflict fixtures from P07/P20 with Q13/Q15. Q13/Q15 have the queue's Dec 5 deferral. |
| Device QA | Q11 responsive, Q14 installation, Q18 full visual QA | One shared physical pass for P08–P18 and Q14 on the applicable candidate build. Q11/Q18 share mobile layout and later desktop QA with P18/P27. Record results per build and SHA where prototype and app differ. Q14/Q18 have the queue's Dec 5 deferral. |
| Accounts and release | P19–P26 as linked acceptance scope, app PR #7, Q19 mirror/importer | Verify Google session and sync first. Then verify friend requests, Pods, sharing/revocation, notifications and DMs together with two identities. Review app PR #7 under P24. Use Q16's existing migration/access tests as evidence and rerun isolation on the verified staging binding. Use Q0's version reporting for P26 release attestation. Q19 is deferred until after Dec 5 and requires approval. |

Next implementation priority is the app's core mobile/deck batch once the authoritative source is confirmed. Start with Q1/Q2 and Q5–Q10, fold in the analysis badge and parity checks, then take the mobile candidate through the grouped device pass. P05 was completed in 19z above. The app repository was read only.

## Backlog reconciliation

- Reviewed `main` at `64f9110` and open prototype PRs #1, #14, and #27–#35. The integrated draft is #35 at `codex/effective-land-playtest`. GitHub Pages serves 18i. The integrated working draft is 19t. The older #1 and #14 are outside the integrated stack.
- The repository handoff and the separate application’s `docs/QUEUE.md` were located. No backlog spreadsheet appeared in the repository, file search, or prior project history. Spreadsheet reconciliation requires its link or file. Continue against this checklist meanwhile.
- The application queue tracks visual rebuild and score calibration (Q1–Q2), printing/analysis/history/synergy/recommendations and parity (Q5–Q12), plus dated and approval-dependent work (Q13–Q15, Q18–Q19). The prototype evidence here does not close those application rows. Application release acceptance needs the authoritative branch and test deployment.
- Physical acceptance needs access to iPhone Safari, an installed iPhone PWA, and Android Chrome, with real cards and permission-denial scenarios. Account, sync, sharing, notifications, and pod or DM access checks need the test deployment and two independent test identities. Production publication needs a verified candidate and release approval.
- Legality batch passed nine scripted cases in the integrated draft: valid single commander, Partner, Choose a Background, invalid Background pairing, unsupported lone Background, nine permitted copies, tenth-copy rejection, off-color rejection, and banned-card rejection. Existing token variant checks are documented below. Next batch checks bracket and score stability on complete fixtures.

### Score and deployment checkpoint

- Draft 18u explains the checked construction bracket as a minimum estimate and names the four construction signals in the guide. The score and bracket algorithms are unchanged. Chrome at 390 × 844 confirmed Gandalf’s 85.9, the four-Game-Changer bracket reason, History, and the updated guide after opening Analysis and running it again.
- Three bundled deck fixtures and three complete public precons passed repeat and reverse-order checks for score, bracket, and detected plan. Resulting floor labels were Gandalf 4, Kaalia 4, Gisa 3, Heavenly Inferno 2, Sworn to Darkness 1, and Limit Break 1. Full play-intent calibration stays open. The floor alone cannot distinguish Exhibition from Core.
- Signed-in Cloudflare shows the production Worker serving 100% from version `59be020a` and source commit `f5f2d75`. The Cloudflare-linked GitHub repository returns 404 and the connected application repository cannot resolve that commit. Confirm the authoritative repo or restore access to the linked repo before production source edits. The public version endpoint returned 503 during this check.
- Supabase project access was verified read-only. Decks, versions, profiles, and pod-related tables are visible. Migration history returned no entries through the management connector. Confirm the deployment’s actual database binding and obtain two test identities before cross-user acceptance. No Cloudflare or database settings were changed.
- GitHub Pages still serves 18i. No candidate has been merged or deployed. Next batch checks upgrade budget, Focus, protected cards, and draft Apply/Undo in the prototype.

### Upgrade interaction checkpoint

- Phone-width Chrome verified the $5 filter hid Gandalf’s three proposals, clearing it restored them, and Stronger Interaction refreshed the list. A one-swap batch preview showed score, bracket, and price. Applying touched only the draft. Undo cleared both unsaved changes and removed the Save action.
- Scripted checks rejected protected-card and commander cuts and a two-swap batch completing a documented infinite combo. A half-combo and explicit opt-out passed. The separate draft score parity checkpoint records the shared scoring path. Broader swap quality remains open.
- Draft 18u remains unmerged. Next batch checks the card workspace across Cards, Decklist, New in Magic, and Price Check.

### Card workspace acceptance checkpoint

- Chrome at 390 × 844 opened Gandalf from Cards search into the standalone detail sheet with Printings. New in Magic opened exact Arcane Signet SLZ #94 nonfoil in the deck printing picker and linked to TCGplayer product 713282. Closing that picker returned to the deck card viewer. Earlier Price Check and exact foil restore checks cover the same printing logic from scanner and Decklist.
- Decklist opened Sejiri Shelter, switched to the Scryfall reverse-face image, returned to the front, and restored focus to the originating row on close. The standalone detail sheet and deck viewer are still distinct surfaces. Real touch swipe, pull-to-close, zoom, preload, and cache retention require device acceptance.
- Draft 18u remains unmerged. Next batch traces how draft upgrade previews compute bracket and score versus saved-deck analysis.

### Draft score parity checkpoint

- 18v uses the saved analysis engine to score the current draft and the proposed batch. It skips recommendation generation for that calculation and retains legality and protected-card checks before Apply.
- Full versus score-only results matched for Gandalf (85.9, floor 4), Kaalia (75.3, floor 4), and Gisa (81.3, floor 3). Chrome at 390 × 844 showed Gandalf’s test swap preview at 89.2 (+3.3), floor 4. Applying and undoing the draft cleared the save action. Saved decks were left intact.
- The draft stack remains unmerged and GitHub Pages remains on 18i. Next batch reviews upgrade quality where a high-scoring swap drops a deliberate deck function, especially Gandalf’s stax package.

### Upgrade card protection checkpoint

- 18w adds a per-deck Protect from swaps control for saved non-commander cards in the card viewer. It excludes cuts from existing suggestions, future analysis, and batch Apply without editing card quantities. Commander cuts remain protected by default.
- Phone-width Chrome toggled protection on Deafening Silence, observed its existing swap disappear, confirmed the setting persisted after reload, and toggled it back off. The draft is unmerged. GitHub Pages remains 18i.
- The quality audit still needs more commander-specific benchmarks and intentional tradeoff judgments. Next independent batch checks unresolved and duplicate camera-import review logic and confirms the remaining hardware gates.

### Import recovery checkpoint

- Phone-width Chrome previewed a 100-entry list with two Sol Rings and an unresolved name. Both problems were reported and Analyze stayed disabled. Correcting the text and previewing again re-enabled Analyze. The isolated test was left unsaved.
- This validates import review independently of camera hardware. Camera recognition, duplicate scan confirmation with real cards, and denial recovery still need physical iPhone and Android. Draft 18w remains unmerged. Next batch verifies precon and release coverage, including historical score fixture breadth.

### Eight-precon calibration checkpoint

- Tested complete MTGJSON lists for Heavenly Inferno, Sworn to Darkness, Limit Break, Explorers of the Deep, Veloci-Ramp-Tor, Virtue and Valor, Divine Convocation, and Eternal Might. Full analysis and reverse-order score-only results matched on score and floor for every list.
- 18x detects Ellivere’s enchanted-creature combat draw as Enchantress. The prior Politics signal was a generic combat-draw match. The other seven precons kept their prior plan, score, and floor. Phone-width Chrome imported the published Virtue and Valor list and manually analyzed the saved copy. It displayed Enchantress, its combat-draw evidence, and 60.6. The standalone MTGJSON fixture returned 60.7, using that source’s card normalization.
- This expands prototype fixtures. The Cloudflare-linked application has a separate Score v1 and needs its authoritative source before applying any calibration. GitHub Pages still serves 18i. Draft 18x remains unmerged.
- Next batch compares printing entry points across the other bundled decks and checks exact printing isolation.

### Multi-deck printing checkpoint

- Chrome at 390 × 844 opened New in Magic’s exact Arcane Signet SLZ #94 in Gandalf, Kaalia, and Gisa. All three selected nonfoil and exposed product 713282 in the picker. Earlier checks cover default-art isolation, exact foil restore, etched prices, and absent prices.
- The underlying viewer remained in the accessibility tree while the printing sheet was open. Next independent batch will isolate modal focus and verify that closing the sheet returns control to its viewer. Draft 18x remains unmerged.

### Modal focus checkpoint

- Draft 18z makes the underlying app and card viewer inert and removes them from the accessibility tree while a sheet is open. Closing restores the opener or the underlying viewer’s Close control.
- At 390 × 844, Chrome opened Gandalf’s viewer and then its printing picker. With the picker open, the underlying viewer was absent from the accessible dialog query, and focus was on the front sheet. Closing restored the opener’s focus and removed inert from the app.
- GitHub Pages is still 18i. Next batch checks production health read-only and records any distinction between the active Worker and custom-domain delivery. No release actions are authorized for an unverified draft.

### Production delivery checkpoint

- Cloudflare sign-in is verified. Worker version `59be020a` is active at 100% traffic, and its version endpoint independently responded 200 with `f5f2d75` and methodology 1.1.0. The custom domain and its version endpoint returned 503 through this environment.
- Cloudflare shows the zone active, zero DNS records, and no custom domain or route attached to the production Worker. Attach the verified Worker to the intended hostname only after release approval and source ownership are confirmed. No DNS or Worker configuration changed.
- Production source still requires access to the Cloudflare-linked GitHub repository or explicit confirmation of its replacement. Dev/testing credentials need two isolated test identities and a confirmed matching database. Prototype draft 18z remains unmerged and Pages remains 18i.
- Next independent batch checks browser-local backup scope against the remaining metadata migration work.

### Local metadata migration checkpoint

- Draft 19a restores game-note text, saved swap protections, a cover backed by trusted card art, and prior pin status for the selected deck copy. It appends a restored pin after existing pins. Existing decks and browser-global preferences are preserved, and the restored deck is private.
- Top-level Chrome restored a synthetic backup and verified the note, cover, Sol Ring protection, and pinned state after reload. Markup in note text displayed literally. The restore ignores embedded generated suggestion HTML and source-supplied artwork URLs. Older backups without the new fields remain supported.
- Analysis history, profile, preferences, price history migration, and cross-device verification remain open. GitHub Pages still serves 18i. Next independent batch checks scanner no-camera guidance and fresh application keyboard focus after modal work.

### Scanner fallback regression checkpoint

- Draft 19a at 390 × 844 showed the unavailable-camera guidance and alternative controls. Activating Search by name instead with Enter closed the camera overlay and focused the card search box. No camera access was granted. Physical permission denial, capture, and OCR remain open.
- Next batch checks Analysis history on a saved test deck after a real card change and confirms stale score and bracket are withheld pending manual analysis.

### Saved analysis history checkpoint

- Chrome at 390 × 844 used the isolated imported Virtue and Valor fixture. Before the swap, Score was 60.6. The preview showed 61.1 (+0.5), floor 1. After applying and saving, the older result was withheld and Reanalyze was offered. A fresh manual analysis showed 61.1 and floor 1, with 60.6 retained in History.
- This closes the prototype upgrade interaction row for the documented combo subset. Full combo dataset and play-intent calibration remain open. Draft 19a remains unmerged. Next independent batch inspects end-to-end production status evidence and reviews any remaining safe work on the connected application branch.

### Production smoke checkpoint

- The active Worker URL returned HTTP 200 on the homepage, version endpoint, and status page. The endpoint agrees with the dashboard on commit `f5f2d75` and reports methodology 1.1.0. The custom domain has no Worker binding or DNS records, as recorded separately.
- The connected application repository has open PR #6 for analysis badge cleanup and #7 for account-bound pod invite redemption. Both remain on the application queue. The deployed commit is absent from the connected application repository, so editing or deploying it as the production source would risk changing the wrong code line.
- Draft 19a and all existing prototype PRs remain unmerged. Next independent batch checks fresh-browser first-open gallery images and card viewer behavior in Chrome before device acceptance.

### Gallery acceptance checkpoint

- Draft 19a at 390 × 844 showed all seven visible deck thumbnails loaded at 488 px on first screen. Opening Ellivere, advancing to Ajani’s Chosen, and returning showed completed 672 px images. Opening a card after scrolling and closing restored focus to the original row within the visible gallery.
- Fresh cache latency, touch gestures, re-open behavior on installed devices, and image retention after a mobile restart remain hardware checks. Next independent batch compares Oracle token fallback with published precon token data.

### Role token checkpoint

- Draft 19b recognizes named Role tokens in Oracle text. When the catalog associates a producer with a shared two-Role print, the deck lists the role actually named by that producer. It retains the matching printed rules and artwork where available.
- Scripted checks used the actual Scryfall Ellivere and Monster // Virtuous records. Ellivere produced only Virtuous from that pair; Gylwain’s three distinct options also passed. Chrome at 390 × 844 showed single rows for Monster, Royal, Sorcerer, and Virtuous in the imported Virtue and Valor deck.
- Remaining full token coverage includes other mechanic-defined and double-faced variants. Draft 19b is unmerged, Pages is 18i. Next batch checks desktop-width regression baselines without starting deferred desktop polish.

### Desktop and enlarged artwork checkpoint

- Chrome at 1363 × 936 opened Home, Overview, Decklist, Analysis, and Upgrades without horizontal overflow. Broader desktop design and browser coverage remain after mobile acceptance.
- Draft 19c fixes a hidden flip button that CSS had exposed on a single-face card. Desktop Chrome verified Smothering Tithe has no flip action. Phone-width Chrome verified Sejiri Shelter still flips to the reverse artwork and its enlarged view closes normally.
- Draft 19c remains unmerged. Next batch checks the remaining real-device and source-access gates against the updated checklist and checks the integrated draft for release metadata consistency.

### Integrated release gate

- JavaScript syntax and branch whitespace checks passed. The 19c HTML, SW shell, and app, data, owner, and CSS cache keys agree. The integrated result is in draft PR #35. There were no merges, deploys, database changes, or routing changes.
- Mobile device batches need iPhone Safari, installed iPhone PWA, and Android Chrome. Run scanner/import/Rules/Stack with real cards and camera denial/recovery, then check swipe, pull, zoom, first-open and retained art, installed restart, keyboard, safe areas, dock, and Reduce Motion. Keep desktop polish deferred until that mobile pass.
- Backend verification needs the authoritative production GitHub source or a confirmed replacement, a dedicated test environment tied to its real Supabase project, and two isolated authorized test accounts. This covers Google session and sign-out, sync, friends, shares, pods, DMs, and notifications. Public domain routing requires release approval.
- Still open independently in the prototype: unify standalone and in-deck workspace behavior, broaden mechanic-specific token coverage and candidate quality, and design conflict handling for browser-global backup metadata. No separate spreadsheet was found. Next safe increment is a unified printing-navigation contract that keeps existing entry points working.

### Shared printing selection checkpoint

- Draft 19d uses one exact selection contract for the deck printing picker and Price Check history. It validates card identity, set, collector number, and finish. Saved records resolve by Scryfall UUID when available, and release links resolve by set and collector number.
- Scripted checks passed for exact identity, UUID lookup, collector number, and unavailable finish. Phone-width Chrome saved Chainer MH2 #419 etched and reopened it after reload with product 240241 and Etched selected. New in Magic still opened Arcane Signet SLZ #94 nonfoil with product 713282.
- Draft 19d remains unmerged, Pages remains 18i, and no production settings changed. Remaining workspace work includes further viewer parity and physical gesture acceptance. Next independent batch audits the coverage split and checks available release and device gates again.

### Incubator token checkpoint

- Draft 19e recognizes Incubate and explicit Incubator token creation. One row represents both faces, and it stays a single row when Scryfall artwork loads. Text that only transforms an Incubator does not add a token source.
- Scripted checks passed before and after catalog hydration. At 390 × 844, Chrome imported, analyzed, and opened an isolated Talrand and Chrome Host Seedshark deck. It showed one Incubator // Phyrexian row with artwork and one separate Drake row.
- Draft 19e remains unmerged. Pages remains 18i. Next batch checks whether analysis history can safely survive a local deck backup restore.

### Backup analysis history checkpoint

- Draft 19f restores up to eight previous manual analysis summaries as historical entries. A restored deck still requires a fresh analysis before it receives an active score, bracket or suggestions.
- Scripted checks passed for legacy backups, malformed values, the eight-entry limit, exclusion of imported analysis internals, and latest-versus-restored history labels. A browser file-restore round trip for this change is pending.
- GitHub Pages remains 18i. Next batch checks browser-global backup data for conflict and privacy risks while leaving the live app and production settings untouched.

### Backup upgrade preferences checkpoint

- Draft 19g offers an unchecked option to restore the upgrade budget and known-infinite setting when restoring a deck copy. Other settings, profile data, and recent price checks are untouched.
- An integration fixture exercised the file change and actual restore handlers. Default preservation, explicit opt-in, malformed input rejection, existing deck preservation, rollback and retry passed. The same fixture verified that imported historical scores never become active analysis. Browser round-trip acceptance is pending.
- Pages remains 18i. Next batch exercises the history and settings round trip in Chrome, then checks exact price-history migration against existing local entries.

### Browser backup and exact printing checkpoint

- Chrome downloaded an actual 19g backup from Settings and reopened that same file through Restore a deck copy. With preference restore unchecked, the local $5 budget stayed in place. An Ellivere copy required manual analysis and then showed the fresh 61.1 result plus its restored 61.1 and 60.6 historical scores. With preference restore checked on a second import, $20 persisted after reload.
- The second restored deck retained Gandalf LTR #442 foil after reload. Decklist and Cards search agreed on retailer product 498445 with the Foil filter. Price Check reopened Chainer MH2 #419 etched on product 240241. New in Magic selected Arcane Signet SLZ #94 non-foil on product 713282.
- Draft 19i fixes the picker grid using the first finish’s price for the selected printing. Chrome at 390 × 844 verified Gandalf LTR #442 changed from Foil $22.89 to Non-foil $13.77 as the finish changed, with the corresponding retailer filter. Unselected rows label the finish whose price they display.
- Suggested cards outside the deck now have Browse printings in Upgrades. It opens the shared picker without a deck-edit action. Chrome at 390 × 844 opened Bennie Bracks, verified default MKC #57 on product 535672, switched to extended-art NCC #94 on product 268977, and confirmed Done restored focus to Browse printings.
- PR #35 remains draft. Pages remains 18i. No deployment, routing, or database changes. Physical touch and cache acceptance still require iPhone Safari, an installed iPhone PWA, and Android Chrome. Real cross-device backup and sync require a verified test deployment and isolated test identities.
- Next independent backlog batch is recent Price Check migration with duplicate and conflict handling. Profile migration and broader printing coverage remain open.

### Card viewer milestone checkpoint

- Draft 19l adds previous/next, horizontal pointer swipe and double-faced artwork to standalone card details. The standalone sheet and deck carousel retain source-specific actions. Price Check keeps its exact printing and Upgrades retains its browse-only picker for suggested additions. The deck carousel requests normal art immediately, then promotes the center card to large art. It warms nearby normal and reverse artwork without waiting for every large image.
- Chrome at 390 × 844 opened Cards, Decklist, Upgrades, New in Magic and Price Check. Cards search swiped from Sejiri Shelter to Sejiri Refuge, returned with Previous, loaded the reverse Scryfall face and restored focus on close. Decklist flipped Thousand Moons Smithy, swiped to Throne of the God-Pharaoh, then returned to the original row at scrollTop 4468 with focus restored. The Smithy opened with 488 px art and upgraded to 672 px. These observations were from managed Chrome and were not cold-cache timings.
- Upgrades verified Bennie Bracks → Archon → original button on close. New in Magic opened Arcane Signet SLZ #94 on product 713282, then returned to the original feed row at the same viewport position (418.5 px) after layout changed. Price Check reopened Chainer MH2 #419 etched on product 240241 with 488 px artwork.
- Desktop pointer drag at phone width passed. Physical touch swipe, pull-to-close, zoom, image latency on a cold mobile cache, and cache retention after installed restart remain open on iPhone Safari, installed iPhone PWA, and Android Chrome. Exact-printing and backup full suites were not repeated. Pages remains 18i and PR #35 remains draft.
- Next independent batch is recent Price Check backup migration. Keep device acceptance open.

### Price Check backup migration checkpoint

- Draft 19m adds Restore recent price checks to the backup picker. It verifies Scryfall ID, card identity, set, collector number, and finish. It keeps existing local checks first, appends unique verified entries within the 12-check limit, and leaves the deck picker available for version 1 backups without price history.
- Chrome restored Chainer MH2 #419 foil from a fixture with a duplicate, a conflicting collector number, and an existing local etched check. The etched entry kept its first position. Reimporting the exported file at 390 × 844 added zero duplicates. After reload the foil opened product 240239 with the Foil filter, and the local etched entry opened product 240241. A legacy backup still restored a deck and offered no price-history action. Download capture worked in top-level Chrome. The embedded phone-width preview timed out capturing the file, so the file captured in the top-level tab was used for the phone-width reimport.
- Scripted regressions passed for invalid identity, set and finish, local precedence, duplicate restore, the history cap, missing-card hydration, and storage rollback. Shell keys match.
- PR #35 remains draft and Pages remains 18i. Next independent item is browser-local profile migration. Physical iPhone and Android acceptance and cross-device sync remain open.

### Browser-local profile backup checkpoint

- Draft 19n adds a profile change preview and an unchecked opt-in before applying fields. The preview compares name and bio and lists photo, banner, and crop changes. Legacy files without profile data offer no profile action. Missing or unsupported fields leave local values alone. Profile restore imports supported display fields only and preserves the current session and social state.
- In Chrome at 390 × 844, the fixture preview showed conflicts with current name and bio and listed both images and crop. Restoring a deck with profile consent unchecked preserved the current profile. Explicit restore loaded the photo and banner, preserved literal bio text, and displayed the 22% / 74% crop and 1.6× zoom.
- Downloaded a real export in top-level Chrome (the managed phone frame previously timed out capturing downloads). Changed local name and bio, imported that export at 390 × 844, confirmed both conflicts in the preview, opted in, and reloaded. Name, bio, both images, and crop persisted. A legacy file still offered the deck restore action without a profile option.
- Scripted regressions passed for export/import allowlists, legacy and unsafe media, GIPHY IDs, clearing images, unchecked consent, and storage rollback. PR #35 remains draft and Pages remains 18i. Cross-device sync and physical-device acceptance remain open. Next independent batch audits additional mechanic-defined tokens against owner and precon fixtures.

### Mechanic-defined token audit

- Reviewed Oracle text in the owner fixtures and eight published MTGJSON precons: Heavenly Inferno, Sworn to Darkness, Limit Break, Explorers of the Deep, Veloci-Ramp-Tor, Virtue and Valor, Divine Convocation, and Eternal Might. The committed regression fixture records the checked Scryfall producers and linked token IDs, art, and rules.
- 19p recognizes Amass Zombies (Eternal Might) and Amass Orcs as distinct tokens, and Living Weapon on Lashwrithe (Sworn to Darkness) as Phyrexian Germ. The Embalm/Eternalize rows for Angel of Sanctions, Vizier of Many Faces, Timeless Dragon, and Champion of Wits use their named linked records. Nesting Dovehawk (Divine Convocation), Mist Dancer (Explorers), and Scion of Calamity (Veloci-Ramp-Tor) share one variable copy row, with linked copy art when available.
- 390 × 844 Chrome verified one illustrated Ajani’s Pridemate in Gandalf and one illustrated changeling Shapeshifter in Gisa after fixing Oracle self-reference and keyword normalization. Ordinary and decayed Zombies stayed distinct. Kaalia’s four rows were inspected in the initial pass. The imported Temmet fixture showed nine illustrated rows, including the two distinct Armies, Germ, the four named copies, one generic copy, and one Incubator // Phyrexian row.
- Five regression tests pass with `node --test tests/mechanic-tokens.test.cjs`, including placeholder-to-catalog handling, Incubate versus transform-only text, and rules distinctions. Shell and worker use 19p. PR #35 is draft and Pages remains 18i.
- Remaining token work includes untested set-specific mechanics and variant combinations, reverse-face token artwork interaction, and physical-device acceptance. The next independent batch audits featured swap cut quality and role tradeoffs on the owner decks and precon fixtures.

## Current build

- Includes the refreshed Overview, Decklist, Cards, Upgrades and Analysis. Navigation uses smoked glass. Decks and Decklist searches expand on demand and reset on scrolling or navigation.
- A manual run unlocks score, assessed bracket, card roles and suggested swaps for the current saved list. The dial reveals the score over five seconds before the completion notice. Confirmed on the live Chrome preview. Overview displays land and MDFC counts separately, and the engine counts land-faced MDFCs while excluding transform backs.
- Both profile GIPHY pickers were verified with live search, selection, and persistence after reload. The prototype still uses simulated sign-in and browser-local storage.
- The exact-printing change passes the release feed’s set, collector number and finish into the printing picker. Live Chrome verified that Arcane Signet SLZ #94 opens on the matching edition and finish and exposes its purchase link. Broader coverage remains open.

## Completion checklist

### At-table tools

- ❌ Card price scanner: camera recognition and ambiguous-match confirmation on physical iPhone and Android.
- ❌ Camera-assisted deck import and review of unresolved or duplicate scans.
- ✅ Scanner fallback: camera unavailable and return to focused manual lookup in Chrome.
- ✅ Uploaded a clean Sol Ring image in Chrome. OCR recognized the name and opened Price Check.
- ❌ Scanner fallback: real photos, permission denial and recognition-failure tests on phones.
- ✅ Price Check lookup and recent checks: search by name, confirm edition and finish, and reopen after reload. Verified with Sol Ring FIC #359 in Chrome.
- ✅ Chrome at phone width verified exact retailer URLs and absent-price handling for foil, etched, and uncommon printings.
- ✅ Rules questions: name attachment, cited rule retrieval, stale-reply clearing, and uncertain-result handling in Chrome.
- ❌ Rules questions: photo and camera attachments on physical phones.
- ✅ Build the Stack: name selection, button reorder, simultaneous orders, resolution and priority gate in Chrome.
- ❌ Build the Stack: real-phone touch drag, cancellation and camera selection.

### Deck tools and analysis

- ❌ Shared card workspace across Cards, Decklist, Upgrades, New in Magic and scanner results.
- ❌ Verify sharp first opens, image preload, gallery scrolling and cache retention on real phones.
- ❌ Verify lateral swipe, deliberate pull-to-close, flip, zoom and scroll restoration.
- ✅ Saved and reloaded alternate foil printings in a Decklist test deck. Verified Gandalf LTR #442 and its exact TCGplayer link, then restored the original edition.
- ❌ Cross-entry coverage for exact printing, etched prices, alternate art and printings across all saved decks.
- ✅ Verified browser import, Add Cards, quantity changes, automatic category placement, undo, deck covers, pinning, section jumps and saving.
- ❌ Audit Commander legality, partner and Background compatibility, bounded copy rules, color identity and token coverage.
- ✅ Effective land arithmetic checked with 36 lands, two land-faced MDFCs, a transform land, and a zero-quantity card.
- ✅ Verified effective land counts across modal and transform cases in Chrome and scripted fixtures.
- ❌ Calibrate analysis on owner decks and precons. Verify bracket reasons, classification, score stability and history.
- ✅ Separate ranked synergy list is live. Verified 11 Gandalf candidates, their card art, rules text, and preservation of the expanded list through filter updates.
- ❌ Verify top-five swap quality and expand synergy catalog and interaction coverage across decks.
- ✅ Verified budget, Focus, documented infinite-combo exclusions, protected cards, score/bracket preview parity, draft Apply and Undo.

### Accounts and social

- ❌ Real Google sign-in, session persistence, and sign-out.
- ✅ Saved-data JSON downloads from Settings in Chrome. Export includes decks, printings, history, profile, and price checks.
- ❌ Browser-local deck restore and migration, cross-device deck and profile sync.
- ❌ Release, printing, upgrade and social notifications with preferences and routing.
- ❌ Friends: lookup, friend codes or QR, requests, accept/decline, removal, opt-out and presence privacy.
- ❌ Read-only sharing: external links, friend/pod visibility, revoke access and watch deck updates.
- ❌ Pods: create, invite, accept/decline, manage membership, leave, show member decks and assessed brackets, enforce access.
- ❌ Direct messages: private chat, deck previews and notification routing.

### Verification and release

- ❌ Physical iPhone Safari and installed PWA acceptance.
- ❌ Physical Android Chrome acceptance.
- ❌ Physical-device release art and installed restart acceptance. Phone-width Chrome artwork pass is complete.
- ✅ Chrome verified Decks search opens from the icon and resets on route re-entry, and the analysis notice follows the score reveal on repeated runs.
- ❌ Physical-device safe areas, keyboard, glass navigation, scroll-reset and greeting replay, plus Reduce Motion acceptance.
- ❌ Production repo release evidence, deployment SHA, shared card workspace parity, legality and calibrated Score v1.
- ❌ Desktop and broader browser polish after mobile.

Collection, Wishlist, Bookmarks and public social feeds remain deferred. The separate application repository has its own release queue.

### Working checkpoint

- Scanner history passed the Chrome reload check. Keep camera and photo checks open until verified on devices. TCGplayer links now prefer the exact product ID and avoid falling back to the default edition when another printing is selected.

- Build the Stack now computes the exact trigger-order count while generating only the twelve previews the interface displays. Unit-checked active-player order and a 22-trigger case. Phone input, drag, and resolution acceptance remain open.

- Chrome verified adding two cards by name, reordering with buttons and resolving in the new order. The next resolution now waits for the priority prompt to be acknowledged.

- Retested the deployed stack priority gate in Chrome. A resolution disables the next one until priority resumes.
- The scanner now guards camera session changes, drops stale photo work, offers Photo directly from the camera prompt, and falls back to the browser image decoder. Physical-device camera and photo verification remain open.

- Rules now cites the actual quoted source and labels retrieval-only results as a relevant rule or ruling. Changing a question or its attachments clears outdated replies and discards in-flight answers.

- Stack drag handles now bind after each add. Canceling the pointer gesture restores the prior order without recording a change.

- The app shell now revalidates on navigation with its own release cache, while keeping downloaded card artwork across updates. Deck and upgrade views warm their exact enlarged images earlier.

- Upgrade Focus now uses the roles a swap adds, rather than treating every engine recommendation as the same category. Batch preview uses the draft quantities and blocks duplicate adds, missing cuts, protected cuts and invalid results.

- On 17z Chrome verified the upgrade Focus and $5 budget, opening a batch preview, and full-resolution Gandalf-to-Ajani viewer navigation. First-screen art loaded on all three New in Magic tabs, including Secret Lair after reload.
- New analyses display the embedded engine’s named bracket factors. The prototype discloses incomplete combo coverage until full verification exists. The score and bracket calculations themselves have not changed.

- Cancelled horizontal card swipes now snap back rather than advancing. A focused event test verified cancellation and normal swipe completion. Physical touch acceptance remains open.

- Settings can download a versioned JSON copy of saved local decks, printings, analysis history, card records, profile, and price checks. Account/session and social data are excluded. Restore and migration remain open.

- Live Chrome verified Gandalf’s 85.9 score and bracket evidence naming the Game Changers after a fresh analysis.

- Two consecutive live Gandalf analyses showed the completion notice only after the score animation. Observed 5.25 seconds and 5.09 seconds from each click.
- Fresh analyses can now surface a separate ranked list from the embedded engine’s tested swap candidates, with rules-text evidence. Catalog breadth and deck-specific interaction coverage are still open.

## Resume here

### 18t deck editing verification

- Top-level Chrome used a synthetic restored deck to verify quantity removal, Undo, Save draft at 99 cards, Add Cards search, Instant category placement and section jump, Save changes, and persistence after reload. Pin to top kept the test deck first after reload.
- Clicking cover artwork had opened the image viewer instead of selecting the cover. The cover-picker image now follows the same action as its label. Chrome verified selecting the Swords to Plowshares image, returning to Overview, and preserving the custom cover and artist credit after reload.
- The app shell and worker use 18t. Chrome at 390 × 844 verified manual text import through Decks → New Deck → Import decklist → Preview → Analyze → Save to Decks. The saved test deck had exactly 100 cards and survived reload. Its separate saved-deck manual analysis returned EverCraft Score 10.8 and Bracket 1. Decklist assigns categories automatically. A 390 × 844 test added Sejiri Shelter, confirmed its Instant section and 97 lands + 1 MDFC, and verified both after saving and reloading. Add Cards responded to Enter after two pointer attempts on the unsaved draft, and a later pointer click succeeded on the saved deck. Phone touch remains unverified. Physical camera import remains open.

### 18s browser verification

- Chrome at 390 × 844 verified the exact product and finish URLs for Chainer MH2 #419 foil and etched and uncommon Sol Ring FIC #359 normal and foil. Sol Ring foil displayed Price unavailable while retaining its exact retailer URL. Retailer destinations were verified from their rendered URLs.
- Top-level Chrome selected a synthetic backup through Settings, restored its 100-card list as a private copy, and reopened the copy after reload. A second synthetic backup restored Gandalf LTR #442 foil. After reload, Decklist’s printing picker selected #442 and Foil and linked to TCGplayer product 498445 with the Foil filter. Full metadata migration and cross-device sync remain open. The iframe download flow was previously inconclusive.

- Chrome at 390 × 844 loaded all Card Previews images after scrolling (142 before reload and 146 after), all 9 Commander Precon images, and all 11 Secret Lair images. No broken images were observed among rendered cards. Physical-device and installed restart acceptance remain open.

### Effective lands checkpoint · `codex/effective-land-playtest`

- Playtest draw odds and the deck land breakdown now share the spell-front, modal land-back classification. Transforming back faces stay out of opening land odds. Land-front modal cards count once as lands.
- Scripted checks passed for 36 lands plus two land-face MDFCs, a land-to-land modal card, a transform back, legacy flagged records, and nonpositive quantities. The corrected app shell and worker use 18s.
- Chrome at 390 × 844 verified Overview shows 36 lands + 2 MDFCs = 38 and excludes Ojer Taq and Thousand Moons Smithy. Playtest showed 38, 36, and 38 land options as the MDFC switch was toggled off and back on. The browser check caught and verified the fix for a runtime error entering Playtest. GitHub Pages still serves 18i.

### Card workspace checkpoint · `codex/card-workspace-consistency`

- Upgrades opens catalog and exact-name synergy results in the same deck card viewer and uses loaded synergy candidates as its swipe context. Old asynchronous lookups cannot open after a newer request or route change. Standalone Card Details and Price Check now start from their own printing and art even when a previously opened deck has a saved alternate printing.
- Scripted checks passed for standalone printing isolation, selected finish, lookup ordering, and the ordered card viewer context. Shell and worker use 18q. Browser acceptance remains open for swipe, scroll restoration, and parity across Cards, Decklist, Upgrades, New in Magic, and scanner.
- Draft stack: #27 synergy catalog, #28 featured swaps, #29 browser backup restore, #30 exact prices, #31 camera deck import, #32 token variants, #33 known infinite guard, then this branch. No later shell has been released to GitHub Pages. The next acceptance priority is a phone-width branch preview of the combined work, followed by physical iPhone Safari, installed iPhone PWA, and Android Chrome. Account and cross-device checks require the separate backend and test sessions.

- Combined 18q verified in managed Chrome at 390 × 844. Fresh Gandalf analysis returned 85.9, Upgrades expanded to 21 ranked candidates with tested cuts, and the viewer opened Smothering Tithe, advanced to Bennie Bracks, and reopened Eldrazi Monument after closing. Settings exposed the backup controls and selected the $5 budget. The download event timed out and the file chooser run was interrupted, so browser backup round-trip remains open. Physical device and backend checks remain open.

### Known infinite combo checkpoint · `codex/known-infinite-upgrade-guard`

- The default no-infinite setting blocks newly completed combinations in engine recommendations, existing recommendation displays, and batch previews and application. The check uses the resulting main deck, so a cut can remove a required piece. Previously present combinations remain flagged without preventing unrelated swaps.
- Four Commander Spellbook entries are bundled with source URLs in `data5.js`. Analysis checks them locally. The catalog is limited and keeps the full-combo-check disclosure. Score and bracket calibration remain separate work.
- Scripted checks cover two and three card combinations, post-cut membership, sideboard exclusion, pre-existing combinations, cross-swap completion, and the opt-out. Prior price, token, camera import, and restore fixtures also passed. Shell and worker use 18p.
- Next verify the preference on a phone-width branch preview, including opening old recommendations, toggling the setting, running a fresh manual analysis, and previewing a batch. Full combo data coverage remains open.

### Token coverage checkpoint · `codex/token-variant-coverage`

- Token art matching now checks name, type, power/toughness, colors, and normalized rules text. Ordinary and decayed Zombies remain separate even though they share a name and type. Oracle fallback also handles compound predefined-token instructions and Academy Manufactor’s replacement effect.
- Checked Scryfall token records for Ghoulcaller Gisa, Jadar, Gisa the Hellraiser, Academy Manufactor, and Ocelot Pride. Validated matching art, decayed and ordinary Zombie separation, the blue-black Zombie Rogue, artifact-token deduplication, and the Ocelot token-copy row. Checked a trigger that mentions Treasure but creates only a Soldier. The shell and worker use 18o.
- Full-deck and phone-width acceptance remain open. Check token rows across all owner decks and precons, then audit named, double-faced, and mechanic-defined tokens whose text does not literally say create.

### Camera deck import checkpoint · `codex/camera-deck-import`

- Import Deck now opens a camera mode that pauses on a recognized name. Confirm the match, add it to the deck or command zone, or skip it. A repeated card asks for explicit duplicate confirmation. Unresolved names can be entered in the deck text before preview. The existing import preview and legality checks still gate saving.
- Scripted interaction checks passed for ambiguous and low-confidence matches, duplicate confirmation, choosing a commander, rescanning, skipping, preserving existing sideboard sections, and clearing a stale preview. Shell and service worker versions use 18n.
- Physical camera recognition, camera permission recovery, phone-width layout, and a full scan-to-saved-deck test remain open. Start with two similar names and a duplicate basic land, then finish and check the usual preview and legality flow.

### Exact price checkpoint · `codex/exact-printing-prices`

- Price Check and the printing picker now share a finish-specific price parser. Missing or invalid values show Price unavailable. Retailer links require an exact TCGplayer product path. Japanese listings retain their product without an English filter, and etched variants use the dedicated etched product ID.
- Fixture checks used current Scryfall printing records for Gandalf LTR #442 foil, Sol Ring FIC #359 normal and unpriced foil, Lightning Bolt STA #105 etched, Chainer MH2 #419 etched, and Arcane Signet SLZ #94 nonfoil. The correct product IDs, finish filters, language behavior, and absent-price result passed. Exact affiliate redirects resolve to the same product. Non-product and foreign-host links are discarded.
- The 18m shell and worker versions match. Retailer page and mobile browser acceptance remain open. On a branch preview, exercise Price Check, exact release entry, and the deck printing picker, then confirm the retailer opens the intended product.

### Browser backup checkpoint · `codex/browser-backup-restore`

- Settings now accepts a version 1 EverCraft backup and restores one selected deck as a new private copy, with its commanders, quantities, and exact saved printings. Existing decks are preserved. Missing card records and saved printings are resolved by Scryfall ID. Restore stages the changes and rolls back the in-memory update if browser storage fails.
- Scripted checks passed for backup format and quantity validation, unsafe map keys, printing identity and finish, storage failure rollback, and a successful copy. The app shell and service worker both use 18l. Phone-width browser verification is pending. Exercise Settings → Download saved data → Restore a deck copy and compare the restored printing after reload.
- Full migration remains open for notes, analysis history, covers, pinned order, profile, preferences, and price history. Real Google sign-in and cross-device sync still require the authoritative backend. No cross-device or physical-device checklist items were closed.

### Featured swap checkpoint · `codex/featured-swap-quality`

- Based on the synergy work in PR #27. The cut shortlist now preserves team protection and token-entry payoffs unless the add fills the same function. This applies before the analyzer evaluates its shortlist, so functional replacements can still compete.
- All six complete engine fixtures passed score, bracket, role-count, and structural checks. Gandalf no longer proposes cutting Galadriel’s Dismissal or Belladonna Took for generic draw. Its replacement suggestions now include cuts to Deafening Silence and Archon of Emeria, which still need review against the owner’s chosen stax package. The other five fixtures retained their featured pairs. Protecting plan-specific roles outside these two patterns and calibrating tradeoffs remain open.
- Branch cache tags advance together to 18k. Phone-width Chrome and physical device checks remain open. Next test exact detail and fresh analysis, then continue recommendation constraints and local backup recovery.

### Synergy catalog checkpoint · `codex/synergy-catalog-coverage`

- Based on `main` at `64f9110`. Open PRs #1 and #14 cover earlier mobile polish and the Preview row label. This work targets the first item under Resume here.
- Fresh manual analysis tests eligible cards from the prototype’s bundled Oracle catalog in a second recommendation pass. Synergy rows show the tested cut alongside the card’s rules text. Existing saved analyses can still render their original rows and gain the new candidates on rerun.
- Fixture comparisons used all 100 cards for each bundled deck and the full MTGJSON lists for three public precons. Candidate counts grew from 11 to 13 for Gandalf, 13 to 20 for Kaalia, 13 to 15 for Gisa, 16 to 23 for Heavenly Inferno, 10 to 18 for Sworn to Darkness, and 17 to 27 for Limit Break. Checks passed for duplicate names, color identity and Commander legality of new additions, and valid tested cuts. Scores, brackets, role counts and featured swaps matched the baseline in all six fixtures.
- Deployed 18i baseline opened Gandalf’s 11-row synergy list and card detail in Chrome at 1363 × 936. The branch pairs the 18j shell with the 18j worker and a new engine URL. Branch browser verification is pending because the cloud browser could not reach the local server. GitHub Pages still serves 18i. Physical iPhone and Android checks remain open.
- Next, run a fresh analysis in a phone-width branch preview, reopen the synergy list and check multiple exact-name details, including candidates outside the current art catalog. Then review featured swap quality and commander-specific interactions. In the fixture audit, Gandalf’s featured swaps proposed cutting protection and a token payoff, and Limit Break’s proposed cuts included an Equipment payoff. Full combo coverage and recommendation calibration remain open.


- Prototype code release is 5.0.mobilepolish18i, verified on GitHub Pages. Re-run a saved deck analysis to build Synergy candidates. Validate catalog breadth, exact card detail, and recommendation quality across owner decks and public precons.
- For physical-device checks, use iPhone Safari, installed iPhone PWA, and Android Chrome. Test camera with a real card, a similar-name card, permission denial, denial recovery, photo selection, network interruption and reopening the app. Then exercise card gestures, release scrolling and cache retention.
- Server-side work depends on access to the authoritative deployment source and a test backend. Start with Google sign-in and import of existing browser data without overwriting existing decks. Verify with two separate user sessions before marking cross-device sync, Friends, Pods, sharing, DMs or notifications complete. The GitHub Pages prototype currently uses browser-local state.

- Chrome verified 11 ranked Gandalf candidates and the Smothering Tithe card detail. On opening the list, missing catalog entries now fetch art together. Any still-unresolved row can open exact-name detail directly.

- Commander validation rejects multiple copies assigned to a commander slot. Name-based commander inference no longer mutates imported lines. Checked a legal deck, explicit excess copies, and repeat validation of an inferred commander.

- Live check found all 11 Gandalf candidate images after catalog resolution. The list now remembers whether it is expanded when background score updates rerender Upgrades.

- 18h closes the camera session on route changes and retains the card’s Scryfall ID in saved scanner records. Verified live in Chrome: Back dismissed the camera overlay and released the page scroll lock. Real camera hardware remains unverified.

- 18i keeps the Upgrades budget filter and Settings preference in sync and persists the setting across reloads.

- Live Chrome verified setting a $5 upgrade budget, reload persistence, use by Upgrades, and clearing the filter back to Any in Settings. Prototype validator fixtures passed for Partner, Background, invalid pairing, ineligible commander, and bounded copies.

### Analysis and Upgrades milestone · featured swaps

- Featured cuts now require the replacement to preserve detected team protection, token-entry payoffs and multiplication, specific stax functions, Equipment payoffs, and plan-critical sacrifice/haste support where applicable. Alternative cuts get their own score, floor, and role evidence. Existing legality, protected cuts, and known-infinite checks remain in the flow.
- Next in this batch: decouple Browse Synergy from the swap shortlist, then rerun the shared fixture audit.

### Analysis and Upgrades milestone · Browse Synergy

- Browse Synergy now ranks legal, Oracle-backed cards by matching plan roles and role gaps independently of whether a safe cut was found. Each entry states why it fits and includes rules evidence. It respects the known-combo default. Next in this batch: calibrate score and floor on the same eleven fixtures and compare draft scoring on a consistent plan.

### Analysis and Upgrades milestone · score calibration

- Captured the same card data for three saved decks and eight MTGJSON precons at the previous engine checkpoint. All eleven retain the same score, detected plan, and rules-based floor with unchanged lists. Repeat analysis and reversed card order pass. A confirmed plan is passed explicitly to the engine; draft comparisons use that plan or hold the baseline detected plan fixed and show score-component movement.
- Featured swaps now report the same score calculation used by draft preview. The fixture audit checks the tested single swaps for movement within six points. The floor reflects checked Game Changers, land denial and extra turns; it cannot assign play intent. The bundled known-combo subset gates suggestions and application, but the full Commander Spellbook graph and early-combo classification remain unverified.
- Next in this batch: exercise fresh analysis, explanations, filters, preview, apply, and undo at phone width.


### Analysis and Upgrades milestone · final acceptance

- At 390 × 844, Gandalf returned 85.9 / floor 4. Its old Deafening Silence and Archon cuts are gone. The remaining Kindred Judgment → Smothering Tithe swap explicitly trades a wipe for ramp and tokens. The $5 budget hid the swap, Any restored it, and changing Focus filtered it. Browse Synergy showed ten independently justified suggestions after excluding weak and mismatched results.
- In the fixture audit, Kaalia retained team protection in the Galadriel’s Dismissal → Flawless Maneuver suggestion and Gisa retained sacrifice outlets. Limit Break’s Equipment payoff guard rejects replacements that fail to cover the Equipment role. The prior Cloud’s Limit Break cut is separately identified as a conditional creature sweep, with that tradeoff disclosed.
- Gandalf and Gisa both completed Preview → Apply to draft → Undo in phone-width Chrome. Undo cleared Save changes. Gisa’s Interaction Focus now includes the engine-verified removal gain. The final Gisa rerun showed 81.3 / floor 3 and scored the preview on Zombie sacrifice, including Plan +1.0 and Interaction +0.9. Fresh Kaalia analysis showed 75.3 / floor 4 and five unfiltered swaps in the browser.
- Regression command: `node --test tests/*.test.cjs`. The eleven immutable 100-card fixtures use the owner Oracle snapshots and MTGJSON precon lists. Their before/after scores and floors match. No full-combo coverage, production calibration, or physical-device acceptance is claimed.
- PR #35 stays draft. The paid runner stays idle. Next unblocked milestone: expand and verify the known-combo dataset, with separate coverage for prevention, existing combos, and the limits of bracket-floor evidence.

### Remaining prototype backlog · combo checkpoint 19u

- Expanded the fixed December 2, 2026 Commander Spellbook snapshot from four to eight reviewed variants. Added Spike Feeder / Heliod, Kitchen Finks / Viscera Seer / Heliod, Prossh / Food Chain, and Dramatic Reversal / Isochron Scepter. The embedded snapshot preserves source URLs and response hashes, Oracle IDs, quantities, commander requirements, zones, and prerequisites. Reproduce it with `python scripts/refresh-combo-snapshot.py --date 2026-12-02`. Review any source drift before updating the snapshot.
- Featured swaps, Browse Synergy, Preview and Apply use the same match/delta logic. A complete set of listed pieces is conservatively filtered by default, even when game-state conditions cannot be verified. An existing match does not block an unrelated swap. The opt-out preserves source evidence. The analysis lists the checked count and date, describes prerequisites, and makes no bracket claims from them.
- Matcher tests passed on one and multiple swaps, existing and incomplete matches, wrong Oracle identity and commander, sideboard exclusion, and opt-out. The previous 20 tests also passed. Next: legality and token-art fixtures.

### Remaining prototype backlog · legality and token checkpoint 19w

- Real Scryfall fixtures cover Friends forever, two named Partner pairs (including planeswalkers), two Doctor’s companion pairs, reversed order, incompatible pairs, Nazgûl’s ninth copy, Seven Dwarves’ seventh copy across rows, and named unlimited exceptions. Copy limits now require the clause to name the actual card. Friends forever selection searches both Oracle wordings.
- Exact Incubator artwork now flips to the linked Phyrexian reverse face on the same row. Phone-width Chrome initially exposed stale cached token metadata. The token cache version now rehydrates reverse art. A 390 × 844 rerun verified exact front/back URLs with the same token UUID and restoration of the front. The Role fixture verifies Ellivere produces the Virtuous face of the shared printed Role card, with no extra Monster entry.
- Nine focused legality/token tests passed. Next: owner printing cross-entry checks and the remaining browser-only paths.

### Remaining prototype backlog · mobile Chrome checkpoint 19y

- At 390 × 844, Arcane Signet SLZ #94 non-foil matched TCGplayer product 713282 in Cards and Price Check and in Decklist and New in Magic for Gandalf, Kaalia, and Gisa. Returning from release and Decklist pickers restored focus. Upgrades had no Arcane Signet entry because all three decks already contain it. The verified suggested printings were Smothering Tithe 504559, Morbid Opportunist 687440, and Cemetery Reaper 248744, each with non-foil selected and focus restored on return.
- Rules scan fallback focused Find a card and accepted the Sol Ring attachment. Import scan fallback returned to the existing decklist text field. Build the Stack added and resolved Counterspell through name search and the priority control.
- Card Previews, Commander Precons, and Secret Lair rendered without failed loaded artwork or horizontal overflow in sampled Chrome checks. Precons and Secret Lair each loaded all nine sampled images. Card Previews had 63 loaded of 192 rendered at observation, with remaining images lazy-loaded.
- A stalled analysis asset request observed during browser QA now has a bounded timeout and restores the retry state. A subsequent 19y check opened fresh analysis and Upgrades on all three decks. Printing lookups without an Oracle ID now require the full exact name. Fixtures cover wrong Oracle identity, an unavailable finish, both analysis timeout stages, malformed backup history, bad schema, unsafe keys, and invalid finishes. Prior full backup and viewer evidence remains applicable.
- Next: integrated regression, smoke, and backlog reconciliation.
