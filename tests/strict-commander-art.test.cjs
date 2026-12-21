const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");

const source=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const block=source.slice(source.indexOf("const commanderArtworkPublished="),source.indexOf("function exactDeckCardPreview("));
const gisa="ghoulcaller-gisa",ortiz="bbd9aba4-6db6-417b-8515-5617f0acdc9b",mercado="909e62fa-4585-495e-812b-5df56af24610";
const cc2="779e3944-4342-4151-9963-87e8d41fd2ff",held="00000000-0000-4000-8000-000000000001",list="44d7906e-8a89-4644-acb5-46fbe97ab39f";
const url=(id,kind="art_crop",face="front")=>"https://cards.scryfall.io/"+kind+"/"+face+"/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const cards={[gisa]:{s:gisa,sid:ortiz}};
const context=vm.createContext({
  ee:slug=>cards[slug],
  We:url,
  o:s=>String(s),
  deckTilePrinting:(card,deck)=>deck.draft?.[card.s]||deck.pr?.[card.s]||null
});
const fixture=name=>fs.readFileSync(path.join(__dirname,"..","data",name),"utf8");
const art=vm.runInContext(block+`\n
  commanderArtworkRegistry=validateCommanderArtworkRegistry(JSON.parse(${JSON.stringify(fixture("commander-artwork-rights.json"))}));
  commanderArtworkCatalog=commanderArtworkRegistry&&validateCommanderArtworkCatalog(JSON.parse(${JSON.stringify(fixture("commander-artwork.json"))}),commanderArtworkRegistry,{bundled:true});
  ({deckCommanderCoverPresentation,commanderCoverCaption, valid:!!commanderArtworkCatalog})`,context);
assert(art.valid,"the shipped bootstrap and its rights registry must independently reconcile");
const deck=(id,other={})=>({cmd:[gisa],pr:id?{[gisa]:{id,art:url(id)}}:{},...other});

test("decorative commander art follows the exact printing and ignores different saved covers",()=>{
  assert.equal(art.deckCommanderCoverPresentation(deck(mercado,{cover:{s:gisa,art:url(ortiz)}})).source,url(mercado));
  assert.equal(art.deckCommanderCoverPresentation(deck(ortiz,{draft:{[gisa]:{id:mercado,art:url(mercado)}}})).source,url(mercado));
  assert.equal(art.deckCommanderCoverPresentation(deck()).source,url(ortiz));
  assert.equal(art.deckCommanderCoverPresentation(deck(held,{cover:{s:gisa,art:url(ortiz)}})),null);
  assert.equal(art.deckCommanderCoverPresentation(deck(cc2,{draft:{[gisa]:{id:cc2,art:url(cc2),illustration_id:"3bf559f0-8cfa-48a1-973c-7a8f3c67d4b0"}}})),null);
  assert.equal(art.deckCommanderCoverPresentation(deck(cc2,{cover:{s:gisa,art:url(ortiz)}})).source,"https://cards.scryfall.io/art/front/7/7/"+cc2+".webp");
  assert.equal(art.deckCommanderCoverPresentation(deck(null,{pr:{[gisa]:{art:url(ortiz)}}})),null);
});
test("a verified identical printing resolves the reviewed canonical source but not injected URLs or other faces",()=>{
  assert.equal(art.deckCommanderCoverPresentation(deck(list)).source,url(ortiz));
  for(const bad of [url(ortiz),url(list,"art_crop","back"),url(list)+"?ec_art_retry=2",url(list).replace("cards.scryfall.io","example.com")]){
    assert.equal(art.deckCommanderCoverPresentation(deck(list,{draft:{[gisa]:{id:list,art:bad}}})),null);
  }
  assert.equal(art.deckCommanderCoverPresentation(deck(list,{cmd:["adeline-resplendent-cathar"]})),null);
  assert.equal(art.deckCommanderCoverPresentation(deck(ortiz,{kind:"showcase"})),null);
  assert.match(art.commanderCoverCaption(null,deck(held)),/data-deck-cover-fallback[^>]*>Matching commander artwork (unavailable|has not been approved)/);
  assert.doesNotMatch(art.commanderCoverCaption(null,deck(held)),/Art by/);
});
