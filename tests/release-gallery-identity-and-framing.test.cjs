const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('styles.css','utf8');
const fn=(name,next)=>app.slice(app.indexOf('function '+name+'('),app.indexOf('function '+next+'('));
const row=(sid,set,setName,released)=>({sid,set,setName,released,s:sid,n:sid});
const groups=(cards,G)=>JSON.parse(JSON.stringify(vm.runInNewContext(fn('magicPreviewPresentationGroups','magicPreviewBalanced')+';magicPreviewPresentationGroups(cards)',{
 G,cards,releaseDay:Date.parse,releaseTimeline:f=>(a,b)=>f(a).localeCompare(f(b))
})));
test('exact rows with no editorial feed ID inherit the known set-code parent, all dates and variants survive',()=>{
 const data=[row('a','NAC','Nauctis: The Sunken Realm Commander','2027-02-05'),row('b','NAU','Nauctis: The Sunken Realm','2027-02-05'),row('c','NAC','Nauctis: The Sunken Realm Commander','2027-02-06'),row('d','PW27','Wizards Play Network 2027','2027-02-01'),row('e','PW27','Wizards Play Network 2027','2027-03-01')];
 const result=groups(data,{previews:[],precons:[{set:{code:'nac',name:'Nauctis: The Sunken Realm Commander',parent_set_code:'nau'}}],sets:{}});
 assert.equal(result.length,2);
 const family=result.find(g=>g.id==='nau');
 assert.equal(family.title,'Nauctis: The Sunken Realm');assert.equal(family.rows.length,3);
 assert.equal(family.release,'2027-02-05');assert.equal(family.lastRelease,'2027-02-06');
 assert.deepEqual(result.flatMap(g=>g.rows.map(r=>r.sid)).sort(),data.map(r=>r.sid).sort());
 assert.equal(result.find(g=>g.id==='pw27').rows.length,2);
});
test('new Commander companion can be grouped before metadata arrives, but different-date and similar-name products are not inferred',()=>{
 const same='2027-03-01',other='2027-03-02';
 const result=groups([row('1','abc','New: Set',same),row('2','abd','New: Set Commander',same),row('3','abe','New: Set Commander',other),row('4','abf','New: Different Set',same)],{});
 assert.equal(result.length,3);
 assert.equal(result.find(g=>g.id==='abc').rows.length,2);
 assert.ok(result.some(g=>g.id==='abe'));assert.ok(result.some(g=>g.id==='abf'));
});
test('exact release viewing distinguishes languages sharing a set and collector number; old browsing URL cannot become another page',()=>{
 const key=vm.runInNewContext(fn('releaseViewerKey','releaseViewerArt')+';releaseViewerKey',{revealPrintKey:c=>c.set+'/'+c.cn});
 assert.notEqual(key({sid:'a',set:'tqc',cn:7}),key({sid:'b',set:'tqc',cn:7}));
 assert.match(app,/t\.directoryCard&&n\.sid\?q\.p\?\.id\|\|n\.sid/);
 assert.doesNotMatch(app,/magicFeedMore\("previews\?all=1"/);
 assert.match(css,/\.seg\.magic-tabs\{[^}]*grid-template-columns:repeat\(4,minmax\(min-content,1fr\)\)/);
 assert.match(css,/\.seg\.magic-tabs>a\{[^}]*min-block-size:44px/);
 assert.match(css,/\.seg\.magic-tabs>a\{[^}]*overflow-wrap:normal;word-break:normal/);
 assert.match(css,/\.seg\.magic-tabs>a\{[^}]*font-size:var\(--ec-type-caption\)/);
});
