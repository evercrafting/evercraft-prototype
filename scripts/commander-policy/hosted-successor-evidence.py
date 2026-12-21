"""Verify a hosted successor using read-only private release evidence.
No private data is emitted except the existing public receipt fields.
Run only inside the private release authority with its existing read-only GitHub token.
The public publisher must never receive that token.
"""
import base64
from datetime import datetime, timezone
import hashlib
import json
import re

REPO = 'evercrafting/evercraft-mirror'
REPO_ID = 1484118437
GIT = re.compile(r'^[a-f0-9]{40}$')
SHA = re.compile(r'^[a-f0-9]{64}$')
RUN = re.compile(r'^https://github\.com/evercrafting/evercraft-mirror/actions/runs/(\d+)$')
RECORD = re.compile(r'^records/\d{8}T\d{6}Z-release-[a-f0-9]{7}\.json$')
LIVE = 'https://evercraft.evercraft-app.workers.dev'
FIXTURE = 'tests/fixtures/'

def need(ok, reason):
    if not ok:
        raise ValueError(reason)

def stamp(s):
    need(isinstance(s, str), 'Missing release timestamp')
    value = datetime.fromisoformat(s.replace('Z', '+00:00'))
    need(value.tzinfo is not None, 'Invalid release timestamp')
    return value.astimezone(timezone.utc)

def sha256(raw):
    return hashlib.sha256(raw).hexdigest()

def ref(api, branch):
    value = api('git/ref/heads/' + branch)
    obj = value.get('object', {})
    rev = obj.get('sha', '')
    need(value.get('ref') == 'refs/heads/' + branch and obj.get('type') == 'commit'
         and GIT.fullmatch(rev), 'Invalid protected hosted ref')
    return rev

def file(api, path, rev, max_bytes):
    info = api('contents/' + path + '?ref=' + rev)
    need(info.get('type') == 'file' and info.get('path') == path and
         info.get('encoding') == 'base64' and isinstance(info.get('size'), int) and
         0 < info['size'] <= max_bytes and isinstance(info.get('content'), str) and
         len(info['content']) <= max_bytes * 1.5 + 16, 'Invalid protected hosted file')
    raw = base64.b64decode(''.join(info['content'].split()), validate=True)
    blob = hashlib.sha1(('blob %d\0' % len(raw)).encode() + raw).hexdigest()
    need(len(raw) == info['size'] and info.get('sha') == blob,
         'Hosted receipt blob mismatch')
    return raw

def match_live(version, rev, expected, built):
    need(version.get('commit') == rev and version.get('commanderCompatibility') == expected
         and version.get('builtAt') == built, 'Executing hosted build differs from verified release')

