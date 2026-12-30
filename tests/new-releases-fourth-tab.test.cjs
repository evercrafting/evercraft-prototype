const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const chunk=(from,to)=>{const a=source.indexOf('function '+from+'('),b=source.indexOf('function '+to+'(',a);assert(a>=0&&b>a);return source.slice(a,b)};
const date=v=>Date.parse(v);
const ctx={G:{sets:{tqa:{name:'Tide'},tqc:{name:'Tide Commander',parent_set_code:'tqa'},pro:{name:'Promo'}}},releaseDay:date,
 releaseTimeline:key=>(a,b)=>date(key(a))-date(key(b)),fo:{previews:'Upcoming Sets',revealed:'Recently Revealed',precons:'Commander Precons',sl:'Secret Lair'}};
vm.createContext(ctx);
vm.runInContext(chunk('magicPreviewPresentationGroups','magicPreviewBalanced')+chunk('magicCardsForExpansion','magicPreviewGallery')+chunk('magicReleaseTab','magicPreviewRoute'),ctx);
test('four peer categories retain old full gallery URL',()=>{
 assert.equal(ctx.magicReleaseTab('previews',{}),'previews');
 assert.equal(ctx.magicReleaseTab('previews',{all:'1'}),'revealed');
 assert.equal(ctx.magicReleaseTab('previews',{all:'1',release:'expansion:tqa'}),'previews');
 assert.equal(ctx.magicReleaseTab('revealed',{}),'revealed');
 assert.equal(ctx.magicReleaseTab('precons',{}),'precons');
});
test('selected set uses actual family membership and keeps reveal ordering, not promo groups',()=>{
 const cards=[{set:'pro',n:'Promo',released:'2027-03-01'},
 {set:'tqc',n:'Companion',released:'2027-03-01',pv:{previewed_at:'2026-12-22'}},
 {set:'tqa',n:'Base',released:'2027-03-01',pv:{previewed_at:'2026-12-20'}}];
 const result=ctx.magicCardsForExpansion(cards,{set:{code:'tqa'}});
 assert.deepEqual(Array.from(result,c=>c.n),['Companion','Base']);
 assert.deepEqual(Array.from(ctx.magicCardsForExpansion(cards,{set:{code:'none'}})),[]);
});
test('flat gallery does not render per-set rails or banners',()=>{
 const html=chunk('magicPreviewGallery','magicProductGroups');
 assert.match(html,/data-release-group="previews"/);
 assert.doesNotMatch(html.slice(0,html.indexOf('I["magic-preview-set"]')),/magicPreviewSetTabs|magicPreviewSetBanner|data-magic-feed-group/);
});
