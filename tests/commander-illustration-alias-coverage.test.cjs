const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const source=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const block=source.slice(source.indexOf("const commanderArtworkPublished="),source.indexOf("function decorativeDeckImage("));
const artUrl=(id,kind="art_crop",face="front")=>"https://cards.scryfall.io/"+kind+"/"+face+"/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const cards=new Map();
const fixture=name=>fs.readFileSync(path.join(__dirname,"..","data",name),"utf8");
const registryText=fixture("commander-artwork-rights.json");
const catalogText=fixture("commander-artwork.json");
const registry=JSON.parse(registryText);
const catalog=JSON.parse(catalogText);
const runtime=vm.runInNewContext(block+`

  commanderArtworkRegistry=validateCommanderArtworkRegistry(JSON.parse(${JSON.stringify(registryText)}));
  commanderArtworkCatalog=validateCommanderArtworkCatalog(JSON.parse(${JSON.stringify(catalogText)}),commanderArtworkRegistry,{bundled:true});
  ({reviewedCommanderIllustration,deckCommanderCoverPresentation,commanderCoverCaption,exactDeckCardPreview,exactCommanderFullCard,valid:!!commanderArtworkCatalog})`,{
  We:artUrl,ee:slug=>cards.get(slug),o:String,
  exactArtworkPrinting:id=>/^[a-f0-9-]{36}$/i.test(id),
  deckTilePrinting:(card,deck)=>deck.pr?.[card.s]||null
});
const reprints=[
  ["kaalia-of-the-vast","cb8d80c9-ed58-4f2d-aa8c-c383370c7f1a","a0cc9eaf-c8d9-4da2-8fd8-8d423a02a3a8","Michael Komarck","3525ad2c-4be9-4e94-8f42-297667a38d2e",[["2x2/235","93f6631f-f3a6-4d3c-8618-4b4ab4e82483"],["cma/180","5c509c36-43a8-454e-80fc-321f41981049"],["2x2/511","576a670d-4efd-498b-8c53-eda6e18868a4"],["cm1/9","23ac8d69-dd92-43b2-b42b-a0ca97105f0e"]]],
  ["giada-font-of-hope","48e6d3d8-2f27-4017-acdd-40bce8cdbc02","bae077bd-fc8d-44d7-8c75-8dc8699c168e","Eric Deschamps","4f88c62c-17fd-4e15-a51a-2d93ef2109d5",[["psnc/14p","8ced9f9b-2d20-41ed-90ff-5b37959a0b3b"],["psnc/14s","1e1113c6-1fbf-4242-8908-cbf2d8585661"]]],
  ["skithiryx-the-blight-dragon","daf6c421-e7f7-4fc6-967c-65f4ab96fcfd","ee0d41b3-42ce-4645-96c9-baab109033ef","Kekai Kotaki","71c6560f-0c3f-4272-80b1-66c8a6117290",[["mul/147z","28b3bba9-4140-4a01-a270-8da5aaab1b59"]]],
  ["ghoulcaller-gisa","0dd894cb-1968-471c-af08-ea7ec5ce8428","bbd9aba4-6db6-417b-8515-5617f0acdc9b","Karla Ortiz","3bf559f0-8cfa-48a1-973c-7a8f3c67d4b0",[["plst/CMM-161","be470fff-5feb-407d-a917-150f8d741e2d"]]],
  ["adeline-resplendent-cathar","38515f89-348b-4cf3-b7bd-1f6fe4ce2fba","18092f68-b96e-4084-9eba-b240d2195d81","Bryan Sola","16897819-930c-47ba-acab-6a07940f077d",[["tdc/108","1de30c12-2011-495a-be25-f7a46b23e142"],["moc/167","dd95d377-a61e-4b62-a883-ed491c48da15"],["plst/MID-1","0b883558-b550-4654-ad1e-dc363b88dc6e"],["pmid/1p","b615facd-6276-4896-bdf6-e5c006f55c5f"],["pmid/1s","eb9dc996-a3d6-4b7c-82e4-d210fe35686f"]]]
];
test("the release catalog matches the pinned rights atoms without treating baseline coverage as a cap",()=>{
  assert.equal(runtime.valid,true);
  assert.equal(registry.reviewedAssets.filter(r=>r.scope==="existing-public-cover-approved").length,6);
  assert.equal(catalog.coverage.approvedExact,registry.reviewedAssets.length);
  assert(catalog.coverage.approvedIdentical>=19);
  assert.equal(Object.keys(catalog.printings).length,catalog.coverage.approvedExact+catalog.coverage.approvedIdentical);
  assert(catalog.coverage.approvedExact>6);
  for(const row of registry.reviewedAssets){
    const key=row.oracleId+":front:"+row.illustrationId+(row.exactTreatment?":print:"+row.sourcePrintId:"");
    assert.equal(catalog.printings[row.sourcePrintId],key);
    assert.equal(catalog.assets[key].artist,row.artist);
    assert.equal(catalog.assets[key].sha256,row.sha256);
    if(row.scope!=="documented-first-party-cover")continue;
    const set=row.printing.split("/")[0];
    const batch=registry.firstPartyBatches[set];
    assert((batch.publisherEvidenceUrls||[batch.publisherEvidenceUrl]).includes(row.publisherEvidenceUrl));
    assert.equal(batch.basis,"wizards-fan-content-policy");
    assert.equal(row.copyright,"© Wizards of the Coast LLC");
  }
  for(const row of registry.heldExamples)assert(!catalog.printings[row.printingId]);
});
for(const [slug,oid,base,artist,illustration,variants] of reprints){
  const card={s:slug,oid,lang:"en",sid:base};
  cards.set(slug,card);
  for(const [name,id] of variants)test(name+" reuses only the existing reviewed illustration and keeps the exact playable printing",()=>{
    const selectedUri=artUrl(id,"art").replace(".jpg",".webp")+"?1783900000";
    const print={id,art:selectedUri,normal:artUrl(id,"normal"),finish:"foil",
      artist:"Untrusted stored credit",illustration_id:illustration};
    const savedCover={s:slug,art:artUrl(id).replace("cards.scryfall.io","example.test")};
    const deck={cmd:[slug],pr:{[slug]:print},cover:savedCover};
    const snapshot=JSON.stringify(deck);
    const baseArt=registry.reviewedAssets.find(row=>row.sourcePrintId===base);
    assert.equal(catalog.printings[id],oid+":front:"+illustration);
    const result=runtime.deckCommanderCoverPresentation(deck);
    assert.equal(result.source,baseArt.sourceUrl);
    assert.match(result.source,new RegExp(base));
    assert(!result.source.includes(id));
    assert.equal(result.artist,artist);
    const caption=runtime.commanderCoverCaption(result,deck);
    assert.match(caption,new RegExp(">Art by "+artist.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"</span>"));
    assert.match(caption,new RegExp('data-full-attribution="Art by '+artist.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+' · © Wizards of the Coast LLC"'));
    assert.equal(runtime.exactDeckCardPreview(card,print).source,artUrl(id,"normal"));
    assert.equal(print.finish,"foil");
    assert.equal(JSON.stringify(deck),snapshot,"saved cover and selected printing are unchanged");
    assert.equal(runtime.reviewedCommanderIllustration({...card,oid:"00000000-0000-4000-8000-000000000000"},print),null);
    if(slug!=="ghoulcaller-gisa")assert.equal(runtime.reviewedCommanderIllustration(cards.get("ghoulcaller-gisa"),print),null);
    for(const denied of [
      {...print,art:artUrl(id,"art_crop","back")},
      {...print,art:artUrl(base)},
      {...print,art:artUrl(id)+"?ec_art_retry=2"},
      {...print,art:undefined,face:"back"},
      {...print,lang:"ja"},
      {...print,illustration_id:"untrusted"},
      {...print,id:"de7a150b-1b0d-4928-a2cc-80a4b74fffea",illustration_id:illustration}
    ])assert.equal(runtime.reviewedCommanderIllustration(card,denied),null);
  });
}
test("licensed exact crossover art uses its own direct provider crop, never a reviewed alias",()=>{
  for(const [slug,id] of [
    ["giada-font-of-hope","89e2d714-2070-434a-9a81-276e72594e06"],
    ["skithiryx-the-blight-dragon","c47d09a5-a6d2-4bc2-bf65-b32e3c897c49"],
    ["adeline-resplendent-cathar","0b9579d8-bc8f-4d74-bfc1-dcdd42568f79"]
  ]){
    const card=cards.get(slug);
    const deck={cmd:[slug],pr:{[slug]:{id,art:artUrl(id)}}};
    const direct=runtime.deckCommanderCoverPresentation(deck);
    assert.equal(direct.source,artUrl(id));
    assert.equal(direct.licensed,true);
    assert.equal(direct.artist,catalog.providerFallbacks[id].artist);
    assert.equal(runtime.reviewedCommanderIllustration(card,deck.pr[slug]),null);
    assert.match(runtime.commanderCoverCaption(direct,deck),/respective rights holders/);
    assert.equal(runtime.reviewedCommanderIllustration(card,{art:artUrl(card.sid)}),null);
  }
});

