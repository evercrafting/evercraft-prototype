"""Verify exact deployed surfaces separately using the existing release authority.
The fixed December receipt authenticates the releases, NOT the new policy.
The independently executed candidate checks bind the new staged bytes.
"""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
from datetime import datetime,timezone
root=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('admission',Path(__file__).with_name('load-commander-admission.py'))
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
modules=['commander-publication-source-v1.mjs','commander-publication-binding-v1.mjs','rules-publication-status-v1.mjs','format-monitoring-v1.mjs','commander-candidate-compatibility-v1.mjs','commander-candidate-source-v1.mjs','format-consumer-v1.mjs','format-registry-v1.mjs','format-policy-view-v1.mjs','commander-deck-policy-v1.mjs','pages-commander-reader-v1.mjs','hosted-commander-adapter-v1.mjs','policy-catalog-supplement-v1.mjs']
def main(directory):
    manifest=json.loads((root/'docs/commander-renewal-admission.json').read_bytes())
    a.need(manifest['schemaVersion']==1 and manifest['kind']=='commander-renewal','Missing protected deployment anchor')
    # Existing protected checks are unchanged and still independently bind
    # the exact running revisions to successful reviewed releases.
    release=a.verify_live_consumers(manifest['consumers'],manifest['registrySha256'],manifest['comprehensiveSha256'])
    version=json.loads(a.web(a.HOSTED_VERSION_URL,65536))
    a.need(version['commit']==release['hosted']['revision'],'Hosted changed before candidate check')
    origin=json.loads((directory/'origin.json').read_bytes())
    hosted=json.loads(a.web('https://evercraft.evercraft-app.workers.dev/api/version/commander-candidate',65536))
    a.need(hosted['status']==('verified-active-candidate-test' if origin['active'] else 'verified-candidate-test') and hosted['commit']==version['commit'] and hosted['builtAt']==version['builtAt'] and hosted['originRevision']==origin['revision'],'Hosted exact candidate evidence unavailable')
    page_rev=release['pages']['revision']
    shell=a.shell(a.web('https://joinevercraft.com/',512*1024))
    a.need(shell==a.shell(a.web('https://raw.githubusercontent.com/'+a.REPO+'/'+page_rev+'/index.html',512*1024)),'Pages executing shell changed')
    for name in modules:
        path='commander-policy/v1/'+name
        local=(root/path).read_bytes()
        immutable=a.web('https://raw.githubusercontent.com/'+a.REPO+'/'+page_rev+'/'+path,512*1024)
        deployed=a.web('https://joinevercraft.com/'+path,512*1024)
        a.need(local==immutable==deployed,'Exact live Pages module differs: '+name)
    now=datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
    command="""import {readFileSync} from 'node:fs';import {join} from 'node:path';
import {checkCommanderCandidate} from './commander-policy/v1/commander-candidate-compatibility-v1.mjs';
const [d,now]=process.argv.slice(1);const r=n=>readFileSync(join(d,n));
console.log(JSON.stringify(await checkCommanderCandidate({priorBytes:r('prior-registry.json'),candidateBytes:r('registry.json'),receiptBytes:r('candidate-receipt.json'),comprehensiveBytes:r('comprehensive.json'),surface:'pages',now})));"""
    # Execute checked-in modules only AFTER actual deployed bytes matched the
    # immutable reviewed revision. No credentials passed to subprocess.
    pages=json.loads(subprocess.check_output(['node','--input-type=module','-e',command,str(directory),origin['stagedAt'] if origin['active'] else now],cwd=root,env={'PATH':os.environ['PATH']},timeout=30))
    host=hosted['compatibility']
    if origin['active'] and not origin.get('activeQuarantined'):
        if origin['activeConsumerRevisions']['hosted']==version['commit']:
            a.need(hosted['activeRuntimeVersion']==host['versionId'],'Ordinary hosted runtime did not bind the published successor')
        if origin['activeConsumerRevisions']['pages']==page_rev:
            command_active="""import {loadPublishedCommanderPolicy} from './commander-policy/v1/commander-publication-source-v1.mjs';
const [revision,now]=process.argv.slice(1);
const result=await loadPublishedCommanderPolicy({surface:'pages',consumerRevision:revision,now,maxAgeMs:86400000});
console.log(JSON.stringify({status:result.status,versionId:result.policy?.versionId,artifactSha256:result.policy?.artifactSha256}));"""
            active=json.loads(subprocess.check_output(['node','--input-type=module','-e',command_active,page_rev,now],cwd=root,env={'PATH':os.environ['PATH']},timeout=30))
            a.need(active['status']=='current' and active['versionId']==pages['versionId'] and active['artifactSha256']==pages['registrySha256'],'Ordinary Pages runtime did not bind the published successor')
    a.need(pages['transcriptSha256']==host['transcriptSha256'] and pages['caseCount']==host['caseCount'] and
            all(pages[k]==host[k] for k in ['versionId','baselineSha256','registrySha256','comprehensiveSha256','candidateReceiptSha256']),'Exact live consumer transcript differs')
    a.need(json.loads(a.web(a.HOSTED_VERSION_URL,65536))==version and a.shell(a.web('https://joinevercraft.com/',512*1024))==shell,'Consumer deployment changed during proof')
    result={'schemaVersion':1,'kind':'protected-live-candidate-check','originRevision':origin['revision'],'verifiedAt':now,'pages':{'release':release['pages'],'compatibility':pages},'hosted':{'release':release['hosted'],'compatibility':host}}
    (directory/'live-proof.json').write_text(json.dumps(result,separators=(',',':'))+'\n')
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('directory',type=Path);args=parser.parse_args()
    a.need(os.environ.get('GITHUB_REF')=='refs/heads/main' and os.environ.get('GITHUB_EVENT_NAME')=='schedule','Protected schedule only')
    main(args.directory)
