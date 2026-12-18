from pathlib import Path
import datetime as dt
import importlib.util
import json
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

if __name__=="__main__":
    unittest.main()
