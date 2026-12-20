const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const {prints:doom,date}=JSON.parse(readFileSync('tests/fixtures/doomsdrop-exact-printing-feed.json','utf8'));
const app=readFileSync('app.js','utf8');
const src=app.slice(app.indexOf('function newPrintingOrder('),app.indexOf('function Kd(){'))+
          app.slice(app.indexOf('function validSharedReleaseFeed('),app.indexOf('let releaseRefreshRequest;'));
const clone=x=>JSON.parse(JSON.stringify(x));
const exactArtworkPrinting=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const oldest='2026-11-02', outside='2026-11-01';
const mock=(prints,decks={},bundle={prints:[],previews:[],sl:[],precons:[]})=>{
 const releaseDay=s=>Date.parse(s), releaseDayMs=86400000;
 const catalog=new Map(prints.map(row=>[row[1],{oid:row[1],s:row[1],n:row[0],set:'old',cn:'1'}]));
 return vm.runInNewContext(src+';({Qr,validSharedReleaseFeed,mergedReleaseFeed,coversRetainedPrintings})',{
  G:{prints:[...bundle.prints,...prints],sl:[]},h:{decks},ee:k=>catalog.get(k),pl:()=>false,nt:x=>x,exactArtworkPrinting,
  releaseWindows:{printings:45},releaseDay,releaseDayMs,recentlyReleased:(x,n)=>{const age=releaseDay(date)-releaseDay(x);return age>=0&&age<n*releaseDayMs;},
  bundledReleaseFeed:bundle, sharedReleaseFeed:{prints,previews:[]}, combineOfficialProducts:()=>[]
 });
};
const altered=(r,fields)=>Object.assign(r.slice(),fields);
const deck=(id,rows,pr)=>({id,kind:'personal',cmd:[],cards:Object.fromEntries(rows.map(x=>[x[1],1])),pr});
test('all 17 official printings show for a guest, no deck schema needed, with exact collector and finish',()=>{
 const ui=mock(doom);
 const rows=ui.Qr();
 assert.equal(rows.length,17);
 assert.deepEqual(clone(rows.map(x=>x.sid).sort()),doom.map(x=>x[8]).sort());
 assert.equal(ui.Qr({forDecks:true}).length,0);
 assert(rows.every(x=>x.finishes.includes('foil')&&x.finishes.includes('nonfoil')));
});
test('global newest first, supported date boundary, exact language and collector, no art collapse',()=>{
 const same=altered(doom[0],{8:'194ca9a5-9831-4026-8550-7b8806bfcd91',10:'ja'});
 const old=altered(doom[1],{4:oldest});
 const expired=altered(doom[2],{4:outside});
 const future=altered(doom[3],{4:'2026-12-17'});
 const rows=mock([old,same,expired,future,doom[0],doom[0]]).Qr();
 assert.equal(rows.length,3);assert.equal(rows.at(-1).released,oldest);
 assert.deepEqual(clone(rows.slice(0,2).map(x=>x.lang).sort()),['en','ja']);
});
test('opt-in matches a saved deck and never suggests replacing its currently selected exact edition',()=>{
 const first=doom[0];const current={[first[1]]:{sid:first[8],set:first[2],cn:first[3],lang:'en'}};
 const ui=mock(doom,{a:deck('a',[first],current),b:deck('b',[first],{}),c:deck('c',[first],{})});
 assert.equal(ui.Qr().length,17);
 const rows=ui.Qr({forDecks:true});
 assert.equal(rows.length,1);
 assert.deepEqual(clone([...rows[0].targets.keys()]),['b','c']);
});
test('shared reader keeps exact IDs distinct and refuses to replace a feed with an in-window omission',()=>{
 const alt=altered(doom[0],{8:'194ca9a5-9831-4026-8550-7b8806bfcd91',10:'ja'});
 const ui=mock([doom[0],alt]);
 assert.equal(ui.mergedReleaseFeed().prints.length,2);
 const full={schema:1,asOf:date,prints:doom,previews:[]};
 assert.equal(ui.validSharedReleaseFeed(full),true);
 assert.equal(ui.validSharedReleaseFeed({...full,prints:[...doom,doom[0]]}),false);
 assert.equal(ui.coversRetainedPrintings({...full,prints:doom.slice(1)},full),false);
 assert.equal(ui.coversRetainedPrintings(full,full),true);
});

test('legacy edition aliases resolve to complete live rows without losing alternate editions',()=>{
 const uuid2='194ca9a5-9831-4026-8550-7b8806bfcd91';
 const exact=doom[0];
 const legacy=altered(exact,{2:exact[2].toUpperCase(),5:['nonfoil'],8:null,10:'EN'});
 const unmatched=altered(doom[1],{8:null});
 const otherLanguage=altered(exact,{8:uuid2,10:'ja'});
 const bundle={prints:[unmatched,legacy],previews:[],sl:[],precons:[]};
 const vm=mock([exact,otherLanguage],{},bundle);
 for(const matching of [vm.mergedReleaseFeed().prints,vm.Qr()])assert.equal(matching.length,3);
 assert.deepEqual(clone(vm.mergedReleaseFeed().prints.find(r=>r[8]===exact[8])),exact);
 const conflict=altered(exact,{8:uuid2});
 const ambiguous=mock([exact,conflict],{},bundle);
 assert.equal(ambiguous.Qr().length,3);
 assert.equal(ambiguous.Qr().filter(r=>r.sid).length,2);
});
