from pathlib import Path
import datetime as dt
import email.message
import gzip
from contextlib import redirect_stderr
import importlib.util
import json
import io
import os
import shutil
import subprocess
import textwrap
import sys
import tempfile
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
    def test_publish_job_requires_the_protected_main_ref(self):
        workflow=Path(".github/workflows/card-data-sync.yml").read_text()
        self.assertRegex(workflow,r"(?m)^jobs:\n  publish:\n    if: github[.]ref == 'refs/heads/main'\n")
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
        for pages in ([page(["a"],False,2)],[page(["a"],True,2),page(["a"],False,2)]):
            with patch.object(sync,"get_json",side_effect=pages) as get, patch.object(sync.time,"sleep"):
                with self.assertRaises(ValueError):
                    list(sync.search("fixture"))
            self.assertEqual(get.call_count, len(pages))
        changing = [page(["a"],True,2),page(["b"],False,3)]
        with patch.object(sync,"get_json",side_effect=changing * 2) as get, patch.object(sync.time,"sleep"):
            with self.assertRaisesRegex(ValueError,"partial page"):
                list(sync.search("fixture"))
        self.assertEqual(get.call_count, 4)
    def test_changed_pagination_restarts_from_first_page_without_carrying_rows(self):
        initial = [page(["obsolete"], True, 2), page(["inconsistent"], False, 3)]
        stable = [page(["exact-a"], True, 2), page(["exact-b"], False, 2)]
        with patch.object(sync, "get_json", side_effect=initial + stable) as get, patch.object(sync.time, "sleep") as sleep:
            self.assertEqual([row["id"] for row in sync.search("fixture")], ["exact-a", "exact-b"])
        self.assertEqual(get.call_count, 4)
        self.assertEqual(get.call_args_list[0], get.call_args_list[2])
        self.assertEqual(get.call_args_list[1], get.call_args_list[3])
        self.assertTrue(any(call.args[0] >= 1 for call in sleep.call_args_list))

    def test_unstable_retry_raises_before_exposing_any_rows(self):
        attempt = [page(["partial"], True, 2), page([], True, 2)]
        with patch.object(sync, "get_json", side_effect=attempt * 2) as get, patch.object(sync.time, "sleep"):
            with self.assertRaisesRegex(ValueError, "partial page"):
                next(sync.search("fixture"))
        self.assertEqual(get.call_count, 4)

    def test_changed_and_empty_pages_report_distinct_redacted_metadata(self):
        first = sync.SearchPage(page(["must-not-log-first-id"], True, 2))
        first.cache_age_seconds = 21600
        changed = sync.SearchPage(page(["must-not-log-second-id"], False, 3))
        changed.cache_age_seconds = 54576
        empty = sync.SearchPage(page([], True, 2))
        empty.cache_age_seconds = None
        log = io.StringIO()
        with patch.object(sync, "get_json", side_effect=[first, changed, first, empty]), \
             patch.object(sync.time, "sleep"), redirect_stderr(log):
            with self.assertRaisesRegex(ValueError, "nonterminal_empty; page=2 expected_total=2 actual_total=2 page_count=0 has_more=true first_age_s=21600 page_age_s=None") as err:
                next(sync.search("do-not-log-query"))
        self.assertIn("total_changed; page=2 expected_total=2 actual_total=3 page_count=1 has_more=false first_age_s=21600 page_age_s=54576", log.getvalue())
        for secret in ("must-not-log", "do-not-log-query"):
            self.assertNotIn(secret, log.getvalue() + str(err.exception))

    def test_search_cache_age_is_response_metadata_only_and_bounded(self):
        for header, expected in (("54576", 54576), ("", None), ("99999999", None), ("example; untrusted", None)):
            response = io.StringIO(json.dumps({**page(["a"], False, 1), "cache_age_seconds": "provider-body-value"}))
            response.headers = {"Age": header}
            with patch.object(sync, "request", return_value=response):
                result = sync.get_json(sync.API + "/cards/search")
            self.assertEqual(result.cache_age_seconds, expected)

    def test_exhausted_pagination_retry_cannot_write_a_generation(self):
        unstable = [{**page([], True, 2), "data": [card(0, 44)]}, page([], True, 2)]
        with patch.object(sync, "get_json", side_effect=unstable * 3), \
             patch.object(sync, "write_json") as write, patch.object(sync.time, "sleep"), \
             patch.object(sys, "argv", ["sync", "unused-publish", "--date", today.isoformat()]):
            with self.assertRaisesRegex(ValueError, "partial page"):
                sync.main()
            write.assert_not_called()

    def test_changed_global_search_recovers_only_complete_disjoint_windows(self):
        def result(*cards):
            return {**page([], False, len(cards)), "data": list(cards)}

        unstable = [page(["discarded"], True, 2), page(["different-page"], False, 3)]
        oldest, midpoint = card(0, 44), card(1, 22)
        newer, newest = card(2, 21), card(3, 0)
        far_future = card(4, -450, reprint=False)
        with patch.object(sync, "get_json", side_effect=unstable * 2 +
                         [result(oldest, midpoint), result(newer, newest), result(far_future)]) as get, \
             patch.object(sync.time, "sleep") as sleep:
            rows = list(sync.search("game:paper date>=2026-11-02", recovery_day=today))
        self.assertEqual(rows, [oldest, midpoint, newer, newest, far_future])
        queries = [sync.urllib.parse.parse_qs(sync.urllib.parse.urlsplit(c.args[0]).query)["q"][0]
                   for c in get.call_args_list[-3:]]
        self.assertEqual(queries, ["game:paper date>=2026-11-02 date<=2026-11-24",
                                  "game:paper date>=2026-11-25 date<=2026-12-16",
                                  "game:paper date>2026-12-16"])
        self.assertEqual(sum(c.args == (0.15,) for c in sleep.call_args_list), get.call_count - 1)
        self.assertEqual(sync.card_changes(rows[:-1], today)["prints"],
                         sync.card_changes([oldest, midpoint, newer, newest], today)["prints"])

    def test_recovery_rejects_cross_window_id_and_out_of_window_data_before_any_yield(self):
        def result(c):
            return {**page([], False, 1), "data": [c]}

        unstable = [page(["discarded"], True, 2), page(["different-page"], False, 3)]
        valid = card(0, 22)
        for second, message in [
            (card(0, 21), "repeated an exact printing"),
            (card(1, 22), "outside its date window"),
        ]:
            with patch.object(sync, "get_json", side_effect=unstable * 2 +
                             [result(valid), result(second)]) as get, patch.object(sync.time, "sleep"):
                with self.assertRaisesRegex(ValueError, message):
                    next(sync.search("fixture", recovery_day=today))
            self.assertEqual(get.call_count, 6)

    def test_only_confirmed_provider_page_one_no_matches_may_be_empty(self):
        no_matches = {"object":"error", "status":404, "code":"not_found",
                      "details":"Your query didn’t match any cards."}

        def failure(payload):
            return sync.urllib.error.HTTPError("https://api.scryfall.com/cards/search", 404,
                                              "Not Found", {}, io.BytesIO(json.dumps(payload).encode()))

        for payload, expected in [
            (no_matches, True),
            ({**no_matches, "warnings":["syntax warning"]}, False),
            ({**no_matches, "details":"Not Found"}, False),
        ]:
            with patch.object(sync, "get_json", side_effect=failure(payload)):
                scan = sync._search_pages("fixture", sync.SearchBudget(), allow_initial_empty=True)
                if expected:
                    self.assertEqual(list(scan), [])
                else:
                    with self.assertRaises(sync.urllib.error.HTTPError):
                        list(scan)
        with patch.object(sync, "get_json", side_effect=[page(["a"], True, 2), failure(no_matches)]), \
             patch.object(sync.time, "sleep"):
            with self.assertRaises(sync.urllib.error.HTTPError):
                list(sync._search_pages("fixture", sync.SearchBudget(), allow_initial_empty=True))

    def test_spent_budget_stops_the_fallback_before_more_requests(self):
        unstable = [page(["discarded"], True, 2), page([], True, 2)]
        with patch.object(sync, "get_json", side_effect=unstable * 2) as get, \
             patch.object(sync.SearchBudget, "MAX_REQUESTS", 4), patch.object(sync.time, "sleep"):
            with self.assertRaisesRegex(ValueError, "bounded request budget"):
                next(sync.search("fixture", recovery_day=today))
        self.assertEqual(get.call_count, 4)

    def test_recovers_missing_preview_only_from_the_current_exact_source(self):
        preview = card(0, -60, reprint=False, set_name="Fixture",
                       type_line="Sorcery", color_identity=["B"],
                       preview={"previewed_at": today.isoformat()})
        previous = sync.card_changes([{**preview, "oracle_text": "Stale cached text"}], today)
        current = sync.card_changes([], today)
        with patch.object(sync, "request", return_value=io.StringIO(json.dumps({
            "object":"list", "data":[{**preview, "oracle_text": "Verified current text"}],
            "not_found":[]
        }))) as lookup, patch.object(sync.time, "sleep"):
            sync.reconcile_retained_previews(current, previous, today)
        self.assertEqual(current["previews"][0]["card"]["ot"], "Verified current text")
        self.assertEqual(json.loads(lookup.call_args.kwargs["body"]), {"identifiers":[{"id":preview["id"]}]})
        self.assertEqual(previous["previews"][0]["card"]["ot"], "Stale cached text")
        with patch.object(sync, "request") as lookup:
            sync.reconcile_retained_previews(current, previous, today)
            sync.reconcile_retained_previews(sync.card_changes([], today), previous, today + dt.timedelta(days=91))
            lookup.assert_not_called()

    def test_recovered_preview_cannot_replace_oracle_identity_or_missing_eligibility(self):
        preview = card(0, -60, reprint=False, set_name="Fixture",
                       type_line="Sorcery", color_identity=["B"],
                       preview={"previewed_at": today.isoformat()})
        previous = sync.card_changes([preview], today)
        for exact_card in ({**preview, "oracle_id":"different-oracle"}, {**preview, "reprint":True}):
            current = sync.card_changes([], today)
            with patch.object(sync, "request", return_value=io.StringIO(json.dumps({
                "object":"list", "data":[exact_card], "not_found":[]
            }))), patch.object(sync.time, "sleep"):
                with self.assertRaisesRegex(ValueError, "failed exact eligibility or identity; retained prior feed"):
                    sync.reconcile_retained_previews(current, previous, today)
            self.assertFalse(current["previews"])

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


