const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {runInNewContext}=require('node:vm');
const {join}=require('node:path');

const source=readFileSync(join(__dirname,'../sw.js'),'utf8');
const shellVersion=source.match(/^var V='([^']+)';/m)?.[1];
assert(shellVersion,'versioned shell identifier');
const checks={
  888:'0c14ca84bd3adf252c565d24262deaa3188f118d35f4bdda9df0fe666126fb92',
  1290:'57a708f1b26629414d96f1777e61659b8aa9d543fc9222c5a55ff28a7b3108fc',
  1674:'492a31e04d4f23f770b0be1334b979da4135ba25371b442180900e31d4254df3'
};
test('only the compact Explore variant is precached; all three reflect the approved export',()=>{
  const assets=runInNewContext(source+'\nArray.from(SHELL)',{self:{addEventListener(){}}});
  assert.deepEqual(Array.from(assets.filter(x=>x.includes('/uncharted-seas-'))),['img/primary-3x2/uncharted-seas-888.webp']);
  for(const [width,digest] of Object.entries(checks)){
    const name=join(__dirname,'../img/primary-3x2/uncharted-seas-'+width+'.webp');
    assert.equal(createHash('sha256').update(readFileSync(name)).digest('hex'),digest);
  }
});

test('a newly installed Explore never uses larger stale launch-art or persistent-art bytes',async()=>{
  for(const scope of ['https://example.test/','https://example.test/evercraft-prototype/']){
    const handlers=new Map(), cachesRead=[], stores=new Map();
    let requests=0;
    const ctx={
      self:{registration:{scope},addEventListener:(n,h)=>handlers.set(n,h)},
      location:new URL(scope),URL,Request,Response,AbortSignal,
      caches:{async open(name){
        cachesRead.push(name);
        if(!stores.has(name))stores.set(name,new Map());
        const map=stores.get(name);
        return {
          async match(request){return map.get(request.url)?.clone()||
            (name!==shellVersion?new Response('stale prior artwork'):undefined);},
          async put(request,response){map.set(request.url,response);}
        };
      }},
      async fetch(req,opts){requests++;assert.equal(opts.cache,'reload');return new Response('approved artwork',{headers:{'cache-control':'public, max-age=600'}});}
    };
    runInNewContext(source,ctx);
    async function request(w,name="voyager"){
      let body;const pending=[];
      handlers.get('fetch')({
        request:new Request(scope+'img/primary-3x2/'+name+'-'+w+'.webp'),
        respondWith:r=>body=r,waitUntil:p=>pending.push(p)
      });
      await Promise.all(pending);
      return (await body).text();
    }
    assert.equal(await request(1290),'approved artwork');
    assert.equal(await request(1290),'approved artwork');
    assert.equal(await request(1674),'approved artwork');
    assert.equal(await request(1290,'uncharted-seas'),'approved artwork');
    assert.equal(await request(1290,'ancient-multiverse-gateway'),'approved artwork');
    assert.equal(await request(1290,'ancient-multiverse-gateway'),'approved artwork');
    assert.equal(requests,4);
    assert(cachesRead.every(name=>name===shellVersion));
  }
});

test('New Releases restores each exact pre-Explore Voyager rendition',()=>{
 const originals={888:'425f4b23f480d48786884f9fe3d24bfa845d31b06cffcbd000a51aaaf8f0a255',1290:'58bc2a70ccf03b3a66481460a5121ebc67616650d9f42b08fb1c9cb2b770943a',1674:'ebebb7618e831b457476c66837d5406ba3d3818de33411535bc4ebd55867e91e'};
 for(const [w,d] of Object.entries(originals))assert.equal(createHash('sha256').update(readFileSync(join(__dirname,'../img/primary-3x2/voyager-'+w+'.webp'))).digest('hex'),d);
});

test('Commander Discovery gateway uses three responsive renditions and only one compact shell preload',()=>{
 const assets=runInNewContext(source+'\nArray.from(SHELL)',{self:{addEventListener(){}}});
 assert.deepEqual(Array.from(assets.filter(x=>x.includes('/ancient-multiverse-gateway-'))),['img/primary-3x2/ancient-multiverse-gateway-888.webp']);
 const digests={888:'c2402d87980bce647b12bedc99aa32653633fed02b17e36535452d57c8c6504a',1290:'b80ee2b79377e761909fa59befbb4d8f141bff908c1607075f56e4262902c67e',1674:'168fdda59182f9c8b608b51099263dc9e8832f5103d4086de87e34f96874fe06'};
 for(const [width,digest] of Object.entries(digests)){
  const bytes=readFileSync(join(__dirname,'../img/primary-3x2/ancient-multiverse-gateway-'+width+'.webp'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digest);
  assert(bytes.length<340000,'responsive gateway rendition must remain compact');
 }
 const app=readFileSync(join(__dirname,'../app.js'),'utf8');
 assert.match(app,/cards:"forgotten-realm",commanders:"ancient-multiverse-gateway"/);
 assert.match(app,/explore-art" src="img\/primary-3x2\/uncharted-seas-888\.webp"/);
 const launch=readFileSync(join(__dirname,'../index.html'),'utf8');
 assert.match(launch,/cards:"forgotten-realm",commanders:"ancient-multiverse-gateway",new:"voyager"/);
 assert.doesNotMatch(launch,/commanders:"uncharted-seas"/);
});
