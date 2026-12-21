const {test} = require("node:test");
const assert = require("node:assert/strict");
const {triggerOrder,gandalfTriggers} = require("../rules-interactions");
const snapshot = require("../rules5.json");
const oracle = "If a legendary permanent or an artifact entering or leaving the battlefield causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.";

test("orders triggers for the same controller, turn order, and the two passes",()=>{
  function check(seatA,groupA,seatB,groupB,expected){
    assert.equal(triggerOrder(snapshot,{seatA,groupA,seatB,groupB}).title,expected);
  }
  check(0,"ordinary",3,"ordinary","Trigger B resolves ahead of trigger A");
  check(5,"ordinary",2,"ordinary","Trigger A resolves ahead of trigger B");
  check(2,"ordinary",2,"ordinary","The controller chooses the order");
  check(1,"triggering",1,"ordinary","Trigger A resolves ahead of trigger B");
  check(0,"triggering",7,"ordinary","Trigger A resolves ahead of trigger B");
  check(1,"triggering",3,"triggering","Trigger B resolves ahead of trigger A");
  assert.match(triggerOrder(snapshot,{seatA:NaN,seatB:2,groupA:"ordinary",groupB:"ordinary"}).error,/Choose both/);
  assert.match(triggerOrder({sha256:"changed"},{}).error,/need[s]? review/);
});

test("Gandalf adds one only for a qualifying event and a permanent you control",()=>{
  for(const event of ["enter","leave"])for(const qualifying of ["yes","no"])for(const controls of ["yes","no"]){
    const result=gandalfTriggers(snapshot,oracle,{event,qualifying,controls});
    assert.equal(result.title,qualifying==="yes"&&controls==="yes"?"The ability triggers twice":"The ability triggers once");
    assert.equal(result.citations.includes("603.10a"),event==="leave");
  }
  const facts={event:"leave",qualifying:"yes",controls:"yes"};
  assert.match(gandalfTriggers(snapshot,null,facts).error,/could not be verified/);
  assert.match(gandalfTriggers(snapshot,oracle.replace("an additional time","two additional times"),facts).error,/could not be verified/);
  assert.match(gandalfTriggers({sha256:"changed"},oracle,facts).error,/need[s]? review/);
});

const {triggerGroups,targetCheck}=require("../rules-interactions");

test("Stack keeps both APNAP passes distinct and matches the two-trigger checker",()=>{
  const players=["You","Opponent 1","Opponent 2","Opponent 3"];
  for(const active of players)for(const a of players)for(const b of players){
    for(const groupA of ["ordinary","triggering"])for(const groupB of ["ordinary","triggering"]){
      const seat=player=>(players.indexOf(player)-players.indexOf(active)+players.length)%players.length;
      const A={id:"A",ctrl:a,tg:groupA},B={id:"B",ctrl:b,tg:groupB};
      const result=triggerOrder(snapshot,{seatA:seat(a),seatB:seat(b),groupA,groupB});
      const groups=triggerGroups([A,B],players,active);
      if(a===b&&groupA===groupB)assert.equal(groups.length,1);
      else assert.match(result.title,new RegExp("^Trigger "+groups[1][0].id));
    }
  }
  assert.equal(triggerGroups([{ctrl:"You",tg:1}],players,"You"),null);
});

test("Target legality checks all illegal, mixed, legal, unknown, and excluded spells",()=>{
  const result=(legal,total=2,kind="instant-sorcery-ability")=>targetCheck(snapshot,{kind,total,legal});
  assert.equal(result(0).title,"It does not resolve");
  for(const legal of [1,2])assert.equal(result(legal).title,"It passes the target check");
  for(const legal of [NaN,3,-1,.5])assert.match(result(legal).error,/Enter the total/);
  assert.match(result(0,0).error,/Enter the total/);
  assert.match(result(0,1,"permanent").error,/Permanent spells/);
  assert.match(targetCheck({sha256:"changed"},{}).error,/need[s]? review/);
});

test("An intervening if is checked at the event and again on resolution",()=>{
  const {interveningIf}=require("../rules-interactions");
  assert.equal(interveningIf(snapshot,{atEvent:"false",atResolution:"true"}).title,"The ability never triggers");
  assert.equal(interveningIf(snapshot,{atEvent:"true",atResolution:"false"}).title,"The ability is removed without effect");
  assert.equal(interveningIf(snapshot,{atEvent:"true",atResolution:"true"}).title,"It passes the intervening-if check");
  assert.match(interveningIf(snapshot,{atEvent:"true"}).error,/would resolve/);
  assert.match(interveningIf(snapshot,{}).error,/trigger event/);
  assert.match(interveningIf({sha256:"new"},{}).error,/need review/);
});

test("activated mana abilities require all four conditions under CR 605.1a",()=>{
  const {activatedMana}=require("../rules-interactions");
  const facts={mana:"yes",target:"no",loyalty:"no",library:"no"};
  assert.match(activatedMana(snapshot,facts).title,/resolves immediately/);
  for(const [key,value] of Object.entries(facts)){
    assert.match(activatedMana(snapshot,{...facts,[key]:value==="yes"?"no":"yes"}).title,/uses the stack/);
    assert.match(activatedMana(snapshot,{...facts,[key]:""}).error,/remaining conditions/);
  }
  assert.match(activatedMana({sha256:"changed"},facts).error,/review/);
});

test("guided priority wraps in turn order and stops after all consecutive passes",()=>{
  const {passPriority,targetState,guidesFor}=require("../rules-interactions");
  const game={guided:true,players:["A","B","C"],priority:"B",passes:0};
  for(const holder of ["C","A","B"]){assert(passPriority(game));assert.equal(game.priority,holder)}
  assert.equal(passPriority(game),false);
  game.passes=0;game.pend="Check triggers";assert.equal(passPriority(game),false);
  assert.equal(targetState([{state:"returned"},{state:"legal"}]),"some");
  assert.equal(targetState([{state:"returned"},{state:"illegal"}]),"all-illegal");
  assert.equal(targetState([{state:"returned"},{state:"unchecked"}]),"unchecked");
  assert.deepEqual(guidesFor("I blink it",{sha256:"unreviewed"}),[]);
  assert.deepEqual(guidesFor("How many squirrels?",snapshot),[]);
  for(const [query,id] of [
    ["They bounced my archer in response to its ability", "source"],
    ["If my mana dork taps for green can my opponent do anything?", "mana"],
    ["My creature taps for colorless. Can they respond?", "mana"]
  ])assert(guidesFor(query,snapshot).some(guide=>guide.id===id),query);
  assert(!guidesFor("My opponent bounced my land",snapshot).some(guide=>guide.id==="source"));
  for(const query of ["both enchantments say instead","my pinger dies","when do I get priority","I flicker the creature","do layers matter"]){
    const guides=guidesFor(query,snapshot);
    assert(guides.length,query);
    for(const guide of guides)for(const n of guide.citations)assert(new Map(snapshot.rules).has(n),n);
  }
});

