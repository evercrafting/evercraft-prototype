"""Read exact release evidence for the current protected scheduled publisher.
A candidate artifact alone can never authorize activation.
"""
import argparse
import base64
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
from urllib.request import Request, build_opener, HTTPRedirectHandler
from zipfile import ZipFile

REPO="evercrafting/evercraft-prototype"
GIT=re.compile(r"^[a-f0-9]{40}$")
SHA=re.compile(r"^[a-f0-9]{64}$")

def need(value, reason):
    if not value:
        raise ValueError(reason)

def gh(path):
    return subprocess.check_output(["gh","api","--method","GET","repos/"+REPO+"/"+path],timeout=30)

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*_,**__):
        raise ValueError("Unexpected live-source redirect")

def web(url,limit):
    with build_opener(NoRedirect).open(Request(url,headers={"Cache-Control":"no-cache","User-Agent":"EverCraftRulesObserver/1.0"}),timeout=12) as response:
        body=response.read(limit+1)
        need(response.status==200 and response.geturl()==url and 0<len(body)<=limit,"Live source did not verify")
        return body

def shell(html):
    html=html.decode("utf-8")
    meta=re.findall(r'<meta name="evercraft-shell-version" content="([^"]+)">',html)
    pins=set(re.findall(r'"app\.js\?v=(5\.0\.release-[a-f0-9]{64}-diagnostics1(?:-[a-z0-9.-]+)?)"',html))
    need(len(meta)==1 and len(pins)==1,"Invalid exact Pages shell identity")
    return meta[0],next(iter(pins))

def verify_pages_receipt(pages, registry_sha, comprehensive_sha, receipt_sha):
    need(GIT.fullmatch(pages["revision"]) and GIT.fullmatch(pages["testedHead"]),"Invalid Pages consumer revisions")
    need(isinstance(pages["pullRequest"],int) and pages["pullRequest"]>0 and re.fullmatch(r"\d+",pages["compatibilityRunId"]),"Invalid Pages gate identity")
    pr=json.loads(gh("pulls/"+str(pages["pullRequest"])))
    need(pr.get("merged") is True and pr.get("merge_commit_sha")==pages["revision"] and pr.get("head",{}).get("sha")==pages["testedHead"],"Pages consumer did not pass protected merge")
    statuses=json.loads(gh("commits/"+pages["testedHead"]+"/status")).get("statuses",[])
    gate=[s for s in statuses if s.get("context")=="evercraft/release-gate"]
    need(len(gate)==1 and gate[0].get("state")=="success" and gate[0].get("target_url","").endswith("/actions/runs/"+pages["compatibilityRunId"]),"Pages exact protected gate did not pass")
    # The exact mandatory test input must be identical on tested head and
    # merged shell, not merely an asserted hash in an admission record.
    for revision in (pages["testedHead"],pages["revision"]):
        root="https://raw.githubusercontent.com/"+REPO+"/"+revision+"/tests/fixtures/"
        registry=web(root+"commander-dec14-policy.json",512*1024)
        receipt_bytes=web(root+"commander-dec14-candidate-receipt.json",64*1024)
        tested=json.loads(receipt_bytes)
        need(hashlib.sha256(registry).hexdigest()==registry_sha and
             tested.get("kind")=="candidate-not-admitted" and
             tested.get("registrySha256")==registry_sha and tested.get("comprehensiveSha256")==comprehensive_sha and
             (receipt_sha is None or hashlib.sha256(receipt_bytes).hexdigest()==receipt_sha),
             "Pages compatibility test did not use the admitted candidate bytes")
        tested_receipt_sha=hashlib.sha256(receipt_bytes).hexdigest()
        need(receipt_sha is None or tested_receipt_sha==receipt_sha,"Different candidate test receipt")
        receipt_sha=tested_receipt_sha
    return receipt_sha