test("verified Double Feature Adeline uses its exact monochrome artwork, never the ordinary-color alias",()=>{
  const slug="adeline-resplendent-cathar";
  const id="9c5743e9-7fae-483a-b591-496afdd905f2";
  const card=cards.get(slug);
  const deck={cmd:[slug],pr:{[slug]:{id,art:artUrl(id)}}};
  const result=runtime.deckCommanderCoverPresentation(deck);
  assert.equal(result?.sourcePrintId,id);
  assert.equal(result?.illustrationId,"a9cc5386-b22a-419f-8f60-79d8c3cda965");
  assert.equal(result?.sha256,"c246249d23d08ed15a97287115a4eceb8668da024b1148044317c1921b9f96be");
  assert.equal(result?.artist,"Bryan Sola");
  assert.notEqual(result?.sourcePrintId,card.sid);
  assert.match(runtime.commanderCoverCaption(result,deck),/Art by Bryan Sola/);
  assert.equal(runtime.reviewedCommanderIllustration(card,{art:artUrl(id)}),null);
});

test("a localized catalog base does not suppress a separately selected reviewed English printing",()=>{
  const [slug,oid,id,,illustration]=reprints[0];
  const ja="1a73ebbe-ee85-4a05-9400-1dda461d44d5";
  const localized=Object.freeze({s:slug,oid,sid:ja,lang:"ja",set:"2xm"});
  const selected=Object.freeze({id,lang:"en",set:"2xm",illustration_id:illustration,
    art:artUrl(id),normal:artUrl(id,"normal"),finish:"foil"});
  const snapshot=JSON.stringify([localized,selected]);
  const art=runtime.reviewedCommanderIllustration(localized,selected);
  assert.equal(art?.source,registry.reviewedAssets.find(row=>row.sourcePrintId===id).sourceUrl);
  assert.equal(art.artist,"Michael Komarck");
  const prior=cards.get(slug);
  const deck={cmd:[slug],pr:{[slug]:selected}};
  try{
    cards.set(slug,localized);
    assert.equal(runtime.deckCommanderCoverPresentation(deck)?.source,art.source);
  }finally{cards.set(slug,prior);}
  assert.equal(runtime.exactDeckCardPreview(localized,selected).source,artUrl(id,"normal"));
  assert.equal(JSON.stringify([localized,selected]),snapshot);
  for(const [base,choice] of [
    [localized,null],
    [localized,{...selected,id:ja,lang:"ja",art:artUrl(ja)}],
    [localized,{...selected,lang:"ja"}],
    [localized,{...selected,lang:undefined}],
    [{...localized,sid:id},selected],
    [{...localized,sid:undefined},selected],
    [{...localized,sid:"invalid"},selected],
    [{...localized,oid:undefined},selected],
    [{...localized,oid:"00000000-0000-4000-8000-000000000000"},selected],
    [localized,{...selected,illustration_id:"wrong"}],
    [localized,{...selected,oracle_id:"wrong"}],
    [localized,{...selected,art:artUrl(ja)}],
    [localized,{...selected,face:"back"}],
    [localized,{...selected,id:"20094a0c-ea67-4c62-811a-5225f70d41f4",set:"sld",art:undefined}]
  ])assert.equal(runtime.reviewedCommanderIllustration(base,choice),null);
});

