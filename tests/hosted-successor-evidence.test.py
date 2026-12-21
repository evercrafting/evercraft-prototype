"""Offline hosted successor proof tests; no credentials, network or production changes."""
import base64
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
from pathlib import Path
import unittest
import copy

ROOT=Path(__file__).resolve().parents[1]/'scripts/commander-policy'
spec=importlib.util.spec_from_file_location('hosted',ROOT/'hosted-successor-evidence.py')
hosted=importlib.util.module_from_spec(spec);spec.loader.exec_module(hosted)
REV='a'*40; LOG='b'*40; RUN='123'; URL='https://github.com/evercrafting/evercraft-mirror/actions/runs/'+RUN
WHEN='2026-12-21T21:25:45.709Z'; BUILT='2026-12-21T21:23:44.619Z'
NOW=datetime(2026,12,21,22,0,tzinfo=timezone.utc)
REG=b'fixture'; CR='c'*64
RECEIPT=json.dumps({'kind':'candidate-not-admitted','registrySha256':hosted.sha256(REG),'comprehensiveSha256':CR}).encode()
DIGESTS=(hosted.sha256(REG),CR,hosted.sha256(RECEIPT))
PATH='records/20261221T212545Z-release-aaaaaaa.json'
def file(path,raw):
    h=hashlib.sha1(('blob %d\0'%len(raw)).encode()+raw).hexdigest()
    return {'type':'file','path':path,'size':len(raw),'encoding':'base64','content':base64.b64encode(raw).decode(),'sha':h}
def pack(path,value):return file(path,json.dumps(value).encode())
def fixture():
    stage={'url':'https://evercraft-staging.evercraft-app.workers.dev','worker':'evercraft-staging','sha':REV,'served':REV,'checks':[{'pass':True}]}
    live={**stage,'url':hosted.LIVE,'worker':'evercraft','builtAt':BUILT}
    record={'kind':'release','env':'production','status':'PASS','sha':REV,'run_url':URL,'recorded_at':WHEN,'checks':{k:'success' for k in ('plan','required_checks','staging','production')},'staging':stage,'live':live}
    state={'live':{'sha':REV,'record':PATH,'run_url':URL,'at':WHEN,'builtAt':BUILT}}
    run={'id':int(RUN),'repository':{'id':hosted.REPO_ID},'head_repository':{'id':hosted.REPO_ID},'path':'.github/workflows/release.yml','head_branch':'main','head_sha':REV,'event':'push','status':'completed','conclusion':'success','run_started_at':'2026-12-21T21:20:00Z','updated_at':'2026-12-21T21:26:00Z'}
    jobs=[{'name':n,'status':'completed','conclusion':'success','run_id':int(RUN)} for n in ('plan','checks / unit + build + e2e','staging','production','record')]
    a={'git/ref/heads/production':{'ref':'refs/heads/production','object':{'type':'commit','sha':REV}},
        'git/ref/heads/release-log':{'ref':'refs/heads/release-log','object':{'type':'commit','sha':LOG}},
        'contents/state.json?ref='+LOG:pack('state.json',state),
        'contents/'+PATH+'?ref='+LOG:pack(PATH,record),
        'actions/runs/'+RUN:run,
        'actions/runs/'+RUN+'/jobs?filter=latest&per_page=100':{'jobs':jobs,'total_count':len(jobs)},
        'contents/'+hosted.FIXTURE+'commander-dec14-policy.json?ref='+REV:file(hosted.FIXTURE+'commander-dec14-policy.json',REG),
        'contents/'+hosted.FIXTURE+'commander-dec14-candidate-receipt.json?ref='+REV:file(hosted.FIXTURE+'commander-dec14-candidate-receipt.json',RECEIPT)}
    version={'commit':REV,'builtAt':BUILT,'commanderCompatibility':dict(zip(('registrySha256','comprehensiveSha256','candidateReceiptSha256'),DIGESTS))}
    return a,version,record,state

