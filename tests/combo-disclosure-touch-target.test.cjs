const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const test=require("node:test");
const root=require("node:path").join(__dirname,"..");
const css=readFileSync(root+"/styles.css","utf8"),app=readFileSync(root+"/app.js","utf8");
test("native combo disclosures reserve the full row and shared minimum touch height",()=>{
 const i=css.indexOf(".combo-steps summary{");assert(i>=0);
 const rule=css.slice(i,css.indexOf("}",i)+1);
 assert.match(rule,/box-sizing:border-box/);
 assert.match(rule,/inline-size:100%/);
 assert.match(rule,/min-block-size:var\(--ec-control-touch,44px\)/);
 assert.match(rule,/overflow-wrap:anywhere/);
 assert.doesNotMatch(rule,/display:none|pointer-events:none|width:fit-content/);
 assert(css.includes(".combo-steps summary:focus-visible"),"native keyboard focus remains visible");
});
test("both existing combo views use native disclosure markup and preserve reviewed steps",()=>{
 const legacy=app.slice(app.indexOf("function showInfiniteCombos("),app.indexOf('<details class="combo-steps"><summary>How it loops</summary>')+150);
 assert(legacy.includes('<details class="combo-steps"><summary>How it loops</summary><ol>'));
 const start=app.indexOf("function synergyComboTiles("),end=app.indexOf("function synergyComboTail(",start);assert(start>=0&&end>start);
 const ctx={o:String,accountShellDocument:null};
 runInNewContext(app.slice(start,end)+";this.render=synergyComboTiles",ctx);
 const rows=[{id:"first",kind:"value",missing:0,parts:[],outcome:"First setup",setup:"One separate requirement",steps:["First documented step","Second documented step"]},
 {id:"second",kind:"lock",missing:0,parts:[],outcome:"Second setup",setup:"Another requirement",steps:["Independent step"]}];
 const html=ctx.render(rows,0,2);
 assert.equal((html.match(/<details class="combo-steps"><summary>How it works<\/summary>/g)||[]).length,2);
 assert.match(html,/data-combo-id="first"[\s\S]*?<ol><li>First documented step<\/li><li>Second documented step<\/li><\/ol><\/details>/);
 assert.match(html,/data-combo-id="second"[\s\S]*?<ol><li>Independent step<\/li><\/ol><\/details>/);
});
