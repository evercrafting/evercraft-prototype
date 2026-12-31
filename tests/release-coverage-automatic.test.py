import datetime as dt
import importlib.util
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
def module(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
sync=module("sync","scripts/sync-card-data.py")
monitor=module("monitor","scripts/live-monitor/catalog-intake.py")
today=dt.date(2026,12,29)
now=dt.datetime(2026,12,29,21,0,tzinfo=dt.timezone.utc)

def card(index, age=-38, **fields):
    exact=f"00000000-0000-4000-8000-{index:012d}"
    return dict(name="Fixture card",oracle_id="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",set="qa",
        set_name="Fixture set",collector_number=str(index),released_at=(today-dt.timedelta(days=age)).isoformat(),
        finishes=["nonfoil","foil"],promo_types=[],scryfall_uri="https://scryfall.com/card/qa/"+str(index),id=exact,
        illustration_id=exact,games=["paper"],layout="normal",reprint=False,lang="en",
        type_line="Artifact",color_identity=[],mana_cost="{1}",cmc=1,oracle_text="Fixture.",
        legalities={"commander":"legal"},image_status="highres_scan",
        image_uris={"large":f"https://cards.scryfall.io/large/front/0/0/{exact}.jpg"},**fields)

class AutomaticCoverage(unittest.TestCase):
    def test_undated_preview_variants_and_reprint_are_exact(self):
        a,b,c,d,e=card(1),card(2),card(3),card(4),card(5)
        c.update(reprint=True,oracle_id="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")
        d["image_status"]="placeholder"
        e["preview"]={"previewed_at":(today+dt.timedelta(days=1)).isoformat()}
        feed=sync.card_changes([a,b,c,d,e],today)
        self.assertEqual({r[8] for r in feed["previewPrints"]},{a["id"],b["id"],c["id"]})
        self.assertEqual(len(feed["previews"]),1)  # mechanical recommendation only once
        self.assertEqual(feed["previews"][0]["pv"]["previewed_at"],"")
        self.assertTrue(next(row for row in feed["previewPrints"] if row[8]==c["id"])[13])
        self.assertFalse(feed["prints"])
    def test_future_art_moves_to_released_lane_without_losing_variants(self):
        rows=[card(1,0),card(2,0)]
        rows[1]["reprint"]=True
        prior=sync.card_changes(rows,today-dt.timedelta(days=1))
        current=sync.card_changes(rows,today)
        self.assertEqual({r[8] for r in prior["previewPrints"]},{r[8] for r in current["prints"]})
        self.assertFalse(current["previewPrints"])
        sync.reconcile_retained_preview_printings(current,prior,today)
    def test_automatic_exact_recovery_and_fail_closed(self):
        rows=[card(1),card(2)]
        previous=sync.card_changes(rows,today)
        current=sync.card_changes(rows[:1],today)
        with patch.object(sync,"exact_provider_collection",return_value=rows[1:]) as lookup:
            sync.reconcile_retained_preview_printings(current,previous,today)
            lookup.assert_called_once()
        self.assertEqual(current["previewPrints"],previous["previewPrints"])
        bad=sync.card_changes(rows[:1],today)
        with patch.object(sync,"exact_provider_collection",return_value=[]):
            with self.assertRaisesRegex(ValueError,"retained prior feed"):
                sync.reconcile_retained_preview_printings(bad,previous,today)
    def test_independent_monitor_detects_one_missing_variant(self):
        future=[card(1),card(2)];released=[card(3,0)]
        feed=sync.card_changes(future+released,today)
        def get(url):
            from urllib.parse import parse_qs,urlsplit
            query=parse_qs(urlsplit(url).query)["q"][0]
            rows=future if "date>2026-12-29" in query else released
            return {"total_cards":len(rows),"has_more":False,"data":rows},False
        self.assertEqual(monitor.release_coverage_findings(feed,get,now,lambda _:None),[])
        feed["previewPrints"].pop()
        self.assertEqual(monitor.release_coverage_findings(feed,get,now,lambda _:None),
            ["Upcoming Cards / Card Previews: 1 verified source printings missing from published feed"])
    def test_substitute_art_and_digital_records_rejected(self):
        a,b=card(1),card(2)
        a["image_uris"]=b["image_uris"]
        b["games"]=["mtgo"]
        feed=sync.card_changes([a,b],today)
        self.assertFalse(feed["previewPrints"])
        self.assertFalse(feed["previews"])

if __name__=="__main__":unittest.main()