class HostedSuccessor(unittest.TestCase):
    def test_success(self):
        a,v,r,_=fixture()
        result=hosted.verify_hosted_successor(a.__getitem__,lambda:v,*DIGESTS,now=NOW)
        self.assertEqual(result['revision'],REV)
        self.assertEqual(result['releaseRecordSha256'],hosted.sha256(json.dumps(r).encode()))
        self.assertEqual(result['compatibilityRunId'],RUN)
    def test_private_producer_envelope_emits_only_public_receipt(self):
        a,v,r,_=fixture()
        result=hosted.produce_envelope(a.__getitem__,lambda:v,*DIGESTS,now=NOW)
        self.assertEqual(set(result),{"schemaVersion","kind","candidateReceiptSha256","receipt"})
        self.assertEqual(set(result["receipt"]),{"revision","releaseRecordSha256","compatibilityRunId",
            "releaseRunId","outcome","compatiblePolicySha256","comprehensiveArtifactSha256","verifiedAt"})
        self.assertEqual(result["candidateReceiptSha256"],DIGESTS[2])
        self.assertNotIn("staging",json.dumps(result))
        self.assertNotIn("records/",json.dumps(result))
    def test_producer_requires_private_protected_context(self):
        env={"GITHUB_REPOSITORY":hosted.REPO,"GITHUB_REF":"refs/heads/main",
             "GITHUB_EVENT_NAME":"workflow_run","GITHUB_ACTIONS":"true"}
        hosted.private_runner_guard(env)
        for key,value in (("GITHUB_REPOSITORY","evercrafting/evercraft-prototype"),
                          ("GITHUB_REF","refs/heads/work"),("GITHUB_EVENT_NAME","pull_request"),
                          ("GITHUB_ACTIONS","false")):
            with self.subTest(key=key),self.assertRaises(ValueError):
                hosted.private_runner_guard({**env,key:value})
    def test_release_record_fail_closed(self):
        for change in ({'status':'ROLLED_BACK'},{'status':'STAGED'},{'sha':'f'*40},{'kind':'rollback'},{'checks':{'production':'success'}},{'live':{'sha':REV}}):
            with self.subTest(change=change),self.assertRaises(ValueError):
                a,v,r,_=fixture();r.update(change);a['contents/'+PATH+'?ref='+LOG]=pack(PATH,r)
                hosted.verify_hosted_successor(a.__getitem__,lambda:v,*DIGESTS,now=NOW)
    def test_run_and_jobs_fail_closed(self):
        for key,value in (('head_sha','f'*40),('path','.github/workflows/other.yml'),('conclusion','failure'),('event','pull_request'),('repository',{'id':1})):
            with self.subTest(key=key),self.assertRaises(ValueError):
                a,v,_,_=fixture();a['actions/runs/'+RUN][key]=value
                hosted.verify_hosted_successor(a.__getitem__,lambda:v,*DIGESTS,now=NOW)
        for bad in ('missing','failed','duplicate','truncated'):
            with self.subTest(bad=bad),self.assertRaises(ValueError):
                a,v,_,_=fixture();r=a['actions/runs/'+RUN+'/jobs?filter=latest&per_page=100']
                if bad=='missing':r['jobs'].pop();r['total_count']-=1
                elif bad=='failed':r['jobs'][0]['conclusion']='failure'
                elif bad=='duplicate':r['jobs'].append(copy.deepcopy(r['jobs'][0]));r['total_count']+=1
                else:r['total_count']+=1
                hosted.verify_hosted_successor(a.__getitem__,lambda:v,*DIGESTS,now=NOW)
    def test_digest_and_live_race_fail_closed(self):
        a,v,_,_=fixture();a['contents/'+hosted.FIXTURE+'commander-dec14-policy.json?ref='+REV]=file(hosted.FIXTURE+'commander-dec14-policy.json',b'changed')
        with self.assertRaises(ValueError):hosted.verify_hosted_successor(a.__getitem__,lambda:v,*DIGESTS,now=NOW)
        a,v,_,_=fixture();versions=iter([v,{**v,'commit':'f'*40}])
        with self.assertRaises(ValueError):hosted.verify_hosted_successor(a.__getitem__,lambda:next(versions),*DIGESTS,now=NOW)
    def test_release_ref_race_fail_closed(self):
        a,v,_,_=fixture();calls=0
        def api(path):
            nonlocal calls
            if path=='git/ref/heads/production':
                calls+=1
                if calls==2:return {'ref':'refs/heads/production','object':{'type':'commit','sha':'f'*40}}
            return a[path]
        with self.assertRaises(ValueError):hosted.verify_hosted_successor(api,lambda:v,*DIGESTS,now=NOW)

if __name__=='__main__':unittest.main()
