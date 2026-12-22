"""Finalize a deterministic inactive candidate with its compact successor anchor."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
spec=importlib.util.spec_from_file_location('next_evidence',Path(__file__).with_name('commander-next-evidence.py'))
e=importlib.util.module_from_spec(spec);spec.loader.exec_module(e)
hash_=lambda b:hashlib.sha256(b).hexdigest()
def pack(x):
    return (json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=True)+'\n').encode()
def bounded(p,limit):
    b=p.read_bytes();e.need(0<len(b)<=limit,'Invalid anchor input');return b
def derive_anchor(registry,observation,format_,restricted,identities):
    anchor=e.reference_anchor(registry,observation,format_,restricted)
    latest=json.loads(registry)['versions'][-1]
    e.need({(x['oracleId'],x['kind']) for x in e.resolve_rows(anchor['namedRestrictions'],identities)}==
           {(x['oracleId'],x['kind']) for x in latest['cardRestrictions']},'Successor ban identity mismatch')
    e.need(e.resolve_categories(anchor['categories'],identities)==[{'id':x['id'],'oracleIds':sorted(x['oracleIds'])} for x in latest['gameChangerCategories']],'Successor category identity mismatch')
    for a,b in zip(anchor['brackets'],latest['brackets'],strict=True):
        caps={x['constraint']['factId']:x['constraint']['count'] for x in b['restrictions'] if x['constraint']['kind']=='cap'}
        prohibited=sorted(x['constraint']['factId'] for x in b['restrictions'] if x['constraint']['kind']=='prohibited')
        e.need(a['id']==b['id'] and a['label']==b['label'] and a['totalCap']==caps.get('game-changer-count') and
               a['fastManaCap']==caps.get('permanent-fast-mana-count',0 if a['totalCap']==0 else None) and a['prohibited']==prohibited,'Successor bracket semantics mismatch')
    return anchor
def finalize(d):
    registry=bounded(d/'registry.json',524288);raw_receipt=bounded(d/'candidate-receipt.json',65536);receipt=json.loads(raw_receipt)
    observation=bounded(d/'current-observation.json',524288);format_=bounded(d/'format.html',2097152);restricted=bounded(d/'restricted.html',2097152)
    ids=bounded(d/'exact-oracle-identities.json',65536)
    e.need(receipt['kind']=='candidate-not-admitted' and receipt['registrySha256']==hash_(registry) and receipt['observationSha256']==hash_(observation) and
           receipt['officialSources']['format']['sha256']==hash_(format_) and receipt['officialSources']['restricted']['sha256']==hash_(restricted),'Candidate anchor differs from verified stage')
    anchor=pack(derive_anchor(registry,json.loads(observation),format_,restricted,json.loads(ids)))
    e.need(len(anchor)<=32768,'Successor anchor exceeds bound')
    receipt['successorAnchorSha256']=hash_(anchor);receipt['identitiesSha256']=hash_(ids)
    # No authority is added to the candidate; the protected consumer checks
    # must bind the finalized receipt digest instead of the interim digest.
    (d/'successor-anchor.json').write_bytes(anchor)
    (d/'candidate-receipt.json').write_bytes(pack(receipt))
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('directory',type=Path);args=parser.parse_args()
    e.need(os.environ.get('GITHUB_REF')=='refs/heads/main' and os.environ.get('GITHUB_EVENT_NAME')=='schedule','Protected schedule only')
    finalize(args.directory)
