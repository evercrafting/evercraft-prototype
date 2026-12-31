const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),zlib=require('zlib');
const ownerContext={window:{}};
vm.runInNewContext(fs.readFileSync('owner5.js','utf8'),ownerContext);
const owner=ownerContext.window.EC5_OWNER;
const reviewed={};vm.runInNewContext(fs.readFileSync('combo-snapshot.js','utf8'),reviewed);
const {snapshot,guides}=reviewed.EvercraftComboCheck;
const catalog=Array.from({length:6},(_,i)=>JSON.parse(zlib.gunzipSync(fs.readFileSync('upgrade-catalog-'+i+'.bin')))).flat();
const canonical=new Map(catalog.map(c=>[c.name,c]));
const entry=(name,commander=false,qty=1,board='main')=>({card:canonical.get(name),commander,qty,board});
const legal=()=> 'legal';
const gisa=owner.lists.gisa;
const saved=Object.entries(gisa.cards).map(([id,qty])=>({card:owner.cards[id],qty,board:'main',commander:gisa.cmd.includes(id)})).filter(x=>x.card);
const rank=async(options={})=>(await import('../synergy-intelligence.mjs')).rankDeckCombos({snapshot,guides,colors:['B'],...options});
test('actual saved Endless Horde: meaningful exact finite recipes, even without an external receipt',async()=>{
 const rows=await rank({entries:saved});
 assert.equal(rows.length,15);
 assert.equal(rows[0].id,'gisa-sting');
 assert(rows.every(r=>r.kind==='engine'&&r.missing===0&&!r.verified&&r.setup&&r.steps.length>1&&r.parts.every(p=>p.present&&gisa.cards[p.card.s]>0)));
 assert.equal(new Set(rows.map(r=>r.parts.map(p=>p.oracleId).sort().join('|'))).size,rows.length);
 const verified=await rank({entries:saved,catalog,legal});
 assert.deepEqual(verified.filter(r=>!r.missing).map(r=>r.id),rows.map(r=>r.id));
 assert(verified.every(r=>r.verified));
});
test('known infinite damage is distinguished from finite value and is visible even with no-infinite recommendations',async()=>{
 const entries=[entry('Heliod, Sun-Crowned',true),entry('Walking Ballista')];
 const rows=await rank({entries,colors:['W'],catalog,legal});
 assert.equal(rows.length,1);assert.equal(rows[0].kind,'win');assert.match(rows[0].outcome,/Infinite damage/);
 assert(rows[0].setup&&rows[0].steps.length>1);
 const withoutReceipt=await rank({entries,colors:['W']});
 assert.equal(withoutReceipt.length,1);assert.equal(withoutReceipt[0].verified,false);
 assert.equal((await rank({entries:[entries[0]],colors:['W'],catalog,legal})).length,0);
 assert.equal((await rank({entries:[entries[0]],colors:['W'],catalog,legal,allowMissingInfinite:true})).find(r=>r.kind==='win').missing,1);
});
test('partial patterns are admitted only with exactly one missing legal piece and real deck support',async()=>{
 const g=entry('Ghoulcaller Gisa',true),s=entry('Sting, the Glinting Dagger');
 assert.equal((await rank({entries:[g]})).length,0);
 assert.equal((await rank({entries:[g],catalog})).length,0);
 const rows=await rank({entries:[g],catalog,legal});
 assert(rows.length>0&&rows.every(r=>r.missing===1&&r.kind==='engine'&&r.commanderFit&&r.verified));
 assert.equal((await rank({entries:[{...g,commander:false}],catalog,legal})).length,0);
 const both=await rank({entries:[g,s],catalog,legal});
 assert.equal(both[0].id,'gisa-sting');assert.equal(both[0].missing,0);
 assert((await rank({entries:[g],catalog,legal:(card)=>card.name==='Sting, the Glinting Dagger'?'banned':'legal'})).every(r=>r.id!=='gisa-sting'));
});
test('no speculative similarity, ineligible zones, wrong identity or stale Oracle text',async()=>{
 const g=entry('Ghoulcaller Gisa',true),s=entry('Sting, the Glinting Dagger');
 assert.deepEqual(await rank({entries:[entry('Swamp'),entry('Sol Ring')],catalog,legal}),[]);
 for(const wrong of [{...s,board:'sideboard'},{...s,qty:0},{...s,card:{...s.card,oracle_id:'different'}},{...s,card:{...s.card,oracle_text:'Changed rules.'}}]){
  const rows=await rank({entries:[g,wrong]});
  assert(!rows.some(r=>r.id==='gisa-sting'));
 }
 assert(!(await rank({entries:[g,{...s,card:{...s.card,oracle_text:'Changed rules.'}}],catalog,legal})).some(r=>r.id==='gisa-sting'));
 assert(!(await rank({entries:[g,s],colors:[],catalog,legal})).length);
 assert(!(await rank({entries:[g,s],catalog:[...catalog,s.card],legal})).some(r=>r.id==='gisa-sting'));
 assert(!(await rank({entries:[g,s],catalog:catalog.map(c=>c.oracle_id===s.card.oracle_id?{...c,oracle_text:'Changed rules.'}:c),legal})).some(r=>r.id==='gisa-sting'));
});
