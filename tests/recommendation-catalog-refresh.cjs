const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const {gzipSync}=require("node:zlib");

const source=fs.readFileSync("app.js","utf8");
const start=source.indexOf("let recommendationCatalogRequest");
const end=source.indexOf("function lr()",start);
assert(start>=0&&end>start);

test("manual analysis can switch a warm recommendation catalog to a newer revision",async()=>{
  const first="20261206120000";
  const next="20261207120000";
  const newer="20261208120000";
  let published=first,offline=false,brokenShard=false;
  const requests=[];
  const bodyFor=revision=>gzipSync(JSON.stringify(Array.from({length:3400},(_,i)=>({name:revision+"-"+i}))));
  const bodies=new Map([first,next,newer].map(revision=>[revision,bodyFor(revision)]));
  const context=vm.createContext({
    AbortController,Response,DecompressionStream,clearTimeout,setTimeout,or:name=>name,
    fetch:async url=>{
      requests.push(url);
      if(offline)return new Response(null,{status:503});
      if(url.endsWith("catalog.json"))return Response.json({schema:1,revision:published});
      const revision=url.split("/").at(-2);
      if(brokenShard&&url.endsWith("upgrade-catalog-0.bin"))return new Response(null,{status:503});
      return new Response(bodies.get(revision));
    }
  });
  vm.runInContext(source.slice(start,end),context);

  await context.loadRecommendationCatalog({refresh:true});
  const original=context.EvercraftRecommendationCatalog;
  assert.equal(original[0].name,first+"-0");
  assert.equal(requests.length,7);

  published=next;
  await context.loadRecommendationCatalog();
  assert.equal(context.EvercraftRecommendationCatalog,original);
  assert.equal(requests.length,7,"opening recommendations leaves the warm catalog alone");

  await context.loadRecommendationCatalog({refresh:true});
  const refreshed=context.EvercraftRecommendationCatalog;
  assert.equal(refreshed[0].name,next+"-0");
  assert.equal(requests.length,14);

  await context.loadRecommendationCatalog({refresh:true});
  assert.equal(requests.length,15,"an unchanged revision only requires a manifest check");
  assert.equal(context.EvercraftRecommendationCatalog,refreshed);

  offline=true;
  await context.loadRecommendationCatalog({refresh:true});
  assert.equal(context.EvercraftRecommendationCatalog,refreshed);
  assert.equal(requests.length,16);

  offline=false;
  published=newer;
  brokenShard=true;
  await context.loadRecommendationCatalog({refresh:true});
  assert.equal(context.EvercraftRecommendationCatalog,refreshed,"a partial catalog cannot replace good data");

  brokenShard=false;
  await context.loadRecommendationCatalog({refresh:true});
  assert.equal(context.EvercraftRecommendationCatalog[0].name,newer+"-0");
});
