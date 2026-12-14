# Explore on the installed Pages shell

The normal top-level dock now has Home, Decks, Explore, Tools and Cards. Explore is a same-screen navigation layer, not an app route or a second dashboard. Its two current destinations are the existing New Releases and Commander Discovery. Ordinary Cards and Commander Discovery have different selected dock states. No new backend, feed, permission, data storage, third-party artwork, sound or fake badge is part of Explore. Keep Social, Inbox, Pods and other restricted surfaces independent until verified for this entry point.

## Layout and lifecycle

- The center button retains the dock’s existing 52 px height. The rendered compass is replaced by a separately focused overlay control at exactly its measured center; the original dock is inert and keeps its geometry. Every choice starts at that same point and reverses through it. The dark material is a pointer-inert background layer; labels, compass and close glyph paint independently. The motion is 260 ms and observes reduced motion/transparency.
- Explore uses the sanctioned direct-body mount and shared modal focus/inert logic. The overlay owns empty-space dismissal, outside clicks, Escape and focus restore. Underlying content is neither remounted nor moved. Deck views keep their existing contextual dock; scanner, rules/stack, settings and message overlays do not acquire the top-level dock.
- Opening pushes a same-URL transient browser history state; Back closes it and Forward can reopen it. Choosing a different destination replaces only that temporary entry, so Back returns to the original page rather than reopening Explore. Consume its one-use position bookmark on the underlying entry; don't let it override later normal navigation. A new center action can reverse a dismissal while the original Back settles; newer user intent always wins.
- All visuals are internal SVG/CSS and existing assets. Open/close intentionally makes no request. Destinations still load through their existing route workflows only when selected. No authenticated account state is changed.

## Acceptance

Use tests/explore-navigation.browser.cjs on Chromium and WebKit at 320/390/430. Exercise physical geometry of the anchor, both real destinations and selected states, keyboard focus and restored scroll, rapid/reversed cycles, reduced motion, and browser Back/Forward including ordinary navigation after an old bookmark. Preserve both existing deck overlays and the signed-in release lanes. Verify matching shell/worker and same-profile offline update/rollback with synthetic saved data. Physical-device acceptance and actual Pages publication remain independent evidence.
