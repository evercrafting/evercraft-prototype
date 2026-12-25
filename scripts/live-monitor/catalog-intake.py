"""Read-only catalog health / compatibility intake; no publisher or user writes."""
import datetime as dt
import hashlib
import importlib.util
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

REPO = "evercrafting/evercraft-prototype"
API = "https://api.github.com/repos/" + REPO
SCRY = "https://api.scryfall.com"
MARKER = "<!-- evercraft-catalog-intake-v1 -->"
SHA = re.compile(r"[a-f0-9]{40}")
UTC = dt.timezone.utc

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("Unexpected endpoint redirect")

def request(url, *, method="GET", token=None, payload=None):
    # Only fixed source origins; do not forward credentials to providers.
    u = urllib.parse.urlsplit(url)
    if u.scheme != "https" or u.netloc not in {"api.github.com", "api.scryfall.com", "raw.githubusercontent.com"}:
        raise ValueError("Unapproved API origin")
    headers = {"User-Agent": "EverCraftCatalogMonitor/1.0 (evercrafting.github.io)", "Accept": "application/json"}
    if token:
        if not url.startswith(API + "/"):
            raise ValueError("Refusing credentials on external source")
        headers["Authorization"] = "Bearer " + token
    if payload is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, headers=headers, method=method,
        data=json.dumps(payload).encode() if payload is not None else None)
    with urllib.request.build_opener(NoRedirect()).open(req, timeout=15) as response:
        data = response.read(4_000_001)
        if len(data) > 4_000_000:
            raise ValueError("Response exceeded bounded envelope")
        return json.loads(data), bool(response.headers.get("Deprecation") or response.headers.get("Sunset"))

def timestamp(value):
    try:
        parsed = dt.datetime.fromisoformat(value)
        return parsed if parsed.tzinfo else None
    except (TypeError, ValueError):
        return None

def recent(value, now, hours):
    t = timestamp(value)
    return t is not None and dt.timedelta(0) <= now - t <= dt.timedelta(hours=hours)

def date_valid(value):
    try:
        return isinstance(value, str) and dt.date.fromisoformat(value).isoformat() == value
    except ValueError:
        return False

def unique_rows(rows, identity):
    if not isinstance(rows, list) or not rows:
        return False
    try:
        ids = [identity(row) for row in rows]
        return all(isinstance(i, str) and i for i in ids) and len(set(ids)) == len(ids)
    except (TypeError, KeyError, IndexError):
        return False

def card_findings(releases, catalog, now):
    out = []
    today = now.astimezone(ZoneInfo("America/Chicago")).date()
    if not isinstance(releases, dict) or releases.get("schema") != 1:
        out.append("Card Directory: published releases schema incompatible")
    else:
        asof = releases.get("asOf")
        if not date_valid(asof) or not dt.timedelta(0) <= today-dt.date.fromisoformat(asof) <= dt.timedelta(days=1):
            out.append("Card Directory: release snapshot stale or invalid")
        for kind, identity in (("previews", lambda r:r["id"]), ("prints", lambda r:r[8])):
            rows = releases.get(kind)
            # A genuinely empty preview list can be legitimate.
            if not isinstance(rows,list) or (rows != [] and not unique_rows(rows,identity)):
                out.append("Card Directory: incompatible " + kind + " records")
        if releases.get("previews")==[] and releases.get("prints")==[]:
            out.append("Card Directory: both release lanes unexpectedly empty")
    rev = catalog.get("revision") if isinstance(catalog,dict) and catalog.get("schema")==1 else None
    try:
        instant = dt.datetime.strptime(rev,"%Y%m%d%H%M%S").replace(tzinfo=UTC)
        if not dt.timedelta(0) <= now-instant <= dt.timedelta(hours=48):
            raise ValueError()
    except (TypeError,ValueError):
        out.append("Full card and Commander catalog: bulk revision stale or invalid")
    return out

def product_findings(products):
    if not isinstance(products,dict) or products.get("schema")!=1:
        return ["Official products: published schema incompatible"]
    out=[]
    for kind,label in (("expansions","Upcoming Expansions"),("precons","Commander precons"),("sl","Secret Lair")):
        rows=products.get(kind)
        if not unique_rows(rows,lambda r:r["id"]) or not all(isinstance(r.get("title"),str) and r["title"].strip() for r in rows):
            out.append(label + ": published records missing or incompatible")
    return out

