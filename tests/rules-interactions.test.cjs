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
