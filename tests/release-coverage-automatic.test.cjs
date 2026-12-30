const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
function fn(name){
  const start=source.indexOf('function '+name+'(');
  assert.notEqual(start,-1);
  let depth=0;
  for(let i=source.indexOf('{',start);i<source.length;i++){
    if(source[i]==='{')depth++;
    else if(source[i]==='}'&&--depth===0)return source.slice(start,i+1);
  }
  throw Error(name);
}
test('exact source coverage and automatic recovery fixtures',()=>{
  const result=spawnSync('python3',['-B','tests/release-coverage-automatic.test.py'],{encoding:'utf8'});
  assert.equal(result.status,0,result.stdout+result.stderr);
});
test('alternate-only feed changes survive the exact browser-visible gallery and retain the same Oracle identity',()=>{
  const today=Date.parse('2026-12-29'),future='2027-02-05';
  const oid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',one='00000000-0000-4000-8000-000000000001',two='00000000-0000-4000-8000-000000000002';
  const row=(id,cn)=>['Fixture card',oid,'qa',cn,future,['nonfoil'],[],'https://scryfall.com/card/qa/'+cn,id,id,'en','Fixture set','',false,'normal','Artifact',[],'{1}'];
  const G={previews:[],prints:[],previewPrints:[row(one,'1'),row(two,'2')]};
  const ctx=vm.createContext({G,todayReleaseDay:()=>today,releaseDay:Date.parse,nt:x=>x.toLowerCase(),mn:(id,q)=>q+'/'+id,Ma:()=>[]});
  vm.runInContext(fn('exactUpcomingCards'),ctx);
  vm.runInContext(fn('Ma'),ctx);
  const visible=vm.runInContext('Ma(true)',ctx);
  assert.equal(visible.length,2);
  assert.deepEqual(Array.from(visible,x=>x.sid),[one,two]);
  assert.ok(visible.every(x=>x.preview&&x.legal==='pending_release'&&x.oid===oid));
  assert.notEqual(visible[0].feedId,visible[1].feedId);
  assert.equal(visible[1].remote.large,'large/'+two);
});

test('card warming, visible galleries and viewer opt into the exact printing lane; marketing stages are bounded',()=>{
  assert.match(fn('warmMagicThumbnails'),/Ma\(true\)/);
  assert.match(fn('warmMagicThumbnails'),/magicCardsForExpansion\(exactUpcomingCards\(\),magicSelectedExpansion/);
  assert.match(fn('magicFeed'),/exactUpcomingCards\(\)/);
  assert.match(fn('releaseViewerEntries'),/exactUpcomingCards\(\)/);
  assert.match(fn('stageReleaseViewportArtwork'),/add\("hero"/);
  assert.match(fn('stageReleaseViewportArtwork'),/slice\(0,3\)/);
  assert.doesNotMatch(fn('stageReleaseViewportArtwork'),/magicPreviewPresentationGroups|magicPreviewSetTabs/);
});