test("full-card fallback requires an exact selected print and never trusts a supplied image URL",()=>{
  const slug="gandalf-the-white", root="bbd9aba4-6db6-417b-8515-5617f0acdc9b", selected="44d7906e-8a89-4644-acb5-46fbe97ab39f";
  cards.set(slug,{s:slug,sid:root,oid:"test-oracle"});
  const d={cmd:[slug],pr:{[slug]:{id:selected,normal:artUrl(root,"normal"),finish:"foil"}}};
  assert.equal(runtime.exactCommanderFullCard(d,"tile").source,artUrl(selected,"normal"));
  assert.equal(runtime.exactCommanderFullCard(d,"recent").source,artUrl(selected,"small"));
  assert.equal(d.pr[slug].finish,"foil");
  d.pr[slug].oracle_id="wrong";assert.equal(runtime.exactCommanderFullCard(d,"tile"),null);
  d.pr[slug]={normal:artUrl(root,"normal")};assert.equal(runtime.exactCommanderFullCard(d,"tile"),null);
  delete d.pr[slug];assert.equal(runtime.exactCommanderFullCard(d,"tile").source,artUrl(root,"normal"));
});

test("corrected first-place foil selections use their own exact treatment and keep exact complete-card fallback",()=>{
  assert.equal(registry.visualRejectedBindings.length,30);
  for(const row of registry.visualRejectedBindings){
    const source=registry.reviewedAssets.find(r=>r.sourcePrintId===row.sourcePrintId);
    const slug=source.commanderSlug;
    const card={s:slug,sid:source.sourcePrintId,oid:source.oracleId,set:"dft",lang:"en"};
    cards.set(slug,card);
    const print={id:row.printingId,set:"dft",lang:"en",finish:"foil",
      illustration_id:source.illustrationId,normal:artUrl(row.sourcePrintId,"normal")};
    const deck={cmd:[slug],pr:{[slug]:print}};
    assert.equal(runtime.deckCommanderCoverPresentation(deck).source,row.selectedArtUrl,row.printing);
    for(const surface of ["tile","overview","decklist","recent","discovery"]){
      assert.equal(runtime.exactCommanderFullCard(deck,surface).source,
        artUrl(row.printingId,["recent","discovery"].includes(surface)?"small":"normal"),row.printing);
    }
    assert.equal(runtime.exactDeckCardPreview(card,print).source,artUrl(row.printingId,"normal"));
    assert.equal(runtime.reviewedCommanderIllustration(card,{id:row.sourcePrintId,set:"dft"}).source,source.sourceUrl);
    assert.equal(print.finish,"foil");
  }
});