class OfficialCoverageAudit(unittest.TestCase):
    def setUp(self):
        pspec = importlib.util.spec_from_file_location("official_products",Path("scripts/sync-official-products.py"))
        products = importlib.util.module_from_spec(pspec)
        pspec.loader.exec_module(products)
        _, drops = products.parse_product_page(
            "<title>Secret Lair Example</title><div id='article-body'>"
            "<p>This Superdrop launches on December 16, 2026.</p>"
            "<a href='https://secretlair.wizards.com/us/en/example'>Store</a>"
            "<h2>Secret Lair: Test Drop</h2><ul><li>1x Renamed Card (Exact Art)</li>"
            "<li>1x Test Token</li><li>Foil: $39.99 USD</li></ul></main>",
            "https://magic.wizards.com/en/news/announcements/secret-lair-example",
            {"precons": [], "sl": []})
        self.assertEqual(len(drops), 1)
        self.drop = drops[0]
        self.doom = {**read("data/printing-release-checklist.json")["releases"][0], "start": today.isoformat()}
        self.doom.pop("printings")
        self.official = {"schema": 1, "sl": [self.drop, self.doom]}

    def test_wholly_missing_product_surfaces_without_promoting_names(self):
        feed = sync.card_changes(provider, today)
        reports = {p["id"]: p for p in sync.audit_official_printing_coverage(self.official, feed, today)["products"]}
        self.assertEqual(reports[self.doom["id"]]["status"], "checked-exacts-complete")
        missing = reports[self.drop["id"]]
        self.assertEqual(missing["status"], "contents-known-exacts-unverified")
        self.assertEqual((missing["listedNames"], missing["literalNamesMatchedOnReleaseDate"]), (2,0))
        with_name = dict(provider[0], name="Renamed Card (Exact Art)")
        diagnostic = next(p for p in sync.audit_official_printing_coverage(
            {"schema":1,"sl":[self.drop]}, sync.card_changes([with_name],today),today)["products"]
            if p["id"] == self.drop["id"])
        self.assertEqual(diagnostic["literalNamesMatchedOnReleaseDate"],1)
        self.assertEqual(diagnostic["status"],"contents-known-exacts-unverified")
        self.assertIsNone(diagnostic["missingCheckedPrintings"])

    def test_missing_official_product_still_reports_the_missing_exact(self):
        feed = sync.card_changes(provider[1:], today)
        report, = sync.audit_official_printing_coverage({"schema": 1, "sl": []}, feed, today)["products"]
        self.assertEqual((report["id"], report["source"]), (self.doom["id"], self.doom["source"]))
        self.assertEqual((report["status"], report["checkedPrintings"], report["missingCheckedPrintings"]),
                         ("checked-exacts-missing", 17, 1))
        self.assertFalse(report["officialSnapshotPresent"])

    def test_missing_official_product_does_not_label_complete_feed_missing(self):
        feed = sync.card_changes(provider, today)
        report, = sync.audit_official_printing_coverage({"schema": 1, "sl": []}, feed, today)["products"]
        self.assertEqual((report["id"], report["status"], report["checkedPrintings"], report["missingCheckedPrintings"]),
                         (self.doom["id"], "checked-exacts-complete", 17, 0))
        self.assertFalse(report["officialSnapshotPresent"])
        self.assertEqual((report["listedNames"], report["literalNamesMatchedOnReleaseDate"]), (0, 0))

    def test_wrong_finish_and_art_are_missing_exact_coverage(self):
        wrong = [{**provider[0],"finishes":["foil"]}, {**provider[1],"illustration_id":provider[0]["illustration_id"]}, *provider[2:]]
        product = sync.audit_official_printing_coverage(
            {"schema":1,"sl":[self.doom]},sync.card_changes(wrong,today),today)["products"][0]
        self.assertEqual(product["status"],"checked-exacts-missing")
        self.assertEqual(product["missingCheckedPrintings"],2)
        legacy = sync.card_changes(provider,today)
        legacy["prints"][0] = legacy["prints"][0][:10]
        report = sync.audit_official_printing_coverage({"schema":1,"sl":[self.doom]},legacy,today)["products"][0]
        self.assertEqual(report["missingCheckedPrintings"],1)

    def test_feed_guards_and_noneligible_sources(self):
        feed = sync.card_changes(provider,today)
        invalid = {"schema":1,"sl":[
            {**self.drop,"source":"https://lookalike.invalid/en/news/example"},
            {**self.drop,"start":(today + dt.timedelta(days=1)).isoformat()},
            {**self.drop,"start":(today - dt.timedelta(days=45)).isoformat()}]}
        with patch.object(sync, "expected_printings", return_value={}):
            self.assertEqual(sync.audit_official_printing_coverage(invalid,feed,today)["products"],[])
        for bad in ({**feed,"asOf":"invalid"}, {**feed,"prints":[feed["prints"][0]]*2}):
            with self.assertRaises(ValueError):
                sync.audit_official_printing_coverage(self.official,bad,today)

    def test_cli_reads_only_even_if_new_drop_absent(self):
        out, err = io.StringIO(), io.StringIO()
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            official, releases = root/"official.json", root/"releases.json"
            official.write_text(json.dumps({"schema": 1, "sl": []}))
            releases.write_text(json.dumps(sync.card_changes([],today)))
            before={p.name:p.read_bytes() for p in root.iterdir()}
            with patch.object(sys, "argv", ["audit", str(root), "--audit-official-products", str(official), "--date", today.isoformat()]), patch("sys.stdout", out), patch("sys.stderr", err), patch.dict(os.environ, {"GITHUB_ACTIONS": "true"}), patch.object(sync, "request", side_effect=AssertionError("audit made a request")):
                sync.main()
            self.assertEqual({p.name:p.read_bytes() for p in root.iterdir()},before)
            report, = json.loads(out.getvalue())["products"]
            self.assertFalse(report["officialSnapshotPresent"])
            self.assertIn("::warning::Official product snapshot omitted 1 reviewed release", err.getvalue())


