import importlib.util
from pathlib import Path
import json
import unittest
import uuid
from copy import deepcopy

root=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('evidence',root/'scripts/commander-policy/commander-next-evidence.py')
e=importlib.util.module_from_spec(spec);spec.loader.exec_module(e)
observer=e._observer()
BASE=e.ORIGIN
NOW='2027-01-03T12:00:00.000Z'
OLD='2026-12-14'
DATE='2027-01-02'
BAN=BASE+'/en/news/announcements/commander-banned-and-restricted-january-2-2027'
BRACKET=BASE+'/en/news/announcements/commander-brackets-beta-update-january-2-2027'
OLD_BAN=BASE+'/en/news/announcements/commander-banned-and-restricted-december-14-2026'
OLD_BRACKET=BASE+'/en/news/announcements/commander-brackets-beta-update-december-14-2026'
FMT=BASE+'/en/formats/commander'
RESTRICTED=BASE+'/en/banned-restricted-list'

def doc(url,body):
    return ('<link rel="canonical" href="'+url+'">'+body).encode()
def tags(names):
    return ''.join('<auto-card>'+n+'</auto-card>' for n in names)
def li(rows):
    return ''.join('<li>'+r+'</li>' for r in rows)
def groups(next=False):
    return dict(zip(e.CATEGORIES,[['A','B'],['C'],['D','E'],['F'],['G' if not next else 'H']]))
def restrictions(next=False):
    common=['no mass land denial','no two-card combos','no intent to take multiple extra turns']
    return [
     common+['around nine turns of setup before losing','no game changers'],
     common+['around eight turns of setup before losing','no game changers'],
     common+['around seven turns of setup before losing','up to '+('four' if next else 'three')+' game changers','no fast-mana game changers'],
     ['no mass land denial','around five turns of setup before losing','up to six game changers, and up to three of them can be fast mana'],
     []]
def bracket_copy(i,next=False):
    return '<ul>'+li(restrictions(next)[i])+'</ul>' if i<4 else 'At this level, there are no restrictions whatsoever.'
def wiki_copy(i,next=False):
    if i==4:return '<h3>Players expect:</h3><ul><li>Games could end on <b>any turn</b>.</li></ul><p><b>No deck restrictions.</b></p>'
    turns=['nine','eight','seven','five'][i]
    cap=['<b>No</b> Game Changers','<b>No</b> Game Changers','<b>0 - '+('4' if next else '3')+'</b> Game Changers, none from the Permanent Fast Mana category','<b>0 - 6</b> Game Changers, up to three from the Permanent Fast Mana category'][i]
    rows=[cap,'<b>No</b> mass land denial']
    if i<3:rows+=['<b>0 - 1</b> intentional extra turns','<b>No</b> two-card combos that create a loop, lock, or win']
    return '<h3>Players expect:</h3><ul><li>Example narrative guidance.</li><li>Around <b>'+turns+' turns</b> of setup before losing.</li></ul><h3>Unless agreed upon:</h3><ul>'+li(rows)+'</ul>'
def fmt(next=False,prose=''):
    def entry(title,topic,copy):
        return 'entryTitle:'+json.dumps(title)+',topic:'+json.dumps(topic)+',copy:'+json.dumps(copy).replace('<',r'\u003C').replace('>',r'\u003E')
    serialized=[entry('Formats | Commander Refresh | Game Changer Wiki '+x,x,'<h3>White</h3><ul>'+''.join('<li>'+tags([card])+'</li>' for card in cards)+'</ul>') for x,cards in groups(next).items()]
    serialized += [entry('Format | Commander | Wiki Entry | Commander Bracket '+str(i+1),'Bracket '+str(i+1)+': '+x,wiki_copy(i,next)) for i,x in enumerate(e.LABELS)]
    summary=e.SUMMARY_MARKER+'<ul>'+li(['Brackets 1 and 2: no Game Changers','Bracket 3: 0 - '+('4' if next else '3')+' Game Changers, none from the Permanent Fast Mana category','Bracket 4: 0 - 6 Game Changers, up to three from the Permanent Fast Mana category','Bracket 5: no restrictions'])+'</ul>'
    serialized.append(entry('Formats | Commander Refresh | Game Changers Info','What are Game Changers?',summary))
    return doc(FMT,'<main id="primary-area">Color Identity Command Zone BRACKETS GAME CHANGERS '+prose+' Different Ways to Play'+summary+'</main><script>'+','.join(serialized)+'</script>')