const {describedSpellNames,describedSpellOrder}=require("../rules-interactions");
test("explicit spell response automatically reconstructs order without inferring outcome",()=>{
  const q="I cast Sol Ring, and my opponent casts Counterspell in response. What resolves first?";
  const cards=[{n:"Sol Ring",tl:"Artifact"},{n:"Counterspell",tl:"Instant"}];
  assert.deepEqual(describedSpellNames(q),["Sol Ring","Counterspell"]);
  assert.deepEqual(describedSpellNames("If I cast Sol Ring and my opponent casts Counterspell in response, which spell resolves first?"),["Sol Ring","Counterspell"]);
  const result=describedSpellOrder(q,cards,snapshot);
  assert.deepEqual(result.topFirst.map(c=>c.n),["Counterspell","Sol Ring"]);
  assert.deepEqual(result.citations,["405.2","405.5","117.4","608.1"]);
  assert.deepEqual(cards.map(c=>c.n),["Sol Ring","Counterspell"]);
});
test("automatic stack order fails closed on unknown names, lands, stale rules, ambiguous plays or unknown Oracle",()=>{
  const q="I cast Sol Ring and my opponent casts Counterspell in response. What resolves first?";
  const cards=[{n:"Sol Ring",tl:"Artifact"},{n:"Counterspell",tl:"Instant"}];
  for(const invalid of [
    [{n:"Other",tl:"Artifact"},cards[1]],
    [{...cards[0],tl:"Artifact Land"},cards[1]],
    [{...cards[0],faces:[{},{}]},cards[1]],
    [cards[0],{...cards[1],oracleCached:true}],
    [cards[0]],null
  ])assert.equal(describedSpellOrder(q,invalid,snapshot),null);
  assert.equal(describedSpellOrder(q,cards,{sha256:"new-edition"}),null);
  for(const unsupported of [
    "If Sol Ring and Counterspell trigger at the same time, what resolves first?",
    "I cast Sol Ring and my opponent casts Counterspell. What resolves first?",
    "Can I counter an ability?",
    "I cast Sol Ring and my opponent casts Counterspell in response. What gets countered?",
    "I cast Sol Ring and my opponent casts Counterspell in response. Then I cast Negate. What resolves first?"
  ])assert.equal(describedSpellNames(unsupported),null);
});

test("recognizes natural explicit response chains, preserving exact names and explicit targets",()=>{
  const {describedSpellEvents}=require("../rules-interactions");
  const q="I cast Sol Ring. My opponent responds with Counterspell targeting Sol Ring. I respond with Negate targeting Counterspell. What happens?";
  const events=describedSpellEvents(q);
  assert.deepEqual(events,[{name:"Sol Ring",target:null},{name:"Counterspell",target:"Sol Ring"},{name:"Negate",target:"Counterspell"}]);
  assert.deepEqual(describedSpellNames("What resolves first if I cast Sol Ring, opponent responds with Counterspell?"),["Sol Ring","Counterspell"]);
  assert.deepEqual(describedSpellNames("I cast Gandalf, the White and in response, my opponent casts Counterspell. What happens?"),["Gandalf, the White","Counterspell"]);
  assert.deepEqual(describedSpellNames("I cast Sol Ring. Opponent responds with Counterspell. I respond with Negate. They respond with Dispel. I respond with Swan Song. How does the stack resolve?"),["Sol Ring","Counterspell","Negate","Dispel","Swan Song"]);
  assert.equal(describedSpellNames("I cast Sol Ring. Opponent casts Counterspell. I respond with Negate. What happens?"),null);
  assert.equal(describedSpellNames("I cast Sol Ring and then my opponent may cast Counterspell. What happens?"),null);
  assert.equal(describedSpellNames("I respond with Sol Ring and they cast Counterspell in response. What happens?"),null);
  assert.equal(describedSpellNames("I cast Sol Ring. Opponent responds with Counterspell. I respond with Negate. They respond with Dispel. I respond with Swan Song. They respond with Annul. What happens?"),null);
  const cards=[{n:"Sol Ring",tl:"Artifact"},{n:"Counterspell",tl:"Instant",ot:"Counter target spell."},{n:"Negate",tl:"Instant",ot:"Counter target noncreature spell."}];
  const result=describedSpellOrder(q,cards,snapshot);
  assert.deepEqual(result.topFirst.map(card=>card.n),["Negate","Counterspell","Sol Ring"]);
  assert.deepEqual(result.counter,{spell:"Negate",target:"Counterspell",oracle:"Counter target noncreature spell."});
  assert(result.citations.includes("701.6a"));
  assert.equal(describedSpellOrder(q,cards,snapshot).counter.target,"Counterspell");
  assert.equal(describedSpellOrder(q.replace("targeting Counterspell",""),cards,snapshot).counter,null);
  assert.equal(describedSpellOrder(q.replace("targeting Counterspell","targeting Unknown"),cards,snapshot).counter,null);
  assert.equal(describedSpellOrder(q,[cards[0],{...cards[1],tl:"Creature"},cards[2]],snapshot).counter,null);
  assert.equal(describedSpellOrder(q,[...cards.slice(0,2),{...cards[2],ot:"Counter target spell unless its controller pays {2}."}],snapshot).counter,null);
  assert.equal(describedSpellOrder(q,[...cards.slice(0,2),{...cards[2],oracleCached:true}],snapshot),null);
  const duplicate="I cast Counterspell. They respond with Counterspell. I respond with Negate targeting Counterspell. What happens?";
  assert.equal(describedSpellOrder(duplicate,[cards[1],cards[1],cards[2]],snapshot).counter,null);
});
test("common fully specified rules questions get a cited answer while ambiguous and stale cases abstain",()=>{
  const {directRulesQuestion}=require("../rules-interactions");
  const pairs=[
    ["Who gets priority after a spell resolves?","The active player gets priority"],
    ["Can I respond to an activated mana ability?","Mana abilities resolve immediately"],
    ["Does removing the source stop its triggered ability on the stack?","Removing the source doesn't remove its ability"],
    ["What happens if an indestructible creature has zero toughness?","Zero toughness puts the creature in the graveyard"],
    ["Can I move my commander to the command zone after it dies?","Yes, if it actually went to the graveyard"]
  ];
  const rules=new Map(snapshot.rules);
  for(const [query,title] of pairs){
    const result=directRulesQuestion(query,snapshot);
    assert.equal(result?.title,title,query);
    assert(result.detail.length>25);
    for(const n of result.citations)assert(rules.has(n),n);
    assert.equal(directRulesQuestion(query,{sha256:"unreviewed"}),null);
  }
  for(const query of ["Who gets priority after I cast a spell?","Can I respond to the Sol Ring spell?","Can I counter the ability?","Does my commander die if it is exiled?","My creature has zero toughness and something is resolving. Can I save it?"]){
    assert.equal(directRulesQuestion(query,snapshot),null,query);
  }
});

