"""Read exact release evidence for the current protected scheduled publisher.
A candidate artifact alone can never authorize activation.
"""
import argparse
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
    pages,hosted=m["consumers"]["pages"],m["consumers"]["hosted"]
    need(GIT.fullmatch(pages["revision"]) and GIT.fullmatch(pages["testedHead"]) and GIT.fullmatch(hosted["revision"]),"Invalid consumer revisions")
    need(isinstance(pages["pullRequest"],int) and pages["pullRequest"]>0 and re.fullmatch(r"\d+",pages["compatibilityRunId"]),"Invalid Pages gate identity")
    pr=json.loads(gh("pulls/"+str(pages["pullRequest"])))
    need(pr.get("merged") is True and pr.get("merge_commit_sha")==pages["revision"] and pr.get("head",{}).get("sha")==pages["testedHead"],"Pages consumer did not pass protected merge")
    statuses=json.loads(gh("commits/"+pages["testedHead"]+"/status")).get("statuses",[])
    gate=[s for s in statuses if s.get("context")=="evercraft/release-gate"]
    need(len(gate)==1 and gate[0].get("state")=="success" and gate[0].get("target_url","").endswith("/actions/runs/"+pages["compatibilityRunId"]),"Pages exact protected gate did not pass")
    exact=web("https://raw.githubusercontent.com/"+REPO+"/"+pages["revision"]+"/index.html",512*1024)
    live=web("https://joinevercraft.com/",512*1024)
    need(shell(exact)==shell(live),"Pages deployed shell differs from tested admission")
    # Hosted compatibility/release evidence is reviewed on protected main
    # from the existing private mirror release log. Confirm the exact public
    # deployed build separately; never grant this workflow mirror credentials.
    need(SHA.fullmatch(hosted["releaseRecordSha256"]) and re.fullmatch(r"\d+",hosted["compatibilityRunId"]),"Missing exact hosted release receipt")
    version=json.loads(web("https://evercraft.evercraft-app.workers.dev/api/version",64*1024))
    need(version.get("commit")==hosted["revision"],"Hosted deployed consumer differs from approved receipt")
    (metadata/"run.json").write_bytes(run_bytes)
    (metadata/"artifact.json").write_bytes(artifact_bytes)
    (metadata/"archive-sha256.txt").write_text(digest+"\n")

if __name__=="__main__":
    cli=argparse.ArgumentParser()
    for name in ("manifest","metadata","archive"):cli.add_argument(name,type=Path)
    args=cli.parse_args();load(args.manifest,args.metadata,args.archive)
