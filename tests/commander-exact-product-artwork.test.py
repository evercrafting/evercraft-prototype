"""Mixed-product artwork is permitted only by explicitly verified printed identity."""
import copy
import importlib.util
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLISHER = ROOT / "scripts/build_commander_artwork.py"
REGISTRY = ROOT / "data/commander-artwork-rights.json"
CATALOG = ROOT / "data/commander-artwork.json"
spec = importlib.util.spec_from_file_location("artwork", PUBLISHER)
artwork = importlib.util.module_from_spec(spec)
spec.loader.exec_module(artwork)
registry = json.loads(REGISTRY.read_text())
catalog = json.loads(CATALOG.read_text())
source_ids = {
    "37": "b05031dc-f99c-49d3-9a20-3453587d8dea",
    "38": "1bbde9d9-1723-4f26-8700-63c459ac80cb",
    "39": "717de388-0c07-4346-9c7e-7b06b14f1cc1",
    "40": "d67a5aac-dbda-4e5d-ae4a-eb78dec6765b",
}
gatherer_ids = {'9': '1b3463a8-79f6-4fec-afd6-ad8c412d648c', '10': '6fad8ca2-032d-40ee-b3d6-29ab2b59ba86', '11': 'ea949741-af94-47ae-a577-2953c69ab71d', '33': '16a11a1a-ebdf-495d-9511-33ee22c07521', '68': 'f6365e12-c470-40a2-95b0-827ec4404c38', '69': '2fe0295f-c731-4e13-9edd-f0e9a9d81769', '70': '0dc3e4ba-726d-4ec5-be73-c68bc186fb2f', '71': '84bcfb09-ca60-405b-9603-eb3e4b2a8bd0', '72': 'e549057e-fb55-4752-903c-41355f9a0589', '73': '9bf153db-742a-42c0-bc8c-5093c1d6e734', '74': 'ac8bdb4c-2d68-4cb4-904f-1649427751dc', '75': '73f9e502-23a3-4f1c-af10-e6c48a5262b2', '76': '3380a687-c96b-4e1a-bfd9-3849d085b803', '77': 'd2698e2d-16d8-4b76-923f-e18775104de0', '78': '2c8df131-c29d-4181-8dc4-815a581b0209', '79': '93c13445-60e3-43a0-a56a-de91c6442367', '80': '51ce5e5d-2be2-4cf1-8011-a3c79bf8a573', '81': 'e144aa4d-3ea7-44fb-b1cb-ad51cf84bba2', '82': '109bfa3d-02e0-4395-bd6e-edaad77f25f7', '25': 'eda28572-654e-4d43-b88c-cf8c8b0f5eb5', '26': 'e856be87-6f2b-4846-87f1-53e2c1c71a16'}
rejected = {
    "214": "1aae46bb-15d3-4049-9eae-86c6c5b5dcff",
    "218": "ac2a2178-8e1f-4d64-9711-5b7264632200",
    "244": "882d3475-4fb9-49ad-bc19-e6331428701b",
}


