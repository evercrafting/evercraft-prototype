const assert=require("node:assert/strict");
const test=require("node:test");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const {createHash,webcrypto}=require("node:crypto");
const code=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const block=code.slice(code.indexOf("const commanderArtworkPublished="),code.indexOf("function exactDeckCardPreview("));
const oracle="0dd894cb-1968-471c-af08-ea7ec5ce8428",first="bbd9aba4-6db6-417b-8515-5617f0acdc9b",second="909e62fa-4585-495e-812b-5df56af24610";
const front1="3bf559f0-8cfa-48a1-973c-7a8f3c67d4b0",front2="0ab0e2d1-7027-4161-be35-8cfb7565c860";
const alias="44d7906e-8a89-4644-acb5-46fbe97ab39f",held="19cd0c16-ade9-4d13-be15-678d24ee45c0",slug="ghoulcaller-gisa";
const url=id=>"https://cards.scryfall.io/art_crop/front/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const key=illustration=>oracle+":front:"+illustration;
const sha256="0".repeat(64);
const row=(id,illustrationId,artist)=>({sourcePrintId:id,printing:id===first?"c14/23":"fdc/6",oracleId:oracle,face:"front",illustrationId,artist,credit:"Art by "+artist,copyright:"© Wizards of the Coast LLC",sourceUrl:url(id),sha256,clean:true,commanderSlug:slug});
const rows=[row(first,front1,"Karla Ortiz"),row(second,front2,"Miguel Mercado")];
const rawRegistry={schemaVersion:1,reviewedAssets:rows,heldSetCodes:["mar"],heldExamples:[{printingId:held}]};
const descriptor=r=>({oracleId:r.oracleId,face:r.face,illustrationId:r.illustrationId,url:r.sourceUrl,artist:r.artist,credit:r.credit,sha256:r.sha256});
const assets=Object.fromEntries(rows.map(r=>[key(r.illustrationId),descriptor(r)]));
function data({date="2026-12-18T20:00:00Z",kind="verified-exact-print-audit",printings={},coverage={}}={}){
  return {schema:1,source:{kind,updatedAt:date},assets:structuredClone(assets),
    printings:{[first]:key(front1),[second]:key(front2),...printings},
    unavailable:{[held]:"held"},
    coverage:{eligiblePrintings:3+Object.keys(printings).length,uniqueIllustrations:2,approvedExact:2,approvedIdentical:Object.keys(printings).length,held:1,missing:0,unreviewed:0,...coverage}};
}
const baseline=data();
const now=Date.parse("2026-12-19T01:00:00Z");
function runtime(globals={}){
  const ctx=vm.createContext({TextDecoder,Response,AbortController,setTimeout,clearTimeout,crypto:webcrypto,btoa,We:url,...globals});
  return vm.runInContext(block+`
    const read=raw=>JSON.parse(raw);
    const rights=validateCommanderArtworkRegistry(read(${JSON.stringify(JSON.stringify(rawRegistry))}));
    commanderArtworkRegistry=rights;
    const baseline=validateCommanderArtworkCatalog(read(${JSON.stringify(JSON.stringify(baseline))}),rights,{bundled:true,now:${now}});
    ({ rights,baseline,
      validate(raw,prior=baseline) {return validateCommanderArtworkCatalog(read(raw),rights,{previous:prior,now:${now}})},
      verifyRights(raw) {return validateCommanderArtworkRegistry(read(raw))},
      select(cat,card,printing){commanderArtworkCatalog=cat;return reviewedCommanderIllustration(card,printing)},
      boundedRead:commanderArtworkBoundedRead, fetchData:fetchCommanderArtworkData,
      fetchPackage:fetchCommanderArtworkPackage,
      published:commanderArtworkPublished,authorityBase:commanderArtworkAuthorityBase})
  `,ctx);
}
test("the protected publishing path may extend exact identities for already approved fronts",()=>{
  const r=runtime(),newer=data({kind:"scryfall-default-cards",date:"2026-12-18T22:00:00Z",printings:{[alias]:key(front1)}});
  assert(r.rights&&r.baseline);
  const approved=r.validate(JSON.stringify(newer));
  assert(approved);
  const sameDayBulk={...newer,source:{kind:"scryfall-default-cards",updatedAt:"2026-12-18T19:30:00Z"}};
  assert(r.validate(JSON.stringify(sameDayBulk)),"the first genuine bulk feed may be from before the scoped package audit");
  assert.equal(r.validate(JSON.stringify(sameDayBulk),approved),null,"older bulk feeds cannot displace a verified newer bulk feed");
  assert.equal(r.select(approved,{s:slug,oid:oracle},{id:alias,art:url(alias)}).source,url(first));
  assert.equal(r.select(approved,{s:slug},{id:alias,art:url(alias)}).artist,"Karla Ortiz");
  assert.equal(r.select(approved,{s:"other-commander",oid:oracle},{id:alias}),null);
  assert.equal(r.select(approved,{s:slug,oid:oracle,sid:alias,set:"CMM"},{id:alias,set:"MOC"}),null);
  assert.equal(r.select(approved,{s:slug,oid:oracle},{id:alias,set:"MAR"}),null);
  assert.equal(r.select(approved,{s:slug,oid:oracle},{id:first,set:"MAR"}),null);
  assert.equal(r.select(approved,{s:slug,oid:oracle},{id:first,set:"c14"}).source,url(first));
  assert.equal(r.select(approved,{s:slug,oid:"1dd894cb-1968-471c-af08-ea7ec5ce8428"},{id:alias}),null);
  assert.equal(r.select(approved,{s:slug,oid:oracle},{id:alias,illustration_id:front2}),null);
  assert.equal(r.select(approved,{s:slug,oid:oracle},{id:alias,face:"back"}),null);
  assert.equal(r.select(approved,{s:slug,oid:oracle},{id:alias,art:url(second)}),null);
  assert.equal(r.select(approved,{s:slug,oid:oracle},{id:held,illustration_id:front1}),null);
  assert.equal(r.select(r.baseline,{s:slug,oid:oracle},{id:alias}),null);
  assert.equal(r.select(approved,{s:slug,oid:oracle,sid:28},null),null);
});
test("partial, old, or conflicting input cannot replace last verified approved artwork",()=>{
  const r=runtime(),input=data({kind:"scryfall-default-cards",date:"2026-12-18T22:00:00Z",printings:{[alias]:key(front1)}});
  const checked=r.validate(JSON.stringify(input));
  const invalid=[
    x=>delete x.assets[key(front2)],
    x=>delete x.printings[first],
    x=>x.assets[key(front1)].face="back",
    x=>x.assets[key(front1)].artist="spoof",
    x=>x.assets[key(front1)].sha256="f".repeat(64),
    x=>x.assets[key(front1)].url=url(second),
    x=>x.assets[key(front1)].credit="spoof",
    x=>x.printings[first]=key(front2),
    x=>x.printings[held]=key(front1),
    x=>x.printings[alias]=key(front2),
    x=>x.source.updatedAt="2026-12-18T19:00:00Z",
    x=>x.source.updatedAt="2027-01-01T00:00:00Z",
    x=>x.source.kind="verified-exact-print-audit",
    x=>x.coverage.eligiblePrintings++
  ];
  for(const mutate of invalid){
    const value=structuredClone(input);mutate(value);
    assert.equal(r.validate(JSON.stringify(value),checked),null,String(mutate));
    assert.equal(r.select(checked,{s:slug,oid:oracle},{id:alias}).source,url(first));
  }
  for(const modify of [x=>x.sourceUrl="https://example.com/image.webp",x=>x.sourceUrl=url(second),x=>x.clean=false,x=>delete x.commanderSlug]){
    const corrupt=structuredClone(rawRegistry);modify(corrupt.reviewedAssets[0]);
    assert.equal(r.verifyRights(JSON.stringify(corrupt)),null);
  }
});
test("the bounded registry accepts the measured complete-catalog envelope and rejects overflow",()=>{
  const r=runtime();
  const uid=n=>n.toString(16).padStart(8,"0")+"-0000-4000-8000-"+n.toString(16).padStart(12,"0");
  const expanded={schemaVersion:1,heldSetCodes:[],heldExamples:[],
    reviewedAssets:Array.from({length:16000},(_,index)=>{
      const id=uid(index+100),illustrationId=uid(index+10100);
      return {sourcePrintId:id,printing:"tst/"+(index+1),oracleId:oracle,face:"front",
        illustrationId,artist:"Verified Artist",credit:"Art by Verified Artist",
        copyright:"© Wizards of the Coast LLC",
        sourceUrl:"https://cards.scryfall.io/art/front/"+id[0]+"/"+id[1]+"/"+id+".webp",
        sha256,clean:true,commanderSlug:slug};
    })};
  assert(r.verifyRights(JSON.stringify(expanded)));
  expanded.reviewedAssets.push({...expanded.reviewedAssets[0],sourcePrintId:uid(20101),
    illustrationId:uid(30101),sourceUrl:"https://cards.scryfall.io/art/front/0/0/"+uid(20101)+".webp"});
  assert.equal(r.verifyRights(JSON.stringify(expanded)),null);
});
test("the production reader rejects oversized responses and off-path redirects",async()=>{
  const calls=[];
  const r=runtime({fetch:(url,options)=>{
    calls.push([url,options]);
    const response=new Response("{}");
    Object.defineProperty(response,"url",{value:"https://example.invalid/same-name.json"});
    return Promise.resolve(response);
  }});
  await assert.rejects(r.fetchData(r.published,true),/Unexpected commander artwork catalog origin/);
  assert.equal(calls[0][1].credentials,"omit");
  assert.equal(calls[0][1].redirect,"error");
  assert.equal(calls[0][1].mode,"cors");
  const aboveOldLimit=" ".repeat(2*1024*1024)+"{}";
  assert.equal(JSON.stringify(await r.boundedRead(new Response(aboveOldLimit))),"{}");
  await assert.rejects(r.boundedRead(new Response("x",{headers:{"Content-Length":6291457,"Content-Encoding":"gzip"}})),/unavailable/);
  await assert.rejects(r.boundedRead(new Response("x",{headers:{"Content-Length":25165825}})),/unavailable/);
  await assert.rejects(r.boundedRead(new Response("x".repeat(25165825))),/too large/);
});
test("the bounded reader independently verifies canonical response bytes",async()=>{
  const r=runtime(),bytes=Buffer.from('{"verified":true,"artist":"Volkan Baǵa"}');
  const digest=createHash("sha256").update(bytes).digest("base64");
  assert.equal(JSON.stringify(await r.boundedRead(new Response(bytes),digest)),JSON.stringify({verified:true,artist:"Volkan Baǵa"}));
  await assert.rejects(r.boundedRead(new Response(bytes),"A".repeat(44)),/integrity mismatch/);
});
test("cold shell-pinned artwork data gets a bounded window beyond observed Pages latency",async()=>{
  const waits=[],calls=[];
  const r=runtime({
    setTimeout:(fn,ms)=>{waits.push(ms);return waits.length},
    clearTimeout:()=>{},
    fetch:(url,options)=>{
      calls.push([url,options]);
      const response=new Response("{}");
      Object.defineProperty(response,"url",{value:url});
      return Promise.resolve(response);
    }
  });
  await r.fetchData("data/commander-artwork.json",false);
  await r.fetchData(r.published,true);
  assert.deepEqual(waits,[30000,15000]);
  assert(calls.every(([,options])=>options.signal instanceof AbortSignal));
  assert(calls.every(([,options])=>!("integrity" in options)),"browser Fetch SRI is not the integrity authority");
});
test("an older fail-closed worker can recover only the immutable digest-pinned package",async()=>{
  const body=Buffer.from('{"verified":true,"artist":"Volkan Baǵa"}');
  const digest=createHash("sha256").update(body).digest("base64"),calls=[];
  const authority="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/40d1ad44f542ef1293b656727b9b6c3e7612e215/data/commander-artwork.json";
  const r=runtime({fetch:(url,options)=>{
    calls.push([url,options]);
    if(url.startsWith("data/"))return Promise.reject(new TypeError("retained worker rejected unknown shell pin"));
    const response=new Response(body);
    Object.defineProperty(response,"url",{value:url});
    return Promise.resolve(response);
  }});
  assert.equal(JSON.stringify(await r.fetchPackage("data/commander-artwork.json?v=new",authority,digest)),
    JSON.stringify({verified:true,artist:"Volkan Baǵa"}));
  assert.equal(calls.length,2);
  assert.equal(calls[0][1].credentials,"same-origin");
  assert.equal(calls[1][1].credentials,"omit");
  assert.equal(calls[1][1].mode,"cors");
  assert.equal(calls[1][1].cache,"no-store");
  assert.equal(calls[1][1].redirect,"error");
  assert(calls.every(([,options])=>!("integrity" in options)));

  const redirected=runtime({fetch:url=>{
    if(url.startsWith("data/"))return Promise.reject(new TypeError("old worker"));
    const response=new Response(body);
    Object.defineProperty(response,"url",{value:"https://example.invalid/catalog.json"});
    return Promise.resolve(response);
  }});
  await assert.rejects(redirected.fetchPackage("data/commander-artwork.json?v=new",authority,digest),
    /Unexpected commander artwork catalog origin/);

  const tampered=runtime({fetch:url=>{
    if(url.startsWith("data/"))return Promise.reject(new TypeError("old worker"));
    const response=new Response('{"verified":false}');
    Object.defineProperty(response,"url",{value:url});
    return Promise.resolve(response);
  }});
  await assert.rejects(tampered.fetchPackage("data/commander-artwork.json?v=new",authority,digest),
    /integrity mismatch/);
  assert.equal(r.authorityBase,"https://raw.githubusercontent.com/evercrafting/evercraft-prototype/45876ad03dd5a7b986efa446aa756536f573e05e/data/");
  for(const name of ["commander-artwork-rights","commander-artwork"]){
    const bytes=fs.readFileSync(path.join(__dirname,"..","data",name+".json"));
    const hex=createHash("sha256").update(bytes).digest("hex"),sri=createHash("sha256").update(bytes).digest("base64");
    assert.ok(code.includes(`data/${name}.json?v=commander-art-v1-${hex.slice(0,24)}`),"local bootstrap URL must pin current package bytes");
    assert.ok(code.includes(`"${sri}"`),"local and immutable fallback must verify the same exact bytes");
  }
});