def publisher_findings(runs, label, now):
    if not isinstance(runs,dict) or not isinstance(runs.get("workflow_runs"),list):
        return [label + ": publisher history unavailable"]
    terminal=[r for r in runs["workflow_runs"] if isinstance(r,dict) and r.get("status")=="completed"]
    if not terminal or not recent(terminal[0].get("updated_at"),now,4):
        return [label + ": no recent completed scheduled publisher"]
    if terminal[0].get("conclusion") != "success":
        return [label + ": latest completed scheduled publisher failed"]
    return []

def scry_findings(get, now, pause=time.sleep):
    checks = [
        ("Card Directory", "/cards/named?exact=Sol%20Ring",
         lambda r: isinstance(r,dict) and r.get("object")=="card" and r.get("name")=="Sol Ring" and
              all(isinstance(r.get(k),str) and r[k] for k in ("id","oracle_id","type_line","set","collector_number")) and
              isinstance(r.get("legalities"),dict) and isinstance(r.get("prices"),dict)),
        ("Commander Discovery", "/cards/search?q=is%3Acommander%20game%3Apaper%20legal%3Acommander&unique=cards",
         lambda r: isinstance(r,dict) and r.get("object")=="list" and type(r.get("total_cards")) is int and r["total_cards"]>0 and
              type(r.get("has_more")) is bool and isinstance(r.get("data"),list) and bool(r["data"]) and
              all(isinstance(c,dict) and isinstance(c.get("oracle_id"),str) and c.get("legalities",{}).get("commander")=="legal" for c in r["data"])),
    ]
    for name, typ in (("Oracle bulk catalog","oracle_cards"),("Exact printing/artwork bulk catalog","default_cards")):
        def valid(r, kind=typ):
            if not isinstance(r,dict) or r.get("object")!="bulk_data" or r.get("type")!=kind or not recent(r.get("updated_at"),now,48):
                return False
            u=urllib.parse.urlsplit(r.get("download_uri",""))
            return u.scheme=="https" and u.netloc=="data.scryfall.io" and bool(u.path)
        checks.append((name,"/bulk-data/"+typ.replace("_","-"),valid))
    out=[]
    for i,(label,path,valid) in enumerate(checks):
        if i: pause(.15)
        try:
            item,deprecated=get(SCRY+path)
            if deprecated: out.append(label+": provider announced endpoint deprecation")
            if not valid(item): out.append(label+": provider response contract changed or stale")
        except (OSError,ValueError,TypeError,AttributeError):
            out.append(label+": provider endpoint unavailable or incompatible")
    return out

def official_findings(products, parser, download):
    out=[]
    # Reuse the production parser's exact source definitions. No new
    # crawler, data mutation, artwork download, or alternate provider.
    try:
        if not parser.upcoming_sets(download(parser.SHOP)):
            out.append("Upcoming Expansions: official Coming Soon catalog unrecognizable")
    except (OSError,ValueError):
        out.append("Upcoming Expansions: official catalog unavailable")
    if not isinstance(products,dict):
        return out
    for kind,label in (("precons","Commander precons"),("sl","Secret Lair")):
        rows=products.get(kind)
        if not isinstance(rows,list):
            continue
        # A known official article tests parser compatibility rather than
        # treating a period with no new announcements as a failure.
        candidates=[r for r in rows if isinstance(r,dict) and parser.normalized_url(r.get("source") or "") and
                    (kind=="sl" or r.get("status")=="list_confirmed")]
        if not candidates:
            out.append(label+": no verified article available for compatibility check")
            continue
        row=max(candidates,key=lambda r:r.get("released" if kind=="precons" else "start") or "")
        url=parser.normalized_url(row["source"])
        try:
            decks,lairs=parser.parse_product_page(download(url),url,products)
            if not (decks if kind=="precons" else lairs):
                out.append(label+": known official article no longer parses")
        except (OSError,ValueError,KeyError,TypeError):
            out.append(label+": official article unavailable or incompatible")
    return out