def restricted(next=False,other=''):
    return doc(RESTRICTED,'<main id="primary-area">BANNED AND RESTRICTED LISTS Standard Banned Cards <article><h3>Commander Banned Cards</h3><p>'+other+'</p><ul>'+li(['Ancestral Recall','New Ban' if next else 'Old Ban'])+'</ul><p>Lutri, the Spellchaser - only banned as a companion</p></article>Vintage Banned and Restricted Cards</main>')
def announcement():
    return doc(BAN,'<article><p><b>Commander</b></p><p><auto-card>New Ban</auto-card> is banned.<br /><auto-card>Old Ban</auto-card> is unbanned.</p><p><b>Effective date</b>: January 2, 2027</p></article>')
def bracket_article():
    tiles=groups(True)
    colors=dict(zip(['White','Blue','Black','Red','Green','Multicolor','Colorless'],[[x] for xs in tiles.values() for x in xs]))
    article='<article><b>Effective date</b>: January 2, 2027'
    article += ''.join('<h3>Bracket '+str(i+1)+': '+x+'</h3>'+bracket_copy(i,True) for i,x in enumerate(e.LABELS))
    article += ''.join('<h3>'+key+'</h3><div>'+tags(names)+'</div>' for key,names in {**tiles,**colors}.items())
    return doc(BRACKET,article+'</article>')
def receipt(f,r,pending=False):
    sources={}
    for key,raw in [('commander',f),('bannedRestricted',r)]:
        sources[key]={**observer.observe(key,raw.decode()),'lastVerifiedAt':NOW}
    return {'schemaVersion':1,'checkedAt':NOW,'sources':sources,'failedSources':[],
     'pendingAnnouncements':[observer.announcement_receipt(url,NOW,'a'*64) for url in [BAN,BRACKET]] if pending else []}
def fixture():
    names=['Ancestral Recall','Old Ban','New Ban','Lutri, the Spellchaser',*list('ABCDEFGH')]
    identities={e.norm(x):str(uuid.uuid5(uuid.NAMESPACE_DNS,x)) for x in names}
    prior={'sources':[{'url':x,'kind':'format-announcement','publishedOn':OLD} for x in [OLD_BAN,OLD_BRACKET]],
     'versions':[{'id':'commander-2026-12-14','cardRestrictions':e.resolve_rows(e.reference_bans(restricted().decode()),identities),
                  'gameChangerCategories':e.resolve_categories(e.format_wiki(fmt().decode())[0],identities)}]}
    return dict(prior=prior,prior_receipt=receipt(fmt(),restricted()),current_receipt=receipt(fmt(True),restricted(True),True),
      prior_format=fmt(),prior_restricted=restricted(),current_format=fmt(True),current_restricted=restricted(True),
      ban_article=(BAN,announcement()),bracket_article=(BRACKET,bracket_article()),identities=identities,verified_at=NOW)
