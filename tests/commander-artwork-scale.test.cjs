const assert=require("node:assert/strict");
const test=require("node:test");
const fs=require("node:fs");
const path=require("node:path");
const {gzipSync}=require("node:zlib");

const root=path.join(__dirname,"..");
const registry=JSON.parse(fs.readFileSync(path.join(root,"data/commander-artwork-rights.json"),"utf8"));
const largest=registry.reviewedAssets.reduce((candidate,row)=>
  JSON.stringify(row).length>JSON.stringify(candidate).length?row:candidate);
const template={...largest,publisherEntryId:"7FhFTj7NX037sKy6j88aUi",
  publisherAssetUrl:"https://media.wizards.com/2026/example/product/en_exact-rendition.webp",
  publisherCollectorNumber:"12345",publisherArtist:largest.artist,
  publisherEvidenceKind:"contentful-entry",publisherAssetContentType:"image/webp",
  publisherAssetBytes:999999,publisherAssetSha256:"f".repeat(64)};
const count=16000;
const decodedLimit=24*1024*1024,encodedLimit=6*1024*1024;
const uid=n=>n.toString(16).padStart(8,"0")+"-0000-4000-8000-"+n.toString(16).padStart(12,"0");

test("the bounded transport envelope holds the complete-roster reserve",()=>{
  const reviews=[],assets={},printings={};
  for(let index=0;index<count;index++){
    const sourcePrintId=uid(index+100),oracleId=uid(index+20100),illustrationId=uid(index+40100);
    const sourceUrl="https://cards.scryfall.io/art/front/"+sourcePrintId[0]+"/"+sourcePrintId[1]+"/"+sourcePrintId+".webp";
    const printing="tst/"+(index+1);
    reviews.push({...template,sourcePrintId,oracleId,illustrationId,sourceUrl,printing,
      sourceRecordUrl:"https://api.scryfall.com/cards/"+printing});
    const key=oracleId+":front:"+illustrationId;
    assets[key]={oracleId,face:"front",illustrationId,url:sourceUrl,artist:template.artist,
      credit:template.credit,sha256:template.sha256};
    printings[sourcePrintId]=key;
  }
  const rights=Buffer.from(JSON.stringify({...registry,reviewedAssets:reviews})+"\n");
  const catalog=Buffer.from(JSON.stringify({schema:1,source:{kind:"verified-exact-print-audit",
    updatedAt:"2026-12-20T00:00:00Z"},assets,printings,coverage:{eligiblePrintings:count,
    uniqueIllustrations:count,approvedExact:count,approvedIdentical:0,held:0,missing:0,
    unreviewed:0},unavailable:{}})+"\n");
  const result={rightsDecoded:rights.length,rightsEncoded:gzipSync(rights).length,
    catalogDecoded:catalog.length,catalogEncoded:gzipSync(catalog).length};
  console.log("Commander artwork 16,000-asset envelope",result);
  assert(rights.length<=decodedLimit,result);
  assert(catalog.length<=decodedLimit,result);
  assert(gzipSync(rights).length<=encodedLimit,result);
  assert(gzipSync(catalog).length<=encodedLimit,result);
});