def issue_plan(existing, findings):
    problems=sorted(set(findings))
    signature=hashlib.sha256(json.dumps(problems,separators=(",",":")).encode()).hexdigest()
    if not problems and (not existing or existing.get("state")=="closed"): return None
    sig="<!-- catalog-intake-signature: "+signature+" -->"
    if existing and sig in (existing.get("body") or "") and existing.get("state")=="open": return None
    body="\n".join([MARKER,sig,"","**Owner: catalog and official-products engineering lane.**",
        "","### Current findings" if problems else "### Last check recovered",
        *("- "+p for p in problems)] if problems else [MARKER,sig,"","**Owner: catalog and official-products engineering lane.**","","All compatibility checks recovered. Retain open for review."])
    body += "\n\nRead-only evidence; preserve last-good data. Review changed contracts and use protected publication. No automatic admission of unknown endpoints or writes to generated data."
    if existing:
        return "PATCH","/issues/"+str(existing["number"]),{"body":body,**({"state":"open"} if problems and existing.get("state")=="closed" else {})}
    return "POST","/issues",{"title":"Catalog and official product compatibility intake","body":body,"labels":["live-monitor"]}

def main():
    if os.environ.get("GITHUB_REPOSITORY")!=REPO or os.environ.get("GITHUB_REF")!="refs/heads/main":
        raise SystemExit("Expected protected main monitor")
    token=os.environ.get("GH_TOKEN")
    if not token: raise SystemExit("Missing existing monitor token")
    now=dt.datetime.now(UTC)
    def gh(path, method="GET", payload=None):
        return request(API+path,method=method,token=token,payload=payload)[0]
    def read_feed(branch,names):
        ref=gh("/git/ref/heads/"+branch)
        revision=ref.get("object",{}).get("sha","")
        if ref.get("ref")!="refs/heads/"+branch or ref.get("object",{}).get("type")!="commit" or not SHA.fullmatch(revision):
            raise ValueError("Invalid publication ref")
        return [request("https://raw.githubusercontent.com/"+REPO+"/"+revision+"/"+name)[0] for name in names]
    problems=[]
    try:
        releases,catalog=read_feed("card-data",["releases.json","catalog.json"])
        problems+=card_findings(releases,catalog,now)
    except (OSError,ValueError,TypeError,AttributeError):
        problems.append("Card and Commander catalog: published snapshot unavailable")
    products=None
    try:
        products,=read_feed("product-data",["products.json"])
        problems+=product_findings(products)
    except (OSError,ValueError,TypeError,AttributeError):
        problems.append("Official products: published snapshot unavailable")
    for workflow,label in (("card-data-sync.yml","Card and Commander data"),("official-product-sync.yml","Upcoming Expansions, Commander precons and Secret Lair")):
        try:
            # Public workflow history; no new Actions permission on monitor.
            runs=request(API+"/actions/workflows/"+workflow+"/runs?event=schedule&branch=main&per_page=10")[0]
            problems+=publisher_findings(runs,label,now)
        except (OSError,ValueError,TypeError,AttributeError):
            problems.append(label+": publisher history unavailable")
    problems+=scry_findings(request,now)
    spec=importlib.util.spec_from_file_location("official_products",Path(__file__).resolve().parents[1]/"sync-official-products.py")
    parser=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(parser)
    problems+=official_findings(products,parser,parser.download)
    existing=None
    for page in range(1,51):
        items=gh("/issues?state=all&per_page=100&page="+str(page))
        if not isinstance(items,list): raise ValueError("Invalid issue listing")
        for item in items:
            if not item.get("pull_request") and (item.get("body") or "").startswith(MARKER):
                if existing is None or item["number"]<existing["number"]: existing=item
        if len(items)<100: break
    else: raise ValueError("Issue scan exceeded bound; refusing duplicate")
    plan=issue_plan(existing,problems)
    if plan:
        method,path,payload=plan
        result=gh(path,method,payload)
        print("Catalog intake updated:",result["number"])
    for problem in sorted(set(problems)): print("::warning::"+problem)
    if problems: raise SystemExit("Catalog compatibility findings require review")
    print("Card Directory, Commander Discovery and official product compatibility checks passed")

if __name__=="__main__":
    main()
