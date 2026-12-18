# Legacy design source ratchet
Current EverCraft frontend changes should use the existing shared action, field,
glass material, sheet, focus, status, disabled, and selected treatments. Avoid
creating new legacy action aliases or neutral white/blue-gray button overrides.
Keep intentional provider branding, colors for states, contrast, artwork, QR
fidelity, and native accessibility. Design changes still need computed style
and interaction QA on the actual route, including hidden and protected states.

`node --test tests/legacy-design-ratchet.test.cjs` checks current first-party
frontend source, inline HTML or JS template styles, common literal class hooks,
and stylesheet rules. The existing release gate already runs the suite through
normal unit-test discovery. No additional permissions, workflow, or package are
required. The guard intentionally excludes vendored code and the archived,
superseded/noindex prototype snapshots v2/v3/v4; current Pages aliases, app,
installed Social, account provider styles, and standalone helper pages remain
in scan scope. It does not claim to parse every runtime-generated selector or
infer visually computed style.

The checked-in `tests/legacy-design-allowances.json` is a counted record for
patterns present now, not an endorsement of legacy use. A migration may delete
or decrement corresponding keys only; do not regenerate the ledger to accept a
new legacy pattern. An approved design-system exception should be narrowly
scoped to the audited selector and route and noted in the release review, not
implemented by excluding a path or disabling the check. A difference is reported
at exact file, selector or render hook plus count. To inspect the candidate
without changing it, run `node scripts/legacy-design-inventory.cjs`.
