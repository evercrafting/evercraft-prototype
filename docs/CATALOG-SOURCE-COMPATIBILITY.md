# Catalog and official product compatibility

The existing daily production monitor performs independent, bounded read-only checks of Card Directory, Commander Discovery, Upcoming Expansions, Commander precons and Secret Lair. It uses the existing monitor token only on GitHub issue/read APIs. No added schedule, provider, account access, publishing token, data writes or client changes.

- Check exact published card-data and product-data refs, the release and daily bulk revision freshness, product schema/identities, and recent successful scheduled publisher histories.
- Probe Scryfall's named lookup, legal Commander search, and Oracle/Default Cards bulk metadata. A replacement bulk download URI on the existing trusted host is normal; a malformed or stale contract, incompatible host/redirect or advertised Deprecation/Sunset header is a finding.
- Use the existing official publisher parsers on the Coming Soon catalog and one already verified official article for precons and Secret Lair, independently. No new product crawl or artwork downloads. A successful product publisher alone is not proof every product source still parses.
- Route changed findings into at most one durable issue. Recovery updates that issue without closing it; identical findings create no repeated comment. Missing evidence is not a healthy status. The rehearsal skips real provider checks.

## Automatic recovery and bounds

The existing half-hour publishers remain authoritative. Card-data exact printing recovery, paginated search retries, versioned bulk download URLs, and the prior validated snapshot are unchanged. The existing official-products parser retains prior verified product data and attribution retries. Existing Commander artwork and rules publishers are untouched. Unknown endpoint, schema or semantic changes must not be guessed, accepted or published without a verified adapter and the standard protected release. This monitor detects observed endpoint/contract failures and HTTP deprecation headers; it is not an exhaustive changelog crawler and cannot promise compatibility with arbitrary future API changes. Unchanged product content is not by itself stale.

Test with `python3 tests/catalog-intake.test.py` (no network or writes). The existing production monitor runs the tests before the read-only probes and issue intake. Keep the normal protected release and current source permissions.

### Missed schedule recovery

The existing protected release sweep now also checks the last successful exact public card and product receipts. A verified receipt less than 35 minutes old requires no action. If overdue, the sweep checks the already-existing publisher's run history, suppresses recovery while that publisher is running or attempted within ten minutes, and rereads its data-branch revision before requesting the same main-only publisher. The card catch-up input retains the ordinary incremental release publisher instead of forcing a full manual audit. Both normal and catch-up card runs recover a daily bulk catalog more than 26 hours old without broadening the existing scheduled-only artwork publication admission. The ordinary half-hour and daily schedules, their concurrency locks, publication identity and manual dispatch remain unchanged. A recovery error is recorded independently and cannot block the release sweep. No new workflow, provider, token or write grant is introduced. This reduces missed-run latency when the existing sweep is active; a complete GitHub Actions or provider outage still cannot promise a hard wall-clock delivery SLA.