def verify_hosted_successor(api, live_version, registry_sha, comprehensive_sha, receipt_sha, now=None):
    """api(path) must read the exact private repository via a protected identity.
    live_version() must read the fixed public /api/version endpoint without auth.
    No implicit approval of a changed fixture, rollback, staging or in-flight release.
    """
    now = now or datetime.now(timezone.utc)
    need(all(SHA.fullmatch(s or '') for s in (registry_sha, comprehensive_sha, receipt_sha)),
         'Invalid expected compatibility digests')
    expected = {'registrySha256': registry_sha, 'comprehensiveSha256': comprehensive_sha,
                'candidateReceiptSha256': receipt_sha}
    before = live_version()
    live_rev = ref(api, 'production')
    log_rev = ref(api, 'release-log')
    state = json.loads(file(api, 'state.json', log_rev, 256*1024))
    live = state.get('live') or {}
    path = live.get('record', '')
    run_url = live.get('run_url', '')
    run_match = RUN.fullmatch(run_url)
    need(live.get('sha') == live_rev and RECORD.fullmatch(path) and run_match,
         'Hosted production has no verified ordinary release record')
    raw = file(api, path, log_rev, 256*1024)
    record = json.loads(raw)
    target = record.get('live') or {}
    stage = record.get('staging') or {}
    checks = record.get('checks') or {}
    built = live.get('builtAt')
    need(record.get('kind') == 'release' and record.get('env') == 'production'
         and record.get('status') == 'PASS' and record.get('sha') == live_rev
         and record.get('run_url') == run_url and record.get('recorded_at') == live.get('at')
         and all(checks.get(k) == 'success' for k in ('plan','required_checks','staging','production'))
         and all(t.get('sha') == live_rev and t.get('served') == live_rev and
                 isinstance(t.get('checks'), list) and len(t['checks']) > 0 and
                 all(c.get('pass') is True for c in t['checks']) for t in (stage,target))
         and target.get('url') == LIVE and target.get('builtAt') == built
         and target.get('worker') == 'evercraft'
         and stage.get('url') == 'https://evercraft-staging.evercraft-app.workers.dev'
         and stage.get('worker') == 'evercraft-staging',
         'Hosted release record did not prove the exact production build')
    match_live(before, live_rev, expected, built)
    run_id = run_match[1]
    run = api('actions/runs/' + run_id)
    need(str(run.get('id')) == run_id and run.get('repository',{}).get('id') == REPO_ID
         and run.get('head_repository',{}).get('id') == REPO_ID
         and run.get('path') == '.github/workflows/release.yml'
         and run.get('head_branch') == 'main' and run.get('head_sha') == live_rev
         and run.get('event') in ('push','workflow_dispatch')
         and run.get('status') == 'completed' and run.get('conclusion') == 'success',
         'Private protected release run did not pass for this exact revision')
    verified = stamp(record['recorded_at'])
    need(stamp(run['run_started_at']) <= stamp(built) <= verified <= stamp(run['updated_at']) <= now,
         'Invalid hosted release clock')
    response = api('actions/runs/' + run_id + '/jobs?filter=latest&per_page=100')
    jobs = response.get('jobs', [])
    need(isinstance(jobs, list) and response.get('total_count') == len(jobs)
         and 0 < len(jobs) <= 100, 'Incomplete protected hosted jobs')
    for name in ('plan','checks / unit + build + e2e','staging','production','record'):
        found = [j for j in jobs if j.get('name') == name]
        need(len(found) == 1 and found[0].get('status') == 'completed'
             and found[0].get('conclusion') == 'success' and str(found[0].get('run_id')) == run_id,
             'Missing exact required hosted release job')
    registry = file(api, FIXTURE + 'commander-dec14-policy.json', live_rev, 512*1024)
    receipt = file(api, FIXTURE + 'commander-dec14-candidate-receipt.json', live_rev, 64*1024)
    candidate = json.loads(receipt)
    need(sha256(registry) == registry_sha and sha256(receipt) == receipt_sha
         and candidate.get('kind') == 'candidate-not-admitted'
         and candidate.get('registrySha256') == registry_sha
         and candidate.get('comprehensiveSha256') == comprehensive_sha,
         'Hosted protected release tested different policy inputs')
    need(ref(api,'release-log') == log_rev and ref(api,'production') == live_rev,
         'Hosted production or release evidence changed during verification')
    match_live(live_version(), live_rev, expected, built)
    return {'revision':live_rev,'releaseRecordSha256':sha256(raw),
            'compatibilityRunId':run_id,'releaseRunId':run_id,'outcome':'verified',
            'compatiblePolicySha256':registry_sha,'comprehensiveArtifactSha256':comprehensive_sha,
            'verifiedAt':verified.isoformat(timespec='milliseconds').replace('+00:00','Z')}

# Evidence-only producer entry point. The private release authority owns
# authentication/transport of this envelope. It is not an admission on its own.
def produce_envelope(api, live_version, registry_sha, comprehensive_sha, receipt_sha, *, now=None):
    verified=verify_hosted_successor(api, live_version, registry_sha, comprehensive_sha, receipt_sha, now=now)
    return {"schemaVersion":1,"kind":"hosted-compatibility-evidence",
            "candidateReceiptSha256":receipt_sha,"receipt":verified}

def private_runner_guard(env):
    need(env.get("GITHUB_REPOSITORY")==REPO and env.get("GITHUB_REF")=="refs/heads/main"
         and env.get("GITHUB_EVENT_NAME") in ("workflow_run","workflow_dispatch","schedule")
         and env.get("GITHUB_ACTIONS")=="true",
         "Hosted evidence producer requires the existing private protected runner")

def main():
    import argparse
    import os
    import subprocess
    from urllib.request import Request, build_opener, HTTPRedirectHandler
    class NoRedirect(HTTPRedirectHandler):
        def redirect_request(self,*args,**kwargs):
            raise ValueError("Unexpected hosted version redirect")
    private_runner_guard(os.environ)
    parser=argparse.ArgumentParser(description="Emit only sanitized hosted compatibility evidence")
    parser.add_argument("registry_sha")
    parser.add_argument("comprehensive_sha")
    parser.add_argument("receipt_sha")
    args=parser.parse_args()
    def api(path):
        raw=subprocess.check_output(["gh","api","--method","GET","repos/"+REPO+"/"+path],
                                    timeout=30,stderr=subprocess.DEVNULL)
        need(0<len(raw)<=2*1024*1024,"Private release metadata exceeds evidence bound")
        return json.loads(raw)
    def version():
        url=LIVE+"/api/version"
        request=Request(url,headers={"Cache-Control":"no-cache","User-Agent":"EverCraftRulesObserver/1.0","Accept":"application/json"})
        with build_opener(NoRedirect).open(request,timeout=12) as response:
            raw=response.read(64*1024+1)
            need(response.status==200 and response.geturl()==url and 0<len(raw)<=64*1024,
                 "Hosted version did not verify")
        return json.loads(raw)
    print(json.dumps(produce_envelope(api,version,args.registry_sha,args.comprehensive_sha,args.receipt_sha),
                     sort_keys=True,separators=(",",":")))

if __name__=="__main__":
    # Do not leak response bodies, private URLs, tokens, or exception traces.
    try:
        main()
    except Exception:
        raise SystemExit("Hosted compatibility evidence unavailable; publication must remain unchanged") from None
