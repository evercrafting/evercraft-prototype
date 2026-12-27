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

# Only known publisher/monitor/documentation changes may retain a previously verified
# runtime receipt. Do not treat failed tests or policy/engine edits as compatible.
NON_RUNTIME_MONITOR_FILES=frozenset({
    ".github/workflows/live-monitor.yml", "HANDOFF.md", "MONITORING.md",
    "scripts/live-monitor/rules-intake.mjs", "tests/rules-intake.test.mjs",
    ".github/workflows/rules-sync.yml", "scripts/commander-policy/load-commander-admission.py",
    "tests/commander-admission-loader.test.py",
})

def pages_merge(revision):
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
    return number, tested_head, pr

def unchanged_monitor_parent(revision, tested_head, pr, exact):
    statuses=json.loads(gh("commits/"+tested_head+"/status")).get("statuses",[])
    gates=[x for x in statuses if x.get("context")=="evercraft/release-gate"]
    need(len(gates)==1 and gates[0].get("state")=="failure",
         "Current protected evercraft/release-gate did not pass")
    target=re.fullmatch(r"https://github\.com/"+re.escape(REPO)+r"/actions/runs/(\d+)",gates[0].get("target_url",""))
    need(target,"Invalid held monitor gate")
    run_id=target[1]
    run=json.loads(gh("actions/runs/"+run_id))
    need(str(run.get("id"))==run_id and run.get("repository",{}).get("full_name")==REPO
         and run.get("head_repository",{}).get("full_name")==REPO
         and run.get("path")==".github/workflows/release-gate.yml"
         and run.get("event") in ("workflow_run","workflow_dispatch")
         and run.get("head_branch")=="main" and run.get("status")=="completed"
         and run.get("conclusion")=="failure","Invalid held monitor gate")
    result=json.loads(gh("actions/runs/"+run_id+"/jobs?filter=latest&per_page=100"))
    jobs=result.get("jobs",[])
    expected={"tests","std-calibration / calibration","std-mobile / mobile (iPhone 13)",
        "std-rules / test","std-contributions / score-contributions",
        "std-mobile / mobile (Pixel 7)","std-role / role-sampling","release-gate"}
    need(len(jobs)==len(expected)==result.get("total_count") and {j.get("name") for j in jobs}==expected
         and all(j.get("status")=="completed" and str(j.get("run_id"))==run_id
                 and j.get("conclusion")==("failure" if j["name"]=="release-gate" else "success")
                 for j in jobs),"Monitor merge did not pass all substantive protected tests")
    commit=json.loads(gh("commits/"+revision))
    parents=commit.get("parents",[])
    files=commit.get("files",[])
    need(commit.get("sha")==revision and len(parents)==2 and parents[1].get("sha")==tested_head
         and GIT.fullmatch(parents[0].get("sha","")) and isinstance(files,list)
         and 0<len(files)<=len(NON_RUNTIME_MONITOR_FILES) and len(files)==pr.get("changed_files")
         and len({f.get("filename") for f in files})==len(files)
         and all(f.get("filename") in NON_RUNTIME_MONITOR_FILES and f.get("status") in ("added","modified")
                 and not f.get("previous_filename") for f in files),
         "Held merge includes changes outside exact non-runtime monitor scope")
    parent=parents[0]["sha"]
    parent_html=web("https://raw.githubusercontent.com/"+REPO+"/"+parent+"/index.html",512*1024)
    need(parent_html==exact,"Monitor merge changed the verified shell bytes")
    return parent