def exact_status_run(revision, context, workflow, events, head_required=False):
    """Read a real protected status and its successful workflow, not a caller-provided receipt."""
    statuses=json.loads(gh("commits/"+revision+"/status")).get("statuses",[])
    matches=[s for s in statuses if s.get("context")==context]
    need(len(matches)==1 and matches[0].get("state")=="success","Current protected "+context+" did not pass")
    target=re.fullmatch(r"https://github\.com/"+re.escape(REPO)+r"/actions/runs/(\d+)",matches[0].get("target_url",""))
    need(target,"Invalid protected workflow status URL")
    run_id=target[1]
    run=json.loads(gh("actions/runs/"+run_id))
    need(str(run.get("id"))==run_id and run.get("repository",{}).get("full_name")==REPO and
         run.get("head_repository",{}).get("full_name")==REPO and run.get("path")==workflow and
         run.get("event") in events and run.get("head_branch")=="main" and
         run.get("status")=="completed" and run.get("conclusion")=="success" and
         (not head_required or run.get("head_sha")==revision),"Current protected workflow did not verify")
    return run_id,run

def latest_verified_pages(live, registry_sha, comprehensive_sha, receipt_sha):
    """Recover the exact currently served shell using ONLY the existing protected
    main merge, gate, production verification, and unchanged compatibility bytes.
    No new policy, cross-repository credential, or untested running revision.
    """
    branch=json.loads(gh("git/ref/heads/main"))
    revision=branch.get("object",{}).get("sha","")
    need(branch.get("ref")=="refs/heads/main" and GIT.fullmatch(revision),"Invalid protected main ref")
    exact=web("https://raw.githubusercontent.com/"+REPO+"/"+revision+"/index.html",512*1024)
    need(shell(exact)==shell(live),"Latest protected main is not the deployed Pages shell")
    associated=json.loads(gh("commits/"+revision+"/pulls"))
    need(isinstance(associated,list) and len(associated)<=100,"Ambiguous current Pages merge")
    matching=[pr for pr in associated if pr.get("merge_commit_sha")==revision and pr.get("merged_at") and
        pr.get("base",{}).get("ref")=="main" and pr.get("base",{}).get("repo",{}).get("full_name")==REPO]
    need(len(matching)==1 and isinstance(matching[0].get("number"),int),"No unique protected Pages merge")
    number=matching[0]["number"]
    pr=json.loads(gh("pulls/"+str(number)))
    tested_head=pr.get("head",{}).get("sha","")
    need(pr.get("merged") is True and pr.get("merge_commit_sha")==revision and GIT.fullmatch(tested_head) and
         pr.get("base",{}).get("ref")=="main" and pr.get("base",{}).get("repo",{}).get("full_name")==REPO and
         pr.get("head",{}).get("repo",{}).get("full_name")==REPO,"No exact current protected Pages merge")
    gate_id,_=exact_status_run(tested_head,"evercraft/release-gate",".github/workflows/release-gate.yml",
        {"workflow_run","workflow_dispatch"})
    production_id,production=exact_status_run(revision,"evercraft/production-verify",".github/workflows/release-verify.yml",
        {"push","workflow_dispatch"},True)
    stamp=datetime.fromisoformat(production["updated_at"].replace("Z","+00:00"))
    need(stamp.tzinfo is not None and stamp<=datetime.now(timezone.utc),"Invalid current deployment verification clock")
    receipt={"revision":revision,"testedHead":tested_head,"pullRequest":number,"compatibilityRunId":gate_id,
        "productionVerificationRunId":production_id,"outcome":"verified","compatiblePolicySha256":registry_sha,
        "comprehensiveArtifactSha256":comprehensive_sha,"verifiedAt":stamp.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00","Z")}
    verify_pages_receipt(receipt,registry_sha,comprehensive_sha,receipt_sha)
    # A release appearing between the first fetch and these authenticated
    # checks cannot gain admission to a now-different live shell.
    need(shell(web("https://joinevercraft.com/",512*1024))==shell(exact),"Pages deployment changed during compatibility verification")
    return receipt

def verify_live_consumers(consumers, registry_sha, comprehensive_sha, receipt_sha=None):
    need(SHA.fullmatch(registry_sha) and SHA.fullmatch(comprehensive_sha), "Invalid candidate compatibility digests")
    pages,hosted=consumers["pages"],consumers["hosted"]
    need(GIT.fullmatch(hosted["revision"]),"Invalid hosted consumer revision")
    # The reviewed protected admission is always authentic first. Never use
    # automatic discovery to repair an invalid original gate or fixture.
    receipt_sha=verify_pages_receipt(pages,registry_sha,comprehensive_sha,receipt_sha)
    exact=web("https://raw.githubusercontent.com/"+REPO+"/"+pages["revision"]+"/index.html",512*1024)
    live=web("https://joinevercraft.com/",512*1024)
    if shell(exact)!=shell(live):
        pages=latest_verified_pages(live,registry_sha,comprehensive_sha,receipt_sha)
    # Hosted compatibility/release evidence is reviewed on protected main
    # from the existing private mirror release log. Confirm the exact public
    # deployed build separately; never grant this workflow mirror credentials.
    need(SHA.fullmatch(hosted["releaseRecordSha256"]) and re.fullmatch(r"\d+",hosted["compatibilityRunId"]),"Missing exact hosted release receipt")
    version=json.loads(web("https://evercraft.evercraft-app.workers.dev/api/version",64*1024))
    need(version.get("commit")==hosted["revision"],"Hosted deployed consumer differs from approved receipt")
    need(version.get("commanderCompatibility")=={"registrySha256":registry_sha,
        "comprehensiveSha256":comprehensive_sha,"candidateReceiptSha256":receipt_sha},
        "Hosted executing build did not embed the exact protected compatibility inputs")
    return {"pages":pages,"hosted":hosted}

def load(manifest_path,metadata,archive):
    m=json.loads(manifest_path.read_bytes())
    need(m.get("schemaVersion")==1 and m.get("kind")=="first-commander-publication","No protected reviewed admission")
    run,artifact=m["candidateRunId"],m["artifactId"]
    need(re.fullmatch(r"\d+",run) and re.fullmatch(r"\d+",artifact) and SHA.fullmatch(m["artifactSha256"]),"Invalid exact artifact identity")
    metadata.mkdir(parents=True,exist_ok=True)
    run_bytes=gh("actions/runs/"+run);artifact_bytes=gh("actions/artifacts/"+artifact)
    a=json.loads(artifact_bytes)
    need(a.get("size_in_bytes",0)<=12*1024*1024 and a.get("digest")=="sha256:"+m["artifactSha256"],"Artifact metadata mismatch")
    data=gh("actions/artifacts/"+artifact+"/zip")
    digest=hashlib.sha256(data).hexdigest()
    need(len(data)<=12*1024*1024 and digest==m["artifactSha256"],"Artifact archive mismatch")
    archive.mkdir(parents=True,exist_ok=True)
    names={"registry.json":512*1024,"comprehensive.json":5*1024*1024,"comprehensive-status.json":64*1024,
           "format-observation.json":512*1024,"candidate-receipt.json":64*1024,"commander-observation.json":512*1024,
           **{key+".html":2*1024*1024 for key in ("ban","brackets","format","restricted")}}
    with ZipFile(io.BytesIO(data)) as z:
        rows=z.infolist()
        need(len(rows)==len(names) and {row.filename for row in rows}==set(names),"Artifact contains unexpected entries")
        for row in rows:
            need(0<row.file_size<=names[row.filename] and not row.is_dir(),"Invalid artifact entry length")
            (archive/row.filename).write_bytes(z.read(row))
    need(hashlib.sha256((archive/"candidate-receipt.json").read_bytes()).hexdigest()==m["candidateReceiptSha256"],"Exact candidate receipt mismatch")
    candidate=json.loads((archive/"candidate-receipt.json").read_bytes())
    registry_sha=hashlib.sha256((archive/"registry.json").read_bytes()).hexdigest()
    comprehensive_sha=hashlib.sha256((archive/"comprehensive.json").read_bytes()).hexdigest()
    need(candidate.get("kind")=="candidate-not-admitted" and candidate.get("registrySha256")==registry_sha and
         candidate.get("comprehensiveSha256")==comprehensive_sha,"Archived compatibility inputs differ")
    consumers=verify_live_consumers(m["consumers"],registry_sha,comprehensive_sha,m["candidateReceiptSha256"])
    (metadata/"consumers.json").write_text(json.dumps(consumers))
    (metadata/"run.json").write_bytes(run_bytes)
    (metadata/"artifact.json").write_bytes(artifact_bytes)
    (metadata/"archive-sha256.txt").write_text(digest+"\n")

def load_renewal(predecessor,prior_dir,metadata,manifest_path):
    need(GIT.fullmatch(predecessor),"Invalid protected predecessor")
    prior_seal=(prior_dir/"seal.json").read_bytes()
    need(0<len(prior_seal)<=64*1024,"Invalid predecessor seal")
    seal=json.loads(prior_seal)
    proof=seal["proof"]
    status=seal["status"]
    ref=json.loads(gh("git/ref/heads/rules-data"))
    need(ref.get("object",{}).get("sha")==predecessor,"Protected generated ref changed before renewal")
    rows=json.loads(gh("commits?sha="+predecessor+"&path=commander%2Fseal.json&per_page=1"))
    need(isinstance(rows,list) and len(rows)==1 and GIT.fullmatch(rows[0]["sha"]),"No exact prior protected seal-changing commit")
    origin=rows[0]
    raw=json.loads(gh("contents/commander/seal.json?ref="+origin["sha"]))
    need(raw.get("encoding")=="base64" and base64.b64decode(raw["content"])==prior_seal,
         "Prior immutable source seal differs from predecessor")
    need(re.fullmatch(r"\d+",proof["producerRunId"]),"Invalid previous producer run ID")
    run_bytes=gh("actions/runs/"+proof["producerRunId"])
    # Retain the prior immutable evidence. A successor Pages revision must
    # be independently verified using the same protected gate, production
    # verification and exact compatibility bytes. A hosted change still
    # requires a separately reviewed protected-main release record.
    consumers=proof["consumers"]
    if manifest_path.exists():
        record=json.loads(manifest_path.read_bytes())
        need(record.get("schemaVersion")==1 and record.get("kind")=="commander-renewal" and
             record.get("registrySha256")==status["commander"]["artifactSha256"] and
             record.get("comprehensiveSha256")==status["comprehensive"]["artifactSha256"],
             "Renewal compatibility record does not match exact existing policy and CR")
        consumers=record["consumers"]
    consumers=verify_live_consumers(consumers,status["commander"]["artifactSha256"],status["comprehensive"]["artifactSha256"])
    metadata.mkdir(parents=True,exist_ok=True)
    (metadata/"origin.json").write_text(json.dumps(origin))
    (metadata/"prior-run.json").write_bytes(run_bytes)
    (metadata/"consumers.json").write_text(json.dumps(consumers))

if __name__=="__main__":
    import sys
    if len(sys.argv)==6 and sys.argv[1]=="--renew":
        _,_,previous,prior,metadata,manifest=sys.argv
        load_renewal(previous,Path(prior),Path(metadata),Path(manifest))
        raise SystemExit(0)
    cli=argparse.ArgumentParser()
    for name in ("manifest","metadata","archive"):cli.add_argument(name,type=Path)
    args=cli.parse_args();load(args.manifest,args.metadata,args.archive)
