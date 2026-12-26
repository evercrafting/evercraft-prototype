import hashlib
import io
import json
import pathlib
import shutil
import subprocess
import sys
import unittest
from unittest.mock import patch
from email.message import Message

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import commander_artwork_frames as frames

DAY = 20500
REV = "a" * 64
DATA = b"fixture-jpeg"
DIGEST = hashlib.sha256(DATA).hexdigest()
FOCUS = {"x": .75, "y": .3, "w": .5, "h": .6, "z": 1,
         "subject": [.45, .14, .95, .75], "head": [.66, .16, .85, .4]}


def source(n, webp=False):
    id = f"{n:08x}-0000-4000-8000-000000000000"
    return f"https://cards.scryfall.io/{'art' if webp else 'art_crop'}/front/{id[0]}/{id[1]}/{id}.{'webp' if webp else 'jpg'}"


def catalog():
    return {"assets": {"exact": {"url": source(1), "sha256": DIGEST}}, "printings": {},
            "providerFallbacks": {frames.source_id(source(n)): {"url": source(n)} for n in (2, 3, 4)}}


class Response(io.BytesIO):
    status = 200

    def __init__(self, url, data=DATA, mime="image/jpeg"):
        super().__init__(data)
        self.url = url
        self.headers = Message()
        self.headers["Content-Type"] = mime
        self.headers["Content-Length"] = str(len(data))

    def geturl(self):
        return self.url


REQUIRE_DECODER = "--require-decoder" in sys.argv
if REQUIRE_DECODER:
    sys.argv.remove("--require-decoder")


class Framing(unittest.TestCase):
    def test_decoder_selection_supports_both_installed_versions(self):
        with patch.object(frames.shutil, "which", side_effect=lambda name: "/usr/bin/magick" if name == "magick" else None):
            self.assertEqual(frames.decoder_command(), "/usr/bin/magick")
        with patch.object(frames.shutil, "which", side_effect=lambda name: "/usr/bin/convert" if name == "convert" else None):
            self.assertEqual(frames.decoder_command(), "/usr/bin/convert")
        with patch.object(frames.shutil, "which", return_value=None):
            self.assertIsNone(frames.decoder_command())

    def test_real_jpeg_and_webp_decoder_and_subject_sampler(self):
        decoder = frames.decoder_command()
        if not decoder or not shutil.which("node"):
            if REQUIRE_DECODER:
                self.fail("Publisher is missing ImageMagick or Node")
            self.skipTest("Local fixture needs ImageMagick and Node")
        for webp, format in ((False, "jpg"), (True, "webp")):
            with self.subTest(format=format):
                # Synthetic fixture, no external artwork or network needed.
                image = subprocess.run([decoder, "-size", "320x240", "xc:#445566",
                    "-fill", "#dfc9b1", "-draw", "circle 210,75 240,75", format+":-"],
                    stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True, timeout=5).stdout
                width, height, frame = frames.decode_sample(image, source(1, webp))
                self.assertEqual((width, height), (320, 240))
                self.assertTrue(frames.valid_frame(frame))

    def test_exact_source_and_digest_only(self):
        c = catalog()
        c["providerFallbacks"][frames.source_id(source(5))] = {"url": source(6)}
        c["providerFallbacks"][frames.source_id(source(7))] = {"url": "https://example.invalid/"}
        c["printings"][frames.source_id(source(4))] = "exact"
        self.assertEqual(frames.approved_sources(c), {source(1): DIGEST, source(2): None, source(3): None})
        decode = lambda b, url: (626, 457, FOCUS)
        self.assertEqual(frames.analyze_source(source(1), DIGEST, DAY, Response, decode),
                         [DIGEST, 626, 457, DAY, FOCUS])
        for request, digest in ((Response, "0" * 64), (lambda url: Response(source(2)), DIGEST),
                                (lambda url: Response(url, mime="text/html"), DIGEST)):
            with self.assertRaises(ValueError):
                frames.analyze_source(source(1), digest, DAY, request, decode)
        with self.assertRaises(ValueError):
            frames.analyze_source(source(1) + "?wrong", DIGEST, DAY, Response, decode)

    def test_bounded_fair_backfill_and_retries(self):
        c = catalog()
        calls = []

        def analyze(url, expected, day, request):
            calls.append(url)
            if url == source(1) and calls.count(url) == 1:
                raise OSError("transient")
            return [expected or DIGEST, 626, 457, day, FOCUS]

        def run(limit):
            c["framing"], stats = frames.advance_frames(c, None, day=DAY, revision=REV,
                analyze=analyze, max_attempts=limit, sleep=lambda _: None)
            return stats

        self.assertEqual(run(2), {"eligibleSources": 4, "analyzed": 1, "attempted": 2, "failed": 1})
        self.assertEqual(run(2)["analyzed"], 3)
        self.assertEqual(run(2)["analyzed"], 4)
        self.assertEqual(run(2)["attempted"], 0)
        self.assertEqual(calls, [source(1), source(2), source(3), source(4), source(1)])
        c["providerFallbacks"].pop(frames.source_id(source(3)))
        c["assets"]["exact"]["sha256"] = "9" * 64
        kept = frames.retained_frames(c, c, REV, DAY)
        self.assertEqual(set(kept["rows"]), {source(2), source(4)})
        self.assertFalse(frames.retained_frames(c, c, "b" * 64, DAY)["rows"])

    def test_completed_uncertain_and_changed_source(self):
        c = catalog()
        c["framing"] = {"schema": 1, "algorithm": REV, "cursor": source(4), "rows": {
            source(1): [DIGEST, 626, 457, DAY, True],
            source(2): [DIGEST, 626, 457, DAY, {**FOCUS, "head": [0, 0, 2, 1]}],
            source(3, True): [DIGEST, 626, 457, DAY, FOCUS]}}
        self.assertEqual(set(frames.retained_frames(c, c, REV, DAY)["rows"]), {source(1)})
        self.assertTrue(frames.valid_frame(True))
        self.assertFalse(frames.valid_frame({**FOCUS, "x": float("nan")}))
        self.assertFalse(frames.valid_frame({**FOCUS, "head": [0, 0, 0, 1]}))


if __name__ == "__main__":
    unittest.main()