def latest_verified_pages(live, registry_sha, comprehensive_sha, receipt_sha):
    """Verify the live shell against protected exact inputs. A non-runtime
    monitor merge with all substantive checks passed may reuse its independently
    verified parent runtime; no failed compatibility test is accepted.
    """
    branch=json.loads(gh("git/ref/heads/main"))
    revision=branch.get("object",{}).get("sha","")
    need(branch.get("ref")=="refs/heads/main" and GIT.fullmatch(revision),"Invalid protected main ref")
    current=revision
    exact=web("https://raw.githubusercontent.com/"+REPO+"/"+revision+"/index.html",512*1024)
    need(shell(exact)==shell(live),"Latest protected main is not the deployed Pages shell")
    for _ in range(4):
        number,tested_head,pr=pages_merge(revision)
        try:
            gate_id,_=exact_status_run(tested_head,"evercraft/release-gate",".github/workflows/release-gate.yml",
                {"workflow_run","workflow_dispatch"})
            break
        except ValueError as e:
            if str(e)!="Current protected evercraft/release-gate did not pass":
                raise
            exact_status_run(revision,"evercraft/production-verify",".github/workflows/release-verify.yml",
                {"push","workflow_dispatch"},True)
            revision=unchanged_monitor_parent(revision,tested_head,pr,exact)
    else:
        raise ValueError("No verified runtime within bounded monitor ancestry")
    production_id,production=exact_status_run(revision,"evercraft/production-verify",".github/workflows/release-verify.yml",
        {"push","workflow_dispatch"},True)
    stamp=datetime.fromisoformat(production["updated_at"].replace("Z","+00:00"))
    need(stamp.tzinfo is not None and stamp<=datetime.now(timezone.utc),"Invalid current deployment verification clock")
    receipt={"revision":revision,"testedHead":tested_head,"pullRequest":number,"compatibilityRunId":gate_id,
        "productionVerificationRunId":production_id,"outcome":"verified","compatiblePolicySha256":registry_sha,
        "comprehensiveArtifactSha256":comprehensive_sha,"verifiedAt":stamp.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00","Z")}
    verify_pages_receipt(receipt,registry_sha,comprehensive_sha,receipt_sha)
    need(json.loads(gh("git/ref/heads/main")).get("object",{}).get("sha")==current,
         "Protected Pages main changed during compatibility verification")
    need(shell(web("https://joinevercraft.com/",512*1024))==shell(exact),"Pages deployment changed during compatibility verification")
    return receipt

EVIDENCE_ISSUE=808
EVIDENCE_OWNER_ID=363277990
EVIDENCE_PREFIX="evercraft-hosted-evidence-v1\n"
HOSTED_VERSION_URL="https://evercraft.evercraft-app.workers.dev/api/version"

def verified_hosted_evidence(version, registry_sha, comprehensive_sha, receipt_sha, now=None):
    """Accept only an immutable owner-authenticated sanitized receipt from the
    locked evidence issue. The private producer retains its own release-log and
    Actions token. Neither the receipt nor comment can change policy bytes.
    """
    now=now or datetime.now(timezone.utc)
    def timestamp(value):
        if not isinstance(value,str):raise ValueError("Missing evidence timestamp")
        t=datetime.fromisoformat(value.replace("Z","+00:00"))
        need(t.tzinfo is not None,"Invalid evidence timestamp")
        return t.astimezone(timezone.utc)
    issue=json.loads(gh("issues/"+str(EVIDENCE_ISSUE)))
    need(issue.get("id")==7168108417 and issue.get("number")==EVIDENCE_ISSUE
         and issue.get("locked") is True and issue.get("state")=="closed"
         and issue.get("user",{}).get("id")==EVIDENCE_OWNER_ID,
         "Hosted evidence channel is not the locked owner channel")
    # The channel is locked and only one receipt is emitted per verified release.
    # Fetch just the latest page, preserving receipts for long-lived builds.
    count=issue.get("comments")
    need(type(count) is int and 0<count<=100000,"Hosted evidence channel has no usable receipts")
    page=(count-1)//100+1
    comments=json.loads(gh("issues/"+str(EVIDENCE_ISSUE)+"/comments?per_page=100&page="+str(page)))
    need(isinstance(comments,list) and len(comments)==count-(page-1)*100,
         "Hosted evidence channel response incomplete")
    expected={"registrySha256":registry_sha,"comprehensiveSha256":comprehensive_sha,"candidateReceiptSha256":receipt_sha}
    need(version.get("commanderCompatibility")==expected and GIT.fullmatch(version.get("commit","")),
         "Hosted live candidate inputs differ")
    receipts=[]
    for row in comments:
        if row.get("user",{}).get("id")!=EVIDENCE_OWNER_ID or row.get("user",{}).get("login")!="evercrafting":
            continue
        body=row.get("body","")
        if not isinstance(body,str) or not body.startswith(EVIDENCE_PREFIX):continue
        need(len(body)<=4096 and row.get("author_association")=="OWNER"
             and row.get("created_at")==row.get("updated_at")
             and re.fullmatch(r"https://github\.com/"+re.escape(REPO)+r"/issues/808#issuecomment-\d+",row.get("html_url","")),
             "Hosted evidence comment is not an immutable owner receipt")
        envelope=json.loads(body[len(EVIDENCE_PREFIX):])
        need(set(envelope)=={"schemaVersion","kind","candidateReceiptSha256","hostedBuiltAt","receipt"}
             and envelope["schemaVersion"]==1 and envelope["kind"]=="hosted-compatibility-evidence",
             "Unrecognized hosted evidence envelope")
        proof=envelope["receipt"]
        need(isinstance(proof,dict) and set(proof)=={"revision","releaseRecordSha256","compatibilityRunId","releaseRunId","outcome",
             "compatiblePolicySha256","comprehensiveArtifactSha256","verifiedAt"}
             and GIT.fullmatch(proof.get("revision","")) and SHA.fullmatch(proof.get("releaseRecordSha256",""))
             and re.fullmatch(r"\d+",proof.get("compatibilityRunId","")) and proof["releaseRunId"]==proof["compatibilityRunId"]
             and proof["outcome"]=="verified" and SHA.fullmatch(envelope.get("candidateReceiptSha256",""))
             and SHA.fullmatch(proof.get("compatiblePolicySha256","")) and SHA.fullmatch(proof.get("comprehensiveArtifactSha256","")),
             "Invalid hosted evidence fields")
        created=timestamp(row["created_at"])
        verified=timestamp(proof["verifiedAt"])
        built=timestamp(envelope["hostedBuiltAt"])
        need(built<=verified<=created<=now,"Invalid hosted evidence clock")
        if (proof["revision"]==version["commit"] and envelope["hostedBuiltAt"]==version.get("builtAt")
                and proof["compatiblePolicySha256"]==registry_sha and proof["comprehensiveArtifactSha256"]==comprehensive_sha
                and envelope["candidateReceiptSha256"]==receipt_sha):
            receipts.append((created,proof))
    need(json.loads(gh("issues/"+str(EVIDENCE_ISSUE))).get("comments")==count,
         "Hosted evidence channel changed during verification")
    need(receipts,"No authenticated evidence for the exact running hosted revision")
    receipts.sort(key=lambda pair:pair[0],reverse=True)
    need(all(p==receipts[0][1] for _,p in receipts),"Conflicting hosted compatibility receipts")
    return receipts[0][1]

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
    # Keep the original reviewed admission authentic. A successor requires an
    # owner-authenticated receipt produced by the private release authority;
    # the public publisher never receives private repository credentials.
    need(SHA.fullmatch(hosted["releaseRecordSha256"]) and re.fullmatch(r"\d+",hosted["compatibilityRunId"]),"Missing exact hosted release receipt")
    version=json.loads(web("https://evercraft.evercraft-app.workers.dev/api/version",64*1024))
    need(version.get("commanderCompatibility")=={"registrySha256":registry_sha,
        "comprehensiveSha256":comprehensive_sha,"candidateReceiptSha256":receipt_sha},
        "Hosted executing build did not embed the exact protected compatibility inputs")
    if version.get("commit")!=hosted["revision"]:
        hosted=verified_hosted_evidence(version,registry_sha,comprehensive_sha,receipt_sha)
        need(json.loads(web(HOSTED_VERSION_URL,64*1024))==version,
             "Hosted deployment changed during evidence verification")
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
    if proof.get("successorReference"):
        # The original reviewed fixture is a release-identity anchor only.
        # A successor's candidate-specific proof is retained solely while
        # those exact executing revisions remain deployed.
        record=json.loads(manifest_path.read_bytes())
        need(record.get("schemaVersion")==1 and record.get("kind")=="commander-renewal","Missing protected deployment anchor")
        deployment=verify_live_consumers(record["consumers"],record["registrySha256"],record["comprehensiveSha256"])
        if proof.get("verificationKind") in ("next-policy","quarantined-successor-policy") or any(deployment[surface]["revision"]!=consumers[surface]["revision"] for surface in ("pages","hosted")):
            active=metadata/"active-candidate"
            active.mkdir(parents=True,exist_ok=False)
            script_dir=Path(__file__).resolve().parent
            subprocess.run(["node",str(script_dir/"commander-next-read-candidate.mjs"),str(active),predecessor,"--active"],check=True,timeout=30)
            subprocess.run(["python3",str(script_dir/"commander-next-live-proof.py"),str(active)],check=True,timeout=110)
            verified=json.loads((active/"live-proof.json").read_bytes())
            need(verified["originRevision"]==proof["candidateOrigin"] and all(
                verified[s]["release"]["revision"]==deployment[s]["revision"] and
                verified[s]["compatibility"]["candidateReceiptSha256"]==proof["candidateReceiptSha256"] and
                verified[s]["compatibility"]["registrySha256"]==status["commander"]["artifactSha256"] and
                verified[s]["compatibility"]["transcriptSha256"]==consumers[s]["transcriptSha256"]
                for s in ("pages","hosted")),"Active successor changed during independent deployment proof")
            consumers={s:{**verified[s]["release"],"compatiblePolicySha256":status["commander"]["artifactSha256"],
                "comprehensiveArtifactSha256":status["comprehensive"]["artifactSha256"],"verifiedAt":verified["verifiedAt"],
                "candidateReceiptSha256":proof["candidateReceiptSha256"],"transcriptSha256":verified[s]["compatibility"]["transcriptSha256"],
                "caseCount":verified[s]["compatibility"]["caseCount"]} for s in ("pages","hosted")}
            (metadata/"active-proof.json").write_text(json.dumps(verified))
    elif manifest_path.exists():
        record=json.loads(manifest_path.read_bytes())
        need(record.get("schemaVersion")==1 and record.get("kind")=="commander-renewal" and
             record.get("registrySha256")==status["commander"]["artifactSha256"] and
             record.get("comprehensiveSha256")==status["comprehensive"]["artifactSha256"],
             "Renewal compatibility record does not match exact existing policy and CR")
        consumers=record["consumers"]
    if not proof.get("successorReference"):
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

