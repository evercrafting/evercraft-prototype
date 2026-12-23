const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const app=fs.readFileSync('app.js','utf8'),entry=fs.readFileSync('data/commander-artwork-entry.js','utf8');
const build=require('../scripts/build-launch-artwork.cjs');
const raw=JSON.parse(fs.readFileSync('data/commander-artwork.json','utf8'));
test('entry lookup is regenerated from exact validated shell data, not saved URLs',()=>{
 assert.equal(entry,build());
 const sha=crypto.createHash('sha256').update(entry).digest('hex');
 for(const file of ['index.html','sw.js'])assert(fs.readFileSync(file,'utf8').includes('data/commander-artwork-entry.js?v='+sha));
});
test('all projected artwork is equivalent to the actual full authority before and after bootstrap',()=>{
 const rights=fs.readFileSync('data/commander-artwork-rights.json','utf8'),bundle=JSON.stringify(raw);
 const base=app.slice(app.indexOf('const commanderArtworkPublished='),app.indexOf('function exactDeckCardPreview('));
 const art=vm.runInNewContext(entry+base+`
 const pair=()=>{const r=validateCommanderArtworkRegistry(JSON.parse(rights)),c=validateCommanderArtworkCatalog(JSON.parse(bundle),r,{bundled:true});return {r,c}};
 const {r,c}=pair();
 const fields=a=>a&&[a.source,a.credit,a.rights,a.oracleId,a.illustrationId,a.sourcePrintId,a.sourceSet,a.slug,!!a.exactOnly,!!a.providerFallback,!!a.licensed];
 const results=()=>{
  const out=[];
  for(const [id,key] of c.printings){const row=c.assets.get(key),card={s:row.slug,sid:id,oid:row.oracleId};out.push([id,fields(commanderIllustrationPresentation(card,null)),fields(row)]);}
  for(const [id,row] of c.providerFallbacks){const card={s:row.slug,sid:id,oid:row.oracleId,set:row.sourceSet};out.push([id,fields(commanderIllustrationPresentation(card,null)),fields(row)]);}
  return out;
 };
 const before=results();
 const denied=commanderIllustrationPresentation({s:'ghoulcaller-gisa',sid:'00000000-0000-4000-8000-000000000000'},null);
 const sample=before[0][0],row=c.assets.get(c.printings.get(sample));
 const forged=commanderIllustrationPresentation({s:row.slug,sid:sample,oid:row.oracleId},{id:sample,art:'https://example.test/forged.webp'});
 commanderArtworkRegistry=r;commanderArtworkCatalog=c;
 ({before,after:results(),denied,forged})
 `,{rights,bundle,We:(id,kind)=>'https://cards.scryfall.io/'+kind+'/front/'+id[0]+'/'+id[1]+'/'+id+'.jpg'});
 assert.equal(art.denied,null);assert.equal(art.forged,null);
 assert.equal(art.before.length,Object.keys(raw.printings).length+Object.keys(raw.providerFallbacks).length);
 for(let i=0;i<art.before.length;i++){
  const [id,before,expected]=art.before[i];assert.deepEqual(before,expected,id);assert.deepEqual(before,art.after[i][1],id+' full authority');
 }
});
