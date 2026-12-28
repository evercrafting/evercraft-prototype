"""Strict offline source reconciliation for the next-policy candidate compiler.

The caller MUST authenticate both snapshots via the existing protected observer,
resolve exact Oracle IDs, and retain candidate bytes for independent consumer
compatibility. This parser deliberately cannot publish or mint a receipt.
"""
import hashlib
import html
import json
import re
from datetime import datetime
from html.parser import HTMLParser

ORIGIN = 'https://magic.wizards.com'
CATEGORIES = ['Disruption', 'Tutors', 'Resource Advantage', 'Permanent Fast Mana', 'Combo Pieces']
LABELS = ['Exhibition', 'Battlecruiser', 'Clash', 'High-Power', 'Unlimited']
IDS = ['exhibition', 'battlecruiser', 'clash', 'high-power', 'unlimited']
FACTS = {'no mass land denial':'mass-land-denial','no two-card combos':'planned-two-card-combo',
         'no intent to take multiple extra turns':'planned-multiple-extra-turns'}
NUMBERS = dict(zip('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(),range(21)))
TOKEN = r'(?:[a-z]+|[0-9]{1,3})'
CARD = r'<auto-card\b[^>]*>([^<>]+)</auto-card>'
WIKI = re.compile(r'entryTitle:("(?:[^"\\]|\\.)*"),topic:("(?:[^"\\]|\\.)*"),copy:("(?:[^"\\]|\\.)*")')
ORACLE = re.compile(r'[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}')

def need(ok, detail):
    if not ok:
        raise ValueError(detail)

def norm(text):
    return ' '.join(html.unescape(text).replace('’', "'").split()).casefold()

def number(text):
    value=int(text) if re.fullmatch(r'[0-9]{1,3}',text) else NUMBERS.get(text)
    need(value is not None and 0<=value<=100,'Unrecognized policy number')
    return value

def only(rows, why):
    need(len(rows)==1,why)
    return rows[0]

def document(raw,url):
    need(isinstance(raw,bytes) and 0<len(raw)<=2*1024*1024,'Invalid source bytes')
    doc=raw.decode('utf-8')
    need(re.findall(r'<link[^>]+rel="canonical"[^>]+href="([^"]+)"',doc)==[url],'Wrong official canonical source')
    return doc

def card_names(fragment):
    rows=[norm(x) for x in re.findall(CARD,fragment)]
    need(rows and len(rows)==len(set(rows)),'Missing or duplicate card identity')
    return sorted(rows)

def bracket_bullets(fragment,index):
    # Each bullet must be a recognized, complete literal restriction. Never
    # silently ignore an unfamiliar new rule, a conditional, or nested markup.
    entries=re.findall(r'<li\b[^>]*>(.*?)</li>',fragment,re.S)
    need(fragment.count('<li')==len(entries),'Malformed restriction bullets')
    cap=fast=setup=None
    prohibited=[]
    matched_total=matched_fast=False
    for item in entries:
        need(not re.search(r'<[^>]+>',item),'Unknown nested restriction markup')
        item=norm(item)
        if item in FACTS:
            need(FACTS[item] not in prohibited,'Repeated bracket restriction')
            prohibited.append(FACTS[item]);continue
        m=re.fullmatch(r'around ('+TOKEN+r') turns of setup before losing',item)
        if m:
            need(setup is None,'Repeated setup guidance');setup=number(m[1]);continue
        if item=='no game changers':
            need(not matched_total,'Repeated Game Changer cap');cap=0;matched_total=True;continue
        if item=='no fast-mana game changers':
            need(not matched_fast,'Repeated fast mana cap');fast=0;matched_fast=True;continue
        m=re.fullmatch(r'up to ('+TOKEN+r') game changers(?:, and up to ('+TOKEN+r') of them can be fast mana)?',item)
        if m:
            need(not matched_total,'Repeated Game Changer cap');cap=number(m[1]);matched_total=True
            if m[2]:
                need(not matched_fast,'Repeated fast mana cap');fast=number(m[2]);matched_fast=True
            continue
        raise ValueError('Unknown bracket restriction')
    if index==4:
        need(not entries and 'At this level, there are no restrictions whatsoever.' in fragment,'Unlimited wording changed')
    else:
        need(matched_total and setup is not None,'Missing bracket cap or setup guidance')
        if cap==0:
            need(fast in (None,0),'Contradictory cap');fast=0
        need(fast is not None and fast<=cap,'Missing or contradictory fast mana cap')
    return dict(id=IDS[index],label=LABELS[index],totalCap=cap,fastManaCap=fast,prohibited=sorted(prohibited),setupTurns=setup)

def article_brackets(doc):
    heads=list(re.finditer(r'<h3>Bracket (\d+): ([^<]+)</h3>',doc))
    need([(h[1],h[2]) for h in heads]==list(zip(map(str,range(1,6)),LABELS)),'Novel bracket headings')
    results=[]
    for i,h in enumerate(heads):
        end=heads[i+1].start() if i<4 else doc.find('</article>',h.end())
        need(end>h.end(),'Unbounded bracket section')
        section=doc[h.end():end]
        if i==4:
            # Only the explicit Unlimited paragraph, before later category headings.
            section=re.split(r'<h[23]\b',section,maxsplit=1)[0]
            section=re.split(r'<p>[^<]*recap the major changes:',section,maxsplit=1)[0]
        results.append(bracket_bullets(section,i))
    return results

def article_categories(doc):
    def tile(name):
        return card_names(only(re.findall(r'<h3\b[^>]*>'+re.escape(name)+r'</h3>(.*?)</div>',doc,re.S),'Missing or ambiguous category'))
    groups={name:tile(name) for name in CATEGORIES}
    by_color=[c for col in ['White','Blue','Black','Red','Green','Multicolor','Colorless'] for c in tile(col)]
    listed=[c for cards in groups.values() for c in cards]
    need(len(listed)==len(set(listed)) and sorted(listed)==sorted(by_color),'Category/color lists disagree')
    return groups

def reference_bracket(copy,index):
    # The official format wiki has a separate guidance list and operative
    # restrictions, rather than the announcement's flat bullet list.
    if '<h3>Players expect:</h3>' not in copy:
        # Do not support an invented alternate production grammar.
        raise ValueError('Missing official bracket wiki headings')
    pieces=re.split(r'<h3>Unless agreed upon:</h3>',copy)
    expect=pieces[0]
    rows=re.findall(r'<li\b[^>]*>(.*?)</li>',expect,re.S)
    if index==4:
        need(len(pieces)==1 and rows and norm(re.sub(r'</?b>','',rows[-1]))=='games could end on any turn.' and '<p><b>No deck restrictions.</b></p>' in copy,
             'Unlimited reference definition changed')
        return dict(id=IDS[index],label=LABELS[index],totalCap=None,fastManaCap=None,prohibited=[],setupTurns=None)
    need(len(pieces)==2 and rows,'Missing official guidance or restrictions')
    setup_row=norm(re.sub(r'</?b>','',rows[-1])).rstrip('.')
    setup=re.fullmatch(r'around ('+TOKEN+r') turns of setup before losing',setup_row)
    need(setup is not None,'Unknown reference setup guidance')
    normalized=['around '+setup[1]+' turns of setup before losing']
    for raw in re.findall(r'<li\b[^>]*>(.*?)</li>',pieces[1],re.S):
        text=norm(re.sub(r'</?b>','',raw))
        need(not re.search(r'<[^>]+>',text),'Unknown reference restriction markup')
        if text=='no game changers':normalized.append(text);continue
        if text=='0 - 1 intentional extra turns':normalized.append('no intent to take multiple extra turns');continue
        if text=='no two-card combos that create a loop, lock, or win':normalized.append('no two-card combos');continue
        if text=='no mass land denial':normalized.append(text);continue
        m=re.fullmatch(r'0 - ('+TOKEN+r') game changers, (none|up to '+TOKEN+r') from the permanent fast mana category',text)
        need(m is not None,'Novel official reference restriction')
        if m[2]=='none':normalized.extend(['up to '+m[1]+' game changers','no fast-mana game changers'])
        else:normalized.append('up to '+m[1]+' game changers, and '+m[2]+' of them can be fast mana')
    return bracket_bullets(''.join('<li>'+x+'</li>' for x in normalized),index)

SUMMARY_MARKER='<p>Unless agreed upon, the brackets limit Game Changers as follows:</p>'
def game_changer_summary(doc):
    block=only(re.findall(re.escape(SUMMARY_MARKER)+r'\s*<ul>(.*?)</ul>',doc,re.S),'Missing or duplicate direct Game Changer summary')
    rows=[norm(x) for x in re.findall(r'<li>([^<>]+)</li>',block)]
    need(len(rows)==4 and rows[0]=='brackets 1 and 2: no game changers' and rows[3]=='bracket 5: no restrictions','Novel direct Game Changer summary')
    out=[(0,0),(0,0)]
    for i,row in enumerate(rows[1:3],3):
        m=re.fullmatch(r'bracket '+str(i)+r': 0 - ('+TOKEN+r') game changers, (none|up to '+TOKEN+r') from the permanent fast mana category',row)
        need(m is not None,'Unknown direct cap summary')
        out.append((number(m[1]),0 if m[2]=='none' else number(m[2][6:])))
    return out+[(None,None)]

def mask_summary(doc):
    return re.sub(re.escape(SUMMARY_MARKER)+r'\s*<ul>.*?</ul>',SUMMARY_MARKER+' CAP-SUMMARY ',doc,flags=re.S,count=1)

def format_wiki(doc):
    groups={};brackets={};summary=None
    for raw in WIKI.findall(doc):
        title,topic,copy=map(json.loads,raw)
        if title=='Formats | Commander Refresh | Game Changers Info' and topic=='What are Game Changers?':
            need(summary is None or summary==copy,'Conflicting serialized Game Changer summary');summary=copy
        if title.startswith('Formats | Commander Refresh | Game Changer Wiki'):
            need(topic in CATEGORIES,'Novel Game Changer category')
            need(topic not in groups or groups[topic]==copy,'Conflicting Game Changer wiki')
            groups[topic]=copy
        if title.startswith('Format | Commander | Wiki Entry | Commander Bracket'):
            if topic=='Commander Brackets Overview':continue
            need(topic in ['Bracket '+str(i+1)+': '+x for i,x in enumerate(LABELS)],'Novel bracket wiki topic')
            need(topic not in brackets or brackets[topic]==copy,'Conflicting bracket wiki')
            brackets[topic]=copy
    need(set(groups)==set(CATEGORIES) and len(brackets)==5,'Incomplete official Commander wiki')
    parsed=[reference_bracket(brackets['Bracket '+str(i+1)+': '+label],i) for i,label in enumerate(LABELS)]
    need(summary is not None and game_changer_summary(summary)==game_changer_summary(doc)==[(b['totalCap'],b['fastManaCap']) for b in parsed],'Direct, serialized and bracket cap summaries disagree')
    return ({name:card_names(groups[name]) for name in CATEGORIES},parsed)

def reference_bans(doc):
    section=only(re.findall(r'<h3>Commander Banned Cards</h3>(.*?)</article>',doc,re.S),'Missing Commander ban list')
    body=only([x for x in re.findall(r'<ul\b[^>]*>(.*?)</ul>',section,re.S) if '<li>Ancestral Recall</li>' in x],'Unrecognized named-ban list')
    rows=re.findall(r'<li\b[^>]*>(.*?)</li>',body,re.S)
    need(rows and body.count('<li')==len(rows) and all(not re.search(r'<[^>]+>',x) for x in rows),'Unknown named-ban markup')
    result=[(norm(x),'deck-ban') for x in rows]
    # Known separate companion role. A new role syntax needs a reviewed parser.
    outside=section.replace(body,'',1)
    need(outside.count('Lutri, the Spellchaser - only banned as a companion')==1,'Companion role changed')
    result.append(('lutri, the spellchaser','companion-ban'))
    need(len(result)==len(set(result)),'Duplicate named ban')
    return sorted(result)

def ban_announcement(doc):
    dates=re.findall(r'<b>Effective date</b>:\s*([^<]+)',doc)
    try: effective=datetime.strptime(only(dates,'Missing effective date').strip(),'%B %d, %Y').date().isoformat()
    except ValueError as exc: raise ValueError('Unrecognized effective date') from exc
    # Actual official announcement has a Commander summary block BEFORE
    # the explicit effective-date paragraph. Do not scan explanatory prose
    # (which often mentions former bans, proposals and historic unbans).
    summary=only(re.findall(r'<p><b>Commander</b></p>(.*?)<p><b>Effective date</b>:',doc,re.S),'Missing Commander operative summary')
    pattern=re.compile(r'^'+CARD+r' is (banned|unbanned)(?: as a (commander|companion))?\.$')
    adds=[];lifts=[]
    paragraphs=re.findall(r'<p\b[^>]*>(.*?)</p>',summary,re.S)
    need(paragraphs and not re.sub(r'<p\b[^>]*>.*?</p>','',summary,flags=re.S).strip(),'Unexpected operative summary structure')
    for para in paragraphs:
        for raw in re.split(r'<br\s*/?>',para):
            m=pattern.fullmatch(raw.strip())
            need(m is not None,'Unrecognized operative announcement statement')
            kind={None:'deck-ban','commander':'commander-ban','companion':'companion-ban'}[m[3]]
            (adds if m[2]=='banned' else lifts).append((norm(m[1]),kind))

    need(adds or lifts,'No recognized operative announcement')
    need(len(set(adds+lifts))==len(adds+lifts),'Conflicting or duplicate announcement delta')
    return effective, sorted(adds), sorted(lifts)

def resolve_rows(rows,identities):
    out=[]
    for name,kind in rows:
        identity=identities.get(name)
        need(isinstance(identity,str) and ORACLE.fullmatch(identity),'Unresolved exact Oracle identity: '+name)
        out.append(dict(oracleId=identity,kind=kind))
    need(len({(x['oracleId'],x['kind']) for x in out})==len(out),'Ambiguous Oracle identity')
    return out

def resolve_categories(groups,identities):
    rows=[]
    for label in CATEGORIES:
        ids=[]
        for name in groups[label]:
            identity=identities.get(name)
            need(isinstance(identity,str) and ORACLE.fullmatch(identity),'Unresolved exact Oracle identity: '+name)
            ids.append(identity)
        rows.append(dict(id=label.casefold().replace(' ','-'),oracleIds=sorted(ids)))
    need(sum(len(r['oracleIds']) for r in rows)==len({x for r in rows for x in r['oracleIds']}),'Ambiguous category identities')
    return rows

def _observer():
    import importlib.util
    from pathlib import Path
    spec=importlib.util.spec_from_file_location('format_observer',Path(__file__).parents[1]/'observe-format-sources.py')
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    return module

def _reference_prose_fingerprint(doc,observer):
    # Any prose or structure beyond the known machine-readable fields is a
    # review boundary, including commander eligibility, deck construction,
    # general exclusions, and conditional exceptions. Never just trust a flag.
    def masked(doc):
        result={}
        for raw in WIKI.findall(doc):
            title,topic,copy=map(json.loads,raw)
            if title.startswith('Formats | Commander Refresh | Game Changer Wiki'):
                copy=re.sub(r'<li\b[^>]*>\s*'+CARD+r'\s*</li>', '',copy)
                copy=re.sub(r'(?:<h3>(?:White|Blue|Black|Red|Green|Multicolor|Colorless)</h3>\s*<ul>\s*</ul>\s*(?:<br>\s*)?)+',' COLOR-LISTS ',copy)
                copy=re.sub(r'(?:\s*COLOR-LISTS\s*)+',' COLOR-LISTS ',copy)
                copy=re.sub(r'(?:<ul>\s*</ul>\s*)+',' CARD-LIST ',copy)
            elif title.startswith('Format | Commander | Wiki Entry | Commander Bracket'):
                copy=re.sub(r'<li>Around <b>[^<>]+ turns</b> of setup before losing\.</li>',' SETUP-GUIDANCE ',copy)
                copy=re.sub(r'(<h3>Unless agreed upon:</h3>\s*)<ul>.*?</ul>',r'\1 RESTRICTION-LIST ',copy,flags=re.S)
            elif title=='Formats | Commander Refresh | Game Changers Info' and topic=='What are Game Changers?':
                copy=mask_summary(copy)
            else:
                continue
            need((title,topic) not in result or result[title,topic]==norm(copy),'Conflicting reference prose')
            result[title,topic]=norm(copy)
        return result
    return observer.fingerprint([' '.join(observer.MainDocument(mask_summary(doc)).words),[[*k,v] for k,v in sorted(masked(doc).items())]])

def _ban_remainder(doc):
    section=only(re.findall(r'<h3>Commander Banned Cards</h3>(.*?)</article>',doc,re.S),'Missing Commander rules scope')
    body=only([x for x in re.findall(r'<ul\b[^>]*>(.*?)</ul>',section,re.S) if '<li>Ancestral Recall</li>' in x],'Missing named list')
    return norm(re.sub(r'<[^>]*>',' ',section.replace(body,' NAMED-BANS ',1)))

def reference_anchor(registry_bytes,receipt,format_bytes,restricted_bytes):
    observed=_observer()
    f=document(format_bytes,ORIGIN+'/en/formats/commander')
    r=document(restricted_bytes,ORIGIN+'/en/banned-restricted-list')
    need(receipt.get('schemaVersion')==1 and not receipt.get('failedSources'),'Unverified anchor observation')
    for k,d in [('commander',f),('bannedRestricted',r)]:
        need(observed.observe(k,d)['sha256']==receipt['sources'][k]['sha256'],'Anchor differs from verified observation')
    gc,brackets=format_wiki(f)
    return dict(schemaVersion=1,registrySha256=hashlib.sha256(registry_bytes).hexdigest(),
      sourceHashes={k:receipt['sources'][k]['sha256'] for k in ['commander','bannedRestricted','rulesIndex']},
      formatProseSha256=_reference_prose_fingerprint(f,observed),banRemainderSha256=observed.fingerprint(_ban_remainder(r)),
      namedRestrictions=reference_bans(r),categories=gc,brackets=brackets)

def reconcile_candidate(*,prior,prior_receipt,current_receipt,prior_format=None,prior_restricted=None,
                        current_format,current_restricted,ban_article,bracket_article,identities,verified_at,
                        prior_anchor=None,prior_registry_sha256=None):
    """Returns inactive normalized evidence; does not authenticate the caller.
    Prior/current receipts must originate from the protected observer and
    prior bytes must bind its accepted sealed fingerprints. No network/writes.
    """
    observed=_observer()
    fmt_url=ORIGIN+'/en/formats/commander';br_url=ORIGIN+'/en/banned-restricted-list'
    new_fmt=document(current_format,fmt_url);new_br=document(current_restricted,br_url)
    need(prior_receipt.get('schemaVersion')==current_receipt.get('schemaVersion')==1 and not prior_receipt.get('failedSources') and not current_receipt.get('failedSources'),'Unverified source observation')
    for k,d in [('commander',new_fmt),('bannedRestricted',new_br)]:
        actual=observed.observe(k,d);expected=current_receipt['sources'][k]
        need(actual['sha256']==expected['sha256'] and actual['url']==expected['url'] and expected['lastVerifiedAt']==current_receipt['checkedAt'],'Reference bytes differ from protected observation')
    if prior_anchor is None:
        old_fmt=document(prior_format,fmt_url);old_br=document(prior_restricted,br_url)
        for k,d in [('commander',old_fmt),('bannedRestricted',old_br)]:
            need(observed.observe(k,d)['sha256']==prior_receipt['sources'][k]['sha256'],'Prior reference bytes differ from protected observation')
        old_prose=_reference_prose_fingerprint(old_fmt,observed);old_remainder=observed.fingerprint(_ban_remainder(old_br))
        old_named=reference_bans(old_br);old_gc,old_brackets=format_wiki(old_fmt)
    else:
        need(prior_anchor.get('schemaVersion')==1 and prior_anchor.get('registrySha256')==prior_registry_sha256 and
             prior_anchor.get('sourceHashes')=={k:prior_receipt['sources'][k]['sha256'] for k in ['commander','bannedRestricted','rulesIndex']},'Prior anchor is not bound to accepted policy')
        old_prose=prior_anchor['formatProseSha256'];old_remainder=prior_anchor['banRemainderSha256']
        old_named=[tuple(x) for x in prior_anchor['namedRestrictions']];old_gc=prior_anchor['categories'];old_brackets=prior_anchor['brackets']
    need(old_prose==_reference_prose_fingerprint(new_fmt,observed),'Commander reference prose changed outside recognized wiki')
    need(old_remainder==observed.fingerprint(_ban_remainder(new_br)),'New format-wide named-ban exception or other restrictions')
    previous=prior['versions'][-1]
    current_named=reference_bans(new_br);new_gc,new_brackets=format_wiki(new_fmt)
    need({(r['oracleId'],r['kind']) for r in resolve_rows(old_named,identities)}=={(r['oracleId'],r['kind']) for r in previous['cardRestrictions']},'Baseline ban identity coverage differs')
    need(resolve_categories(old_gc,identities)==[dict(id=x['id'],oracleIds=sorted(x['oracleIds'])) for x in previous['gameChangerCategories']],'Baseline Game Changer identity coverage differs')
    known={s['url']:s for s in prior['sources'] if s['kind']=='format-announcement'}
    sources={}
    changes=[]
    for role,(url,raw) in [('banAnnouncement',ban_article),('bracketAnnouncement',bracket_article)]:
        path=r'commander-banned-and-restricted-' if role=='banAnnouncement' else r'commander-brackets-(?:beta-)?update-'
        need(re.fullmatch(re.escape(ORIGIN)+r'/en/news/announcements/'+path+r'[a-z0-9-]+',url),'Unapproved announcement route')
        doc=document(raw,url)
        if role=='banAnnouncement':
            if url in known:
                need(old_named==current_named,'Changed ban list has no new official announcement')
                adds,lifts=[],[];effective=known[url]['publishedOn']
            else:
                effective,adds,lifts=ban_announcement(doc);changes.append(effective)
            need(set(adds)==set(current_named)-set(old_named) and set(lifts)==set(old_named)-set(current_named),'Announced and reference ban deltas disagree')
        else:
            parsed_gc=article_categories(doc);parsed_brackets=article_brackets(doc)
            need(parsed_gc==new_gc and parsed_brackets==new_brackets,'Bracket announcement and direct reference disagree')
            if url in known:
                need(old_gc==new_gc and old_brackets==new_brackets,'Changed brackets lack new announcement')
                effective=known[url]['publishedOn']
            else:
                effective=datetime.strptime(only(re.findall(r'<b>Effective date</b>:\s*([^<]+)',doc),'Missing bracket effective date').strip(),'%B %d, %Y').date().isoformat()
                changes.append(effective)
        if url not in known:
            need(url in observed.retained_announcements(current_receipt),'Announcement not observed by protected monitoring')
        sources[role]=dict(url=url,sha256=hashlib.sha256(raw).hexdigest(),publishedOn=effective,verifiedAt=verified_at)
    need(changes and len(set(changes))==1,'Multiple or missing effective dates')
    for role,url,raw in [('format',fmt_url,current_format),('restricted',br_url,current_restricted)]:
        sources[role]=dict(url=url,sha256=hashlib.sha256(raw).hexdigest(),publishedOn=None,verifiedAt=verified_at)
    return dict(schemaVersion=1,priorVersionId=previous['id'],effectiveDate=changes[0],sources=sources,
      namedRestrictions=resolve_rows(current_named,identities),announcedAdds=resolve_rows(adds,identities),
      announcedLifts=resolve_rows(lifts,identities),categories=resolve_categories(parsed_gc,identities),
      referenceCategories=resolve_categories(new_gc,identities),brackets=parsed_brackets,
      referenceBrackets=new_brackets,unchangedFormatRestrictions=True)

if __name__=='__main__':
    import argparse
    from pathlib import Path
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('directory',type=Path)
    p.add_argument('--verified-at',required=True)
    args=p.parse_args();d=args.directory
    def read(name,limit=2*1024*1024):
        raw=(d/name).read_bytes()
        need(0<len(raw)<=limit,'Input outside bound: '+name)
        return raw
    def load(name):return json.loads(read(name,512*1024))
    urls=load('announcement-urls.json')
    need(set(urls)=={'ban','brackets'},'Unexpected announcement input')
    prior_raw=read('prior-registry.json',512*1024)
    anchor_inputs=dict(prior_anchor=load('prior-anchor.json'),prior_registry_sha256=hashlib.sha256(prior_raw).hexdigest()) if (d/'prior-anchor.json').exists() else dict(prior_format=read('prior-format.html'),prior_restricted=read('prior-restricted.html'))
    result=reconcile_candidate(prior=json.loads(prior_raw),prior_receipt=load('prior-observation.json'),
      current_receipt=load('current-observation.json'),**anchor_inputs,current_format=read('format.html'),
      current_restricted=read('restricted.html'),ban_article=(urls['ban'],read('ban.html')),
      bracket_article=(urls['brackets'],read('brackets.html')),identities=load('exact-oracle-identities.json'),
      verified_at=args.verified_at)
    (d/'next-observation.json').write_text(json.dumps(result,sort_keys=True,separators=(',',':'))+'\n')
