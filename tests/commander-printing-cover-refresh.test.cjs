const assert=require("node:assert/strict");
const {test}=require("node:test");
const {readFileSync}=require("node:fs");
const vm=require("node:vm");
const source=readFileSync("app.js","utf8");
const artBlock=source.slice(source.indexOf("const commanderArtworkPublished="),source.indexOf("function decorativeDeckImage("));
const printingBlock=source.slice(source.indexOf("function deckTilePrinting("),source.indexOf("function deckTileSource("));
const gisa="ghoulcaller-gisa",ortiz="bbd9aba4-6db6-417b-8515-5617f0acdc9b",mercado="909e62fa-4585-495e-812b-5df56af24610";
const kaalia="kaalia-of-the-vast";
const We=(id,kind="normal")=>"https://cards.scryfall.io/"+kind+"/front/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const printing=(id,set)=>({id,set,art:We(id,"art_crop")});
const E={id:"active",cmd:[gisa],pr:{[gisa]:printing(mercado,"fdc")}};
const other={id:"other",cmd:[gisa],pr:{[gisa]:printing(ortiz,"c14")}};
const b={id:E.id,cmd:[gisa],pr:{}};
const Ua={active:{cmd:[gisa],pr:{[gisa]:printing(mercado,"fdc")}}};
const h={decks:{active:E,other}};
const cards={[gisa]:{s:gisa,sid:ortiz,set:"c14"},[kaalia]:{s:kaalia}};
const ctx=vm.createContext({ee:slug=>cards[slug],We,o:String,E,b,Ua,h});
const fixture=name=>JSON.stringify(readFileSync("data/"+name,"utf8"));
const art=vm.runInContext(printingBlock+artBlock+`
 commanderArtworkRegistry=validateCommanderArtworkRegistry(JSON.parse(${fixture("commander-artwork-rights.json")}));
 commanderArtworkCatalog=commanderArtworkRegistry&&validateCommanderArtworkCatalog(JSON.parse(${fixture("commander-artwork.json")}),commanderArtworkRegistry,{bundled:true});
 ({deckTilePrinting,deckCommanderArtworkDeck,deckCommanderCoverPresentation,commanderCoverCaption,commanderCoverMarker,valid:!!commanderArtworkCatalog})
`,ctx);
assert(art.valid);
const clone=deck=>JSON.parse(JSON.stringify(deck));
const cover=deck=>art.deckCommanderCoverPresentation(clone(deck));
test("active cloned surfaces switch exact prints and back, ignoring stale parked selection",()=>{
 b.pr={[gisa]:printing(ortiz,"c14")};
 assert.equal(cover(E).source,We(ortiz,"art_crop"));
 b.pr={[gisa]:printing(mercado,"fdc")};
 assert.equal(cover(E).source,We(mercado,"art_crop"));
 b.pr={[gisa]:printing(ortiz,"c14")};
 assert.equal(cover(E).source,We(ortiz,"art_crop"));
 assert.equal(cover(other).source,We(ortiz,"art_crop"));
});
test("explicit default selection must not resurrect previous saved or parked printing",()=>{
 b.pr={[gisa]:null};
 assert.equal(art.deckTilePrinting(cards[gisa],clone(E)),null);
 assert.equal(cover(E).source,We(ortiz,"art_crop"));
 b.pr={};
 assert.equal(cover(E).source,We(mercado,"art_crop"));
});
test("parked edits stay scoped to their own deck",()=>{
 Ua.other={cmd:[gisa],pr:{[gisa]:printing(mercado,"fdc")}};
 b.pr={[gisa]:null};
 assert.equal(cover(E).source,We(ortiz,"art_crop"));
 assert.equal(cover(other).source,We(mercado,"art_crop"));
 Ua.other.pr[gisa]=null;
 assert.equal(cover(other).source,We(ortiz,"art_crop"));
 delete Ua.other;
});
test("commander changes and held artwork distinguish cover state and preserve other decks",()=>{
 b.cmd=[kaalia];
 b.pr={[kaalia]:{id:"20094a0c-ea67-4c62-811a-5225f70d41f4",set:"sld"}};
 const held=art.deckCommanderArtworkDeck(clone(E));
 assert.equal(held.cmd[0],kaalia);
 assert.equal(cover(E),null);
 assert.match(art.commanderCoverCaption(null,held),/Artwork on hold · full card/);
 assert.equal(cover(other).source,We(ortiz,"art_crop"));
 b.cmd=[gisa];b.pr={[gisa]:null};
 const back=cover(E);
 assert.equal(back.source,We(ortiz,"art_crop"));
 assert.match(art.commanderCoverCaption(back,clone(E)),/Art by Karla Ortiz/);
 assert.doesNotMatch(art.commanderCoverCaption(back,clone(E)),/Artwork on hold/);
 assert.notEqual(art.commanderCoverMarker(E,back,"recent"),art.commanderCoverMarker(other,null,"recent"));
});
