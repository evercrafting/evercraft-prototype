# Motion and regression acceptance (#901)

Do not classify a timing diagnostic as a pass when its control is invalid.
The existing protected mobile browser suite measures the seven core scroll
routes with real native wheel motion, plus the existing touch/edge-back,
sheet and card-viewer behavior checks. The shared viewer transition suite
also protects intermediate geometry, opacity, image identity, interrupted
animations, duplicate overlays and exact return position.

## Frame budget

The foreground idle control and two moving native scroll controls must
establish a credible cadence independently of the app. A measurement with
an invalid control is **uncalibrated**, never green. All app samples must
move, be visible and contain at least 20 valid intervals. The p95 bound is
1.25 times the control median; max is 2.25 times that median; no interval
over 50 ms is acceptable. Example targets, not device measurements:

| Refresh rate | Ideal interval | p95 budget | Max budget |
| --- | ---: | ---: | ---: |
| 60 Hz | 16.67 ms | 20.83 ms | 37.50 ms |
| 90 Hz | 11.11 ms | 13.89 ms | 25.00 ms |
| 120 Hz | 8.33 ms | 10.42 ms | 18.75 ms |

Chromium is strict in the ordinary protected lane. WebKit remains an
explicit diagnostic in independent headless and Linux virtual-display runs
until a stable headed calibration demonstrates that
the app can meet the budget; do not declare WebKit green or lower the
threshold to make it pass. Preserve the raw measured misses.

A browser rAF sample measures scheduling opportunities, not scanout.
Physical verification requires installed iOS ProMotion and Android
high-refresh hardware, actual measured refresh cadence, real touch scroll,
card open/zoom/close, edge/swipe interruptions and cold launch/resume;
record the exact build, device, active refresh mode, samples and verdict.
A simulator, emulated device profile or screen recording alone is not
physical 120 Hz proof. A reduced-motion configuration must remain functional.

## Regression retention

The trusted release classifier requires the existing exact-run native
owner review for removals/renames of tests or fixtures and edits to
critical motion, visual, gesture and release-browser test contracts.
Ordinary source changes and new tests do not need a new approval lane.
Never remove tests to obtain a pass. Intentional test retirement or
rollback of a test-adding commit remains possible via existing sensitive
release review; do not create a second recovery system.
