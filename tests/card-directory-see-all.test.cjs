const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const app=fs.readFileSync("app.js","utf8");
const source=app.slice(app.indexOf("I.cxallbrowse=function(){"),app.indexOf("I.cxsearchfocus=function"));
test("See all never routes directory card categories into New Releases or changes fits/layout",()=>{
 for(const view of ["released","upcoming","printings"]){
  const prefs={cxView:view,cxFits:true,cxLayout:"list"};
  const page={scrollTop:73,isConnected:true,querySelector:()=>({focus(){}})};
  const I={},Et={lim:12,refresh(delay){assert.equal(delay,0);this.refreshed=true}};
  vm.runInNewContext(source,{I,Et,M:{base:"cards"},h:{prefs},La:{released:"Recently Released",upcoming:"Upcoming Cards",printings:"New Printings"},document:{querySelector:()=>page}});
  I.cxallbrowse();
  assert.equal(Et.directoryAllScope,view);assert.equal(Et.lim,48);assert.equal(Et.refreshed,true);assert.equal(page.scrollTop,73);
  assert.deepEqual(prefs,{cxView:view,cxFits:true,cxLayout:"list"});
 }
 const render=app.slice(app.indexOf("function Jd(){"),app.indexOf("I.cxallbrowse=function(){"));
 assert.match(render,/size>limit&&!allMode/);assert.match(render,/data-a="cxallbrowse"/);assert.doesNotMatch(render,/#\/new\/(?:releases|previews|printings)/);
 assert.match(render,/progressiveBrowseMarkup\("cxmore"\)/);
});
