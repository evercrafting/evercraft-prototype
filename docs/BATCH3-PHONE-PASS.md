# Batch 3 phone pass

Use [the prototype release](https://evercrafting.github.io/evercraft-prototype/?qa=mobilepolish32-scan-confirm#/scan) after confirming that Pages serves `5.0.mobilepolish32-scan-confirm`. The query marks the test link. It does not pin future deployments. Record the device, OS, browser or installed app, network, and whether the test was a first open or a repeat. Run each column separately. A pass on one surface does not count for the others.

| Flow | Quick check | iPhone Safari | Installed iPhone web app | Android Chrome |
| --- | --- | --- | --- | --- |
| Artwork and card viewer | Open Decks, then Cards → Upcoming. Note whether the first visible art is already there on both screens, then switch away and back. Open an already analyzed deck, then Upgrades, Best Synergies, a card, and its enlarged art. Swipe left, right, then left again at normal zoom. Pinch, close, and reopen. Check art, exact set and finish, retailer link, and return to the same position. | First-visible art and enlarged swipes passed. Pinch and exact-printing follow-up pending. | Pending | Pending |
| Profile typing | In Edit Profile, focus Bio, type a few words, and cancel. The keyboard may resize the available space. The page should keep its scale and return to its original position. | Passed | Pending | Pending |
| Price Scanner | Open the camera and scan a card. Confirm the name, then match the set, collector number, and finish before tapping Confirm printing and view price. Time from opening the camera to the name appearing. Close and scan a second card with glare or a similar name. Record cold and repeat times separately. An uncertain read should offer choices or search. | Basic camera passed on the prior build. Confirmation and both timings pending. | Pending | Pending |
| Camera and photo import | Open Price Scanner. Deny camera once, close, then use Photo or manual search. Restore camera permission and retry with a real card. Confirm the card before opening results. Cancel a scan and confirm the camera releases and scrolling resumes. If deck import is available from the camera, use a disposable draft. | Pending | Pending | Pending |
| Rules and Stack | Attach a card from a photo or camera in Rules and submit one question. In Stack add two items, reorder with touch, cancel an in-progress drag, then resolve and check the order. | Pending | Pending | Pending |
| Install and relaunch | Check the install entry, then open from the installed icon where applicable. Relaunch and confirm existing decks are still present. | Pending | Pending | Pending |

Use existing decks read-only. Do not reset sample data, clear site storage, reinstall an existing web app, or save a test deck or profile change over real data. If a flow is unavailable, record the control or exact error. Log a failure with the step and approximate wait, plus a screenshot or short recording if convenient.


## Mobile interaction release · December 3, 2026

Open [Evercraft on the phone](https://evercrafting.github.io/evercraft-prototype/?qa=mobilepolish77-touch-polish#/list/gandalf) after checking that Pages serves `5.0.mobilepolish77-touch-polish`. Run the three short flows separately in iPhone Safari, iPhone Chrome, the installed iPhone web app, Android Chrome, and the installed Android web app.

1. Open a card, tap the art to enlarge, swipe left then right, then try a short diagonal pull. It should stay open. Pull straight down to close, change a printing, and swipe down from the printing header. The original card and scroll position should still be there.
2. Tap the bell, open and close the inbox, then open Add Cards and type a name. Check that the keyboard, controls and toolbar remain usable when the browser bars resize.
3. From an existing Home Screen installation, open once online, then cold-open offline. Confirm the cached deck is readable and reconnect with Try again. Use a disposable draft for any real camera test. Repeat with Reduce Motion where available.

Chromium at iPhone and Pixel dimensions and WebKit at iPhone dimensions covered the browser smoke test. The offline relaunch was a persistent browser rehearsal. Record native capture, platform animations, scroll momentum and installed-app behavior only after a physical-device check.
