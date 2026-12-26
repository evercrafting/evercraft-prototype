const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("app.js","utf8");
const extract=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const escape=x=>String(x).replace(/[&<>"]/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[x]));
const context=vm.createContext({o:escape,m:{next:"<svg></svg>"},
 directoryColorComboLabel:()=> "White",commanderDetailKey:c=>c.sid,
 directoryCommanderArtwork:c=>"https://cards.scryfall.io/large/"+c.sid,
 be:(card,options)=>{assert.equal(options.lg,true);return '<img src="'+options.source+'">'}
});
vm.runInContext(extract("function commanderOracleText(","function commanderTags(")+extract("const commanderPathRoles=","const commanderFilters="),context);
const card=(sid,ot,n=sid)=>({sid,oid:sid,n,ot,mv:4});
const maker=card("maker","Whenever you attack, create a 1/1 white creature token.","Token maker");
const doubler=card("doubler","If one or more tokens would be created under your control, twice that many of those tokens are created instead.","Token multiplier");
const payoff=card("payoff","At the beginning of each end step, if you created a token this turn, draw a card.","Token payoff");
const roles=(c,s="Tokens")=>Array.from(context.commanderPathEvidence(c,s),x=>x.id);
test("token paths distinguish production, replacement and payoff by Oracle evidence",()=>{
 assert.deepEqual(roles(maker),["makers"]);
 assert.deepEqual(roles(doubler),["doublers"]);
 assert.deepEqual(roles(payoff),["payoffs"]);
 assert.deepEqual(roles(card("bad","Each opponent creates a token.")),[]);
 assert.deepEqual(roles(card("reminder","Flying (Create a token.)")),[]);
 assert.deepEqual(roles(card("negative","Players cannot create tokens.")),[]);
 assert.deepEqual(roles(card("outlet","Sacrifice another creature: Draw a card."),"Sacrifice"),["outlets"]);
 assert.deepEqual(roles(card("recur","Return target creature card from your graveyard to your hand."),"Graveyard"),["recursion"]);
});
test("all supported strategies have individually selectable roles with bounded public queries",()=>{
 const defs=vm.runInContext("commanderPathRoles",context);
 for(const [strategy,rows] of Object.entries(defs)){
   assert(rows.length>=2);assert.equal(new Set(rows.map(r=>r[0])).size,rows.length);
   for(const row of rows)assert.equal(context.commanderPathRole(strategy,row[0])[2],row[2]);
 }
 assert.equal(context.commanderPathRole("Tokens","missing"),null);
});
test("path cards use verified eligible rows, exact art and evidence; no invented counts",()=>{
 const rows=[maker,doubler,payoff].map(card=>({card,eligibility:"solo"}));
 rows.unshift({card:card("preview","Create a token."),eligibility:"preview"});
 const html=context.commanderPathMarkup("Tokens","",rows,{colors:"W",colorMode:"commander-exact"},false);
 assert.match(html,/White only · Tokens/);
 for(const c of [maker,doubler,payoff]){assert(html.includes('data-key="'+c.sid+'"'));assert(html.includes(c.ot.slice(0,-1)));}
 assert.doesNotMatch(html,/data-key="preview"|Trending|Popularity/);
 const picked=context.commanderPathMarkup("Tokens","doublers",rows,{},false);
 assert.match(picked,/data-commander-path-role="doublers" aria-pressed="true"/);
 assert.match(picked,/data-key="doubler"/);assert.doesNotMatch(picked,/data-key="maker"|data-key="payoff"/);
 assert.match(context.commanderPathMarkup("Tokens","",[],{},false),/No verified examples loaded/);
});
