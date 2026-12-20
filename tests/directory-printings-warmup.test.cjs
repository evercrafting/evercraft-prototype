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
const weLine=code.split("\n").find(line=>line.includes("function We(e,t,n){"));
assert(weLine,"missing We image URL builder");
const We=weLine.slice(weLine.indexOf("function We(e,t,n){"),weLine.indexOf("}",weLine.indexOf("function We(e,t,n){"))+1);
// Eight exact Secret Lair printings, the same shape the live New Releases feed warms.
const ids=["9f0c1d2e-1111-4222-8333-444455556666","aa9e7450-d3ca-4289-ad5f-857e74acc0d5","0f9fef7d-7e55-4f94-a5e0-6707ab26835e","c83d68e4-0437-4708-af34-cac961e8266d","dc4b4ac5-aad4-488e-b5e1-7ccc52a936c9","8e652422-c97f-4b5d-95cc-b84c330da09e","d9e74d56-a285-42d0-9c56-b136ad28a3bb","4603aa75-3055-4e62-b205-a0ecf8461196"];
const rows=ids.map((sid,i)=>({sid,set:"sld",cn:String(2600+i),lang:"en"}));
function warm(view="printings"){
  const warmed=[];
  const ctx=vm.createContext({G:{error:false},navigator:{},revealImages:new Map(),Qr:()=>rows,
    Zn:(urls,urgent)=>warmed.push(...urls),Ma:()=>[],lo:()=>[],feedThumbnail:()=>"",bn:()=>Promise.resolve(),
    feedAlternateThumbnail:()=>"",resolveRevealImage:()=>{}});
  vm.runInContext([We,fn("exactArtworkPrinting"),fn("printingApi"),fn("newPrintingRemoteThumbnail"),fn("warmDirectoryThumbnails"),
    "warmDirectoryThumbnails("+JSON.stringify(view)+",false)"].join("\n"),ctx);
  return warmed;
}
test("New Releases printings warm-up requests normal thumbnails, never the map index as an image size",()=>{
  const urls=warm();
  assert.equal(urls.length,rows.length);
  for(const url of urls){
    assert.doesNotMatch(url,/cards\.scryfall\.io\/\d+\//,"map index leaked into the Scryfall image size: "+url);
    assert.doesNotMatch(url,/version=\d/);
  }
  assert.deepEqual(urls,ids.map(id=>"https://cards.scryfall.io/normal/front/"+id[0]+"/"+id[1]+"/"+id+".jpg"));
});
