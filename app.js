/* Evercraft prototype v1. Static, no network calls, no storage of anything personal. */
(function(){
"use strict";
var D=window.EC, app=document.getElementById('app');
var DECK_NAME='Gandalf: Kingmaking and Betrayal';
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function money(v){return '$'+v.toFixed(2)}
var P='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
var I={
 back:P+'<path d="m15 18-6-6 6-6"/></svg>', next:P+'<path d="m9 18 6-6-6-6"/></svg>',
 x:P+'<path d="M18 6 6 18M6 6l12 12"/></svg>', plus:P+'<path d="M12 5v14M5 12h14"/></svg>', minus:P+'<path d="M5 12h14"/></svg>',
 grid:P+'<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="9" rx="1.5"/><rect x="3" y="15" width="7" height="6" rx="1.5"/><rect x="14" y="15" width="7" height="6" rx="1.5"/></svg>',
 chart:P+'<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>', down:P+'<path d="m6 9 6 6 6-6"/></svg>',
 search:P+'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>', check:P+'<path d="M20 6 9 17l-5-5"/></svg>',
 swap:P+'<path d="M7 4 3 8l4 4"/><path d="M3 8h13"/><path d="m17 20 4-4-4-4"/><path d="M21 16H8"/></svg>',
 arrow:P+'<path d="M5 12h14M13 6l6 6-6 6"/></svg>', trash:P+'<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
 flip:P+'<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/></svg>',
 ext:P+'<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
 dot:'<svg viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="4" fill="currentColor"/></svg>'
};
function mana(cost){var m=(cost||'').match(/\{[^}]+\}/g)||[];return '<span class="mana" role="img" aria-label="'+esc(cost)+'">'+m.map(function(t){var k=t.slice(1,-1).replace('/','');return '<img src="mana/'+k+'.svg" alt="" width="16" height="16">'}).join('')+'</span>'}

/* ---------- deck model ---------- */
var all=[],by={};
D.sections.forEach(function(s){s.cards.forEach(function(c){c.sec=s.id;all.push(c);by[c.s]=c})});
var EL=D.extra['Elspeth, Storm Slayer'];EL.sec='Planeswalker';by[EL.s]=EL;
var KJ=by['kindred-judgment'];
var GC=all.filter(function(c){return c.gc});
var st={qty:{},base:{},hist:[],preview:false,applied:false,closed:{},scroll:{},q:''};
all.forEach(function(c){st.qty[c.s]=c.q;st.base[c.s]=c.q});st.qty[EL.s]=0;st.base[EL.s]=0;
function total(){var t=0;for(var k in st.qty)t+=st.qty[k];return t}
function changes(){var n=0;for(var k in st.qty)if(st.qty[k]!==st.base[k])n++;return n}
function isBasic(c){return /Basic Land/.test(c.tl)}
function deckOrder(){
  var out=[];D.sections.forEach(function(s){
    var cs=s.cards.slice(); if(s.id==='Planeswalker'&&(st.qty[EL.s]>0||st.base[EL.s]>0)) cs.push(EL);
    cs.forEach(function(c){out.push(c)})});
  return out}
function secPrice(cs){return cs.reduce(function(a,c){return a+(c.usd||0)*st.qty[c.s]},0)}
function deckPrice(){return deckOrder().reduce(function(a,c){return a+(c.usd||0)*st.qty[c.s]},0)}
function img(c,cls,lg,lazy){return '<img class="cardimg '+(cls||'')+'" src="img/'+c.s+(lg?'-lg':'')+'.webp" alt="'+esc(c.n)+'" width="488" height="680"'+(lazy===false?' fetchpriority="high"':' loading="lazy" decoding="async"')+'>'}

/* ---------- edits with undo ---------- */
function setQty(s,q,msg,silent){
  var c=by[s],prev=st.qty[s];q=Math.max(0,q);if(q===prev)return;
  st.hist.push({s:s,prev:prev});st.qty[s]=q;
  if(!silent)toast(msg||(q===0?esc(c.n)+' removed':esc(c.n)+' · now '+q),true);
  refresh();
}
function undo(){var h=st.hist.pop();if(!h)return;st.qty[h.s]=h.prev;if(h.swap){st.applied=false;st.qty[EL.s]=0;st.qty[KJ.s]=1}toast('Undone',false);refresh()}
function bump(s,d){
  var c=by[s],q=st.qty[s];
  if(d>0&&q>=1&&!isBasic(c)){toast('Commander is singleton: one copy of each card, basic lands aside.',false);return}
  setQty(s,q+d,d<0&&q===1?esc(c.n)+' removed':(d>0?(q===0?esc(c.n)+' is back in':'Added a copy of '+esc(c.n)):'Removed a copy of '+esc(c.n)));
}

/* ---------- toast & sheet ---------- */
var tT;
function toast(html,canUndo){
  var old=document.querySelector('.toast');if(old)old.remove();clearTimeout(tT);
  var t=document.createElement('div');t.className='toast'+(document.querySelector('.viewer')?' high':'');t.setAttribute('role','status');
  t.innerHTML='<span>'+html+'</span>'+(canUndo?'<button class="btn sm" data-a="undo">Undo</button>':'');
  document.body.appendChild(t);tT=setTimeout(function(){t.remove()},5200);
}
function sheet(html){
  closeSheet();var bg=document.createElement('div');bg.className='sheet-bg';bg.dataset.a='closesheet';
  var s=document.createElement('div');s.className='sheet';s.setAttribute('role','dialog');s.setAttribute('aria-modal','true');s.innerHTML='<div class="grab"></div>'+html;
  document.body.appendChild(bg);document.body.appendChild(s);
}
function closeSheet(){document.querySelectorAll('.sheet,.sheet-bg').forEach(function(e){e.remove()})}

/* ---------- chrome ---------- */
var STEPS=[['deck','Overview'],['analysis','Analysis'],['upgrades','Upgrades']];
function bar(opts){
  var left=opts.back?'<a class="ib" href="'+opts.back+'" aria-label="'+esc(opts.backLabel||'Back')+'">'+I.back+'</a>':'';
  var mid=opts.title?'<div class="bar-title">'+esc(opts.title)+(opts.sub?'<small>'+opts.sub+'</small>':'')+'</div>':'<div class="brand"><img class="i" src="brand/evercraft-icon-small.svg" alt="" width="26" height="26"><img class="w" src="brand/evercraft-wordmark.svg" alt="Evercraft" width="78" height="15"></div>';
  var right=opts.list?'<a class="chip-btn" href="#/list">'+I.grid+'Decklist <span class="n">'+total()+'</span></a>':(opts.right||'');
  var steps='';
  if(opts.step!=null){
    steps='<nav class="steps" aria-label="Deck flow"><span class="track"><b style="width:'+(opts.step*50)+'%"></b></span>'+STEPS.map(function(s,i){return '<a href="#/'+s[0]+'" class="'+(i===opts.step?'on':i<opts.step?'done':'')+'"'+(i===opts.step?' aria-current="page"':'')+'><i>'+(i+1)+'</i>'+s[1]+'</a>'}).join('')+'</nav>';
  }
  return '<header class="bar"><div class="bar-row">'+left+mid+(opts.title?'':'<span style="flex:1"></span>')+right+'</div>'+steps+'</header>';
}
function dock(inner){return '<div class="dock"><div class="dock-in">'+inner+'</div></div>'}
var LEGAL='<p class="legal">Prototype v1 for review: edits and swaps are simulated on this phone and never saved. Card images and prices from Scryfall, '+D.fetched+'. Evercraft is unofficial Fan Content permitted under the Wizards of the Coast Fan Content Policy. Not approved or endorsed by Wizards.</p>';

/* ---------- screens ---------- */
function vDecks(){
  var g=by['gandalf-the-white'];
  return bar({right:'<span class="ib" aria-hidden="true"></span>'})+
  '<main class="screen"><section class="hello"><p class="eyebrow">Jonathan’s decks</p><h1>My decks</h1><p>3 decks · Gandalf is the one you opened last</p></section>'+
  '<a class="tile" href="#/deck" aria-label="Open '+esc(DECK_NAME)+'"><div class="art"><img src="img/gandalf-the-white-art.webp" alt="" width="1000" height="730" fetchpriority="high"><span class="resume"><i></i>Last opened</span></div>'+
  '<div class="body"><div>'+img(g,'',false,false)+'</div><div><h2>'+esc(DECK_NAME)+'</h2><p class="cmdr">Gandalf the White '+mana('{W}')+'</p></div></div>'+
  '<div class="meta"><span><b>4</b>Bracket</span><span><b>'+total()+'</b>cards</span><span><b>$'+Math.round(deckPrice())+'</b></span><span>Tokens · Lifegain · Light stax</span></div></a>'+
  '<h2 class="vh">Other decks</h2>'+
  '<button class="row-deck" style="width:calc(100% - 32px);text-align:left" data-a="other"><img src="img/kaalia-of-the-vast-art.webp" alt="" width="64" height="46" loading="lazy"><div><b>Kaalia, Destroyer of Worlds - Extinction Event</b><span>Kaalia of the Vast '+mana('{W}{B}{R}')+'</span></div><span class="when">20 h ago</span></button>'+
  '<button class="row-deck" style="width:calc(100% - 32px);text-align:left" data-a="other"><img src="img/ghoulcaller-gisa-art.webp" alt="" width="64" height="46" loading="lazy"><div><b>Ghoulcaller Gisa | The Endless Horde</b><span>Ghoulcaller Gisa '+mana('{B}')+'</span></div><span class="when">22 h ago</span></button>'+
  LEGAL+'</main>';
}
function vDeck(){
  var g=by['gandalf-the-white'],r=D.roles;
  var tl=[
   ['T1–2','Bodies hit the table','<em>35</em> spells cost one or two mana. Soul Warden and Ocelot Pride start the lifegain early.','ocelot-pride'],
   ['T3','The engine comes online','Sol Ring and <em>'+r.ramp+'</em> ramp pieces put a doubler or Skullclamp out around turn three.','anointed-procession'],
   ['T5','Gandalf, at instant speed','<em>'+D.flash+'</em> of your <em>63</em> spells can be cast at instant speed once he’s out, so you pass with mana up.','gandalf-the-white'],
   ['Late','Lock it, then swing wide','<em>'+r.stax+'</em> taxes and locks slow the table while <em>'+r.token+'</em> token makers build the army.','archon-of-emeria']];
  return bar({back:'#/decks',backLabel:'My decks',list:true,step:0})+
  '<main class="screen"><section class="hero"><div class="art"><img src="img/gandalf-the-white-art.webp" alt="Gandalf the White, art by '+esc(D.gcArtist)+'" width="1000" height="730" fetchpriority="high"></div><span class="credit">Art · '+esc(D.gcArtist)+'</span>'+
  '<div class="ident"><div class="cmd"><button data-card="gandalf-the-white" aria-label="Open Gandalf the White">'+img(g,'',false,false)+'</button></div>'+
  '<div class="txt"><p class="eyebrow">Commander deck</p><h1>'+esc(DECK_NAME)+'</h1></div></div>'+
  '<p class="plays"><b>Gandalf the White</b> '+mana(g.mc)+' leads a mono-white army. Go wide with tokens, gain life as they enter, and tax the table while Gandalf lets you cast legendary spells and artifacts at instant speed.</p>'+
  '<div class="tagrow"><span class="tag">Tokens</span><span class="tag">Lifegain</span><span class="tag">Light stax</span></div></section>'+
  '<div class="cta2"><a class="btn" href="#/list"><span class="t">'+I.grid+'Decklist</span><small>'+total()+' cards · browse &amp; edit</small></a><a class="btn pri" href="#/analysis"><span class="t">'+I.chart+'Analysis</span><small>Why Bracket 4</small></a></div>'+
  '<div class="stats" role="list"><div role="listitem"><div class="v n">'+total()+'</div><div class="l">Cards, '+(total()===100?'legal':'<span class="warn">check</span>')+'</div></div><div role="listitem"><div class="v n">36</div><div class="l">Lands</div></div><div role="listitem"><div class="v n">'+D.avgMv.toFixed(2)+'</div><div class="l">Avg mana value</div></div><div role="listitem"><div class="v n">'+Math.round(D.keepable*100)+'%</div><div class="l">Keepable 7s</div></div></div>'+
  '<div class="duo"><a href="#/analysis/bracket"><div class="k">Commander Bracket</div><div class="v n">4</div><p>Set by 4 Game Changers</p></a><a href="#/analysis/score"><div class="k">Evercraft Score <span class="tag sample">Sample</span></div><div class="v n">'+SCORE+'<small>/ 100</small></div><p>Placeholder until Score v1</p></a></div>'+
  '<section class="sec" style="padding-top:26px"><h2 class="h3">How a game goes <span>tap a card to read it</span></h2><ol class="tl">'+
  tl.map(function(x){return '<li><span class="t">'+x[0]+'</span><div><b>'+x[1]+'</b><p>'+x[2]+'</p></div><button data-card="'+x[3]+'" aria-label="Open '+esc(by[x[3]].n)+'">'+img(by[x[3]])+'</button></li>'}).join('')+
  '</ol><p class="credit" style="margin-top:4px">Turns are mana-value estimates, not a simulated game. Ojer Taq and Thousand Moons Smithy flip into lands and count as spells here. Deck value '+money(deckPrice())+' at Scryfall prices; basic lands unpriced.</p></section>'+
  LEGAL+'</main>'+dock('<a class="btn sq" href="#/list" aria-label="Decklist">'+I.grid+'</a><a class="btn pri grow split" href="#/analysis">Analysis<span>Why Bracket 4 →</span></a>').replace('class="dock"','class="dock auto"');
}
var SECNOTE={Land:'No MDFCs in this list; a modal land face would count here',Commander:''};
function vList(){
  var order=deckOrder(),q=st.q.trim().toLowerCase();
  var secs=D.sections.map(function(s){
    var cs=s.cards.slice();if(s.id==='Planeswalker'&&(st.qty[EL.s]>0||st.base[EL.s]>0))cs.push(EL);
    var shown=q?cs.filter(function(c){return c.n.toLowerCase().indexOf(q)>-1}):cs;
    return {id:s.id,cards:cs,shown:shown,count:cs.reduce(function(a,c){return a+st.qty[c.s]},0)}});
  var jump='<div class="jump" role="navigation" aria-label="Jump to section">'+secs.map(function(s){return '<a href="#/list" data-jump="'+s.id+'">'+s.id+' <span class="n">'+s.count+'</span></a>'}).join('')+'</div>';
  var body=secs.map(function(s){
    if(q&&!s.shown.length)return '';
    var cl=st.closed[s.id]&&!q;
    return '<section class="dsec'+(cl?' closed':'')+'" id="sec-'+s.id+'"><button class="dsec-h" data-a="toggle" data-sec="'+s.id+'" aria-expanded="'+!cl+'"><h2>'+s.id+'</h2><span class="c">'+s.count+'</span>'+(SECNOTE[s.id]?'':'')+'<span class="p">'+money(secPrice(s.cards))+'</span>'+I.down+'</button>'+
    (s.id==='Land'?'<p class="credit" style="padding:0 8px 2px">'+SECNOTE.Land+'.</p>':'')+
    '<div class="grid">'+s.shown.map(function(c){
      var qn=st.qty[c.s],ch=qn!==st.base[c.s],isNew=st.base[c.s]===0&&qn>0;
      return '<div class="gc'+(ch?' changed':'')+(qn===0?' out':'')+(isNew?' new':'')+'" id="g-'+c.s+'"><button class="open" data-card="'+c.s+'" aria-label="Open '+esc(c.n)+'">'+img(c)+'</button>'+
      (qn>1?'<span class="q n" aria-label="'+qn+' copies">×'+qn+'</span>':'')+(c.gc?'<span class="gcm">GAME CHANGER</span>':'')+(isNew?'<span class="newtag">NEW</span>':'')+
      (s.id==='Commander'?'':'<div class="pill"><button data-inc="'+c.s+'" aria-label="Add a copy of '+esc(c.n)+'">'+I.plus+'</button><span class="qn n">'+qn+'</span><button data-dec="'+c.s+'" aria-label="Remove a copy of '+esc(c.n)+'">'+I.minus+'</button></div>')+'</div>'}).join('')+'</div></section>'}).join('');
  if(q&&!secs.some(function(s){return s.shown.length}))body='<p class="empty" style="margin:18px 16px">No card in this deck matches “'+esc(st.q)+'”.</p>';
  var n=changes();
  var d=n?'<div class="unsaved"><div class="msg"><b>'+n+' unsaved change'+(n>1?'s':'')+'</b><span>'+total()+' / 100 cards</span></div><button class="btn sm" data-a="undo">Undo</button><button class="btn sm pri" data-a="save">Save</button></div>':
    '<a class="btn sq" href="#/deck" aria-label="Overview">'+I.back+'</a><a class="btn pri grow split" href="#/analysis">Analysis<span>Why Bracket 4 →</span></a>';
  return bar({back:'#/deck',backLabel:'Overview',title:'Decklist',sub:'<span class="n">'+total()+'</span> / 100 · '+order.length+' unique'})+
  '<div class="tools"><label class="search">'+I.search+'<span class="vh">Search this deck</span><input id="q" type="search" placeholder="Find a card in this deck" value="'+esc(st.q)+'" autocomplete="off" enterkeyhint="search"></label>'+jump+'</div>'+
  '<main class="screen" style="padding-top:2px">'+body+LEGAL+'</main>'+dock(d);
}
var CATS=[['Strategic Cohesion',20,82],['Mana Reliability',15,78],['Resource Sustainability',15,86],['Execution Consistency',15,70],['Interaction Coverage',10,64],['Recovery & Protection',10,80],['Win Conversion',10,66],['Structural Efficiency',5,74]];
var SCORE=Math.round(CATS.reduce(function(a,c){return a+c[1]*c[2]/100},0));
function acc(id,title,right,body,open){return '<div class="acc'+(open?' open':'')+'" id="acc-'+id+'"><button data-a="acc" aria-expanded="'+!!open+'"><b>'+title+'</b><span>'+right+'</span>'+I.down+'</button><div class="body">'+body+'</div></div>'}
function vAnalysis(){
  var r=D.roles,mx=Math.max.apply(null,D.curve.map(function(c){return c.count}));
  var roles=[['Token makers',r.token,'Adeline, Ainok, Secure the Wastes'],['Card draw',r.draw,'Skullclamp, The One Ring, Esper Sentinel'],['Lifegain',r.lifegain,'Soul Warden, Ocelot Pride, Daxos'],['Taxes and locks',r.stax,'Archon of Emeria, Drannith Magistrate'],['Protection',r.protection,'Teferi’s Protection, Akroma’s Will'],['Removal',r.removal,'Swords to Plowshares, Path to Exile'],['Ramp',r.ramp,'Sol Ring, Arcane Signet'],['Sweepers',r.wipe,'Austere Command, Kindred Judgment, Ajani'],['Tutors',r.tutor,'Enlightened Tutor, Inventors’ Fair'],['Token doublers',3,'Anointed Procession, Mondrak, Ojer Taq']];
  var curve=D.curve.filter(function(c){return c.mv>0&&c.mv<8});
  return bar({back:'#/deck',backLabel:'Overview',list:true,step:1})+
  '<main class="screen"><section class="sec" id="bracket"><h2 class="h3">Commander Bracket <span>official rules</span></h2>'+
  '<div class="br"><span class="num n">4</span><div><h2>Set by four Game Changers</h2><p>The lowest bracket the official rules allow for this list.</p></div></div>'+
  '<div class="fan">'+GC.map(function(c){return '<div><button data-card="'+c.s+'" aria-label="Open '+esc(c.n)+'">'+img(c)+'</button><p class="lab">'+esc(c.n)+'</p></div>'}).join('')+'</div>'+
  '<p class="prose" style="margin-top:16px">Bracket 3 allows up to three Game Changers. This list runs four, so <b>Bracket 4 is the floor</b>. Nothing else in the list pushes it higher.</p>'+
  '<p class="callout"><b>One card from Bracket 3.</b> Cut any one of these four and the list meets Bracket 3’s card rules.</p>'+
  '<ul class="checks"><li><div><span>Game Changers</span><small>Bracket 3 allows three</small></div><b class="warn">4</b></li><li><div><span>Mass land denial</span></div><b class="pos">None</b></li><li><div><span>Extra turns</span></div><b class="pos">None</b></li><li><div><span>Two-card combos</span><small>Checked on Commander Spellbook, '+D.fetched+'</small></div><b class="pos">None</b></li><li><div><span>Tutors</span><small>Since October 2025 a tutor counts only when it is a Game Changer, like Enlightened Tutor</small></div><b class="n">3</b></li></ul></section>'+
  '<section class="sec" id="score" style="padding-top:30px"><h2 class="h3">Evercraft Score <span>separate from the bracket</span></h2><div class="score"><div class="top"><span class="tag sample">Sample</span><span class="mut" style="font-size:13px">Placeholder value. Score v1 isn’t live.</span></div>'+
  '<div class="big"><b class="n">'+SCORE+'</b><span>/ 100 sample</span></div><div class="meter" role="img" aria-label="Sample score '+SCORE+' of 100"><i style="width:'+SCORE+'%"></i></div>'+
  '<p>The Evercraft Score will measure <b>how well the list does what it sets out to do, at its bracket</b>. It is not a power rating, and it never sets the bracket: a tight Bracket 3 deck can outscore a loose Bracket 4 one.</p></div>'+
  acc('cats','What goes into it','8 parts','<ul class="cat">'+CATS.map(function(c){return '<li><div class="r1"><span>'+esc(c[0])+' <small class="mut">· '+c[1]+'%</small></span><b>'+c[2]+'<small> sample</small></b></div><div class="m"><i style="width:'+c[2]+'%"></i></div></li>'}).join('')+'</ul><p class="note">Weights come from the Evercraft Score v1 spec. The values are placeholders that show how a result will read; nothing here is calculated from your list yet.</p>')+
  '</section><section class="sec" style="padding-top:30px"><h2 class="h3">Deeper stats <span>open what you need</span></h2>'+
  acc('roles','Card roles','actual counts','<ul class="rows">'+roles.map(function(x){return '<li><span>'+x[0]+'</span><b>'+x[1]+'</b><small>'+esc(x[2])+'</small></li>'}).join('')+'</ul><p class="note">Counts, not quotas. A card can fill more than one role. Evercraft reads them against this deck’s plan and bracket, so a go-wide list with three sweepers is not marked short.</p>')+
  acc('curve','Mana curve','avg <span class="n">'+D.avgMv.toFixed(2)+'</span>','<div class="bars">'+curve.map(function(c){return '<div><em>'+c.count+'</em><i style="height:'+(c.count/mx*90)+'%"></i></div>'}).join('')+'</div><div class="bars-x">'+curve.map(function(c){return '<span>'+c.mv+'</span>'}).join('')+'</div><p class="note">63 nonland spells by mana value, commander excluded.</p>')+
  acc('hands','Opening hands',Math.round(D.keepable*100)+'% keepable','<ul class="rows">'+D.hand.map(function(h){return '<li><span>'+h.lands+' land'+(h.lands===1?'':'s')+'</span><b>'+(h.probability*100).toFixed(1)+'%</b></li>'}).join('')+'</ul><p class="note">Seven cards from 99 with 36 lands. Two to four lands counts as keepable.</p>')+
  acc('legacy','Legacy power rating','<span class="n">'+D.rating.total+'</span> / 100','<ul class="rows">'+D.rating.pillars.map(function(p){return '<li><span>'+p.name+'</span><b>'+p.points+' <span class="mut">of '+p.max+'</span></b><small>'+esc(p.why)+'</small></li>'}).join('')+'</ul><p class="note">The number from engine 1.0.0, kept for reference. The Evercraft Score replaces it when Score v1 is live.</p>')+
  '</section><section class="sec" style="padding-top:30px"><h2 class="h3">Preview a swap <span>before you save</span></h2><a class="teaser" href="#/upgrades">'+img(KJ)+I.arrow+img(EL)+'<div><b>Kindred Judgment out, Elspeth in</b><span>Bracket stays 4 · '+money(EL.usd-KJ.usd).replace('$','+$')+'</span></div></a></section>'+
  LEGAL+'</main>'+dock('<a class="btn sq" href="#/list" aria-label="Decklist">'+I.grid+'</a><a class="btn pri grow split" href="#/upgrades">Upgrades<span>See the swap →</span></a>');
}
function vUpgrades(){
  var diff=EL.usd-KJ.usd;
  var gain=[['Twice the tokens','from your 23 token makers, on top of Anointed Procession, Mondrak and Ojer Taq'],['Removal:','her −3 destroys an opposing creature with mana value 3 or more'],['A finisher:','her 0 puts a +1/+1 counter on each creature you control, and they fly until your next turn'],['Two mana','off the top of your curve, cast on an opponent’s end step']];
  var lose=[['Your 7-mana wipe.','Austere Command and Ajani stay as sweepers'],['$'+diff.toFixed(2)+' more','at today’s prices'],['A target:','opponents can attack her, so cast her with blockers out']];
  var impact=st.preview||st.applied?'<div class="impact" id="impact"><div class="hd"><b>With Elspeth in</b><span class="tag">'+(st.applied?'Applied':'Preview · not applied')+'</span></div>'+
   '<div class="tri"><div><div class="v n">4<em class="mut">=</em></div><div class="l">Commander Bracket</div></div><div><div class="v n">77.7<em class="pos">+0.2</em></div><div class="l">Legacy power rating</div></div><div><div class="v n">2.54<em class="pos">−0.03</em></div><div class="l">Avg mana value</div></div></div>'+
   '<ul class="chg">'+[['Token doublers',3,4],['Token makers',23,24],['Removal',7,8],['Sweepers',3,2],['Instant speed with Gandalf',42,43],['Seven-drops',1,0]].map(function(x){var d=x[2]-x[1];return '<li><span>'+x[0]+'</span><b><s>'+x[1]+' → </s>'+x[2]+'</b><em class="'+(x[0]==='Sweepers'?'neg':'pos')+'">'+(d>0?'+':'−')+Math.abs(d)+'</em></li>'}).join('')+'</ul>'+
   '<p class="foot">No change: Game Changers 4, cards 100, lands 36, two-card combos 0. Recalculated with engine 1.0.0 on the edited list; combos checked on Commander Spellbook, '+D.fetched+'.</p></div>':'';
  var d;
  if(st.applied)d='<a class="btn grow" href="#/list" data-jump="Planeswalker">'+I.grid+'See it in the decklist</a><button class="btn" data-a="unswap">Undo swap</button>';
  else if(st.preview)d='<button class="btn" data-a="unpreview">Keep current</button><button class="btn pri grow" data-a="apply">Apply swap</button>';
  else d='<a class="btn sq" href="#/list" aria-label="Decklist">'+I.grid+'</a><button class="btn pri grow split" data-a="preview">Preview swap<span>no changes yet</span></button>';
  return bar({back:'#/analysis',backLabel:'Analysis',list:true,step:2})+
  '<main class="screen"><section class="sec"><h2 class="h3">Suggested swap <span>1 of 1</span></h2>'+
  '<div class="duel"><figure class="out"><span class="lab o">OUT</span><button data-card="'+KJ.s+'" aria-label="Open Kindred Judgment">'+img(KJ,'',false,false)+'</button><figcaption><b>Kindred Judgment</b>Sorcery · 7 mana · '+money(KJ.usd)+'</figcaption></figure>'+
  '<figure><span class="lab i">IN</span><button data-card="'+EL.s+'" aria-label="Open Elspeth, Storm Slayer">'+img(EL,'',false,false)+'</button><figcaption><b>Elspeth, Storm Slayer</b>Planeswalker · 5 mana · '+money(EL.usd)+'</figcaption></figure></div>'+
  '<div class="delta"><span>Price difference<br><small class="mut">Scryfall USD, '+D.fetched+'</small></span><b class="n">+'+money(diff)+'</b></div>'+
  '<h2 class="h2">A token doubler you can flash in, for a wipe that mostly hits your own board.</h2>'+
  '<p class="prose" style="margin-top:10px">Kindred Judgment spares one creature type. Your tokens come in 15 kinds, from Cats and Goblins to Knights and Soldiers, and Gandalf is an Avatar Wizard, so it mostly destroys your side. <b>Elspeth doubles every token you make</b>, and because she’s legendary, Gandalf lets you cast her at the end of an opponent’s turn.</p>'+
  '<div class="gg"><div><h3 class="pos">You gain</h3><ul>'+gain.map(function(x){return '<li><span class="pos">'+I.plus+'</span><div><b>'+x[0]+'</b> '+x[1]+'</div></li>'}).join('')+'</ul></div><div><h3 class="neg">You give up</h3><ul>'+lose.map(function(x){return '<li><span class="neg">'+I.minus+'</span><div><b>'+x[0]+'</b> '+x[1]+'</div></li>'}).join('')+'</ul></div></div>'+
  (st.preview||st.applied?'':'<div class="preview-cta"><button class="btn pri" data-a="preview">Preview swap</button><p class="credit" style="text-align:center;margin-top:8px">See the effect on your numbers first. Applying is a separate step.</p></div>')+
  impact+(st.applied?'<p class="applied"><b>Swap applied.</b> Elspeth is in your Planeswalkers and Kindred Judgment is out. Undo any time before you leave this prototype.</p>':'')+
  '</section>'+LEGAL+'</main>'+dock(d);
}

/* ---------- viewer ---------- */
var V={list:[],i:0,fromApp:false,back:false};
function ctxList(base){
  if(base==='list')return deckOrder();
  if(base==='analysis')return GC.concat([KJ,EL]);
  if(base==='upgrades')return [KJ,EL];
  return ['gandalf-the-white','ocelot-pride','anointed-procession','archon-of-emeria'].map(function(s){return by[s]});
}
function openViewer(base,s){
  V.list=ctxList(base);V.i=V.list.findIndex(function(c){return c.s===s});if(V.i<0){V.list=[by[s]];V.i=0}V.back=false;
  var v=document.querySelector('.viewer');
  if(!v){v=document.createElement('div');v.className='viewer';v.setAttribute('role','dialog');v.setAttribute('aria-modal','true');document.body.appendChild(v);document.documentElement.style.overflow='hidden';bindSwipe(v)}
  drawViewer();
}
function drawViewer(){
  var v=document.querySelector('.viewer');if(!v)return;var c=V.list[V.i],q=st.qty[c.s],inDeck=st.base[c.s]>0||q>0;
  var side=V.back&&c.back?'-back':'';
  v.setAttribute('aria-label',c.n);
  v.innerHTML='<div class="v-top"><button class="ib" data-a="close" aria-label="Close and return">'+I.x+'</button><span class="v-count n">'+(V.i+1)+' / '+V.list.length+'</span><span class="ib" aria-hidden="true"></span></div>'+
  '<div class="v-scroll"><div class="v-stage">'+(V.list.length>1?'<button class="arrow l" data-a="prev" aria-label="Previous card">'+I.back+'</button>':'')+
  '<img class="cardimg" src="img/'+c.s+side+'-lg.webp" alt="'+esc(c.n)+'" width="672" height="936">'+(V.list.length>1?'<button class="arrow r" data-a="next" aria-label="Next card">'+I.next+'</button>':'')+'</div>'+
  (c.back?'<button class="btn sm v-flip" data-a="flip">'+I.flip+(V.back?'Front face':'Other face')+'</button>':'')+
  '<div class="v-info"><h2>'+esc(c.n)+'</h2><p class="tl2">'+esc(c.tl)+' '+mana(c.mc)+'</p>'+
  (inDeck&&c.sec!=='Commander'?'<div class="v-edit"><div class="stepper" role="group" aria-label="Copies in deck"><button data-dec="'+c.s+'" aria-label="Remove a copy"'+(q===0?' disabled':'')+'>'+I.minus+'</button><span class="n">'+q+'</span><button data-inc="'+c.s+'" aria-label="Add a copy">'+I.plus+'</button></div>'+
   '<div class="v-price"><b class="n">'+(c.usd?money(c.usd):'—')+'</b><span>'+c.set+' #'+esc(c.cn)+' · Scryfall</span></div></div>':
   '<div class="v-edit"><span class="tag">'+(c.sec==='Commander'?'Commander':'Not in your deck')+'</span><div class="v-price"><b class="n">'+(c.usd?money(c.usd):'—')+'</b><span>'+c.set+' #'+esc(c.cn)+' · Scryfall</span></div></div>')+
  '<div class="why"><h3>In this deck</h3><p>'+esc(c.note||('Fills '+(c.roles.length?c.roles.join(' and ').toLowerCase():'a mana slot')+' for Gandalf’s plan.'))+'</p>'+(c.roles.length?'<div class="tags">'+c.roles.map(function(r){return '<span class="tag">'+r+'</span>'}).join('')+(c.gc?'<span class="tag" style="color:var(--warn)">Game Changer</span>':'')+'</div>':'')+'</div>'+
  '<div class="v-links">'+(inDeck&&q>0&&c.sec!=='Commander'?'<button class="btn sm" data-a="remove" data-s="'+c.s+'">'+I.trash+'Remove</button>':'')+'<a class="btn sm" href="'+esc(c.uri)+'" target="_blank" rel="noopener">'+I.ext+'Scryfall</a></div>'+
  '<p class="credit" style="margin-top:14px">Illustrated by '+esc(c.artist)+'. Swipe or use the arrows to move through '+(cur.base==='list'?'the deck':'these cards')+'.</p></div></div>';
}
function step(d){if(V.list.length<2)return;V.i=(V.i+d+V.list.length)%V.list.length;V.back=false;var s=V.list[V.i].s;history.replaceState(null,'','#/'+cur.base+'/c/'+s);drawViewer()}
function closeViewer(){
  var v=document.querySelector('.viewer');if(!v)return;var last=V.list[V.i];
  v.remove();document.documentElement.style.overflow='';var tt=document.querySelector('.toast.high');if(tt)tt.classList.remove('high');
  window.scrollTo(0,st.scroll[cur.base]||window.scrollY);
  if(cur.base==='list'&&last){var el=document.getElementById('g-'+last.s);if(el){var r=el.getBoundingClientRect();if(r.top<120||r.bottom>window.innerHeight-90){window.scrollBy(0,r.top-window.innerHeight/3)}el.animate([{boxShadow:'0 0 0 3px #8B8CF8'},{boxShadow:'0 0 0 0 rgba(139,140,248,0)'}],{duration:1100,easing:'ease-out'})}}
}
function bindSwipe(v){var x0=null,y0=0;v.addEventListener('touchstart',function(e){var t=e.touches[0];x0=t.clientX;y0=t.clientY},{passive:true});
 v.addEventListener('touchend',function(e){if(x0===null)return;var t=e.changedTouches[0],dx=t.clientX-x0,dy=t.clientY-y0;x0=null;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.4)step(dx<0?1:-1)},{passive:true})}