test("scanned-card references require explicit unique context and cannot infer play order",()=>{
 const {describedSpellEvents,cardOverviewIntent}=require("../rules-interactions");
 const q="I cast the first card and my opponent responds with the second card targeting the first card. What happens?";
 assert.deepEqual(describedSpellNames(q,["Sol Ring","Counterspell"]),["Sol Ring","Counterspell"]);
 assert.equal(describedSpellEvents(q,["Sol Ring"]),null);
 assert.equal(describedSpellEvents("I cast this card and they respond with that card. What happens?",["Sol Ring","Counterspell"]),null);
 assert.equal(describedSpellEvents("I scanned the first card and the second card. What happens?",["Sol Ring","Counterspell"]),null);
 assert(cardOverviewIntent("What do these cards do?"));
 assert(cardOverviewIntent("How does Sol Ring work?",[{n:"Sol Ring"}]));
 assert(!cardOverviewIntent("Can I counter Sol Ring?",[{n:"Sol Ring"}]));
});

test("scanned card's simple exact Oracle selects a reviewed answer, not an inferred ability",()=>{
 const {reviewedCardQuestion}=require("../rules-interactions");
 const ring={n:"Sol Ring",tl:"Artifact",ot:"{T}: Add {C}{C}."};
 const counter={n:"Counterspell",tl:"Instant",ot:"Counter target spell."};
 const result=reviewedCardQuestion("Can they respond to tapping this card for mana?",[ring],snapshot);
 assert.equal(result?.title,"This mana ability resolves immediately");
 assert.equal(reviewedCardQuestion("Can this card counter a triggered ability?",[counter],snapshot)?.title,"No — this card counters spells, not abilities");
 for(const query of ["Can they respond to tapping this card for mana?","Can this card counter a triggered ability?"]){
  assert.equal(reviewedCardQuestion(query,[{...ring,oracleCached:true}],snapshot),null);
  assert.equal(reviewedCardQuestion(query,[ring,counter],snapshot),null);
  assert.equal(reviewedCardQuestion(query,[ring],{sha256:"unreviewed"}),null);
 }
 for(const item of [result,reviewedCardQuestion("Can this card counter a triggered ability?",[counter],snapshot)])for(const n of item.citations)assert(new Map(snapshot.rules).has(n),n);
});

test("reviewed everyday table questions: 24 intents, alternate wording and exact citations",()=>{
 const {directRulesQuestion}=require("../rules-interactions");
 const cases=[
  ["Can I block and sac it before damage?","Yes — after blockers, before damage"],
  ["Can I sacrifice my creature after declaring blockers?","Yes — after blockers, before damage"],
  ["Does damage go on the stack?","Combat damage does not use the stack"],
  ["Can I respond to combat damage?","Combat damage does not use the stack"],
  ["Can I cast an instant after attackers are declared?","Yes — when you receive priority"],
  ["Can I activate abilities before combat damage?","Yes — when you receive priority"],
  ["Is a creature still blocked if the blocker dies?","It is still blocked"],
  ["Does a blocked creature still deal damage if all blockers are removed?","It is still blocked"],
  ["Can I respond to a creature being sacrificed as a cost?","No — costs are paid before you can respond"],
  ["Can I interrupt my opponent paying a cost?","No — costs are paid before you can respond"],
  ["Can I respond while a spell is resolving?","No — wait until resolution finishes"],
  ["Can I sacrifice an indestructible creature?","Yes — indestructible does not stop sacrifice"],
  ["Does indestructible prevent sacrifice?","Yes — indestructible does not stop sacrifice"],
  ["Can deathtouch destroy an indestructible creature?","No — deathtouch does not bypass indestructible"],
  ["Can I target my own creature with hexproof?","Yes — your own spells can target it"],
  ["Does hexproof stop board wipes?","Hexproof does not stop nontargeting effects"],
  ["Can I target my own creature with shroud?","No — shroud also stops your own targeting"],
  ["Can I respond to ward?","Ward is a triggered ability, not hexproof"],
  ["Does ward prevent targeting?","Ward is a triggered ability, not hexproof"],
  ["Do tokens trigger death triggers?","Yes — a token can die"],
  ["Do tokens die when they are sacrificed?","Yes — a token can die"],
  ["Can I blink a token?","A token cannot return after leaving the battlefield"],
  ["Do tokens entering attacking count as attacking for attack triggers?","No — entering attacking is not declaring an attacker"],
  ["Can a creature block with summoning sickness?","Yes — summoning sickness does not prevent blocking"],
  ["Does summoning sickness prevent blocking?","Yes — summoning sickness does not prevent blocking"],
  ["Does commander tax apply from hand?","Commander tax applies to casts from the command zone"],
  ["Do copies of spells trigger cast triggers?","A copied spell was not cast"],
  ["Can I respond to an ETB trigger?","Yes, if the ability uses the stack"],
  ["Can my opponent respond to me playing a land?","Playing a land does not use the stack"],
  ["Does a spell resolve if only one target remains legal?","One legal target can be enough"],
  ["How does an intervening if clause work?","An intervening if checks twice"],
  ["Does blinking a creature remove its counters?","Ordinarily, a blinked permanent loses its old counters"],
  ["Do counters remain when a permanent phases out?","Phasing is not a zone change"],
  ["Can a tapped creature block?","Normally, a tapped creature cannot be declared as a blocker"]
 ];
 const map=new Map(snapshot.rules);
 for(const [q,title] of cases){
  const answer=directRulesQuestion(q,snapshot);
  assert.equal(answer?.title,title,q);
  assert(answer.detail.length>40);
  for(const n of answer.citations)assert(map.get(n),q+" "+n);
  assert.equal(directRulesQuestion(q,{sha256:"unreviewed"}),null);
 }
 for(const q of [
  "Can I block and sac it before damage if the attacker has first strike and I already took damage?",
  "Does hexproof stop board wipes? My opponent casts a spell targeting me.",
  "Can I respond to ward with Counterspell?",
  "Can I sacrifice an indestructible creature I don't control?",
  "Do tokens die if Rest in Peace is out?",
  "How does commander tax work with Derevi?",
  "Can I copy an ability with this card?",
  "Does a board wipe kill my commander with indestructible?"
 ])assert.equal(directRulesQuestion(q,snapshot),null,q);
});

