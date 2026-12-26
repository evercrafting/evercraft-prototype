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
LATEST="e"*40;LATEST_HEAD="f"*40;REPO=admission.REPO
SHELL=b'<meta name="evercraft-shell-version" content="ec-test"><script>["app.js?v=5.0.release-'+b"a"*64+b'-diagnostics1"]</script>'
NEXT_SHELL=SHELL.replace(b"ec-test",b"ec-next").replace(b"a"*64,b"e"*64)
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
    return {"git/ref/heads/main":pack({}),"actions/runs/123":pack({"id":123}),"actions/artifacts/124":pack({"size_in_bytes":len(data),"digest":"sha256:"+digest(data)}),
            "actions/artifacts/124/zip":data,"pulls/1":pack({"merged":True,"merge_commit_sha":PAGES,"head":{"sha":HEAD}}),
            "commits/"+HEAD+"/status":pack({"statuses":[{"context":"evercraft/release-gate","state":"success","target_url":"https://github.com/repo/actions/runs/100"}]})}

def successor_routes(record,api):
    base={"ref":"main","repo":{"full_name":REPO}}
    head={"sha":LATEST_HEAD,"repo":{"full_name":REPO}}
    pr={"number":2,"merged":True,"merged_at":"2026-12-20T02:00:00Z",
        "merge_commit_sha":LATEST,"base":base,"head":head}
    def status(context,runid):
        return pack({"statuses":[{"context":context,"state":"success",
            "target_url":f"https://github.com/{REPO}/actions/runs/{runid}"}]})
    def run(runid,path,event,sha):
        return pack({"id":runid,"path":".github/workflows/"+path,"event":event,"head_branch":"main",
            "head_sha":sha,"repository":{"full_name":REPO},"head_repository":{"full_name":REPO},
            "status":"completed","conclusion":"success","updated_at":"2026-12-20T02:05:00Z"})
    api.update({"git/ref/heads/main":pack({"ref":"refs/heads/main","object":{"sha":LATEST}}),
        "commits/"+LATEST+"/pulls":pack([pr]),"pulls/2":pack(pr),
        "commits/"+LATEST_HEAD+"/status":status("evercraft/release-gate",200),
        "commits/"+LATEST+"/status":status("evercraft/production-verify",201),
        "actions/runs/200":run(200,"release-gate.yml","workflow_run",PAGES),
        "actions/runs/201":run(201,"release-verify.yml","push",LATEST)})

