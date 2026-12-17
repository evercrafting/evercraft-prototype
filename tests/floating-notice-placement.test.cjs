const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const position=vm.runInNewContext(source.slice(source.indexOf("const noticeGap="),source.indexOf("function visibleNoticeBox"))+"\nfloatingNoticePlacement");
function check(input,y,room){
 const actual=position(input);assert.equal(actual.y,y);assert.equal(actual.room,room);
}
test("notice aligns above the real dock, not a height-only offset",()=>{
 check({top:20,bottom:810,height:42,obstacles:[746]},690,698);
 check({top:20,bottom:810,height:42},754,762);
 check({top:20,bottom:810,height:42,obstacles:[746,655]},599,607);
});
test("short or zoomed notice content is limited by the dock or footer",()=>{
 check({top:20,bottom:265,height:320,obstacles:[202]},34,154);
 check({top:50,bottom:220,height:380,obstacles:[163]},64,85);
});
test("bottom sheet gets the same gap and a fullscreen sheet retains top controls",()=>{
 check({top:20,bottom:800,height:46,modalTop:490,chromeBottom:530},430,442);
 check({top:20,bottom:800,height:46,modalTop:20,chromeBottom:73},87,699);
 check({top:20,bottom:290,height:200,modalTop:26,chromeBottom:62,obstacles:[220]},76,130);
});
