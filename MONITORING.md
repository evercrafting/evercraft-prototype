# Live monitor: automatic bug detection for the live app

Goal: nobody has to find live bugs by hand. The monitor checks the live app every day, collects anonymous
errors from real users, and files each problem as a GitHub issue in this repository (public evercrafting/evercraft-prototype), routed to its owner.

| Finding | Labels | Owner |
| --- | --- | --- |
| App bug: screen broken, uncaught error, console error, failed first-party request, broken visible image, client error report | `bug`, `live-monitor` | **Dot**: triage and fix through the normal PR lanes |
| Infrastructure: DNS, TLS certificate, joinevercraft.com / front-door Worker down, www redirect, broker health failing | `infra`, `live-monitor` | **Magi** |

## What runs

**Workflow:** `.github/workflows/live-monitor.yml` ("Live monitor (production smoke + client error digest)").
Daily at 11:41 UTC (05:41 CT), plus manual dispatch. One job:

1. **Synthetic smoke and visual pass** (`scripts/live-monitor/smoke.mjs`), read-only, against production
   https://joinevercraft.com on Playwright **iPhone 14 (WebKit)** and **Pixel 7 (Chromium)** profiles:
   - infrastructure: DNS, TLS (fails under 7 days to expiry), `GET /` returns 200 from the front door, www redirect,
     `GET /sw.js`, broker `GET /account/broker/health` (configured, store, socialWriter, feedbackWriter);
   - signed-out load, then **Continue as guest** (no sign-in, no accounts);
   - each main screen: Home, Decks, Explore sheet, Cards, Commanders, Forge, Profile, Settings, New Releases,
     Decklist, Analysis, Import, Guide, Help. Checks expected content, route, blank screen, horizontal overflow,
     broken visible images;
   - uncaught page errors, console errors, HTTP >= 400 and failed requests.
   - Read-only guard: any non-GET request the page tries to send to an EverCraft origin is blocked, except
     Cloudflare's analytics beacon and the error reporter. Scryfall's read-only `POST /cards/collection` is allowed.
   - Third-party image 404s (for example Scryfall art size fallbacks) are recorded as warnings, not failures,
     unless an image is visibly broken on screen.
   - Screenshots of every screen and `report.json` are uploaded as artifact `live-monitor-<run id>` (14 days).
2. **Client error digest** (`scripts/live-monitor/digest.mjs`): reads the last 24 h of anonymous client error
   reports from the front-door Worker (`GET /__ec/client-errors/digest`). It authenticates with a GitHub Actions
   OIDC token (audience `evercraft-live-monitor`) that the Worker accepts only from this workflow on `main`
   of evercrafting/evercraft-prototype.
   No stored credential.
3. **Routing** (`scripts/live-monitor/route.mjs`): each distinct failure or error signature maps to one issue,
   found by a hidden `live-monitor-key` marker. New -> open an issue. Seen again -> update the body and comment
   (a closed issue is reopened). Each issue has the owner, repro steps, screenshot names, the run/artifact link,
   and first and last seen times. When a smoke issue's check passes again, the monitor comments "Passing again"
   and leaves it open for the owner to close.

## Client error capture

- App: `monitor/client-errors.js` in evercrafting/evercraft-prototype (Pages), proposed in PR #542. Listens for `error` and
  `unhandledrejection`. The payload is allowlisted by construction and carries no free-form text: schema version, kind
  (`error`/`unhandledrejection`), error class from a fixed list, route family from a fixed list (no path params, hash ids or
  query), bundled script path from the app origin, line and column. No messages, stacks, user ids, emails, tokens, deck data
  or message contents. Limits: 5 reports per page load, 20 per browser session, duplicates dropped. Skips automated browsers
  (`navigator.webdriver`).
- Front door: the Worker `evercraft-domain` accepts `POST https://joinevercraft.com/__ec/client-error` (HTTPS only) only from
  the app origins (joinevercraft.com, evercrafting.github.io), max 4 KB. It accepts exactly the seven allowlisted fields with
  allowed values and rejects anything else (extra fields such as `message`, free-form route or type, 400). It stores one
  small object per report in R2 bucket `evercraft-client-errors` (caps: 50 per signature per day, 3000 per day). It stores no
  IP, cookies, user agent or headers. Retention: an R2 lifecycle rule deletes reports after 14 days, and the digest also
  removes older ones.
- The front-door Worker source and its change history are kept by Magi (infrastructure). Rollback: redeploy version
  `1a18da47-2c56-4b53-a12f-b7ef65e9889a` (before the intake was added); the current version before the public-repo
  digest change was `6682cb13-496f-40b1-852c-69cd612b7026`.

## Rehearsal

Actions -> *Live monitor* -> Run workflow with **rehearsal** checked. The smoke runs against a local,
deliberately broken page inside the runner (non-production), and routing files `[rehearsal]` issues. Close them
afterwards.

## Where issues go

Issues are filed in this public repository with the workflow's own `GITHUB_TOKEN` (`issues: write`). No token or
secret is stored anywhere for the monitor. The private mirror is not used, so the monitor never spends paid
private-repo Actions minutes. Dot is pointed here from the Release Desk (evercraft-mirror #44).

## Cost

GitHub Actions in a public repository on standard GitHub-hosted runners (free), one run per day of a few minutes,
Playwright browsers cached between runs, Playwright open source, R2 free tier, Workers free tier. No new costs
and no private-repo minutes.

## Rules & Format Intelligence intake

The same daily public monitor reads one exact protected `rules-data` commit (no separate schedule, service, secret, or AI). It checks official observation freshness, unreviewed format announcements, policy source fingerprint differences, the sealed registry digest and Comprehensive Rules compatibility. Unknown, stale or unreadable evidence is not treated as a new active policy. The existing hourly rules publisher remains responsible for source observation and approved publication.

The rule-specific step maintains at most one dedicated review issue, using a stable marker and a deterministic evidence signature. An unchanged finding creates no duplicate or repeated comment. New findings update or reopen that issue; recovery is recorded without auto-closing work. The issue is routed to the Rules & Format Intelligence engineering lane, not Dot. No account information, deck data, new workflow permissions or additional schedules are used. The monitor does not make a semantic policy decision, write the generated ref, modify the registry or certify a live client. Changed policies still need the existing validated candidate and protected cross-surface compatibility path. The latest verified data is retained by the existing publisher.

The rule-intake regressions run before the intake step; an issue API failure fails that step rather than pretending an alert was sent. The ordinary daily workflow is unchanged in schedule; the rehearsal never runs rule intake.
