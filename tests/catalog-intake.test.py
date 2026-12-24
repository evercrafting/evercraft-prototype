import datetime as dt
import importlib.util
import unittest
from pathlib import Path

spec=importlib.util.spec_from_file_location("catalog_intake",Path(__file__).resolve().parents[1]/"scripts/live-monitor/catalog-intake.py")
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
now=dt.datetime(2026,12,24,17,0,tzinfo=dt.timezone.utc)

class CatalogIntake(unittest.TestCase):
    def products(self):
        return {"schema":1,"expansions":[{"id":"e","title":"Set"}],
                "precons":[{"id":"p","title":"Deck","status":"list_confirmed","source":"https://magic.wizards.com/en/news/announcements/deck","released":"2026-12-01"}],
                "sl":[{"id":"s","title":"Drop","source":"https://magic.wizards.com/en/news/announcements/drop","start":"2026-12-01"}]}
    def releases(self):
        return {"schema":1,"asOf":"2026-12-24","previews":[],"prints":[["Card","oracle-id","set","1","2026-12-24",[],[],"uri","printing-id"]]}
    def catalog(self):
        return {"schema":1,"revision":"20261223100210"}
    def test_valid_and_empty_preview(self):
        self.assertEqual(m.card_findings(self.releases(),self.catalog(),now),[])
        self.assertEqual(m.product_findings(self.products()),[])
    def test_distinct_reprints_of_same_oracle_are_valid(self):
        r=self.releases();r["prints"].append([*r["prints"][0][:8],"other-printing-id"])
        self.assertEqual(m.card_findings(r,self.catalog(),now),[])
    def test_stale_and_duplicate_records_detected(self):
        r=self.releases();r["asOf"]="2026-12-20";r["prints"]*=2
        self.assertEqual(len(m.card_findings(r,{"schema":1,"revision":"20261220100210"},now)),3)
    def test_independent_product_lanes(self):
        for kind,label in (("expansions","Upcoming Expansions"),("precons","Commander precons"),("sl","Secret Lair")):
            with self.subTest(kind=kind):
                p=self.products();p[kind]=[]
                self.assertEqual(m.product_findings(p),[label+": published records missing or incompatible"])
    def test_publisher_latest_terminal(self):
        recent={"status":"completed","conclusion":"success","updated_at":"2026-12-24T16:00:00Z"}
        self.assertEqual(m.publisher_findings({"workflow_runs":[{"status":"in_progress"},recent]},"Feed",now),[])
        self.assertEqual(m.publisher_findings({"workflow_runs":[{**recent,"conclusion":"failure"},recent]},"Feed",now),["Feed: latest completed scheduled publisher failed"])
        self.assertTrue(m.publisher_findings({"workflow_runs":[{**recent,"updated_at":"2026-12-23T16:00:00Z"}]},"Feed",now))
    def source(self,url):
        if "/cards/named" in url:
            return {"object":"card","name":"Sol Ring","id":"i","oracle_id":"o","type_line":"Artifact","set":"c","collector_number":"1","legalities":{},"prices":{}},False
        if "/cards/search" in url:
            return {"object":"list","total_cards":1,"has_more":False,"data":[{"oracle_id":"o","legalities":{"commander":"legal"}}]},False
        kind="oracle_cards" if url.endswith("oracle-cards") else "default_cards"
        return {"object":"bulk_data","type":kind,"updated_at":"2026-12-24T10:00:00Z","download_uri":"https://data.scryfall.io/new-snapshot.json"},False
    def test_provider_dynamic_bulk_urls(self):
        self.assertEqual(m.scry_findings(self.source,now,lambda _:None),[])
    def test_provider_outage_schema_and_deprecation(self):
        def changed(url):
            if "/cards/named" in url: raise OSError("outage")
            if "/cards/search" in url: return {"data":[]},False
            r,_=self.source(url)
            if url.endswith("oracle-cards"): return r,True
            return {**r,"download_uri":"https://unapproved.example/card-data"},False
        out=m.scry_findings(changed,now,lambda _:None)
        self.assertEqual(len(out),4)
        self.assertTrue(any("deprecation" in p for p in out))
        self.assertTrue(any("Commander Discovery" in p for p in out))
    def test_independent_official_parser_checks(self):
        class Parser:
            SHOP="shop"
            @staticmethod
            def normalized_url(url): return url
            @staticmethod
            def upcoming_sets(markup): return [] if markup=="changed" else ["set"]
            @staticmethod
            def parse_product_page(markup,url,known): return ([1],[]) if "deck" in url else ([],[1])
        self.assertEqual(m.official_findings(self.products(),Parser,lambda _: "ok"),[])
        def download(url):
            if "drop" in url: raise OSError("unavailable")
            return "changed"
        self.assertEqual(m.official_findings(self.products(),Parser,download),[
            "Upcoming Expansions: official Coming Soon catalog unrecognizable",
            "Secret Lair: official article unavailable or incompatible"])
    def test_deduplication_recovery_and_reopen(self):
        plan=m.issue_plan(None,["fault","fault"])
        self.assertEqual(plan[0],"POST")
        existing={"number":12,"state":"open","body":plan[2]["body"]}
        self.assertIsNone(m.issue_plan(existing,["fault"]))
        self.assertEqual(m.issue_plan({**existing,"state":"closed"},["fault"])[2]["state"],"open")
        recovered=m.issue_plan(existing,[])
        self.assertEqual(recovered[0],"PATCH")
        self.assertNotIn("state",recovered[2])
        self.assertIsNone(m.issue_plan({**existing,"body":recovered[2]["body"]},[]))
        self.assertIsNone(m.issue_plan(None,[]))
    def test_no_external_token(self):
        with self.assertRaises(ValueError):
            m.request("https://api.scryfall.com/cards",token="test")
if __name__=="__main__":
    unittest.main()
