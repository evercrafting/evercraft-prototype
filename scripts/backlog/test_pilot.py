import contextlib
import io
import unittest

from pilot import REPO, choose, dry_run, registry


class PilotTest(unittest.TestCase):
    def test_automatic_continuation(self):
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            dry_run()
        text = output.getvalue()
        self.assertIn("SKIP await-phone", text)
        self.assertLess(text.index("PASS dummy-1"), text.index("START dummy-2"))
        self.assertIn("STOP pilot limit reached (2/2)", text)

    def test_registry_and_dependencies(self):
        rows = registry()
        ids = {row["id"] for row in rows}
        self.assertEqual(len(ids), len(rows))
        for row in rows:
            self.assertTrue(set(row["dependsOn"]) <= ids)
            self.assertTrue(row["definitionOfDone"])
    def test_progress_skips_completed_or_failed_items(self):
        rows = [
            {"repo": REPO, "id": row_id, "status": "ready", "dependsOn": []}
            for row_id in ("first", "second")
        ]
        self.assertEqual(choose(rows, {})[0]["id"], "first")
        self.assertEqual(choose(rows, {"first": {"status": "blocked"}})[0]["id"], "second")
        self.assertIsNone(choose(rows, {"first": {"status": "failed"}, "second": {"status": "done"}})[0])

    def test_separate_repository_and_failed_dependency(self):
        rows = [
            {"repo": "evercrafting/evercraft", "id": "other", "status": "ready", "dependsOn": []},
            {"repo": REPO, "id": "candidate", "status": "ready", "dependsOn": ["prereq"]},
        ]
        self.assertIsNone(choose(rows, {"prereq": {"status": "failed"}})[0])
        self.assertEqual(choose(rows, {"prereq": {"status": "done"}})[0]["id"], "candidate")


if __name__ == "__main__":
    unittest.main()