test("a corrected pinned package cannot resurrect earlier framed artwork from the persistent catalog",()=>{
  const rawRights=JSON.parse(fs.readFileSync(path.join(__dirname,"../data/commander-artwork-rights.json"),"utf8"));
  const rawCatalog=JSON.parse(fs.readFileSync(path.join(__dirname,"../data/commander-artwork.json"),"utf8"));
  const ctx=vm.createContext({TextDecoder,Response,AbortController,setTimeout,clearTimeout,crypto:webcrypto,btoa,We:url});
  const verify=vm.runInContext(block+`
    (rightsJson,catalogJson,staleJson)=>{
      const registry=validateCommanderArtworkRegistry(JSON.parse(rightsJson));
      const approved=validateCommanderArtworkCatalog(JSON.parse(catalogJson),registry,{bundled:true,now:Date.parse("2026-12-21T00:00:00Z")});
      const stale=validateCommanderArtworkCatalog(JSON.parse(staleJson),registry,{previous:approved,now:Date.parse("2026-12-21T00:00:00Z")});
      return !!approved&&stale===null;
    }
  `,ctx);
  for(const correction of rawRights.visualRejectedAssets){
    const stale=structuredClone(rawCatalog);
    const k=correction.asset.oracleId+":front:"+correction.asset.illustrationId;
    stale.assets[k]=correction.asset;
    stale.printings[correction.sourcePrintId]=k;
    stale.coverage.approvedExact++;stale.coverage.unreviewed--;
    assert(verify(JSON.stringify(rawRights),JSON.stringify(rawCatalog),JSON.stringify(stale)),correction.printing);
  }
});

