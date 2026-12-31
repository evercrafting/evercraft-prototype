const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync(require.resolve('../app.js'),'utf8');
const select=(a,b)=>{const x=app.indexOf(a),y=app.indexOf(b,x);assert(x>=0&&y>x);return app.slice(x,y)};
const source=select('function releasePrintingAlias(','function mergedReleaseFeed(')+
  select('function englishFirstBrowseRank(','function directorySetCardRows(')+
  select('const releaseDayMs=','function Kd(){');
const uuid=n=>'00000000-1111-4111-8111-'+String(n).padStart(12,'0');
const oracle=uuid(100),sameArt=uuid(200),otherArt=uuid(201);
const card={s:'test-card',n:'Test card',oid:oracle,sid:uuid(1),set:'tst',cn:'1',lang:'en'};
const row=(id,lang,art= sameArt,cn='1')=>[card.n,oracle,'tst',cn,'2026-12-20',['nonfoil'],[],null,uuid(id),art,lang];
const date=class extends Date{constructor(...args){super(...(args.length?args:['2026-12-31T12:00:00Z']))}};
function browse(prints,current,other){
  const decks={a:{id:'a',kind:'built',cards:{[card.s]:1},pr:{[card.s]:current}}};
  if(other)decks.b={id:'b',kind:'built',cards:{[card.s]:1},pr:{[card.s]:other}};
  const scope={Date:date,G:{prints,sl:[]},h:{decks},ee:()=>card,pl:()=>false,
    exactArtworkPrinting:v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v)};
  return vm.runInNewContext(source+'\n({all:Qr(),matched:Qr({forDecks:true})})',scope);
}
const ids=rows=>Array.from(rows,r=>r.sid).sort();
test('an already selected English printing still suppresses translated copies of the same artwork',()=>{
 const {all,matched}=browse([row(1,'en'),row(2,'ja'),row(3,'de')],card);
 assert.deepEqual(ids(all),[uuid(1)]);
 assert.deepEqual(ids(matched),[]);
});
test('an already selected language-exclusive winner still suppresses its lower-ranked translated duplicate',()=>{
 const {all,matched}=browse([row(4,'de'),row(5,'ja')],{...card,sid:uuid(4),lang:'de'});
 assert.deepEqual(ids(all),[uuid(4)]);
 assert.deepEqual(ids(matched),[]);
});
test('another English edition and genuinely unique non-English art remain eligible with their exact target sets',()=>{
 const prints=[row(1,'en'),row(2,'ja'),row(6,'en',sameArt,'2'),row(7,'ja',otherArt,'3')];
 const second={...card,sid:uuid(6),cn:'2'};
 const {all,matched}=browse(prints,card,second);
 assert.deepEqual(ids(all),[uuid(1),uuid(6),uuid(7)]);
 assert.deepEqual(ids(matched),ids(all));
 const targets=id=>Array.from(matched.find(r=>r.sid===uuid(id)).targets.keys()).sort();
 assert.deepEqual(targets(1),['b']);assert.deepEqual(targets(6),['a']);assert.deepEqual(targets(7),['a','b']);
});
test('unresolved artwork is retained without replacing or fabricating an exact printing',()=>{
 const {all,matched}=browse([row(1,'en'),row(8,'ja',null,'4')],card);
 assert.deepEqual(ids(all),[uuid(1),uuid(8)]);
 assert.deepEqual(ids(matched),[uuid(8)]);
 assert.equal(matched[0].artKey,null);
});
