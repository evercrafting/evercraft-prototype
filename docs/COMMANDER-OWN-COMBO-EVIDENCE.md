# EverCraft independent Commander combo evidence

This is an additive public Commander Intelligence proof family, not a clone of or ingest from a combo database. It reuses the already validated Scryfall-derived Oracle catalog, the existing official rules receipt and the existing authoritative card-legality callback. No extra HTTP requests, schedule, provider, private decks, or paid service. The reviewed legacy deck combo snapshot and its matching/recommendation behavior are not modified by this work. The new public proof parts use the same Oracle identity, quantity, commander flag, required zone and state shape; the existing saved-list matcher remains responsible for checking actual deck-list membership if a consumer later admits these proofs.

## Reviewed family

- Kinnan-style exact additional mana for tapping a nonland permanent: identify an ordinary colorless artifact whose entire rules text proves fixed colorless tap production and generic-cost self-untap. A positive difference after the additional mana and actual untap cost is required. Zero-net mana (e.g. Kinnan with Grim Monolith) is not a mana loop proof.
- Zirda-style exact discount to non-mana activated abilities: compute the self-untap cost after reducing by two, subject to minimum one. Mana abilities are not discounted.
- Exact current mana commander plus a reviewed blue Aura with a repeatable untap ability: the commander can tap for the required blue mana and a surplus blue or green mana; the Aura must be attached. Summoning sickness/haste, untapped state, legal colors/roles and the Arixmethes slumber-counter constraint are explicit.
- The actual reviewed Oracle identities/text are allowlisted for the four commanders and two Auras; ordinary artifact rules must be a constrained complete self-untap signature. An additional condition, changed text, multiple faces, another zone, timing restriction, nonpositive mana, duplicate Oracle identity, unknown legality, preview, or stale/revoked source cannot silently create a proof.

These are **conditional arbitrarily-large-mana setups**; no claim that a deck has these pieces in play, can assemble the setup, can defeat interaction, or can win. No exhaustive combo or cEDH ranking, bracket, budget or strategic score.

## Source and validation

The test fixture consists only of the relevant public card facts from the existing EverCraft card-data catalog revision `20261225100203`, verified against the six published shard blob hashes. A read-only full-catalog rehearsal against 31,609 distinct Oracle records and the existing card callbacks produced seven distinct narrow-family setups: Kinnan/Basalt; Zirda/Basalt and Grim; Zaxara/Freed and Pemmin; and Arixmethes/Freed and Pemmin. This is a rehearsal with a fixed receipt clock and no live sealed policy runtime, not a live eligibility certificate or a measurement of popularity. Current authorized runtime receipt and the actual existing policy callback must still admit the cards. Each source is stamped independently; no universal commander bracket.

`node --test tests/commander-own-combo.test.mjs` verifies exact source facts and arithmetic, duplicate/preview/illegal/off-color cards, changed text, stale/revoked or missing sources, guarded revision changes, bounded candidates and delegation through the existing route reader. The protected release and mobile tests must also pass before deployment. Expanded Commander Spellbook/competitive or population analytics remain disabled pending authorization; this work neither fetches nor expands the existing third-party combo snapshot.

## Consumer behavior

`model.ownComboCandidates(oracleId,{isCurrent,clock})` uses the trusted source generation guard; the existing route-demand category adapter automatically binds its own generation guard. No standalone provider query, UI rewrite, or extra scheduler. For out-of-scope commanders or source/policy unavailability, return a null result with the reason rather than display a false zero; even a current list covers only the named narrow family. Show the prerequisites and mana arithmetic, not a universal bracket or unqualified combo count. Preserve original source attribution and timestamps. Do not use public candidates as saved-deck matches without the existing list checker and legal deck context.
