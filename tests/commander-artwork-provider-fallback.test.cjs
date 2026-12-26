const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const root=path.join(__dirname,"..");
const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
const source=app.slice(app.indexOf("const commanderArtworkPublished="),app.indexOf("function exactDeckCardPreview("));
const data=name=>fs.readFileSync(path.join(root,"data",name),"utf8");
const rawCatalog=JSON.parse(data("commander-artwork.json"));
const url=(id,kind="art_crop")=>"https://cards.scryfall.io/"+kind+"/front/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const runtime=vm.runInNewContext(source+`
const registry=validateCommanderArtworkRegistry(JSON.parse(rights));
commanderArtworkRegistry=registry;
const initial=validateCommanderArtworkCatalog(JSON.parse(catalog),registry,{bundled:true});
commanderArtworkCatalog=initial;
({initial,registry,select:commanderIllustrationPresentation,caption:commanderCoverCaption,
  full:exactCommanderFullCard,validate:raw=>validateCommanderArtworkCatalog(JSON.parse(raw),registry,{previous:initial}),
  cover:deckCommanderCoverPresentation})
`,{rights:data("commander-artwork-rights.json"),catalog:data("commander-artwork.json"),
  We:url,o:String,ee:s=>({s}),deckTilePrinting:(card,deck)=>deck.pr?.[card.s]});
assert(runtime.initial,"bundled verified catalog");
const entries=Object.entries(rawCatalog.providerFallbacks);
const [id,row]=entries.find(([id,row])=>!row.licensed && row.set!=="mar" && !rawCatalog.unavailable[id]);
const card={s:row.slug,oid:row.oracleId,sid:id,set:row.set};
const print={id,illustration_id:row.illustrationId,oracle_id:row.oracleId,set:row.set,lang:"en",art:row.url};
const deck={cmd:[row.slug],pr:{[row.slug]:print}};
test("every separate fallback resolves the exact front with artist credit and no reviewed overlap",()=>{
  assert(entries.length>0);
  for(const [id,row] of entries){
    const art=runtime.select({s:row.slug,oid:row.oracleId,sid:id,set:row.set},null);
    assert(art?.providerFallback,id);
    assert.equal(art.source,row.url);assert.equal(art.artist,row.artist);
    assert.equal(art.sourcePrintId,id);assert.equal(art.credit,"Art by "+row.artist);
    assert(!rawCatalog.printings[id]);
    if(rawCatalog.unavailable[id])assert.equal(rawCatalog.unavailable[id],"held");
  }
  assert.equal(runtime.cover(deck).source,row.url);
  assert(runtime.caption(runtime.cover(deck),deck).includes(row.artist));
  assert.equal(runtime.full(deck,"overview").source,url(id,"normal"));
  const [rid,key]=Object.entries(rawCatalog.printings)[0],approved=runtime.initial.assets.get(key);
  assert.equal(runtime.select({s:approved.slug,sid:rid},null).providerFallback,undefined);
});
test("identity contradictions, unknown prints and invalid fallback URLs fail closed",()=>{
  for(const patch of [{face:"back"},{set:"mar"},{lang:"ja"},{oracle_id:"wrong"},{illustration_id:"wrong"},{art:url("00000000-0000-4000-8000-000000000001")},{id:"00000000-0000-4000-8000-000000000001"}])
    assert.equal(runtime.select(card,{...print,...patch}),null,JSON.stringify(patch));
  assert.equal(runtime.select({...card,s:"wrong-commander"},print),null);
  for(const patch of [{url:"https://example.com/foo.jpg"},{set:"mar"},{artist:""},{oracleId:"bad"}]){
    const corrupt=structuredClone(rawCatalog);Object.assign(corrupt.providerFallbacks[id],patch);
    assert.equal(runtime.validate(JSON.stringify(corrupt)),null,JSON.stringify(patch));
  }
  for(const [held,reason] of Object.entries(rawCatalog.unavailable).slice(0,30))
    assert.equal(runtime.select(card,{...print,id:held}),null,reason);
});
test("old publisher policy cannot erase new exact fallback scope; a new hold revokes an ordinary fallback",()=>{
  const old=structuredClone(rawCatalog);delete old.providerFallbackPolicy;
  assert.equal(runtime.validate(JSON.stringify(old)),null);
  const noMap=structuredClone(rawCatalog);delete noMap.providerFallbacks;
  assert.equal(runtime.validate(JSON.stringify(noMap)),null);
  const held=structuredClone(rawCatalog);delete held.providerFallbacks[id];
  held.unavailable[id]="held";held.coverage.held++;held.coverage.unreviewed--;
  const next=runtime.validate(JSON.stringify(held));
  assert(next);assert(!next.providerFallbacks.has(id));
});
test("original Kaalia remains separately attributed; owner opt-in enables only exact licensed crop",()=>{
  const id="20094a0c-ea67-4c62-811a-5225f70d41f4",row=rawCatalog.providerFallbacks[id];
  assert(row);const selected=runtime.select({s:row.slug,oid:row.oracleId,sid:id,set:"sld"},null);
  assert.equal(selected.artist,"Abigail Larson");
  assert.equal(selected.source,row.url);
  assert.equal(selected.licensed,false);
  const corrupt=structuredClone(rawCatalog);corrupt.providerFallbacks[id].artist="Wrong credit";
  assert.equal(runtime.validate(JSON.stringify(corrupt)),null);
  const fca="0b9579d8-bc8f-4d74-bfc1-dcdd42568f79";
  const licensed=runtime.select({s:"adeline-resplendent-cathar",sid:fca,set:"fca"},null);
  assert.equal(licensed?.source,url(fca));
  assert.equal(licensed?.artist,"Yoshitaka Amano");
  assert.equal(licensed?.licensed,true);
  assert.match(licensed.rights,/respective rights holders/);
  const deny=structuredClone(rawCatalog);deny.providerFallbacks[fca].licensed=false;
  assert.equal(runtime.validate(JSON.stringify(deny)),null);
  const stale=structuredClone(rawCatalog);stale.providerFallbackPolicy.includeLicensed=false;
  assert.equal(runtime.validate(JSON.stringify(stale)),null);
});
