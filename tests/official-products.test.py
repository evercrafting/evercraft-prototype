import importlib.util
import unittest
import shutil
from unittest.mock import patch
import subprocess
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


    def test_storefront_catalog_uses_exact_product_record_and_release_date(self):
        url = products.ORIGIN + "/en/products/marvel/marvel-darkhold-destiny"
        label = "Marvel: Darkhold Destiny"
        def tile(id, name, art, title, description="Pair sacrifice effects with token generation."):
            return (f'<div data-ctf-id="{id}" data-product-gallery-item-v="2.2.2"><article>'
                    f'<span>Magic: The Gathering | {label}</span><header>{name}</header><header>{name}</header>'
                    f'<p>{description}</p></article></div>'
                    f'<script>var entry={{id:"{id}",entryTitle:"MDD | Products | {title}",image:{{url:"{art}"}},name:"{name}"}};</script>')
        asset = '//images.ctfassets.net/s5n2t79q9icq/asset/hash/box.webp'
        shop = (f'<span>Coming Soon</span> Coming Soon <ul><li><a href="{url}">{label}</a></li></ul>'
                +tile("entry12345","Lords of Hel Commander Deck",asset,"Commander Deck | Lords of Hel")
                +tile("entry56789","Commander Deck",asset.replace("box","other"),"Commander Deck | Midnight Sons")
                +tile("entry99999","Lords of Hel Collector's Edition Commander Deck",asset.replace("box","foil"),"Collector Commander Deck | Lords of Hel")
                +tile("entry88888","Wrong Art Commander Deck","https://untrusted.example/box.webp","Commander Deck | Wrong Art"))
        sets=products.upcoming_sets(shop)
        self.assertEqual(sets,{url:label})
        parsed=products.shop_products(shop,sets)[url]
        self.assertEqual(set(parsed["standard"]),{"lords-of-hel","midnight-sons","wrong-art"})
        self.assertNotIn("artwork",parsed["standard"]["wrong-art"])
        known=[{"id":"precon:mdc:product-line","set":{"code":"mdc","name":"Darkhold Destiny Commander","parent_set_code":"mdd"},"source":url}]
        rows=products.catalog_rows(url,label,"2027-04-09",parsed,known)
        hel=next(r for r in rows if r["deck"]=="Lords of Hel")
        self.assertEqual(hel["set"]["code"],"mdc")
        self.assertEqual(hel["status"],"list_pending")
        self.assertNotIn("list",hel)
        self.assertEqual(hel["strategy"],["Token generation","Sacrifice"])
        self.assertEqual(hel["artwork"],"https:"+asset)
        self.assertEqual(hel["specialEdition"]["editionType"],"Collector's Edition")
        self.assertEqual(products.catalog_set_date('<p>Release Date: April 9, 2027</p>'),"2027-04-09")
        self.assertIsNone(products.catalog_set_date('<p>Release Date: April 9, 2027</p><p>Release Date: April 10, 2027</p>'))
        # Later decklist article reuses exact ID rather than creating a second deck.
        article = WIZARDS + "marvel-darkhold-destiny-commander-decklists"
        markup = '<div id="article-body"><p>Commander decks release on April 9, 2027.</p><deck-list deck-title="Lords of Hel"><main-deck>Example Commander\n99 Plains\n</main-deck></deck-list></main>'
        new,_=products.parse_product_page(markup,article,{"precons":rows,"sl":[]})
        self.assertEqual(new[0]["id"],hel["id"])
        self.assertEqual(new[0]["status"],"list_confirmed")

    def test_catalog_sync_retains_prior_snapshot_and_named_ids_on_partial_response(self):
        url = products.ORIGIN + "/en/products/marvel/marvel-darkhold-destiny"
        shop = f'<span>Coming Soon</span> Coming Soon <ul><li><a href="{url}">Marvel: Darkhold Destiny</a></li></ul><div data-ctf-id="exactEntry123" data-product-gallery-item-v="2.2.2"><article><span>Marvel: Darkhold Destiny</span><header>Lords of Hel Commander Deck</header><p>Token generation and sacrifice.</p></article></div>'
        prior = {"schema":1,"precons":[{"id":"precon:mdc:hel-existing","deck":"Lords of Hel","title":"Lords of Hel","source":url,"set":{"code":"mdc","name":"Darkhold Destiny Commander"},"released":"2027-04-09","status":"list_confirmed","list":[[1,"Hela"],[99,"Swamp"]]}],"sl":[]}
        def fetch(target):
            return shop if target==products.SHOP else "<p>Release Date: April 9, 2027</p>" if target==url else ""
        snapshot=products.sync(prior,fetch=fetch)
        row=next(r for r in snapshot["precons"] if r["id"]=="precon:mdc:hel-existing")
        self.assertEqual(row["status"],"list_confirmed")
        self.assertEqual(row["list"],prior["precons"][0]["list"])
        self.assertEqual(sum(r.get("deck")=="Lords of Hel" for r in snapshot["precons"]),1)

    def test_independent_expansion_without_precons_and_stable_id_on_date_change(self):
        url=products.ORIGIN+"/en/products/example-future"
        asset="https://images.ctfassets.net/s5n2t79q9icq/a/b/hero.jpg"
        shop=f'<span>Coming Soon</span> Coming Soon <ul><li><a href="{url}">Example Future</a></li></ul>'
        page=f'<meta property="og:image" content="{asset}"><p>Release Date: June 4, 2027</p>'
        def fetch(target):
            return shop if target==products.SHOP else page if target==url else ""
        def inspect(target):
            self.assertEqual(target,asset)
            return (1600,900,(0,0,1600,900))
        first=products.sync({},fetch=fetch,inspect=inspect)
        row=first["expansions"][0]
        self.assertEqual(row["id"],"expansion:example-future")
        self.assertEqual(row["released"],"2027-06-04")
        self.assertEqual(row["expansionArtwork"]["path"],asset)
        self.assertEqual(first["precons"],[])
        page=page.replace("June 4","June 11")
        second=products.sync(first,fetch=fetch,inspect=inspect)
        self.assertEqual(second["expansions"][0]["id"],row["id"])
        self.assertEqual(second["expansions"][0]["released"],"2027-06-11")
        page=page.replace("Release Date: June 11, 2027","Release date to be announced")
        self.assertEqual(products.sync(second,fetch=fetch,inspect=inspect)["expansions"][0]["released"],"2027-06-11")

    def test_normalized_box_bounds_and_source_hero_scope(self):
        url="https://images.ctfassets.net/s5n2t79q9icq/a/b/box.webp"
        frame=products.box_frame(url,(548,433,(160,37,387,394)))
        self.assertEqual(frame["bounds"],[160,37,387,394])
        self.assertEqual(frame["source"],url)
        self.assertIsNone(products.box_frame(url,(548,433,(500,37,700,394))))
        markup=f'<script><meta property="og:image" content="{url}"></script><meta property="og:image" content="https://untrusted.example/x.jpg">'
        self.assertEqual(list(filter(None,products.set_hero_candidates(markup))),[])
        hero=f'<div data-hero-slanted-box-v="1"><picture><img src="{url}"></picture></div>'
        self.assertEqual(next(products.set_hero_candidates(hero)),url)

    def test_expansion_original_quality_upgrade_and_last_good_retention(self):
        asset = "https://images.ctfassets.net/s5n2t79q9icq/a/b/hero.jpg"
        source = products.ORIGIN + "/en/products/example"
        compressed = asset + "?q=70"
        old = {"kind":"expansion", "path":compressed, "source":source,
               "width":1600, "height":900, "credit":"Publisher credit"}
        calls = []
        def inspect(url):
            calls.append(url)
            return (1920,1080,(0,0,1920,1080)) if url == asset else (1600,900,(0,0,1600,900))
        best = products.measured_expansion_art([old],old,inspect)
        self.assertEqual(best["path"],asset)
        self.assertEqual((best["width"],best["height"]),(1920,1080))
        self.assertTrue(best["qualityVerified"])
        self.assertEqual(best["credit"],old["credit"])
        self.assertEqual(calls,[asset])
        thumb = {**old,"path":asset.replace("hero","thumb")}
        def unavailable(url):
            if "thumb" in url:
                return (960,540,(0,0,960,540))
            raise OSError("source unavailable")
        self.assertEqual(products.measured_expansion_art([thumb],best,unavailable),best)
        newer = {**old,"path":asset.replace("hero","new")}
        refreshed = products.measured_expansion_art([newer],best,lambda url:(1920,1080,(0,0,1920,1080)))
        self.assertEqual(refreshed["path"],newer["path"])
        self.assertIsNone(products.exact_original_variant(asset+"?token=secret"))
        self.assertIsNone(products.exact_original_variant(asset+"?fit=crop&w=500"))
        self.assertIsNone(products.exact_original_variant("https://media.wizards.com/x.jpg?q=70"))

    def test_expansion_chooses_measured_source_not_claimed_dimensions(self):
        source = products.ORIGIN + "/en/products/example"
        small = "https://media.wizards.com/small.jpg"
        large = "https://media.wizards.com/large.jpg"
        html = f'<div data-hero-slanted-box-v="1"><picture><img src="{small}" srcset="{small} 960w, {large} 1920w"></picture></div>'
        def inspect(url):
            return (1920,1080,(0,0,1920,1080)) if url == large else (960,540,(0,0,960,540))
        row = products.expansion_record(source,"Example","2027-06-04",html,[],[],inspect)
        self.assertEqual(row["expansionArtwork"]["path"],large)
        self.assertEqual(row["expansionArtwork"]["width"],1920)
        self.assertTrue(row["expansionArtwork"]["qualityVerified"])

    def test_exact_announcement_replaces_larger_empty_backdrop_with_reviewed_art(self):
        product, approved=next(iter(products.REVIEWED_SET_ART.items()))
        source,asset=approved["source"],approved["path"]
        label="Marvel: Darkhold Destiny"
        backdrop="https://media.wizards.com/purple.webp"
        article=f'<title>Marvel: Darkhold Destiny Emerges April 2027</title><meta property="og:image" content="{asset}"><div id="article-body"><h1>Marvel: Darkhold Destiny Emerges April 2027</h1><a href="{product}">Product</a></main>'
        page=f'<div data-hero-slanted-box-v="1"><picture><img src="{backdrop}"></picture></div>'
        previous={"source":product,"id":"expansion:mdd","expansionArtwork":{"kind":"expansion","path":backdrop,"source":product,"width":2400,"height":1350,"qualityVerified":True}}
        def inspect(url):
            if url==asset:
                return (1920,1080,(0,0,1920,1080))
            return products.ImageInspection((2400,1350,(0,0,2400,1350)),{"detail":0,"central":0,"focus":[50,50]})
        row=products.expansion_record(product,label,"2027-04-09",page,[],[previous],inspect,[(source,article)])
        art=row["expansionArtwork"]
        self.assertEqual(art["path"],asset)
        self.assertEqual(art["credit"],approved["credit"])
        self.assertEqual(art["artworkFocus"],[50,37])
        self.assertTrue(art["artworkComposition"]["reviewed"])
        # Not accepted on an article that doesn't link the exact set.
        for unrelated in [article.replace(product,products.ORIGIN+"/en/products/other"),
                          article.replace("Marvel: Darkhold Destiny","Different Expansion")]:
            self.assertEqual(products.announcement_art(unrelated,source,product,label),[])
        # Keep last verified art on an outage instead of showing the old blank backdrop.
        kept=products.expansion_record(product,label,"2027-04-09",page,[],[row],inspect,[])
        self.assertEqual(kept["expansionArtwork"],art)

    def test_expansion_attribution_retries_without_replacing_cached_art(self):
        source = products.ORIGIN + "/en/products/example"
        article = products.ORIGIN + "/en/news/feature/collecting-example"
        asset = "https://images.ctfassets.net/s5n2t79q9icq/a/b/hero.jpg"
        hero = f'<div data-hero-slanted-box-v="1"><picture><img src="{asset}"></picture></div>'
        profile = {"detail": 10, "central": .7, "focus": [46,32]}
        def measure(url):
            return products.ImageInspection((1920,1080,(0,0,1920,1080)),profile)
        first=products.expansion_record(source,"Example","2027-06-04",hero,[],[],measure)
        self.assertNotIn("credit",first["expansionArtwork"])
        body=f'<figure><img src="{asset}?q=80"><figcaption>Art by: Zoë O’Neil</figcaption></figure>'
        def never_measure(url):
            self.fail("Attribution retry must not redownload measured artwork")
        updated=products.expansion_record(source,"Example","2027-06-04",hero,[],[first],never_measure,[(article,body)])
        art=updated["expansionArtwork"]
        self.assertEqual(art["credit"],"Illustrated by Zoë O’Neil")
        self.assertEqual(art["creditSource"],article)
        self.assertEqual({k:v for k,v in art.items() if k not in {"credit","creditSource"}},first["expansionArtwork"])
        self.assertEqual(products.expansion_record(source,"Example","2027-06-04",hero,[],[updated],never_measure)["expansionArtwork"],art)
        other=asset.replace("hero","new")
        swapped=products.expansion_record(source,"Example","2027-06-04",hero.replace(asset,other),[],[updated],measure,[(article,body)])
        self.assertEqual(swapped["expansionArtwork"]["path"],other)
        self.assertNotIn("credit",swapped["expansionArtwork"])

    def test_reviewed_embedded_credit_is_exact_and_does_not_change_framing(self):
        path, (credit, source) = next(iter(products.REVIEWED_ART_CREDITS.items()))
        art = {"path":path,"source":source,"artworkFocus":[50,49],"width":1920,"height":1080}
        result = products.apply_expansion_credit(art, [], [])
        self.assertEqual(result, {**art,"credit":credit,"creditSource":source})
        self.assertNotIn("credit", products.apply_expansion_credit({**art,"path":path.replace("1920x1080","1280x720")},[],[]))

    def test_artist_evidence_requires_exact_single_image_and_explicit_name(self):
        asset="https://media.wizards.com/hero.jpg"
        other="https://media.wizards.com/other.jpg"
        markup=f"""
        <p>Art by: Page Author</p>
        <figure><img src="{asset}"><img src="{other}"><figcaption>Art by Multi Image</figcaption></figure>
        <figure><img src="{other}"><figcaption>Illustrated by Other Artist</figcaption></figure>
        <script>"<img src='{asset}' alt='Art by Fake Name'>"</script>
        <img src="{asset}" alt="Artist: Unknown">
        """
        credits=products.exact_image_credits(markup)
        self.assertNotIn(asset,credits)
        self.assertEqual(credits[other],{"Illustrated by Other Artist"})
        adjacent=f'<p><img src="{asset}"></p><p><em>Illustration by: A. B. Artist</em></p>'
        self.assertEqual(products.exact_image_credits(adjacent)[asset],{"Illustrated by A. B. Artist"})
        self.assertIsNone(products.normalize_artist_credit("Art by: Wizards of the Coast"))
        self.assertIsNone(products.normalize_artist_credit("By: Article Author"))
        self.assertEqual(products.normalize_artist_credit("Set artwork | Illustrated by MAKORON"),"Illustrated by MAKORON")
        art={"path":asset,"source":products.ORIGIN+"/en/products/example"}
        conflict=f'<img src="{asset}" alt="Art by Alice Artist" title="Art by Bob Artist">'
        self.assertNotIn("credit",products.apply_expansion_credit(art,[],[(art["source"],conflict)]))
        self.assertEqual(products.apply_expansion_credit(art,[],[(art["source"],adjacent)])["credit"],"Illustrated by A. B. Artist")

    def test_composition_measures_detail_and_keeps_focal_position_bounded(self):
        flat=products.composition_profile([(50,20,100)]*(64*36),64,36)
        self.assertEqual(flat["detail"],0)
        self.assertEqual(flat["focus"],[50,50])
        pixels=[(220,180,90) if 10<x<43 and 5<y<24 and (x//3+y//3)%2 else (15,25,30)
                for y in range(36) for x in range(64)]
        profile=products.composition_profile(pixels,64,36)
        self.assertGreater(profile["detail"],4)
        self.assertGreater(profile["central"],.45)
        self.assertTrue(all(25<=n<=75 for n in profile["focus"]))

    def test_announcement_quality_gates_and_stable_identity(self):
        source=products.ORIGIN+"/en/news/announcements/example-first-look"
        product=products.ORIGIN+"/en/products/example"
        asset="https://media.wizards.com/example_1920x1080.jpg"
        backdrop="https://media.wizards.com/hero.webp"
        article=f'<title>Example First Look</title><meta property="og:image" content="{asset}"><div id="article-body"><h1>Example First Look</h1><a href="{product}">Product</a></main>'
        page=f'<div data-hero-slanted-box-v="1"><picture><img src="{backdrop}"></picture></div>'
        def measure(url):
            if url==asset:
                return products.ImageInspection((1920,1080,(0,0,1920,1080)),{"detail":12,"central":.65,"focus":[46,32]})
            return products.ImageInspection((2400,1350,(0,0,2400,1350)),{"detail":0,"central":0,"focus":[50,50]})
        row=products.expansion_record(product,"Example","2027-06-04",page,[],[],measure,[(source,article)])
        self.assertEqual(row["expansionArtwork"]["path"],asset)
        self.assertEqual(row["expansionArtwork"]["artworkFocus"],[46,32])
        self.assertEqual(row["expansionArtwork"]["artRole"],"announcement")
        def unverified(url):
            return (960,540,(0,0,960,540))
        self.assertEqual(products.expansion_record(product,"Example","2027-06-05",page,[],[row],unverified,[])["expansionArtwork"],row["expansionArtwork"])

    def test_hosted_jpeg_decoder_measures_real_pixels_without_pillow(self):
        decoder=shutil.which("magick") or shutil.which("convert")
        if not decoder:
            self.skipTest("stock image decoder unavailable")
        # Original 1280x720 synthetic source, not a header-only mock.
        image=subprocess.run([decoder,"-size","1280x720","xc:#161e35",
            "-fill","#d7b84a","-draw","rectangle 300,120 780,420",
            "-fill","#ac321d","-draw","rectangle 520,180 900,380","jpeg:-"],
            check=True,stdout=subprocess.PIPE).stdout
        with patch.dict("sys.modules",{"PIL":None}):
            inspected=products.image_geometry(image)
            self.assertEqual(tuple(inspected),(1280,720,(0,0,1280,720)))
            self.assertGreater(inspected.composition["detail"],0)
            self.assertTrue(all(25<=v<=75 for v in inspected.composition["focus"]))
            # Missing decoders leave geometry only, never invented focus.
            with patch.object(products.shutil,"which",return_value=None):
                self.assertIsNone(products.image_geometry(image).composition)

    def test_existing_landscape_keeps_approved_position_when_first_measured(self):
        source=products.ORIGIN+"/en/products/example"
        path="https://media.wizards.com/example.jpg"
        old={"kind":"expansion","source":source,"path":path,"width":1600,"height":1080,
             "qualityVerified":True,"artRole":"backdrop"}
        candidate=dict(old)
        def inspect(url):
            return products.ImageInspection((1600,1080,(0,0,1600,1080)),
                {"detail":10,"central":.57,"focus":[65,28]})
        best=products.measured_expansion_art([candidate],old,inspect)
        self.assertEqual(best["artworkComposition"]["focus"],[65,28])
        self.assertEqual(best["artworkFocus"],[50,50])

    def test_contentful_sample_is_analysis_only_and_must_preserve_source_geometry(self):
        path="https://images.ctfassets.net/s5n2t79q9icq/a/b/example.jpg"
        raw=b"\xff\xd8example"
        sample=b"RIFF1234WEBPsample"
        profile={"detail":13,"central":.6,"focus":[46,37]}
        def read(url,exact_path=False):
            calls.append((url,exact_path))
            return sample if exact_path else raw
        calls=[]
        original=products.ImageInspection((1600,1080,(0,0,1600,1080)))
        measured=products.ImageInspection((640,432,(0,0,640,432)),profile)
        with patch.object(products,"read_artwork",side_effect=read), \
             patch.object(products,"image_geometry",return_value=original), \
             patch.object(products,"webp_geometry",return_value=measured):
            art=products.inspect_artwork(path)
            self.assertEqual(tuple(art),tuple(original))
            self.assertEqual(art.composition,profile)
            self.assertEqual(calls,[(path,False),(path+"?fm=webp&w=640&q=100",True)])
            calls.clear()
            # No unapproved rewrites of a cropped/signed or non-Contentful URL.
            for other in [path+"?fit=crop&w=500", "https://media.wizards.com/source.jpg"]:
                self.assertIsNone(products.inspect_artwork(other).composition)
            self.assertFalse(any(exact for _,exact in calls))
        with patch.object(products,"read_artwork",side_effect=read), \
             patch.object(products,"image_geometry",return_value=original), \
             patch.object(products,"webp_geometry",return_value=products.ImageInspection((640,480,(0,0,640,480)),profile)):
            self.assertIsNone(products.inspect_artwork(path).composition)

    def test_exact_box_resolution_improvement_and_downgrade_retention(self):
        old = "https://images.ctfassets.net/s5n2t79q9icq/a/b/box.webp"
        new = old.replace("box","updated")
        prev = {"id":"precon:example","artwork":old,
                "artworkFrame":products.box_frame(old,(548,432,(160,37,388,395)))}
        row = {**prev,"artwork":new}
        products.measured_box_artwork(row,prev,lambda _: (1096,864,(320,74,776,790)))
        self.assertEqual(row["artwork"],new)
        self.assertEqual(row["artworkFrame"]["width"],1096)
        small = {**row,"artwork":old}
        products.measured_box_artwork(small,row,lambda _: (548,432,(160,37,388,395)))
        self.assertEqual(small["artwork"],new)
        failed = {**row,"artwork":old}
        def fail(_):
            raise OSError("publisher unavailable")
        products.measured_box_artwork(failed,row,fail)
        self.assertEqual(failed["artwork"],new)
        self.assertEqual(failed["artworkFrame"],row["artworkFrame"])
        variant = {**prev,"artwork":old+"?q=70"}
        products.measured_box_artwork(variant,prev,lambda _: (548,432,(160,37,388,395)))
        self.assertEqual(variant["artwork"],old)

    def test_shared_release_lifecycle_contract(self):
        subprocess.run(["node",str(path.parent.parent / "tests/release-lifecycle.test.cjs")],check=True)


if __name__=="__main__":
    unittest.main()