/* ---------- router ---------- */
var VIEWS={decks:vDecks,deck:vDeck,list:vList,analysis:vAnalysis,upgrades:vUpgrades};
var cur={base:null};
function parse(){var p=location.hash.replace(/^#\/?/,'').split('/');var b=VIEWS[p[0]]?p[0]:'decks';return {base:b,card:p[1]==='c'?p[2]:null,anchor:p[1]&&p[1]!=='c'?p[1]:null}}
var io;function watchDock(){if(io)io.disconnect();var d=document.querySelector('.dock.auto'),t=document.querySelector('.cta2');if(!d||!t||!window.IntersectionObserver)return;io=new IntersectionObserver(function(e){d.classList.toggle('show',!e[0].isIntersecting&&e[0].boundingClientRect.top<0)});io.observe(t)}
function render(keep){var y=window.scrollY;app.innerHTML=VIEWS[cur.base]();if(keep){var m=app.querySelector('.screen');if(m)m.style.animation='none';window.scrollTo(0,y)}onScroll();bindInputs();watchDock()}
function refresh(){if(cur.base)render(true);drawViewer()}
function route(){
  var r=parse();
  if(r.base!==cur.base){
    if(cur.base)st.scroll[cur.base]=window.scrollY;
    var prev=cur.base;cur.base=r.base;closeSheet();var ot=document.querySelector('.toast');if(ot)ot.remove();
    var v=document.querySelector('.viewer');if(v){v.remove();document.documentElement.style.overflow=''}
    render(false);
    var y=(prev==='list'&&r.base==='deck')||r.base!=='list'?0:(st.scroll[r.base]||0);
    if(r.base==='list'&&pendingJump){var el=document.getElementById('sec-'+pendingJump);pendingJump=null;if(el)y=el.getBoundingClientRect().top+window.scrollY-178}
    window.scrollTo(0,y);
    if(r.anchor){var a=document.getElementById(r.anchor);if(a)window.scrollTo(0,a.getBoundingClientRect().top+window.scrollY-120)}
  }
  if(r.card&&by[r.card]){st.scroll[cur.base]=window.scrollY;openViewer(cur.base,r.card)}
  else if(document.querySelector('.viewer'))closeViewer();
}
var pendingJump=null;
window.addEventListener('hashchange',route);

/* ---------- events ---------- */
function onScroll(){var b=document.querySelector('.bar');if(b)b.classList.toggle('scrolled',window.scrollY>4)}
window.addEventListener('scroll',onScroll,{passive:true});
function bindInputs(){var q=document.getElementById('q');if(!q)return;q.addEventListener('input',function(){st.q=q.value;var pos=q.selectionStart;render(true);var n=document.getElementById('q');n.focus();try{n.setSelectionRange(pos,pos)}catch(e){}})}
document.addEventListener('click',function(e){
  var t=e.target.closest('[data-card],[data-inc],[data-dec],[data-a],[data-jump]');if(!t)return;
  if(t.dataset.card){e.preventDefault();V.fromApp=true;location.hash='#/'+cur.base+'/c/'+t.dataset.card;return}
  if(t.dataset.inc){e.preventDefault();bump(t.dataset.inc,1);return}
  if(t.dataset.dec){e.preventDefault();bump(t.dataset.dec,-1);return}
  if(t.dataset.jump){
    if(cur.base==='list'){e.preventDefault();var el=document.getElementById('sec-'+t.dataset.jump);if(el){st.closed[t.dataset.jump]=false;window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY-178,behavior:'smooth'})}}
    else pendingJump=t.dataset.jump;return}
  var a=t.dataset.a;
  if(a==='undo'){undo()}
  else if(a==='save'){for(var k in st.qty)st.base[k]=st.qty[k];st.hist=[];toast('Saved on this phone only. The prototype never sends your deck anywhere.',false);refresh()}
  else if(a==='toggle'){st.closed[t.dataset.sec]=!st.closed[t.dataset.sec];render(true)}
  else if(a==='acc'){var box=t.parentNode,o=box.classList.toggle('open');t.setAttribute('aria-expanded',o)}
  else if(a==='close'){if(V.fromApp){V.fromApp=false;history.back()}else location.replace('#/'+cur.base)}
  else if(a==='prev')step(-1);else if(a==='next')step(1);
  else if(a==='flip'){V.back=!V.back;drawViewer()}
  else if(a==='remove'){setQty(t.dataset.s,0)}
  else if(a==='other'){toast('Only Gandalf is loaded in this prototype.',false)}
  else if(a==='preview'){st.preview=true;render(true);var im=document.getElementById('impact');if(im)setTimeout(function(){window.scrollTo({top:im.getBoundingClientRect().top+window.scrollY-140,behavior:'smooth'})},60)}
  else if(a==='unpreview'){st.preview=false;render(true)}
  else if(a==='apply'){sheet('<h3>Swap Kindred Judgment for Elspeth, Storm Slayer?</h3><p>Your decklist updates on this phone. The bracket stays 4 and the deck still has 100 cards. You can undo it afterward.</p><div class="acts"><button class="btn" data-a="closesheet">Cancel</button><button class="btn pri" data-a="confirm">Apply swap</button></div>')}
  else if(a==='closesheet'){closeSheet()}
  else if(a==='confirm'){closeSheet();st.qty[KJ.s]=0;st.qty[EL.s]=1;st.hist.push({s:KJ.s,prev:1,swap:true});st.applied=true;st.preview=false;toast('Swap applied: Elspeth in, Kindred Judgment out.',true);render(true)}
  else if(a==='unswap'){st.qty[KJ.s]=1;st.qty[EL.s]=0;st.applied=false;st.hist=st.hist.filter(function(h){return !h.swap});toast('Swap undone. Kindred Judgment is back.',false);render(true)}
});
document.addEventListener('keydown',function(e){if(!document.querySelector('.viewer'))return;if(e.key==='Escape')document.querySelector('[data-a=close]').click();if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1)});
if(!location.hash)history.replaceState(null,'','#/decks');
route();
})();