test("exact visual binding correction rejects stale color alias while preserving the source",()=>{
  const correction={printingId:alias,printing:"dft/427",assetKey:key(front1),sourcePrintId:first,
    sourceSha256:sha256,selectedArtSha256:"8".repeat(64),selectedArtUrl:url(alias),reason:"firstplacefoil-color-treatment"};
  const ctx=vm.createContext({TextDecoder,Response,AbortController,setTimeout,clearTimeout,crypto:webcrypto,btoa,We:url});
  const verify=vm.runInContext(block+`
    (rightsJson,catalogJson,staleJson,cardJson,selectedJson)=>{
      const registry=validateCommanderArtworkRegistry(JSON.parse(rightsJson));
      if(!registry)return null;
      commanderArtworkRegistry=registry;
      const catalog=validateCommanderArtworkCatalog(JSON.parse(catalogJson),registry,{bundled:true,now:Date.parse("2026-12-21T00:00:00Z")});
      if(!catalog)return null;
      const stale=validateCommanderArtworkCatalog(JSON.parse(staleJson),registry,{previous:catalog,now:Date.parse("2026-12-21T00:00:00Z")});
      const card=JSON.parse(cardJson),selected=JSON.parse(selectedJson);
      // Simulate a stale in-memory catalog as well as the actual persistence validator.
      commanderArtworkCatalog={...catalog,printings:new Map(catalog.printings)};
      commanderArtworkCatalog.printings.set(selected.id,JSON.parse(staleJson).printings[selected.id]);
      return stale===null&&reviewedCommanderIllustration(card,selected)===null&&
        reviewedCommanderIllustration(card,{id:registry.assets.get(JSON.parse(staleJson).printings[selected.id]).sourcePrintId})!==null;
    }
  `,ctx);
  const rights={...structuredClone(rawRegistry),visualRejectedBindings:[correction]};
  const fresh=data({coverage:{eligiblePrintings:4,unreviewed:1}});
  const stale=data({printings:{[alias]:key(front1)}});
  const run=policy=>verify(JSON.stringify(policy),JSON.stringify(fresh),JSON.stringify(stale),
    JSON.stringify({s:slug,oid:oracle}),JSON.stringify({id:alias}));
  assert.equal(run(rights),true);
  for(const mutate of [
    r=>r.sourceSha256="9".repeat(64),r=>r.selectedArtSha256=r.sourceSha256,r=>r.sourcePrintId=second,
    r=>r.assetKey=key(front2),r=>r.printingId=first,r=>r.selectedArtUrl=url(second),
    r=>delete r.reason,r=>r.reason="blanket"
  ]){
    const bad=structuredClone(rights);mutate(bad.visualRejectedBindings[0]);assert.equal(run(bad),null);
  }
  assert.equal(run({...rights,visualRejectedBindings:[correction,correction]}),null);
});