@unittest.skipUnless(shutil.which("git") and shutil.which("bash"), "workflow replay needs git and Bash")
class FailedPublicationAudit(unittest.TestCase):
    def test_failed_publication_reports_retained_snapshot_or_exact_unavailable_reason(self):
        workflow = Path(".github/workflows/card-data-sync.yml").read_text()
        step = workflow.split("      - name: Observe independently announced drops", 1)[1]
        self.assertIn("!cancelled() && steps.checkout.outcome == 'success'", step)
        self.assertNotIn("if: success()", step)
        self.assertNotIn("continue-on-error", workflow)
        observe = textwrap.dedent(step.split("        run: |\n", 1)[1])
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            remote = root / "remote"
            client = root / "client"
            tmpdir = root / "runner"
            tmpdir.mkdir()
            def git(path, *args, source=None):
                return subprocess.check_output(["git", "-C", str(path), *args], input=source,
                                               text=True, stderr=subprocess.DEVNULL).strip()

            remote.mkdir()
            client.mkdir()
            git(remote, "init", "--bare")
            git(client, "init")
            git(client, "remote", "add", "origin", str(remote))
            git(client, "config", "user.name", "EverCraft QA")
            git(client, "config", "user.email", "qa@example.invalid")

            def publish_fixture(branch, name, payload):
                (client / name).write_text(json.dumps(payload), encoding="utf-8")
                git(client, "add", name)
                git(client, "commit", "-m", "disposable " + name)
                (client / name).unlink()
                revision = git(client, "rev-parse", "HEAD")
                git(client, "push", "origin", f"{revision}:refs/heads/{branch}")
                return revision

            # Match the publisher's calendar, not the Actions runner's UTC day.
            now = dt.datetime.now(sync.ZoneInfo("America/Chicago")).date()
            # Five exact canonical prints; one literal title and an ineligible
            # token do not certify a six-name marketing list.
            retained = sync.card_changes([
                dict(c, name=name, collector_number=str(2926+i), released_at=now.isoformat())
                for i, (c, name) in enumerate(zip(provider, ("Mythos of Snapdax", "Halo Fountain",
                    "Sol Ring", "Perch Protection", "Tireless Provisioner")))
            ], now)
            old = publish_fixture("card-data", "releases.json", retained)
            confirmed = {"id":"spice-controlled","start":now.isoformat(),
                         "source":"https://magic.wizards.com/en/news/announcements/secret-lair-my-arrakis-my-superdrop",
                         "listedCards":[{"n":name} for name in ("Spice named one", "Halo Fountain as Water of Life",
                            "Spice named three", "Spice named four", "Tireless Provisioner", "Spice Token")]}
            pr = publish_fixture("product-data", "products.json", {"schema":1,"sl":[confirmed]})
            for name in ("scripts", "data"):
                (client / name).mkdir()
            shutil.copyfile("scripts/sync-card-data.py", client / "scripts/sync-card-data.py")
            shutil.copyfile("data/printing-release-checklist.json", client / "data/printing-release-checklist.json")
            summary = root / "summary"
            env = dict(os.environ, PUBLISH_OUTCOME="failure", PREVIOUS_CARD_REVISION=old,
                       GITHUB_STEP_SUMMARY=str(summary), TMPDIR=str(tmpdir))
            refs = git(remote, "show-ref")
            def audit(overrides=None):
                return json.loads(subprocess.check_output(["bash", "-c", observe], cwd=client,
                    env={**env, **(overrides or {})}, text=True, stderr=subprocess.DEVNULL))
            report = audit()
            self.assertEqual((report["auditState"], report["publicationOutcome"],
                report["cardDataRevision"], report["productDataRevision"]), ("retained-last-good", "failure", old, pr))
            spice = next(p for p in report["products"] if p["id"] == confirmed["id"])
            self.assertEqual((spice["literalNamesMatchedOnReleaseDate"], spice["listedNames"]), (1, 6))
            self.assertEqual(spice["status"], "contents-known-exacts-unverified")
            self.assertIsNone(spice["missingCheckedPrintings"])
            self.assertEqual(audit({"PREVIOUS_CARD_REVISION":"f"*40})["auditState"],
                             "public-ref-not-confirmed-for-this-run")
            exact = audit({"PUBLISH_OUTCOME":"success", "VERIFIED_CARD_REVISION":old})
            self.assertEqual((exact["auditState"], exact["verifiedCardDataRevision"]), ("publisher-succeeded", old))
            swapped = audit({"PUBLISH_OUTCOME":"success", "VERIFIED_CARD_REVISION":pr})
            self.assertEqual((swapped["auditState"], swapped["verifiedCardDataRevision"],
                swapped["cardDataRevision"]), ("public-ref-not-confirmed-for-this-run", pr, old))
            self.assertEqual(git(remote, "show-ref"), refs)
            git(remote, "update-ref", "-d", "refs/heads/product-data")
            unavailable = audit()
            self.assertEqual((unavailable["auditState"], unavailable["publicationOutcome"],
                unavailable["cardDataRevision"], unavailable["productDataRevision"],
                unavailable["unavailableReason"]), ("unavailable", "failure", old, None, "product-data ref missing"))
            self.assertIn("retained-last-good; publisher failure", summary.read_text())
            self.assertIn("unavailable; publisher failure", summary.read_text())
            self.assertIn("::warning::Printing coverage audit unavailable", observe)


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import build_commander_artwork as art
TODAY = dt.date(2026, 12, 18)
NOW = dt.datetime(2026, 12, 18, 23, tzinfo=dt.timezone.utc)
UPDATED = dt.datetime(2026, 12, 18, 22, 6, 38, 470000, tzinfo=dt.timezone.utc)
KEYTIME = "20261218220638"

def art_identifier(i):
    return f"{i:08x}-0000-4000-8000-{i:012x}"

def art_rendition(printing, segment="art_crop", kind="jpg"):
    return f"https://cards.scryfall.io/{segment}/front/{printing[0]}/{printing[1]}/{printing}.{kind}"

def art_card(i, oracle=100, illustration=200, **changes):
    printing = art_identifier(i)
    return dict(object="card", id=printing, name="Gisa Test", oracle_id=art_identifier(oracle),
                illustration_id=art_identifier(illustration), artist="Fixture Artist",
                image_uris={"art_crop": art_rendition(printing) + "?1789752353"},
                games=["paper"], digital=False, layout="normal",
                legalities={"commander": "legal"}, released_at=TODAY.isoformat(),
                type_line="Legendary Creature — Human", set="tst", lang="en") | changes

def art_approval(i=1, oracle=100, illustration=200, name="gisa-test"):
    printing = art_identifier(i)
    return dict(sourcePrintId=printing, oracleId=art_identifier(oracle), face="front",
                illustrationId=art_identifier(illustration), artist="Fixture Artist",
                credit="Art by Fixture Artist", copyright="© Wizards of the Coast LLC",
                sourceUrl=art_rendition(printing, "art", "webp"),
                sourceRecordUrl=f"https://api.scryfall.com/cards/{printing}",
                publisherEvidenceUrl="https://magic.wizards.com/en/news/feature/fixture",
                scope="existing-public-cover-approved", sha256="7" * 64,
                contentType="image/webp", clean=True, commanderSlug=name)

def art_registry(*more, held=()):
    return dict(schemaVersion=1, reviewedAssets=[art_approval(), *more], heldExamples=list(held),
                heldSetCodes=[])

def bulk_metadata():
    return dict(object="bulk_data", type="default_cards", updated_at=UPDATED.isoformat(),
                jsonl_download_uri=f"https://data.scryfall.io/default-cards/default-cards-{KEYTIME}.jsonl.gz")

def art_build(rows, policy=None, **kwargs):
    return json.loads(art.compile_manifest(iter(rows), policy or art_registry(), UPDATED, TODAY,
                                           minimum_rows=1, minimum_eligible=1, **kwargs))