class ExactProductArtwork(unittest.TestCase):
    def setUp(self):
        self.indexed = {r["sourcePrintId"]: r for r in registry["reviewedAssets"]}
        self.row = self.indexed[source_ids["37"]]

    def test_exact_four_thalia_prints_and_no_set_wide_approval(self):
        self.assertNotIn("sld", registry["firstPartyBatches"])
        self.assertNotIn("sld", artwork.ARCHIVAL_GATHERER_SETS)
        keys = set()
        by_print, assets, held, held_sets = artwork.registry_policy(registry)
        for number, printing_id in source_ids.items():
            r = self.indexed[printing_id]
            self.assertEqual(r["printing"], "sld/" + number)
            self.assertEqual(r["scope"], "documented-first-party-exact-product-cover")
            self.assertTrue(artwork.exact_original_product_evidence(r, r["printing"]))
            key = artwork.asset_key(r["oracleId"], r["illustrationId"])
            self.assertNotIn(key, keys)
            keys.add(key)
            self.assertEqual(catalog["printings"][printing_id], key)
            self.assertEqual(assets[key], catalog["assets"][key])
            self.assertEqual(by_print[printing_id][0], key)
            self.assertNotIn(printing_id, held)
        self.assertNotIn("sld", held_sets)

    def test_named_original_article_and_exact_store_gallery_pins(self):
        source_map = {'276': '0a1b117d-f2bf-4bf0-b70c-d45e252e1456', '461': 'ccbfddff-bf1b-49c3-a169-f45e53150a6c', '462': '06379f71-2125-4d9b-b0d2-b7b80451076c', '463': 'a767f185-bf9c-450a-b699-9a20bb3686c6', '464': 'b27b8285-69f7-441e-91b0-7519f306b512', '1160': '4eec0470-82bf-4a07-a7d9-e5d40a518041', '1163': 'ae63d70a-9ecc-4912-aeb7-7d41c91b3b9d', '489': 'cf75f895-3481-4c21-a85f-c819613bccc3', '490': '39059423-c4f6-4371-b530-48cdc36e513f', '491': 'ba320b49-5f1a-4487-8d75-504c534cf522', '492': '0f860fcf-eda1-4a83-9be7-80b7c34fff94'}
        self.assertEqual(set(artwork.EXACT_ADDITIONAL_PRODUCT_PRINTS), set(source_map.values()) | {"d8b718d8-fca3-4b3e-9448-6067c8656a9a", "779e3944-4342-4151-9963-87e8d41fd2ff"})
        by_print, assets, held, held_sets = artwork.registry_policy(registry)
        for number, ident in source_map.items():
            row = self.indexed[ident]
            self.assertEqual(row["printing"], "sld/" + number)
            self.assertTrue(artwork.exact_original_product_evidence(row, row["printing"]))
            key = artwork.asset_key(row["oracleId"], row["illustrationId"])
            self.assertEqual(catalog["printings"][ident], key)
            self.assertEqual(assets[key], catalog["assets"][key])
            self.assertEqual(by_print[ident][0], key)
            self.assertNotIn(ident, held)
            for field, value in {
                "publisherAssetUrl": "https://cdn-prod.scalefast.com/public/assets/user/10751401/sample/" + "0"*32 + ".png",
                "publisherEvidenceUrl": "https://secretlair.wizards.com/us/en/product/1/other",
                "publisherAssetSha256": "0"*64, "publisherProductArticleSha256": "0"*64,
                "publisherArtist": "Unknown", "publisherCollectorNumber": "1",
                "publisherVisualNcc": 0.96, "sha256": "0"*64,
                "publisherEvidenceKind": "official-gatherer-card-image"
            }.items():
                mutated = dict(row, **{field: value})
                self.assertFalse(artwork.exact_original_product_evidence(mutated, mutated["printing"]))
                with self.assertRaises(artwork.ArtworkSourceError):
                    artwork.registry_policy(dict(registry, reviewedAssets=[mutated]))
        self.assertEqual({self.indexed[source_map[n]]["publisherEvidenceKind"] for n in ["489","490","491","492"]},
                         {"official-store-card-image"})
        self.assertNotIn("sld", registry["firstPartyBatches"])
        self.assertNotIn("sld", artwork.ARCHIVAL_GATHERER_SETS)

    def test_commander_collection_black_requires_exact_publisher_printing_and_front(self):
        approved = {"cc2/1": "d8b718d8-fca3-4b3e-9448-6067c8656a9a",
                    "cc2/2": "779e3944-4342-4151-9963-87e8d41fd2ff"}
        by_print, assets, held, held_sets = artwork.registry_policy(registry)
        self.assertNotIn("cc2", registry["firstPartyBatches"])
        self.assertNotIn("cc2", artwork.ARCHIVAL_GATHERER_SETS)
        for printing, ident in approved.items():
            row = self.indexed[ident]
            self.assertEqual(row["printing"], printing)
            self.assertEqual(row["face"], "front")
            self.assertTrue(artwork.exact_original_product_evidence(row, printing))
            key = artwork.asset_key(row["oracleId"], row["illustrationId"])
            self.assertEqual(catalog["printings"][ident], key)
            self.assertEqual(assets[key], catalog["assets"][key])
            self.assertEqual(by_print[ident][0], key)
            self.assertNotIn(ident, held)
            for field, value in {
                "sourcePrintId": approved["cc2/2" if printing=="cc2/1" else "cc2/1"],
                "publisherCollectorNumber": "9",
                "publisherArtist": "incorrect artist",
                "publisherAssetUrl": "https://media.wizards.com/2021/cc2/different.png",
                "publisherProductArticleSha256": "0"*64,
                "publisherAssetSha256": "0"*64,
                "illustrationId": row["oracleId"],
                "sha256": "0"*64,
                "publisherVisualNcc": 0.969999
            }.items():
                mutated = dict(row, **{field:value})
                self.assertFalse(artwork.exact_original_product_evidence(mutated, printing))
                with self.assertRaises(artwork.ArtworkSourceError):
                    artwork.registry_policy(dict(registry, reviewedAssets=[mutated]))

    def test_source_mutations_fail_closed(self):
        for field, bad in {
            "sourcePrintId": rejected["214"],
            "printing": "sld/33",
            "name": "Another Name",
            "oracleId": self.row["illustrationId"],
            "illustrationId": self.row["oracleId"],
            "artist": "Incorrect Artist",
            "publisherCollectorNumber": "33",
            "publisherArtist": "Incorrect Artist",
            "publisherAssetUrl": "https://media.wizards.com/2020/sl2/wrong.png",
            "publisherAssetSha256": "0" * 64,
            "sha256": "0" * 64,
            "publisherEvidenceUrl": "https://magic.wizards.com/en/news/announcements/another-drop",
            "publisherProductArticleSha256": "0" * 64,
            "publisherVisualNcc": 0.96,
            "approvalEvidenceUrl": "https://magic.wizards.com/another-policy",
        }.items():
            with self.subTest(field=field):
                mutated = dict(self.row, **{field: bad})
                self.assertFalse(artwork.exact_original_product_evidence(mutated, mutated["printing"]))
                bad_registry = dict(registry, reviewedAssets=[mutated])
                with self.assertRaises(artwork.ArtworkSourceError):
                    artwork.registry_policy(bad_registry)

    def test_frame_rejections_cannot_be_promoted_by_scope_only(self):
        for number, printing_id in rejected.items():
            with self.subTest(number=number):
                self.assertNotIn(printing_id, self.indexed)
                self.assertNotIn(printing_id, catalog["printings"])
                fake = dict(self.row, sourcePrintId=printing_id, printing="sld/" + number,
                            publisherCollectorNumber=number,
                            sourceRecordUrl="https://api.scryfall.com/cards/sld/" + number)
                self.assertFalse(artwork.exact_original_product_evidence(fake, fake["printing"]))
                with self.assertRaises(artwork.ArtworkSourceError):
                    artwork.registry_policy(dict(registry, reviewedAssets=[fake]))

    def test_existing_hold_cannot_be_overridden(self):
        fake_hold = dict(registry, heldExamples=[{"printingId": self.row["sourcePrintId"], "reason": "explicit hold"}])
        with self.assertRaises(artwork.ArtworkSourceError):
            artwork.registry_policy(fake_hold)


    def test_bounded_exact_gatherer_product_identity(self):
        self.assertEqual(len(gatherer_ids), 21)
        self.assertEqual(registry["exactOriginalProductArticles"], artwork.EXACT_ORIGINAL_PRODUCT_ARTICLES)
        altered_articles = copy.deepcopy(registry["exactOriginalProductArticles"])
        altered_articles["theros-stargazing"]["sha256"] = "0" * 64
        with self.assertRaises(artwork.ArtworkSourceError):
            artwork.registry_policy(dict(registry, exactOriginalProductArticles=altered_articles))
        by_print, assets, held, held_sets = artwork.registry_policy(registry)
        for number, printing_id in gatherer_ids.items():
            with self.subTest(number=number):
                row = self.indexed[printing_id]
                self.assertEqual(row["printing"], "sld/" + number)
                self.assertEqual(row["scope"], "documented-first-party-exact-product-gatherer-cover")
                self.assertTrue(artwork.exact_original_product_gatherer_evidence(row, row["printing"]))
                key = artwork.asset_key(row["oracleId"], row["illustrationId"])
                self.assertEqual(catalog["printings"][printing_id], key)
                self.assertEqual(by_print[printing_id][0], key)
                self.assertEqual(assets[key], catalog["assets"][key])
                for field, bad in {
                    "publisherMultiverseId": 42,
                    "publisherResourceId": "A" * 64,
                    "publisherProductArticleKey": "unrelated-drop",
                    "printing": "sld/999",
                    "sourcePrintId": rejected["214"],
                    "publisherEvidenceUrl": self.row["publisherEvidenceUrl"],
                    "publisherAssetSha256": "0" * 64,
                    "sha256": "0" * 64,
                    "artist": "Unknown",
                    "publisherVisualNcc": 0.5,
                }.items():
                    mutated = dict(row, **{field: bad})
                    self.assertFalse(artwork.exact_original_product_gatherer_evidence(mutated, mutated["printing"]))
                    with self.assertRaises(artwork.ArtworkSourceError):
                        artwork.registry_policy(dict(registry, reviewedAssets=[mutated]))
        self.assertNotIn("sld", registry["firstPartyBatches"])
        self.assertNotIn("sld", artwork.ARCHIVAL_GATHERER_SETS)


if __name__ == "__main__":
    unittest.main()
