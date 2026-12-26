const assert=require("node:assert/strict");
const {test}=require("node:test");
const fs=require("node:fs");
const vm=require("node:vm");
const {inflateSync}=require("node:zlib");
const {make}=require("../scripts/generate-library-indexed-palette.cjs");
const {materials,decode}=require("../scripts/generate-library-gradient-textures.cjs");
const app=fs.readFileSync("app.js","utf8"),css=fs.readFileSync("styles.css","utf8");
const start=app.indexOf("const libraryPaletteTexture="),end=app.indexOf("function Mn(){",start);
assert(start>=0&&end>start);
function fixture(){
 const context=vm.createContext({atob,btoa});
 vm.runInContext(app.slice(start,end)+"\nglobalThis.generate=libraryDeckRasterStyle;globalThis.cache=libraryDeckMaterialCache;globalThis.texture=libraryPaletteTexture;",context);
 return context;
}
function readChunks(bytes){
 assert(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
 const chunks=new Map(),table=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
 for(let pos=8;pos<bytes.length;){const len=bytes.readUInt32BE(pos),name=bytes.toString("ascii",pos+4,pos+8),data=bytes.subarray(pos+8,pos+8+len);let crc=0xffffffff;
  for(const v of bytes.subarray(pos+4,pos+8+len))crc=table[(crc^v)&255]^(crc>>>8);
  assert.equal(bytes.readUInt32BE(pos+8+len),(crc^0xffffffff)>>>0,name+" CRC");
  assert(!chunks.has(name));chunks.set(name,data);pos+=len+12;
 }return chunks;
}
function png(style){return Buffer.from(style.match(/base64,([A-Za-z0-9+/=]+)\)$/)[1],"base64");}
test("indexed library texture is reproducible and preserves all 256 channel values",()=>{
 const expected=make(),actual=fixture().texture;
 assert.equal(actual.prefix,expected.prefix);assert.equal(actual.book,expected.book);
 // Deflate versions may vary without changing pixels; compare decompressed
 // IDAT bytes, not version-specific compression output.
 const a=fixture(),c=readChunks(png(a.generate("#caAA72")));
 const ih=c.get("IHDR");assert.equal(ih.readUInt32BE(0),128);assert.equal(ih.readUInt32BE(4),128);assert.equal(ih[9],3);
 const suffix=Buffer.from(expected.suffix,"base64");
 assert.equal(suffix.toString("ascii",4,8),"IDAT");
 assert(inflateSync(c.get("IDAT")).equals(inflateSync(suffix.subarray(8,8+suffix.readUInt32BE(0)))));
 assert(expected.metrics.max<=2);assert(expected.metrics.mean<.25);assert.equal(expected.metrics.pctOver3,0);
});
test("dynamic palette has valid PNG CRC, arbitrary RGB, bounded cache and no DOM or canvas requirement",()=>{
 const f=fixture();
 const first=f.generate("#caaa72"),same=f.generate("#CAAA72");
 assert.equal(first,same);assert.equal(f.cache.size,1);
 const red=readChunks(png(f.generate("#ff0000"))),blue=readChunks(png(f.generate("#0000ff")));
 assert(red.get("IDAT").equals(blue.get("IDAT")),"recolor only the palette");
 assert(!red.get("PLTE").equals(blue.get("PLTE")),"deck-specific RGB stays dynamic");
 assert.equal(red.get("PLTE").length,768);
 assert.equal(f.generate("not a hex color"),"");
 for(let i=0;i<100;i++)assert(f.generate("#"+(i*1009).toString(16).padStart(6,"0")));
 assert.equal(f.cache.size,48);
});
test("approved fixed fades preserve their original math and theme tokens",()=>{
 const expected=materials();
 for(const [name,key] of [["deck","deck"],["header","header"]]){
  const m=css.match(new RegExp("--ec-library-"+name+"-fade:url\\(\"data:image/png;base64,([A-Za-z0-9+/=]+)\"\\)"));
  assert(m);assert(decode(Buffer.from(m[1],"base64")).equals(expected[key]));
 }
 assert.match(css,/--bg:#101010;--bg2:#181818;--panel:#1f1f1f/);
 assert.match(css,/--bg-rgb:16,16,16;--bg2-rgb:24,24,24;--panel-rgb:31,31,31/);
 assert.match(css,/\.decks-screen\[data-library-layout=gallery\] #dlist>\.library-cover>\.deck-tile-art\.deck-artwork-backdrop:not\(:has\(>img\[data-commander-full-card\]:not\(\[hidden\]\)\)\)/);
 assert(app.includes('(t.library?libraryDeckRasterStyle(a):"")'));
});
