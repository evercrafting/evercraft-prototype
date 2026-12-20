const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const releaseFeed=require('../feed5.json');
const app=fs.readFileSync(require.resolve('../app.js'),'utf8');
const identities=app.slice(app.indexOf('function releasePrintingAlias('),app.indexOf('function mergedReleaseFeed('));
const selector=identities+app.slice(app.indexOf('const releaseDayMs='),app.indexOf('function Kd(){'));
const zetaId='secret_lair:chaos-vault:the-zeta-set-dec-9-window';
const old=releaseFeed.sl.find(x=>x.id===zetaId).cards.find(c=>c.cn==='94');
const card={oid:old.oid,s:old.s,n:old.n,set:'moc',cn:'298'};
function rows(day,feed){
  const FixedDate=class extends Date{
    constructor(...args){super(...(args.length?args:[day+'T12:00:00']));}
  };
  const context={
    Date:FixedDate,G:feed,h:{decks:{a:{id:'a',kind:'built',cards:{[old.s]:1},pr:{}}}},
    ee:()=>card,pl:()=>false,printingArt:{},
    exactArtworkPrinting:id=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id||"")
  };
  return vm.runInNewContext(selector+'\nQr()',context);
}
test('real repeat sale does not relist September Zeta, including a dated-feed match',()=>{
  const dated=[old.n,old.oid,old.set,old.cn,'2026-09-02',old.finishes,[],old.uri];
  for(const day of ['2026-12-08','2026-12-09','2026-12-31','2027-01-08']){
    const has=r=>r.set==='slz'&&r.cn==='94';
    assert.equal(rows(day,releaseFeed).some(has),false,day);
    assert.equal(rows(day,{...releaseFeed,prints:[...releaseFeed.prints,dated]}).some(has),false,day);
  }
});
test('a dated candidate retains its true release date and existing window',()=>{
  const fresh={...old,set:'qa',cn:'1'};
  const G={sl:[{id:'qa',start:'2026-12-02',cards:[fresh,{...fresh,cn:'2'}]}],
    prints:[[fresh.n,fresh.oid,fresh.set,fresh.cn,'2026-12-09',fresh.finishes,[],fresh.uri]]};
  assert.equal(rows('2026-12-08',G).length,0);
  const shown=rows('2026-12-09',G);
  assert.equal(shown.length,1);
  assert.equal(shown[0].released,'2026-12-09');
  assert.equal(shown[0].sl.id,'qa');
  assert.equal(rows('2027-01-22',G).length,1);
  assert.equal(rows('2027-01-23',G).length,0);
});
test('product still has the existing identifier, date, card pool and current official update',()=>{
  const z=releaseFeed.sl.find(x=>x.id===zetaId);
  assert.equal(z.start,'2026-12-09');
  assert.equal(z.cards.length,121);
  assert.equal(z.price.length,0);
  assert.match(z.packSummary,/Seven randomized cards/);
  assert.match(z.saleNote,/24-hour.*second half of 2027/);
  assert.match(z.updateSource,/magic\.wizards\.com\/en\/news\/announcements\/an-update-on-the-zeta-set-sale$/);
});