test("exact named or ordinal attached card answers distinguish spell types, abilities and protection",()=>{
 const {reviewedCardQuestion,reviewedCardSubjects}=require("../rules-interactions");
 const make=(n,ot,tl="Instant")=>({n,ot,tl});
 const cards=[
   make("Counterspell","Counter target spell."),
   make("Negate","Counter target noncreature spell."),
   make("Stifle","Counter target activated or triggered ability."),
   make("Murder","Destroy target creature."),
   make("Wrath of God","Destroy all creatures.","Sorcery"),
   make("Test Exile","Exile target creature."),
 ];
 const cases=[
  ["Can Negate counter a creature spell?","No — that spell type is not an eligible target","Negate"],
  ["Can I use Negate to counter a noncreature spell?","Yes — it can target that spell type","Negate"],
  ["Can the second card counter a triggered ability?","No — this card counters spells, not abilities","Negate"],
  ["Can Stifle counter an activated ability?","Yes — it can target that kind of ability","Stifle"],
  ["Can Stifle counter a creature spell?","No — this card counters abilities, not spells","Stifle"],
  ["Does Murder affect an indestructible creature?","It cannot destroy an indestructible creature","Murder"],
  ["Does Wrath of God work on a hexproof creature?","Hexproof does not prevent this nontargeting effect","Wrath of God"],
  ["Can Murder target a creature with hexproof?","It depends on who controls the creature","Murder"],
  ["Can Test Exile destroy an indestructible creature?","Exile bypasses indestructible; it does not destroy","Test Exile"]
 ];
 for(const [q,title,name] of cases){
  let answer=reviewedCardQuestion(q,cards,snapshot);
  assert.equal(answer?.title,title,q);
  assert.equal(answer.cardSource.n,name);
  assert(answer.citations.every(n=>new Map(snapshot.rules).has(n)),q);
 }
 assert.deepEqual(reviewedCardSubjects("Can Negate counter a creature spell?"),["Negate"]);
 assert.deepEqual(reviewedCardSubjects("How does Stifle work?"),["Stifle"]);
 assert.deepEqual(reviewedCardSubjects("Can I use Murder on an indestructible creature?"),["Murder"]);
 assert.deepEqual(reviewedCardSubjects("Can this card counter a triggered ability?"),[]);
 assert.deepEqual(reviewedCardSubjects("Can the first card counter a spell?"),[]);
 for(const q of ["Can this card counter a spell?","Can the fifth card counter a spell?","Can Negate counter a creature spell if its text is changed?","Does Murder work on both creatures?"])
  assert.equal(reviewedCardQuestion(q,cards,snapshot),null,q);
 assert.equal(reviewedCardQuestion("Can Negate counter a creature spell?",cards.map(c=>c.n==="Negate"?{...c,oracleCached:true}:c),snapshot),null);
 assert.equal(reviewedCardQuestion("Can Negate counter a creature spell?",cards,{sha256:"changed"}),null);
});

test("natural explicit ordinary APNAP interaction produces conditional top-first order, never guessed turn",()=>{
 const {directRulesQuestion}=require("../rules-interactions");
 const a="My trigger and my opponent's trigger happen at the same time on my turn. Which resolves first?";
 const b="My opponent's trigger and my trigger trigger at the same time on my opponent's turn. What is the stack order?";
 assert.deepEqual(directRulesQuestion(a,snapshot).relativeOrder,["Opponent's triggered ability","Your triggered ability"]);
 assert.deepEqual(directRulesQuestion(b,snapshot).relativeOrder,["Your triggered ability","Opponent's triggered ability"]);
 const c="My trigger and my opponent's trigger happen at the same time. Which resolves first?";
 assert.equal(directRulesQuestion(c,snapshot).relativeOrder,undefined);
 assert.equal(directRulesQuestion(c,snapshot).clarify,"apnap-turn");
 const {clarifyQuestion}=require("../rules-interactions");
 assert.deepEqual(directRulesQuestion(clarifyQuestion("apnap-turn","It’s my turn."),snapshot).relativeOrder,["Opponent's triggered ability","Your triggered ability"]);
 assert.deepEqual(directRulesQuestion(clarifyQuestion("apnap-turn","Opponent’s turn"),snapshot).relativeOrder,["Your triggered ability","Opponent's triggered ability"]);
 assert.equal(clarifyQuestion("apnap-turn","my turn but my trigger causes the other trigger"),null);
 assert.equal(clarifyQuestion(null,"my turn"),null);
 assert.equal(directRulesQuestion(a,{sha256:"unreviewed"}),null);
 assert.equal(directRulesQuestion("My trigger and my opponent's trigger happen at the same time on my turn but one triggers another. Which resolves first?",snapshot),null);
});
test("Gandalf and token attack distinctions require exact fresh Oracle and explicit events",()=>{
 const {reviewedCardQuestion,reviewedCardSubjects}=require("../rules-interactions");
 const gandalf={n:"Gandalf the White",tl:"Legendary Creature",ot:"Flash\n"+oracle};
 const adeline={n:"Adeline, Resplendent Cathar",tl:"Legendary Creature",ot:"Whenever you attack, for each opponent, create a 1/1 white Human creature token that’s tapped and attacking that player or a planeswalker they control."};
 const cards=[gandalf,adeline];
 const q="Does Gandalf the White double my triggers when an artifact enters?";
 assert.equal(reviewedCardQuestion(q,cards,snapshot)?.title,"Gandalf adds one qualifying trigger");
 assert.equal(reviewedCardQuestion("Does Gandalf the White double my opponent's triggers when a legendary creature enters?",cards,snapshot)?.title,"Gandalf adds no trigger for that event");
 assert.equal(reviewedCardQuestion("Does Gandalf the White double cast triggers?",cards,snapshot)?.title,"No — Gandalf does not double a cast trigger");
 assert.equal(reviewedCardQuestion("Do tokens from Adeline, Resplendent Cathar trigger attack triggers?",cards,snapshot)?.title,"No — those tokens entered attacking");
 assert.deepEqual(reviewedCardSubjects(q),["Gandalf the White"]);
 assert.equal(reviewedCardQuestion(q,[{...gandalf,oracleCached:true}],snapshot),null);
 assert.equal(reviewedCardQuestion(q,[{...gandalf,ot:oracle.replace("an additional time","two additional times")}],snapshot),null);
 assert.equal(reviewedCardQuestion("Does Gandalf the White double my triggers when a creature enters?",cards,snapshot),null);
});

