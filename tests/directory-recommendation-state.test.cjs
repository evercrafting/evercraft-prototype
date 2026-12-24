const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const test=require("node:test");
const vm=require("node:vm");
const source=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");
const start=source.indexOf("function directoryReplaceResults(");
const end=source.indexOf("function directoryPrintingArtwork(",start);
assert(start>=0&&end>start);
const densityStart=source.indexOf("function directoryIcon(");
const densityEnd=source.indexOf("function normalizeDirectoryColors(",densityStart);
assert(densityStart>=0&&densityEnd>densityStart);

test("rerender preserves an exact open printing and its focused summary, not its old position",()=>{
  const selector=".directory-rec-why[data-rec-printing]";
  const doc={activeElement:null};
  const fake=(id,open=false)=>{
    const details={dataset:{recPrinting:id},open};
    const summary={
      dataset:{},
      matches(query){return query==="summary"},
      closest(query){assert.equal(query,selector);return details},
      focus(options){assert.equal(options.preventScroll,true);doc.activeElement=summary},
    };
    details.querySelector=query=>query==="summary"?summary:null;
    return {details,summary};
  };
  const old=fake("same-card-exact-printed-id",true);
  const gone=fake("different-printing",true);
  const noMatch=fake("third-only-new-printing");
  const matching=fake("same-card-exact-printed-id");
  let rows=[old.details,gone.details],assetQueue=0;
  doc.activeElement=old.summary;
  const context=vm.createContext({document:doc,Qa:(root)=>{assert.equal(root,results);assetQueue++}});
  const results={
    contains(el){return el===old.summary},
    closest(query){assert.equal(query,".directory-page");return results},
    querySelector(query){assert.equal(query,"[data-directory-grid-density]");return null},
    querySelectorAll(query){
      if(query===selector+"[open]")return rows.filter(details=>details.open);
      if(query===selector)return rows;
      throw new Error("unexpected selector "+query);
    },
    directoryMarkup:"old",
    set innerHTML(value){assert.equal(value,"replacement");rows=[noMatch.details,matching.details];doc.activeElement=null},
  };
  // Run the actual new renderer dependency; this recommendations-only
  // fixture has no layout selector, so density initialization is a no-op.
  vm.runInContext(source.slice(densityStart,densityEnd)+source.slice(start,end),context);
  context.directoryReplaceResults(results,"replacement");
  assert.equal(matching.details.open,true);
  assert.equal(noMatch.details.open,false);
  assert.equal(doc.activeElement,matching.summary);
  assert.equal(assetQueue,1);
});
