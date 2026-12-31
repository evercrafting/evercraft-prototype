"""Prepare immutable predecessor evidence for inactive future-policy staging."""
import argparse
import base64
from datetime import datetime, timedelta, timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re

root=Path(__file__).resolve().parent
def module(name,filename):
    spec=importlib.util.spec_from_file_location(name,root/filename)
    result=importlib.util.module_from_spec(spec);spec.loader.exec_module(result)
    return result
capture=module('capture','commander-next-capture.py')
admission=module('admission','load-commander-admission.py')
need=admission.need
GIT=admission.GIT
REPO=admission.REPO

def protected_prior(directory,previous,gh=admission.gh,now=None):
    def read(name,max_bytes):
        raw=(directory/name).read_bytes()
        need(0<len(raw)<=max_bytes,'Predecessor input exceeds bound')
        return raw
    seal_bytes=read('prior-seal.json',65536)
    seal=json.loads(seal_bytes)
    prior_bytes=read('prior-registry.json',524288)
    prior=json.loads(prior_bytes)
    obs=json.loads(read('current-observation.json',524288))
    if capture.select_announcements(prior,obs) is None:
        return False
    need(GIT.fullmatch(previous),'Invalid prior ref')
    ref=json.loads(gh('git/ref/heads/rules-data'))
    need(ref.get('object',{}).get('sha')==previous,'Protected generated ref changed')
    rows=json.loads(gh('commits?sha='+previous+'&path=commander%2Fseal.json&per_page=1'))
    need(isinstance(rows,list) and len(rows)==1 and GIT.fullmatch(rows[0]['sha']),'No exact seal origin')
    origin=rows[0];proof=seal['proof'];status=seal['status']
    def file(path,limit):
        raw=json.loads(gh('contents/'+path+'?ref='+origin['sha']))
        need(raw.get('encoding')=='base64' and raw.get('type')=='file','Missing immutable origin file')
        body=base64.b64decode(''.join(raw['content'].split()),validate=True)
        need(0<len(body)<=limit and hashlib.sha1(b'blob '+str(len(body)).encode()+b'\0'+body).hexdigest()==raw['sha'],'Git blob mismatch')
        return body
    need(file('commander/seal.json',65536)==seal_bytes,'Prior seal differs from immutable origin')
    need(re.fullmatch(r'\d+',proof['producerRunId']),'Invalid prior producer ID')
    run=json.loads(gh('actions/runs/'+proof['producerRunId']))
    def at(value):return datetime.fromisoformat(value.replace('Z','+00:00'))
    published=at(status['publishedAt']);commit=at(origin['commit']['committer']['date'])
    current=now or datetime.now(timezone.utc)
    need(len(origin['parents'])==1 and origin['parents'][0]['sha']==proof['predecessor'],'Prior origin predecessor mismatch')
    need(str(run['id'])==proof['producerRunId'] and run['repository']['full_name']==REPO and
         run['head_repository']['full_name']==REPO and run['path']=='.github/workflows/rules-sync.yml' and
         run['head_branch']=='main' and run['event'] in {'schedule','workflow_dispatch','push'} and
         run['status']=='completed' and run['conclusion']=='success' and run['head_sha']==proof['producerRevision'] and
         at(run['run_started_at'])<=published<=commit+timedelta(milliseconds=999) and commit<=at(run['updated_at'])<=current,
         'Prior seal does not identify a successful protected producer')
    raw_obs=file('format-observation.json',524288)
    need(hashlib.sha256(raw_obs).hexdigest()==proof['observationSha256'],'Prior exact observation hash mismatch')
    old=json.loads(raw_obs)
    need(all(old['sources'][key]['sha256']==proof['monitoring']['sourceHashes'][key] for key in ('commander','bannedRestricted','rulesIndex')),'Prior monitoring fingerprints differ')
    def pack(value):
        return (json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=True)+'\n').encode()
    successor=proof.get('successorReference')
    if successor is not None:
        need(set(successor)=={'anchor','identities','anchorSha256','identitiesSha256'},'Unexpected successor reference envelope')
        anchor=pack(successor['anchor']);identity_bytes=pack(successor['identities'])
        need(hashlib.sha256(anchor).hexdigest()==successor['anchorSha256'] and
             hashlib.sha256(identity_bytes).hexdigest()==successor['identitiesSha256'],'Successor reference digest mismatch')
    else:
        anchor=(root/'commander-next-baseline-anchor.json').read_bytes()
        identity_bytes=pack(json.loads((root/'commander-announced-20261214.json').read_bytes())['oracleIds'])
    anchor_data=json.loads(anchor)
    need(hashlib.sha256(prior_bytes).hexdigest()==status['commander']['artifactSha256']==anchor_data['registrySha256'] and
         anchor_data['sourceHashes']==proof['monitoring']['sourceHashes'],'No exact reviewed capture anchor for this predecessor')
    for name,raw in [('prior-observation.json',raw_obs),('prior-anchor.json',anchor),
                     ('prior-identities.json',identity_bytes)]:
        (directory/name).write_bytes(raw)
    return True

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('directory',type=Path);parser.add_argument('predecessor');args=parser.parse_args()
    need(os.environ.get('GITHUB_REF')=='refs/heads/main' and os.environ.get('GITHUB_EVENT_NAME')=='schedule','Protected scheduled staging only')
    if protected_prior(args.directory,args.predecessor):print('Exact predecessor evidence verified for inactive candidate')
    else:print('No new supported policy announcement')
