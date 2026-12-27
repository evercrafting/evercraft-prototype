# Commander Discovery community redesign — working checkpoint

Target: ordinary installed Pages route `#/cards/commanders`. Current starting main:
`ded6e772829fd30f78c4cd459980df37be6c2769` (#1051). Preserve exact art, shortlist
printing references, official catalog, pairing rules and account-owned deck
creation; no changes to Deck Edit or other routes.

## Candidate scope

- One persistent radial identity control above the result area, with canonical WUBRG ordering, mutually exclusive colorless, contains/exact selection and reset. No second active Commander color chooser in the filter sheet. The same device preference and catalog query/filter guard remain authoritative.
- General cinematic catalog fallback, diverse card-text evidence instead of auto-selected mono-white Tokens, confirmed first releases, dynamic category explorer, existing shortlist and detail-to-private-builder actions. Name/ability search sends literal provider terms and checks actual card names/text including both faces.
- Public-community query projection (`commander-intelligence/community-discovery.mjs`) accepts the **existing** #787 client's verified public feed/detail only, with explicit current admission generation. Contains is the existing broker's server filter; exact is additionally verified locally, including the empty identity. Pair configurations canonicalize by Oracle IDs; comparisons require two different 100-card public projections of the same configuration. No rank/sample is derived from loaded pages. An unavailable/revoked source is null, not a fabricated empty population. This adapter is **unmounted** and does not establish consent or authorization.
- No private deck or saved library data was uploaded, published, or included in community data; only synthetic offline tests were used. The owner's actual completed saved deck fixtures still require an authorized private account QA route.

## Release hold — one coordinated release only

**Do not mark ready or deploy this candidate yet.** There is no admitted public
community service on current main. Existing Pages #787 and mirror #197/#279 own
publication consent, transactional projection, canonical account broker and
aggregate authority. Their isolated fixtures passed; their current PR records
explicitly require verified broker mounting, privacy/moderation, legal
classification and ordinary guest/member acceptance. No parallel service,
schema, publication process, or telemetry is introduced here. The draft UI
currently displays an honest unavailable message in the Community section; that
is a checkpoint, **not** the requested completed community experience.

Integrate the existing #787 client/UI after its actual service admission:
- Parent dial/search and shared strategy/bracket preferences must feed that
  client, not a second set of filters. Resolve literal ability searches to
  public catalog Oracle IDs; use public publication IDs for detail and same
  configuration comparison. Respect server continuation even if local exact
  filtering empties a page. Use the server-authoritative current publication
  revision and actual exact-print pricing/analysis; budget and bracket are
  unknown without sufficient evidence.
- Only explicitly published complete, legally verified lists are discoverable;
  test selected-revision publication/withdrawal and ordinary public read with the
  established account QA route. No raw private list fixtures in this public repo.
  Actual complete owner decks may be validated privately without changing
  visibility. Keep analytics consent independent; no popularity until admitted.
- Existing protected browser assertions for the former default Tokens landing
  and native exact identity dropdown intentionally describe the replaced visual
  and must be reconciled with the owner's scoped redesign through existing
  native review, retaining their eligibility, filtering, shortlist, and motion
  coverage. Do not weaken or silently bypass them. New independent dial case
  is additive. Local Chromium could not launch (missing executable), and no
  WebKit executable is installed. Real mobile screenshots, 60/120Hz and
  authenticated or normal-origin verification are not claimed.

Local proof: targeted Node suites 66/66 including new identity/search/community
reader tests and existing rules, strategy, shortlist, shell pins. Exact shell
integrity regenerated; browser fixture syntax checked but no browser result.
No production or schema mutations.
