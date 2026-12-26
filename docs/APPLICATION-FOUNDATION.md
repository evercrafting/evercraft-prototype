# EverCraft application foundation

One verified identity, one account lifecycle, one set of protected release checks. Extend existing modules instead of making competing services.

## Feature contract

- Public catalog and discovery data may use public read-only catalog ports. Do not attach a second authentication system.
- Account-owned durable content uses the installed verified account scope and a feature-specific typed reader, writer and codec; reusable canonical outbox, revision/receipt validation, migration/recovery contracts where applicable. Server ownership and policy remain authoritative. Never write to guest storage as a fallback.
- Device-only UI/cache uses scoped local state with explicit device-only semantics, not a pretend cloud receipt. Guest content is separate and may enter an account only through existing explicit consent and recovery controllers.
- Register account lifecycle adapters with `createAccountSyncLifecycle().registerFeature({id, mode, enabled, create})`. Each adapter owns `wake()` and `dispose()`; its context has the existing verified scope, capture and assertCurrent. Network and storage mutations must fence before and after asynchronous boundaries, while the runtime coalesces redundant foreground/reconnect wakes and discards stale result summaries. Disabled features do not initialize.
- Deck library, recommendation preferences and profile use this runtime today. Collections retains its independently proven installed controller; integrate its lifecycle in a separately tested change, not by replacing its live reader, scope or inventory writer. No migrations are implied by registration.
- New feature UI must preserve existing navigation, recovery and ordinary signed-out behavior. Route permissions must be narrow and based on the feature's mounted document and verified scope. Use the existing bootstrap, not alternate guest/local persistence or new credential enrollment.

## Low-friction delivery

1. Work in independent branches. Keep domain changes in domain modules and generated shell updates mechanical. Do not put a frequently edited shared HANDOFF.md in every PR; document the work in the existing assignment and stable feature documentation. Reserve shared source areas for real integrations; resolve actual overlapping changes rather than picking one side.
2. Run local contract tests, then the existing protected exact-candidate checks and digital mobile acceptance. Never disable regression, security, account isolation or rollback safeguards.
3. On merge, verify the exact deployed shell/assets and use reserved enrolled QA identities for approved account-dependent production checks; no secrets in issues, logs or chat. User physical-device acceptance follows digital evidence.
4. Record failures with the exact failing check, owner, corrective action and evidence. Fix and retry automatically when safe; ask for decisions promptly only when truly required. A PR or release submission is not live completion.
5. Existing Release Desk controls remain authoritative. Independent features need not pause for unrelated work.

The runtime is not an authorization boundary, a new database, a universal schema, or a promise that every legacy surface has been migrated. Existing domain-specific CAS, RLS, outbox, consent, and recovery tests remain required. The public account-library switch remains protected by complete integrated acceptance.