def art_gzip(cards):
    return gzip.compress(b"".join(json.dumps(c).encode() + b"\n" for c in cards))

class Compiler(unittest.TestCase):
    def test_exact_identical_nonenglish_holds_and_unreviewed_counts(self):
        real = art_card(1)
        identical = art_card(2)
        localized = art_card(3, lang="ja")
        held = art_card(4)
        unknown = art_card(5, illustration=201)
        missing = art_card(6, image_uris={})
        digital = art_card(7, games=["arena"], digital=True)
        later = art_card(8, released_at="2027-12-18")
        policy = art_registry(held=[{"printingId": held["id"], "reason":"Artwork permission not established"}])
        manifest = art_build([real, identical, localized, held, unknown, missing, digital, later], policy)
        key = art.asset_key(real["oracle_id"], real["illustration_id"])
        self.assertEqual(manifest["printings"], {c["id"]: key for c in (real, identical, localized)})
        self.assertEqual(set(manifest["assets"][key]), art.ASSET_FIELDS)
        self.assertEqual(manifest["assets"][key]["url"], policy["reviewedAssets"][0]["sourceUrl"])
        self.assertEqual(manifest["unavailable"], {held["id"]:"held", missing["id"]:"missing"})
        self.assertEqual(manifest["coverage"], dict(eligiblePrintings=6, uniqueIllustrations=2,
                                                   approvedExact=1, approvedIdentical=2, held=1,
                                                   missing=1, unreviewed=1))

    def test_first_party_scope_must_match_catalog_and_allows_only_identical_reprints(self):
        gallery = "https://magic.wizards.com/en/products/foundations/card-image-gallery"
        row = art_card(1, set="fdn", collector_number="122", promo=False,
                       reprint=False, image_status="highres_scan")
        review = dict(art_approval(), printing="fdn/122", scope="documented-first-party-cover",
                      sourceRecordUrl="https://api.scryfall.com/cards/fdn/122",
                      publisherEvidenceUrl=gallery)
        policy = dict(art_registry(), reviewedAssets=[review],
                      heldSetCodes=["fca"], firstPartyBatches={"fdn": {
                        "publisherEvidenceUrl": gallery, "basis": "wizards-fan-content-policy"}})
        same = art_card(2, set="fdn", collector_number="409")
        different = art_card(3, illustration=201, set="fdn")
        licensed = art_card(4, set="fca")
        built = art_build([row, same, different, licensed], policy)
        self.assertEqual(set(built["printings"]), {row["id"], same["id"]})
        self.assertEqual(built["unavailable"], {licensed["id"]: "held"})
        for changed in (dict(row, set="blb"), dict(row, promo=True), dict(row, reprint=True),
                        dict(row, collector_number="123"), dict(row, image_status="placeholder")):
            with self.assertRaises(art.ArtworkSourceError):
                art_build([changed], policy)
        legacy_gallery = "https://magic.wizards.com/en/news/card-image-gallery/foundations"
        legacy = dict(policy, reviewedAssets=[dict(review, publisherEvidenceUrl=legacy_gallery)],
                      firstPartyBatches={"fdn":dict(policy["firstPartyBatches"]["fdn"],
                                                   publisherEvidenceUrl=legacy_gallery)})
        self.assertEqual(art_build([row, same, different, licensed], legacy), built)
        for invalid in (dict(policy, firstPartyBatches={}), dict(policy, heldSetCodes=["fdn"])):
            with self.assertRaises(art.ArtworkSourceError):
                art_build([row], invalid)

    def test_exact_publisher_card_entry_admits_a_reviewed_reprint_fail_closed(self):
        gallery = "https://magic.wizards.com/en/products/commander-masters/card-image-gallery"
        row = art_card(1, set="cmm", collector_number="685", promo=False,
                       reprint=True, image_status="highres_scan")
        review = dict(art_approval(), printing="cmm/685", scope="documented-first-party-cover",
                      sourceRecordUrl="https://api.scryfall.com/cards/cmm/685",
                      publisherEvidenceUrl=gallery,
                      publisherEntryId="6eyjKkRLGVDwtoLUCuz9xk",
                      publisherAssetUrl="https://media.wizards.com/2023/cmm/en_fixture.png",
                      publisherCollectorNumber="685", publisherArtist="Fixture Artist",
                      publisherEvidenceKind="contentful-official-card-image",
                      publisherAssetContentType="image/png", publisherAssetBytes=123456,
                      publisherAssetSha256="8" * 64, publisherAssetWidth=744,
                      publisherAssetHeight=1039)
        policy = dict(art_registry(), reviewedAssets=[review], firstPartyBatches={"cmm": {
            "publisherEvidenceUrl": gallery, "basis": "wizards-fan-content-policy"}})
        self.assertEqual(list(art_build([row], policy)["printings"]), [row["id"]])
        webp = dict(review, publisherAssetContentType="image/webp",
                    publisherAssetUrl="https://media.wizards.com/2025/tdm/en_fixture.webp")
        self.assertEqual(list(art_build([row], dict(policy, reviewedAssets=[webp]))["printings"]),
                         [row["id"]])
        for field, value in (
            ("publisherEntryId", None), ("publisherCollectorNumber", "686"),
            ("publisherArtist", "Different Artist"), ("publisherAssetUrl", "https://evil.invalid/card.png"),
            ("publisherAssetSha256", "unverified"), ("publisherAssetBytes", 0),
            ("publisherAssetWidth", True),
        ):
            changed = dict(review, **{field: value})
            with self.subTest(field=field), self.assertRaises(art.ArtworkSourceError):
                art_build([row], dict(policy, reviewedAssets=[changed]))

    def test_bounded_supplemental_gallery_requires_exact_card_asset_evidence(self):
        base_gallery = "https://magic.wizards.com/en/news/card-image-gallery/dominaria-united"
        variant_gallery = base_gallery + "-variants"
        row = art_card(1, set="dmu", collector_number="287", promo=False,
                       reprint=False, image_status="highres_scan")
        review = dict(art_approval(), printing="dmu/287", scope="documented-first-party-cover",
                      sourceRecordUrl="https://api.scryfall.com/cards/dmu/287",
                      publisherEvidenceUrl=variant_gallery,
                      publisherAssetUrl="https://media.wizards.com/2022/dmu/en_fixture.png",
                      publisherCollectorNumber="287", publisherArtist="Fixture Artist",
                      publisherEvidenceKind="official-gallery-card-image",
                      publisherAssetContentType="image/png", publisherAssetBytes=123456,
                      publisherAssetSha256="9" * 64, publisherAssetWidth=265,
                      publisherAssetHeight=370, publisherVisualNcc=0.82)
        batch = {"publisherEvidenceUrl": base_gallery,
                 "publisherEvidenceUrls": [base_gallery, variant_gallery],
                 "basis": "wizards-fan-content-policy"}
        policy = dict(art_registry(), reviewedAssets=[review], firstPartyBatches={"dmu": batch})
        self.assertEqual(list(art_build([row], policy)["printings"]), [row["id"]])
        for field, value in (("publisherEvidenceUrl", base_gallery + "-promos"),
                             ("publisherCollectorNumber", "328"),
                             ("publisherArtist", "Different Artist"),
                             ("publisherVisualNcc", 0.69),
                             ("publisherVisualNcc", True)):
            changed = dict(review, **{field: value})
            with self.subTest(field=field, value=value), self.assertRaises(art.ArtworkSourceError):
                art_build([row], dict(policy, reviewedAssets=[changed]))
        for urls in ([variant_gallery, base_gallery],
                     [base_gallery, variant_gallery, variant_gallery],
                     [base_gallery] * 5):
            changed = dict(batch, publisherEvidenceUrls=urls)
            with self.subTest(urls=urls), self.assertRaises(art.ArtworkSourceError):
                art_build([row], dict(policy, firstPartyBatches={"dmu": changed}))

    def test_current_art_field_and_legacy_crop_preserve_exact_reviewed_bindings(self):
        exact = art_card(1)
        alias = art_card(2)
        baseline = art_build([exact, alias])
        for rows in (
            [dict(exact, image_uris={"art":art_rendition(exact["id"], "art", "webp")}),
             dict(alias, image_uris={"art":art_rendition(alias["id"], "art", "webp")})],
            [exact, dict(alias, image_uris={"art":art_rendition(alias["id"], "art", "webp")})],
            [dict(exact, image_uris={**exact["image_uris"], "art":art_rendition(exact["id"], "art", "webp")}), alias],
        ):
            with self.subTest(fields=[list(c["image_uris"]) for c in rows]):
                self.assertEqual(art_build(rows, prior=[baseline]), baseline)

    def test_inconsistent_art_field_cannot_override_exact_identity_or_hold(self):
        exact = art_card(1)
        alias = art_card(2)
        wrong = art_rendition(art_identifier(9), "art", "webp")
        for image_uris in (
            {"art": wrong},
            {**alias["image_uris"], "art": wrong},
            {"art": art_rendition(alias["id"], "art", "webp"), "art_crop": wrong},
            {"art": art_rendition(alias["id"], "art", "webp").replace("/front/", "/back/")},
            {"art": "https://evil.invalid/image.jpg"},
        ):
            with self.subTest(fields=image_uris):
                manifest = art_build([exact, dict(alias, image_uris=image_uris)])
                self.assertEqual(manifest["unavailable"][alias["id"]], "missing")
                self.assertNotIn(alias["id"], manifest["printings"])
        with self.assertRaisesRegex(art.ArtworkSourceError, "mismatches exact identity/front"):
            art_build([dict(exact, image_uris={**exact["image_uris"], "art":wrong})])
        valid = {"art":art_rendition(alias["id"], "art", "webp")}
        hold = {"printingId":alias["id"],"reason":"Artwork permission not established"}
        self.assertEqual(art_build([exact, dict(alias, image_uris=valid)], art_registry(held=[hold]))["unavailable"][alias["id"]], "held")
        unreviewed = art_build([exact, dict(alias, image_uris=valid, illustration_id=art_identifier(299))])
        self.assertEqual(unreviewed["coverage"]["unreviewed"], 1)
        self.assertNotIn(alias["id"], unreviewed["printings"])

    def test_same_artist_different_oracle_or_illustration_is_not_an_alias(self):
        manifest = art_build([art_card(1), art_card(2, oracle=111), art_card(3, illustration=222)])
        self.assertEqual(list(manifest["printings"]), [art_identifier(1)])
        self.assertEqual(manifest["coverage"]["unreviewed"], 2)

    def test_unapproved_back_face_never_becomes_cover(self):
        back = dict(art_card(2), illustration_id=art_identifier(200))
        first = dict(art_card(2), illustration_id=art_identifier(299))
        outer = art_card(2, card_faces=[first, back], layout="transform")
        manifest = art_build([art_card(1), outer])
        self.assertNotIn(outer["id"], manifest["printings"])
        wrong = art_card(1, card_faces=[dict(art_card(1), illustration_id=art_identifier(299)), art_card(1)], layout="transform")
        with self.assertRaisesRegex(art.ArtworkSourceError, "no longer matches"):
            art_build([wrong])

    def test_exact_evidence_loss_and_wrong_provider_rendition_fail_closed(self):
        for rows, message in [
            ([art_card(2)], "incomplete"),
            ([art_card(1, artist="Different Artist")], "no longer matches"),
            ([art_card(1, image_uris={"art_crop":art_rendition(art_identifier(2))})], "mismatches exact identity/front"),
            ([art_card(1, image_uris={})], "missing or mismatches exact identity/front"),
            ([art_card(1), art_card(1)], "Duplicate"),
        ]:
            with self.subTest(message=message), self.assertRaisesRegex(art.ArtworkSourceError, message):
                art_build(rows)

    def test_provider_can_omit_oracle_identity_without_making_an_alias(self):
        manifest = art_build([art_card(1), art_card(2, oracle_id=None)])
        self.assertNotIn(art_identifier(2), manifest["printings"])
        self.assertEqual(manifest["unavailable"][art_identifier(2)], "missing")
        with self.assertRaisesRegex(art.ArtworkSourceError, "missing or mismatches exact identity/front"):
            art_build([art_card(1, oracle_id=None)])

    def test_missing_provider_evidence_stays_in_the_denominator(self):
        diagnostics = {}
        manifest = art_build([art_card(1), art_card(2, lang=None, set="not a set"),
                          art_card(3, image_uris={"art_crop":art_rendition(art_identifier(5))}),
                          art_card(4, oracle_id=None)], diagnostics=diagnostics)
        self.assertEqual(manifest["coverage"]["eligiblePrintings"], 4)
        self.assertEqual(manifest["coverage"]["missing"], 3)
        self.assertEqual(manifest["unavailable"], {art_identifier(i):"missing" for i in (2,3,4)})
        self.assertEqual(diagnostics, {"sourceRows":4,"unusableEvidence":{
            "front":1, "language":1, "oracle":1, "set":1}, "exactFullCardFrontEvidence":0,
            "missingFullCardFrontEvidence":4, "heldByReason":{}, "exactProviderFallbacks":0})

    def test_provider_crossover_tags_hold_even_a_matching_illustration(self):
        diagnostics = {}
        base = art_card(1, set="iko")
        rows = [base, art_card(2, set="iko", promo_types=["godzillaseries", "buyabox"]),
                art_card(3, promo_types=["universesbeyond"], security_stamp="oval"),
                art_card(4, security_stamp="triangle")]
        result = art_build(rows, diagnostics=diagnostics)
        self.assertEqual(result["unavailable"], {art_identifier(2):"held", art_identifier(3):"held"})
        self.assertEqual(list(result["printings"]), [art_identifier(1), art_identifier(4)])
        self.assertEqual(diagnostics["heldByReason"], {"provider-crossover-marker":2})
        with self.assertRaisesRegex(art.ArtworkSourceError, "subject to an artwork hold"):
            art_build([dict(base, promo_types=["universesbeyond"])])
        with self.assertRaisesRegex(art.ArtworkSourceError, "Malformed provider artwork treatment"):
            art_build([base, art_card(2, promo_types="universesbeyond")])

    def test_shared_card_front_evidence_is_not_art_admission(self):
        same_print = art_identifier(2)
        front = dict(name="Gisa Test", type_line="Legendary Creature — Human",
                     artist="Fixture Artist", illustration_id=art_identifier(200))
        shared = art_card(2, layout="adventure", card_faces=[front, {"name":"Test spell"}],
                          image_uris={"normal":art_rendition(same_print, "normal")})
        self.assertTrue(art.provider_full_front(shared, front, same_print))
        self.assertFalse(art.provider_full_front(dict(shared, layout="transform"), front, same_print))
        self.assertFalse(art.provider_full_front(dict(shared, image_uris={"normal":art_rendition(
            art_identifier(3), "normal")}), front, same_print))
        diagnostics = {}
        result = art_build([art_card(1), shared], diagnostics=diagnostics)
        self.assertEqual(diagnostics["exactFullCardFrontEvidence"], 1)
        self.assertNotIn(same_print, result["printings"])

    def test_prior_reviewed_alias_may_not_disappear_or_change(self):
        previous = art_build([art_card(1), art_card(2)])
        self.assertEqual(art_build([art_card(1), art_card(2)], prior=[previous]), previous)
        for rows in ([art_card(1)], [art_card(1), art_card(2, illustration=201)]):
            with self.assertRaisesRegex(art.ArtworkSourceError, "binding missing or changed"):
                art_build(rows, prior=[previous])

    def test_exact_printed_frame_correction_only_retires_named_prior_descriptor(self):
        original = art_card(1)
        alias = art_card(2)
        retained = art_card(3, illustration=299)
        rows = [original, alias, retained]
        good = art_approval(3, illustration=299)
        previous = art_build(rows, art_registry(good))
        key = art.asset_key(original["oracle_id"], original["illustration_id"])
        correction = dict(sourcePrintId=original["id"], printing="cmm/123",
                          asset=previous["assets"][key], reason="printed-frame")
        policy = dict(art_registry(), reviewedAssets=[good], visualRejectedAssets=[correction])
        result = art_build(rows, policy, prior=[previous])
        self.assertEqual(set(result["printings"]), {retained["id"]})
        self.assertEqual(result["coverage"]["unreviewed"], 2)
        self.assertEqual(art_build(rows, policy, prior=[result, previous]), result)
        with self.assertRaisesRegex(art.ArtworkSourceError, "existing artwork asset changed"):
            art_build(rows, dict(policy, visualRejectedAssets=[]), prior=[previous])
        altered = dict(correction, asset=dict(correction["asset"], sha256="8" * 64))
        with self.assertRaisesRegex(art.ArtworkSourceError, "does not match"):
            art_build(rows, dict(policy, visualRejectedAssets=[altered]), prior=[previous])
        with self.assertRaisesRegex(art.ArtworkSourceError, "Conflicting visual"):
            art_build(rows, dict(art_registry(good), visualRejectedAssets=[correction]), prior=[previous])
        with self.assertRaisesRegex(art.ArtworkSourceError, "binding missing or changed"):
            art_build([original, alias, retained, art_card(4, illustration=201)],
                      policy, prior=[dict(previous, printings={
                          **previous["printings"], art_identifier(4):previous["printings"][retained["id"]]})])

    def test_distinct_foil_correction_preserves_source_and_only_retires_reviewed_alias(self):
        source = art_card(1)
        alias = art_card(2, set="dft", collector_number="427")
        ordinary = art_card(3)
        previous = art_build([source, alias, ordinary])
        key = previous["printings"][source["id"]]
        correction = dict(printingId=alias["id"], printing="dft/427", assetKey=key,
                          sourcePrintId=source["id"], sourceSha256=previous["assets"][key]["sha256"],
                          selectedArtSha256="8" * 64, selectedArtUrl=art_rendition(alias["id"]),
                          reason="firstplacefoil-color-treatment")
        gold = dict(alias, promo_types=["firstplacefoil"])
        future = art_card(4, promo_types=["firstplacefoil"])
        policy = dict(art_registry(), visualRejectedBindings=[correction])
        rows = [source, gold, ordinary, future]
        result = art_build(rows, policy, prior=[previous])
        self.assertEqual(result["assets"], previous["assets"])
        self.assertEqual(result["printings"], {source["id"]: key, ordinary["id"]: key})
        self.assertEqual(result["coverage"]["unreviewed"], 2)
        self.assertEqual(result["unavailable"], {})
        self.assertEqual(art_build(rows, policy, prior=[result, previous]), result)
        with self.assertRaisesRegex(art.ArtworkSourceError, "binding missing or changed"):
            art_build(rows, prior=[previous])
        for bad in (dict(correction, sourceSha256="9" * 64),
                    dict(correction, selectedArtSha256=correction["sourceSha256"]),
                    dict(correction, sourcePrintId=ordinary["id"]),
                    dict(correction, assetKey="different"),
                    dict(correction, selectedArtUrl=art_rendition(ordinary["id"])),
                    dict(correction, printingId=source["id"])):
            with self.assertRaises(art.ArtworkSourceError):
                art_build(rows, dict(policy, visualRejectedBindings=[bad]), prior=[previous])
        with self.assertRaisesRegex(art.ArtworkSourceError, "Conflicting visual binding"):
            art_build(rows, dict(policy, visualRejectedBindings=[correction, correction]), prior=[previous])
        for changed in (alias, dict(gold, collector_number="428"), dict(gold, illustration_id=art_identifier(999))):
            with self.assertRaisesRegex(art.ArtworkSourceError, "Corrected binding"):
                art_build([source, changed, ordinary], policy, prior=[previous])
        with self.assertRaisesRegex(art.ArtworkSourceError, "roster incomplete"):
            art_build([source, ordinary], policy, prior=[previous])
        # A correction is not a blanket waiver for unrelated removed aliases.
        with self.assertRaisesRegex(art.ArtworkSourceError, "binding missing or changed"):
            art_build([source, gold, dict(ordinary, illustration_id=art_identifier(998))], policy, prior=[previous])

    def test_reviewed_distinct_treatment_uses_only_exact_printing_key(self):
        source = art_card(1)
        ordinary = art_card(3)
        former_alias = art_card(2, set="dft", collector_number="427")
        gold = dict(former_alias, promo_types=["firstplacefoil"], image_status="highres_scan",
                    promo=False, reprint=False)
        previous = art_build([source, former_alias, ordinary])
        key = previous["printings"][source["id"]]
        url = art_rendition(gold["id"])
        correction = dict(printingId=gold["id"], printing="dft/427", assetKey=key,
                          sourcePrintId=source["id"], sourceSha256="7" * 64,
                          selectedArtSha256="8" * 64, selectedArtUrl=url,
                          reason="firstplacefoil-color-treatment")
        safe_policy = dict(art_registry(), visualRejectedBindings=[correction])
        fallback = art_build([source, gold, ordinary], safe_policy, prior=[previous])
        page = "https://magic.wizards.com/en/products/aetherdrift/card-image-gallery"
        reviewed_gold = dict(art_approval(2), sourceUrl=url, sha256="8" * 64, contentType="image/jpeg",
                             printing="dft/427", scope="documented-first-party-cover",
                             sourceRecordUrl="https://api.scryfall.com/cards/dft/427",
                             publisherEvidenceUrl=page, publisherCollectorNumber="427",
                             publisherArtist="Fixture Artist", publisherEvidenceKind="contentful-official-card-image",
                             publisherEntryId="6eyjKkRLGVDwtoLUCuz9xk", publisherAssetUrl="https://media.wizards.com/dft/test.png",
                             publisherAssetContentType="image/png", publisherAssetBytes=1100,
                             publisherAssetWidth=744, publisherAssetHeight=1039, publisherAssetSha256="9" * 64,
                             exactTreatment="firstplacefoil")
        policy = dict(safe_policy, reviewedAssets=[art_approval(), reviewed_gold],
                      firstPartyBatches={"dft":{"publisherEvidenceUrl":page,"basis":"wizards-fan-content-policy"}})
        rows = [source, gold, ordinary, art_card(4, promo_types=["firstplacefoil"])]
        result = art_build(rows, policy, prior=[previous, fallback])
        exact_key = art.exact_treatment_key(gold["oracle_id"], gold["illustration_id"], gold["id"])
        self.assertEqual(result["printings"], {source["id"]:key,ordinary["id"]:key,gold["id"]:exact_key})
        self.assertEqual(result["assets"][exact_key]["sha256"], "8" * 64)
        self.assertEqual(result["assets"][key], previous["assets"][key])
        self.assertEqual(result["coverage"]["uniqueIllustrations"], 1)
        self.assertEqual(art_build(rows, policy, prior=[result]), result)
        for bad in (dict(reviewed_gold, sha256="6" * 64),
                    dict(reviewed_gold, exactTreatment="unknown"),
                    dict(reviewed_gold, publisherArtist="Unknown"),
                    dict(reviewed_gold, scope="existing-public-cover-approved")):
            with self.assertRaises(art.ArtworkSourceError):
                art_build(rows, dict(policy, reviewedAssets=[art_approval(), bad]), prior=[previous])
        with self.assertRaisesRegex(art.ArtworkSourceError, "no longer matches exact"):
            art_build([source, dict(gold, promo_types=[]), ordinary], policy)
        wrong_prior = dict(result, printings=dict(result["printings"], **{art_identifier(4): exact_key}))
        with self.assertRaisesRegex(art.ArtworkSourceError, "binding missing or changed"):
            art_build(rows, policy, prior=[wrong_prior])

    def test_exact_archival_gatherer_record_names_multiverse_without_blanket_permission(self):
        card = art_card(1, set="leg", set_name="Legends", collector_number="271", multiverse_ids=[1694],
                        image_status="highres_scan", promo=False, reprint=False)
        resource = "A" * 64
        gatherer = dict(art_approval(), name="Gisa Test", printing="leg/271",
                        scope="documented-first-party-gatherer-cover",
                        sourceRecordUrl="https://api.scryfall.com/cards/leg/271",
                        approvalEvidenceUrl="https://company.wizards.com/en/legal/fancontentpolicy",
                        publisherEvidenceUrl="https://gatherer.wizards.com/LE/en-us/0/gisa-test",
                        publisherMultiverseId=1694, publisherResourceId=resource,
                        publisherAssetUrl="https://gatherer-static.wizards.com/Cards/medium/"+resource+".webp",
                        publisherAssetBytes=2200,
                        publisherAssetSha256="8" * 64, publisherAssetWidth=370,
                        publisherAssetHeight=515, publisherVisualNcc=0.95)
        policy = dict(art_registry(), reviewedAssets=[gatherer])
        result = art_build([card, art_card(2)], policy)
        self.assertEqual(result["coverage"]["approvedExact"], 1)
        self.assertEqual(result["coverage"]["approvedIdentical"], 1)
        self.assertEqual(art_build([card, art_card(2)], policy, prior=[result]), result)
        for changes in ({"publisherMultiverseId":1695}, {"publisherResourceId":"F"*64},
                        {"publisherAssetUrl":"https://media.wizards.com/unknown.webp"},
                        {"artist":"Other"}, {"name":"Other"}, {"publisherVisualNcc":.81},
                        {"publisherEvidenceUrl":"https://evil.invalid/LE/en-us/0/gisa-test"},
                        {"approvalEvidenceUrl":None}, {"exactTreatment":"firstplacefoil"}):
            bad = dict(policy, reviewedAssets=[dict(gatherer, **changes)])
            with self.subTest(changes=changes), self.assertRaises(art.ArtworkSourceError):
                art_build([card], bad)
        # Publisher canonical URL strips possessive punctuation, but exact card
        # names and multiverse IDs still must match verbatim.
        possessive = "Gisa's Test"
        possessive_review = dict(gatherer, name=possessive, commanderSlug="gisa-s-test",
                                 publisherEvidenceUrl="https://gatherer.wizards.com/LE/en-us/0/gisas-test")
        possessive_card = dict(card, name=possessive)
        possessive_policy = dict(policy, reviewedAssets=[possessive_review])
        self.assertEqual(art_build([possessive_card], possessive_policy)["coverage"]["approvedExact"], 1)
        with self.assertRaises(art.ArtworkSourceError):
            art_build([dict(possessive_card, name="Gisas Test")], possessive_policy)
        accented = "Márton Test"
        accented_review = dict(gatherer, name=accented, commanderSlug="ma-rton-test",
                               publisherEvidenceUrl="https://gatherer.wizards.com/LE/en-us/0/m%C3%A1rton-test")
        accented_card = dict(card, name=accented)
        self.assertEqual(art_build([accented_card], dict(policy, reviewedAssets=[accented_review]))[
            "coverage"]["approvedExact"], 1)
        variant_card = dict(card, set="pls", set_name="Planeshift", collector_number="107",
                            multiverse_ids=[25614])
        variant_review = dict(gatherer, printing="pls/107",
                              sourceRecordUrl="https://api.scryfall.com/cards/pls/107",
                              publisherEvidenceUrl="https://gatherer.wizards.com/PS/en-us/107a/gisa-test",
                              publisherMultiverseId=25614, publisherCardNumberVariant="107a")
        self.assertEqual(art_build([variant_card], dict(policy, reviewedAssets=[variant_review]))[
            "coverage"]["approvedExact"], 1)
        with self.assertRaises(art.ArtworkSourceError):
            art_build([variant_card], dict(policy, reviewedAssets=[
                dict(variant_review, publisherCardNumberVariant="108a")]))
        with self.assertRaises(art.ArtworkSourceError):
            art_build([dict(card, multiverse_ids=[999])], policy)
        with self.assertRaises(art.ArtworkSourceError):
            art_build([dict(card, set_name="Not Legends")], policy)
        with self.assertRaises(art.ArtworkSourceError):
            art_build([dict(card, set="sld")], dict(policy, reviewedAssets=[
                dict(gatherer, printing="sld/271", sourceRecordUrl="https://api.scryfall.com/cards/sld/271")]))
        with self.assertRaises(art.ArtworkSourceError):
            art_build([card], dict(policy, heldSetCodes=["leg"]))

    def test_declining_roster_cannot_silently_replace_manifest(self):
        previous = art_build([art_card(1), art_card(2, illustration=299)])
        with self.assertRaisesRegex(art.ArtworkSourceError, "provider eligibility decreased"):
            art_build([art_card(1)], prior=[previous])

    def test_invalid_registry_and_ambient_url_are_rejected(self):
        for changes in ({"clean":False}, {"publisherEvidenceUrl":"https://evil.invalid/file"},
                        {"sourceUrl":art_rendition(art_identifier(2))}, {"sha256":"unverified"},
                        {"face":"back"}):
            policy = art_registry()
            policy["reviewedAssets"][0].update(changes)
            with self.assertRaisesRegex(art.ArtworkSourceError, "Invalid approved"):
                art_build([art_card(1)], policy)

    def test_eligible_matches_command_zone_roles_and_paper_legality(self):
        vehicle = art_card(9, type_line="Legendary Artifact — Vehicle", power="3", toughness="3")
        background = art_card(10, type_line="Legendary Enchantment — Background")
        granted = art_card(11, type_line="Legendary Planeswalker", oracle_text="Fixture can be your commander.")
        for row in (vehicle, background, granted):
            self.assertTrue(art.eligible(row, TODAY))
        for row in (dict(vehicle, power=None), dict(background, legalities={"commander":"banned"}),
                    dict(granted, oracle_text="(Fixture can be your commander.)")):
            self.assertFalse(art.eligible(row, TODAY))

    def test_bounded_stream_and_corrupt_corpus_fail_closed(self):
        payload = art_gzip([art_card(1), art_card(2)])
        self.assertEqual([r["id"] for r in art.iter_jsonl(io.BytesIO(payload), content_length=len(payload))],
                         [art_identifier(1), art_identifier(2)])
        for encoded, length, message in [
            (payload[:-5], None, "Truncated"),
            (payload, len(payload) + 1, "byte count"),
            (gzip.compress(b'{"id":1}'), None, "Incomplete artwork source line"),
            (gzip.compress(b'{bad json}\n'), None, "Malformed artwork source JSONL"),
        ]:
            with self.assertRaisesRegex(art.ArtworkSourceError, message):
                list(art.iter_jsonl(io.BytesIO(encoded), content_length=length))
        with patch.object(art, "MAX_COMPRESSED_BYTES", len(payload) - 1):
            with self.assertRaisesRegex(art.ArtworkSourceError, "Oversized compressed"):
                list(art.iter_jsonl(io.BytesIO(payload)))

    def test_only_current_exact_provider_artwork_bulk_is_accepted(self):
        meta = bulk_metadata()
        self.assertEqual(art.source_bulk(meta, NOW), (meta["jsonl_download_uri"], UPDATED))
        for changes in ({"type":"all_cards"}, {"updated_at":"2026-12-01T22:00:00+00:00"},
                        {"jsonl_download_uri":meta["jsonl_download_uri"] + "?unverified=1"}):
            with self.assertRaises(art.ArtworkSourceError):
                art.source_bulk(dict(meta, **changes), NOW)

