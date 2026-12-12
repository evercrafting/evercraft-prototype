# EverCraft public entry

The first domain release is a static front door. The current app, authentication, deck links, service worker, local storage and installed shortcuts stay on their original origin. The site has no account API, automatic redirect, provider callbacks, manifest or service worker. A deliberate click opens the original app. The homepage, privacy policy, Analyze notice and terms are static local pages. Keep the existing QR and share targets until the recipient checks below pass.

## Review package

The prebuilt `_review/EverCraft-Public-Entry.zip` contains only the generated site and response headers. SHA-256 `e16a99b80c9ae2f1269a8739e87c366f8dd15069172ade1d5408924431e40451`. Update the existing evercraft-entry project only. The installed reader code is excluded and needs its own review. Keep the existing host and sender URLs until live checks pass. The screenshot is the live #384 sign-in at iPhone 13 Chromium dimensions.

## Rehearsal

From a clean checkout with Playwright and Chromium available, build to a fresh directory outside the repository. The test intercepts all requests and exercises the generated site under its intended HTTPS origin. It applies the generated headers and requires no real account.

```sh
parent=$(mktemp -d)
node scripts/build-public-entry.mjs "$parent/site"
EVERCRAFT_QA_CHROMIUM="$(command -v chromium)" node tests/public-entry.browser.cjs "$parent/site"
```

## Release order

1. The DNS operator verifies zone ownership and records, including mail and verification records. Retain the prior record set and deployment. Use only an authorized existing no-cost static hosting route with TLS and support for the supplied headers. Publish only the generated directory. Never set the installed GitHub Pages custom domain or upload the full checkout.
2. On isolated HTTPS verify root, /join/, /invite/, /privacy/, /analyze/, /terms/, preview image, fonts and the custom 404. Reject unknown paths including /sw.js and callback paths. Verify no cookies, no referrer, no third-party subresources, working headers and no redirect for existing installations. Check the certificate and domain binding before activating public links. Keep www separate until tested.
3. Validate old and new links together. The new receiver accepts only a single uppercase 12-digit hexadecimal friend code in the fragment. Verify with synthetic codes that the original app opens the expected confirmation, sends no request automatically and still requires sign-in for Social. Keep legacy links including hosted friend codes. Before issuing branded QR codes, release an exact branded URL parser for installed clients with negative cases for alternate origins, paths, queries, duplicate parameters, credentials and ports. Verify offline QR round trips. Only then switch outbound links, native sharing and previews. Never rewrite local deck tokens as public shares.
4. Keep provider settings unchanged for this release. Full app relocation requires separate dual-origin recovery, physical device, provider, revocation and account-isolation acceptance. Never pass cookies, refresh tokens, OAuth parameters or device keys through this site.
5. If verification fails, retain the original app and outbound targets. Restore the previous static artifact or remove only the new binding if no prior site exists and no new links have been issued. Once links exist retain a working compatibility page. Never clear site data to roll back.

## Public site v2 review

Use the archive at 356eea0 for static publication. It is byte-identical after rebuilding the site from the sender candidate and comparing the extracted files. Check that the three Google branding pages return the new content while signed out, including with JavaScript disabled. The homepage must say “Make every card count.” Privacy must contain “Google API Services and Limited Use” and Terms must include “Availability and warranty”. A 200 from the prior placeholder alone is insufficient.

The Google flow requests email and profile. Review provider metadata, hosted profile initialization, session handling, feedback reviewer visibility, deletion handling and backup retention against the running services whenever practices change. Verify that the support contact works and reviewers have appropriate authorization for specific user data before submitting the brand. The installed draft discloses account email review at Submit. Hosted forms and historical reports need separate owner review.

## Installed candidate

The 356eea0 checkpoint supports reading branded invitations with existing senders. Use separate reviewed releases for the reader and then the sender. Keep the manual code option for older scanners. The sender uses /join/ for application sharing and /invite/ plus a fragment for friend links and QR. Local deck previews retain the original origin. For cross-device use, Export decklist lets the player review the plain text before sharing. Neither the site nor its links upload any deck. The installed identity, OAuth returns, service scope and storage keys are unchanged.

Against main 9c0021e the mobile Chromium checks cover Social, sign-out, guest sharing, simulated account return, feedback, service worker upgrade, rollback, offline relaunch and 503 recovery. The origin rehearsal used the pinned 5010513 restore fixture. This does not establish physical iOS installation migration or authorize a cutover.
