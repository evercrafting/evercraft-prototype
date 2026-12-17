from pathlib import Path
import datetime as dt
import importlib.util
import json
import io
import sys
import unittest
from unittest.mock import patch
spec=importlib.util.spec_from_file_location("sync",Path('scripts/sync-card-data.py'))
sync=importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync)
today=dt.date(2026,12,16)
read=lambda path:json.loads(Path(path).read_text())
data=read("tests/fixtures/doomsdrop-exact-printing-feed.json")["prints"]
provider=[dict(name=r[0],oracle_id=r[1],set=r[2],collector_number=r[3],released_at=r[4],
    finishes=r[5],promo_types=r[6],scryfall_uri=r[7],id=r[8],illustration_id=r[9],
    games=["paper"],layout="normal",reprint=True,lang="en") for r in data]
def card(index,age,**kwargs):
    return {**provider[index],"released_at":(today-dt.timedelta(days=age)).isoformat(),**kwargs}
def page(ids,more,total):
    return dict(data=[dict(id=x) for x in ids],has_more=more,total_cards=total,
                next_page="https://api.scryfall.com/cards/search?page=2" if more else None)

class Coverage(unittest.TestCase):
    def test_actual_doomsdrop_is_complete(self):
        result=sync.card_changes(provider,today)["prints"]
        self.assertEqual(len(result),17)
        self.assertEqual({r[8] for r in result},{r["id"] for r in provider})
        self.assertTrue(all(set(r[5])=={"foil","nonfoil"} for r in result))
    def test_newest_first_and_exact_prints_at_both_window_edges(self):
        older=card(0,44); outside=card(1,45); future=card(2,-1)
        newer=card(3,0)
        alternate={**newer,"id":"another-exact-id","lang":"ja"}
        result=sync.card_changes([older,outside,future,alternate,newer],today)["prints"]
        self.assertEqual(len(result),3)
        self.assertEqual({r[8] for r in result[:2]},{newer["id"],alternate["id"]})
        self.assertEqual({r[10] for r in result[:2]},{"en","ja"})
        self.assertEqual(result[-1][8],older["id"])
    def test_search_rejects_partial_duplicate_or_bad_total(self):
        with patch.object(sync,"get_json",side_effect=[page(["a"],True,2),page(["b"],False,2)]):
            self.assertEqual([r["id"] for r in sync.search("fixture")],["a","b"])
        for pages in ([page(["a"],False,2)],[page(["a"],True,2),page(["a"],False,2)],
                      [page(["a"],True,2),page(["b"],False,3)]):
            with patch.object(sync,"get_json",side_effect=pages):
                with self.assertRaises(ValueError):
                    list(sync.search("fixture"))
    def test_previous_in_window_cannot_disappear_but_age_out_is_valid(self):
        prior=sync.card_changes([card(0,43),card(1,44)],today)
        tomorrow=today+dt.timedelta(days=1)
        okay=sync.card_changes([card(0,43)],tomorrow)
        sync.validate_retained_printings(okay,prior,tomorrow)
        with self.assertRaisesRegex(ValueError,"omitted 1"):
            sync.validate_retained_printings({"prints":[]},prior,tomorrow)

    def test_first_time_underfill_recovers_one_exact_variant(self):
        # Provider pagination declares a complete response. A newly listed
        # finish is missing, and there is no previous snapshot to compare.
        accepted = sync.card_changes(provider[1:], today)
        self.assertEqual(len(accepted["prints"]), 16)
        with patch.object(sync, "request", return_value=io.StringIO(json.dumps({
            "object":"list", "data":[provider[0]], "not_found":[]
        }))) as lookup, patch.object(sync.time, "sleep"):
            sync.reconcile_printing_checklist(accepted, today)
        self.assertEqual(lookup.call_args.args, (sync.API + "/cards/collection",))
        self.assertEqual(json.loads(lookup.call_args.kwargs["body"]), {"identifiers":[{"id":provider[0]["id"]}]})
        self.assertEqual(accepted, sync.card_changes(provider, today))

    def test_previous_publisher_finish_loss_is_recovered_by_exact_id(self):
        incomplete = [{**provider[0], "finishes":["nonfoil"]}, *provider[1:]]
        accepted = sync.card_changes(incomplete, today)
        with patch.object(sync, "request", return_value=io.StringIO(json.dumps({
            "object":"list", "data":[provider[0]], "not_found":[]
        }))), patch.object(sync.time, "sleep"):
            sync.reconcile_printing_checklist(accepted, today)
        self.assertEqual(accepted, sync.card_changes(provider, today))

    def test_exact_recovery_rejects_missing_variant_wrong_art_and_duplicates(self):
        for response in (
            {"object":"list", "data":[], "not_found":[{"id":provider[0]["id"]}]},
            {"object":"list", "data":[{**provider[0], "finishes":["foil"]}], "not_found":[]},
            {"object":"list", "data":[{**provider[0], "illustration_id":provider[1]["illustration_id"]}], "not_found":[]},
            {"object":"list", "data":[{**provider[0], "collector_number":provider[1]["collector_number"]}], "not_found":[]},
            {"object":"list", "data":[provider[0], provider[0]], "not_found":[]},
            {"object":"list", "data":[provider[0]], "not_found":[], "has_more":True},
        ):
            # The CLI raises before reaching any feed/catalog write, so the
            # existing workflow cannot push an incomplete card-data tree.
            with patch.object(sync, "search", return_value=iter(provider[1:])), \
                 patch.object(sync, "request", return_value=io.StringIO(json.dumps(response))), \
                 patch.object(sync, "write_json") as write, patch.object(sync.time, "sleep"), \
                 patch.object(sys, "argv", ["sync", "unused-publish", "--date", today.isoformat()]):
                with self.assertRaisesRegex(ValueError, "retained prior feed"):
                    sync.main()
                write.assert_not_called()

    def test_full_feed_and_expired_or_future_checklist_do_not_fetch(self):
        with patch.object(sync, "request") as lookup:
            sync.reconcile_printing_checklist(sync.card_changes(provider,today), today)
            sync.reconcile_printing_checklist({"prints":[]}, today + dt.timedelta(days=45))
            sync.reconcile_printing_checklist({"prints":[]}, today - dt.timedelta(days=1))
            lookup.assert_not_called()

    def test_recent_non_checklisted_and_alternate_rows_are_preserved(self):
        older = card(3, 42, id="older-verified-print-id")
        alternate = {**provider[5], "id":"other-verified-exact-id", "lang":"ja"}
        result = sync.card_changes([older, alternate, *provider[1:]], today)
        with patch.object(sync, "request", return_value=io.StringIO(json.dumps({
            "object":"list", "data":[provider[0]], "not_found":[]
        }))), patch.object(sync.time, "sleep"):
            sync.reconcile_printing_checklist(result, today)
        self.assertEqual(result, sync.card_changes([older, alternate, *provider], today))


if __name__=="__main__":
    unittest.main()