class EvidenceTests(unittest.TestCase):
    def test_native_candidate_capture_selects_known_and_new_announcements(self):
        spec=importlib.util.spec_from_file_location('capture',root/'scripts/commander-policy/commander-next-capture.py')
        c=importlib.util.module_from_spec(spec);spec.loader.exec_module(c)
        f=fixture()
        self.assertEqual(c.select_announcements(f['prior'],f['current_receipt']),{'ban':BAN,'brackets':BRACKET})
        only_bracket=deepcopy(f['current_receipt']);only_bracket['pendingAnnouncements']=only_bracket['pendingAnnouncements'][1:]
        self.assertEqual(c.select_announcements(f['prior'],only_bracket),{'ban':OLD_BAN,'brackets':BRACKET})
        only_bracket['pendingAnnouncements'].append(observer.announcement_receipt(BASE+'/en/news/announcements/commander-new-mechanic',NOW,'a'*64))
        with self.assertRaises(ValueError):c.select_announcements(f['prior'],only_bracket)
        ident='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
        def exact(url,content,limit):return json.dumps({'object':'card','name':'New Card','oracle_id':ident}).encode()
        self.assertEqual(c.resolve_identities({'new card'},{},exact)[0],{'new card':ident})
        with self.assertRaises(ValueError):c.resolve_identities({'other card'},{},exact)
    def test_complete_capture_is_candidate_only(self):
        import tempfile,hashlib
        spec=importlib.util.spec_from_file_location('capture',root/'scripts/commander-policy/commander-next-capture.py')
        c=importlib.util.module_from_spec(spec);spec.loader.exec_module(c)
        f=fixture();f['prior_receipt']['sources']['rulesIndex']={'sha256':'b'*64}
        raw=json.dumps(f['prior']).encode();anchor=e.reference_anchor(raw,f['prior_receipt'],f['prior_format'],f['prior_restricted'])
        seal={'status':{'commander':{'artifactSha256':hashlib.sha256(raw).hexdigest()}},'proof':{'monitoring':{'sourceHashes':anchor['sourceHashes']}}}
        docs={FMT:f['current_format'],RESTRICTED:f['current_restricted'],BAN:f['ban_article'][1],BRACKET:f['bracket_article'][1]}
        with tempfile.TemporaryDirectory() as tmp:
            d=Path(tmp)
            for n,x in [('prior-registry',f['prior']),('prior-seal',seal),('prior-observation',f['prior_receipt']),('current-observation',f['current_receipt']),('prior-anchor',anchor)]:
                (d/(n+'.json')).write_text(json.dumps(x))
            self.assertTrue(c.capture(d,f['identities'],lambda url,content,limit:docs[url],NOW))
            self.assertTrue((d/'next-observation.json').is_file())
            self.assertFalse((d/'candidate-receipt.json').exists())
            self.assertFalse((d/'registry.json').exists())
    def test_anchor_bound_to_exact_prior_snapshot(self):
        f=fixture()
        # The complete previous receipt must include the already monitored CR index.
        f['prior_receipt']['sources']['rulesIndex']={'sha256':'b'*64}
        raw=json.dumps(f['prior']).encode()
        import hashlib
        anchor=e.reference_anchor(raw,f['prior_receipt'],f['prior_format'],f['prior_restricted'])
        f['prior_anchor']=anchor;f['prior_registry_sha256']=hashlib.sha256(raw).hexdigest()
        del f['prior_format'];del f['prior_restricted']
        self.assertEqual(e.reconcile_candidate(**f)['brackets'][2]['totalCap'],4)
        f['prior_registry_sha256']='f'*64
        with self.assertRaisesRegex(ValueError,'anchor'):e.reconcile_candidate(**f)

    def test_reconcile_full_lists_and_exact_caps(self):
        p=e.reconcile_candidate(**fixture())
        self.assertEqual(p['effectiveDate'],DATE)
        self.assertEqual(p['brackets'][2]['totalCap'],4)
        self.assertEqual(len(p['announcedAdds']),1)
        self.assertEqual(len(p['announcedLifts']),1)
        self.assertEqual(p['categories'],p['referenceCategories'])
    def test_refuse_mismatched_and_unrecognized_data(self):
        for mutate in [
            lambda f:f.update(current_format=fmt(True,'Unexpected Commander restriction')),
            lambda f:f.update(current_format=fmt(True).replace(b'Bracket 3: 0 - 4',b'Bracket 3: 0 - 5',1)),
            lambda f:f.update(current_restricted=restricted(True,'Unexpected format restriction')),
            lambda f:f.update(ban_article=(BAN,announcement().replace(b'is banned.',b'may be banned.'))),
            lambda f:f.update(bracket_article=(BRACKET,bracket_article().replace(b'up to four game changers',b'up to seven game changers'))),
            lambda f:f['identities'].pop('new ban'),
            lambda f:f['current_receipt'].update(pendingAnnouncements=[]),
            lambda f:f['current_receipt'].update(failedSources=['commander']),
        ]:
            f=fixture();mutate(f)
            with self.assertRaises((ValueError,KeyError)):e.reconcile_candidate(**f)
    def test_unknown_prose_rejected_even_with_matching_observation(self):
        f=fixture();f['current_format']=fmt(True,'Unexpected rule')
        f['current_receipt']=receipt(f['current_format'],f['current_restricted'],True)
        with self.assertRaisesRegex(ValueError,'reference prose'):e.reconcile_candidate(**f)
    def test_extra_bullet_and_duplicate_ban_fail(self):
        with self.assertRaises(ValueError):e.bracket_bullets(bracket_copy(2,True).replace('</ul>','<li>new restriction</li></ul>'),2)
        with self.assertRaises(ValueError):e.ban_announcement(announcement().decode().replace('<br />','<br /><auto-card>New Ban</auto-card> is unbanned.<br />'))
