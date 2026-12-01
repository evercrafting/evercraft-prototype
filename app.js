/* Evercraft concept v2. Static app; the only network call is Scryfall's public printings search in the printing picker. */
(function(){
"use strict";
var D=window.EC, app=document.getElementById('app');
var DECK_NAME='Gandalf: Kingmaking and Betrayal';
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function money(v){return v==null?'—':'$'+v.toFixed(2)}
var P='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
var I={
 back:P+'<path d="m15 18-6-6 6-6"/></svg>',next:P+'<path d="m9 18 6-6-6-6"/></svg>',x:P+'<path d="M18 6 6 18M6 6l12 12"/></svg>',
 plus:P+'<path d="M12 5v14M5 12h14"/></svg>',minus:P+'<path d="M5 12h14"/></svg>',more:P+'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>',
 over:P+'<path d="M12 3 4 7v6c0 4 3.5 7 8 8 4.5-1 8-4 8-8V7z"/></svg>',
 grid:P+'<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="9" rx="1.5"/><rect x="3" y="15" width="7" height="6" rx="1.5"/><rect x="14" y="15" width="7" height="6" rx="1.5"/></svg>',
 chart:P+'<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>',swap:P+'<path d="M7 4 3 8l4 4"/><path d="M3 8h13"/><path d="m17 20 4-4-4-4"/><path d="M21 16H8"/></svg>',
 down:P+'<path d="m6 9 6 6 6-6"/></svg>',search:P+'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',arrow:P+'<path d="M5 12h14M13 6l6 6-6 6"/></svg>',
 layers:P+'<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/></svg>',trash:P+'<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
 ext:P+'<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
 flip:P+'<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/></svg>',
 eye:P+'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',check:P+'<path d="M20 6 9 17l-5-5"/></svg>'
};
function mana(cost){var m=(cost||'').match(/\{[^}]+\}/g)||[];return '<span class="mana" role="img" aria-label="'+esc(cost)+'">'+m.map(function(t){return '<img src="mana/'+t.slice(1,-1).replace('/','')+'.svg" alt="" width="16" height="16">'}).join('')+'</span>'}

/* ---------- deck model ---------- */
var all=[],by={};
D.sections.forEach(function(s){s.cards.forEach(function(c){c.sec=s.id;all.push(c);by[c.s]=c})});
var EL=D.extra['Elspeth, Storm Slayer'];EL.sec='Planeswalker';by[EL.s]=EL;
var KJ=by['kindred-judgment'],GC=all.filter(function(c){return c.gc});
var st={qty:{},base:{},hist:[],pr:{},preview:false,applied:false,closed:{},scroll:{},q:''};
all.forEach(function(c){st.qty[c.s]=c.q;st.base[c.s]=c.q});st.qty[EL.s]=0;st.base[EL.s]=0;
function total(){var t=0;for(var k in st.qty)t+=st.qty[k];return t}
function changes(){var n=0;for(var k in st.qty)if(st.qty[k]!==st.base[k])n++;return n+Object.keys(st.pr).length}
function isBasic(c){return /Basic Land/.test(c.tl)||c.any}
function secCards(id){var s=D.sections.filter(function(x){return x.id===id})[0];var cs=s.cards.slice();if(id==='Planeswalker'&&(st.qty[EL.s]>0||st.base[EL.s]>0))cs.push(EL);return cs}
function deckOrder(){var o=[];D.sections.forEach(function(s){secCards(s.id).forEach(function(c){o.push(c)})});return o}
function price(c){var p=st.pr[c.s];return p?p.usd:c.usd}
function secPrice(cs){return cs.reduce(function(a,c){return a+(price(c)||0)*st.qty[c.s]},0)}
function secCount(cs){return cs.reduce(function(a,c){return a+st.qty[c.s]},0)}
function deckPrice(){return secPrice(deckOrder())}
function src(c,lg){var p=st.pr[c.s];if(p)return lg?p.large:p.normal;return 'img/'+c.s+(lg?'-lg':'')+'.webp'}
function img(c,o){o=o||{};return '<img class="cardimg" src="'+src(c,o.lg)+'" alt="'+esc(c.n)+'" width="488" height="680"'+(o.eager?' fetchpriority="high"':' loading="lazy" decoding="async"')+'>'}
function printLabel(c){var p=st.pr[c.s];return p?(p.set_name+' · #'+p.cn+(p.finish!=='nonfoil'?' · '+FIN[p.finish]:'')):((c.setName||c.set)+' · #'+c.cn+(c.fin&&c.fin[0]&&c.fin[0]!=='nonfoil'?' · '+FIN[c.fin[0]]:'')+' · your printing')}
var FIN={nonfoil:'Non-foil',foil:'Foil',etched:'Etched'};

/* ---------- edits with undo ---------- */
function setQty(s,q,msg){var prev=st.qty[s];q=Math.max(0,q);if(q===prev)return;st.hist.push({t:'q',s:s,prev:prev});st.qty[s]=q;toast(msg,true);changed(s)}
function bump(s,d){var c=by[s],q=st.qty[s];
  if(d>0&&q>=1&&!isBasic(c)){toast('Commander decks are singleton. Basic lands are the exception.',false);return}
  if(d<0&&q===0)return;
  setQty(s,q+d,d<0?(q===1?esc(c.n)+' removed from the deck':'Removed a copy of '+esc(c.n)):(q===0?esc(c.n)+' is back in':'Added a copy of '+esc(c.n)));}
function undo(){var h=st.hist.pop();if(!h)return;
  if(h.t==='q')st.qty[h.s]=h.prev;
  else if(h.t==='pr'){if(h.prev)st.pr[h.s]=h.prev;else delete st.pr[h.s]}
  else if(h.t==='swap'){st.applied=false;st.qty[EL.s]=0;st.qty[KJ.s]=1}
  toast('Undone',false);changed(h.s,true)}

/* ---------- toast / sheet ---------- */
var tT;
function toast(html,canUndo){var o=document.querySelector('.toast');if(o)o.remove();clearTimeout(tT);
  var t=document.createElement('div');t.className='toast'+(document.querySelector('.viewer')?' hi':'');t.setAttribute('role','status');
  t.innerHTML='<span>'+html+'</span>'+(canUndo?'<button class="btn sm" data-a="undo">Undo</button>':'');document.body.appendChild(t);tT=setTimeout(function(){t.remove()},5200)}
function sheet(html,cls){closeSheet();var bg=document.createElement('div');bg.className='sheet-bg';bg.dataset.a='closesheet';
  var s=document.createElement('div');s.className='sheet '+(cls||'');s.setAttribute('role','dialog');s.setAttribute('aria-modal','true');s.innerHTML='<div class="grab"></div>'+html;
  document.body.appendChild(bg);document.body.appendChild(s);return s}
function closeSheet(){document.querySelectorAll('.sheet,.sheet-bg').forEach(function(e){e.remove()})}

/* ---------- chrome: top bar + Evercraft deck capsule ---------- */
function bar(o){
  var left=o.back?'<a class="ib" href="'+o.back+'" aria-label="'+esc(o.backLabel||'Back')+'">'+I.back+'</a>':'<div class="brand"><img class="i" src="brand/evercraft-icon-small.svg" alt="" width="26" height="26"><img class="w" src="brand/evercraft-wordmark.svg" alt="Evercraft" width="78" height="15"></div>';
  var mid=o.title?'<div class="bar-title"><b>'+esc(o.title)+'</b>'+(o.sub?'<small id="barsub">'+o.sub+'</small>':'')+'</div>':'<span style="flex:1"></span>';
  return '<header class="bar'+(o.over?' over':'')+'"><div class="bar-row">'+left+mid+(o.right||'')+'</div></header>'}
var CAP=[['deck','Overview',I.over],['list','Decklist',I.grid],['analysis','Analysis',I.chart],['upgrades','Upgrades',I.swap]];
function cap(on){return '<nav class="cap" aria-label="Deck navigation"><div class="cap-in"><a class="home'+(on==='decks'?' on':'')+'" href="#/decks" aria-label="My decks"'+(on==='decks'?' aria-current="page"':'')+'><img src="img/gandalf-the-white-art.webp" alt="" width="34" height="34"></a><span class="sep"></span>'+
  CAP.map(function(x){return '<a href="#/'+x[0]+'" class="'+(on===x[0]?'on':'')+'"'+(on===x[0]?' aria-current="page"':'')+'>'+x[2]+x[1]+'</a>'}).join('')+'</div></nav>'}
function act(inner){return '<div class="act"><div class="act-in">'+inner+'</div></div>'}
var LEGAL='<p class="legal">Concept v3 for review. Edits, printings and swaps are simulated on this phone and never saved. Card images, printings and prices from Scryfall ('+D.fetched+'; printings load live). Evercraft is unofficial Fan Content permitted under the Wizards of the Coast Fan Content Policy. Not approved or endorsed by Wizards.</p>';

var CATS=[['Strategic Cohesion',20,82],['Mana Reliability',15,78],['Resource Sustainability',15,86],['Execution Consistency',15,70],['Interaction Coverage',10,64],['Recovery & Protection',10,80],['Win Conversion',10,66],['Structural Efficiency',5,74]];
var SCORE=Math.round(CATS.reduce(function(a,c){return a+c[1]*c[2]/100},0));

/* ---------- screens ---------- */
var DECKS=[
 {id:'gandalf',name:DECK_NAME,cmd:'Gandalf the White',mc:'{W}',ci:'Mono-white',art:'img/gandalf-the-white-art.webp',artist:'Magali Villeneuve',col:D.colors['gandalf-the-white'],when:'Last opened',live:true},
 {id:'kaalia',name:'Kaalia, Destroyer of Worlds - Extinction Event',cmd:'Kaalia of the Vast',mc:'{R}{W}{B}',ci:'Mardu',art:'img/kaalia-of-the-vast-art.webp',artist:D.other['Kaalia of the Vast'].artist,col:D.colors['kaalia-of-the-vast'],when:'Edited 20 h ago'},
 {id:'gisa',name:'Ghoulcaller Gisa | The Endless Horde',cmd:'Ghoulcaller Gisa',mc:'{B}',ci:'Mono-black',art:'img/ghoulcaller-gisa-art.webp',artist:D.other['Ghoulcaller Gisa'].artist,col:D.colors['ghoulcaller-gisa'],when:'Edited 22 h ago'}];
function rgb(h){return [1,3,5].map(function(i){return parseInt(h.substr(i,2),16)}).join(',')}
function ink(h){return '#'+[1,3,5].map(function(i){var v=parseInt(h.substr(i,2),16);v=Math.round(v+(255-v)*.5);return ('0'+v.toString(16)).slice(-2)}).join('')} // text-safe tint of the art colour
function deckVars(d){return '--deck:'+d.col+';--deck-rgb:'+rgb(d.col)+';--deck-ink:'+ink(d.col)}
function ring(v,size,stroke,id){var r=(size-stroke)/2,c=2*Math.PI*r;return '<svg class="ring" viewBox="0 0 '+size+' '+size+'" width="'+size+'" height="'+size+'" aria-hidden="true"><defs><linearGradient id="'+id+'" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A5A6FF"/><stop offset="1" stop-color="var(--deck)"/></linearGradient></defs><circle cx="'+size/2+'" cy="'+size/2+'" r="'+r+'" fill="none" stroke="rgba(255,255,255,.09)" stroke-width="'+stroke+'"/><circle cx="'+size/2+'" cy="'+size/2+'" r="'+r+'" fill="none" stroke="url(#'+id+')" stroke-width="'+stroke+'" stroke-linecap="round" stroke-dasharray="'+(c*v/100).toFixed(1)+' '+c.toFixed(1)+'" transform="rotate(-90 '+size/2+' '+size/2+')"/></svg>'}
function vDecks(){
  var g=DECKS[0];
  return bar({right:'<span class="avatar" aria-label="Jonathan">J</span>'})+
  '<main class="screen"><section class="hello"><p class="eyebrow">Jonathan’s decks</p><h1>My decks</h1></section>'+
  '<p class="resume-l"><i style="background:'+g.col+'"></i>Last opened</p>'+
  '<a class="dtile live" href="#/deck" style="'+deckVars(g)+'"><img class="bg" src="'+g.art+'" alt="" width="626" height="457" fetchpriority="high"><div class="sh"></div>'+
   '<div class="dt-card">'+img(by['gandalf-the-white'],{eager:true})+'</div>'+
   '<div class="dt-txt"><p class="eyebrow dc">'+esc(g.cmd)+' '+mana(g.mc)+'</p><h2>'+esc(g.name)+'</h2>'+
   '<div class="dt-meta"><span class="chip"><b class="n">4</b> Bracket</span><span class="chip"><b class="n">'+SCORE+'</b> Score <em class="sample">Sample</em></span><span class="chip"><b class="n">'+total()+'</b> cards</span><span class="chip"><b class="n">$'+Math.round(deckPrice())+'</b></span></div></div>'+
   '<span class="dt-go">Resume '+I.arrow+'</span></a>'+
  '<h2 class="vh2">All decks <span>3</span></h2>'+
  DECKS.slice(1).map(function(d){return '<button class="dtile small" data-a="other" style="'+deckVars(d)+'"><img class="bg" src="'+d.art+'" alt="" width="626" height="457" loading="lazy"><div class="sh"></div>'+
   '<div class="dt-txt"><p class="eyebrow dc">'+esc(d.cmd)+' '+mana(d.mc)+'</p><h2>'+esc(d.name)+'</h2><div class="dt-meta"><span class="chip">'+d.ci+'</span><span class="chip"><b class="n">100</b> cards</span><span class="chip quiet">'+d.when+'</span></div></div>'+
   '<span class="credit-chip">Art · '+esc(d.artist)+'</span></button>'}).join('')+
  LEGAL+'</main>'+cap('decks')}
function vDeck(){
  var g=by['gandalf-the-white'],d=DECKS[0],r=D.roles;
  var tl=[['T1–2','Bodies hit the table','<em>35</em> spells cost one or two mana. Soul Warden and Ocelot Pride start the lifegain early.','ocelot-pride'],
   ['T3','The engine comes online','Sol Ring and <em>'+r.ramp+'</em> ramp pieces put a doubler or Skullclamp out around turn three.','anointed-procession'],
   ['T5','Gandalf, at instant speed','<em>'+D.flash+'</em> of your <em>63</em> spells can be cast at instant speed once he’s out, so you pass with mana up.','gandalf-the-white'],
   ['Late','Lock it, then swing wide','<em>'+r.stax+'</em> taxes and locks slow the table while <em>'+r.token+'</em> token makers build the army.','archon-of-emeria']];
  return bar({back:'#/decks',backLabel:'My decks',title:'',over:true,right:'<a class="ib" href="#/list" aria-label="Decklist">'+I.grid+'</a>'})+
  '<main class="screen"><section class="lay" style="'+deckVars(d)+'">'+
  '<div class="lay-art" aria-hidden="true"><img src="'+d.art+'" alt="" width="626" height="457" fetchpriority="high"></div><div class="lay-glow" aria-hidden="true"></div>'+
  '<div class="lay-in"><div class="lay-head"><button class="lay-card" data-card="gandalf-the-white" aria-label="Open Gandalf the White">'+img(g,{eager:true})+'</button>'+
  '<span class="credit-chip">Art · '+esc(D.gcArtist)+'</span></div>'+
  '<p class="eyebrow dc">Commander · '+d.ci+' '+mana('{W}')+'</p><h1>'+esc(DECK_NAME)+'</h1><p class="by">Gandalf the White · Tokens, lifegain, light stax</p>'+
  '<div class="duo"><a class="glass sc" href="#/analysis"><div class="k">Evercraft Score</div><div class="row"><span class="rw">'+ring(SCORE,48,5,'rg1')+'<b class="n">'+SCORE+'</b></span><em class="sample">Sample</em></div></a>'+
  '<a class="glass br" href="#/analysis/bracket"><div class="k">Commander Bracket</div><div class="row"><span class="bn n">4</span><span class="s">Why this bracket?</span></div></a></div>'+
  '<div class="chips"><span class="chip"><b class="n" id="ov-total">'+total()+'</b>/100 <span class="pos">'+I.check+'legal</span></span><span class="chip"><b class="n">36</b> lands</span><span class="chip"><b class="n">'+D.avgMv.toFixed(2)+'</b> avg MV</span><span class="chip gcchip"><b class="n">4</b> Game Changers</span><span class="chip"><b class="n">0</b> 2-card combos</span><span class="chip"><b class="n">$'+Math.round(deckPrice())+'</b></span></div>'+
  '<div class="acts"><a class="btn pri" href="#/list">'+I.grid+'Decklist</a><a class="btn glassbtn" href="#/analysis">'+I.chart+'Analysis</a></div></div></section>'+
  '<section class="sec flow"><h2 class="h3">What the deck does</h2><p class="prose">Go wide with tokens, gain life as they enter, and tax the table while <b>Gandalf lets you cast legendary spells and artifacts at instant speed</b>.</p></section>'+
  '<section class="sec flow"><h2 class="h3">How a game goes <span>tap a card to read it</span></h2><ol class="tl">'+tl.map(function(x){return '<li><span class="t">'+x[0]+'</span><div><b>'+x[1]+'</b><p>'+x[2]+'</p></div><button data-card="'+x[3]+'" aria-label="Open '+esc(by[x[3]].n)+'">'+img(by[x[3]])+'</button></li>'}).join('')+'</ol>'+
  '<p class="credit">Turns are mana-value estimates, not a simulated game. Ojer Taq and Thousand Moons Smithy flip into lands and count as spells here.</p></section>'+
  teaser()+LEGAL+'</main>'+cap('deck')}
function teaser(){return '<a class="teaser" href="#/upgrades" style="margin-top:24px"><p class="eyebrow iris">Preview a swap before you save</p><div class="row">'+img(KJ)+I.arrow+img(EL)+'<div><b>Kindred Judgment out, Elspeth in</b><span>Bracket stays 4 · +'+money(EL.usd-KJ.usd)+'</span></div></div><span class="go">See the swap '+I.arrow+'</span></a>'}

/* decklist */
function tileHTML(c,secId){var qn=st.qty[c.s],ch=qn!==st.base[c.s]||st.pr[c.s],isNew=st.base[c.s]===0&&qn>0;
  return '<div class="gc'+(ch?' changed':'')+(qn===0?' out':'')+'" id="g-'+c.s+'"><button class="open" data-card="'+c.s+'" aria-label="'+esc(c.n)+(c.gc?' GC: Game Changer':'')+', open card">'+img(c)+(c.gc?'<span class="gcb">GC</span>':'')+'</button>'+
  (qn>1?'<span class="q n">×'+qn+'</span>':isNew?'<span class="newtag">NEW</span>':'')+
  (secId==='Commander'?'<div class="plinth" style="justify-content:center"><span class="credit">Commander</span></div>':'<div class="plinth"><button data-dec="'+c.s+'" aria-label="Remove a copy of '+esc(c.n)+'">'+I.minus+'</button><span class="qn">'+qn+'</span><button data-inc="'+c.s+'" aria-label="Add a copy of '+esc(c.n)+'">'+I.plus+'</button><button class="more" data-more="'+c.s+'" aria-label="More for '+esc(c.n)+'">'+I.more+'</button></div>')+'</div>'}
function headInner(id){var cs=secCards(id);return '<h2>'+id+'</h2><span class="c">'+secCount(cs)+'</span><span class="p">'+money(secPrice(cs))+'</span>'+I.down}
function vList(){
  var q=st.q.trim().toLowerCase(),any=false;
  var body=D.sections.map(function(s){var cs=secCards(s.id),shown=q?cs.filter(function(c){return c.n.toLowerCase().indexOf(q)>-1}):cs;
    if(q&&!shown.length)return '';any=true;var cl=st.closed[s.id]&&!q;
    return '<section class="dsec'+(cl?' closed':'')+'" id="sec-'+s.id+'"><button class="dsec-h" data-sec="'+s.id+'" aria-expanded="'+!cl+'">'+headInner(s.id)+'</button>'+
    (s.id==='Land'?'<p class="snote">No MDFCs in this list. A modal land face would count here.</p>':'')+'<div class="grid">'+shown.map(function(c){return tileHTML(c,s.id)}).join('')+'</div></section>'}).join('');
  if(!any)body='<p class="empty">No card in this deck matches “'+esc(st.q)+'”.</p>';
  return bar({back:'#/deck',backLabel:'Overview',title:'Decklist',sub:listSub()})+
  '<div class="tools"><label class="search">'+I.search+'<span class="vh">Find a card in this deck</span><input id="q" type="search" placeholder="Find a card in this deck" value="'+esc(st.q)+'" autocomplete="off" enterkeyhint="search"></label>'+
  '<div class="jump" role="navigation" aria-label="Jump to section">'+D.sections.map(function(s){return '<button data-jump="'+s.id+'">'+s.id+' <span class="n" data-cnt="'+s.id+'">'+secCount(secCards(s.id))+'</span></button>'}).join('')+'</div></div>'+
  '<main class="screen" id="listmain">'+body+LEGAL+'</main>'+listAct()+cap('list')}
function listSub(){return '<span class="n">'+total()+'</span> / 100 · '+deckOrder().length+' unique · $'+deckPrice().toFixed(2)}
function listAct(){var n=changes();return n?act('<div class="unsaved"><b>'+n+' unsaved change'+(n>1?'s':'')+'</b><span>'+total()+' / 100 cards</span></div><button class="btn sm" data-a="undo">Undo</button><button class="btn sm pri" data-a="save">Save</button>'):''}
function patchList(s){ // update in place: no re-render, no image reload, no scroll movement
  var t=document.getElementById('g-'+s);if(t){var c=by[s],sec=t.closest('.dsec').id.slice(4);var d=document.createElement('div');d.innerHTML=tileHTML(c,sec);t.replaceWith(d.firstChild)}
  else if(s===EL.s||s===KJ.s){render(true);return}
  D.sections.forEach(function(x){var h=document.querySelector('#sec-'+x.id+' .dsec-h');if(h)h.innerHTML=headInner(x.id);var j=document.querySelector('[data-cnt="'+x.id+'"]');if(j)j.textContent=secCount(secCards(x.id))});
  var sb=document.getElementById('barsub');if(sb)sb.innerHTML=listSub();
  var a=document.querySelector('.act');var na=listAct();if(a)a.remove();if(na){var d2=document.createElement('div');d2.innerHTML=na;app.appendChild(d2.firstChild)}
  document.body.classList.toggle('has-actbar',!!na);var m=document.getElementById('listmain');if(m)m.classList.toggle('has-act',!!na);
}
function changed(s,forceAll){if(cur.base==='list'&&!forceAll)patchList(s);else if(cur.base==='list')patchList(s);else render(true);drawInfo()}
function toggleSec(id){ // instant, anchored: the header keeps its exact screen position
  var sec=document.getElementById('sec-'+id);if(!sec)return;var h=sec.querySelector('.dsec-h'),y0=h.getBoundingClientRect().top;
  var m=document.getElementById('listmain');if(m)m.style.minHeight=Math.max(m.offsetHeight,parseFloat(m.style.minHeight)||0)+'px'; // keep the page tall enough that the browser never clamps scroll
  var cl=!sec.classList.contains('closed');sec.classList.toggle('closed',cl);st.closed[id]=cl;h.setAttribute('aria-expanded',!cl);
  var dy=h.getBoundingClientRect().top-y0;if(Math.abs(dy)>.5)window.scrollBy(0,dy);
}

/* analysis */
function acc(id,title,right,body){return '<div class="acc" id="acc-'+id+'"><button data-a="acc" aria-expanded="false"><b>'+title+'</b><span>'+right+'</span>'+I.down+'</button><div class="body">'+body+'</div></div>'}
function vAnalysis(){
  var r=D.roles,mx=Math.max.apply(null,D.curve.map(function(c){return c.count})),curve=D.curve.filter(function(c){return c.mv>0&&c.mv<8});
  var roles=[['Token makers',r.token,'Adeline, Ainok, Secure the Wastes'],['Card draw',r.draw,'Skullclamp, The One Ring, Esper Sentinel'],['Lifegain',r.lifegain,'Soul Warden, Ocelot Pride, Daxos'],['Taxes and locks',r.stax,'Archon of Emeria, Drannith Magistrate'],['Protection',r.protection,'Teferi’s Protection, Akroma’s Will'],['Removal',r.removal,'Swords to Plowshares, Path to Exile'],['Ramp',r.ramp,'Sol Ring, Arcane Signet'],['Sweepers',r.wipe,'Austere Command, Kindred Judgment, Ajani'],['Tutors',r.tutor,'Enlightened Tutor, Inventors’ Fair'],['Token doublers',3,'Anointed Procession, Mondrak, Ojer Taq']];
  return bar({back:'#/deck',backLabel:'Overview',title:'Analysis',sub:'Bracket and score, explained'})+
  '<main class="screen"><section class="dial" style="'+deckVars(DECKS[0])+'"><div class="dial-glow" aria-hidden="true"></div><p class="eyebrow">Evercraft Score</p>'+
  '<div class="dial-ring">'+ring(SCORE,188,13,'rg2')+'<div class="dial-c"><b class="n">'+SCORE+'</b><span>/ 100</span><em class="sample">Sample</em></div></div>'+
  '<div class="scale" role="img" aria-label="Sample score '+SCORE+' on a 0 to 100 scale"><i style="left:'+SCORE+'%"></i><div class="ticks"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div></div>'+
  '<p class="dial-p">How well the list does what it sets out to do, at its bracket. <b>Not a power rating</b>; it never sets the bracket.</p>'+
  '</section>'+
  '<div class="quick"><a href="#/analysis/bracket" class="qk"><span class="qn n">4</span><span><b>Why this bracket?</b><small>Commander Bracket 4, set by 4 Game Changers</small></span></a>'+
  '<a href="#/upgrades" class="qk sw"><span class="pair">'+img(KJ)+img(EL)+'</span><span><b>Preview a swap</b><small>Elspeth in, Kindred Judgment out</small></span></a></div>'+
  '<section class="why4" id="bracket"><div class="hd"><span class="num n" aria-label="Bracket 4">4</span><div><p class="eyebrow">Commander Bracket · separate from the score</p><h2>Why Bracket 4?</h2><p>Four Game Changers. The official rules set this floor.</p></div></div>'+
  '<div class="fan">'+GC.map(function(c){return '<div><button data-card="'+c.s+'" aria-label="'+esc(c.n)+' GC: Game Changer, open card">'+img(c)+'<span class="gcb">GC</span></button><p class="lab">'+esc(c.n)+'</p></div>'}).join('')+'</div>'+
  '<p class="prose">These four are on the official <b>Game Changer</b> list. Bracket 3 allows up to three Game Changers, so four puts the floor at <b>Bracket 4</b>. Nothing else in the list pushes it higher.</p>'+
  '<ul class="checks"><li><div><span>Game Changers</span><small>Bracket 3 allows three</small></div><b class="warn">4</b></li><li><div><span>Mass land denial</span></div><b class="pos">None</b></li><li><div><span>Extra turns</span></div><b class="pos">None</b></li><li><div><span>Two-card combos</span><small>Commander Spellbook, '+D.fetched+'</small></div><b class="pos">None</b></li><li><div><span>Tutors</span><small>Since October 2025 a tutor counts only if it is a Game Changer, like Enlightened Tutor</small></div><b class="n">3</b></li></ul>'+
  '<p class="callout"><b>One card from Bracket 3.</b> Cut any one of the four Game Changers and the list meets Bracket 3’s card rules.</p></section>'+
  '<section class="sec" id="score"><h2 class="h3">How the score is built <span>sample values</span></h2>'+
  acc('cats','What goes into it','8 parts','<ul class="cat">'+CATS.map(function(c){return '<li><div class="r1"><span>'+esc(c[0])+' <small class="mut">· '+c[1]+'%</small></span><b>'+c[2]+'<small> sample</small></b></div><div class="m"><i style="width:'+c[2]+'%"></i></div></li>'}).join('')+'</ul><p class="note">Weights come from the Evercraft Score v1 spec. The values are placeholders; nothing here is calculated from your list yet.</p>')+'</section>'+
  '<section class="sec"><h2 class="h3">Deeper stats <span>open what you need</span></h2>'+
  acc('roles','Card roles','actual counts','<ul class="rows">'+roles.map(function(x){return '<li><span>'+x[0]+'</span><b>'+x[1]+'</b><small>'+esc(x[2])+'</small></li>'}).join('')+'</ul><p class="note">Counts, not quotas. A card can fill more than one role. Evercraft reads them against this deck’s plan and bracket, so a go-wide list with three sweepers is not marked short.</p>')+
  acc('curve','Mana curve','avg <span class="n">'+D.avgMv.toFixed(2)+'</span>','<div class="bars">'+curve.map(function(c){return '<div><em>'+c.count+'</em><i style="height:'+(c.count/mx*90)+'%"></i></div>'}).join('')+'</div><div class="bars-x">'+curve.map(function(c){return '<span>'+c.mv+'</span>'}).join('')+'</div><p class="note">63 nonland spells by mana value, commander excluded.</p>')+
  acc('hands','Opening hands',Math.round(D.keepable*100)+'% keepable','<ul class="rows">'+D.hand.map(function(h){return '<li><span>'+h.lands+' land'+(h.lands===1?'':'s')+'</span><b>'+(h.probability*100).toFixed(1)+'%</b></li>'}).join('')+'</ul><p class="note">Seven cards from 99 with 36 lands. Two to four lands counts as keepable.</p>')+
  acc('legacy','Legacy power rating','<span class="n">'+D.rating.total+'</span> / 100','<ul class="rows">'+D.rating.pillars.map(function(p){return '<li><span>'+p.name+'</span><b>'+p.points+' <span class="mut">of '+p.max+'</span></b><small>'+esc(p.why)+'</small></li>'}).join('')+'</ul><p class="note">The engine 1.0.0 number, kept for reference. The Evercraft Score replaces it when Score v1 is live.</p>')+
  '</section>'+LEGAL+'</main>'+cap('analysis')}

/* upgrades */
function vUpgrades(){
  var diff=EL.usd-KJ.usd;
  var gain=[['Twice the tokens','from your 23 token makers, on top of Anointed Procession, Mondrak and Ojer Taq'],['Removal:','her −3 destroys an opposing creature with mana value 3 or more'],['A finisher:','her 0 puts a +1/+1 counter on each creature you control, and they fly until your next turn'],['Two mana','off the top of your curve, cast on an opponent’s end step']];
  var lose=[['Your 7-mana wipe.','Austere Command and Ajani stay as sweepers'],['$'+diff.toFixed(2)+' more','at today’s prices'],['A target:','opponents can attack her, so cast her with blockers out']];
  var imp=st.preview||st.applied?'<div class="impact" id="impact"><div class="hd"><b>With Elspeth in</b><span class="tag">'+(st.applied?'Applied':'Preview · not applied')+'</span></div>'+
   '<div class="tri"><div><div class="v n">4<em class="mut">=</em></div><div class="l">Commander Bracket</div></div><div><div class="v n">77.7<em class="pos">+0.2</em></div><div class="l">Legacy power rating</div></div><div><div class="v n">2.54<em class="pos">−0.03</em></div><div class="l">Avg mana value</div></div></div>'+
   '<ul class="chg">'+[['Token doublers',3,4],['Token makers',23,24],['Removal',7,8],['Sweepers',3,2],['Instant speed with Gandalf',42,43],['Seven-drops',1,0]].map(function(x){var d=x[2]-x[1];return '<li><span>'+x[0]+'</span><b><s>'+x[1]+' → </s>'+x[2]+'</b><em class="'+(x[0]==='Sweepers'?'neg':'pos')+'">'+(d>0?'+':'−')+Math.abs(d)+'</em></li>'}).join('')+'</ul>'+
   '<p class="foot">No change: Game Changers 4, cards 100, lands 36, two-card combos 0. Recalculated with engine 1.0.0 on the edited list; combos checked on Commander Spellbook, '+D.fetched+'.</p></div>':'';
  var a=st.applied?'<a class="btn grow" href="#/list" data-jumpto="Planeswalker">'+I.grid+'See it in the decklist</a><button class="btn" data-a="unswap">Undo swap</button>':
    st.preview?'<button class="btn" data-a="unpreview">Keep current</button><button class="btn pri grow" data-a="apply">Apply swap</button>':
    '<button class="btn pri grow" data-a="preview">'+I.eye+'Preview swap</button>';
  return bar({back:'#/analysis',backLabel:'Analysis',title:'Upgrades',sub:'1 suggested swap'})+
  '<main class="screen has-act"><section class="sec" style="padding-top:12px">'+
  '<div class="duel"><figure><span class="lab o">OUT</span><button data-card="'+KJ.s+'" aria-label="Open Kindred Judgment">'+img(KJ,{eager:true})+'</button><figcaption><b>Kindred Judgment</b>Sorcery · 7 mana · '+money(KJ.usd)+'</figcaption></figure>'+
  '<figure><span class="lab i">IN</span><button data-card="'+EL.s+'" aria-label="Open Elspeth, Storm Slayer">'+img(EL,{eager:true})+'</button><figcaption><b>Elspeth, Storm Slayer</b>Planeswalker · 5 mana · '+money(EL.usd)+'</figcaption></figure></div>'+
  '<div class="delta"><span>Price difference<br><small class="mut">Scryfall USD, '+D.fetched+'</small></span><b class="n">+'+money(diff)+'</b></div>'+
  '<h2 class="h2">A token doubler you can flash in, for a wipe that mostly hits your own board.</h2>'+
  '<p class="prose" style="margin-top:10px">Kindred Judgment spares one creature type. Your tokens come in 15 kinds, from Cats and Goblins to Knights and Soldiers, and Gandalf is an Avatar Wizard, so it mostly destroys your side. <b>Elspeth doubles every token you make</b>, and because she’s legendary, Gandalf lets you cast her at the end of an opponent’s turn.</p>'+
  '<div class="gg"><div><h3 class="pos">You gain</h3><ul>'+gain.map(function(x){return '<li><span class="pos">'+I.plus+'</span><div><b>'+x[0]+'</b> '+x[1]+'</div></li>'}).join('')+'</ul></div><div><h3 class="neg">You give up</h3><ul>'+lose.map(function(x){return '<li><span class="neg">'+I.minus+'</span><div><b>'+x[0]+'</b> '+x[1]+'</div></li>'}).join('')+'</ul></div></div>'+
  imp+(st.applied?'<p class="applied"><b>Swap applied.</b> Elspeth is in your Planeswalkers and Kindred Judgment is out. Undo any time.</p>':'')+
  '</section>'+LEGAL+'</main>'+act(a)+cap('upgrades')}

/* ---------- card viewer: card comes forward over the dimmed grid ----------
   Five recycled slots move with translate3d. Each slot shows the tile image (already decoded from the grid)
   with the large scan faded in on top once decoded. Neighbours +-3 are pre-decoded, so a swipe never
   creates an img element or waits on the network. */
var V={list:[],i:0,fromApp:false,back:false,busy:false,slots:[],dx:0};
var DEC={};
function decode(u){if(!u)return Promise.resolve();if(DEC[u])return DEC[u].p;var im=new Image();im.decoding='async';im.src=u;var e={ok:false,im:im};
  e.p=(im.decode?im.decode():new Promise(function(r,j){im.onload=r;im.onerror=j})).then(function(){e.ok=true}).catch(function(){e.ok=im.complete&&im.naturalWidth>0});DEC[u]=e;return e.p}
function isDec(u){return !!(DEC[u]&&DEC[u].ok)}
function ctxList(base){if(base==='list')return deckOrder();if(base==='analysis')return GC.concat([KJ,EL]);if(base==='upgrades')return [KJ,EL];if(base==='decks')return [by['gandalf-the-white']];return ['gandalf-the-white','ocelot-pride','anointed-procession','archon-of-emeria'].map(function(s){return by[s]})}
function sw(){return Math.min(272,Math.round(window.innerWidth*.66))}
function cardAt(k){var n=V.list.length;return V.list[((V.i+k)%n+n)%n]}
function hiSrc(c,k){return (V.back&&k===0&&c.back&&!st.pr[c.s])?'img/'+c.s+'-back-lg.webp':src(c,true)}
function preload(){var n=V.list.length;for(var k=-3;k<=3;k++){if(n<2&&k)continue;var c=cardAt(k);decode(src(c,false));if(Math.abs(k)<=2)decode(src(c,true))}}
function openViewer(base,s){
  V.list=ctxList(base);V.i=V.list.findIndex(function(c){return c.s===s});if(V.i<0){V.list=[by[s]];V.i=0}V.back=false;
  var v=document.querySelector('.viewer');
  if(!v){v=document.createElement('div');v.className='viewer';v.setAttribute('role','dialog');v.setAttribute('aria-modal','true');v.setAttribute('aria-label','Card viewer');
    v.innerHTML='<div class="scrim" data-a="close"></div><div class="v-top"><button class="ib" data-a="close" aria-label="Close and return">'+I.x+'</button><span class="v-count n" id="vcount"></span><span style="width:44px" aria-hidden="true"></span></div>'+
     '<div class="v-body"><div class="car" id="car"><button class="v-arrow l" data-a="prev" aria-label="Previous card">'+I.back+'</button><div class="track" id="track"></div><button class="v-arrow r" data-a="next" aria-label="Next card">'+I.next+'</button></div><div id="vinfo"></div></div>';
    document.body.appendChild(v);document.documentElement.style.overflow='hidden';document.body.classList.add('viewing');buildSlots();bindSwipe(document.getElementById('car'))}
  layoutSlots(true);drawInfo();preload()}
function buildSlots(){var t=document.getElementById('track');V.slots=[];t.innerHTML='';
  for(var k=-2;k<=2;k++){var el=document.createElement('div');el.className='slot';el.innerHTML='<div class="slide"><img class="cardimg lo" alt="" width="488" height="680" decoding="async"><img class="cardimg hi" alt="" width="672" height="936" decoding="async"></div>';
    t.appendChild(el);V.slots.push({el:el,k:k,lo:el.querySelector('.lo'),hi:el.querySelector('.hi'),key:null})}}
function fillSlot(sl,force){var n=V.list.length,c=cardAt(sl.k),hs=hiSrc(c,sl.k),key=c.s+'|'+hs;
  sl.el.style.visibility=(n<2&&sl.k!==0)||(n===2&&Math.abs(sl.k)>1)?'hidden':'';
  sl.el.classList.toggle('side',sl.k!==0);sl.el.setAttribute('aria-hidden',sl.k!==0);sl.hi.alt=sl.k===0?c.n:'';
  if(sl.key===key&&!force)return;sl.key=key;var ls=src(c,false);
  if(sl.lo.getAttribute('src')!==ls)sl.lo.src=ls;
  if(isDec(hs)){if(sl.hi.getAttribute('src')!==hs)sl.hi.src=hs;sl.hi.classList.add('on')}
  else{sl.hi.classList.remove('on');decode(hs).then(function(){if(sl.key===key){sl.hi.src=hs;sl.hi.classList.add('on')}})}}
function layoutSlots(force){var w=sw(),g=12,t=document.getElementById('track');if(!t)return;
  t.style.setProperty('--sw',w+'px');t.style.left=((window.innerWidth-w)/2)+'px';
  V.slots.forEach(function(sl){sl.el.style.transform='translate3d('+(sl.k*(w+g))+'px,0,0)';fillSlot(sl,force)});
  document.getElementById('vcount').textContent=(V.i+1)+' / '+V.list.length}
function drawSlides(){layoutSlots(true)}
function setDx(x,anim){var t=document.getElementById('track');t.style.transition=anim?'transform .26s cubic-bezier(.2,.8,.2,1)':'none';t.style.transform='translate3d('+x+'px,0,0)'}
function go(d){if(V.list.length<2||V.busy)return;var w=sw()+12;V.busy=true;setDx(-d*w,true);
  setTimeout(function(){V.i=(V.i+d+V.list.length)%V.list.length;V.back=false;
    V.slots.forEach(function(sl){sl.k-=d;if(sl.k<-2)sl.k+=5;if(sl.k>2)sl.k-=5});
    setDx(0,false);layoutSlots(false);V.busy=false;
    setTimeout(function(){history.replaceState(null,'','#/'+cur.base+'/c/'+V.list[V.i].s);drawInfo();setTimeout(preload,60)},40)},265)}
function bindSwipe(el){var x0=null,y0=0,dx=0,lock=null,t0=0,pid=null,raf=0;
  el.addEventListener('pointerdown',function(e){if(V.busy||V.list.length<2||e.button>0||e.target.closest('.v-arrow'))return;x0=e.clientX;y0=e.clientY;dx=0;lock=null;t0=performance.now();pid=e.pointerId});
  el.addEventListener('pointermove',function(e){if(x0===null||e.pointerId!==pid)return;dx=e.clientX-x0;var dy=e.clientY-y0;
    if(lock===null&&(Math.abs(dx)>6||Math.abs(dy)>6)){lock=Math.abs(dx)>Math.abs(dy);if(lock){try{el.setPointerCapture(pid)}catch(_){}}else{x0=null;return}}
    if(lock&&!raf)raf=requestAnimationFrame(function(){raf=0;if(x0!==null)setDx(dx,false)})});
  function end(e){if(x0===null||(e&&e.pointerId!==pid))return;x0=null;if(raf){cancelAnimationFrame(raf);raf=0}if(!lock)return;var v=Math.abs(dx)/(performance.now()-t0);
    if(Math.abs(dx)>64||(v>.4&&Math.abs(dx)>20))go(dx<0?1:-1);else setDx(0,true);V.swiped=performance.now()}
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',function(e){if(lock)end(e);else x0=null});
  el.addEventListener('click',function(e){if(V.swiped&&performance.now()-V.swiped<350){e.stopPropagation();e.preventDefault()}},true)}
function drawInfo(){var box=document.getElementById('vinfo');if(!box)return;var c=V.list[V.i],q=st.qty[c.s],inDeck=st.base[c.s]>0||q>0,cmd=c.sec==='Commander';
  box.innerHTML='<div class="v-info"><h2>'+esc(c.n)+'</h2><p class="tl2">'+esc(c.tl)+' '+mana(c.mc)+(c.gc?' <span class="gcword">Game Changer</span>':'')+'</p>'+
  '<div class="v-row">'+(inDeck&&!cmd?'<div class="stepper" role="group" aria-label="Copies in deck"><button data-dec="'+c.s+'" aria-label="Remove a copy"'+(q===0?' disabled':'')+'>'+I.minus+'</button><span class="n">'+q+'</span><button data-inc="'+c.s+'" aria-label="Add a copy">'+I.plus+'</button></div>':'<span class="tag">'+(cmd?'Commander':'Not in your deck')+'</span>')+
  '<div class="v-price"><b class="n" id="vprice">'+money(price(c))+'</b><span>Scryfall · '+FIN[st.pr[c.s]?st.pr[c.s].finish:(c.fin&&c.fin[0])||'nonfoil']+'</span></div></div>'+
  (inDeck?'<button class="printbtn" data-print="'+c.s+'">'+I.layers+'<span><b>Change printing</b><small id="vprint">'+esc(printLabel(c))+'</small></span>'+I.next+'</button>':'')+
  (c.back?'<button class="btn sm" style="margin-top:10px" data-a="flip">'+I.flip+(V.back?'Front face':'Other face')+'</button>':'')+
  '<div class="why"><h3>In this deck</h3><p>'+esc(c.note||('Fills '+(c.roles.length?c.roles.join(' and ').toLowerCase():'a mana slot')+' for Gandalf’s plan.'))+'</p>'+(c.roles.length||c.gc?'<div class="tags">'+c.roles.map(function(r){return '<span class="tag">'+r+'</span>'}).join('')+(c.gc?'<span class="gcword">Game Changer: counts toward the bracket</span>':'')+'</div>':'')+'</div>'+
  '<div style="display:flex;gap:10px;margin-top:14px">'+(inDeck&&q>0&&!cmd?'<button class="btn sm grow" data-a="remove" data-s="'+c.s+'">'+I.trash+'Remove all</button>':'')+'<a class="btn sm grow" href="'+esc(c.uri)+'" target="_blank" rel="noopener">'+I.ext+'Scryfall</a></div>'+
  '<p class="credit" style="margin-top:12px">Illustrated by '+esc((st.pr[c.s]&&st.pr[c.s].artist)||c.artist)+'. Swipe the card or use the arrows to browse '+(cur.base==='list'?'the deck':'these cards')+'.</p></div>'}
function closeViewer(){var v=document.querySelector('.viewer');if(!v)return;var last=V.list[V.i];v.remove();V.slots=[];document.body.classList.remove('viewing');document.documentElement.style.overflow='';closeSheet();
  var tt=document.querySelector('.toast.hi');if(tt)tt.classList.remove('hi');window.scrollTo(0,st.scroll[cur.base]);
  if(cur.base==='list'&&last){var el=document.getElementById('g-'+last.s);if(el&&el.offsetParent){var r=el.getBoundingClientRect();if(r.top<150||r.bottom>window.innerHeight-90)window.scrollBy(0,r.top-window.innerHeight/3);
    el.animate([{boxShadow:'0 0 0 3px #8B8CF8'},{boxShadow:'0 0 0 0 rgba(139,140,248,0)'}],{duration:1100,easing:'ease-out'})}}}
/* ---------- ⋯ menu and printing picker ---------- */
function moreMenu(s){var c=by[s];sheet('<h3>'+esc(c.n)+'</h3><p class="mut" style="margin-top:2px;font-size:13px">'+esc(printLabel(c))+'</p><div style="display:grid;gap:8px;margin-top:14px">'+
  '<button class="printbtn" data-print="'+s+'" style="margin:0">'+I.layers+'<span><b>Change printing</b><small>Alternate art, promos, Secret Lair, foils</small></span>'+I.next+'</button>'+
  '<button class="printbtn" data-card="'+s+'" style="margin:0">'+I.eye+'<span><b>Open card</b><small>Read it full size</small></span>'+I.next+'</button>'+
  (st.qty[s]>0?'<button class="printbtn" data-a="remove" data-s="'+s+'" style="margin:0">'+I.trash+'<span><b class="neg">Remove all copies</b><small>Undo stays available</small></span></button>':'')+'</div>')}
var PC={};
var PK={};
function printTags(p){var t=[];if(p.set==='sld'||/secret lair/i.test(p.set_name))t.push('Secret Lair');if(p.promo||p.set_type==='promo')t.push('Promo');if(p.border_color==='borderless')t.push('Borderless');if(p.full_art)t.push('Full art');
  (p.frame_effects||[]).forEach(function(f){if(f==='showcase')t.push('Showcase');if(f==='extendedart')t.push('Extended art');if(f==='inverted'&&t.indexOf('Borderless')<0)t.push('Alt frame')});return t}
function iu(p){return p.image_uris||(p.card_faces&&p.card_faces[0].image_uris)||{}}
function pprice(p,f){var k=f==='foil'?'usd_foil':f==='etched'?'usd_etched':'usd';var v=p.prices&&p.prices[k];return v?parseFloat(v):null}
function loadPrints(c){if(PC[c.s])return Promise.resolve(PC[c.s]);
  var url='https://api.scryfall.com/cards/search?order=released&dir=desc&unique=prints&q='+encodeURIComponent('oracleid:'+c.oid+' game:paper');var out=[],pages=0;
  function page(u){return fetch(u,{headers:{Accept:'application/json'}}).then(function(r){if(!r.ok)throw new Error('Scryfall '+r.status);return r.json()}).then(function(d){out=out.concat(d.data);pages++;if(d.has_more&&pages<4)return page(d.next_page);PK.more=!!d.has_more})}
  return page(url).then(function(){PC[c.s]=out;PK.live=true;return out}).catch(function(){
    if(c.s==='path-to-exile')return fetch('prints-path-to-exile.json').then(function(r){return r.json()}).then(function(d){PC[c.s]=d;PK.live=false;return d});
    throw new Error('offline')})}
function openPicker(s){var c=by[s];PK={s:s,f:'All',sel:null,fin:null};
  var cur0=st.pr[s];
  var el=sheet('<div class="pk-head"><div><h3>Choose a printing</h3><small>'+esc(c.n)+' · paper printings from Scryfall</small></div><button class="ib" data-a="closesheet" aria-label="Close">'+I.x+'</button></div>'+
   '<div class="pk-prev" id="pkprev"></div><div class="pk-filter" id="pkf"></div><div class="pk-list"><div class="pk-grid" id="pkgrid">'+Array(9).join('<div><div class="cardimg" style="animation:none"></div><b style="background:var(--panel);height:10px;border-radius:4px;margin-top:8px"></b></div>')+'</div></div>'+
   '<div class="pk-foot"><button class="btn" data-a="closesheet">Cancel</button><button class="btn pri" id="pkuse" data-a="useprint" disabled>Use this printing</button></div>','picker');
  drawPrev(c,null);
  loadPrints(c).then(function(list){if(PK.s!==s)return;PK.list=list;
    var curId=cur0?cur0.id:null;PK.sel=list.filter(function(p){return curId?p.id===curId:(p.set.toUpperCase()===c.set&&p.collector_number===c.cn)})[0]||null;PK.cur=PK.sel?PK.sel.id:null;
    PK.fin=cur0?cur0.finish:(PK.sel?((c.fin&&PK.sel.finishes.indexOf(c.fin[0])>-1)?c.fin[0]:PK.sel.finishes[0]):null);drawFilters();drawGrid();drawPrev(c,PK.sel)})
  .catch(function(){var g=document.getElementById('pkgrid');if(g)g.outerHTML='<p class="empty">Scryfall didn’t answer. Check your connection and try again.</p>'})}
function filt(p){var t=printTags(p);if(PK.f==='All')return true;if(PK.f==='Alt art')return t.some(function(x){return /Borderless|Full art|Showcase|Extended|Alt frame/.test(x)});if(PK.f==='Promos')return t.indexOf('Promo')>-1;if(PK.f==='Secret Lair')return t.indexOf('Secret Lair')>-1;if(PK.f==='Foil')return p.finishes.indexOf('foil')>-1||p.finishes.indexOf('etched')>-1;return true}
function drawFilters(){var f=document.getElementById('pkf');if(!f)return;f.innerHTML=['All','Alt art','Promos','Secret Lair','Foil'].map(function(k){var n=PK.list.filter(function(p){var o=PK.f;PK.f=k;var r=filt(p);PK.f=o;return r}).length;return n?'<button class="'+(PK.f===k?'on':'')+'" data-pf="'+k+'">'+k+' <span class="n">'+n+'</span></button>':''}).join('')}
function drawGrid(){var g=document.getElementById('pkgrid');if(!g)return;var l=PK.list.filter(filt);
  g.innerHTML=l.map(function(p){var pr=pprice(p,p.finishes[0]),on=PK.sel&&PK.sel.id===p.id;
    return '<button data-pid="'+p.id+'" class="'+(on?'on':'')+'" aria-pressed="'+on+'"><img class="cardimg" src="'+esc(iu(p).small?iu(p).normal:'')+'" alt="'+esc(p.set_name)+' #'+esc(p.collector_number)+'" width="488" height="680" loading="lazy"><b>'+esc(p.set_name)+'</b><span>#'+esc(p.collector_number)+' · '+(pr!=null?'$'+pr.toFixed(2):'—')+'</span>'+(p.id===PK.cur?'<em>In your deck</em>':printTags(p).length?'<em>'+esc(printTags(p)[0])+'</em>':'')+'</button>'}).join('')+
   (PK.more?'<p class="credit" style="grid-column:1/-1">Showing the newest '+PK.list.length+' printings.</p>':'')}
function drawPrev(c,p){var box=document.getElementById('pkprev');if(!box)return;
  if(!p){box.innerHTML='<img class="cardimg" src="'+src(c)+'" alt="'+esc(c.n)+'" width="488" height="680"><div class="meta"><b>'+esc(printLabel(c))+'</b><span>Loading every paper printing…</span></div>';return}
  var fins=p.finishes.filter(function(f){return FIN[f]});if(fins.indexOf(PK.fin)<0)PK.fin=fins[0];
  box.innerHTML='<img class="cardimg" src="'+esc(iu(p).normal)+'" alt="'+esc(c.n)+', '+esc(p.set_name)+'" width="488" height="680"><div class="meta"><b>'+esc(p.set_name)+'</b><span>'+esc(p.set.toUpperCase())+' #'+esc(p.collector_number)+' · '+esc((p.released_at||'').slice(0,4))+(p.artist?' · '+esc(p.artist):'')+'</span>'+(printTags(p).length?'<span class="iris">'+esc(printTags(p).join(' · '))+'</span>':'')+
  '<div class="fin" role="radiogroup" aria-label="Finish">'+fins.map(function(f){var v=pprice(p,f);return '<button role="radio" aria-checked="'+(PK.fin===f)+'" class="'+(PK.fin===f?'on':'')+'" data-fin="'+f+'">'+FIN[f]+'<b>'+(v!=null?'$'+v.toFixed(2):'—')+'</b></button>'}).join('')+'</div></div>';
  var u=document.getElementById('pkuse');if(u){var same=p.id===PK.cur&&PK.fin===(st.pr[c.s]?st.pr[c.s].finish:((c.fin&&c.fin[0])||p.finishes[0]));u.disabled=same;u.textContent=same?'Current printing':'Use this printing'}}
function usePrint(){var c=by[PK.s],p=PK.sel;if(!p)return;var isDeckDefault=p.set.toUpperCase()===c.set&&p.collector_number===c.cn&&PK.fin===((c.fin&&c.fin[0])||'nonfoil');
  var prev=st.pr[c.s]||null;st.hist.push({t:'pr',s:c.s,prev:prev});
  if(isDeckDefault)delete st.pr[c.s];else st.pr[c.s]={id:p.id,set:p.set,set_name:p.set_name,cn:p.collector_number,finish:PK.fin,usd:pprice(p,PK.fin),normal:iu(p).normal,large:iu(p).large||iu(p).normal,artist:p.artist};
  closeSheet();toast('Printing changed to '+esc(p.set_name)+' · quantity and analysis unchanged',true);changed(c.s);drawSlides();drawInfo()}

/* ---------- router ---------- */
var VIEWS={decks:vDecks,deck:vDeck,list:vList,analysis:vAnalysis,upgrades:vUpgrades},cur={base:null},pendingJump=null;
function parse(){var p=location.hash.replace(/^#\/?/,'').split('/');return {base:VIEWS[p[0]]?p[0]:'decks',card:p[1]==='c'?p[2]:null,anchor:p[1]&&p[1]!=='c'?p[1]:null}}
function render(keep){var y=window.scrollY;document.body.classList.toggle('tint',cur.base!=='decks');document.body.style.cssText=deckVars(DECKS[0]);app.innerHTML=VIEWS[cur.base]();var hasAct=!!app.querySelector('.act');document.body.classList.toggle('has-actbar',hasAct);
  if(keep){var m=app.querySelector('.screen');if(m)m.style.animation='none';window.scrollTo(0,y)}onScroll();bindInputs()}
function route(){var r=parse();
  if(r.base!==cur.base){if(cur.base)st.scroll[cur.base]=window.scrollY;cur.base=r.base;closeSheet();var o=document.querySelector('.toast');if(o)o.remove();
    var v=document.querySelector('.viewer');if(v){v.remove();document.body.classList.remove('viewing');document.documentElement.style.overflow=''}
    render(false);var y=r.base==='list'?(st.scroll.list||0):0;
    if(r.base==='list'&&pendingJump){var el=document.getElementById('sec-'+pendingJump);pendingJump=null;if(el)y=el.getBoundingClientRect().top+window.scrollY-160}
    window.scrollTo(0,y);if(r.anchor){var a=document.getElementById(r.anchor);if(a)window.scrollTo(0,a.getBoundingClientRect().top+window.scrollY-70)}}
  if(r.card&&by[r.card]){st.scroll[cur.base]=window.scrollY;openViewer(cur.base,r.card)}else if(document.querySelector('.viewer'))closeViewer()}
window.addEventListener('hashchange',route);

/* ---------- events ---------- */
function onScroll(){var b=document.querySelector('.bar');if(b)b.classList.toggle('scrolled',window.scrollY>4)}
window.addEventListener('scroll',onScroll,{passive:true});
function bindInputs(){var q=document.getElementById('q');if(!q)return;q.addEventListener('input',function(){st.q=q.value;var pos=q.selectionStart;render(true);var n=document.getElementById('q');n.focus();try{n.setSelectionRange(pos,pos)}catch(e){}})}
document.addEventListener('click',function(e){
  var t=e.target.closest('[data-card],[data-inc],[data-dec],[data-more],[data-print],[data-sec],[data-jump],[data-jumpto],[data-pid],[data-pf],[data-fin],[data-a]');if(!t)return;
  if(t.dataset.card){e.preventDefault();closeSheet();if(document.querySelector('.viewer')){var i=V.list.findIndex(function(c){return c.s===t.dataset.card});if(i>-1){V.i=i;drawSlides();drawInfo();return}}V.fromApp=true;location.hash='#/'+cur.base+'/c/'+t.dataset.card;return}
  if(t.dataset.inc){e.preventDefault();bump(t.dataset.inc,1);return}
  if(t.dataset.dec){e.preventDefault();bump(t.dataset.dec,-1);return}
  if(t.dataset.more){e.preventDefault();moreMenu(t.dataset.more);return}
  if(t.dataset.print){e.preventDefault();openPicker(t.dataset.print);return}
  if(t.dataset.sec){e.preventDefault();toggleSec(t.dataset.sec);return}
  if(t.dataset.jump){e.preventDefault();var el=document.getElementById('sec-'+t.dataset.jump);if(el)window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY-160,behavior:'smooth'});return}
  if(t.dataset.jumpto){pendingJump=t.dataset.jumpto;return}
  if(t.dataset.pid){var p=PK.list.filter(function(x){return x.id===t.dataset.pid})[0];PK.sel=p;PK.fin=p.finishes[0];document.querySelectorAll('#pkgrid button').forEach(function(b){var on=b.dataset.pid===p.id;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});drawPrev(by[PK.s],p);return}
  if(t.dataset.pf){PK.f=t.dataset.pf;drawFilters();drawGrid();return}
  if(t.dataset.fin){PK.fin=t.dataset.fin;drawPrev(by[PK.s],PK.sel);return}
  var a=t.dataset.a;
  if(a==='undo')undo();
  else if(a==='prev')go(-1);else if(a==='next')go(1);
  else if(a==='save'){for(var k in st.qty)st.base[k]=st.qty[k];st.hist=[];var keep=st.pr;st.pr={};for(var s in keep){by[s].usd=keep[s].usd;by[s]._saved=keep[s]}restoreSaved();toast('Saved on this phone only. Nothing is sent anywhere.',false);render(true)}
  else if(a==='acc'){var box=t.parentNode,o=box.classList.toggle('open');t.setAttribute('aria-expanded',o)}
  else if(a==='close'){if(V.fromApp){V.fromApp=false;history.back()}else location.replace('#/'+cur.base)}
  else if(a==='flip'){V.back=!V.back;drawSlides();drawInfo()}
  else if(a==='remove'){closeSheet();var s2=t.dataset.s;setQty(s2,0,esc(by[s2].n)+' removed from the deck')}
  else if(a==='other')toast('Only Gandalf is loaded in this concept.',false);
  else if(a==='preview'){st.preview=true;render(true);var im=document.getElementById('impact');if(im)setTimeout(function(){window.scrollTo({top:im.getBoundingClientRect().top+window.scrollY-80,behavior:'smooth'})},50)}
  else if(a==='unpreview'){st.preview=false;render(true)}
  else if(a==='apply')sheet('<h3>Swap Kindred Judgment for Elspeth, Storm Slayer?</h3><p>Your decklist updates on this phone. The bracket stays 4 and the deck still has 100 cards. You can undo it afterward.</p><div class="acts"><button class="btn" data-a="closesheet">Cancel</button><button class="btn pri" data-a="confirm">Apply swap</button></div>');
  else if(a==='closesheet')closeSheet();
  else if(a==='useprint')usePrint();
  else if(a==='confirm'){closeSheet();st.qty[KJ.s]=0;st.qty[EL.s]=1;st.hist.push({t:'swap',s:KJ.s});st.applied=true;st.preview=false;toast('Swap applied: Elspeth in, Kindred Judgment out.',true);render(true)}
  else if(a==='unswap'){st.qty[KJ.s]=1;st.qty[EL.s]=0;st.applied=false;st.hist=st.hist.filter(function(h){return h.t!=='swap'});toast('Swap undone. Kindred Judgment is back.',false);render(true)}
});
function restoreSaved(){for(var s in by){var c=by[s];if(c._saved){st.pr[s]=c._saved}}} // saved printings stay as the deck's printing
document.addEventListener('keydown',function(e){if(!document.querySelector('.viewer'))return;if(e.key==='Escape')document.querySelector('.v-top [data-a=close]').click();if(e.key==='ArrowRight')go(1);if(e.key==='ArrowLeft')go(-1)});
window.addEventListener('resize',function(){if(document.querySelector('.viewer'))layoutSlots(false)});
window.__ec={V:V,DEC:DEC,isDec:isDec,src:src,cardAt:cardAt};
if(!location.hash)history.replaceState(null,'','#/decks');
route();
})();
