"""Bounded candidate collection, no activation, no credentials or AI.
The existing protected publisher must supply its independently verified prior
publication, anchor, current observer receipt, and exact comprehensive pair.
"""
import argparse
import hashlib
import importlib.util
import json
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

spec=importlib.util.spec_from_file_location('next_evidence',Path(__file__).with_name('commander-next-evidence.py'))
e=importlib.util.module_from_spec(spec);spec.loader.exec_module(e)
BAN=re.compile(r'https://magic\.wizards\.com/en/news/announcements/commander-banned-and-restricted-[a-z0-9-]+')
BRACKET=re.compile(r'https://magic\.wizards\.com/en/news/announcements/commander-brackets-(?:beta-)?update-[a-z0-9-]+')
CONCERN=re.compile(r'commander|game-changers?|brackets?|banned|restricted|(?:^|-)rules(?:-|$)|format-update',re.I)
CATALOG='https://api.scryfall.com/cards/named?'
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*_,**__):
        raise ValueError('Unexpected source redirect')

def download(url,content_type,max_bytes):
    req=Request(url,headers={'User-Agent':'EverCraftRulesObserver/1.0','Accept':content_type,'Cache-Control':'no-cache'})
    opener=build_opener(NoRedirect)
    for attempt in range(2):
        try:
            with opener.open(req,timeout=12) as response:
                e.need(response.status==200 and response.geturl()==url and response.headers.get_content_type()==content_type,'Unexpected source response')
                body=response.read(max_bytes+1)
                e.need(0<len(body)<=max_bytes,'Source bytes outside bound')
                return body
        except HTTPError as err:
            if attempt or err.code not in {500,502,503,504} or err.headers.get('Retry-After'):raise
        except (TimeoutError,URLError):
            if attempt:raise
        time.sleep(2)

def select_announcements(prior,observation):
    known={s['url'] for s in prior['sources'] if s['kind']=='format-announcement'}
    pending=e._observer().retained_announcements(observation)
    concerning=[url for url in pending if url not in known and CONCERN.search(url.rsplit('/',1)[-1])]
    if not concerning:return None
    e.need(all(BAN.fullmatch(x) or BRACKET.fullmatch(x) for x in concerning),'Unknown policy announcement: retain existing review intake')
    selected={}
    for role,pattern in [('ban',BAN),('brackets',BRACKET)]:
        fresh=[url for url in concerning if pattern.fullmatch(url)]
        e.need(len(fresh)<=1,'Multiple unadmitted policy versions need review')
        if fresh:selected[role]=fresh[0]
        else:
            old=[s for s in prior['sources'] if s['kind']=='format-announcement' and pattern.fullmatch(s['url'])]
            e.need(old,'Missing accepted announcement')
            selected[role]=max(old,key=lambda s:s['publishedOn'])['url']
    return selected

def resolve_identities(names,known,fetch=download):
    e.need(isinstance(known,dict) and all(isinstance(v,str) and e.ORACLE.fullmatch(v) for v in known.values()),'Invalid exact prior identity map')
    missing=sorted(set(names)-set(known));e.need(len(missing)<=30,'New identity lookup exceeds bounded candidate budget')
    result=dict(known);receipts={}
    for name in missing:
        url=CATALOG+urlencode({'exact':name})
        raw=fetch(url,'application/json',256*1024)
        row=json.loads(raw)
        e.need(row.get('object')=='card' and isinstance(row.get('name'),str) and e.norm(row['name'])==name and isinstance(row.get('oracle_id'),str) and e.ORACLE.fullmatch(row['oracle_id']),'Catalog did not return exact Oracle identity')
        result[name]=row['oracle_id']
        receipts[name]={'url':url,'sha256':hashlib.sha256(raw).hexdigest(),'oracleId':row['oracle_id']}
        time.sleep(.125)
    e.need(len(set(result.values()))==len(result),'Ambiguous name-to-Oracle identity mapping')
    return result,receipts

def capture(directory,known,fetch=download,now=None):
    d=directory
    def read(name,limit=512*1024):
        body=(d/name).read_bytes();e.need(0<len(body)<=limit,'Missing/bounded protected input: '+name);return body
    def load(name):return json.loads(read(name))
    raw_prior=read('prior-registry.json');prior=json.loads(raw_prior)
    seal=load('prior-seal.json');prior_receipt=load('prior-observation.json');receipt=load('current-observation.json')
    anchor=load('prior-anchor.json')
    e.need(seal['status']['commander']['artifactSha256']==hashlib.sha256(raw_prior).hexdigest() and
           seal['proof']['monitoring']['sourceHashes']==anchor['sourceHashes'] and anchor['registrySha256']==hashlib.sha256(raw_prior).hexdigest(),'Unverified prior capture anchor')
    urls=select_announcements(prior,receipt)
    if urls is None:return False
    e.need(not receipt.get('failedSources'),'Official source monitoring degraded')
    paths={**urls,'format':e.ORIGIN+'/en/formats/commander','restricted':e.ORIGIN+'/en/banned-restricted-list'}
    docs={k:fetch(url,'text/html',2*1024*1024) for k,url in paths.items()}
    parsed={k:e.document(raw,paths[k]) for k,raw in docs.items()}
    names={name for name,_ in anchor['namedRestrictions']}|{name for name,_ in e.reference_bans(parsed['restricted'])}
    names|={name for cards in anchor['categories'].values() for name in cards}
    names|={name for cards in e.format_wiki(parsed['format'])[0].values() for name in cards}
    names|={name for cards in e.article_categories(parsed['brackets']).values() for name in cards}
    ids,identity_receipts=resolve_identities(names,known,fetch)
    at=now or datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
    candidate=e.reconcile_candidate(prior=prior,prior_receipt=prior_receipt,current_receipt=receipt,
      prior_anchor=anchor,prior_registry_sha256=hashlib.sha256(raw_prior).hexdigest(),
      current_format=docs['format'],current_restricted=docs['restricted'],ban_article=(urls['ban'],docs['ban']),
      bracket_article=(urls['brackets'],docs['brackets']),identities=ids,verified_at=at)
    for k,raw in docs.items():(d/(k+'.html')).write_bytes(raw)
    for k,value in [('next-observation',candidate),('exact-oracle-identities',ids),('identity-receipts',identity_receipts),('announcement-urls',urls)]:
        (d/(k+'.json')).write_text(json.dumps(value,sort_keys=True,separators=(',',':'))+'\n')
    return True

if __name__=='__main__':
    import os
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('directory',type=Path);p.add_argument('identity_map',type=Path);args=p.parse_args()
    e.need(os.environ.get('GITHUB_REF')=='refs/heads/main' and os.environ.get('GITHUB_EVENT_NAME') in {'schedule','workflow_dispatch','push'},'Protected main capture only')
    mapping=json.loads(args.identity_map.read_text())
    if not capture(args.directory,mapping):print('No new supported official policy announcement.')