test("two-card questions distinguish token replacement from trigger doubling using both exact live texts",()=>{
 const {reviewedCardQuestion,reviewedCardSubjects}=require("../rules-interactions");
 const gandalf={n:"Gandalf the White",tl:"Legendary Creature",ot:oracle};
 const adeline={n:"Adeline, Resplendent Cathar",tl:"Legendary Creature",ot:"Vigilance\nWhenever you attack, for each opponent, create a 1/1 white Human creature token that’s tapped and attacking that player or a planeswalker they control."};
 const procession={n:"Anointed Procession",tl:"Enchantment",ot:"If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead."};
 const q="Does Anointed Procession double Adeline, Resplendent Cathar's tokens?";
 const a=reviewedCardQuestion(q,[procession,adeline],snapshot);
 assert.equal(a?.title,"Two attacking tokens per opponent");
 assert.deepEqual(a.cardSources.map(c=>c.n),[procession.n,adeline.n]);
 assert.deepEqual(reviewedCardSubjects(q),[procession.n,adeline.n]);
 assert.equal(reviewedCardQuestion("Does the first card double the second card's tokens?",[procession,adeline],snapshot)?.title,a.title);
 assert.equal(reviewedCardQuestion("Does Gandalf the White double Adeline's attack trigger?",[gandalf,adeline],snapshot)?.title,"No — Gandalf does not double Adeline's attack trigger");
 assert.equal(reviewedCardQuestion("How many tokens does Adeline make with Anointed Procession against three opponents?",[procession,adeline],snapshot)?.title,"Adeline creates 6 tokens with Anointed Procession");
 assert.equal(reviewedCardQuestion("I have Adeline and Anointed Procession. If I attack, how many tokens do I get?",[procession,adeline],snapshot)?.title,"Two attacking tokens per opponent");
 assert.equal(reviewedCardQuestion("I control Anointed Procession and Adeline, Resplendent Cathar. When I attack, how many tokens do I get with three opponents?",[procession,adeline],snapshot)?.title,"Adeline creates 6 tokens with Anointed Procession");
 assert.deepEqual(reviewedCardSubjects("I have Adeline and Anointed Procession. If I attack, how many tokens do I get?"),["Adeline","Anointed Procession"]);
 assert.equal(reviewedCardQuestion(q,[procession,{...adeline,oracleCached:true}],snapshot),null);
 assert.equal(reviewedCardQuestion(q,[procession,{...adeline,ot:"Whenever you attack, create two tokens."}],snapshot),null);
 assert.equal(reviewedCardQuestion(q,[procession],snapshot),null);
 assert.equal(reviewedCardQuestion(q,[procession,adeline],{sha256:"changed"}),null);
 assert.equal(reviewedCardQuestion("Does Anointed Procession double Adeline's tokens if I don't control Anointed Procession?",[procession,adeline],snapshot),null);
});

test("direct board wipe protection, exile, equipment and first strike windows are accurately bounded",()=>{
 const {directRulesQuestion}=require("../rules-interactions");
 const by=new Map(snapshot.rules);
 const answers=[
 ["Does ward stop board wipes?","Ward does not stop a nontargeting board wipe"],
 ["Can I exile an indestructible creature?","Yes — indestructible does not prevent exile"],
 ["Does protection from everything stop board wipes?","Protection does not prevent every board wipe"],
 ["Can I equip a creature at instant speed?","Ordinary equip is sorcery-speed and uses the stack"],
 ["Can I respond after first strike damage?","Yes — between the two combat damage steps"],
 ["Can I sacrifice a tapped creature?","Yes — tapping does not prevent sacrifice"]];
 for(const [q,title] of answers){const a=directRulesQuestion(q,snapshot);assert.equal(a?.title,title,q);assert(a.citations.every(n=>by.has(n)),q)}
 assert.equal(directRulesQuestion("Can I sacrifice a tapped creature with this specific cost that says untapped?",snapshot),null);
 assert.equal(directRulesQuestion(answers[0][0],{sha256:"different"}),null);
});

test("counter two exact named or scanned cards without guessing game zone or face",()=>{
 const {reviewedCardQuestion,reviewedCardSubjects}=require("../rules-interactions");
 const negate={n:"Negate",tl:"Instant",ot:"Counter target noncreature spell."};
 const sol={n:"Sol Ring",tl:"Artifact",ot:"{T}: Add {C}{C}."};
 const bear={n:"Grizzly Bears",tl:"Creature — Bear",ot:"A test fixture"};
 const forest={n:"Forest",tl:"Basic Land — Forest",ot:"({T}: Add {G}.)"};
 const q="Can Negate counter Sol Ring?";
 assert.deepEqual(reviewedCardSubjects(q),["Negate","Sol Ring"]);
 assert.equal(reviewedCardQuestion(q,[negate,sol],snapshot)?.title,"Eligible target — if the spell can be countered");
 assert.equal(reviewedCardQuestion("Can Negate counter Grizzly Bears?",[negate,bear],snapshot)?.title,"No — that spell type is not an eligible target");
 assert.equal(reviewedCardQuestion("Can Negate counter Sol Ring on the battlefield?",[negate,sol],snapshot)?.title,"No — a permanent on the battlefield is not a spell");
 assert.equal(reviewedCardQuestion("Can Negate counter Forest?",[negate,forest],snapshot)?.title,"No — playing a land is not casting a spell");
 assert.equal(reviewedCardQuestion("Can the second card counter the first card?",[sol,negate],snapshot)?.title,"Eligible target — if the spell can be countered");
 assert.equal(reviewedCardQuestion(q,[negate,{...sol,tl:"Artifact // Land",faces:[{},{}]}],snapshot),null);
 assert.equal(reviewedCardQuestion(q,[negate,{...sol,oracleCached:true}],snapshot),null);
 assert.equal(reviewedCardQuestion(q,[negate],snapshot),null);
 assert.equal(reviewedCardQuestion("Can Negate counter Supreme Verdict?",[negate,{n:"Supreme Verdict",tl:"Sorcery",ot:"This spell can’t be countered.\nDestroy all creatures."}],snapshot)?.title,"No — it cannot be countered");
 assert.equal(reviewedCardQuestion("Can Negate counter Supreme Verdict on the battlefield?",[negate,{n:"Supreme Verdict",tl:"Sorcery",ot:"This spell can’t be countered.\nDestroy all creatures."}],snapshot),null);
});

