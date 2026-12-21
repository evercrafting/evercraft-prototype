import test from 'node:test';
import assert from 'node:assert/strict';
import {chatLinks,linkSummary,alertSettings,messageMatcher} from '../installed-social/installed-ui/chat-local.mjs';
test('link detection omits credentials and non-web schemes and deduplicates punctuation',()=>{
  assert.deepEqual(chatLinks('javascript:bad data:abc https://foo:pass@example.org https://example.org. https://example.org'),['https://example.org/']);
  assert.deepEqual(chatLinks('https://example.org/?x=1&y=2'),['https://example.org/?x=1&y=2']);
});
test('only an exact catalogue path can acquire a local card identity',()=>{
  const uri='https://scryfall.com/card/ltr/19/gandalf-the-white';
  const cards={sample:{n:'Gandalf the White',uri,tl:'Wizard',ot:'Flash'}};
  assert.equal(linkSummary(uri+'?ref=local',cards).detail,'Wizard · Flash');
  const long={sample:{...cards.sample,ot:'A short sentence. '.repeat(24)}};
  assert.match(linkSummary(uri,long).detail,/sentence\.…$|short…$|A…$/u);
  for(const bad of [uri.replace('.com','.com.example.org'),uri.replace('https','http'),uri+'-other'])
    assert.equal(linkSummary(bad,cards).detail,'');
});
test('per-chat mute expiry and account isolation retain independent sound and notice choices',()=>{
  const storage={getItem:k=>k==='one'?JSON.stringify({until:600,sound:true,notice:false}):null};
  assert.deepEqual(alertSettings('one',storage,599),{until:600,sound:true,notice:false});
  assert.deepEqual(alertSettings('one',storage,600),{until:0,sound:true,notice:false});
  assert.deepEqual(alertSettings('two',storage,400),{until:0,sound:false,notice:true});
  assert.equal(alertSettings('x',{getItem:()=>'{bad'}).until,0);
  assert.equal(alertSettings('x',{getItem:()=>'{"until":9007199254740991}'}).until,0);
  assert.equal(alertSettings('x',{getItem:()=>'{"until":-1}'}).until,-1);
});
test('search treats metacharacters as text and keeps Unicode case offsets and spaces aligned',()=>{
  const find=messageMatcher('  CAFÉ   [x]+  ');
  assert.deepEqual(find('İ\nCafe\u0301  [x]+ 🐈'),{before:'İ ',match:'Café [x]+',after:' 🐈'});
  assert.equal(find('café xxx'),null);
  assert.equal(messageMatcher('.*')('anything'),null);
  assert.equal(messageMatcher('\\')('a\\b').match,'\\');
});
test('a match after the first hundred characters gets a grapheme-safe snippet',()=>{
  const family='👨‍👩‍👧‍👦';
  const snippet=messageMatcher('needle')('x'.repeat(140)+family+'1234567890NEEDLE!');
  assert.deepEqual(snippet,{before:'…'+family+'1234567890',match:'NEEDLE',after:'!'});
  assert.equal(messageMatcher('abc')(''),null);
});
test('prose wrappers leave link destinations intact, including balanced punctuation',()=>{
  const url='https://example.org/Deck_(Commander)?filter=(rare)';
  assert.deepEqual(chatLinks('('+url+'). “'+url+'” ['+url+']'),[url]);
  assert.deepEqual(chatLinks('('+url),[url]);
  assert.deepEqual(chatLinks('[https://[::1]]'),['https://[::1]/']);
  assert.deepEqual(chatLinks('https://example.org/card) https://example.org/%29'),['https://example.org/card)','https://example.org/%29']);
  assert.deepEqual(chatLinks('(https://a:b@example.org).'),[]);
});
test('print details come only from the matching local catalogue entry',()=>{
  const uri='https://scryfall.com/card/abc/2/test';
  const cards={test:{uri,n:'Test',set:'ABC',cn:'2',mv:0,tl:'Land'}};
  assert.equal(linkSummary(uri+'?mv=9',cards).context,'ABC #2 · Mana value 0');
  assert.equal(linkSummary(uri+'.invalid',cards).context,undefined);
});
test('partial emoji and combining character searches mark complete graphemes',()=>{
  for(const [query,cluster] of [['👧','👨‍👩‍👧‍👦'],['👩','👩🏽‍💻'],['🇦','🇨🇦'],['1','1️⃣'],['q','q\u0301']]){
    const find=messageMatcher(query);
    const text='a '+cluster+' b';
    assert.deepEqual(find(text),{before:'a ',match:cluster,after:' b'});
    assert.equal(find(text,false),true);
    assert.equal(find('other',false),false);
  }
  assert.equal(messageMatcher('')('recent',false),true);
});

test('only exact public catalogue entries can select a local preview tile',()=>{
  const uri='https://scryfall.com/card/ltr/19/gandalf-the-white';
  const cards={g:{n:'Gandalf',uri,s:'gandalf-the-white'}};
  assert.equal(linkSummary(uri+'?tile=other',cards).tile,'gandalf-the-white');
  for(const bad of [uri.replace('//','//name@'),uri.replace('.com','.com.invalid'),uri+'-fake'])
    assert.equal(linkSummary(bad,cards).tile,undefined);
  for(const s of ['../private','foo?token=secret','//host/path','abc%2fdef'])
    assert.equal(linkSummary(uri,{g:{...cards.g,s}}).tile,undefined);
});
test('only public directory destinations receive fixed EverCraft summaries',()=>{
  const root='https://evercrafting.github.io/evercraft-prototype/';
  const directory=root+'#/cards';
  const commanders=directory+'/commanders';
  const privateData=new Proxy({},{ownKeys(){throw new Error('Unexpected catalogue lookup');}});
  assert.equal(linkSummary(directory,privateData).title,'Card Directory');
  const page=linkSummary(commanders,privateData);
  assert.equal(page.title,'Commander Discovery');
  assert.equal(page.context,'EverCraft');
  assert.ok(page.detail);
  for(const other of [commanders.replace('https:','http:'),commanders.replace('//','//user@'),
    commanders.replace('.io/','.io.example.org/'),commanders.replace('.io/','.io:444/'),
    commanders+'?view=for-you',root+'?session=private#/cards',root+'#/decks/123',
    root+'#/cards%2fcommanders',directory+'/commanders/edit']){
    assert.equal(linkSummary(other,privateData).context,undefined);
  }
});
