"""Offline publisher reconciliation only. Does not activate a policy or emit a receipt."""
import argparse
from datetime import datetime, timezone
import hashlib
import html
import json
import pathlib
import re
import sys

def need(ok, why):
    if not ok:
        raise ValueError(why)

def norm(s):
    return html.unescape(s).replace('’', "'").strip().lower()

def names(fragment):
    rows = [norm(x) for x in re.findall(r'<auto-card\b[^>]*>([^<>]+)</auto-card>', fragment)]
    need(rows and len(rows) == len(set(rows)), 'Empty or duplicate official names')
    return sorted(rows)

BASE = 'https://magic.wizards.com/en/'
SOURCES = {
    'ban': ('news/announcements/commander-banned-and-restricted-december-14-2026', '85c88c85d3dd58d1af008fb1c26c14ae81bb72c09aba80ffa2092ee9ace1ccd3'),
    'brackets': ('news/announcements/commander-brackets-beta-update-december-14-2026', 'd3cf8509677d387867aba587f66b75417f083f57a72d9bde4aff9df61eff0446'),
    'format': ('formats/commander', '9f0e3c9ccea99826fd3d13042b16942691c46eb2513dbf139756f8bd1c66d411'),
    'restricted': ('banned-restricted-list', '05bd9f423ce18eb7e6e67dd635793151b719fc89429177945eb2ee5833e788d9'),
}
CATEGORIES = ['Disruption', 'Tutors', 'Resource Advantage', 'Permanent Fast Mana', 'Combo Pieces']
COLORS = ['White', 'Blue', 'Black', 'Red', 'Green', 'Multicolor', 'Colorless']
LABELS = ['Exhibition', 'Battlecruiser', 'Clash', 'High-Power', 'Unlimited']
def source(directory, key, fresh=False):
    route, digest = SOURCES[key]
    raw = (directory / (key + '.html')).read_bytes()
    observed_digest = hashlib.sha256(raw).hexdigest()
    need(len(raw) <= 2*1024*1024 and (fresh or observed_digest == digest), 'Different reviewed bytes: ' + key)
    doc = raw.decode('utf-8')
    need(re.findall(r'<link[^>]+rel="canonical"[^>]+href="([^"]+)"', doc) == [BASE + route], 'Wrong canonical source: ' + key)
    return doc, observed_digest

def tiles(article, title):
    blocks = re.findall(r'<h3\b[^>]*>' + re.escape(title) + r'</h3>(.*?)</div>', article, re.S)
    need(len(blocks) == 1, 'Missing or ambiguous category ' + title)
    return names(blocks[0])