test("automatic commander tax count and same-box clarification plus practical commander and summoning rules",()=>{
 const {directRulesQuestion,clarifyQuestion}=require("../rules-interactions");
 const by=new Map(snapshot.rules);
 const first=directRulesQuestion("How much commander tax do I pay?",snapshot);
 assert.equal(first?.clarify,"commander-tax-count");
 assert.equal(directRulesQuestion(clarifyQuestion(first.clarify,"twice."),snapshot)?.title,"Add 4 generic mana");
 assert.equal(directRulesQuestion(clarifyQuestion(first.clarify,"0"),snapshot)?.title,"No commander tax yet");
 assert.equal(clarifyQuestion(first.clarify,"I cast it twice from hand"),null);
 assert.equal(clarifyQuestion(first.clarify,"-2"),null);
 assert.equal(clarifyQuestion(null,"2"),null);
 const cases=[
 ["Can I put my commander in the command zone after it is exiled?","Yes — after it enters exile"],
 ["Can I put my commander in the command zone instead of my hand?","Yes — you may replace the hand or library move"],
 ["Can I sacrifice a summoning sick creature?","Yes — summoning sickness does not prevent sacrifice"],
 ["Can I tap a summoning sick creature for convoke?","Yes — summoning-sick creatures can convoke"],
 ["Can I use a summoning sick creature to crew a vehicle?","Yes — summoning-sick creatures can crew"],
 ["Can I equip a creature with shroud?","No — ordinary equip targets the creature"]];
 for(const [q,title] of cases){const a=directRulesQuestion(q,snapshot);assert.equal(a?.title,title,q);assert(a.citations.every(n=>by.has(n)),q)}
 assert.equal(directRulesQuestion("How much commander tax do I pay after I cast my commander from my hand 2 times?",snapshot),null);
});

test("scan-only two-card context offers unique verified conditional interaction, never inferred stack",()=>{
 const {automaticPair}=require("../rules-interactions");
 const sol={n:"Sol Ring",tl:"Artifact",ot:"{T}: Add {C}{C}."};
 const counter={n:"Counterspell",tl:"Instant",ot:"Counter target spell."};
 const a=automaticPair([sol,counter],snapshot);
 assert.equal(a?.title,"Eligible target — if the spell can be countered");
 assert.equal(a.automaticPair,true);
 assert.equal(a.relativeOrder,undefined);
 assert.equal(automaticPair([sol],snapshot),null);
 assert.equal(automaticPair([sol,counter,{...counter,n:"Negate",ot:"Counter target noncreature spell."}],snapshot),null);
 assert.equal(automaticPair([counter,{...counter,n:"Negate",ot:"Counter target noncreature spell."}],snapshot),null);
 assert.equal(automaticPair([sol,{...counter,oracleCached:true}],snapshot),null);
 assert.equal(automaticPair([sol,counter],{sha256:"changed"}),null);
});

test("multi-card scan context surfaces only independently verified conditional pairs",()=>{
 const {automaticPairs}=require("../rules-interactions");
 const sol={n:"Sol Ring",tl:"Artifact",ot:"{T}: Add {C}{C}."};
 const counter={n:"Counterspell",tl:"Instant",ot:"Counter target spell."};
 const negate={n:"Negate",tl:"Instant",ot:"Counter target noncreature spell."};
 const pairs=automaticPairs([sol,counter,negate],snapshot);
 assert.equal(pairs.length,2);
 assert(pairs.every(p=>p.automaticPair&&!p.relativeOrder&&p.cardSources.length===2));
 assert.deepEqual(automaticPairs([sol,counter],{sha256:"changed"}),[]);
 assert.equal(automaticPairs([sol,{...counter,oracleCached:true},negate],snapshot).length,1);
});

test("explicit counterspell chains conditionally remove known targets and stop at unmodeled effects",()=>{
 const cards=[{n:"Sol Ring",tl:"Artifact",ot:"{T}: Add {C}{C}."},{n:"Counterspell",tl:"Instant",ot:"Counter target spell."},{n:"Negate",tl:"Instant",ot:"Counter target noncreature spell."}];
 const question="I cast Sol Ring. My opponent responds with Counterspell targeting Sol Ring. I respond with Negate targeting Counterspell. What happens next?";
 let result=describedSpellOrder(question,cards,snapshot);
 assert.deepEqual(result.chain.map(({kind,spell,target})=>({kind,spell,target})),[
  {kind:"counter",spell:"Negate",target:"Counterspell"},{kind:"check",spell:"Sol Ring",target:undefined}
 ]);
 assert(result.citations.includes("608.2b"));
 assert.equal(describedSpellOrder(question.replace("targeting Counterspell",""),cards,snapshot).chain,undefined);
 assert.equal(describedSpellOrder(question,[...cards.slice(0,2),{...cards[2],ot:"Counter target spell unless its controller pays {2}."}],snapshot).chain,undefined);
 const cannot=[cards[0],{...cards[1],ot:"This spell can’t be countered.\nCounter target spell."},cards[2]];
 const resisted=describedSpellOrder(question,cannot,snapshot);
 assert.equal(resisted.counter.uncounterable,true);
 assert.deepEqual(resisted.chain.map(({kind,spell,target})=>({kind,spell,target})),[{kind:"resists",spell:"Negate",target:"Counterspell"},{kind:"check",spell:"Counterspell",target:undefined}]);
 assert.equal(describedSpellOrder(question,[cards[0],{...cards[1],ot:"This spell can’t be countered if you control an Island.\nCounter target spell."},cards[2]],snapshot).chain,undefined);
 assert.equal(describedSpellOrder(question,[{...cards[0],ot:""},cards[1],cards[2]],snapshot).chain,undefined);
 assert.deepEqual(describedSpellOrder(question,[{...cards[0],ot:"",oracleTextVerified:true},cards[1],cards[2]],snapshot).chain.map(step=>step.kind),["counter","check"]);
 const four=[...cards,{n:"Dispel",tl:"Instant",ot:"Counter target instant spell."}];
 result=describedSpellOrder("I cast Sol Ring. They respond with Counterspell targeting Sol Ring. I respond with Negate targeting Counterspell. They respond with Dispel targeting Negate. What happens?",four,snapshot);
 assert.deepEqual(result.chain.map(({kind,spell,target})=>({kind,spell,target})),[
  {kind:"counter",spell:"Dispel",target:"Negate"},{kind:"counter",spell:"Counterspell",target:"Sol Ring"}
 ]);
 result=describedSpellOrder("I cast Sol Ring. They respond with Counterspell targeting Sol Ring. I respond with Negate targeting Sol Ring. Walk me through the stack.",cards,snapshot);
 assert.deepEqual(result.chain.map(({kind,spell,target})=>({kind,spell,target})),[
  {kind:"counter",spell:"Negate",target:"Sol Ring"},{kind:"illegal",spell:"Counterspell",target:"Sol Ring"}
 ]);
});

