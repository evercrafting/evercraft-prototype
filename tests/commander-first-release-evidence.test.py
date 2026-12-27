"""Independent tests for the additive first-paper evidence observer."""
from pathlib import Path
import datetime as dt
import importlib.util
import json
import tempfile
import unittest
from unittest.mock import patch

# Reuse existing publisher fixture HTTP/registry/stream helpers without
# changing any protected previously reviewed assertion.
spec = importlib.util.spec_from_file_location("publisher_fixture", Path(__file__).parent / "new-printings-publisher.test.py")
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
sync, art, TODAY, NOW, UPDATED = fixture.sync, fixture.art, fixture.TODAY, fixture.NOW, fixture.UPDATED
uid = fixture.art_identifier


def card(n, oracle, days, **extra):
    return fixture.art_card(n, oracle=oracle, released_at=(TODAY-dt.timedelta(days=days)).isoformat(), reprint=False) | extra


def evidence(rows):
    observer=sync.FirstPaperReleaseEvidence(TODAY)
    assert list(observer.observe(iter(rows))) == rows
    return observer.finish(UPDATED,len(rows))


class FirstPaper(unittest.TestCase):
    def test_full_history_and_exact_original_print_not_latest_reprint_or_future(self):
        rows=[
          card(1,100,350),card(2,100,15), # even conflicting recent flag cannot move first date
          card(3,101,65),card(4,101,12,reprint=True),
          card(5,102,20,reprint=True), # reprint-only not a candidate
          card(6,103,-2), # future not released
          card(7,104,200,games=["arena"]),card(8,104,12),
          card(9,105,15,reprint=False),card(10,105,100,reprint=True), # earlier paper but no explicit non-reprint at it
          card(11,106,89),card(12,107,90), # exact 90-day window
          card(13,108,1,layout="token")
        ]
        r=evidence(rows); self.assertTrue(sync.valid_first_release_evidence(r,TODAY))
        self.assertEqual(r["coverage"],"complete")
        by={x["oracleId"]:x for x in r["rows"]}
        self.assertEqual(set(by),{uid(i) for i in [100,101,104,105,106]})
        self.assertEqual(by[uid(100)]["earliestPaperDate"],card(1,100,350)["released_at"])
        self.assertEqual(by[uid(100)]["firstNonReprintPrintingId"],uid(1))
        self.assertEqual(by[uid(101)]["firstNonReprintPrintingId"],uid(3))
        self.assertEqual(by[uid(104)]["firstNonReprintPrintingId"],uid(8))
        self.assertEqual(by[uid(105)]["earliestPaperDate"],card(10,105,100)["released_at"])
        self.assertIsNone(by[uid(105)]["firstNonReprintPrintingId"])
        self.assertEqual(by[uid(106)]["earliestPaperDate"],r["windowStart"])
    def test_same_day_variants_and_unknown_prior_dates(self):
        rows=[card(2,100,12),card(1,100,12),card(3,101,10),card(4,101,110,released_at="unknown"),card(5,102,5,oracle_id=None)]
        r=evidence(rows); by={x["oracleId"]:x for x in r["rows"]}
        self.assertEqual(r["coverage"],"partial")
        self.assertEqual(by[uid(100)]["firstNonReprintPrintingId"],uid(1))
        self.assertIsNone(by[uid(101)]["earliestPaperDate"])
        self.assertIsNone(by[uid(101)]["firstNonReprintPrintingId"])
    def test_incomplete_stream_and_candidate_limit_cannot_make_receipt(self):
        observer=sync.FirstPaperReleaseEvidence(TODAY)
        list(observer.observe([card(1,100,1)]))
        self.assertIsNone(observer.finish(UPDATED,2))
        with patch.object(sync,"MAX_FIRST_RELEASE_ROWS",1):
            self.assertIsNone(evidence([card(1,100,1),card(2,101,2)]))
    def test_retained_snapshot_preserves_timestamp_and_existing_cache_envelope(self):
        old=evidence([card(1,100,1)])
        base={"schema":1,"asOf":TODAY.isoformat(),"previews":[],"prints":[]}
        old_feed={**base,"firstPaperReleases":old}
        self.assertEqual(sync.attach_first_release_evidence(base,old_feed,None,TODAY)["firstPaperReleases"],old)
        self.assertEqual(sync.attach_first_release_evidence(base,old_feed,{**old,"rows":old["rows"]*2},TODAY)["firstPaperReleases"],old)
        with patch.object(sync,"MAX_CACHED_RELEASE_BYTES",32):
            self.assertEqual(sync.attach_first_release_evidence(base,old_feed,None,TODAY),base)
        self.assertEqual(sync.attach_first_release_evidence(base,{},None,TODAY),base)
    def test_reuses_same_verified_bulk_http_stream_and_discards_failed_daily_attempt(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            (root/"data").mkdir()
            (root/"data"/"commander-artwork-rights.json").write_text(json.dumps(fixture.art_registry()))
            (root/"catalog").mkdir()
            original=art.compile_manifest
            def bounded(*args, **kwargs):
                return original(*args, **kwargs, minimum_rows=1, minimum_eligible=1)
            rows=[card(1,100,350),card(2,100,1)]
            complete=fixture.art_gzip(rows)
            with patch.object(sync,"ROOT",root),patch.object(art,"compile_manifest",bounded),patch.object(sync,"load_artwork_metadata",return_value=fixture.bulk_metadata()):
                holder={}
                with patch.object(sync,"request_artwork",return_value=fixture.FakeHTTP(complete)) as request:
                    self.assertEqual(sync.refresh_commander_artwork(root,TODAY,now=NOW,release_evidence=holder),"verified")
                    request.assert_called_once_with(fixture.bulk_metadata()["jsonl_download_uri"])
                self.assertEqual(holder["value"]["rows"][0]["firstNonReprintPrintingId"],uid(1))
                stored=(root/"catalog"/"commander-artwork.json").read_bytes()
                failed={}
                with patch.object(sync,"request_artwork",return_value=fixture.FakeHTTP(complete[:-3])):
                    self.assertEqual(sync.refresh_commander_artwork(root,TODAY,now=NOW,release_evidence=failed),"retained-last-good")
                self.assertEqual(failed,{})
                self.assertEqual((root/"catalog"/"commander-artwork.json").read_bytes(),stored)
                self.assertEqual(list((root/"catalog").iterdir()),[root/"catalog"/"commander-artwork.json"])


if __name__=="__main__":
    unittest.main()