def reconcile(directory, previous, catalog_file, reviewed=None):
    responses = {k: source(directory, k, fresh=reviewed is not None) for k in SOURCES}
    publisher = {k: pair[0] for k,pair in responses.items()}
    dates = re.findall(r'<b>Effective date</b>:\s*([^<]+)', publisher['ban'])
    need(dates == ['December 14, 2026'], 'Unban effective date not verified')
    unbans = sorted(norm(x) for x in re.findall(r'<auto-card\b[^>]*>([^<>]+)</auto-card> is unbanned\.', publisher['ban']))
    need(unbans == ['griselbrand', 'sylvan primordial'], 'Unexpected announced bans')
    groups = {k: tiles(publisher['brackets'], k) for k in CATEGORIES}
    games_from_colors = [c for k in COLORS for c in tiles(publisher['brackets'], k)]
    all_games = [c for group in groups.values() for c in group]
    need(len(all_games) == len(set(all_games)) == 59 and sorted(all_games) == sorted(games_from_colors), 'Article category and color lists disagree')
    tab_re = r'entryTitle:("(?:[^"\\]|\\.)*"),topic:("(?:[^"\\]|\\.)*"),copy:("(?:[^"\\]|\\.)*")'
    wiki = {}
    for row in re.findall(tab_re, publisher['format']):
        title, topic, content = map(json.loads, row)
        if title.startswith('Formats | Commander Refresh | Game Changer Wiki') and topic in CATEGORIES:
            need(topic not in wiki or wiki[topic] == content, 'Conflicting official format tabs')
            wiki[topic] = content
    need(set(wiki) == set(groups), 'Incomplete official format categories')
    for k in groups:
        need(names(wiki[k]) == groups[k], 'Official article and live format category disagree: ' + k)
    heads = re.findall(r'<h3>Bracket (\d+): ([^<]+)</h3>', publisher['brackets'])
    need(heads == list(zip(map(str, range(1, 6)), LABELS)), 'Unexpected bracket labels')
    summaries = {}
    for i in range(1, 5):
        section = re.search(r'<h3>Bracket ' + str(i) + r': [^<]+</h3>([^§]*?)<h3>Bracket ' + str(i+1) + ':', publisher['brackets'])
        need(section is not None, 'Missing bracket expectations')
        entries = [norm(x) for x in re.findall(r'<li>([^<>]+)</li>', section.group(1))]
        need('no mass land denial' in entries, 'Land-denial expectation not confirmed')
        if i <= 3:
            need('no two-card combos' in entries and 'no intent to take multiple extra turns' in entries, 'Intent-based guard missing')
        summaries[i] = entries
    # Exact restriction bullets, not a few positive substrings. An extra
    # restriction, missing zero cap, or changed setup guidance needs review.
    common = {'no intent to take multiple extra turns', 'no two-card combos', 'no mass land denial'}
    expected = {
        1: common | {'around nine turns of setup before losing', 'no game changers'},
        2: common | {'around eight turns of setup before losing', 'no game changers'},
        3: common | {'around seven turns of setup before losing', 'up to three game changers', 'no fast-mana game changers'},
        4: {'around five turns of setup before losing', 'up to six game changers, and up to three of them can be fast mana', 'no mass land denial'},
    }
    for i, rows in summaries.items():
        need(set(rows) == expected[i] and len(rows) == len(expected[i]), 'Changed bracket expectations: ' + str(i))
    need('At this level, there are no restrictions whatsoever.' in publisher['brackets'], 'Unlimited expectation not verified')
    need({'up to three game changers', 'no fast-mana game changers'} <= set(summaries[3]), 'Missing Clash caps')
    need('up to six game changers, and up to three of them can be fast mana' in summaries[4], 'Missing High-Power caps')
    need('Sol Ring is not a Game Changer and is not counted as Permanent Fast Mana.' in publisher['format'] and 'sol ring' not in all_games, 'Missing Sol Ring exception')
    s = re.findall(r'<h3>Commander Banned Cards</h3>(.*?)</article>', publisher['restricted'], re.S)
    need(len(s) == 1 and 'Lutri, the Spellchaser - only banned as a companion' in s[0], 'Wrong Commander ban section or missing role')
    inside = [x for x in re.findall(r"<ul\b[^>]*>(.*?)</ul>", s[0], re.S) if "<li>Ancestral Recall</li>" in x]
    need(len(inside) == 1, 'Missing scoped named list')
    banned = sorted(norm(x) for x in re.findall(r'<li>([^<>]+)</li>', inside[0]))
    old_game = set(json.loads((previous/'commander-shadow-identities.json').read_text()))
    old_ban = set(json.loads((previous/'commander-shadow-ban-identities.json').read_text())['deck'])
    added, removed = sorted(set(all_games)-old_game), sorted(old_game-set(all_games))
    need(len(banned) == len(set(banned)) == 40 and set(banned) == old_ban - set(unbans), 'Ban summary does not match exact named-list delta')
    need(len(added) == 10 and len(removed) == 4 and set(unbans)<=set(added), 'Unexpected Game Changer list delta')
    existing_game = json.loads((previous/'commander-shadow-identities.json').read_text())
    previous_bans = json.loads((previous/'commander-shadow-ban-identities.json').read_text())
    catalog = json.loads(catalog_file.read_text())
    need(set(catalog) == (set(added) - set(unbans)) | {'sol ring', 'crypt ghast'}, 'Incomplete exact catalog identity coverage')
    all_ids = {**existing_game, **previous_bans['deck'], **previous_bans['companion'], **catalog}
    targets = sorted(set(added + removed + unbans + all_games + banned + ['lutri, the spellchaser','sol ring','crypt ghast']))
    oracle_ids = {name:all_ids[name] for name in targets}
    need(len(set(oracle_ids.values())) == len(oracle_ids) and all(re.fullmatch(r'[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}', x) for x in oracle_ids.values()), 'Unverified or ambiguous canonical identities')
    # No automatic classification when play intent is not known.
    # This is only a card-cap floor; the two categories remain separate.
    def card_floor(cards):
        gc = set(cards) & set(all_games)
        fast = gc & set(groups['Permanent Fast Mana'])
        return 5 if len(gc) > 6 or len(fast) > 3 else 4 if len(gc) > 3 or fast else 3 if gc else 1
    need(card_floor(['ancient tomb','sol ring']) == 4 and card_floor(['sol ring']) == 1, 'Fast mana and Sol Ring regression')
    need(card_floor(['entomb','griselbrand']) == 3, 'Non-fast mana Game Changer regression')
    need(card_floor(groups['Permanent Fast Mana'][:3]) == 4 and card_floor(groups['Permanent Fast Mana'][:4]) == 5, 'Fast-mana cap boundary')
    need(card_floor(groups['Disruption'][:6]) == 4 and card_floor(groups['Disruption'][:7]) == 5, 'Total cap boundary')
    result = dict(format='commander', status='inactive-reviewed-observation', effectiveDate='2026-12-14', effectiveTime=None, sources={key:dict(url=BASE+route, sha256=responses[key][1]) for key,(route,digest) in SOURCES.items()}, oracleIds=oracle_ids, namedBanRemovals=unbans, companionOnlyBan=['lutri, the spellchaser'], gameChangerAdds=added, gameChangerRemovals=removed, gameChangerCategories=groups, bracketLabels=LABELS, totalCaps=[0,0,3,6,None], permanentFastManaCaps=[0,0,0,3,None], massLandDenialFirstBracket=5, plannedTwoCardCombosFirstBracket=4, plannedMultipleExtraTurnsFirstBracket=4, solRingGameChanger=False)
    if reviewed is not None:
        expected = json.loads(reviewed.read_text())
        def facts(item):
            return {**item, 'sources': {k: {'url': value['url']} for k, value in item['sources'].items()}}
        need(facts(result) == facts(expected), 'Fresh official semantics differ from the reviewed policy; do not activate')
        result['sourceVerifiedAt'] = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    return result
if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('directory', type=pathlib.Path)
    parser.add_argument('previous', type=pathlib.Path)
    parser.add_argument('catalog', type=pathlib.Path)
    parser.add_argument('--fresh-reviewed', type=pathlib.Path)
    args = parser.parse_args()
    print(json.dumps(reconcile(args.directory,args.previous,args.catalog,args.fresh_reviewed), indent=2))