test("the exact reviewed token replacement wording extends to other verified single-face permanents",()=>{
 const {reviewedCardQuestion,automaticPair}=require("../rules-interactions");
 const adeline={n:"Adeline, Resplendent Cathar",tl:"Legendary Creature — Human Knight",ot:"Whenever you attack, for each opponent, create a 1/1 white Human creature token that’s tapped and attacking that player or a planeswalker they control."};
 const mondrak={n:"Mondrak, Glory Dominus",tl:"Legendary Creature — Phyrexian Horror",ot:"If one or more tokens would be created under your control, twice that many of those tokens are created instead."};
 const question="How many tokens does Adeline make with Mondrak, Glory Dominus against three opponents?";
 const answer=reviewedCardQuestion(question,[adeline,mondrak],snapshot);
 assert.equal(answer?.title,"Adeline creates 6 tokens with Mondrak, Glory Dominus");
 assert.equal(automaticPair([adeline,mondrak],snapshot)?.title,"Two attacking tokens per opponent");
 assert.match(answer.detail,/If you control Mondrak, Glory Dominus and it has this ability/);
 for(const altered of [{...mondrak,oracleCached:true},{...mondrak,tl:"Instant"},{...mondrak,tl:"Creature // Land",faces:[{},{}]},{...mondrak,ot:mondrak.ot.replace("twice","three times")}])assert.equal(reviewedCardQuestion(question,[adeline,altered],snapshot),null);
 const reversed=reviewedCardQuestion("I control Adeline and Mondrak. If I attack, how many tokens do I get?",[adeline,mondrak],snapshot);
 assert.equal(reversed?.title,"Two attacking tokens per opponent");
});

test("basic land intrinsic mana, reviewed complete reminder and companion instructions, and named overview intent",()=>{
 const {reviewedCardQuestion,namedCardOverview,cardOverviewIntent,guidesFor}=require("../rules-interactions");
 const forest={n:"Forest",tl:"Basic Land — Forest",ot:"({T}: Add {G}.)"};
 for(const question of ["Does tapping Forest for mana use the stack?","Can my opponent respond when I tap Forest for mana?","Can I counter Forest's mana ability?"]){
   const answer=reviewedCardQuestion(question,[forest],snapshot);
   assert.equal(answer?.title,"This mana ability resolves immediately");
   assert(answer.citations.includes("305.6"));
   assert.match(answer.detail,/special action, not casting a spell/);
 }
 assert.equal(reviewedCardQuestion("Does tapping Forest for mana use the stack?",[{...forest,oracleCached:true}],snapshot),null);
 assert.equal(reviewedCardQuestion("Does tapping Forest for mana use the stack?",[{...forest,ot:"Something else."}],snapshot),null);
 const stifle={n:"Stifle",tl:"Instant",ot:"Counter target activated or triggered ability. (Mana abilities can't be targeted.)"};
 const wrath={n:"Wrath of God",tl:"Sorcery",ot:"Destroy all creatures. They can’t be regenerated."};
 const swords={n:"Swords to Plowshares",tl:"Instant",ot:"Exile target creature. Its controller gains life equal to its power."};
 const path={n:"Path to Exile",tl:"Instant",ot:"Exile target creature. Its controller may search their library for a basic land card, put that card onto the battlefield tapped, then shuffle."};
 assert.equal(reviewedCardQuestion("Can Stifle counter a triggered ability?",[stifle],snapshot)?.title,"Yes — it can target that kind of ability");
 assert.equal(reviewedCardQuestion("Can Stifle counter a spell?",[stifle],snapshot)?.title,"No — this card counters abilities, not spells");
 assert.equal(reviewedCardQuestion("Does Wrath of God work on an indestructible creature?",[wrath],snapshot)?.title,"It cannot destroy an indestructible creature");
 assert.equal(reviewedCardQuestion("Does Wrath of God work on a hexproof creature?",[wrath],snapshot)?.title,"Hexproof does not prevent this nontargeting effect");
 for(const card of [swords,path]){
  assert.equal(reviewedCardQuestion("Does "+card.n+" work on an indestructible creature?",[card],snapshot)?.title,"Exile bypasses indestructible; it does not destroy");
  assert.equal(reviewedCardQuestion("Can "+card.n+" target a creature with hexproof?",[card],snapshot)?.title,"It depends on who controls the creature");
  assert.equal(reviewedCardQuestion("Does "+card.n+" work on an indestructible creature?",[{...card,ot:card.ot+" Except if it's blue."}],snapshot),null);
 }
 assert(namedCardOverview("What does Forest do?",forest));
 assert(!namedCardOverview("What do these cards do?",forest));
 assert(!cardOverviewIntent("What does Forest do?",[forest,swords]));
 assert(guidesFor("Does this mana ability use the stack?",snapshot).every(guide=>guide.choices.every(([label,detail])=>!label.includes("artifact spell")&&!detail.includes("artifact spell"))));
});

