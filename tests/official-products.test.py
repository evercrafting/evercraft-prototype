import importlib.util
import unittest
from pathlib import Path

path = Path(__file__).resolve().parents[1] / "scripts/sync-official-products.py"
spec = importlib.util.spec_from_file_location("official_products", path)
products = importlib.util.module_from_spec(spec)
spec.loader.exec_module(products)
WIZARDS = products.ORIGIN + "/en/news/announcements/"
EMPTY = {"precons": [], "sl": []}

DOOM = WIZARDS + "secret-lair-announces-doomsdrop"
DOOM_STORE = "https://secretlair.wizards.com/us/#doomsdrop"
DOOM_ID = "secret_lair:doomsdrop"
DOOM_TEASER = {"id": DOOM_ID, "title": "Doomsdrop", "status": "announced",
               "url": DOOM_STORE, "source": "https://secretlair.wizards.com/us/", "start": None}
DOOM_MARKUP = """
<title>Secret Lair Announces: Doomsdrop</title><div id="article-body">
<p>This group arrives in the Secret Lair storefront on December 16, 2026.</p>
<p><a href="https://secretlair.wizards.com/us/">Official store</a></p>
<h2>Secret Lair x Marvel: The Will of Doom</h2><ul><li>1x Command Tower</li></ul>
<h2>Secret Lair x Marvel: Bound by Fate</h2><ul><li>1x Wrath of God</li></ul>
<h2>Secret Lair x Marvel: Squirrel Girl</h2><ul><li>1x Sol Ring</li></ul></main>
"""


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

    def test_doomsdrop_schedule_updates_the_existing_saved_id_without_splitting_or_guessing(self):
        known = {"precons": [], "sl": [DOOM_TEASER]}
        _, lairs = products.parse_product_page(DOOM_MARKUP, DOOM, known)
        self.assertEqual(lairs, [{"id":DOOM_ID,"title":"Doomsdrop","status":"announced",
                                 "url":DOOM_STORE,"source":DOOM,"updateSource":DOOM,"start":"2026-12-16"}])
        amended = DOOM_MARKUP.replace("December 16, 2026.", "December 16, 2026 at 9:00 a.m. PT.")
        _, later = products.parse_product_page(amended, DOOM, known)
        self.assertEqual(later[0]["start"], "2026-12-16T09:00:00-08:00")
        no_zone = amended.replace("a.m. PT.", "a.m.")
        self.assertEqual(products.parse_product_page(no_zone, DOOM, known)[1][0]["start"], "2026-12-16")
        contradictory = DOOM_MARKUP.replace('<p><a', '<p>Sale begins on December 17, 2026.</p><p><a')
        self.assertEqual(products.parse_product_page(contradictory, DOOM, known)[1], [])
        missing = DOOM_MARKUP.replace("arrives in the Secret Lair storefront on", "is discussed on")
        self.assertEqual(products.parse_product_page(missing, DOOM, known)[1], [])
        dropped = {"precons": [], "sl": [{**DOOM_TEASER,"status":"cancelled"}]}
        self.assertEqual(products.parse_product_page(DOOM_MARKUP, DOOM, dropped)[1], [])

    def test_doomsdrop_known_teaser_rechecks_exact_article_even_if_index_link_missing(self):
        requests = []
        def fetch(url):
            requests.append(url)
            return DOOM_MARKUP if url == DOOM else ''
        snapshot = products.sync({}, fetch=fetch)
        self.assertIn(DOOM, requests)
        self.assertEqual([r["id"] for r in snapshot["sl"]], [DOOM_ID])

    def test_featured_expansion_keeps_box_and_admits_only_verified_collecting_art(self):
        url = "https://magic.wizards.com/en/news/feature/collecting-ivory-harbor"
        asset = "https://images.ctfassets.net/s5n2t79q9icq/a/b/Ivory_Harbor_1920x1080.webp"
        box = "https://media.wizards.com/ivory-box.webp"
        markup = f'''<title>Collecting Ivory Harbor | Magic: The Gathering</title>
        <meta property="og:image" content="{asset}"><div id="article-body">
        <p>Commander decks release on February 5, 2027.</p>
        <img alt="Ivory Crew Commander Deck" src="{box}"></main>'''
        decks, _ = products.parse_product_page(markup,url,EMPTY)
        self.assertEqual(decks[0]["artwork"],box)
        self.assertEqual(decks[0]["expansionArtwork"]["path"],asset)
        self.assertEqual(decks[0]["expansionArtwork"]["source"],url)
        for bad in [asset.replace("/s5n2t79q9icq/","/unrelated/"),asset.replace("1920x1080","640x360"),
                    "https://other.example/Ivory_1920x1080.webp",asset.replace("Harbor_","Bundle_")]:
            decks,_=products.parse_product_page(markup.replace(asset,bad),url,EMPTY)
            self.assertNotIn("expansionArtwork",decks[0])
        decks,_=products.parse_product_page(markup,WIZARDS+"ivory-harbor-commander-decklists",EMPTY)
        self.assertNotIn("expansionArtwork",decks[0])

    def test_drop_uses_only_exact_named_promo_and_keeps_source_credit(self):
        url = WIZARDS+"secret-lair-ivory"
        marquee = "https://media.wizards.com/ivory-promo_1920x1080.webp"
        exact = "https://media.wizards.com/crew-promo_1200x720.webp"
        prior = {"precons":[],"sl":[]}
        markup = f'''<title>Secret Lair Ivory</title><meta property="og:image" content="{marquee}">
        <div id="article-body"><p>This Superdrop launches on February 5, 2027.</p>
        <a href="https://secretlair.wizards.com/us/en/example">Store</a>
        <h2>Secret Lair: Ivory Crew</h2><ul><li>1x Example Card</li></ul>
        <figure><img src="{exact}" alt="Secret Lair Ivory Crew official drop artwork">
        <figcaption>Illustrated by Example Artist</figcaption></figure>
        <h2>Secret Lair: Harbor Watch</h2><ul><li>1x Another Card</li></ul>
        <figure><img src="{marquee}" alt="Superdrop Bundle Artwork"></figure></main>'''
        _,drops=products.parse_product_page(markup,url,prior)
        self.assertEqual(drops[0]["promotionalArtwork"]["path"],exact)
        self.assertEqual(drops[0]["promotionalArtwork"]["credit"],"Illustrated by Example Artist")
        self.assertNotIn("promotionalArtwork",drops[1])

    def test_source_conflict_does_not_invent_a_release(self):
        paragraphs = ["Decks release on February 5, 2027.", "Decks release on February 6, 2027."]
        self.assertIsNone(products.date_matches(paragraphs,[r"release on {date}"]))


if __name__=="__main__":
    unittest.main()
