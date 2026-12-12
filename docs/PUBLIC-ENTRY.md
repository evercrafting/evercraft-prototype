# EverCraft public entry

The first domain release is a static front door. The current app, authentication, deck links, service worker, local storage and installed shortcuts stay on their original origin. The site has no account API, automatic redirect, provider callbacks, manifest or service worker. A deliberate click opens the original app. The terms link points to the maintained legal document. Keep the existing QR and share targets until the recipient checks below pass.

## Review package

The prebuilt `_review/EverCraft-Public-Entry.zip` contains only the generated site and response headers. SHA-256 `823d43d856655322e34ec793abaa80ec5f4ab914f2bb30901c701197021e5719`. Use a separate static project for this archive. The installed reader code is excluded and needs its own review. Keep the existing host and sender URLs while domain activation is pending. The screenshot is the live #384 sign-in at iPhone 13 Chromium dimensions.

## Rehearsal

From a clean checkout with Playwright and Chromium available, build to a fresh directory outside the repository. The test intercepts all requests and exercises the generated site under its intended HTTPS origin. It applies the generated headers and requires no real account.

```sh
parent=$(mktemp -d)
node scripts/build-public-entry.mjs "$parent/site"
EVERCRAFT_QA_CHROMIUM="$(command -v chromium)" node tests/public-entry.browser.cjs "$parent/site"
```

## Release order

1. The DNS operator verifies zone ownership and records, including mail and verification records. Retain the prior record set and deployment. Use only an authorized existing no-cost static hosting route with TLS and support for the supplied headers. Publish only the generated directory. Never set the installed GitHub Pages custom domain or upload the full checkout.
2. On isolated HTTPS verify root, /join/, /invite/, /privacy/, /terms/, preview image, fonts and the custom 404. Reject unknown paths including /sw.js and callback paths. Verify no cookies, no referrer, no third-party subresources, working headers and no redirect for existing installations. Check the certificate and domain binding before activating public links. Keep www separate until tested.
3. Validate old and new links together. The new receiver accepts only a single uppercase 12-digit hexadecimal friend code in the fragment. Verify with synthetic codes that the original app opens the expected confirmation, sends no request automatically and still requires sign-in for Social. Keep legacy links including hosted friend codes. Before issuing branded QR codes, release an exact branded URL parser for installed clients with negative cases for alternate origins, paths, queries, duplicate parameters, credentials and ports. Verify offline QR round trips. Only then switch outbound links, native sharing and previews. Never rewrite local deck tokens as public shares.
4. Keep provider settings unchanged for this release. Full app relocation requires separate dual-origin recovery, physical device, provider, revocation and account-isolation acceptance. Never pass cookies, refresh tokens, OAuth parameters or device keys through this site.
5. If verification fails, retain the original app and outbound targets. Restore the previous static artifact or remove only the new binding if no prior site exists and no new links have been issued. Once links exist retain a working compatibility page. Never clear site data to roll back.
