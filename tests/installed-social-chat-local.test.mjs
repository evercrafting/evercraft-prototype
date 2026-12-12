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
