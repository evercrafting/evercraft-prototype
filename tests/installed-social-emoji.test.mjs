import assert from 'node:assert/strict';
import test from 'node:test';
import groups from '../installed-social/installed-ui/emoji-data.mjs';
import {emojiSize} from '../installed-social/installed-ui/emoji-conversation.mjs';

test('Unicode 18 catalog preserves all fully qualified sequences including mixed tones',()=>{
  const unique=new Set();
  assert.equal(Object.keys(groups).length,9);
  for(const [value,name,variants] of Object.values(groups).flat()){
    assert(name.trim());
    if(variants)assert.equal(variants.length,5);
    for(const symbol of [value,...variants||[]]){
      assert.equal(emojiSize(symbol),'one',symbol);
      assert(!unique.has(symbol));unique.add(symbol);
    }
  }
  assert.equal(unique.size,3963);
  const unqualified=new Set([...unique].map(symbol=>symbol.replaceAll('\uFE0F','')));
  assert.equal(unqualified.size,unique.size,'queries without presentation selectors must resolve unambiguously');
  for(const v of ['❤️','🧑🏽‍🤝‍🧑🏿','👩🏾‍💻','🇨🇦','1️⃣'])assert(unique.has(v));
});
test('scale complete graphemes only, never mixed text or extended spam',()=>{
  assert.equal(emojiSize(' 👩🏾‍💻 ❤️ 🇨🇦 '),'few');
  for(const value of ['123','🔥 hello','👍'.repeat(7),'','\n','🧑‍','🇨'])assert.equal(emojiSize(value),'');
});
