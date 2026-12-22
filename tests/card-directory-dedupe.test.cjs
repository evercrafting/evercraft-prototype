const assert=require("node:assert/strict");
const test=require("node:test");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const code=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
function fn(name){
  const start=code.indexOf("function "+name+"(");
  assert.notEqual(start,-1,"missing "+name);
  let depth=0;
  for(let i=code.indexOf("{",start);i<code.length;i++){
    if(code[i]==="{")depth++;
    else if(code[i]==="}"&&--depth===0)return code.slice(start,i+1);
  }
  throw new Error("unterminated "+name);
}
const ctx=vm.createContext({releaseDay:value=>Date.parse(value)/86400000});
vm.runInContext([fn("directoryCardNameKey"),fn("directoryUniqueCards"),fn("directoryPrintingPreference")].join("\n"),ctx);
const printing=(n,oid,set,cn,released="2026-11-13",finishes=["nonfoil"])=>({card:{n,oid},set,cn,released,finishes,identity:set+"/"+cn});
const label=row=>row.card.n+" "+row.set.toUpperCase()+" #"+row.cn;

test("New Printings keeps one printing per card, preferring the lowest collector number on the same day",()=>{
  const rows=[
    printing("Anguished Unmaking","anguished","trc","472"),
    printing("Astral Cornucopia","astral","trc","338"),
    printing("Astral Cornucopia","astral","trc","486",undefined,["nonfoil","foil"]),
    printing("Augur of Autumn","augur","trc","299"),
    printing("Augur of Autumn","augur","trc","458",undefined,["nonfoil","foil"]),
    printing("Austere Command","austere","trc","418",undefined,["nonfoil","foil"]),
    printing("Austere Command","austere","trc","213"),
  ];
  assert.deepEqual(Array.from(ctx.directoryUniqueCards(rows,row=>row.card,ctx.directoryPrintingPreference).map(label)),
    ["Anguished Unmaking TRC #472","Astral Cornucopia TRC #338","Augur of Autumn TRC #299","Austere Command TRC #213"]);
});

test("New Printings prefers the newest release, then a non-foil printing",()=>{
  const rows=[
    printing("Sol Ring","sol","trc","499"),
    printing("Sol Ring","sol","sld","2587","2026-12-16",["foil"]),
    printing("Plains","plains","aaa","9",undefined,["foil"]),
    printing("Plains","plains","bbb","40",undefined,["nonfoil"]),
  ];
  assert.deepEqual(Array.from(ctx.directoryUniqueCards(rows,row=>row.card,ctx.directoryPrintingPreference).map(label)),
    ["Sol Ring SLD #2587","Plains BBB #40"]);
});

test("Cards sharing an Oracle ID or a normalized name collapse, including chained matches",()=>{
  const cards=[
    {n:"Lim-Dûl's Vault",oid:"one"},
    {n:"Other Card",oid:"two"},
    {n:"lim dul's  vault"},
    {n:"Renamed Printing",oid:"one"},
    {n:"Other Card",oid:"three"},
  ];
  assert.deepEqual(Array.from(ctx.directoryUniqueCards(cards).map(card=>card.n)),["Lim-Dûl's Vault","Other Card"]);
});

test("Card Directory tabs and search render the deduplicated rows",()=>{
  assert.match(code,/directoryUniqueCards\(Qr\(\{forDecks:!!h\.prefs\.printingsFits\}\),printing=>printing\.card,directoryPrintingPreference\)/);
  assert.match(code,/directoryUniqueCards\(view==="upcoming"\?Ma\(\):lo\(\)\)/);
  assert.match(code,/const best=directoryUniqueCards\(cards\)\.map/);
  // Explore's New Printings feed and deck printing lookups still use every printing.
  const qr=code.slice(code.indexOf("function Qr("),code.indexOf("function Kd("));
  assert.match(qr,/return \[\.\.\.rows\.values\(\)\]/);
  assert.doesNotMatch(qr,/directoryUniqueCards/);
});
