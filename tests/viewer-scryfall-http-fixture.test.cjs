const assert=require("node:assert/strict");
const {test}=require("node:test");
const {serveViewerScryfallFixture}=require("./support/viewer-scryfall-http-fixture.cjs");

test("viewer fixture serves the existing catalog via real loopback HTTP and explicit CORS",async()=>{
  const fixture=await serveViewerScryfallFixture();
  try{
    const origin="http://127.0.0.1:42001";
    const collection=fixture.origin+"/cards/collection";
    const preflight=await fetch(collection,{method:"OPTIONS",headers:{origin,"access-control-request-method":"POST","access-control-request-headers":"content-type, cache-control"}});
    assert.equal(preflight.status,204);
    assert.equal(preflight.headers.get("access-control-allow-origin"),"*");
    assert.match(preflight.headers.get("access-control-allow-methods"),/POST/);
    assert.equal(preflight.headers.get("access-control-allow-headers"),"content-type, cache-control");
    const response=await fetch(collection,{method:"POST",headers:{origin,"content-type":"application/json"},body:"{}"});
    assert.equal(response.status,200);
    assert.equal(response.headers.get("access-control-allow-origin"),"*");
    assert.deepEqual(await response.json(),{object:"list",data:[],not_found:[]});
    const oid="0dd894cb-1968-471c-af08-ea7ec5ce8428";
    const search=await fetch(fixture.origin+"/cards/search?q="+encodeURIComponent("oracleid:"+oid+" game:paper"));
    const catalog=await search.json();
    assert.equal(search.status,200);assert.equal(catalog.has_more,false);
    assert.deepEqual(catalog.data.map(row=>[row.oracle_id,row.set,row.name]),[[oid,"cmm","Sol Ring"],[oid,"sld","Sol Ring"]]);
    assert.ok(catalog.data.every(row=>row.image_uris.large.startsWith("https://cards.scryfall.io/")));
    const noble=await fetch(fixture.origin+"/cards/search?q=The+Noble+Serpent");
    assert.equal((await noble.json()).data[0].name,"The Noble Serpent");
    const missing=await fetch(fixture.origin+"/cards/search?q=missing");
    assert.equal(missing.status,404);
    assert.equal((await missing.json()).code,"not_found");
    assert.deepEqual(fixture.snapshot(),{activity:10,active:0});
  }finally{await fixture.close()}
});
