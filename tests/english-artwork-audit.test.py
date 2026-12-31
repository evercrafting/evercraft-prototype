import importlib.util
from pathlib import Path
import unittest
import json
import hashlib
import tempfile

spec = importlib.util.spec_from_file_location("audit", Path(__file__).resolve().parents[1]/"scripts/audit-english-artwork.py")
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)

def ident(i):
    return f"00000000-0000-4000-8000-{i:012x}"

def scan(i, side="front"):
    return {"normal": f"https://cards.scryfall.io/normal/{side}/0/0/{ident(i)}.jpg?123"}

def card(i, lang="en", art=10, oracle=20, **overrides):
    return {"object":"card","id":ident(i),"oracle_id":ident(oracle),"lang":lang,"set":"fic",
            "collector_number":str(i),"layout":"normal","illustration_id":ident(art),
            "games":["paper"],"released_at":"2025-06-13","image_status":"highres_scan",
            "image_uris":scan(i),**overrides}

def double(i,lang,art_back):
    result=card(i,lang,layout="transform")
    result.pop("image_uris")
    result.pop("illustration_id")
    result["card_faces"]=[{"illustration_id":ident(10),"image_uris":scan(i)},
                          {"illustration_id":ident(art_back),"image_uris":scan(i,"back")}]
    return result

def summarize(*cards):
    return audit.summarize((row,100) for row in cards)

class Audit(unittest.TestCase):
    def test_english_later_in_snapshot_and_across_sets(self):
        rows=[card(1,"ja"),card(2,"de"),card(3,"fr",set="other"),card(4,"en",set="a"),card(5,"en",set="b")]
        report, manifest=summarize(*rows)
        self.assertEqual(report["paper"]["before"],5)
        self.assertEqual(report["paper"]["after"],2)
        self.assertEqual([x["id"] for x in manifest], [ident(i) for i in (1,2,3)])
        self.assertEqual({x["representative"] for x in manifest},{ident(4)})
        self.assertEqual((report,manifest),summarize(*reversed(rows)))

    def test_foreign_only_one_high_quality_scan(self):
        report, manifest=summarize(card(1,"ja",image_status="lowres"),card(2,"it"),card(3,"es",art=99))
        self.assertEqual(report["paper"]["exclusiveRetained"],2)
        self.assertEqual(manifest[0]["representative"],ident(2))
        self.assertEqual(manifest[0]["reason"],"foreign-artwork-representative")

    def test_all_faces_and_oracle_identity(self):
        cards=[double(1,"en",11),double(2,"ja",11),double(3,"fr",12),card(4,"ja",oracle=21)]
        report, manifest=summarize(*cards)
        self.assertEqual([x["id"] for x in manifest],[ident(2)])
        self.assertEqual(report["paper"]["after"],3)

    def test_unknown_or_missing_scan_remains(self):
        rows=[card(1,"en",image_uris={}),card(2,"ja"),card(3,"de",illustration_id=None),
              card(4,"fr",image_status="placeholder"),card(5,"it",image_uris=scan(1)),
              card(6,"es",oracle_id=None)]
        report,manifest=summarize(*rows)
        self.assertEqual(manifest,[])
        self.assertEqual(report["paper"]["unresolvedRetained"],4)
        self.assertEqual(report["paper"]["exclusiveRetained"],1)

    def test_missing_back_scan_does_not_prove_match(self):
        incomplete=double(1,"en",11)
        incomplete["card_faces"][1]["image_uris"]={}
        report, manifest=summarize(incomplete,double(2,"ja",11))
        self.assertEqual(manifest,[])
        self.assertEqual(report["paper"]["exclusiveRetained"],1)

    def test_preserve_exact_english_editions_and_foil(self):
        rows=[card(1,"en",finishes=["foil"]),card(2,"en",finishes=["nonfoil"],set="fin"),
              card(3,"ja"),card(4,"en",games=["arena"])]
        report,manifest=summarize(*rows)
        self.assertEqual(report["sourceRows"],4)
        self.assertEqual(report["paper"]["before"],3)
        self.assertEqual(report["paper"]["after"],2)
        self.assertEqual([x["id"] for x in manifest],[ident(3)])

    def test_no_migration_or_mutation(self):
        rows=[card(1,"ja",finishes=["etched"],prices={"usd_etched":"7"}),card(2,"en")]
        import copy
        before=copy.deepcopy(rows)
        _, manifest=summarize(*rows)
        self.assertEqual(rows,before)
        self.assertEqual(manifest[0]["id"],ident(1))
        self.assertNotEqual(manifest[0]["id"],manifest[0]["representative"])

    def test_duplicate_exact_rejects_whole_audit(self):
        with self.assertRaisesRegex(ValueError,"duplicate"):
            summarize(card(1),card(1,"ja"))

    def test_single_scan_logical_faces_missing_id_unknown(self):
        c=card(1,"fr",card_faces=[{"illustration_id":ident(10)},{"illustration_id":None}])
        self.assertIsNone(audit.artwork_identity(c))

    def test_bounded_set_projection_and_future_release(self):
        report, exclusions = summarize(card(1,"ja"),card(2,"en",released_at="2027-01-01"),
                                       card(3,"de",set="fin"),card(4,"en",art=99))
        report["source"] = {"updatedAt":"2026-12-29T22:23:56+00:00","sha256":"a"*64}
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/"index"
            root = audit.discovery_index(report, exclusions, path)
            self.assertEqual(set(root["sets"]), {"fic","fin"})
            shard = (path/"fic.json").read_bytes()
            self.assertEqual(root["sets"]["fic"]["sha256"],hashlib.sha256(shard).hexdigest())
            projected = json.loads(shard)
            self.assertEqual(projected["exclude"],[ident(1)])
            self.assertEqual(projected["deferInReleased"],[ident(1)])
            self.assertNotIn(ident(2),shard.decode())
            self.assertEqual(json.loads((path/"index.json").read_text()),root)

    def test_projection_rejects_bad_count(self):
        report, exclusions = summarize(card(1,"ja"),card(2,"en"))
        report["source"] = {"updatedAt":"2026-12-29T22:23:56+00:00","sha256":"a"*64}
        report["paper"]["after"] = 2
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/"index"
            with self.assertRaises(ValueError):
                audit.discovery_index(report, exclusions, path)
            self.assertFalse(path.exists())

if __name__=="__main__":
    unittest.main()