class FakeHTTP(io.BytesIO):
    status = 200
    def __init__(self, encoded):
        super().__init__(encoded)
        self.headers = email.message.Message()
        self.headers["Content-Type"] = "application/gzip"
        self.headers["Content-Length"] = str(len(encoded))
    def geturl(self):
        return bulk_metadata()["jsonl_download_uri"]

class Publisher(unittest.TestCase):
    def test_success_atomic_and_then_failure_keeps_previous_bytes(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "data").mkdir()
            (root / "data/commander-artwork-rights.json").write_text(json.dumps(art_registry()))
            output = root / "publisher"
            (output / "catalog").mkdir(parents=True)
            artwork = output / "catalog" / "commander-artwork.json"
            original = art.compile_manifest
            def fixture(*args, **kwargs):
                return original(*args, **kwargs, minimum_rows=1, minimum_eligible=1)
            with patch.object(sync, "ROOT", root), patch.object(art, "compile_manifest", fixture), \
                 patch.object(sync, "load_artwork_metadata", return_value=bulk_metadata()):
                current = [dict(art_card(i), image_uris={"art":art_rendition(art_identifier(i), "art", "webp")})
                           for i in (1, 2)]
                conflicting = dict(current[1], image_uris={**current[1]["image_uris"],
                    "art_crop":art_rendition(art_identifier(9))})
                previous = None
                for body, wanted in [(art_gzip([art_card(1), art_card(2)]), "verified"),
                                     (art_gzip(current), "verified"),
                                     (art_gzip([current[0], conflicting]), "retained-last-good"),
                                     (art_gzip([art_card(1)]), "retained-last-good"),
                                     (art_gzip([art_card(1), art_card(2)])[:-3], "retained-last-good")]:
                    with patch.object(sync, "request_artwork", return_value=FakeHTTP(body)):
                        self.assertEqual(sync.refresh_commander_artwork(output, TODAY, now=NOW), wanted)
                    if previous is None:
                        previous = artwork.read_bytes()
                    self.assertEqual(artwork.read_bytes(), previous)
                self.assertEqual(list((output / "catalog").iterdir()), [artwork])

    def test_no_follow_and_redirect_failure_retains_verified_artwork_bytes(self):
        source = bulk_metadata()["jsonl_download_uri"]
        target = "https://example.invalid/art.jsonl.gz"
        req = sync.urllib.request.Request(source)
        self.assertIsNone(sync.NoArtworkRedirect().redirect_request(req, None, 302, "redirect", {}, target))
        failure = sync.urllib.error.HTTPError(source, 302, "redirect", {"Location":target}, None)
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "data").mkdir()
            (root / "data/commander-artwork-rights.json").write_text(json.dumps(art_registry()))
            (root / "catalog").mkdir()
            old = root / "catalog" / "commander-artwork.json"
            old.write_text(json.dumps(art_build([art_card(1)])))
            before = old.read_bytes()
            with patch.object(sync, "ROOT", root), patch.object(sync, "load_artwork_metadata", return_value=bulk_metadata()), \
                 patch.object(sync, "request_artwork", side_effect=failure) as requested:
                self.assertEqual(sync.refresh_commander_artwork(root, TODAY, now=NOW), "retained-last-good")
            requested.assert_called_once_with(source)
            self.assertEqual(old.read_bytes(), before)

    def test_malformed_last_good_binding_cannot_abort_independent_card_publication(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "data").mkdir()
            (root / "data/commander-artwork-rights.json").write_text(json.dumps(art_registry()))
            previous = art_build([art_card(1)])
            previous["printings"][art_identifier(1)] = ["invalid-unhashable-binding"]
            (root / "catalog").mkdir()
            old = root / "catalog" / "commander-artwork.json"
            old.write_text(json.dumps(previous))
            before = old.read_bytes()
            original = art.compile_manifest
            def fixture(*args, **kwargs):
                return original(*args, **kwargs, minimum_rows=1, minimum_eligible=1)
            with patch.object(sync,"ROOT",root), patch.object(art,"compile_manifest",fixture), \
                 patch.object(sync,"load_artwork_metadata",return_value=bulk_metadata()), \
                 patch.object(sync,"request_artwork",return_value=FakeHTTP(art_gzip([art_card(1)]))):
                self.assertEqual(sync.refresh_commander_artwork(root, TODAY, now=NOW), "retained-last-good")
            self.assertEqual(old.read_bytes(), before)

    def test_missing_artwork_does_not_create_partial_artifact(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "catalog").mkdir()
            with patch.object(sync, "ROOT", root), patch.object(sync, "request_artwork") as outgoing:
                self.assertEqual(sync.refresh_commander_artwork(root, TODAY, now=NOW), "not-published")
            self.assertFalse((root / "catalog" / "commander-artwork.json").exists())
            outgoing.assert_not_called()



    def test_only_exact_hosted_daily_schedule_can_call_artwork(self):
        workflow = (ROOT / ".github/workflows/card-data-sync.yml").read_text()
        self.assertIn("SCHEDULE: ${{ github.event.schedule }}", workflow)
        self.assertIn("EVENT: ${{ github.event_name }}", workflow)
        self.assertIn("if: github.ref == 'refs/heads/main'", workflow)
        self.assertIn("add -A -- releases.json catalog.json catalog", workflow)
        self.assertIn("environment: evercraft-card-data-publisher", workflow)
        self.assertIn("tests/commander-artwork-framing-publisher.test.py --require-decoder", workflow)
        self.assertIn("EVERCRAFT_FRAMING_DECODER_READY=0", workflow)
        self.assertNotIn("continue-on-error", workflow)
        env = {"GITHUB_ACTIONS":"true", "GITHUB_REPOSITORY":"evercrafting/evercraft-prototype",
               "GITHUB_REF":"refs/heads/main", "GITHUB_EVENT_NAME":"schedule",
               "EVENT":"schedule", "SCHEDULE":"51 12 * * *"}
        self.assertTrue(sync.scheduled_commander_artwork(env))
        self.assertTrue(sync.scheduled_commander_framing(env))
        self.assertTrue(sync.scheduled_commander_framing({**env, "SCHEDULE":"7,37 * * * *"}))
        self.assertTrue(sync.scheduled_commander_framing({**env, "GITHUB_EVENT_NAME":"push", "EVENT":"push", "SCHEDULE":""}))
        self.assertFalse(sync.scheduled_commander_framing({**env, "GITHUB_EVENT_NAME":"workflow_dispatch", "EVENT":"workflow_dispatch"}))
        for field in env:
            self.assertFalse(sync.scheduled_commander_artwork({**env, field:"different"}))
            self.assertFalse(sync.scheduled_commander_framing({**env, field:"different"}))
        with tempfile.TemporaryDirectory() as temp:
            output = Path(temp)
            current = art_card(1, reprint=True, finishes=["nonfoil"], scryfall_uri="https://scryfall.com/card/test",
                               collector_number="1", released_at=dt.datetime.now(sync.ZoneInfo("America/Chicago")).date().isoformat())
            fixture = output / "provider-fixture.json"
            fixture.write_text(json.dumps([current]), encoding="utf-8")
            for context, daily, extra, expected in (
                (env, True, (), 1), (env, False, (), 0),
                ({**env, "EVENT":"workflow_dispatch"}, True, (), 0),
                ({}, True, (), 0), (env, True, ("--fixture", str(fixture)), 0),
                (env, True, ("--date", current["released_at"]), 0),
            ):
                argv = ["sync", str(output)] + (["--daily"] if daily else []) + list(extra)
                with patch.dict(os.environ, context, clear=True), patch.object(sys, "argv", argv), \
                     patch.object(sync, "search", return_value=[current]), \
                     patch.object(sync, "reconcile_printing_checklist"), patch.object(sync,"refresh_catalog"), \
                     patch.object(sync,"refresh_commander_artwork", return_value="retained-last-good") as artwork:
                    sync.main()
                self.assertEqual(artwork.call_count, expected)
                self.assertEqual(json.loads((output/"releases.json").read_text())["prints"][0][8], current["id"])

    def test_revision_pruning_exempts_only_the_exact_regular_artwork_file(self):
        with tempfile.TemporaryDirectory() as temp:
            catalog = Path(temp)
            art_path = catalog / "commander-artwork.json"
            art_path.write_bytes(b"verified prior bytes")
            for revision in ("active", "previous", "discard"):
                (catalog/revision).mkdir()
                (catalog/revision/"upgrade-catalog-0.bin").write_bytes(b"fixture")
            sync.prune_catalog_revisions(catalog, "active", "previous")
            self.assertEqual({p.name for p in catalog.iterdir()},
                             {"active","previous","commander-artwork.json"})
            self.assertEqual(art_path.read_bytes(), b"verified prior bytes")
            unexpected = catalog / "not-the-reviewed-artifact.json"
            unexpected.write_bytes(b"arbitrary")
            with self.assertRaises(NotADirectoryError):
                sync.prune_catalog_revisions(catalog, "active", "previous")



if __name__=="__main__":
    unittest.main()