test("everyday timing and lifecycle questions state bounded rule facts and abstain from unmodeled card scenarios",()=>{
 const {directRulesQuestion}=require("../rules-interactions");
 const cases=[
  ["Can I cast an instant on my opponent's turn?","You can cast an instant whenever you have priority"],
  ["Can I cast a sorcery in response?","Normally, only during your main phase with an empty stack"],
  ["Does lifelink use the stack?","Lifelink is not a triggered ability"],
  ["Can I activate a planeswalker's loyalty ability at instant speed?","Ordinarily, loyalty abilities are main-phase actions"],
  ["Can I respond to the legend rule?","No — the legend rule does not use the stack"],
  ["Does the draw for turn use the stack?","The regular draw-step draw does not use the stack"],
  ["If I blink my commander, can I move it to the command zone?","It depends on whether it is still exiled at the next check"],
  ["If my spell is countered, do I get my mana back?","No — paid costs are not refunded"]
 ];
 for(const [q,title] of cases){const actual=directRulesQuestion(q,snapshot);assert.equal(actual?.title,title,q);for(const n of actual.citations)assert(snapshot.rules.some(r=>r[0]===n),n)}
 for(const q of ["Can I cast a sorcery in response with Gandalf the White?","Can I respond to the legend rule with Stifle?","Does Sol Ring trigger lifelink?","Can I activate a planeswalker's loyalty ability with an Oath in play?"])assert.equal(directRulesQuestion(q,snapshot),null,q);
});

test("explicit same-box follow-up extends only the last verified described scenario and keeps its facts",()=>{
 const {extendDescribedSpellQuestion,describedSpellEvents}=require("../rules-interactions");
 const base="I cast Sol Ring. My opponent responds with Counterspell targeting Sol Ring. What happens?";
 const q=extendDescribedSpellQuestion(base,"What if I respond with Negate targeting Counterspell?");
 assert.deepEqual(describedSpellEvents(q),[{name:"Sol Ring",target:null},{name:"Counterspell",target:"Sol Ring"},{name:"Negate",target:"Counterspell"}]);
 assert.deepEqual(describedSpellEvents(extendDescribedSpellQuestion("What resolves first if I cast Sol Ring and opponent responds with Counterspell?","Then I respond with Negate.")),[{name:"Sol Ring",target:null},{name:"Counterspell",target:null},{name:"Negate",target:null}]);
 for(const reply of ["What happens next?","What if I cast Negate?","Then it resolves and I cast Negate.","Then I respond with Negate. They respond with Dispel.","What if Sol Ring is destroyed?"])assert.equal(extendDescribedSpellQuestion(base,reply),null,reply);
 assert.equal(extendDescribedSpellQuestion("What does Sol Ring do?","Then I respond with Negate."),null);
});

test("typed card lists require a unique complete catalog partition and imply no play",()=>{
 const {typedCardList}=require("../rules-interactions");
 const catalog=new Map(["Sol Ring","Counterspell","Negate","Sword of Fire and Ice","Anointed Procession","Adeline, Resplendent Cathar","Fire","Ice","Fire and Ice","Lightning Bolt"].map(n=>[n.toLowerCase(),n]));
 catalog.set("adeline","Adeline, Resplendent Cathar");
 const resolve=n=>catalog.get(n.toLowerCase());
 assert.deepEqual(typedCardList("I have Adeline and Anointed Procession",resolve),["Adeline, Resplendent Cathar","Anointed Procession"]);
 assert.deepEqual(typedCardList("Sol Ring + Counterspell + Negate",resolve),["Sol Ring","Counterspell","Negate"]);
 assert.deepEqual(typedCardList("Sword of Fire and Ice and Sol Ring",resolve),["Sword of Fire and Ice","Sol Ring"]);
 assert.equal(typedCardList("Sword of Fire and Ice",resolve),null);
 assert.equal(typedCardList("Fire and Ice and Sol Ring",resolve),null);
 assert.equal(typedCardList("Sol Ring and something unknown",resolve),null);
 assert.equal(typedCardList("Sol Ring and Sol Ring",resolve),null);
 assert.equal(typedCardList("I cast Sol Ring and Negate in response",resolve),null);
 assert.equal(typedCardList("Sol Ring and Counterspell and Negate and Adeline and Anointed Procession and Lightning Bolt",resolve),null);
});

test("combined token replacements calculate only a fully reviewed stated combination",()=>{
 const {reviewedCardQuestion,tokenCombinationIntent}=require("../rules-interactions");
 const adeline={n:"Adeline, Resplendent Cathar",tl:"Legendary Creature — Human Knight",ot:"Whenever you attack, for each opponent, create a 1/1 white Human creature token that’s tapped and attacking that player or a planeswalker they control."};
 const procession={n:"Anointed Procession",tl:"Enchantment",ot:"If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead."};
 const mondrak={n:"Mondrak, Glory Dominus",tl:"Legendary Creature — Phyrexian Horror",ot:"If one or more tokens would be created under your control, twice that many of those tokens are created instead."};
 const q="How many tokens does Adeline make with Anointed Procession and Mondrak against three opponents?";
 assert.deepEqual(tokenCombinationIntent(q),{source:"Adeline",modifiers:"Anointed Procession and Mondrak",opponents:"three"});
 const r=reviewedCardQuestion(q,[adeline,procession,mondrak],snapshot);
 assert.equal(r.title,"Adeline creates 12 attacking tokens");
 assert.deepEqual(r.cardSources.map(c=>c.n),[adeline.n,procession.n,mondrak.n]);
 assert.match(r.detail,/one Adeline attack trigger/);
 assert.equal(reviewedCardQuestion(q,[adeline,procession,{...mondrak,oracleCached:true}],snapshot),null);
 assert.equal(reviewedCardQuestion(q,[adeline,procession,{...mondrak,ot:"If you control a Plains, create twice that many tokens."}],snapshot),null);
 assert.equal(reviewedCardQuestion(q,[adeline,procession],snapshot),null);
 assert.equal(reviewedCardQuestion(q,[adeline,procession,mondrak],{sha256:"unknown"}),null);
 assert.equal(reviewedCardQuestion("How many tokens does Adeline make with Anointed Procession and Mondrak?",[adeline,procession,mondrak],snapshot).title,"4 attacking tokens per opponent");
});
test("additional everyday questions are exact, rule-grounded and do not infer play outcomes",()=>{
 const {directRulesQuestion}=require("../rules-interactions");
 const cases=[
  ["Can I tap a summoning sick creature for mana?","Normally, no — its own tap-symbol ability is restricted"],
  ["Can I respond to a replacement effect?","Replacement effects do not use the stack"],
  ["Who chooses the order of replacement effects?","The affected player or object's controller chooses"],
  ["Does exiling a creature trigger death triggers?","No — exile is not dying"],
  ["Can I sac my creature in response to removal?","Yes — with a legal sacrifice outlet and priority"]
 ];
 for(const [q,title] of cases){const r=directRulesQuestion(q,snapshot);assert.equal(r.title,title);for(const n of r.citations)assert(snapshot.rules.some(([number])=>number===n),n)}
 assert.equal(directRulesQuestion("Can I tap Adeline for mana if my opponent casts Negate?",snapshot),null);
});
