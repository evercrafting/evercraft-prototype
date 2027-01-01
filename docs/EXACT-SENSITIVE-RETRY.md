# Exact sensitive-release retry (existing protected lane)

This policy allows one deliberate GitHub Actions **failed-jobs** retry before
native review, only after this policy has itself passed the existing sensitive
release gate. A successful prior job is reused solely by GitHub's same-run
dependency mechanism, never from PR artifacts, an arbitrary status, another
run, a different head/base, or a local test. Every mandatory check must
actually pass. Routine release protection and the ordinary first-attempt
native-review path are unchanged.

1. Inspect the first failing mandatory job. Correct product assertions,
   missing shell/data, and other real defects on a new head; do not retry a
   known product failure. For an actually diagnosed transient runner or
   fixture failure, confirm the previous run finished unsuccessfully before
   review, current PR head and trusted main are unchanged, the existing
   protected lane is free, and no new release is active.
2. Record on that PR, **as the authorized repository owner identity** (an
   authorized worker may do this; this is a diagnostic record, not owner
   release approval), the exact marker followed by a single JSON object:
   
   ```text
   EverCraft exact retry authorization
   {"repository":"evercrafting/evercraft-prototype","pr":1234,"head":"<40-character candidate SHA>","base":"<40-character trusted main SHA>","runId":"<first gate run ID>","attempt":2,"failedJobs":[123456789],"category":"aggregate-timeout","diagnosis":"<specific root cause, actual job evidence, and why the unchanged revision merits one retry>"}
   ```
   
   Record all failed nonaggregate mandatory jobs (not the dependent mobile
   aggregate or final gate); category is runner-acquisition, aggregate-timeout,
   or diagnosed-transient. The comment must be newly posted after terminal
   failure and before the retry begins; do not edit earlier authorization.
3. Use the existing GitHub run's **Re-run failed jobs** action once. Never
   rerun an active gate or the entire workflow, do not force the queue,
   and do not dispatch this while another protected candidate is running.
   GitHub retains successful dependencies and their outputs. The trusted
   resolver must be carried, never rerun. If the API cannot establish exact
   scope, complete job history, authorization, and no earlier review, the
   retry stays blocked and requires a fresh gate. Attempt three is refused.
4. The existing read-only readiness job checks prior run/attempt identity,
   trusted workflow definitions and SHA, exact PR and current main, the
   trusted first failure receipt, the explicit diagnosis record, all actual
   job results and the empty approval history. The native environment review
   happens for the first time in attempt two, only after those checks and the
   ordinary independent checks/previous-production verification. The final
   writer independently rechecks provenance, current attempt's exact owner
   review job and the existing sole-owner/environment decision rules before
   any protected release. No previous review or approval can carry over.
5. Verify actual published production with the existing verifier, then
   record the failed-only retry result. Do not report this path as validated
   until a real eligible hosted retry proves the expected GitHub attempt
   metadata shape. Unknown or incomplete evidence rejects by design.

See GitHub's documented [failed-job rerun semantics](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs).
This is not an automatic retry scheduler or a new approval workflow. No
permission, credential, native-review setting, environment, required test,
or deployment target changes. Product and security-sensitive errors still
require exact corrected revisions and the existing protected review.

### Keep ordinary release admission serialized

A fresh ready owner-authored PR, or an ordinary candidate whose only trusted
terminal receipt is on an older main, already signals the existing release
sweep. A positively identified first-attempt direct owner dispatch for such
a candidate exits at resolution without starting any expensive mandatory jobs
or native review. Its normal completion wakes the same sweep. The owner can
also dispatch that existing **Release gate sweep** workflow rather than selecting
a newer ordinary PR directly. This preserves ascending eligible admission and
prevents manually dispatched work from overtaking the infrastructure or product
queue. Trusted sweep dispatches, owner rollback intent (still independently
verified by the final writer), drafts used for diagnostics, current-base
incident receipts, reruns, and ambiguous evidence retain the existing resolution
behavior. No new approvals, permissions, queue, pipeline, checks, or deployment
authority are introduced.
