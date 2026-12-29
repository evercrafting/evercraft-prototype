import base64
import datetime as dt
import json
import importlib.util
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("freshness", ROOT / "scripts/catalog-publisher-freshness.py")
freshness = importlib.util.module_from_spec(spec)
spec.loader.exec_module(freshness)


class Freshness(unittest.TestCase):
    now = dt.datetime(2026, 12, 29, 22, tzinfo=dt.timezone.utc)

    def refresh(self, minutes, **extra):
        checked = (self.now - dt.timedelta(minutes=minutes)).isoformat()
        return freshness.needs_refresh({"schema": 1, "checkedAt": checked, **extra}, self.now.isoformat(), self.now)

    def test_fresh_and_late(self):
        self.assertFalse(self.refresh(30))
        self.assertFalse(self.refresh(34))
        self.assertTrue(self.refresh(35))
        self.assertTrue(self.refresh(8 * 60))

    def test_bad_receipt_and_future(self):
        self.assertTrue(self.refresh(0, checkedAt="bogus"))
        self.assertTrue(self.refresh(-2))
        self.assertTrue(self.refresh(0, schema=0))
        self.assertTrue(self.refresh(0, checkedAt="2026-12-29T22:00:00"))

    def test_legacy_data_uses_actual_branch_commit_stamp(self):
        self.assertFalse(freshness.needs_refresh({"schema": 1}, self.now.isoformat(), self.now))
        self.assertTrue(freshness.needs_refresh({"schema": 1}, "2026-12-29T14:00:00Z", self.now))
        self.assertTrue(freshness.needs_refresh({}, self.now.isoformat(), self.now))

    def test_missed_daily_catalog_is_recovered_without_forcing_fresh_bulk(self):
        self.assertFalse(freshness.bulk_due({"revision":"20261229100000"}, self.now))
        self.assertTrue(freshness.bulk_due({"revision":"20261228080000"}, self.now))
        self.assertTrue(freshness.bulk_due({}, self.now))

    def test_active_and_recent_attempts_suppress_duplicates(self):
        for status in freshness.ACTIVE:
            self.assertFalse(freshness.may_dispatch([{"head_branch": "main", "status": status}], self.now))
        self.assertFalse(freshness.may_dispatch([{"head_branch": "main", "status": "completed", "created_at": "2026-12-29T21:55:00Z"}], self.now))
        self.assertTrue(freshness.may_dispatch([{"head_branch": "main", "status": "completed", "created_at": "2026-12-29T21:10:00Z"}], self.now))

    def test_only_stale_lane_dispatches_and_uses_fixed_main(self):
        for lane, (artifact, workflow) in freshness.LANES.items():
            for age, active, moved, expected in [(5, False, False, False), (480, False, False, True), (480, True, False, False), (480, False, True, False)]:
                calls = []
                revision = "a"*40
                def api(method, path, data=None):
                    calls.append((method, path, data))
                    if path == f"/branches/{lane}":
                        return {"commit":{"sha": "b"*40 if moved and len(calls)>1 else revision, "commit":{"committer":{"date": "2026-12-29T14:00:00Z"}}}}
                    if path.startswith(f"/contents/{artifact}"):
                        snapshot = {"schema":1,"checkedAt":(self.now-dt.timedelta(minutes=age)).isoformat()}
                        return {"encoding":"base64","content":base64.b64encode(json.dumps(snapshot).encode()).decode()}
                    if path.endswith("/dispatches"):
                        self.assertEqual(path, f"/actions/workflows/{workflow}/dispatches")
                        self.assertEqual(data, {"ref":"main","inputs":{"catch_up":"true"}} if lane=="card-data" else {"ref":"main"})
                        return None
                    return {"workflow_runs":[{"head_branch":"main","status":"in_progress"}] if active else []}
                freshness.recover(api,lane,self.now)
                self.assertEqual(any(method=="POST" for method,_,_ in calls), expected)


if __name__ == "__main__":
    unittest.main()
