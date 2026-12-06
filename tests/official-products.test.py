import importlib.util
import unittest
from pathlib import Path

path = Path(__file__).resolve().parents[1] / "scripts/sync-official-products.py"
spec = importlib.util.spec_from_file_location("official_products", path)
products = importlib.util.module_from_spec(spec)
spec.loader.exec_module(products)
WIZARDS = products.ORIGIN + "/en/news/announcements/"
EMPTY = {"precons": [], "sl": []}


class OfficialProductTest(unittest.TestCase):
    def test_discovery_requires_an_official_english_article(self):
        markup = '''<a href="/en/news/announcements/example-commander-decklists">decks</a>
        <a href="https://evil.example/en/news/announcements/secret-lair-sale">unverified</a>'''
        self.assertEqual(list(products.discover(markup)), [WIZARDS + "example-commander-decklists"])

    def test_precon_keeps_one_product_and_rejects_incomplete_lists(self):
        url = WIZARDS + "example-commander-decklists"
        markup = '''<div id="article-body">
        <p>Commander decks release on February 5, 2027.</p>
        <img alt="Example Crew (Example) Commander Deck" src="https://media.wizards.com/example.webp">
        <img alt="Example Crew Premium Edition Commander Deck" src="https://media.wizards.com/premium.webp">
        <deck-list deck-title="Example Crew"><main-deck>Example Commander
99 Plains [source]
</main-deck></deck-list></main>'''
        precons, _ = products.parse_product_page(markup,url,EMPTY)
        self.assertEqual(len(precons), 1)
        self.assertEqual(precons[0]["status"],"list_confirmed")
        self.assertEqual(sum(row[0] for row in precons[0]["list"]), 100)
        pending, _ = products.parse_product_page(markup.replace("99 Plains","98 Plains"),url,EMPTY)
        self.assertEqual(pending[0]["status"],"list_pending")
        self.assertNotIn("list",pending[0])

    def test_lair_date_only_and_explicit_time(self):
        url = WIZARDS + "secret-lair-example"
        markup = '''<title>Secret Lair Example</title><div id="article-body">
        <p>This Superdrop launches on February 5, 2027.</p>
        <a href="https://secretlair.wizards.com/us/en/example">Store</a>
        <h2>Secret Lair: Example Drop</h2>
        <ul><li>1x Example Card</li><li>Non-foil: $29.99 USD</li></ul></main>'''
        _, lairs = products.parse_product_page(markup,url,EMPTY)
        self.assertEqual(lairs[0]["start"], "2027-02-05")
        self.assertEqual(lairs[0]["listedCards"][0]["n"], "Example Card")
        _, timed = products.parse_product_page(markup.replace("2027.","2027 at 9:00 a.m. PT."),url,EMPTY)
        self.assertEqual(timed[0]["start"],"2027-02-05T09:00:00-08:00")
        _, pending = products.parse_product_page(markup.replace("2027.","2027 at 9:00 a.m."),url,EMPTY)
        self.assertEqual(pending[0]["start"],"2027-02-05")

    def test_source_conflict_does_not_invent_a_release(self):
        paragraphs = ["Decks release on February 5, 2027.", "Decks release on February 6, 2027."]
        self.assertIsNone(products.date_matches(paragraphs,[r"release on {date}"]))


if __name__=="__main__":
    unittest.main()
