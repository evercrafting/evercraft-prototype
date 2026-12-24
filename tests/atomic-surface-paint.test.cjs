const assert=require('node:assert/strict'),{test}=require('node:test'),vm=require('node:vm');
const app=require('node:fs').readFileSync('app.js','utf8');
const source=app.slice(app.indexOf('const surfaceArt=new Map();'),app.indexOf('function primaryArtwork('));
function fixture(){
 const images=[],timers=new Map(),calls=[],location={hash:'#/home'},M={base:'profile'};
 let timer=0;
 class Image {
  constructor(){this.attrs=new Map();this.naturalWidth=0;this.isConnected=false;images.push(this)}
  set src(v){this.attrs.set('src',v)} get src(){return this.attrs.get('src')}
  set crossOrigin(v){this.attrs.set('crossorigin',v)}
  getAttribute(k){return this.attrs.get(k)??null}
  setAttribute(k,v){this.attrs.set(k,v)} removeAttribute(k){this.attrs.delete(k)}
  hasAttribute(k){return this.attrs.has(k)}
  get attributes(){return [...this.attrs].map(([name,value])=>({name,value}))}
  decode(){return new Promise(r=>this.decoded=r)}
  loaded(){this.naturalWidth=888;this.onload()}
 }
 const ctx={Image,performance:{now:()=>0},setTimeout:fn=>{timers.set(++timer,fn);return timer},clearTimeout:id=>timers.delete(id),
  location,M,innerWidth:390,devicePixelRatio:2,primaryBanners:{home:'home',cards:'cards',decks:'decks'},primaryBannerPath:(r,w)=>r+'-'+w,
  illustratedDestination:r=>r.base,pendingExplorePaint:null,navigator:{},document:{},Bt:{contains:()=>true},
  h:{decks:{}},deckLibraryRows:()=>({decks:[]}),homeOwnedDeck:()=>true,Gn:()=>calls.push(location.hash),markLocalShell(){},refreshInboxBell(){}};
 const f=vm.runInNewContext(source+';({stageSurfaceArt,deferPrimaryRoutePaint,adoptSurfaceArt,surfaceArt})',ctx);
 return {f,images,calls,location,M,timers,Image};
}
test('a cached/fetched image is not ready until its actual decode finishes; mounting does not reset source',async()=>{
 const x=fixture(),entry=x.f.stageSurfaceArt('banner:home','approved.webp',{cors:true});
 assert.equal(entry.image.getAttribute('crossorigin'),'anonymous');
 entry.image.loaded();assert.equal(entry.state,'pending');
 entry.image.decoded();await entry.ready;assert.equal(entry.state,'ready');
 const target=new x.Image();target.src='fallback.webp';target.setAttribute('srcset','another.webp 2x');
 target.setAttribute('class','primary-artwork-image');let mounted;
 target.replaceWith=node=>mounted=node;
 assert.equal(x.f.adoptSurfaceArt(target,entry),true);
 assert.equal(mounted,entry.image);assert.equal(mounted.src,'approved.webp');assert.equal(mounted.getAttribute('srcset'),null);
});
test('route commit waits for decode, and a superseded route cannot commit after its late response',async()=>{
 const x=fixture();
 assert.equal(x.f.deferPrimaryRoutePaint({base:'cards'},true),true);
 const first=x.images[0];first.loaded();
 x.location.hash='#/decks';
 assert.equal(x.f.deferPrimaryRoutePaint({base:'decks'},true),true);
 first.decoded();await new Promise(r=>setImmediate(r));assert.deepEqual(x.calls,[]);
 const last=x.images[1];last.loaded();last.decoded();await new Promise(r=>setImmediate(r));assert.deepEqual(x.calls,['#/decks']);
});
test('a genuinely failed local illustration stays neutral for that visit rather than flashing in late',async()=>{
 const x=fixture(),entry=x.f.stageSurfaceArt('banner:home','missing.webp');
 entry.image.onerror();await entry.ready;assert.equal(entry.state,'failed');
 const target=new x.Image();target.dataset={};target.src='missing.webp';target.setAttribute('srcset','missing-large.webp 2x');
 assert.equal(x.f.adoptSurfaceArt(target,entry),false);
 assert.equal(target.src,undefined);assert.equal(target.getAttribute('srcset'),null);assert.equal(target.dataset.surfaceArtworkUnavailable,'1');
});
