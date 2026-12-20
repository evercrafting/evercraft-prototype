"""No network or credentials. Synthetic fixtures can only test refusal/validation."""
import base64
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

ROOT=Path(__file__).resolve().parents[1]/"scripts/commander-policy"
spec=importlib.util.spec_from_file_location("admission",ROOT/"load-commander-admission.py")
admission=importlib.util.module_from_spec(spec);spec.loader.exec_module(admission)
pack=lambda value:json.dumps(value).encode()
digest=lambda value:hashlib.sha256(value).hexdigest()
PAGES="a"*40;HEAD="b"*40;HOSTED="c"*40;ORIGIN="d"*40
SHELL=b'<meta name="evercraft-shell-version" content="ec-test"><script>["app.js?v=5.0.release-'+b"a"*64+b'-diagnostics1"]</script>'
NAMES=("registry.json","comprehensive.json","comprehensive-status.json","format-observation.json","candidate-receipt.json","commander-observation.json","ban.html","brackets.html","format.html","restricted.html")
REGISTRY=b"fixture"; CR=b"fixture"
RECEIPT=pack({"kind":"candidate-not-admitted","registrySha256":digest(REGISTRY),"comprehensiveSha256":digest(CR)})
def archive(extra=False):
    data=io.BytesIO()
    with ZipFile(data,"w") as z:
        for n in NAMES:z.writestr(n,RECEIPT if n=="candidate-receipt.json" else b"fixture")
        if extra:z.writestr("../unexpected",b"bad")
    return data.getvalue()
def consumers():
    return {"pages":{"revision":PAGES,"testedHead":HEAD,"pullRequest":1,"compatibilityRunId":"100"},
            "hosted":{"revision":HOSTED,"releaseRecordSha256":"f"*64,"compatibilityRunId":"101"}}
def web(url,_limit):
    if url.endswith("/api/version"):return pack({"commit":HOSTED,"commanderCompatibility":{"registrySha256":digest(REGISTRY),
        "comprehensiveSha256":digest(CR),"candidateReceiptSha256":digest(RECEIPT)}})
    if url.endswith("/commander-dec14-policy.json"):return REGISTRY
    if url.endswith("/commander-dec14-candidate-receipt.json"):return RECEIPT
    return SHELL
def routes(data):
    return {"actions/runs/123":pack({"id":123}),"actions/artifacts/124":pack({"size_in_bytes":len(data),"digest":"sha256:"+digest(data)}),
            "actions/artifacts/124/zip":data,"pulls/1":pack({"merged":True,"merge_commit_sha":PAGES,"head":{"sha":HEAD}}),
            "commits/"+HEAD+"/status":pack({"statuses":[{"context":"evercraft/release-gate","state":"success","target_url":"https://github.com/repo/actions/runs/100"}]})}

class AdmissionLoader(unittest.TestCase):
    def exercise(self,*,extra=False,alter=None,serve=web):
        data=archive(extra);api=routes(data)
        record={"schemaVersion":1,"kind":"first-commander-publication","candidateRunId":"123","artifactId":"124",
                "artifactSha256":digest(data),"candidateReceiptSha256":digest(RECEIPT),"consumers":consumers()}
        if alter:alter(record,api)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);m=root/"manifest.json";m.write_bytes(pack(record))
            with patch.object(admission,"gh",side_effect=lambda path:api[path]),patch.object(admission,"web",side_effect=serve):
                admission.load(m,root/"metadata",root/"archive")
            self.assertEqual((root/"archive/candidate-receipt.json").read_bytes(),RECEIPT)
    def test_exact_archive_and_live_identity(self):
        self.exercise()
    def test_reject_bad_archive_and_live_receipt(self):
        cases=[{"extra":True},{"alter":lambda m,r:m.update(artifactSha256="0"*64)},
               {"alter":lambda m,r:m.update(candidateReceiptSha256="0"*64)},
               {"alter":lambda m,r:r.update({"pulls/1":pack({"merged":False})})},
               {"alter":lambda m,r:r.update({"commits/"+HEAD+"/status":pack({"statuses":[]})})},
               {"serve":lambda url,limit:pack({"commit":"0"*40}) if url.endswith("/api/version") else web(url,limit)},
               {"serve":lambda url,limit:b"wrong fixture" if url.endswith("/commander-dec14-policy.json") else web(url,limit)},
               {"serve":lambda url,limit:pack({"commit":HOSTED}) if url.endswith("/api/version") else web(url,limit)},
               {"serve":lambda url,limit:SHELL.replace(b"ec-test",b"wrong") if url=="https://joinevercraft.com/" else web(url,limit)}]
        for case in cases:
            with self.subTest(case=case),self.assertRaises(ValueError):self.exercise(**case)
    def test_renewal_uses_prior_immutable_seal_and_existing_receipts(self):
        prior={"proof":{"producerRunId":"123","consumers":consumers()},"status":{"commander":{"artifactSha256":digest(REGISTRY)},"comprehensive":{"artifactSha256":digest(CR)}}}
        raw=pack(prior)
        for changed in (False,True):
            with tempfile.TemporaryDirectory() as tmp:
                root=Path(tmp);(root/"seal.json").write_bytes(raw)
                api=routes(archive());api.update({"git/ref/heads/rules-data":pack({"object":{"sha":ORIGIN}}),
                    "commits?sha="+ORIGIN+"&path=commander%2Fseal.json&per_page=1":pack([{"sha":ORIGIN}]),
                    "contents/commander/seal.json?ref="+ORIGIN:pack({"encoding":"base64","content":base64.b64encode(b"changed" if changed else raw).decode()})})
                with patch.object(admission,"gh",side_effect=lambda path:api[path]),patch.object(admission,"web",side_effect=web):
                    if changed:
                        with self.assertRaises(ValueError):admission.load_renewal(ORIGIN,root,root/"meta",root/"missing.json")
                    else:
                        admission.load_renewal(ORIGIN,root,root/"meta",root/"missing.json")
                        self.assertEqual(json.loads((root/"meta/consumers.json").read_text()),consumers())
if __name__=="__main__":unittest.main()
