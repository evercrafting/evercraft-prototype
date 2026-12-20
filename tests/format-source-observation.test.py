import importlib.util
import json
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location(
    "observe_formats", Path(__file__).resolve().parents[1] / "scripts/observe-format-sources.py")
watch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(watch)


def page(content, extra=""):
    return '<main id="primary-area">' + content + "</main>" + extra


def wiki(title, topic, copy):
    return "entryTitle:" + json.dumps(title) + ",topic:" + json.dumps(topic) + ",copy:" + json.dumps(copy)


def commander(bracket=5, card="Test Card"):
    entries = [
        wiki("Format | Commander | Wiki Entry | Commander Bracket " + str(bracket),
             "Bracket " + str(bracket) + ": Test", "Bracket detail"),
        wiki("Formats | Commander Refresh | Game Changer Wiki U", "Blue",
             "<li><auto-card>" + card + "</auto-card></li>"),
    ]
    return page("Color Identity Command Zone Different Ways to Play BRACKETS GAME CHANGERS",
                "<script>" + ";".join(entries) + "</script>")


def announcement(extra=""):
    return page("".join('<a href="/en/news/announcements/' + x + '">text</a>'
                        for x in ("one", "two", "three")) + extra)


BASE = {
    "/en/news/announcements": announcement(),
    "/en/formats/commander": commander(),
    "/en/banned-restricted-list": page("BANNED AND RESTRICTED LISTS Standard Banned Cards "
                                       "Commander Banned Cards Vintage Banned and Restricted Cards"),
    "/en/rules": page('Comprehensive Rules <a href="https://media.wizards.com/2026/downloads/MagicCompRules20261106.txt">TXT</a>'),
}


class ObserverTests(unittest.TestCase):
    def test_baseline_is_not_a_change(self):
        first = watch.collect({}, BASE.__getitem__, now="first")
        self.assertEqual(set(first["sources"]), set(watch.SOURCES))
        self.assertEqual(first["changedSources"], [])
        self.assertEqual(first["newAnnouncementUrls"], [])
        self.assertEqual(first["failedSources"], [])
        second = watch.collect(first, BASE.__getitem__, now="second")
        self.assertEqual(second["changedSources"], [])
        self.assertEqual(second["sources"]["commander"]["lastVerifiedAt"], "second")

    def test_new_bracket_and_game_changer_detected_without_assumption_of_five(self):
        first = watch.collect({}, BASE.__getitem__)
        for changed in (commander(bracket=7), commander(card="New Card")):
            second = watch.collect(first, dict(BASE, **{"/en/formats/commander": changed}).__getitem__)
            self.assertEqual(second["changedSources"], ["commander"])
            self.assertEqual(second["failedSources"], [])

    def test_official_new_urls_only_and_deduplicated(self):
        first = watch.collect({}, BASE.__getitem__)
        updated = announcement('<a href="/en/news/announcements/four?utm=ignored">x</a>'
                               '<a href="https://www.magic.wizards.com/en/news/announcements/four">x</a>'
                               '<a href="https://example.com/en/news/announcements/five">x</a>')
        second = watch.collect(first, dict(BASE, **{"/en/news/announcements": updated}).__getitem__)
        self.assertEqual(second["newAnnouncementUrls"], [watch.ORIGIN + "/en/news/announcements/four"])
        self.assertEqual(second["changedSources"], [])

    def test_partial_and_offline_reads_retain_last_verified_record(self):
        first = watch.collect({}, BASE.__getitem__, now="first")

        def fetch(path):
            if path == "/en/banned-restricted-list":
                raise TimeoutError("unavailable")
            if path == "/en/formats/commander":
                return page("Color Identity Command Zone BRACKETS GAME CHANGERS")
            return BASE[path]

        second = watch.collect(first, fetch, now="second")
        self.assertEqual(second["failedSources"], ["commander", "bannedRestricted"])
        self.assertEqual(second["sources"]["commander"], first["sources"]["commander"])
        self.assertEqual(second["sources"]["bannedRestricted"], first["sources"]["bannedRestricted"])
        self.assertEqual(second["changedSources"], [])

    def test_duplicate_conflicting_topic_fails_closed(self):
        conflict = wiki("Formats | Commander Refresh | Game Changer Wiki Other", "Blue", "conflict")
        with self.assertRaisesRegex(ValueError, "Ambiguous"):
            watch.observe("commander", commander() + "<script>" + conflict + "</script>")

    def test_listing_receipt_survives_no_change_outage_aging_and_rediscovery(self):
        path = "/en/news/announcements"
        first = watch.collect({}, BASE.__getitem__)
        updated = announcement('<a href="/en/news/announcements/four">x</a>')
        second = watch.collect(first, dict(BASE, **{path: updated}).__getitem__)
        rows = second["pendingAnnouncements"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["listingSha256"], second["sources"]["announcements"]["sha256"])
        previous = json.loads(json.dumps(second))

        def interrupted(source):
            if source == path:
                raise TimeoutError("archive unavailable")
            return BASE[source]

        for fetch in (dict(BASE, **{path: updated}).__getitem__, interrupted,
                      BASE.__getitem__, dict(BASE, **{path: updated}).__getitem__):
            previous = watch.collect(previous, fetch)
            self.assertEqual(previous["pendingAnnouncements"], rows)

    def test_legacy_pending_delta_migrates_only_when_bound_to_archive(self):
        path = "/en/news/announcements"
        first = watch.collect({}, BASE.__getitem__)
        updated = announcement('<a href="/en/news/announcements/four">x</a>')
        old = watch.collect(first, dict(BASE, **{path: updated}).__getitem__)
        rows = old.pop("pendingAnnouncements")
        self.assertEqual(watch.collect(old, BASE.__getitem__)["pendingAnnouncements"], rows)
        old["newAnnouncementUrls"].append(watch.ORIGIN + "/en/news/announcements/not-in-list")
        with self.assertRaisesRegex(ValueError, "not in its recorded listing"):
            watch.collect(old, BASE.__getitem__)

    def test_corrupted_pending_receipt_remains_a_visible_failure(self):
        path = "/en/news/announcements"
        first = watch.collect({}, BASE.__getitem__)
        second = watch.collect(first, dict(BASE, **{path: announcement(
            '<a href="/en/news/announcements/four">x</a>')}).__getitem__)
        second["pendingAnnouncements"][0]["listingSha256"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "Corrupt"):
            watch.collect(second, BASE.__getitem__)

    def test_unrecognized_baseline_schema_fails(self):
        with self.assertRaisesRegex(ValueError, "schema"):
            watch.collect({"schemaVersion": 2}, BASE.__getitem__)


if __name__ == "__main__":
    unittest.main()
