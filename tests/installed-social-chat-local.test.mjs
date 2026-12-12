import test from 'node:test';
import assert from 'node:assert/strict';
import {chatLinks,linkSummary,alertSettings} from '../installed-social/installed-ui/chat-local.mjs';
test('link detection omits credentials and non-web schemes and deduplicates punctuation',()=>{
  assert.deepEqual(chatLinks('javascript:bad data:abc https://foo:pass@example.org https://example.org. https://example.org'),['https://example.org/']);
  assert.deepEqual(chatLinks('https://example.org/?x=1&y=2'),['https://example.org/?x=1&y=2']);
});
test('only an exact catalogue path can acquire a local card identity',()=>{
  const uri='https://scryfall.com/card/ltr/19/gandalf-the-white';
  const cards={sample:{n:'Gandalf the White',uri,tl:'Wizard',ot:'Flash'}};
  assert.equal(linkSummary(uri+'?ref=local',cards).detail,'Wizard · Flash');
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