class ProtectedSeedTests(unittest.TestCase):
    def test_no_new_announcement_does_not_query_github(self):
        import tempfile
        from unittest.mock import patch
        spec=importlib.util.spec_from_file_location('seed',root/'scripts/commander-policy/commander-next-protected-input.py')
        seed=importlib.util.module_from_spec(spec);spec.loader.exec_module(seed)
        with tempfile.TemporaryDirectory() as temp:
            d=Path(temp)
            for name in ('prior-seal.json','prior-registry.json','current-observation.json'):
                (d/name).write_text('{}')
            with patch.object(seed.capture,'select_announcements',return_value=None):
                self.assertFalse(seed.protected_prior(d,'a'*40,gh=lambda _:self.fail('No-change path called API')))
    def test_unverified_or_moved_protected_ref_is_rejected(self):
        import tempfile
        from unittest.mock import patch
        spec=importlib.util.spec_from_file_location('seed',root/'scripts/commander-policy/commander-next-protected-input.py')
        seed=importlib.util.module_from_spec(spec);spec.loader.exec_module(seed)
        with tempfile.TemporaryDirectory() as temp:
            d=Path(temp)
            for name in ('prior-seal.json','prior-registry.json','current-observation.json'):
                (d/name).write_text('{}')
            with patch.object(seed.capture,'select_announcements',return_value={'ban':BAN}):
                with self.assertRaisesRegex(ValueError,'ref changed'):
                    seed.protected_prior(d,'a'*40,gh=lambda _:b'{"object":{"sha":"moved"}}')
            self.assertFalse((d/'prior-anchor.json').exists())
class SuccessorAnchorTests(unittest.TestCase):
    def test_anchor_requires_exact_successor_roles_and_bracket_caps(self):
        import hashlib
        spec=importlib.util.spec_from_file_location('anchor',root/'scripts/commander-policy/commander-next-anchor.py')
        a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
        f=fixture();f['current_receipt']['sources']['rulesIndex']={'sha256':'b'*64}
        o=e.reconcile_candidate(**f)
        brackets=[]
        for b in o['brackets']:
            restrictions=[]
            if b['totalCap'] is not None:restrictions.append({'constraint':{'kind':'cap','factId':'game-changer-count','count':b['totalCap']}})
            if b['fastManaCap'] is not None and b['totalCap']!=0:restrictions.append({'constraint':{'kind':'cap','factId':'permanent-fast-mana-count','count':b['fastManaCap']}})
            restrictions.extend({'constraint':{'kind':'prohibited','factId':x}} for x in b['prohibited'])
            brackets.append({'id':b['id'],'label':b['label'],'restrictions':restrictions})
        candidate={'versions':[{'cardRestrictions':o['namedRestrictions'],'gameChangerCategories':o['categories'],'brackets':brackets}]}
        b=json.dumps(candidate).encode()
        x=a.derive_anchor(b,f['current_receipt'],f['current_format'],f['current_restricted'],f['identities'])
        self.assertEqual(x['registrySha256'],hashlib.sha256(b).hexdigest())
        self.assertEqual(x['brackets'][2]['totalCap'],4)
        brackets[2]['restrictions'][0]['constraint']['count']=9
        with self.assertRaisesRegex(ValueError,'bracket semantics'):
            a.derive_anchor(json.dumps(candidate).encode(),f['current_receipt'],f['current_format'],f['current_restricted'],f['identities'])
if __name__=='__main__':unittest.main()
