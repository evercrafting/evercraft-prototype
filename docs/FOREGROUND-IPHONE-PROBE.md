# Standalone iPhone foreground comparison (diagnostic only)

This is a temporary, opt-in experiment for the installed iPhone foreground report, **not a rendering fix or a new default appearance**. It is based on Pages `f248c0f747b39dcb99670ab1561e7e9c38566dc8`. Virtual WebKit/Chromium cannot determine what a particular installed iPhone received or how native iOS composites it.

## Same-session handset comparison

1. If the original issue is still visible before updating to this candidate, keep one native screenshot of the old Home Screen build, on Home and scrolled enough for the header glass to be active. Its build identity is not assumed from the public deployment. Do not clear site data or reinstall.
2. Open the same installed EverCraft icon on the verified candidate. Stay on Home, scroll a little, and tap the **EverCraft wordmark six times within five seconds**. The local comparison panel appears. Open **Build and rendering details** once; record the DPR, HTML, executing JS and CSS tags/marker, and the controlling worker result. **Uncontrolled** means the document has no worker controller, not that its data should be cleared. If the worker is updating, sample again after the normal install settles.
3. Choose **A**, **B**, **C**, then **D**. Keep the same background, scroll position, orientation, zoom, lighting and device. Capture the native screenshot each time after the interface settles. The mode label can remain visible near the bottom without moving the header, or choose **Hide controls** before taking the screenshot; the same taps reopen the panel. A is the unchanged production rendering *on the candidate*, not a retroactive identification of an older installed baseline.
4. Choose **Exit comparison** to restore the original style immediately; choosing A also restores it. A reload restores the ordinary experience. No diagnostic data or mode is persisted, uploaded, or copied automatically.

| Mode | The one diagnostic variable |
|---|---|
| A | No change to current production rendering, glass or foreground. |
| B | Turns off the active primary backdrop filter only, keeping its existing tint, box, opacity and order. It has no material to change when primary glass is inactive. |
| C | Moves the same inert frost node into an independently isolated sibling paint plane within the existing app stacking host. It retains the existing paint rect, stack level, tint and filter values; foreground nodes are not moved or transformed. This tests a separate paint plane without restacking the app itself. |
| D | Keeps A’s glass and temporarily removes only geometry-neutral transforms and harmless compositing hints actually found on the existing foreground nodes. It reports when no removable hints are active and preserves real positioning/in-flight gestures. |

The focused comparison uses the same scrolled primary header for all four. Shapes/data can also be inspected on contextual routes without adding a glass layer there. The comparison respects the existing overlay boundary and the system's reduced-transparency preference. Keep that setting unchanged across captures. The full build report is generated locally and contains no account labels, private avatar URLs, card/deck records, secrets, outbound HTTP requests, or cache operations. Image dimensions are safe numerical samples. Worker identity is a bounded local MessageChannel reply from the actual controller, not an assumption based on the HTML or a registration's waiting worker.

Compare matching foreground crops by geometry and edge sharpness, separately from expected background contrast. A→B tests active filtering; A→C tests plane separation at retained glass; A→D tests safe compositing hints only when D found any. A null result on this one phone does not uniquely identify the cause. Don't make the experiment a permanent appearance or a broad style override.

## Evidence before a publication decision

The normal Home entry and standalone emulation are exercised at DPR 3. Chromium's synthetic backdrop stripes retain the same low variation in A/C/D (~0.52) and are clearly unfiltered in B (~19.99), with the same material node and no changed header/foreground bounds. Virtual WPE reports the intended computed filter but does not rasterize the striped blur (all modes ~19.95 in this setup). The comparison also checks editing-free mode switches, default paint, actual known worker identity, same-size overlay foreground with the panel hidden, and same-profile upgrade/offline rollback in a disposable local library. These findings validate the experiment, not the reported physical defect.
