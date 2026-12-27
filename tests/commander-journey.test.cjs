const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("app.js","utf8"),extract=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const esc=x=>String(x).replace(/[&<>"]/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[x]));
const ctx=vm.createContext({o:esc,m:{next:"<svg></svg>"},directoryColorComboLabel:()=> "White",commanderDetailKey:c=>c.sid,
 commanderEligibility:c=>c.legal==="legal"?"solo":"",commanderBuildButton:c=>'<button>Build '+esc(c.n)+'</button>',
 exactArtworkPrinting:id=>/^[\da-f-]{36}$/.test(id),commanderMatchesFilters:(card,filter)=>!filter.colors||card.ci.join("")===filter.colors,
 We:(id,type)=>"https://cards.scryfall.io/"+type+"/"+id+".jpg"});
vm.runInContext(extract("function commanderOracleText(","function commanderTags(")+extract("const commanderPathRoles=","const commanderFilters=")+extract("const commanderJourneyNames=","function bindCommanderBrowse("),ctx);
const row=(n,name,ot,eligibility="solo",ci=["W"])=>{const sid="88888888-8888-4888-8888-"+String(n).padStart(12,"0");return {card:{sid,oid:sid,n:name,ot,ci,legal:"legal",mv:3,mc:"{2}{W}",usd:2.5},eligibility}};
const rows=[row(1,"Adeline, Resplendent Cathar","Whenever you attack, create a 1/1 white creature token."),row(2,"Myrel, Shield of Argive","Whenever you attack, create tokens."),row(3,"Abdel Adrian, Gorion's Ward","Create a token."),row(4,"Mondrak, Glory Dominus","If tokens would be created, twice that many tokens are created instead."),row(5,"Bennie Bracks, Zoologist","If you created a token this turn, draw a card."),row(6,"Ineligible","Create a token.","preview"),row(7,"Wrong identity","Create a token.","solo",["W","B"])];
const state={colors:"W",strategy:"Tokens",role:"",view:"discover",editing:false,saved:new Map(),pairs:[]};
test("editorial first screen and every token role use exact public-card evidence",()=>{
 const html=ctx.commanderJourneyMarkup(rows,state,false,false);
 for(const title of ["Find your commander","White only · Tokens","Create your army","Other token engines","Multiply your tokens","Get rewarded for tokens","Legal pairings"])assert(html.includes(title),title);
 assert.match(html,/art_crop/);assert.match(html,/\$2\.50/);
 assert.doesNotMatch(html,/Ineligible|Wrong identity/);
 for(const {card} of rows.slice(0,5))assert(html.includes(card.n));
 const selected=ctx.commanderJourneyMarkup(rows,{...state,role:"doublers"},false,false);
 assert.match(selected,/Mondrak/);assert.doesNotMatch(selected,/Adeline|Bennie/);
});
test("shortlist and legal pairing views do not omit the decision evidence",()=>{
 const shortlist=ctx.commanderJourneyMarkup(rows,{...state,view:"shortlist",saved:new Map(rows.slice(0,2).map(r=>[r.card.sid,r.card]))},false,false);
 assert.match(shortlist,/What changes between them/);assert.match(shortlist,/Build Adeline/);assert.match(shortlist,/Build Myrel/);
 assert.match(ctx.commanderJourneyMarkup([],state,false,true),/Catalog unavailable/i);
 const pairs=ctx.commanderJourneyMarkup(rows,{...state,view:"pairs",pairs:[[rows[0].card,rows[1].card,{label:"Verified rule"}]]},false,false);
 assert.match(pairs,/Verified rule/);
});
