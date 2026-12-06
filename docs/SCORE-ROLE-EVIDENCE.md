# Card-role evidence candidate (not connected)
 
This work is separate from the coarse aggregate pilot. The runtime draft samples one public Oracle card ID and one known role from a complete, manual analysis. No deck, deck fingerprint, commander, list of card IDs, name, exact score, account, free text, or local privacy budget may leave the device. A repeat run does not lift the weekly device budget. Respect browser Global Privacy Control and fail closed when budgeting storage is unavailable. Do not add an extra button.

Before enabling: verify the production privacy notice includes this separate sample; suppress sparse cohorts; aggregate at ingestion; do not retain request payload logs; use bounded quotas; and keep the endpoint/config disabled until verified. If deployment logging keeps enough information to link evidence to a person or deck, do not enable until that is fixed.

The review function finds commonly co-occurring role assignments across different analyses. These are model observations, not game outcomes and not a causal card-score delta. Verify with independent public or synthetic lists across different commander families. Use a counterfactual one-card substitution to measure score changes when needed; compare against known roles and role interactions. Potential fixes should never self-deploy because a count rises.

Run `node --test tests/score-role-evidence.test.mjs`. No DB, collection, scoring weights, or production app changed by this candidate.
