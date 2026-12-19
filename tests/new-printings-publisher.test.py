from pathlib import Path
import datetime as dt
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


if __name__=="__main__":
    unittest.main()
