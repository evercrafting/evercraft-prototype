"""Replay the rules-sync publishing shell against a temporary Git remote, with no network."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import textwrap
import unittest


WORKFLOW = Path(__file__).resolve().parents[1] / ".github/workflows/rules-sync.yml"
STUB = """#!/usr/bin/env bash
set -eu
case "$1" in
  */observe-format-sources.py)
   case "$FORMAT_FAIL" in
     2) printf '%s' '{"schemaVersion":1,"failedSources":["commander"]}' > "$2";;
     3) printf '%s' '{"schemaVersion":1,"failedSources":"commander"}' > "$2";;
     *) printf '%s' '{"schemaVersion":1,"failedSources":[]}' > "$2";;
   esac
   [ "$FORMAT_FAIL" != 1 ];;
  */refresh-rules.py)
   printf '%s' 'fresh-rules' > "$2"
   [ "$CR_FAIL" != 1 ];;
  */commander-next-protected-input.py)
   if [ "$NEXT_CANDIDATE" = 1 ] || [ "$NEXT_CANDIDATE" = 2 ]; then
     printf '%s' fixture > "$2/prior-identities.json"
   fi
   [ "$NEXT_CANDIDATE" != 3 ];;
  */commander-next-anchor.py) printf "%s" fixture > "$2/successor-anchor.json";;
  */commander-next-capture.py)
   printf '%s' fixture > "$2/next-observation.json"
   printf '%s' fixture > "$2/exact-oracle-identities.json"
   [ "$NEXT_CANDIDATE" = 1 ];;
  */commander-dec14-capture.py)
   mkdir -p "$2"
   printf "%s" fixture > "$2/commander-observation.json"
   [ "$CAPTURE_FAIL" != 1 ];;
  */rules-sync-status.py)
   printf '%s' 'fresh-status' > "$3"
   [ "$STATUS_FAIL" != 1 ];;
  *) exec "$REAL_PYTHON" "$@";;