test("Commander Collection Black displays each exact reviewed original front and retains full-card foil",()=>{
  for(const [slug,id,oid,illustration,artist] of [
    ["liliana-heretical-healer","d8b718d8-fca3-4b3e-9448-6067c8656a9a","b96a8ad2-3d86-459b-a34f-19c9dc07c3c4","f64241a6-66b1-472f-be34-b0ecaa93d9d9","Bastien L. Deharme"],
    ["ghoulcaller-gisa","779e3944-4342-4151-9963-87e8d41fd2ff","0dd894cb-1968-471c-af08-ea7ec5ce8428","e6051299-666b-4e5b-b58c-125235afa370","Aaron J. Riley"]
  ]){
    const card={s:slug,sid:id,oid,lang:"en",set:"cc2"};
    const print={id,set:"cc2",lang:"en",illustration_id:illustration,artist:"untrusted stored artist",art:artUrl(id,"art").replace(".jpg",".webp"),normal:artUrl(id,"normal"),finish:"foil"};
    const source=runtime.reviewedCommanderIllustration(card,print);
    assert.equal(source.sourcePrintId,id);
    assert.equal(source.source,print.art);
    assert.equal(source.artist,artist);
    assert.equal(source.rights,"© Wizards of the Coast LLC");
    assert.equal(runtime.exactDeckCardPreview(card,print).source,print.normal);
    assert.equal(print.finish,"foil");
    assert.equal(runtime.reviewedCommanderIllustration(card,{...print,illustration_id:"3bf559f0-8cfa-48a1-973c-7a8f3c67d4b0"}),null);
    assert.equal(runtime.reviewedCommanderIllustration(card,{...print,art:artUrl(id,"art_crop","back")}),null);
  }
});
