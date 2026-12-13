# Discovery card detail and Add to Deck

Owner: Card detail workstream. Priority: Commander construction regression first, presentation second. Baseline: Pages #433 (`d24cb048`); exact Pages release and rollback still must be verified. No account/data migration, new provider, fee or backend permission.

- [x] Audit the normal Card Directory / New Releases shared detail path. Retire the inline chooser and discovery Test Next actions; do not modify Test Next storage or supported editing in Decklist, Upgrades and Playtest.
- [x] Keep authentic card art, exact printing, finish, price disclosures, original source links, zoom, preview information and the existing reminder engine.
- [x] Open one compact selector above card details, with deck search, exact commander thumbnails, matching deck names, size, color identity and existing strategy metadata where available. Keep the original card, finish, search, category, scroll anchor and focus mounted.
- [x] Reject missing identity/legality, unreleased and banned cards, off-color destinations, invalid commander configuration, duplicates/limit violations and target decks with unsaved edits. Use existing Commander rules helpers (Wizards CR 903.4, 903.5 and 702.124) and leave an existing draft’s unrelated construction issues visible.
- [x] Show the resulting deck size before allowing an intentional, compatible oversize draft. No auto-cut or change to an existing copy's printing. Legacy records remain intact.
- [x] Check exact selected print/finish, the chosen deck and the last saved library before committing. Preserve the resulting draft/complete status and provide a compact confirmation with Open Decklist and guarded Undo. A stale write or stale Undo must not replace newer saved work.
- [ ] Mobile Chromium and WebKit: actual Directory search flow and synthetic mono-white Gandalf / SLD #2915 Baron recurrence; positive exact foil, draft confirmation, duplicate search/destinations, invalid/unknown legality, reminders and Test Next scope, focus/scroll, persistent exact data, stale write and Undo.
- [ ] Regression: directly opened New Printings from Card Directory and New Releases, exact artwork/zoom/printing, deck-management quick actions, Preview reminders, no data loss. Keep normal and reduced-motion layouts usable at 320px.
- [ ] Approved Pages: exact main, matching service-worker and shell cache references, clean browser production smoke, preserve prior release for compatible installed update/rollback. Physical iPhone/Android acceptance is a separate check, not inferred from virtual browser runs.