esac
"""


FRESH_FORMAT = '{"schemaVersion":1,"failedSources":[]}'
PARTIAL_FORMAT = '{"schemaVersion":1,"failedSources":["commander"]}'
OLD_RULES = json.dumps({"sha256": "a" * 64, "effective": "November 6, 2026"})
OLD_STATUS = json.dumps({"sha256": "a" * 64, "effective": "November 6, 2026",
                         "artifactSha256": hashlib.sha256(OLD_RULES.encode()).hexdigest(),
                         "checkedAt": "2026-12-17T06:12:47+00:00"})


class RulesSyncPublicationTests(unittest.TestCase):
    def exercise(self, *, cr=0, fmt=0, status=0, previous=True, corrupt=False, commander=None, event="workflow_dispatch", capture_fail=0, manifest=False, request=False, change=False, next_candidate=0):
        shell = textwrap.dedent(WORKFLOW.read_text().rsplit("        run: |\n", 1)[1].split("\n      - name:",1)[0])
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            checkout, remote, mocks, runner = [root / name for name in ("repo", "remote", "bin", "runner")]
            mocks.mkdir()
            runner.mkdir()
            stub = mocks / "python3"
            stub.write_text(STUB)
            stub.chmod(0o755)
            node = mocks / "node"
            node.write_text('#!/bin/bash\nset -eu\ncase "$1" in\n */commander-next-stage.mjs) printf "%s" fixture > "$2/registry.json"; printf "%s" fixture > "$2/candidate-receipt.json";;\n */commander-dec14-stage-candidate.mjs) printf "%s" fixture > "$2/registry.json"; printf "%s" fixture > "$2/candidate-receipt.json";;\n *) exit 1;;\nesac\n')
            node.chmod(0o755)
            subprocess.run(["git", "init", "--quiet", "--bare", remote], check=True)
            subprocess.run(["git", "init", "--quiet", "--initial-branch=main", checkout], check=True)

            def git(*args):
                return subprocess.check_output(["git", *args], cwd=checkout, stderr=subprocess.PIPE).decode().strip()

            git("config", "user.name", "Fixture")
            git("config", "user.email", "fixture@example.invalid")
            git("remote", "add", "origin", str(remote))
            old = {"rules.json": OLD_RULES, "status.json": OLD_STATUS, "format-observation.json": "old-format"}
            if corrupt:
                old["status.json"] = "{}"
            if commander is not None:
                policy = '{"versions":[{"id":"synthetic-commander"}]}'
                comp = '{"rules":[["100.1","Synthetic"]] }'
                seal = json.dumps({"schemaVersion": 1, "status": {"schemaVersion": 1,
                    "commander": {"artifactSha256": hashlib.sha256(policy.encode()).hexdigest()},
                    "comprehensive": {"artifactSha256": hashlib.sha256(comp.encode()).hexdigest()}}})
                old.update({"commander/registry.json": policy, "commander/comprehensive.json": comp,
                            "commander/seal.json": seal})
                if commander == "partial":
                    del old["commander/seal.json"]
                if commander == "corrupt":
                    old["commander/registry.json"] = "{}"
                if commander == "extra":
                    old["commander/unknown.json"] = "{}"
            for name, value in old.items():
                (checkout / name).parent.mkdir(parents=True, exist_ok=True)
                (checkout / name).write_text(value)
            (checkout / "rules5.json").write_text('{"effective":"November 6, 2026"}')
            if manifest:
                (checkout / "docs").mkdir(exist_ok=True)
                (checkout / "docs/commander-first-admission.json").write_text("{}")
            git("add", ".")
            git("commit", "--quiet", "-m", "Prior rules")
            before = git("rev-parse", "HEAD")
            if previous:
                git("push", "origin", f"{before}:refs/heads/rules-data")

            if change:
                (checkout / "docs/commander-first-admission.json").write_text('{"review":"new"}')
                git("commit", "-am", "Reviewed policy revision")
            import sys
            env = dict(os.environ, PATH=f"{mocks}{os.pathsep}{os.environ['PATH']}", RUNNER_TEMP=str(runner),
                       REAL_PYTHON=sys.executable, CR_FAIL=str(cr), FORMAT_FAIL=str(fmt), STATUS_FAIL=str(status),
                       GITHUB_EVENT_NAME=event, GITHUB_SHA=git("rev-parse","HEAD"), BEFORE_SHA=before, COMMANDER_REQUEST=str(request).lower(), GITHUB_RUN_ID="123", CAPTURE_FAIL=str(capture_fail), NEXT_CANDIDATE=str(next_candidate))
            run = subprocess.run(["bash", "-c", shell], cwd=checkout, env=env, capture_output=True, text=True)
            ref = git("ls-remote", "origin", "refs/heads/rules-data")
            after = ref.split()[0] if ref else None
            if commander == "valid" and after and after != before:
                self.assertEqual(git("rev-parse", f"{before}:commander"),
                                 git("rev-parse", f"{after}:commander"))
            candidate = runner / "commander-candidate"
            if (event == "schedule" or (event == "workflow_dispatch" and request) or (event == "push" and change)) and previous and not any((corrupt, commander, cr, fmt, status, capture_fail)):
                self.assertTrue((candidate / "candidate-receipt.json").exists(), run.stderr)
                self.assertIn("not activated", run.stdout)
            else:
                self.assertFalse(candidate.exists(), run.stderr)
            staged = runner / "commander-next-candidate"
            if next_candidate == 1 and event == "schedule" and commander == "valid" and not any((cr, fmt, status)):
                self.assertTrue((staged / "candidate-receipt.json").exists(), run.stderr)
                self.assertIn("independent exact consumer admission is still required", run.stdout)
                self.assertEqual(git("ls-tree","--name-only",after,"commander-candidate"),"commander-candidate")
                self.assertEqual(git("show",f"{after}:commander-candidate/candidate-receipt.json"),"fixture")
            else:
                self.assertFalse(staged.exists(), run.stderr)
            if after and commander is None:
                self.assertNotIn("commander", git("ls-tree", "--name-only", after).splitlines())
            actual = {name: git("show", f"{after}:{name}") for name in old} if after else None
            return run, before, after, actual

    def test_only_explicit_release_requests_attempt_admission_and_fail_closed(self):
        for event in ("push", "workflow_dispatch"):
            with self.subTest(event=event):
                run, before, after, _ = self.exercise(event=event, manifest=True, request=event=="workflow_dispatch", change=event=="push")
                self.assertNotEqual(run.returncode, 0)
                self.assertIn("Requested Commander publication was not admitted", run.stdout)
                self.assertEqual(before, after)
        for event in ("push", "workflow_dispatch", "pull_request"):
            run, _, _, _ = self.exercise(event=event, manifest=True, request=event=="pull_request")
            self.assertEqual(run.returncode, 0, run.stderr)

    def test_scheduled_capture_without_protected_admission_never_changes_commander(self):
        for options in ({}, {"capture_fail": 1}, {"manifest": True}, {"fmt": 1}, {"cr": 1}):
            with self.subTest(options=options):
                run, _, _, _ = self.exercise(event="schedule", **options)
                self.assertEqual(run.returncode, 1 if options.get("fmt") or options.get("cr") else 0, run.stderr)
                if options.get("manifest"):
                    self.assertIn("No policy is activated", run.stdout)

    def test_success_updates_all_artifacts(self):
        run, before, after, actual = self.exercise()
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertNotEqual(before, after)
        self.assertEqual(actual, {"rules.json": "fresh-rules", "status.json": "fresh-status", "format-observation.json": FRESH_FORMAT})

    def test_rules_failure_retains_exact_previous_pair_and_observes(self):
        for fault in ({"cr": 1}, {"status": 1}):
            with self.subTest(fault=fault):
                run, before, after, actual = self.exercise(**fault)
                self.assertEqual(run.returncode, 1, run.stderr)
                self.assertNotEqual(before, after)
                self.assertEqual(actual, {"rules.json": OLD_RULES, "status.json": OLD_STATUS, "format-observation.json": FRESH_FORMAT})

    def test_observer_failure_retains_old_observation_but_alerts(self):
        for fault in (1, 3):
            with self.subTest(fault=fault):
                run, before, after, actual = self.exercise(fmt=fault)
                self.assertEqual(run.returncode, 1, run.stderr)
                self.assertIn("Official format source verification incomplete", run.stdout)
                self.assertNotEqual(before, after)
                self.assertEqual(actual, {"rules.json": "fresh-rules", "status.json": "fresh-status", "format-observation.json": "old-format"})

    def test_partial_format_receipt_is_preserved_but_run_alerts(self):
        for cr, rules, status in ((0, "fresh-rules", "fresh-status"), (1, OLD_RULES, OLD_STATUS)):
            with self.subTest(cr=cr):
                run, before, after, actual = self.exercise(fmt=2, cr=cr)
                self.assertEqual(run.returncode, 1, run.stderr)
                self.assertIn("Official format source verification incomplete", run.stdout)
                self.assertNotEqual(before, after)
                self.assertEqual(actual, {"rules.json": rules, "status.json": status, "format-observation.json": PARTIAL_FORMAT})

    def test_both_fail_or_no_prior_pair_leaves_remote_untouched(self):
        run, before, after, actual = self.exercise(cr=1, fmt=1)
        self.assertEqual(run.returncode, 1, run.stderr)
        self.assertEqual(before, after)
        self.assertEqual(actual, {"rules.json": OLD_RULES, "status.json": OLD_STATUS, "format-observation.json": "old-format"})
        run, _, after, actual = self.exercise(cr=1, previous=False)
        self.assertEqual(run.returncode, 1, run.stderr)
        self.assertIsNone(after)
        self.assertIsNone(actual)

    def test_unpaired_or_corrupt_prior_cannot_be_reemitted(self):
        run, before, after, actual = self.exercise(cr=1, corrupt=True)
        self.assertNotEqual(run.returncode, 0)
        self.assertIn("Refusing to re-emit", run.stderr)
        self.assertEqual(before, after)
        self.assertEqual(actual, {"rules.json": OLD_RULES, "status.json": "{}", "format-observation.json": "old-format"})


    def test_independent_rules_refresh_preserves_exact_commander_tree(self):
        for faults in ({}, {"cr": 1}, {"fmt": 1}):
            with self.subTest(faults=faults):
                run, before, after, actual = self.exercise(commander="valid", **faults)
                self.assertNotEqual(before, after)
                self.assertEqual(run.returncode, 1 if faults else 0, run.stderr)
                self.assertEqual(actual["commander/registry.json"], '{"versions":[{"id":"synthetic-commander"}]}')
                self.assertEqual(actual["commander/comprehensive.json"], '{"rules":[["100.1","Synthetic"]] }')
                seal = json.loads(actual["commander/seal.json"])
                self.assertEqual(seal["status"]["commander"]["artifactSha256"],
                    hashlib.sha256(actual["commander/registry.json"].encode()).hexdigest())

    def test_scheduled_renewal_requires_real_producer_and_compatible_clients(self):
        run, before, after, actual = self.exercise(event="schedule", commander="valid")
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertNotEqual(before, after)
        self.assertIn("Commander renewal requires source or consumer review", run.stdout)
        self.assertEqual(actual["commander/registry.json"], '{"versions":[{"id":"synthetic-commander"}]}')

    def test_new_candidate_is_inactive_and_failure_cannot_replace_existing_policy(self):
        for candidate in (1, 2, 3):
            with self.subTest(candidate=candidate):
                run, before, after, actual = self.exercise(event="schedule", commander="valid", next_candidate=candidate)
                self.assertEqual(run.returncode, 0, run.stderr)
                self.assertNotEqual(before, after)
                self.assertEqual(actual["commander/registry.json"], '{"versions":[{"id":"synthetic-commander"}]}')
                if candidate != 1:
                    self.assertIn("last published Commander policy retained", run.stdout)

    def test_partial_or_corrupt_commander_tree_never_publishes_or_erases_data(self):
        for bundle in ("partial", "corrupt", "extra"):
            with self.subTest(bundle=bundle):
                run, before, after, actual = self.exercise(commander=bundle)
                self.assertNotEqual(run.returncode, 0)
                self.assertIn("invalid Commander publication", run.stderr)
                self.assertEqual(before, after)


class PublishingRef(unittest.TestCase):
    def test_publish_job_requires_the_protected_main_ref(self):
        workflow=WORKFLOW.read_text()
        self.assertRegex(workflow,r"(?m)^jobs:\n  publish:\n    if: github[.]ref == 'refs/heads/main'\n")


if __name__ == "__main__":
    unittest.main()
