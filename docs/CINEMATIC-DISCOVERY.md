# Primary cinematic header and connected discovery

The normal Pages app already has approved destination artwork for Home, Library,
Cards, Commander Discovery, New Releases and Forge. The compact Card Directory
header is the common in-flow geometry: a full-width reserved artwork box,
210–360 CSS px on phone and 280–360 px on larger viewports, centered source
framing, dark gradient transition, responsive lower-left caption, no additional
safe-area or scrolling owner. Preserve the existing responsive image files,
branding, image credit/rights treatment, exact deck covers and caption motion.
Use the shared `primaryArtwork` component and `ec-cinematic-header` class for an
artwork-bearing primary destination, not a card viewer or individual deck cover.
Cinematic secondary captions above the main title use the shared EverCraft Champagne
token `--ec-cinematic-champagne` (#D8C3A0) on the existing
`data-illustrated-subtitle` role. On personalized Home, the salutation is muted
silver (#B7B7B7) and the player name is champagne; a standalone greeting stays
champagne. Preserve the existing ivory title, font, sizing, placement, contrast
gradient and independent entry motion. Future artwork-bearing destinations
reuse this semantic role when genuine secondary copy exists; never add filler
copy or recolor card metadata, ordinary section headings, icons or controls.

A native Social dialog or a Collections/Binder detail header is not an excuse
to add a duplicate app header or change sign-in, overlays or persistence.

Social's current installed hub header is independently owned and does not
contain an approved destination painting in this revision; Collections and
Digital Binders remain in the corresponding implementation lane. The respective
owners must reuse this ruler with their existing approved artwork when that
artwork-bearing route is integrated, retaining their current headers and
navigation until then. Do not invent, replace or expand artwork rights, or
force this style into chat/detail views.

The default Cards discovery view offers a bounded, recent, verified deck-fit
shelf, functional search paths by strategy, recent card selection, and direct
entry into preview, alternate printing and Commander views. Explicitly saved
category/layout/filter preferences are preserved. Search uses the existing
provider query and exact-print viewer, shows 24 results at a time and supports
manual continuation without discarding settled cards during a pending query.
Oracle-text queries are exploration paths, not evidence that each hit improves
a deck. The existing current-analysis recommendation gate remains authoritative.

Commander Discovery derives recommendations from the existing verified
eligibility, Oracle-mechanic and adopted-deck context. Color identity is a
ranking tie-breaker, not sufficient evidence of a strategy. Explicit
dismissals, current deck theme matching, direct catalog search and retained
build/create flow remain distinct. Build-around and focused mechanics do not
measure popularity, power or tournament success. Competitive intelligence
must come from the dedicated verified evidence service; this implementation
does not invent cEDH data, change official Brackets, or change EverCraft Score.

Run the existing exact-print, browser, responsive, and release suites;
`tests/discovery-experience.browser.cjs` covers the new strategy paths,
compact shared header, stable pending search, page continuation, and grid
geometry using sanitized fixtures. Inspect actual mobile and desktop captures
and verify the ordinary production origin after protected release.
