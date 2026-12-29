"""Bounded recovery for the existing card/product jobs using the existing sweep token."""
import base64
import datetime as dt
import json
import os
from pathlib import Path
import sys
import urllib.error
import urllib.request

REPO = "evercrafting/evercraft-prototype"
LANES = {"card-data": ("releases.json", "card-data-sync.yml"),
         "product-data": ("products.json", "official-product-sync.yml")}
MAX_AGE = dt.timedelta(minutes=35)
RETRY_COOLDOWN = dt.timedelta(minutes=10)
FUTURE_SLOP = dt.timedelta(minutes=1)
ACTIVE = {"queued", "in_progress", "waiting", "pending", "requested"}


def stamp(value):
    if not isinstance(value, str):
        return None
    try:
        result = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
        return result.astimezone(dt.timezone.utc) if result.tzinfo else None
    except (ValueError, OverflowError):
        return None


def needs_refresh(snapshot, commit_date, now):
    # Explicit check receipt is authoritative even if invalid or stale.
    if not isinstance(snapshot, dict) or snapshot.get("schema") != 1:
        return True
    observed = stamp(snapshot.get("checkedAt")) if "checkedAt" in snapshot else stamp(commit_date)
    return observed is None or now - observed >= MAX_AGE or observed - now > FUTURE_SLOP

def bulk_due(snapshot, now):
    try:
        revision = dt.datetime.strptime(snapshot["revision"], "%Y%m%d%H%M%S").replace(tzinfo=dt.timezone.utc)
    except (ValueError, KeyError, TypeError):
        return True
    return now - revision >= dt.timedelta(hours=26) or revision - now > FUTURE_SLOP


def may_dispatch(runs, now):
    if not isinstance(runs, list):
        raise ValueError("Publisher run history unavailable")
    for run in runs:
        if run.get("head_branch") != "main":
            continue
        if run.get("status") in ACTIVE:
            return False
        created = stamp(run.get("created_at"))
        if created is None:
            raise ValueError("Publisher run timestamp unavailable")
        if now - created < RETRY_COOLDOWN:
            return False
    return True


def recover(api, lane, now):
    artifact, workflow = LANES[lane]
    branch = api("GET", f"/branches/{lane}")
    commit = branch["commit"]
    revision = commit["sha"]
    if len(revision) != 40 or any(c not in "0123456789abcdef" for c in revision):
        raise ValueError("Invalid publisher ref")
    file = api("GET", f"/contents/{artifact}?ref={revision}")
    if file.get("encoding") != "base64":
        raise ValueError("Publisher snapshot encoding unavailable")
    snapshot = json.loads(base64.b64decode(file["content"], validate=False))
    if not needs_refresh(snapshot, commit["commit"]["committer"]["date"], now):
        return "fresh"
    runs = api("GET", f"/actions/workflows/{workflow}/runs?branch=main&per_page=20")["workflow_runs"]
    if not may_dispatch(runs, now):
        return "already running or recently attempted"
    # Recheck the exact data ref before dispatching; another publisher may
    # have completed while the run history request was in flight.
    if api("GET", f"/branches/{lane}")["commit"]["sha"] != revision:
        return "publisher advanced during check"
    data = {"ref": "main"}
    if lane == "card-data":
        data["inputs"] = {"catch_up": "true"}
    api("POST", f"/actions/workflows/{workflow}/dispatches", data)
    return "requested existing publisher"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def main():
    # This is the existing main-only sweep, not a new writer or release lane.
    if os.environ.get("GITHUB_REPOSITORY") != REPO or os.environ.get("GITHUB_REF") != "refs/heads/main":
        raise SystemExit("Recovery is only allowed in trusted main")
    token = os.environ.get("GH_TOKEN")
    if not token:
        raise SystemExit("Existing sweep token unavailable")
    opener = urllib.request.build_opener(NoRedirect)
    def api(method, path, body=None):
        payload = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request("https://api.github.com/repos/" + REPO + path, data=payload,
                    method=method, headers={"Authorization": "Bearer "+token, "Accept": "application/vnd.github+json",
                                          "User-Agent": "evercraft-catalog-recovery", "Content-Type": "application/json"})
        with opener.open(request, timeout=8) as response:
            return json.loads(response.read(2_000_000)) if response.status != 204 else None
    failures = []
    for lane in LANES:
        try:
            print(lane + ": " + recover(api, lane, dt.datetime.now(dt.timezone.utc)))
        except (OSError, ValueError, KeyError, TypeError) as exc:
            # Do not print credential-bearing request headers or raw responses.
            failures.append(lane)
            print(f"::warning::{lane} recovery could not be verified ({type(exc).__name__})")
    return 1 if failures else 0


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--bulk-due":
        try:
            manifest = json.loads(Path(sys.argv[2]).read_text())
        except (OSError, ValueError):
            manifest = {}
        sys.exit(0 if bulk_due(manifest, dt.datetime.now(dt.timezone.utc)) else 1)
    sys.exit(main())