def successor_web(url,limit):
    if url=="https://joinevercraft.com/" or (LATEST in url and url.endswith("/index.html")):
        return NEXT_SHELL
    return web(url,limit)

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
            return json.loads((root/"metadata/consumers.json").read_text())
    def test_exact_archive_and_live_identity(self):
        self.assertEqual(self.exercise(),consumers())
    def test_current_compatible_successor(self):
        receipt=self.exercise(alter=successor_routes,serve=successor_web)
        self.assertEqual(receipt["hosted"],consumers()["hosted"])
        self.assertEqual(receipt["pages"],{"revision":LATEST,"testedHead":LATEST_HEAD,"pullRequest":2,
             "compatibilityRunId":"200","productionVerificationRunId":"201","outcome":"verified",
             "compatiblePolicySha256":digest(REGISTRY),"comprehensiveArtifactSha256":digest(CR),
             "verifiedAt":"2026-12-20T02:05:00.000Z"})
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
    def test_successor_requires_all_protected_evidence(self):
        def altered(path,transform):
            def configure(record,api):
                successor_routes(record,api)
                api[path]=pack(transform(json.loads(api[path])))
            return configure
        def updated(**fields):
            return lambda row:{**row,**fields}
        cases=[
            altered("pulls/1",updated(merged=False)),
            altered("commits/"+LATEST+"/pulls",lambda rows:rows+rows),
            altered("pulls/2",updated(head={"sha":LATEST_HEAD,"repo":{"full_name":"wrong/repo"}})),
            altered("commits/"+LATEST_HEAD+"/status",updated(statuses=[])),
            altered("commits/"+LATEST+"/status",updated(statuses=[])),
            altered("actions/runs/200",updated(conclusion="failure")),
            altered("actions/runs/200",updated(repository={"full_name":"wrong/repo"})),
            altered("actions/runs/200",updated(path=".github/workflows/other.yml")),
            altered("actions/runs/201",updated(head_sha=PAGES)),
            altered("actions/runs/201",updated(event="pull_request")),
            altered("actions/runs/201",updated(conclusion="cancelled")),
        ]
        for configure in cases:
            with self.subTest(configure=configure),self.assertRaises(ValueError):
                self.exercise(alter=configure,serve=successor_web)
        for url_suffix in (LATEST+"/index.html",LATEST_HEAD+"/tests/fixtures/commander-dec14-policy.json",
                           LATEST+"/tests/fixtures/commander-dec14-candidate-receipt.json","/api/version"):
            with self.subTest(url_suffix=url_suffix),self.assertRaises(ValueError):
                self.exercise(alter=successor_routes,serve=lambda url,limit:
                   (pack({"commit":ORIGIN}) if url_suffix=="/api/version" else SHELL if url_suffix.endswith("index.html") else b"bad fixture")
                   if url.endswith(url_suffix) else successor_web(url,limit))
        calls=0
        def raced(url,limit):
            nonlocal calls
            if url=="https://joinevercraft.com/":
                calls+=1
                if calls>1:return SHELL
            return successor_web(url,limit)
        with self.assertRaisesRegex(ValueError,"changed during compatibility verification"):
            self.exercise(alter=successor_routes,serve=raced)

    def test_hosted_evidence_owner_channel_integration(self):
        current="9"*40; built="2026-12-20T03:02:00.000Z"
        version={"commit":current,"builtAt":built,"commanderCompatibility":{
            "registrySha256":digest(REGISTRY),"comprehensiveSha256":digest(CR),"candidateReceiptSha256":digest(RECEIPT)}}
        proof={"revision":current,"releaseRecordSha256":"a"*64,"compatibilityRunId":"301",
               "releaseRunId":"301","outcome":"verified","compatiblePolicySha256":digest(REGISTRY),
               "comprehensiveArtifactSha256":digest(CR),"verifiedAt":"2026-12-20T03:05:00.000Z"}
        envelope={"schemaVersion":1,"kind":"hosted-compatibility-evidence","candidateReceiptSha256":digest(RECEIPT),
                  "hostedBuiltAt":built,"receipt":proof}
        issue={"id":7168108417,"number":808,"locked":True,"state":"closed",
               "user":{"id":363277990},"comments":1}
        comment={"user":{"id":363277990,"login":"evercrafting"},"author_association":"OWNER",
                 "created_at":"2026-12-20T03:06:00Z","updated_at":"2026-12-20T03:06:00Z",
                 "html_url":"https://github.com/evercrafting/evercraft-prototype/issues/808#issuecomment-123",
                 "body":admission.EVIDENCE_PREFIX+json.dumps(envelope)}
        comment_path="issues/808/comments?per_page=100&page=1"
        def configure(record,api):
            api["issues/808"]=pack(issue);api[comment_path]=pack([comment])
        def serve(url,limit):
            return pack(version) if url.endswith("/api/version") else web(url,limit)
        self.assertEqual(self.exercise(alter=configure,serve=serve)["hosted"],proof)
        for mode in ("unlocked","edited","imposter","bad-input","bad-clock","wrong-build","partial"):
            def invalidate(record,api):
                configure(record,api);i=json.loads(api["issues/808"]);c=json.loads(api[comment_path]);e=json.loads(c[0]["body"][len(admission.EVIDENCE_PREFIX):])
                if mode=="unlocked":i["locked"]=False
                elif mode=="edited":c[0]["updated_at"]="2026-12-20T03:07:00Z"
                elif mode=="imposter":c[0]["user"]["id"]=123
                elif mode=="bad-input":e["candidateReceiptSha256"]="0"*64
                elif mode=="bad-clock":e["receipt"]["verifiedAt"]="2026-12-20T03:07:00Z"
                elif mode=="wrong-build":e["hostedBuiltAt"]="2026-12-20T03:01:00Z"
                elif mode=="partial":i["comments"]=2
                c[0]["body"]=admission.EVIDENCE_PREFIX+json.dumps(e)
                api["issues/808"]=pack(i);api[comment_path]=pack(c)
            with self.subTest(mode=mode),self.assertRaises(ValueError):self.exercise(alter=invalidate,serve=serve)
        calls=0
        def race(url,limit):
            nonlocal calls
            if url.endswith("/api/version"):
                calls+=1
                return pack(version if calls==1 else {**version,"commit":"8"*40})
            return web(url,limit)
        with self.assertRaisesRegex(ValueError,"changed during evidence verification"):
            self.exercise(alter=configure,serve=race)

    def test_monitor_only_held_merge_reuses_verified_parent(self):
        current="1"*40; head="2"*40
        def configure(record,api):
            successor_routes(record,api)
            prior=json.loads(api["pulls/2"])
            latest={**prior,"number":3,"merge_commit_sha":current,
                "head":{"sha":head,"repo":{"full_name":REPO}},"changed_files":2}
            def status(context,run_id,state):
                return pack({"statuses":[{"context":context,"state":state,
                    "target_url":f"https://github.com/{REPO}/actions/runs/{run_id}"}]})
            run=json.loads(api["actions/runs/200"])
            production=json.loads(api["actions/runs/201"])
            jobs=["tests","std-calibration / calibration","std-mobile / mobile (iPhone 13)",
                "std-rules / test","std-contributions / score-contributions",
                "std-mobile / mobile (Pixel 7)","std-role / role-sampling","release-gate"]
            api.update({"git/ref/heads/main":pack({"ref":"refs/heads/main","object":{"sha":current}}),
                "commits/"+current+"/pulls":pack([latest]),"pulls/3":pack(latest),
                "commits/"+head+"/status":status("evercraft/release-gate",300,"failure"),
                "commits/"+current+"/status":status("evercraft/production-verify",301,"success"),
                "actions/runs/300":pack({**run,"id":300,"conclusion":"failure"}),
                "actions/runs/301":pack({**production,"id":301,"head_sha":current}),
                "actions/runs/300/jobs?filter=latest&per_page=100":pack({"total_count":len(jobs),"jobs":[
                    {"name":name,"status":"completed","run_id":300,
                    "conclusion":"failure" if name=="release-gate" else "success"} for name in jobs]}),
                "commits/"+current:pack({"sha":current,"parents":[{"sha":LATEST},{"sha":head}],
                    "files":[{"filename":"HANDOFF.md","status":"modified"},
                        {"filename":".github/workflows/live-monitor.yml","status":"modified"}]})})
        def serve(url,limit):
            if current in url and url.endswith("/index.html"):return NEXT_SHELL
            return successor_web(url,limit)
        result=self.exercise(alter=configure,serve=serve)
        self.assertEqual(result["pages"]["revision"],LATEST)
        for path,transform in [
            ("commits/"+current,lambda v:v["files"][0].update(filename="app.js")),
            ("commits/"+current,lambda v:v["files"].append({"filename":"unexpected","status":"added"})),
            ("actions/runs/300/jobs?filter=latest&per_page=100",lambda v:v["jobs"][0].update(conclusion="failure")),
            ("actions/runs/301",lambda v:v.update(conclusion="failure"))]:
            def invalid(record,api):
                configure(record,api);value=json.loads(api[path]);transform(value);api[path]=pack(value)
            with self.subTest(path=path),self.assertRaises(ValueError):
                self.exercise(alter=invalid,serve=serve)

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
    def test_renewal_verifies_compatible_pages_successor(self):
        prior={"proof":{"producerRunId":"123","consumers":consumers()},"status":{"commander":{"artifactSha256":digest(REGISTRY)},"comprehensive":{"artifactSha256":digest(CR)}}}
        raw=pack(prior)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);(root/"seal.json").write_bytes(raw)
            api=routes(archive());successor_routes(None,api)
            api.update({"git/ref/heads/rules-data":pack({"object":{"sha":ORIGIN}}),
                "commits?sha="+ORIGIN+"&path=commander%2Fseal.json&per_page=1":pack([{"sha":ORIGIN}]),
                "contents/commander/seal.json?ref="+ORIGIN:pack({"encoding":"base64","content":base64.b64encode(raw).decode()})})
            with patch.object(admission,"gh",side_effect=lambda path:api[path]),patch.object(admission,"web",side_effect=successor_web):
                admission.load_renewal(ORIGIN,root,root/"meta",root/"missing.json")
            renewed=json.loads((root/"meta/consumers.json").read_text())
            self.assertEqual(renewed["pages"]["revision"],LATEST)
            self.assertEqual(renewed["hosted"],consumers()["hosted"])
if __name__=="__main__":unittest.main()
