/* Evercraft concept v4. Static app. Network calls go only to Scryfall's public API (search, printings, collection)
   and its image CDN. Google sign-in is simulated on this phone. Saved state lives in this browser's localStorage. */
(function(){
"use strict";
var D=window.EC, app=document.getElementById('app'), TEST=/[?&]test\b/.test(location.search);
var DECK_NAME='Gandalf: Kingmaking and Betrayal', CMD='gandalf-the-white';
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function money(v){return v==null?'—':'$'+v.toFixed(2)}
function slug(n){return String(n).toLowerCase().replace(/\/\/.*$/,'').replace(/[’']/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}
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
 eye:P+'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',check:P+'<path d="M20 6 9 17l-5-5"/></svg>',
 menu:P+'<path d="M4 7h16M4 12h16M4 17h16"/></svg>',home:P+'<path d="M4 11 12 4l8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>',
 decks:P+'<rect x="6" y="3" width="13" height="17" rx="2"/><path d="M3 7v12a2 2 0 0 0 2 2h10"/></svg>',
 cards:P+'<rect x="4" y="3" width="11" height="16" rx="2"/><path d="M18 6l2 1-4 14-3-1"/></svg>',
 newd:P+'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 8v8M8 12h8"/></svg>',imp:P+'<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/></svg>',
 book:P+'<path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/></svg>',
 gauge:P+'<path d="M12 14l4-4"/><path d="M3.3 17a9 9 0 1 1 17.4 0"/></svg>',gear:P+'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
 help:P+'<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>',out:P+'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>',
 image:P+'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/></svg>',paste:P+'<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>',
 warn:P+'<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
 sort:P+'<path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/></svg>'
};
var GOOGLE='<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
function mana(cost){var m=(cost||'').match(/\{[^}]+\}/g)||[];return '<span class="mana" role="img" aria-label="'+esc(cost)+'">'+m.map(function(t){var k=t.slice(1,-1).replace('/','');return /^[WUBRGC0-9X]$|^1[0-6]$|^[WUBRG][WUBRGP]$/.test(k)?'<img src="mana/'+k+'.svg" alt="" width="16" height="16">':'<i class="ms">'+esc(k)+'</i>'}).join('')+'</span>'}

/* ---------- persisted state (this browser only) ---------- */
var LS='ec4';
function load(){try{return JSON.parse(localStorage.getItem(LS))||{}}catch(e){return {}}}
var SV=load();
function persist(){try{localStorage.setItem(LS,JSON.stringify(SV))}catch(e){}}
SV.pr=SV.pr||{};SV.extra=SV.extra||[];SV.qty=SV.qty||null;SV.lib=SV.lib||[];SV.prefs=SV.prefs||{noInfinite:true,bracket:4};SV.runs=SV.runs||null;

/* ---------- deck model ---------- */
var all=[],by={};
D.sections.forEach(function(s){s.cards.forEach(function(c){c.sec=s.id;all.push(c);by[c.s]=c})});
var EL=D.extra['Elspeth, Storm Slayer'];EL.sec='Planeswalker';by[EL.s]=EL;
var KJ=by['kindred-judgment'];
SV.extra.forEach(function(c){if(!by[c.s]){by[c.s]=c;all.push(c)}});
var st={qty:{},base:{},hist:[],pr:{},preview:false,closed:{},scroll:{},q:''};
all.forEach(function(c){st.base[c.s]=c.extra?0:c.q});st.base[EL.s]=0;
if(SV.qty)for(var k0 in SV.qty)st.base[k0]=SV.qty[k0];
for(var k1 in st.base)st.qty[k1]=st.base[k1];
function swapApplied(){return st.base[EL.s]>0&&!st.base[KJ.s]}
function total(){var t=0;for(var k in st.qty)t+=st.qty[k];return t}
function changes(){var n=0;for(var k in st.qty)if(st.qty[k]!==(st.base[k]||0))n++;return n+Object.keys(st.pr).length}
function isBasic(c){return /Basic Land/.test(c.tl)||c.any}
function secCards(id){var s=D.sections.filter(function(x){return x.id===id})[0];var cs=s.cards.slice();
  if(id==='Planeswalker'&&(st.qty[EL.s]>0||st.base[EL.s]>0))cs.push(EL);
  all.forEach(function(c){if(c.extra&&c.sec===id&&(st.qty[c.s]>0||st.base[c.s]>0))cs.push(c)});return cs}
function deckOrder(){var o=[];D.sections.forEach(function(s){secCards(s.id).forEach(function(c){o.push(c)})});return o}
function curPr(c){return st.pr[c.s]||SV.pr[c.s]||null}
function price(c){var p=curPr(c);return p?p.usd:c.usd}
function secPrice(cs){return cs.reduce(function(a,c){return a+(price(c)||0)*st.qty[c.s]},0)}
function secCount(cs){return cs.reduce(function(a,c){return a+st.qty[c.s]},0)}
function deckPrice(){return secPrice(deckOrder())}
function src(c,lg){var p=curPr(c);if(p)return lg?p.large:p.normal;if(c.remote)return lg?c.remote.large:c.remote.normal;return 'img/'+c.s+(lg?'-lg':'')+'.webp'}
function savedSrc(c,lg){var p=SV.pr[c.s];if(p)return lg?p.large:p.normal;return 'img/'+c.s+(lg?'-lg':'')+'.webp'}
function img(c,o){o=o||{};return '<img class="cardimg" src="'+esc(o.saved?savedSrc(c,o.lg):src(c,o.lg))+'" alt="'+esc(c.n)+'" width="488" height="680"'+(o.eager?' fetchpriority="high"':' loading="lazy" decoding="async"')+'>'}
var FIN={nonfoil:'Non-foil',foil:'Foil',etched:'Etched'};
function printLabel(c){var p=curPr(c);return p?(p.set_name+' · #'+p.cn+(p.finish!=='nonfoil'?' · '+FIN[p.finish]:'')):((c.setName||c.set)+' · #'+c.cn+(c.fin&&c.fin[0]&&c.fin[0]!=='nonfoil'?' · '+FIN[c.fin[0]]:''))}
function finOf(c){var p=curPr(c);return p?p.finish:(c.fin&&c.fin[0])||'nonfoil'}

/* deck art: an explicit cover wins; otherwise the saved commander printing; otherwise the deck's default art */
function deckArt(){var cv=SV.cover;if(cv)return {art:cv.art,artist:cv.artist,col:cv.col,cover:true,label:cv.n};
  var p=SV.pr[CMD];if(p){var cp=(D.cmdPrints||{})[p.id];return {art:p.art||(cp&&cp.art),artist:p.artist,col:(cp&&cp.col)||p.col||D.colors[CMD],cover:false}}
  return {art:'img/gandalf-the-white-art.webp',artist:D.gcArtist,col:D.colors[CMD],cover:false}}
var DECKS=[
 {id:'gandalf',name:DECK_NAME,cmd:'Gandalf the White',mc:'{W}',ci:'Mono-white',live:true},
 {id:'kaalia',name:'Kaalia, Destroyer of Worlds: Extinction Event',cmd:'Kaalia of the Vast',mc:'{R}{W}{B}',ci:'Mardu',art:'img/kaalia-of-the-vast-art.webp',artist:D.other['Kaalia of the Vast'].artist,col:D.colors['kaalia-of-the-vast'],when:'Edited 20 h ago',ord:2,price:1184,bracket:4},
 {id:'gisa',name:'Ghoulcaller Gisa: The Endless Horde',cmd:'Ghoulcaller Gisa',mc:'{B}',ci:'Mono-black',art:'img/ghoulcaller-gisa-art.webp',artist:D.other['Ghoulcaller Gisa'].artist,col:D.colors['ghoulcaller-gisa'],when:'Edited 22 h ago',ord:3,price:412,bracket:3}];
function gDeck(){var a=deckArt(),g=DECKS[0];g.art=a.art;g.artist=a.artist;g.col=a.col;g.cover=a.cover;g.label=a.label;return g}
function rgb(h){return [1,3,5].map(function(i){return parseInt(h.substr(i,2),16)}).join(',')}
function ink(h){return '#'+[1,3,5].map(function(i){var v=parseInt(h.substr(i,2),16);v=Math.round(v+(255-v)*.5);return ('0'+v.toString(16)).slice(-2)}).join('')}
function deckVars(d){return '--deck:'+d.col+';--deck-rgb:'+rgb(d.col)+';--deck-ink:'+ink(d.col)}
function ring(v,size,stroke,id){var r=(size-stroke)/2,c=2*Math.PI*r;return '<svg class="ring" viewBox="0 0 '+size+' '+size+'" width="'+size+'" height="'+size+'" aria-hidden="true"><defs><linearGradient id="'+id+'" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A5A6FF"/><stop offset="1" stop-color="var(--deck)"/></linearGradient></defs><circle cx="'+size/2+'" cy="'+size/2+'" r="'+r+'" fill="none" stroke="rgba(255,255,255,.09)" stroke-width="'+stroke+'"/><circle cx="'+size/2+'" cy="'+size/2+'" r="'+r+'" fill="none" stroke="url(#'+id+')" stroke-width="'+stroke+'" stroke-linecap="round" stroke-dasharray="'+(c*v/100).toFixed(1)+' '+c.toFixed(1)+'" transform="rotate(-90 '+size/2+' '+size/2+')"/></svg>'}

/* runtime art colour, same rule as tools/art_colors.py: most characterful mid-light cluster, normalised to L=.62 */
function hls(r,g,b){r/=255;g/=255;b/=255;var mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,h=0,s=0;if(mx!==mn){var d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;h/=6}return [h,l,s]}
function fromHls(h,l,s){function f(p,q,t){if(t<0)t+=1;if(t>1)t-=1;if(t<1/6)return p+(q-p)*6*t;if(t<.5)return q;if(t<2/3)return p+(q-p)*(2/3-t)*6;return p}var q=l<.5?l*(1+s):l+s-l*s,p=2*l-q;return '#'+[f(p,q,h+1/3),f(p,q,h),f(p,q,h-1/3)].map(function(v){return ('0'+Math.round(v*255).toString(16)).slice(-2)}).join('').toUpperCase()}
function artColor(url){return new Promise(function(res){var im=new Image();im.crossOrigin='anonymous';im.onload=function(){try{var w=60,h=44,cv=document.createElement('canvas');cv.width=w;cv.height=h;var x=cv.getContext('2d');x.drawImage(im,0,0,w,h);var d=x.getImageData(0,0,w,h).data,B={};
  for(var i=0;i<d.length;i+=4){var k=(d[i]>>5)+'-'+(d[i+1]>>5)+'-'+(d[i+2]>>5),b=B[k]||(B[k]=[0,0,0,0]);b[0]+=d[i];b[1]+=d[i+1];b[2]+=d[i+2];b[3]++}
  var best=null,tot=w*h;for(var kk in B){var b2=B[kk];if(b2[3]/tot<.02)continue;var c=hls(b2[0]/b2[3],b2[1]/b2[3],b2[2]/b2[3]);var sc=Math.sqrt(b2[3]/tot)*c[2]*c[2]*(c[1]>.15&&c[1]<.85?1:.2);if(!best||sc>best[0])best=[sc,c]}
  res(best?fromHls(best[1][0],.62,Math.min(Math.max(best[1][2],.45),.72)):D.colors[CMD])}catch(e){res(D.colors[CMD])}};im.onerror=function(){res(D.colors[CMD])};im.src=url})}

/* fit numerals inside rings at any value width (8.5, 77.5, 100.0) */
function fitNums(root){[].forEach.call((root||document).querySelectorAll('.fit[data-fit]'),function(el){el.style.fontSize='';var m=+el.dataset.fit,fs=parseFloat(getComputedStyle(el).fontSize),n=0;while(el.getBoundingClientRect().width>m&&fs>9&&n++<40){fs-=.5;el.style.fontSize=fs+'px'}})}
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){fitNums()});
/* ---------- Evercraft Power Rating and Commander Bracket (sample model for the concept) ----------
   The rating depends only on which cards are in the list, never on printings, so a printing change cannot move it. */
var ORIG={};all.forEach(function(c){ORIG[c.s]=c.extra?0:c.q});ORIG[EL.s]=0;
function qOf(m,s){return m[s]||0}
function deckSig(m){return Object.keys(m).filter(function(k){return m[k]>0}).sort().map(function(k){return k+':'+m[k]}).join(',')}
function ciOk(c){return !c.ci||c.ci.every(function(x){return x==='W'})}
function legalOk(c){return !c.legal||c.legal==='legal'}
function calcRating(m){var r=D.rating.total;
  if(qOf(m,EL.s)>0&&!qOf(m,KJ.s))r+=.2;else if(qOf(m,EL.s)>0)r+=.1;else if(!qOf(m,KJ.s))r-=.1;
  for(var s in m){if(s===EL.s||s===KJ.s)continue;var c=by[s];if(!c||isBasic(c))continue;var d=qOf(m,s)-(ORIG[s]||0);if(!d)continue;
    r+=d>0?(ciOk(c)&&legalOk(c)?.1:0):-.1}
  return Math.round(r*10)/10}
function gcList(m){return all.filter(function(c){return c.gc&&qOf(m,c.s)>0})}
function bracketOf(m){var n=gcList(m).length;return n>3?4:n>0?3:2}
function cardCount(m){var t=0;for(var k in m)t+=m[k];return t}
function effLands(m){var n=0,f=0;all.forEach(function(c){var q=qOf(m,c.s);if(!q)return;if(/\bLand\b/.test(c.tl.split('//')[0]))n+=q;else if(c.mdfcLand)f+=q});return {lands:n,faces:f,eff:n+f}}
function mkRun(m,srcLabel,at){var g=gcList(m);return {at:at||new Date().toISOString(),rating:calcRating(m),bracket:bracketOf(m),gc:g.map(function(c){return c.s}),sig:deckSig(m),cards:cardCount(m),lands:effLands(m),src:srcLabel,engine:'1.0.0'}}
if(!SV.runs){SV.runs=[mkRun(ORIG,'Imported from DeckCheck','2026-11-30T18:05:00-06:00')];SV.runs[0].sig=deckSig(ORIG)}
var AN={running:false};
function lastRun(){return SV.runs[SV.runs.length-1]||null}
function anState(){var r=lastRun();if(!r)return 'none';return r.sig===deckSig(st.base)?'current':'stale'}
function fmtWhen(iso){var d=new Date(iso);return d.toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/Chicago'})+', '+d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Chicago'})+' CT'}
function runAnalysis(from){if(AN.running)return;AN.running=true;AN.t0=performance.now();refreshStatus();
  setTimeout(function(){var r=mkRun(st.base,from);SV.runs.push(r);persist();AN.running=false;refreshStatus();
    if(cur.base==='analysis'||cur.base==='deck'||cur.base==='analyze')render(true);toast('Analysis updated · Evercraft Power Rating '+r.rating.toFixed(1)+' · Bracket '+r.bracket,false)},1400)}
function statusHTML(compact){var s=anState(),r=lastRun();
  if(AN.running)return '<div class="ast run" id="ast"><span class="dot"></span><div><b>Analyzing…</b><small>Previous results stay available'+(r?' · '+fmtWhen(r.at):'')+'</small></div></div>';
  if(s==='none')return '<div class="ast" id="ast"><div><b>No results yet</b><small>Rating and bracket appear after the first analysis</small></div><button class="btn sm pri" data-a="analyze">Analyze deck</button></div>';
  if(s==='stale')return '<div class="ast stale" id="ast">'+I.warn+'<div><b>Deck changed · Reanalyze</b><small>Results below are from '+fmtWhen(r.at)+'</small></div><button class="btn sm pri" data-a="analyze">Reanalyze</button></div>';
  return '<div class="ast ok" id="ast">'+I.check+'<div><b>Results are current</b><small>'+fmtWhen(r.at)+' · engine '+r.engine+'</small></div>'+(compact?'<a class="btn sm" href="#/analysis">View analysis</a>':'')+'</div>'}
function refreshStatus(){var a=document.getElementById('ast');if(a){var d=document.createElement('div');d.innerHTML=statusHTML(a.dataset.compact==='1');var n=d.firstChild;if(a.dataset.compact)n.dataset.compact=a.dataset.compact;a.replaceWith(n)}}

/* ---------- edits with undo ---------- */
function setQty(s,q,msg,canUndo){var prev=st.qty[s]||0;q=Math.max(0,q);if(q===prev)return;st.hist.push({t:'q',s:s,prev:prev});st.qty[s]=q;toast(msg,canUndo!==false);changed(s)}
function bump(s,d){var c=by[s],q=st.qty[s]||0;
  if(d>0&&q>=1&&!isBasic(c)){toast('Commander decks are singleton. Basic lands are the exception.',false);return}
  if(d<0&&q===0)return;
  setQty(s,q+d,d<0?(q===1?esc(c.n)+' removed from the deck':'Removed a copy of '+esc(c.n)):(q===0?esc(c.n)+' is back in':'Added a copy of '+esc(c.n)));}
function issues(c){var out=[];if(!ciOk(c))out.push('Outside Gandalf’s colour identity (white)');if(!legalOk(c))out.push(c.legal==='banned'?'Banned in Commander':'Not legal in Commander');return out}
function addCard(c,silent){var ex=by[c.s];
  if(ex){var q=st.qty[ex.s]||0;if(q>0&&!isBasic(ex)){toast(esc(ex.n)+' is already in the deck. Commander decks are singleton.',false);return false}
    st.hist.push({t:'q',s:ex.s,prev:q});st.qty[ex.s]=q+1;c=ex}
  else{c.extra=1;by[c.s]=c;all.push(c);st.base[c.s]=0;st.qty[c.s]=1;st.hist.push({t:'q',s:c.s,prev:0})}
  var is=issues(c),n=total();if(n>100)is.push('Deck is at '+n+' of 100. Cut '+(n-100)+' to stay legal');
  if(!silent)toast((is.length?'<b class="warn">'+esc(c.n)+' added, with '+(is.length>1?'issues':'an issue')+':</b> '+esc(is.join('. '))+'.':'Added '+esc(c.n)+' · '+n+' / 100'),true);
  changed(c.s,true);return true}
function undo(){var h=st.hist.pop();if(!h)return;
  if(h.t==='q')st.qty[h.s]=h.prev;
  else if(h.t==='pr'){if(h.prev)st.pr[h.s]=h.prev;else delete st.pr[h.s]}
  else if(h.t==='swap'){st.qty[EL.s]=h.prev.el;st.qty[KJ.s]=h.prev.kj}
  toast('Undone',false);changed(h.s,true);drawAdderCount()}
function save(){var sigBefore=deckSig(st.base),cmdBefore=JSON.stringify(SV.pr[CMD]||null),rb=calcRating(st.base),bb=bracketOf(st.base);
  for(var k in st.qty)st.base[k]=st.qty[k];SV.qty=Object.assign({},st.base);
  for(var s in st.pr)SV.pr[s]=st.pr[s];st.pr={};st.hist=[];
  SV.extra=all.filter(function(c){return c.extra&&st.base[c.s]>0});persist();
  var cmdChanged=JSON.stringify(SV.pr[CMD]||null)!==cmdBefore,stale=deckSig(st.base)!==sigBefore;
  if(cmdChanged&&!stale&&(calcRating(st.base)!==rb||bracketOf(st.base)!==bb))console.error('printing change moved the rating or bracket');
  toast(stale?'Saved on this phone. Deck changed, so the analysis needs a rerun.':cmdChanged?(SV.cover?'Saved. Commander printing updated; your chosen deck cover stays.':'Saved. The deck now uses this printing’s art.'):'Saved on this phone only. Nothing is sent anywhere.',false);render(true)}

/* ---------- toast / sheet ---------- */
var tT;
function toast(html,canUndo){var o=document.querySelector('.toast');if(o)o.remove();clearTimeout(tT);
  var t=document.createElement('div');var inv=!!document.querySelector('.viewer,.sheet');t.className='toast'+(inv?' hi inv':document.querySelector('.adder')?' hi':'');t.setAttribute('role','status');
  t.innerHTML='<span>'+html+'</span>'+(canUndo?'<button class="btn sm" data-a="undo">Undo</button>':'');document.body.appendChild(t);tT=setTimeout(function(){t.remove()},inv?3600:5200)}
function sheet(html,cls){closeSheet();var ot=document.querySelector('.toast');if(ot)ot.remove();var bg=document.createElement('div');bg.className='sheet-bg';bg.dataset.a='closesheet';
  var s=document.createElement('div');s.className='sheet '+(cls||'');s.setAttribute('role','dialog');s.setAttribute('aria-modal','true');s.innerHTML='<div class="grab"></div>'+html;
  document.body.appendChild(bg);document.body.appendChild(s);return s}
function closeSheet(){document.querySelectorAll('.sheet,.sheet-bg').forEach(function(e){e.remove()})}
/* ---------- chrome: header, bottom bars, drawer ---------- */
var USER={name:'Jonathan',email:'Google account (simulated)'};
function signedIn(){return !!SV.session}
function brand(){return '<a class="brand" href="#/home" aria-label="Evercraft home"><img class="i" src="brand/evercraft-icon-small-red.svg" alt="" width="28" height="28"><img class="w" src="brand/evercraft-wordmark-ivory.svg" alt="Evercraft" width="82" height="16"></a>'}
function menuBtn(){return '<button class="ib" data-a="drawer" aria-label="Open menu" aria-haspopup="dialog">'+I.menu+'</button>'}
function bar(o){
  var left=o.back?'<a class="ib" href="'+o.back+'" aria-label="'+esc(o.backLabel||'Back')+'">'+I.back+'</a>':menuBtn()+brand();
  var mid=o.title?'<div class="bar-title"><b>'+esc(o.title)+'</b>'+(o.sub?'<small id="barsub">'+o.sub+'</small>':'')+'</div>':'<span style="flex:1"></span>';
  var right=o.back?(o.right||'')+menuBtn():'<button class="avatar" data-a="drawer" aria-label="Account: '+USER.name+'">J</button>';
  return '<header class="bar'+(o.over?' over':'')+'"><div class="bar-row">'+left+mid+right+'</div></header>'}
var TABS=[['home','Home',I.home],['decks','Decks',I.decks],['analyze','Analyze',I.chart],['cards','Cards',I.cards]];
function tabs(on){return '<nav class="cap tabs" aria-label="Main"><div class="cap-in">'+TABS.map(function(x){var a=on===x[0];return '<a href="#/'+x[0]+'" class="'+(a?'on':'')+'"'+(a?' aria-current="page"':'')+'>'+x[2]+x[1]+'</a>'}).join('')+'</div></nav>'}
var CAP=[['deck','Overview',I.over],['list','Decklist',I.grid],['analysis','Analysis',I.chart],['upgrades','Upgrades',I.swap]];
function cap(on){var g=gDeck();return '<nav class="cap" aria-label="Deck navigation"><div class="cap-in"><a class="home" href="#/decks" aria-label="Back to Decks"><img id="dockthumb" src="'+esc(g.art)+'" alt="" width="34" height="34"></a><span class="sep"></span>'+
  CAP.map(function(x){return '<a href="#/'+x[0]+'" class="'+(on===x[0]?'on':'')+'"'+(on===x[0]?' aria-current="page"':'')+'>'+x[2]+x[1]+'</a>'}).join('')+'</div></nav>'}
function act(inner){return '<div class="act"><div class="act-in">'+inner+'</div></div>'}
var LEGAL='<p class="legal">Concept v4 for review. Google sign-in is simulated; edits, printings and covers are kept in this browser only. Card data, images and prices from Scryfall ('+D.fetched+'; search and printings load live). Evercraft is unofficial Fan Content permitted under the Wizards of the Coast Fan Content Policy. Not approved or endorsed by Wizards.</p>';
var DRAWER=[['newdeck','New Deck',I.newd],['import','Import Deck',I.imp],['#/guide/brackets','Commander Brackets Guide',I.book],['#/guide/rating','How Evercraft Power Rating Works',I.gauge],['#/profile','Profile & Settings',I.gear],['#/help','Help & Feedback',I.help]];
function openDrawer(){closeDrawer();var bg=document.createElement('div');bg.className='dr-bg';bg.dataset.a='closedrawer';
  var d=document.createElement('aside');d.className='drawer';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label','Menu');
  d.innerHTML='<div class="dr-top"><img src="brand/evercraft-icon-small-red.svg" alt="" width="34" height="34"><img class="w" src="brand/evercraft-wordmark-ivory.svg" alt="Evercraft" width="98" height="19"><button class="ib" data-a="closedrawer" aria-label="Close menu">'+I.x+'</button></div>'+
   '<div class="dr-acct"><span class="avatar lg">J</span><div><b>'+USER.name+'</b><small>Signed in with Google · simulated</small></div></div>'+
   '<nav class="dr-nav">'+DRAWER.map(function(x){return x[0][0]==='#'?'<a href="'+x[0]+'" data-a="closedrawer">'+x[2]+'<span>'+x[1]+'</span>'+I.next+'</a>':'<button data-a="'+x[0]+'">'+x[2]+'<span>'+x[1]+'</span>'+I.next+'</button>'}).join('')+
   '<button class="out" data-a="signout">'+I.out+'<span>Sign Out</span></button></nav>';
  document.body.appendChild(bg);document.body.appendChild(d);requestAnimationFrame(function(){d.classList.add('on');bg.classList.add('on')});var f=d.querySelector('[data-a=closedrawer]');if(f)f.focus({preventScroll:true})}
function closeDrawer(){document.querySelectorAll('.drawer,.dr-bg').forEach(function(e){e.remove()})}

/* ---------- sign-in (simulated Google) ---------- */
function vSignin(){return '<main class="signin"><div class="si-col"><img class="si-logo" src="brand/evercraft-logo-red.svg" alt="Evercraft" width="1218" height="884" fetchpriority="high">'+
  '<p class="si-w">Sign in to open your Grimoire.</p><button class="gbtn" data-a="google">'+GOOGLE+'<span>Continue with Google</span></button></div>'+
  '<p class="si-note">Concept build: Google sign-in is simulated on this phone.</p></main>'}

/* ---------- Home ---------- */
function deckTile(big){var g=gDeck(),r=lastRun();
  return '<a class="dtile live" href="#/deck" style="'+deckVars(g)+'"><img class="bg" id="tileart" src="'+esc(g.art)+'" alt="" width="626" height="457" fetchpriority="high"><div class="sh"></div>'+
   '<div class="dt-card">'+img(by[CMD],{eager:true,saved:true})+'</div>'+
   '<div class="dt-txt"><p class="eyebrow dc">'+esc(g.cmd)+' '+mana(g.mc)+'</p><h2>'+esc(g.name)+'</h2>'+
   '<div class="dt-meta"><span class="chip"><b class="n">'+(r?r.bracket:'—')+'</b> Bracket</span><span class="chip"><b class="n">'+(r?r.rating.toFixed(1):'—')+'</b> Power Rating <em class="sample">Sample</em></span><span class="chip"><b class="n">'+cardCount(st.base)+'</b> cards</span></div><p class="dt-cr" id="tilecredit">Art · '+esc(g.artist)+(g.cover?' · deck cover':'')+'</p></div>'+
   '<span class="dt-go">Resume '+I.arrow+'</span></a>'}
function otherTile(d){return '<button class="dtile small" data-a="other" style="'+deckVars(d)+'"><img class="bg" src="'+d.art+'" alt="" width="626" height="457" loading="lazy"><div class="sh"></div>'+
   '<div class="dt-txt"><p class="eyebrow dc">'+esc(d.cmd)+' '+mana(d.mc)+'</p><h2>'+esc(d.name)+'</h2><div class="dt-meta"><span class="chip">'+d.ci+'</span><span class="chip"><b class="n">100</b> cards</span><span class="chip quiet">'+d.when+'</span></div></div>'+
   '<span class="credit-chip">Art · '+esc(d.artist)+'</span></button>'}
function libTile(L){return '<a class="dtile small lib" href="#/analyze/saved/'+esc(L.id)+'" style="'+deckVars({col:L.col||'#8B8CF8'})+'">'+(L.art?'<img class="bg" src="'+esc(L.art)+'" alt="" width="626" height="457" loading="lazy">':'')+'<div class="sh"></div>'+
   '<div class="dt-txt"><p class="eyebrow dc">'+esc(L.cmd||'No commander yet')+'</p><h2>'+esc(L.name)+'</h2><div class="dt-meta"><span class="chip"><b class="n">'+L.count+'</b> cards</span><span class="chip quiet">'+(L.kind==='new'?'New deck':'Pasted list')+'</span></div></div></a>'}
function greet(){var h=new Date().getHours();return h<12?'Good morning':h<18?'Good afternoon':'Good evening'}
function vHome(){
  return bar({})+'<main class="screen"><section class="hello"><p class="eyebrow">'+greet()+', '+USER.name+'</p><h1>Home</h1></section>'+
  '<p class="resume-l"><i style="background:'+gDeck().col+'"></i>Last opened</p>'+deckTile()+
  '<h2 class="vh2">Recent decks <a class="link" href="#/decks">All decks '+I.next+'</a></h2>'+
  DECKS.slice(1).map(function(d){return '<button class="row-deck" data-a="other"><img src="'+d.art+'" alt="" width="72" height="52" loading="lazy"><div><b>'+esc(d.name)+'</b><span>'+esc(d.cmd)+' '+mana(d.mc)+'</span></div><span class="when">'+d.when.replace('Edited ','')+'</span></button>'}).join('')+
  '<a class="impcard" href="#/import">'+I.imp+'<div><b>Import Deck</b><span>Paste a list from Moxfield, Archidekt, DeckCheck or plain text.</span></div>'+I.next+'</a>'+
  LEGAL+'</main>'+tabs('home')}

/* ---------- Decks library ---------- */
var LIB={q:'',sort:'opened'};
function libItems(){var g=gDeck(),r=lastRun();var items=[{k:'g',name:g.name,cmd:g.cmd,ord:1,price:deckPrice(),bracket:r?r.bracket:0}].concat(DECKS.slice(1).map(function(d){return {k:d.id,name:d.name,cmd:d.cmd,ord:d.ord,price:d.price,bracket:d.bracket,d:d}}))
  .concat(SV.lib.map(function(L,i){return {k:'L',L:L,name:L.name,cmd:L.cmd||'',ord:0.5-i/100,price:0,bracket:L.run?L.run.bracket:0}}));
  var q=LIB.q.trim().toLowerCase();if(q)items=items.filter(function(x){return (x.name+' '+x.cmd).toLowerCase().indexOf(q)>-1});
  var f={opened:function(a,b){return a.ord-b.ord},name:function(a,b){return a.name.localeCompare(b.name)},price:function(a,b){return b.price-a.price},bracket:function(a,b){return b.bracket-a.bracket}}[LIB.sort];return items.sort(f)}
function libList(){var it=libItems();if(!it.length)return '<p class="empty">No deck matches “'+esc(LIB.q)+'”.</p>';
  return it.map(function(x){if(x.k==='g')return '<p class="resume-l"><i style="background:'+gDeck().col+'"></i>Last opened</p>'+deckTile();if(x.k==='L')return libTile(x.L);return otherTile(x.d)}).join('')}
function vDecks(){
  return bar({})+'<main class="screen"><section class="hello row"><div><p class="eyebrow">'+USER.name+'’s library</p><h1>Decks <span class="n cnt">'+(3+SV.lib.length)+'</span></h1></div><button class="btn sm pri" data-a="newdeck">'+I.plus+'New Deck</button></section>'+
  '<div class="libtools"><label class="search">'+I.search+'<span class="vh">Search decks</span><input id="dq" type="search" placeholder="Search decks" value="'+esc(LIB.q)+'" autocomplete="off" enterkeyhint="search"></label>'+
  '<label class="sortsel">'+I.sort+'<span class="vh">Sort decks</span><select id="dsort">'+[['opened','Last opened'],['name','Name'],['price','Price'],['bracket','Bracket']].map(function(o){return '<option value="'+o[0]+'"'+(LIB.sort===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label></div>'+
  '<div id="dlist">'+libList()+'</div>'+LEGAL+'</main>'+tabs('decks')}
/* ---------- Scryfall: search, collection lookup, normalised cards ---------- */
var SC={cache:{}};
function jget(u,o){return fetch(u,Object.assign({headers:{Accept:'application/json'}},o||{})).then(function(r){if(r.status===404)return {data:[]};if(!r.ok)throw new Error('Scryfall '+r.status);return r.json()})}
function face(p){return p.card_faces&&!p.image_uris?p.card_faces[0]:p}
function iuOf(p){return p.image_uris||(p.card_faces&&p.card_faces[0].image_uris)||{}}
function secFor(tl){var f=(tl||'').split('//')[0];if(/Creature/.test(f))return 'Creature';if(/Planeswalker/.test(f))return 'Planeswalker';if(/Land/.test(f))return 'Land';if(/Instant/.test(f))return 'Instant';if(/Sorcery/.test(f))return 'Sorcery';if(/Artifact/.test(f))return 'Artifact';return 'Enchantment'}
function normCard(p){var f=face(p),u=iuOf(p),fin=(p.finishes||['nonfoil'])[0],faces=p.card_faces||[];
  var mdfc=p.layout==='modal_dfc'&&faces.length>1&&/Land/.test(faces[1].type_line||'')&&!/Land/.test(faces[0].type_line||'');
  return {s:slug(p.name),n:p.name,q:0,tl:p.type_line||f.type_line||'',mc:f.mana_cost||p.mana_cost||'',mv:p.cmc||0,usd:p.prices&&p.prices[fin==='foil'?'usd_foil':fin==='etched'?'usd_etched':'usd']?parseFloat(p.prices[fin==='foil'?'usd_foil':fin==='etched'?'usd_etched':'usd']):null,
   set:(p.set||'').toUpperCase(),setName:p.set_name,cn:p.collector_number,artist:p.artist||'',gc:!!p.game_changer,roles:[],uri:p.scryfall_uri,oid:p.oracle_id,
   any:/A deck can have any number of cards named/.test(p.oracle_text||f.oracle_text||'')?1:0,fin:[fin],remote:{small:u.small,normal:u.normal,large:u.large||u.normal,art:u.art_crop},
   ci:p.color_identity||[],legal:(p.legalities||{}).commander||'legal',sec:secFor(p.type_line),mdfcLand:mdfc,back:0,ot:(p.oracle_text||faces.map(function(x){return x.oracle_text||''}).join('\n'))}}
function scrySearch(term,extra){var q=term.trim()+' game:paper'+(extra?' '+extra:''),k=q.toLowerCase();if(SC.cache[k])return Promise.resolve(SC.cache[k]);
  return jget('https://api.scryfall.com/cards/search?order=edhrec&unique=cards&q='+encodeURIComponent(q)).then(function(d){var l=(d.data||[]).slice(0,24).map(normCard);SC.cache[k]=l;return l})}
var CXC={};
function getCard(s){return by[s]||CXC[s]}
function flagsFor(c){var f=[];var ex=by[c.s];if(ex&&(st.qty[ex.s]||0)>0)f.push(['in','In deck'+(st.qty[ex.s]>1?' ×'+st.qty[ex.s]:'')]);if(!ciOk(c))f.push(['bad','Off-colour']);if(!legalOk(c))f.push(['bad',c.legal==='banned'?'Banned':'Not legal']);if(c.gc)f.push(['gc','Game Changer']);if(c.mdfcLand)f.push(['in','Land back face']);return f}
function resultRow(c,mode){var fl=flagsFor(c);return '<li><button class="sr" data-'+(mode==='add'?'addpick':'cxpick')+'="'+esc(c.s)+'"><img src="'+esc(c.remote.small||c.remote.normal)+'" alt="" width="146" height="204" loading="lazy" decoding="async"><span class="sr-t"><b>'+esc(c.n)+'</b><small>'+esc(c.tl)+' '+mana(c.mc)+'</small>'+
  (fl.length?'<span class="flags">'+fl.map(function(x){return '<em class="'+x[0]+'">'+esc(x[1])+'</em>'}).join('')+'</span>':'')+'</span><span class="sr-r"><span class="n">'+money(c.usd)+'</span>'+(mode==='add'?'<i class="addic" aria-hidden="true">'+I.plus+'</i>':'')+'</span></button></li>'}

/* live search box shared by Add Cards, Cards and New Deck: debounced, newest request wins, results cached */
function bindSearch(inp,out,mode,extra){var t=0,seq=0;
  function run(){var v=inp.value.trim(),my=++seq;if(v.length<2){out.innerHTML=mode==='cmd'?'':hintHTML(mode);return}
    out.classList.add('busy');scrySearch(v,extra).then(function(l){if(my!==seq)return;out.classList.remove('busy');l.forEach(function(c){CXC[c.s]=c});
      out.innerHTML=l.length?'<ul class="srl">'+l.map(function(c){return resultRow(c,mode==='cmd'?'cx':mode)}).join('')+'</ul>':'<p class="empty">No card on Scryfall matches “'+esc(v)+'”.</p>'})
    .catch(function(){if(my!==seq)return;out.classList.remove('busy');out.innerHTML='<p class="empty">Scryfall didn’t answer. Check the connection and keep typing to retry.</p>'})}
  inp.addEventListener('input',function(){clearTimeout(t);t=setTimeout(run,140)});if(inp.value)run();else out.innerHTML=mode==='cmd'?'':hintHTML(mode)}
function hintHTML(mode){var ex=['Smothering Tithe','Esper Sentinel','Elspeth','Swords','Mondrak'];return '<div class="hint"><p>'+(mode==='add'?'Type part of a name. Suggestions come from the full catalog; anything outside Gandalf’s colour identity or not legal is flagged.':'Search every paper card on Scryfall. Tap one for printings or to add it to a deck.')+'</p><div class="hchips">'+ex.map(function(x){return '<button data-fill="'+x+'">'+x+'</button>'}).join('')+'</div></div>'}

/* ---------- Add Cards: full-catalog search over the decklist ---------- */
var AD={y:0,anchor:null};
function anchorTile(){var tiles=document.querySelectorAll('#listmain .gc'),top=(document.querySelector('.tools')||{getBoundingClientRect:function(){return {bottom:0}}}).getBoundingClientRect().bottom;
  for(var i=0;i<tiles.length;i++){var r=tiles[i].getBoundingClientRect();if(r.bottom>top+4)return {id:tiles[i].id,top:r.top}}return null}
function openAdder(){if(document.querySelector('.adder'))return;AD.y=window.scrollY;AD.anchor=anchorTile();
  var a=document.createElement('div');a.className='adder';a.setAttribute('role','dialog');a.setAttribute('aria-modal','true');a.setAttribute('aria-label','Add cards');
  a.innerHTML='<div class="ad-top"><button class="ib" data-a="closeadder" aria-label="Close and return to the decklist">'+I.x+'</button><div class="ad-t"><b>Add cards</b><small><span class="dk">To: Gandalf the White</span> · <span class="n" id="adcount"></span></small></div></div>'+
   '<label class="search ad-s">'+I.search+'<span class="vh">Search all cards</span><input id="aq" type="search" placeholder="Search all cards" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label>'+
   '<div class="ad-res" id="ares"></div>';
  document.body.appendChild(a);document.documentElement.style.overflow='hidden';document.body.classList.add('adding');fitAdder();drawAdderCount();
  var inp=document.getElementById('aq');bindSearch(inp,document.getElementById('ares'),'add');inp.focus()}
function fitAdder(){var a=document.querySelector('.adder');if(!a)return;var vv=window.visualViewport;if(vv){a.style.height=vv.height+'px';a.style.top=vv.offsetTop+'px'}}
if(window.visualViewport){visualViewport.addEventListener('resize',fitAdder);visualViewport.addEventListener('scroll',fitAdder)}
function drawAdderCount(){var e=document.getElementById('adcount');if(!e)return;var n=total();e.textContent=n+' / 100';e.className='n'+(n>100?' neg':'')}
function closeAdder(){var a=document.querySelector('.adder');if(!a)return;a.remove();document.documentElement.style.overflow='';document.body.classList.remove('adding');
  window.scrollTo(0,AD.y);if(AD.anchor){var el=document.getElementById(AD.anchor.id);if(el){var dy=el.getBoundingClientRect().top-AD.anchor.top;if(Math.abs(dy)>.5)window.scrollBy(0,dy)}}
  var tt=document.querySelector('.toast.hi');if(tt)tt.classList.remove('hi')}

/* ---------- Cards explorer ---------- */
var CX={q:''};
function vCards(){return bar({})+'<main class="screen"><section class="hello"><p class="eyebrow">Card explorer</p><h1>Cards</h1></section>'+
  '<div class="libtools"><label class="search">'+I.search+'<span class="vh">Search cards</span><input id="cq" type="search" placeholder="Search every card" value="'+esc(CX.q)+'" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label></div>'+
  '<div id="cres" class="cres"></div>'+LEGAL+'</main>'+tabs('cards')}
function cardSheet(s){var c=getCard(s);if(!c)return;var fl=flagsFor(c);
  sheet('<div class="cs"><img class="cardimg" src="'+esc(c.remote?c.remote.normal:src(c))+'" alt="'+esc(c.n)+'" width="488" height="680"><div><h3>'+esc(c.n)+'</h3><p class="mut" style="margin-top:4px;font-size:13.5px">'+esc(c.tl)+' '+mana(c.mc)+'</p>'+
   '<p class="n" style="margin-top:8px;font-size:18px">'+money(c.usd)+'</p>'+(c.gc?'<p style="margin-top:8px"><span class="gcword">Game Changer</span></p>':'')+
   (fl.filter(function(x){return x[0]==='bad'}).length?'<p class="warn" style="font-size:13.5px;margin-top:8px">'+esc(issues(c).join('. '))+'</p>':'')+'</div></div>'+
   '<div style="display:grid;gap:8px;margin-top:14px"><button class="btn pri" data-addto="'+esc(c.s)+'">'+I.plus+'Add to Gandalf</button>'+
   '<button class="printbtn" data-print="'+esc(c.s)+'" style="margin:0">'+I.layers+'<span><b>Printings</b><small>Alternate art, promos, Secret Lair, finishes</small></span>'+I.next+'</button>'+
   '<a class="btn" href="'+esc(c.uri)+'" target="_blank" rel="noopener">'+I.ext+'Open on Scryfall</a></div>')}

/* ---------- Analyze tab: saved-deck picker or a pasted list ---------- */
function stateLine(){var s=anState(),r=lastRun();if(AN.running)return ['run','Analyzing…'];if(s==='none')return ['','No results yet'];if(s==='stale')return ['stale','Deck changed · Reanalyze'];return ['ok','Results current · '+r.rating.toFixed(1)+' · Bracket '+r.bracket]}
function vAnalyze(){var g=gDeck(),sl=stateLine(),s=anState();
  return bar({})+'<main class="screen"><section class="hello"><p class="eyebrow">Evercraft Power Rating and Commander Bracket</p><h1>Analyze</h1><p>Pick a saved deck, or paste any list to preview it first.</p></section>'+
  '<h2 class="vh2">Saved decks</h2><ul class="pick">'+
  '<li style="'+deckVars(g)+'"><img src="'+esc(g.art)+'" alt="" width="72" height="52"><div><b>'+esc(g.name)+'</b><span class="st '+sl[0]+'">'+sl[1]+'</span></div>'+
   (AN.running?'<a class="btn sm" href="#/analysis">Open</a>':s==='current'?'<a class="btn sm" href="#/analysis">View analysis</a>':'<button class="btn sm pri" data-a="analyze" data-go="1">'+(s==='none'?'Analyze deck':'Reanalyze')+'</button>')+'</li>'+
  DECKS.slice(1).map(function(d){return '<li style="'+deckVars(d)+'"><img src="'+d.art+'" alt="" width="72" height="52" loading="lazy"><div><b>'+esc(d.name)+'</b><span class="st">No results yet</span></div><button class="btn sm" data-a="other">Analyze deck</button></li>'}).join('')+
  SV.lib.map(function(L){return '<li><img src="'+esc(L.art||'')+'" alt="" width="72" height="52" loading="lazy"><div><b>'+esc(L.name)+'</b><span class="st ok">'+(L.run?'Results · Bracket '+L.run.bracket:'Saved list')+'</span></div><a class="btn sm" href="#/analyze/saved/'+esc(L.id)+'">View</a></li>'}).join('')+'</ul>'+
  '<a class="impcard" href="#/analyze/paste">'+I.paste+'<div><b>Paste decklist</b><span>Preview and analyze any list. Save it to Decks only if you choose.</span></div>'+I.next+'</a>'+LEGAL+'</main>'+tabs('analyze')}
var PS={text:'',items:null,missing:[],res:null,busy:false,saved:null};
var SAMPLE='Commander\n1 Adeline, Resplendent Cathar\n\nDeck\n1 Sol Ring\n1 Smothering Tithe\n1 Enlightened Tutor\n1 Swords to Plowshares\n1 Esper Sentinel\n1 Anointed Procession\n1 Wrath of God\n1 Teferi\'s Protection\n1 Emeria\'s Call // Emeria, Shattered Skyclave\n1 Sejiri Shelter // Sejiri Glacier\n10 Plains';
function parseList(t){var out=[],cmd=false;t.split(/\r?\n/).forEach(function(l){l=l.trim();if(!l||/^\/\//.test(l))return;
  if(/^(commander|commanders)\s*:?$/i.test(l)){cmd=true;return}if(/^(deck|main|mainboard|sideboard|maybeboard|companion)\s*:?$/i.test(l)){cmd=false;return}
  var m=l.match(/^(\d+)\s*x?\s+(.+)$/i),q=m?parseInt(m[1],10):1,n=(m?m[2]:l).replace(/\s*\*[A-Z]+\*\s*/g,' ').replace(/\s+\([A-Za-z0-9]{2,6}\)\s*[\w-]*\s*$/,'').replace(/\s+#.*$/,'').trim();
  var isC=cmd||/\*CMDR\*/i.test(l);out.push({q:q,n:n,cmd:isC})});return out}
function resolve(rows){var ids=rows.map(function(r){return {name:r.n.split(' // ')[0]}}),chunks=[];for(var i=0;i<ids.length;i+=75)chunks.push(ids.slice(i,i+75));
  return Promise.all(chunks.map(function(ch){return jget('https://api.scryfall.com/cards/collection',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({identifiers:ch})})}))
  .then(function(rs){var found=[],miss=[];rs.forEach(function(r){found=found.concat(r.data||[]);(r.not_found||[]).forEach(function(x){miss.push(x.name)})});
    var map={};found.forEach(function(p){map[p.name.split(' // ')[0].toLowerCase()]=normCard(p)});
    var items=rows.map(function(r){var c=map[r.n.split(' // ')[0].toLowerCase()];return c?{q:r.q,cmd:r.cmd,c:c}:null}).filter(Boolean);return {items:items,missing:miss}})}
function analyzeItems(items){var cmd=items.filter(function(x){return x.cmd})[0]||items.filter(function(x){return /Legendary Creature/.test(x.c.tl)})[0];
  var ci=cmd?cmd.c.ci:null,n=0,lands=0,faces=0,mvs=0,nl=0,gc=[],off=[],dup=[],R={draw:0,ramp:0,removal:0,wipe:0,protect:0,tutor:0};
  items.forEach(function(x){var c=x.c,q=x.q,ot=(c.ot||'').toLowerCase();n+=q;if(/\bLand\b/.test(c.tl.split('//')[0]))lands+=q;else{if(c.mdfcLand)faces+=q;mvs+=c.mv*q;nl+=q}
    if(c.gc)gc.push(c.n);if(ci&&!c.ci.every(function(z){return ci.indexOf(z)>-1}))off.push(c.n);if(q>1&&!c.any&&!/Basic Land/.test(c.tl))dup.push(c.n);
    if(/draw (a|two|three|\w+) cards?/.test(ot))R.draw++;if(/add \{|search your library for (a|up to \w+) basic land|treasure token/.test(ot))R.ramp++;
    if(/(destroy|exile) target/.test(ot))R.removal++;if(/(destroy|exile) all/.test(ot))R.wipe++;if(/(hexproof|indestructible|phase out)/.test(ot))R.protect++;if(/search your library for a(n)? (card|artifact|enchantment|creature)/.test(ot))R.tutor++});
  var br=gc.length>3?4:gc.length>0?3:2,scale=Math.min(1,n/100);
  var est=Math.round((40+Math.min(12,R.draw*1.2)+Math.min(12,R.ramp*1.2)+Math.min(9,R.removal*1.1)+Math.min(4,R.wipe*1.5)+Math.min(6,R.protect*1.5)+Math.min(6,R.tutor*2)+Math.min(6,gc.length*1.5))*(.6+.4*scale)*10)/10;
  return {at:new Date().toISOString(),cmd:cmd?cmd.c.n:null,cmdArt:cmd?cmd.c.remote.art:null,count:n,lands:{lands:lands,faces:faces,eff:lands+faces},avgMv:nl?mvs/nl:0,gc:gc,bracket:br,off:off,dup:dup,roles:R,rating:est}}
function pasteResultsHTML(r,opts){opts=opts||{};
  return '<section class="dial mini"><p class="eyebrow">Evercraft Power Rating</p><div class="dial-ring sm">'+ring(r.rating,132,10,'rgp')+'<div class="dial-c"><b class="n"><i class="fit" data-fit="88" id="pxrating">'+r.rating.toFixed(1)+'</i></b><em class="sample">Sample</em></div></div>'+
   '<p class="dial-p">A prototype estimate from this list’s card roles, read against its plan and its bracket. The full engine replaces it in the app. It never sets the bracket.</p></section>'+
   '<section class="why4"><div class="hd"><span class="num n">'+r.bracket+'</span><div><p class="eyebrow">Commander Bracket · separate</p><h2>'+(r.gc.length?'Set by '+r.gc.length+' Game Changer'+(r.gc.length>1?'s':''):'No Game Changers')+'</h2><p>'+(r.gc.length>3?'More than three puts the floor at Bracket 4.':r.gc.length?'Bracket 3 allows up to three Game Changers.':'Brackets 1 and 2 allow none; intent decides between them.')+'</p></div></div>'+
   (r.gc.length?'<ul class="checks"><li><div><span>Game Changers driving it</span><small>'+esc(r.gc.join(', '))+'</small></div><b class="warn">'+r.gc.length+'</b></li></ul>':'')+
   '<p class="callout">Two-card combos, extra turns and mass land denial are not checked for pasted lists in this concept.</p></section>'+
   '<section class="sec"><ul class="rows box pad"><li><span>Cards</span><b>'+r.count+' / 100</b>'+(r.count!==100?'<small class="warn">A Commander deck has exactly 100 cards, commander included.</small>':'')+'</li>'+
   '<li><span>Effective lands</span><b>'+r.lands.eff+'</b><small>'+r.lands.lands+' lands + '+r.lands.faces+' land back face'+(r.lands.faces===1?'':'s')+' (modal double-faced cards count here)</small></li>'+
   '<li><span>Average mana value</span><b>'+r.avgMv.toFixed(2)+'</b></li>'+
   '<li><span>Card draw · ramp · removal</span><b>'+r.roles.draw+' · '+r.roles.ramp+' · '+r.roles.removal+'</b><small>Counts, not quotas. They are read against the deck’s plan.</small></li>'+
   (r.off.length?'<li><span class="neg">Outside colour identity</span><b class="neg">'+r.off.length+'</b><small>'+esc(r.off.join(', '))+'</small></li>':'')+
   (r.dup.length?'<li><span class="neg">More than one copy</span><b class="neg">'+r.dup.length+'</b><small>'+esc(r.dup.join(', '))+'</small></li>':'')+'</ul></section>'}
function vPaste(mode){var imp=mode==='import';
  return bar({back:imp?'#/home':'#/analyze',backLabel:'Back',title:imp?'Import Deck':'Paste decklist',sub:'Preview first. Nothing is saved until you choose.'})+
  '<main class="screen"><section class="sec"><label class="vh" for="ptext">Decklist</label><textarea id="ptext" class="ptext" rows="9" placeholder="1 Sol Ring&#10;1 Swords to Plowshares&#10;…  Put the commander under a Commander heading." spellcheck="false" autocapitalize="off">'+esc(PS.text)+'</textarea>'+
  '<div class="prow"><button class="btn sm" data-a="psample">Use a sample list</button><button class="btn sm pri grow" data-a="ppreview">'+I.eye+'Preview</button></div><div id="pprev">'+previewHTML()+'</div></section><div id="pres">'+(PS.res?pasteResultsHTML(PS.res):'')+'</div>'+LEGAL+'</main>'+tabs(imp?'home':'analyze')}
function previewHTML(){if(PS.busy)return '<p class="pstat">Looking the cards up on Scryfall…</p>';if(!PS.items)return '';var n=PS.items.reduce(function(a,x){return a+x.q},0),cmd=PS.items.filter(function(x){return x.cmd})[0];
  return '<div class="pv box"><div class="pv-h"><b>'+n+' cards found</b><span>'+(cmd?'Commander: '+esc(cmd.c.n):'No commander heading; the first legendary creature is used')+'</span></div>'+
  (PS.missing.length?'<p class="neg" style="font-size:13.5px;padding:0 14px 10px">Not found: '+esc(PS.missing.join(', '))+'</p>':'')+
  '<div class="pv-strip">'+PS.items.slice(0,14).map(function(x){return '<img src="'+esc(x.c.remote.small)+'" alt="'+esc(x.c.n)+'" width="146" height="204" loading="lazy">'}).join('')+'</div>'+
  '<div class="prow" style="padding:0 14px 14px"><button class="btn sm pri grow" data-a="panalyze">'+I.chart+(PS.res?'Analyze again':'Analyze')+'</button><button class="btn sm grow" data-a="psave"'+(PS.saved?' disabled':'')+'>'+(PS.saved?I.check+'Saved to Decks':I.plus+'Save to Decks')+'</button></div></div>'}
function vSaved(id){var L=SV.lib.filter(function(x){return x.id===id})[0];if(!L)return vAnalyze();
  return bar({back:'#/analyze',backLabel:'Analyze',title:L.name,sub:L.count+' cards · saved list'})+'<main class="screen">'+(L.run?pasteResultsHTML(L.run):'<p class="empty">No results yet.</p>')+
  '<section class="sec"><h2 class="h3">History</h2><ul class="rows box pad">'+(L.runs||[]).slice().reverse().map(function(r){return '<li><span>'+fmtWhen(r.at)+'</span><b>'+r.rating.toFixed(1)+' · B'+r.bracket+'</b></li>'}).join('')+'</ul></section>'+LEGAL+'</main>'+tabs('analyze')}

/* ---------- guides, profile, help ---------- */
function vGuide(which){var b=which==='brackets';
  var body=b?'<section class="sec guide"><p class="prose">Commander Brackets are Wizards of the Coast’s optional guide for the conversation before a game. There are five. Each bracket describes an intent; the Game Changers count is the one hard card rule.</p>'+
   [['1','Exhibition','Theme over power. No Game Changers, no intentional two-card infinite combos, no mass land denial, no extra-turn cards. Expect at least nine turns.'],
    ['2','Core','Unoptimized and straightforward. No Game Changers, no intentional two-card infinite combos, no mass land denial. Extra turns only in low numbers, never chained. Expect at least eight turns.'],
    ['3','Upgraded','Strong synergy and card quality. Up to three Game Changers. No mass land denial, no chained extra turns, and no two-card infinite combos that tend to end games early. Expect at least six turns.'],
    ['4','Optimized','Lethal, consistent and fast. Any number of Game Changers; only the banned list applies. Expect at least four turns.'],
    ['5','cEDH','Built for the competitive metagame. Any number of Game Changers. Games can end on any turn.']].map(function(x){return '<div class="gb"><span class="num n">'+x[0]+'</span><div><b>'+x[1]+'</b><p>'+x[2]+'</p></div></div>'}).join('')+
   '<h2 class="h3" style="margin-top:22px">How Evercraft uses them</h2><p class="prose">Evercraft shows the bracket separately from the Evercraft Power Rating and lists the cards that set it. Four or more Game Changers put a deck at Bracket 4 or higher; one to three allow Bracket 3. Since October 21, 2025 tutors no longer have their own limit; the most efficient ones are on the Game Changers list.</p>'+
   '<p class="credit" style="margin-top:14px">Sources: <a class="link" href="https://magic.wizards.com/en/formats/commander" target="_blank" rel="noopener">Commander format page</a>, <a class="link" href="https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-october-21-2025" target="_blank" rel="noopener">October 21, 2025 update</a>, <a class="link" href="https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-february-9-2026" target="_blank" rel="noopener">February 9, 2026 update</a>. Checked November 30, 2026. Brackets are still in beta.</p></section>'
  :'<section class="sec guide"><p class="prose"><b>Evercraft Power Rating</b> measures how well a list does what it is built to do, at the bracket it is built for. It reads the deck’s strategy first, then scores nine parts against that plan. It is not a bracket and never sets one.</p>'+
   '<ul class="rows box pad" style="margin-top:14px">'+D.rating.pillars.map(function(p){return '<li><span>'+p.name+'</span><b>up to '+p.max+'</b><small>'+esc({Flow:'Card draw and card advantage engines',Mana:'Ramp, fast mana and land count, with modal double-faced lands counted as lands',Answers:'Targeted removal and counters, weighted for instant speed',Sweeps:'Board wipes, read against whether the deck goes wide itself',Shields:'Ways to protect your board and commander',Friction:'Taxes, locks and other ways to slow the table',Consistency:'Tutors and redundancy for the key pieces',Tempo:'Mana curve of the nonland cards, commander excluded',Colors:'Coloured sources against each spell’s requirements (Frank Karsten’s 99-card table)'}[p.name]||p.why)+'</small></li>'}).join('')+'</ul>'+
   '<p class="prose" style="margin-top:14px">There are no fixed quotas. A go-wide token deck with three sweepers is not marked short, and a combo deck is not asked for twelve removal spells. Effective lands include the land faces of modal double-faced cards.</p>'+
   '<p class="callout" style="margin:14px 0 0">In this concept every rating is a <b>sample</b>. Gandalf’s 77.5 comes from engine 1.0.0; pasted lists get a prototype estimate.</p></section>';
  return bar({back:'#/home',backLabel:'Home',title:b?'Commander Brackets Guide':'How Evercraft Power Rating Works'})+'<main class="screen">'+body+LEGAL+'</main>'+tabs('')}
function vProfile(){var p=SV.prefs;
  return bar({back:'#/home',backLabel:'Home',title:'Profile & Settings'})+'<main class="screen"><section class="sec"><div class="dr-acct box"><span class="avatar lg">J</span><div><b>'+USER.name+'</b><small>Google account · sign-in simulated in this concept</small></div></div>'+
  '<h2 class="h3" style="margin-top:22px">Suggestions</h2><div class="box"><label class="tog"><span><b>No infinite combos</b><small>Upgrades never suggest a card that completes a two-card infinite with this list</small></span><input type="checkbox" data-pref="noInfinite"'+(p.noInfinite?' checked':'')+'><i></i></label>'+
  '<label class="tog"><span><b>Target bracket for Gandalf</b><small>Upgrades stay inside it</small></span><select data-pref="bracket">'+[2,3,4].map(function(n){return '<option'+(p.bracket==n?' selected':'')+'>'+n+'</option>'}).join('')+'</select></label></div>'+
  '<h2 class="h3" style="margin-top:22px">This phone</h2><div class="box"><button class="tog" data-a="reset"><span><b>Reset sample data</b><small>Restores Gandalf’s original list and clears edits, printings, cover and history in this browser</small></span>'+I.next+'</button></div></section>'+LEGAL+'</main>'+tabs('')}
function vHelp(){return bar({back:'#/home',backLabel:'Home',title:'Help & Feedback'})+'<main class="screen"><section class="sec"><ul class="faq box">'+
  [['Where are my decks saved?','In this concept, in this browser only. In the app they sync to your Evercraft account, so the same Google account opens the same decks on every device.'],['Why does a printing change not move the rating?','The rating and bracket read which cards are in the list. Art, set and finish do not change how a deck plays.'],['What does Sample mean?','The value is illustrative while the engine is finished. It is never presented as a final number.']].map(function(x){return '<li><b>'+x[0]+'</b><p>'+x[1]+'</p></li>'}).join('')+'</ul>'+
  '<h2 class="h3" style="margin-top:22px">Feedback</h2><textarea class="ptext" rows="4" placeholder="What should change?" id="fb"></textarea><div class="prow"><button class="btn sm pri grow" data-a="fb">Keep note</button></div><p class="credit" style="margin-top:8px">Concept: the note stays on this phone and is not sent anywhere.</p></section>'+LEGAL+'</main>'+tabs('')}
function newDeckSheet(){sheet('<h3>New Deck</h3><p>Name it and pick a commander. It is added to Decks on this phone.</p><label class="search" style="margin-top:12px"><span class="vh">Deck name</span><input id="nname" placeholder="Deck name" autocomplete="off"></label>'+
  '<label class="search" style="margin-top:8px">'+I.search+'<span class="vh">Commander</span><input id="ncmd" type="search" placeholder="Search for a commander" autocomplete="off" autocapitalize="off" spellcheck="false"></label><div id="nres" class="nres"></div>','newdeck');
  bindSearch(document.getElementById('ncmd'),document.getElementById('nres'),'cmd','is:commander');document.getElementById('nname').focus()}
/* ---------- Overview ---------- */
function ovAct(){var s=anState();if(AN.running)return '<a class="btn glassbtn" href="#/analysis" id="ovan"><span class="dot"></span>Analyzing…</a>';
  if(s==='none')return '<button class="btn glassbtn" data-a="analyze" id="ovan">'+I.chart+'Analyze deck</button>';
  if(s==='stale')return '<button class="btn glassbtn stale" data-a="analyze" id="ovan">'+I.warn+'Deck changed · Reanalyze</button>';
  return '<a class="btn glassbtn" href="#/analysis" id="ovan">'+I.chart+'View analysis</a>'}
function ovLine(){var s=anState(),r=lastRun();if(AN.running)return 'Analyzing · previous results stay available';if(s==='none')return 'No analysis yet';if(s==='stale')return 'Saved edits since '+fmtWhen(r.at);return 'Analysis current · '+fmtWhen(r.at)}
function vDeck(){
  var c=by[CMD],d=gDeck(),r=lastRun(),R=D.roles,L=effLands(st.base),gcn=gcList(st.base).length;
  var tl=[['T1–2','Bodies hit the table','<em>35</em> spells cost one or two mana. Soul Warden and Ocelot Pride start the lifegain early.','ocelot-pride'],
   ['T3','The engine comes online','Sol Ring and <em>'+R.ramp+'</em> ramp pieces put a doubler or Skullclamp out around turn three.','anointed-procession'],
   ['T5','Gandalf, at instant speed','<em>'+D.flash+'</em> of your <em>63</em> spells can be cast at instant speed once he’s out, so you pass with mana up.',CMD],
   ['Late','Lock it, then swing wide','<em>'+R.stax+'</em> taxes and locks slow the table while <em>'+R.token+'</em> token makers build the army.','archon-of-emeria']];
  return bar({back:'#/decks',backLabel:'Decks',title:'',over:true,right:'<a class="ib" href="#/list" aria-label="Decklist">'+I.grid+'</a>'})+
  '<main class="screen"><section class="lay" style="'+deckVars(d)+'">'+
  '<div class="lay-art" aria-hidden="true"><img id="heroart" src="'+esc(d.art)+'" alt="" width="626" height="457" fetchpriority="high"></div><div class="lay-glow" aria-hidden="true"></div>'+
  '<div class="lay-in"><div class="lay-head"><button class="lay-card" data-card="'+CMD+'" aria-label="Open Gandalf the White">'+img(c,{eager:true,saved:true}).replace('<img ','<img id="herocard" ')+'</button>'+
  '<div class="lay-side"><span class="credit-chip" id="herocredit">Art · '+esc(d.artist)+'</span><button class="cover-btn" data-a="cover">'+I.image+(d.cover?'Cover: '+esc(d.label):'Deck cover')+'</button></div></div>'+
  '<p class="eyebrow dc">Commander · '+d.ci+' '+mana('{W}')+'</p><h1>'+esc(DECK_NAME)+'</h1><p class="by">Gandalf the White · Tokens, lifegain, light stax</p>'+
  '<div class="duo"><a class="glass sc" href="#/analysis"><div class="k">Evercraft Power Rating</div><div class="row"><span class="rw">'+ring(r?r.rating:0,56,5,'rg1')+'<b class="n"><i class="fit" data-fit="38" id="ovrating">'+(r?r.rating.toFixed(1):'—')+'</i></b></span><em class="sample">Sample</em></div></a>'+
  '<a class="glass br" href="#/analysis/bracket"><div class="k">Commander Bracket</div><div class="row"><span class="bn n" id="ovbracket">'+(r?r.bracket:'—')+'</span><span class="s">Why this bracket?</span></div></a></div>'+
  '<p class="astl '+anState()+(AN.running?' run':'')+'" id="astl">'+ovLine()+'</p>'+
  '<div class="acts"><a class="btn pri" href="#/list">'+I.grid+'Decklist</a>'+ovAct()+'</div>'+
  '<div class="chips"><span class="chip"><b class="n" id="ov-total">'+cardCount(st.base)+'</b>/100 '+(cardCount(st.base)===100?'<span class="pos">'+I.check+'legal</span>':'<span class="neg">size</span>')+'</span><span class="chip"><b class="n">'+L.eff+'</b> lands</span><span class="chip"><b class="n">'+D.avgMv.toFixed(2)+'</b> avg MV</span><span class="chip gcchip"><b class="n">'+gcn+'</b> Game Changers</span><span class="chip"><b class="n">0</b> 2-card combos</span><span class="chip"><b class="n">$'+Math.round(deckPrice())+'</b></span></div></div></section>'+
  '<section class="sec flow"><h2 class="h3">What the deck does</h2><p class="prose">Go wide with tokens, gain life as they enter, and tax the table while <b>Gandalf lets you cast legendary spells and artifacts at instant speed</b>.</p></section>'+
  '<section class="sec flow"><h2 class="h3">How a game goes <span>tap a card to read it</span></h2><ol class="tl">'+tl.map(function(x){return '<li><span class="t">'+x[0]+'</span><div><b>'+x[1]+'</b><p>'+x[2]+'</p></div><button data-card="'+x[3]+'" aria-label="Open '+esc(by[x[3]].n)+'">'+img(by[x[3]],{saved:x[3]===CMD})+'</button></li>'}).join('')+'</ol>'+
  '<p class="credit">Turns are mana-value estimates, not a simulated game. Ojer Taq and Thousand Moons Smithy flip into lands and count as spells here.</p></section>'+
  teaser()+LEGAL+'</main>'+cap('deck')}
function teaser(){return '<a class="teaser" href="#/upgrades" style="margin-top:24px"><p class="eyebrow iris">Preview a swap before you save</p><div class="row">'+img(KJ)+I.arrow+img(EL)+'<div><b>Kindred Judgment out, Elspeth in</b><span>Bracket stays 4 · +'+money(EL.usd-KJ.usd)+'</span></div></div><span class="go">See the swap '+I.arrow+'</span></a>'}
function cmdArtNow(){var p=SV.pr[CMD];if(p){var cp=(D.cmdPrints||{})[p.id];return {art:p.art||(cp&&cp.art),artist:p.artist,col:(cp&&cp.col)||p.col}}return {art:'img/gandalf-the-white-art.webp',artist:D.gcArtist,col:D.colors[CMD]}}
function openCover(){var ca=cmdArtNow(),cv=SV.cover;var cs=deckOrder().filter(function(c){return !/Basic Land/.test(c.tl)&&c.s!==CMD&&st.base[c.s]>0});
  sheet('<div class="pk-head"><div><h3>Deck cover</h3><small>The art behind this deck on Home, Decks and Overview</small></div><button class="ib" data-a="closesheet" aria-label="Close">'+I.x+'</button></div>'+
   '<button class="covuse'+(cv?'':' on')+'" data-a="covreset"><img src="'+esc(ca.art)+'" alt="" width="96" height="70"><span><b>Use commander art</b><small>Follows Gandalf’s saved printing · Art · '+esc(ca.artist)+'</small></span>'+(cv?'':I.check)+'</button>'+
   '<p class="h3" style="margin:16px 0 8px">Or any card art from the deck</p><div class="pk-list"><div class="pk-grid cov">'+cs.map(function(c){return '<button data-cov="'+c.s+'" class="'+(cv&&cv.s===c.s?'on':'')+'" aria-pressed="'+!!(cv&&cv.s===c.s)+'">'+img(c,{saved:true})+'<b>'+esc(c.n)+'</b></button>'}).join('')+'</div></div>','picker')}
function setCover(s){var c=by[s],p=SV.pr[s];var b=document.querySelector('[data-cov="'+s+'"]');if(b)b.classList.add('wait');
  var get=p&&p.art?Promise.resolve({art:p.art,artist:p.artist}):c.remote&&c.remote.art?Promise.resolve({art:c.remote.art,artist:c.artist}):jget('https://api.scryfall.com/cards/'+c.set.toLowerCase()+'/'+encodeURIComponent(c.cn)).then(function(d){return {art:iuOf(d).art_crop,artist:d.artist}});
  get.then(function(a){return decode(a.art).then(function(){return artColor(a.art)}).then(function(col){SV.cover={s:s,n:c.n,art:a.art,artist:a.artist,col:col};persist();closeSheet();render(true);toast('Deck cover set to '+esc(c.n)+'. Choose Use commander art to go back.',false)})})
  .catch(function(){if(b)b.classList.remove('wait');toast('Scryfall didn’t answer. Try again.',false)})}

/* ---------- Decklist ---------- */
function tileHTML(c,secId){var qn=st.qty[c.s]||0,ch=qn!==(st.base[c.s]||0)||st.pr[c.s],isNew=(st.base[c.s]||0)===0&&qn>0,bad=issues(c),cmd=secId==='Commander';
  return '<div class="gc'+(ch?' changed':'')+(qn===0?' out':'')+'" id="g-'+c.s+'"><button class="open" data-card="'+c.s+'" aria-label="'+esc(c.n)+(c.gc?' GC: Game Changer':'')+', open card">'+img(c)+(c.gc?'<span class="gcb">GC</span>':'')+'</button>'+
  (bad.length?'<span class="flag" title="'+esc(bad.join('. '))+'">'+(c.legal==='banned'?'Banned':!ciOk(c)?'Off-colour':'Not legal')+'</span>':qn>1?'<span class="q n">×'+qn+'</span>':isNew?'<span class="newtag">NEW</span>':'')+
  '<div class="pl2">'+(cmd?'<div class="r1 cmdr"><span>Commander</span></div>':'<div class="r1"><button data-dec="'+c.s+'" aria-label="Remove a copy of '+esc(c.n)+'">'+I.minus+'</button><span class="qn n">'+qn+'</span><button data-inc="'+c.s+'" aria-label="Add a copy of '+esc(c.n)+'">'+I.plus+'</button></div>')+
  '<div class="r2"><span class="pp n">'+money(price(c))+'</span><button class="more" data-more="'+c.s+'" aria-label="More for '+esc(c.n)+'">'+I.more+'</button></div></div></div>'}
function headInner(id){var cs=secCards(id);return '<h2>'+id+'</h2><span class="c">'+secCount(cs)+'</span><span class="p">'+money(secPrice(cs))+'</span>'+I.down}
function landNote(){var L=effLands(st.qty);return 'Effective lands '+L.eff+': '+L.lands+' lands + '+L.faces+' land back face'+(L.faces===1?'':'s')+'. Modal double-faced cards with a land face count here.'}
function vList(){
  var q=st.q.trim().toLowerCase(),any=false;
  var body=D.sections.map(function(s){var cs=secCards(s.id),shown=q?cs.filter(function(c){return c.n.toLowerCase().indexOf(q)>-1}):cs;
    if(q&&!shown.length)return '';any=true;var cl=st.closed[s.id]&&!q;
    return '<section class="dsec'+(cl?' closed':'')+'" id="sec-'+s.id+'"><button class="dsec-h" data-sec="'+s.id+'" aria-expanded="'+!cl+'">'+headInner(s.id)+'</button>'+
    (s.id==='Land'?'<p class="snote" id="landnote">'+landNote()+'</p>':'')+'<div class="grid">'+shown.map(function(c){return tileHTML(c,s.id)}).join('')+'</div></section>'}).join('');
  if(!any)body='<p class="empty">No card in this deck matches “'+esc(st.q)+'”.</p>';
  return bar({back:'#/deck',backLabel:'Overview',title:'Decklist',sub:listSub()})+
  '<div class="tools"><div class="trow"><label class="search">'+I.search+'<span class="vh">Find a card in this deck</span><input id="q" type="search" placeholder="Find a card in this deck" value="'+esc(st.q)+'" autocomplete="off" enterkeyhint="search"></label><button class="btn sm pri addbtn" data-a="adder">'+I.plus+'Add Cards</button></div>'+
  '<div class="jump" role="navigation" aria-label="Jump to section">'+D.sections.map(function(s){return '<button data-jump="'+s.id+'">'+s.id+' <span class="n" data-cnt="'+s.id+'">'+secCount(secCards(s.id))+'</span></button>'}).join('')+'</div></div>'+
  '<main class="screen'+(changes()?' has-act':'')+'" id="listmain">'+body+LEGAL+'</main>'+listAct()+cap('list')}
function listSub(){var n=total();return '<span class="n'+(n>100?' neg':'')+'" id="subtotal">'+n+'</span> / 100 · '+deckOrder().filter(function(c){return st.qty[c.s]>0}).length+' unique · $'+deckPrice().toFixed(2)}
function listAct(){var n=changes(),t=total();return n?act('<div class="unsaved"><b>'+n+' unsaved change'+(n>1?'s':'')+'</b><span class="'+(t>100?'neg':'')+'">'+t+' / 100 cards'+(t>100?' · cut '+(t-100):t<100?' · add '+(100-t):'')+'</span></div><button class="btn sm" data-a="undo">Undo</button><button class="btn sm pri" data-a="save">Save</button>'):''}
function patchList(s,full){
  if(full){var y=anchorTile();render(true);if(y){var el=document.getElementById(y.id);if(el){var dy=el.getBoundingClientRect().top-y.top;if(Math.abs(dy)>.5)window.scrollBy(0,dy)}}return}
  var t=document.getElementById('g-'+s);if(t){var c=by[s],sec=t.closest('.dsec').id.slice(4);var d=document.createElement('div');d.innerHTML=tileHTML(c,sec);t.replaceWith(d.firstChild)}
  else{patchList(s,true);return}
  D.sections.forEach(function(x){var h=document.querySelector('#sec-'+x.id+' .dsec-h');if(h)h.innerHTML=headInner(x.id);var j=document.querySelector('[data-cnt="'+x.id+'"]');if(j)j.textContent=secCount(secCards(x.id))});
  var ln=document.getElementById('landnote');if(ln)ln.textContent=landNote();
  var sb=document.getElementById('barsub');if(sb)sb.innerHTML=listSub();
  var a=document.querySelector('.act');var na=listAct();if(a)a.remove();if(na){var d2=document.createElement('div');d2.innerHTML=na;app.appendChild(d2.firstChild)}
  document.body.classList.toggle('has-actbar',!!na);var m=document.getElementById('listmain');if(m)m.classList.toggle('has-act',!!na)}
function changed(s,forceAll){if(cur.base==='list'){var t=document.getElementById('g-'+s);patchList(s,!t)}else render(true);drawInfo();drawAdderCount();
  var ar=document.querySelector('[data-addpick="'+s+'"]');if(ar){var c=getCard(s)||by[s];if(c){var d=document.createElement('div');d.innerHTML=resultRow(c,'add');ar.parentNode.replaceWith(d.firstChild)}}}
function toggleSec(id){var sec=document.getElementById('sec-'+id);if(!sec)return;var h=sec.querySelector('.dsec-h'),y0=h.getBoundingClientRect().top;
  var m=document.getElementById('listmain');if(m)m.style.minHeight=Math.max(m.offsetHeight,parseFloat(m.style.minHeight)||0)+'px';
  var cl=!sec.classList.contains('closed');sec.classList.toggle('closed',cl);st.closed[id]=cl;h.setAttribute('aria-expanded',!cl);
  var dy=h.getBoundingClientRect().top-y0;if(Math.abs(dy)>.5)window.scrollBy(0,dy)}

/* ---------- Analysis ---------- */
function acc(id,title,right,body){return '<div class="acc" id="acc-'+id+'"><button data-a="acc" aria-expanded="false"><b>'+title+'</b><span>'+right+'</span>'+I.down+'</button><div class="body">'+body+'</div></div>'}
function vAnalysis(){
  var r=lastRun(),R=D.roles,mx=Math.max.apply(null,D.curve.map(function(c){return c.count})),curve=D.curve.filter(function(c){return c.mv>0&&c.mv<8}),GCs=r.gc.map(function(s){return by[s]}).filter(Boolean),L=r.lands||effLands(st.base);
  var roles=[['Token makers',R.token,'Adeline, Ainok, Secure the Wastes'],['Card draw',R.draw,'Skullclamp, The One Ring, Esper Sentinel'],['Lifegain',R.lifegain,'Soul Warden, Ocelot Pride, Daxos'],['Taxes and locks',R.stax,'Archon of Emeria, Drannith Magistrate'],['Protection',R.protection,'Teferi’s Protection, Akroma’s Will'],['Removal',R.removal,'Swords to Plowshares, Path to Exile'],['Ramp',R.ramp,'Sol Ring, Arcane Signet'],['Sweepers',R.wipe,'Austere Command, Kindred Judgment, Ajani'],['Tutors',R.tutor,'Enlightened Tutor, Inventors’ Fair'],['Token doublers',3,'Anointed Procession, Mondrak, Ojer Taq']];
  return bar({back:'#/deck',backLabel:'Overview',title:'Analysis',sub:'Power rating and bracket, explained'})+
  '<main class="screen"><div class="sec" style="padding-top:10px">'+(anState()==='current'&&!AN.running?'<p class="astl current" id="ast" style="margin:0">Results current · '+fmtWhen(lastRun().at)+' · engine '+lastRun().engine+'</p>':statusHTML(false))+'</div>'+
  '<section class="dial" style="'+deckVars(gDeck())+'"><div class="dial-glow" aria-hidden="true"></div><p class="eyebrow">Evercraft Power Rating</p>'+
  '<div class="dial-ring">'+ring(r.rating,188,13,'rg2')+'<div class="dial-c"><b class="n"><i class="fit" data-fit="116" id="anrating">'+r.rating.toFixed(1)+'</i></b><span>/ 100</span><em class="sample">Sample</em></div></div>'+
  '<p class="dial-p">How well this list executes <b>its own plan</b> (tokens, lifegain, light stax) at its chosen <b>Bracket '+SV.prefs.bracket+'</b>. It never sets the bracket. <a class="link" href="#/guide/rating">How it works</a></p></section>'+
  '<div class="quick"><a href="#/analysis/bracket" class="qk"><span class="qn n" id="anbracket">'+r.bracket+'</span><span><b>Why this bracket?</b><small>Commander Bracket '+r.bracket+', set by '+GCs.length+' Game Changers</small></span></a>'+
  '<a href="#/upgrades" class="qk sw"><span class="pair">'+img(KJ)+img(EL)+'</span><span><b>Preview a swap</b><small>Elspeth in, Kindred Judgment out</small></span></a></div>'+
  '<section class="why4" id="bracket"><div class="hd"><span class="num n" aria-label="Bracket '+r.bracket+'">'+r.bracket+'</span><div><p class="eyebrow">Commander Bracket · separate from the rating</p><h2>Why Bracket '+r.bracket+'?</h2><p>'+GCs.length+' Game Changers. The official rules set this floor.</p></div></div>'+
  '<div class="fan">'+GCs.map(function(c){return '<div><button data-card="'+c.s+'" aria-label="'+esc(c.n)+' GC: Game Changer, open card">'+img(c)+'<span class="gcb">GC</span></button><p class="lab">'+esc(c.n)+'</p></div>'}).join('')+'</div>'+
  '<p class="prose">These cards are on the official <b>Game Changer</b> list. Bracket 3 allows up to three Game Changers, so '+GCs.length+(GCs.length>3?' puts the floor at <b>Bracket 4</b>':' fits <b>Bracket 3</b>')+'. Nothing else in the list pushes it higher.</p>'+
  '<ul class="checks"><li><div><span>Game Changers</span><small>Bracket 3 allows three</small></div><b class="warn">'+GCs.length+'</b></li><li><div><span>Mass land denial</span></div><b class="pos">None</b></li><li><div><span>Extra turns</span></div><b class="pos">None</b></li><li><div><span>Two-card combos</span><small>Commander Spellbook, '+D.fetched+'</small></div><b class="pos">None</b></li><li><div><span>Tutors</span><small>No separate limit since October 21, 2025; efficient ones like Enlightened Tutor are Game Changers</small></div><b class="n">'+R.tutor+'</b></li></ul>'+
  (GCs.length>3?'<p class="callout"><b>One card from Bracket 3.</b> Cut any one of the '+GCs.length+' Game Changers'+(GCs.length>4?' (two, for five)':'')+' and the list meets Bracket 3’s card rules.</p>':'<p class="callout" style="margin-bottom:16px">Within Bracket 3’s card rules.</p>')+'</section>'+
  '<section class="sec" id="rating"><h2 class="h3">What the rating measures <span>sample values</span></h2>'+
  acc('cats','Nine parts, read against the plan','<span class="n">'+D.rating.total+'</span> imported','<ul class="rows">'+D.rating.pillars.map(function(p){return '<li><span>'+p.name+'</span><b>'+p.points+' <span class="mut">of '+p.max+'</span></b><small>'+esc(p.why)+'</small></li>'}).join('')+'</ul><p class="note">Engine 1.0.0 breakdown of the imported run. No fixed quotas: each part is judged against a go-wide token plan at Bracket '+SV.prefs.bracket+'. Effective lands: '+L.eff+' ('+L.lands+' lands + '+L.faces+' land back faces).</p>')+
  acc('hist','History','<span class="n">'+SV.runs.length+'</span> run'+(SV.runs.length>1?'s':''),'<ul class="rows">'+SV.runs.slice().reverse().map(function(x,i){return '<li><span>'+fmtWhen(x.at)+(i===0?' · latest':'')+'</span><b>'+x.rating.toFixed(1)+' · B'+x.bracket+'</b><small>'+esc(x.src)+' · '+x.cards+' cards</small></li>'}).join('')+'</ul><p class="note">Analyze and the deck share one history. A new run keeps every earlier one here.</p>')+'</section>'+
  '<section class="sec"><h2 class="h3">Deeper stats <span>open what you need</span></h2>'+
  acc('roles','Card roles','actual counts','<ul class="rows">'+roles.map(function(x){return '<li><span>'+x[0]+'</span><b>'+x[1]+'</b><small>'+esc(x[2])+'</small></li>'}).join('')+'</ul><p class="note">Counts, not quotas. A card can fill more than one role.</p>')+
  acc('curve','Mana curve','avg <span class="n">'+D.avgMv.toFixed(2)+'</span>','<div class="bars">'+curve.map(function(c){return '<div><em>'+c.count+'</em><i style="height:'+(c.count/mx*90)+'%"></i></div>'}).join('')+'</div><div class="bars-x">'+curve.map(function(c){return '<span>'+c.mv+'</span>'}).join('')+'</div><p class="note">63 nonland spells by mana value, commander excluded.</p>')+
  acc('hands','Opening hands',Math.round(D.keepable*100)+'% keepable','<ul class="rows">'+D.hand.map(function(h){return '<li><span>'+h.lands+' land'+(h.lands===1?'':'s')+'</span><b>'+(h.probability*100).toFixed(1)+'%</b></li>'}).join('')+'</ul><p class="note">Seven cards from 99 with 36 lands. Two to four lands counts as keepable.</p>')+
  '</section>'+LEGAL+'</main>'+cap('analysis')}

/* ---------- Upgrades ---------- */
function swapOn(){return (st.qty[EL.s]||0)>0&&!(st.qty[KJ.s]||0)}
function vUpgrades(){
  var diff=EL.usd-KJ.usd,applied=swapOn(),m0=Object.assign({},st.base),m1=Object.assign({},st.base);m1[EL.s]=1;m1[KJ.s]=0;m0[EL.s]=0;m0[KJ.s]=1;var r0=calcRating(m0),r1=calcRating(m1);
  var gain=[['Twice the tokens','from your 23 token makers, on top of Anointed Procession, Mondrak and Ojer Taq'],['Removal:','her −3 destroys an opposing creature with mana value 3 or more'],['A finisher:','her 0 puts a +1/+1 counter on each creature you control, and they fly until your next turn'],['Two mana','off the top of your curve, cast on an opponent’s end step']];
  var lose=[['Your 7-mana wipe.','Austere Command and Ajani stay as sweepers'],['$'+diff.toFixed(2)+' more','at today’s prices'],['A target:','opponents can attack her, so cast her with blockers out']];
  var imp=st.preview||applied?'<div class="impact" id="impact"><div class="hd"><b>With Elspeth in</b><span class="tag">'+(applied?'Applied · unsaved':'Preview · not applied')+'</span></div>'+
   '<div class="tri"><div><div class="v n">'+bracketOf(m1)+'<em class="mut">=</em></div><div class="l">Commander Bracket</div></div><div><div class="v n">'+r1.toFixed(1)+'<em class="pos">+'+(r1-r0).toFixed(1)+'</em></div><div class="l">Evercraft Power Rating · sample</div></div><div><div class="v n">2.54<em class="pos">−0.03</em></div><div class="l">Avg mana value</div></div></div>'+
   '<ul class="chg">'+[['Token doublers',3,4],['Token makers',23,24],['Removal',7,8],['Sweepers',3,2],['Instant speed with Gandalf',42,43],['Seven-drops',1,0]].map(function(x){var d=x[2]-x[1];return '<li><span>'+x[0]+'</span><b><s>'+x[1]+' → </s>'+x[2]+'</b><em class="'+(x[0]==='Sweepers'?'neg':'pos')+'">'+(d>0?'+':'−')+Math.abs(d)+'</em></li>'}).join('')+'</ul>'+
   '<p class="foot">No change: Game Changers '+gcList(m1).length+', cards '+cardCount(m1)+', lands '+effLands(m1).eff+', two-card combos 0. Recalculated on the edited list.</p></div>':'';
  var a=applied?'<a class="btn grow" href="#/list" data-jumpto="Planeswalker">'+I.grid+'See it in the decklist</a><button class="btn" data-a="unswap">Undo swap</button>':
    st.preview?'<button class="btn" data-a="unpreview">Keep current</button><button class="btn pri grow" data-a="apply">Apply swap</button>':
    '<button class="btn pri grow" data-a="preview">'+I.eye+'Preview swap</button>';
  return bar({back:'#/analysis',backLabel:'Analysis',title:'Upgrades',sub:'1 suggested swap'})+
  '<main class="screen has-act"><section class="sec" style="padding-top:12px">'+
  '<div class="duel"><figure><span class="lab o">OUT</span><button data-card="'+KJ.s+'" aria-label="Open Kindred Judgment">'+img(KJ,{eager:true})+'</button><figcaption><b>Kindred Judgment</b>Sorcery · 7 mana · '+money(KJ.usd)+'</figcaption></figure>'+
  '<figure><span class="lab i">IN</span><button data-card="'+EL.s+'" aria-label="Open Elspeth, Storm Slayer">'+img(EL,{eager:true})+'</button><figcaption><b>Elspeth, Storm Slayer</b>Planeswalker · 5 mana · '+money(EL.usd)+'</figcaption></figure></div>'+
  '<div class="delta"><span>Price difference<br><small class="mut">Scryfall USD, '+D.fetched+'</small></span><b class="n">+'+money(diff)+'</b></div>'+
  '<p class="pref">'+I.check+'<span>'+(SV.prefs.noInfinite?'<b>No infinite combos, as you asked.</b> Commander Spellbook lists 873 combos with Elspeth; none completes with this list.':'<b>Infinite combos allowed</b> in your settings. This swap adds none.')+' Bracket stays inside your target, '+SV.prefs.bracket+'.</span></p>'+
  '<h2 class="h2">A token doubler you can flash in, for a wipe that mostly hits your own board.</h2>'+
  '<p class="prose" style="margin-top:10px">Kindred Judgment spares one creature type. Your tokens come in 15 kinds, from Cats and Goblins to Knights and Soldiers, and Gandalf is an Avatar Wizard, so it mostly destroys your side. <b>Elspeth doubles every token you make</b>, and because she’s legendary, Gandalf lets you cast her at the end of an opponent’s turn.</p>'+
  '<div class="gg"><div><h3 class="pos">You gain</h3><ul>'+gain.map(function(x){return '<li><span class="pos">'+I.plus+'</span><div><b>'+x[0]+'</b> '+x[1]+'</div></li>'}).join('')+'</ul></div><div><h3 class="neg">You give up</h3><ul>'+lose.map(function(x){return '<li><span class="neg">'+I.minus+'</span><div><b>'+x[0]+'</b> '+x[1]+'</div></li>'}).join('')+'</ul></div></div>'+
  imp+(applied?'<p class="applied"><b>Swap applied to your draft.</b> Elspeth is in your Planeswalkers and Kindred Judgment is out. Save from the decklist, or undo.</p>':'')+
  '</section>'+LEGAL+'</main>'+act(a)+cap('upgrades')}
/* ---------- card viewer ----------
   Five recycled slots move with translate3d over the blurred grid. The selected index, the info panel and the URL change
   together the moment a swipe commits; the slots recycle when the slide ends. A new swipe during a slide finishes the
   previous one at once instead of being dropped, so the centred card and its details can never disagree. */
var V={list:[],i:0,fromApp:false,back:false,busy:false,slots:[],pend:0,timer:0};
var DEC={};
function decode(u){if(!u)return Promise.resolve();if(DEC[u])return DEC[u].p;var im=new Image();im.decoding='async';im.src=u;var e={ok:false,im:im};
  e.p=(im.decode?im.decode():new Promise(function(r,j){im.onload=r;im.onerror=j})).then(function(){e.ok=true}).catch(function(){e.ok=im.complete&&im.naturalWidth>0});DEC[u]=e;return e.p}
function isDec(u){return !!(DEC[u]&&DEC[u].ok)}
function ctxList(base){if(base==='list')return deckOrder();if(base==='analysis'){var r=lastRun();return r.gc.map(function(s){return by[s]}).filter(Boolean).concat([KJ,EL])}if(base==='upgrades')return [KJ,EL];if(base==='decks'||base==='home')return [by[CMD]];return [CMD,'ocelot-pride','anointed-procession','archon-of-emeria'].map(function(s){return by[s]})}
function sw(){return Math.min(272,Math.round(window.innerWidth*.66))}
function cardAt(k){var n=V.list.length;return V.list[((V.i+k)%n+n)%n]}
function hiSrc(c,k){return (V.back&&k===0&&c.back&&!curPr(c))?'img/'+c.s+'-back-lg.webp':src(c,true)}
function preload(){var n=V.list.length;for(var k=-3;k<=3;k++){if(n<2&&k)continue;var c=cardAt(k);decode(src(c,false));if(Math.abs(k)<=2)decode(src(c,true))}}
function openViewer(base,s){
  V.list=ctxList(base);V.i=V.list.findIndex(function(c){return c.s===s});if(V.i<0){V.list=[by[s]];V.i=0}V.back=false;V.pend=0;V.busy=false;clearTimeout(V.timer);
  var v=document.querySelector('.viewer');
  if(!v){v=document.createElement('div');v.className='viewer';v.setAttribute('role','dialog');v.setAttribute('aria-modal','true');v.setAttribute('aria-label','Card viewer');
    v.innerHTML='<div class="scrim" data-a="close"></div><div class="v-top"><button class="ib" data-a="close" aria-label="Close and return">'+I.x+'</button><span class="v-count n" id="vcount"></span><span style="width:44px" aria-hidden="true"></span></div>'+
     '<div class="v-body"><div class="car" id="car"><button class="v-arrow l" data-a="prev" aria-label="Previous card">'+I.back+'</button><div class="track" id="track"></div><button class="v-arrow r" data-a="next" aria-label="Next card">'+I.next+'</button></div><div id="vinfo"></div></div>';
    document.body.appendChild(v);document.documentElement.style.overflow='hidden';document.body.classList.add('viewing');buildSlots();bindSwipe(document.getElementById('car'))}
  layoutSlots(true);drawInfo();preload();prefetchPrints(V.list[V.i])}
function buildSlots(){var t=document.getElementById('track');V.slots=[];t.innerHTML='';
  for(var k=-2;k<=2;k++){var el=document.createElement('div');el.className='slot';el.innerHTML='<div class="slide"><img class="cardimg lo" alt="" width="488" height="680" decoding="async"><img class="cardimg hi" alt="" width="672" height="936" decoding="async"></div>';
    t.appendChild(el);V.slots.push({el:el,k:k,lo:el.querySelector('.lo'),hi:el.querySelector('.hi'),key:null})}}
function fillSlot(sl,force){var n=V.list.length,c=cardAt(sl.k),hs=hiSrc(c,sl.k),key=c.s+'|'+hs;
  sl.el.style.visibility=(n<2&&sl.k!==0)||(n===2&&Math.abs(sl.k)>1)?'hidden':'';
  sl.el.classList.toggle('side',sl.k!==0);sl.el.setAttribute('aria-hidden',sl.k!==0);sl.el.dataset.s=c.s;sl.hi.alt=sl.k===0?c.n:'';
  if(sl.key===key&&!force)return;sl.key=key;var ls=src(c,false);
  if(sl.lo.getAttribute('src')!==ls)sl.lo.src=ls;
  if(isDec(hs)){if(sl.hi.getAttribute('src')!==hs)sl.hi.src=hs;sl.hi.classList.add('on')}
  else{sl.hi.classList.remove('on');decode(hs).then(function(){if(sl.key===key){sl.hi.src=hs;sl.hi.classList.add('on')}})}}
function layoutSlots(force){var w=sw(),g=12,t=document.getElementById('track');if(!t)return;
  t.style.setProperty('--sw',w+'px');t.style.left=((window.innerWidth-w)/2)+'px';
  V.slots.forEach(function(sl){sl.el.style.transform='translate3d('+(sl.k*(w+g))+'px,0,0)';fillSlot(sl,force)});
  document.getElementById('vcount').textContent=(V.i+1)+' / '+V.list.length}
function drawSlides(){layoutSlots(true)}
function setDx(x,anim){var t=document.getElementById('track');if(!t)return;t.style.transition=anim?'transform .26s cubic-bezier(.2,.8,.2,1)':'none';t.style.transform='translate3d('+x+'px,0,0)'}
function finish(){if(!V.busy)return;clearTimeout(V.timer);V.busy=false;setDx(0,false)}
function go(d,fromDx){if(V.list.length<2)return;finish();var w=sw()+12;
  V.i=(V.i+d+V.list.length)%V.list.length;V.back=false;
  V.slots.forEach(function(sl){sl.k-=d;if(sl.k<-2)sl.k+=5;if(sl.k>2)sl.k-=5});
  setDx(d*w+(fromDx||0),false);layoutSlots(false);drawInfo();
  history.replaceState(null,'',location.pathname+location.search+'#/'+cur.base+'/c/'+V.list[V.i].s);
  var t=document.getElementById('track');void t.offsetWidth;V.busy=true;setDx(0,true);
  V.timer=setTimeout(function(){finish();preload();var c=V.list[V.i];setTimeout(function(){if(V.list[V.i]===c)prefetchPrints(c)},90)},265)}
function bindSwipe(el){var x0=null,y0=0,dx=0,lock=null,t0=0,pid=null,raf=0;
  el.addEventListener('pointerdown',function(e){if(V.list.length<2||e.button>0||e.target.closest('.v-arrow'))return;finish();x0=e.clientX;y0=e.clientY;dx=0;lock=null;t0=performance.now();pid=e.pointerId});
  el.addEventListener('pointermove',function(e){if(x0===null||e.pointerId!==pid)return;dx=e.clientX-x0;var dy=e.clientY-y0;
    if(lock===null&&(Math.abs(dx)>6||Math.abs(dy)>6)){lock=Math.abs(dx)>Math.abs(dy);if(lock){try{el.setPointerCapture(pid)}catch(_){}}else{x0=null;return}}
    if(lock&&!raf)raf=requestAnimationFrame(function(){raf=0;if(x0!==null)setDx(dx,false)})});
  function end(e){if(x0===null||(e&&e.pointerId!==pid))return;x0=null;if(raf){cancelAnimationFrame(raf);raf=0}if(!lock)return;var v=Math.abs(dx)/(performance.now()-t0);
    if(Math.abs(dx)>64||(v>.4&&Math.abs(dx)>20))go(dx<0?1:-1,dx);else setDx(0,true);V.swiped=performance.now()}
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',function(e){if(lock)end(e);else x0=null});
  el.addEventListener('click',function(e){if(V.swiped&&performance.now()-V.swiped<350){e.stopPropagation();e.preventDefault()}},true)}
function drawInfo(){var box=document.getElementById('vinfo');if(!box)return;var c=V.list[V.i],q=st.qty[c.s]||0,inDeck=(st.base[c.s]||0)>0||q>0,cmd=c.sec==='Commander';
  box.dataset.s=c.s;
  box.innerHTML='<div class="v-info"><h2 id="vname">'+esc(c.n)+'</h2><p class="tl2">'+esc(c.tl)+' '+mana(c.mc)+(c.gc?' <span class="gcword">Game Changer</span>':'')+'</p>'+
  '<div class="v-row">'+(inDeck&&!cmd?'<div class="stepper" role="group" aria-label="Copies in deck"><button data-dec="'+c.s+'" aria-label="Remove a copy"'+(q===0?' disabled':'')+'>'+I.minus+'</button><span class="n" id="vqty">'+q+'</span><button data-inc="'+c.s+'" aria-label="Add a copy">'+I.plus+'</button></div>':'<span class="tag">'+(cmd?'Commander':'Not in your deck')+'</span>')+
  '<div class="v-price"><b class="n" id="vprice">'+money(price(c))+'</b><span>Scryfall · '+FIN[finOf(c)]+'</span></div></div>'+
  (inDeck?'<button class="printbtn" data-print="" data-cur="1" id="vprintbtn">'+I.layers+'<span><b>Change printing</b><small id="vprint">'+esc(printLabel(c))+'</small></span>'+I.next+'</button>':'')+
  (cmd&&inDeck?'<p class="credit" style="margin-top:8px">Saving a new commander printing also updates the deck art'+(SV.cover?' unless a deck cover is chosen (yours is '+esc(SV.cover.n)+')':'')+'.</p>':'')+
  (c.back?'<button class="btn sm" style="margin-top:10px" data-a="flip">'+I.flip+(V.back?'Front face':'Other face')+'</button>':'')+
  '<div class="why"><h3>In this deck</h3><p>'+esc(c.note||('Fills '+(c.roles&&c.roles.length?c.roles.join(' and ').toLowerCase():'a slot')+' for Gandalf’s plan.'))+'</p>'+((c.roles&&c.roles.length)||c.gc?'<div class="tags">'+(c.roles||[]).map(function(r){return '<span class="tag">'+r+'</span>'}).join('')+(c.gc?'<span class="gcword">Game Changer: counts toward the bracket</span>':'')+'</div>':'')+'</div>'+
  (issues(c).length?'<p class="warn" style="margin-top:10px;font-size:14px">'+esc(issues(c).join('. '))+'.</p>':'')+
  '<div style="display:flex;gap:10px;margin-top:14px">'+(inDeck&&q>0&&!cmd?'<button class="btn sm grow" data-a="remove" data-s="'+c.s+'">'+I.trash+'Remove all</button>':'')+'<a class="btn sm grow" href="'+esc(c.uri)+'" target="_blank" rel="noopener">'+I.ext+'Scryfall</a></div>'+
  '<p class="credit" style="margin-top:12px">Illustrated by '+esc((curPr(c)&&curPr(c).artist)||c.artist)+'. Swipe the card or use the arrows to browse '+(cur.base==='list'?'the deck':'these cards')+'.</p></div>'}
function closeViewer(){var v=document.querySelector('.viewer');if(!v)return;finish();var last=V.list[V.i];v.remove();V.slots=[];document.body.classList.remove('viewing');document.documentElement.style.overflow='';closeSheet();
  var tt=document.querySelector('.toast.hi');if(tt)tt.classList.remove('hi','inv');window.scrollTo(0,st.scroll[cur.base]);
  if(cur.base==='list'&&last){var el=document.getElementById('g-'+last.s);if(el&&el.offsetParent){var r=el.getBoundingClientRect();if(r.bottom>0&&r.top<window.innerHeight)
    el.animate([{boxShadow:'0 0 0 3px #8B8CF8'},{boxShadow:'0 0 0 0 rgba(139,140,248,0)'}],{duration:1100,easing:'ease-out'})}}}

/* ---------- ⋯ menu and printing picker (printings prefetched before the tap) ---------- */
function moreMenu(s){var c=by[s];prefetchPrints(c);sheet('<h3>'+esc(c.n)+'</h3><p class="mut" style="margin-top:2px;font-size:13px">'+esc(printLabel(c))+'</p><div style="display:grid;gap:8px;margin-top:14px">'+
  '<button class="printbtn" data-print="'+s+'" style="margin:0">'+I.layers+'<span><b>Change printing</b><small>Alternate art, promos, Secret Lair, foils</small></span>'+I.next+'</button>'+
  '<button class="printbtn" data-card="'+s+'" style="margin:0">'+I.eye+'<span><b>Open card</b><small>Card detail, full size</small></span>'+I.next+'</button>'+
  (st.qty[s]>0&&c.sec!=='Commander'?'<button class="printbtn" data-a="remove" data-s="'+s+'" style="margin:0">'+I.trash+'<span><b class="neg">Remove all copies</b><small>Undo stays available</small></span></button>':'')+'</div>')}
var PC={},PL={},PK={};
function printTags(p){var t=[];if(p.set==='sld'||/secret lair/i.test(p.set_name))t.push('Secret Lair');if(p.promo||p.set_type==='promo')t.push('Promo');if(p.border_color==='borderless')t.push('Borderless');if(p.full_art)t.push('Full art');
  (p.frame_effects||[]).forEach(function(f){if(f==='showcase')t.push('Showcase');if(f==='extendedart')t.push('Extended art');if(f==='inverted'&&t.indexOf('Borderless')<0)t.push('Alt frame')});return t}
function iu(p){return iuOf(p)}
function pprice(p,f){var k=f==='foil'?'usd_foil':f==='etched'?'usd_etched':'usd';var v=p.prices&&p.prices[k];return v?parseFloat(v):null}
function loadPrints(c){if(PC[c.s])return Promise.resolve(PC[c.s]);if(PL[c.s])return PL[c.s];
  var url='https://api.scryfall.com/cards/search?order=released&dir=desc&unique=prints&q='+encodeURIComponent('oracleid:'+c.oid+' game:paper');var out=[],pages=0,more=false;
  function page(u){return jget(u).then(function(d){out=out.concat(d.data||[]);pages++;if(d.has_more&&pages<4)return page(d.next_page);more=!!d.has_more})}
  PL[c.s]=page(url).then(function(){out.more=more;PC[c.s]=out;delete PL[c.s];return out}).catch(function(){delete PL[c.s];
    if(c.s==='path-to-exile')return jget('prints-path-to-exile.json').then(function(d){PC[c.s]=d;return d});throw new Error('offline')});return PL[c.s]}
function curPrintId(c,list){var p=curPr(c);if(p)return p.id;var m=list.filter(function(x){return x.set.toUpperCase()===c.set&&x.collector_number===c.cn})[0];return m?m.id:null}
function ordered(c,list){var id=curPrintId(c,list);if(!id)return list;var a=list.filter(function(p){return p.id===id});return a.concat(list.filter(function(p){return p.id!==id}))}
function prefetchPrints(c){if(!c||!c.oid)return;loadPrints(c).then(function(list){ordered(c,list).slice(0,6).forEach(function(p){decode(iu(p).normal)})}).catch(function(){})}
function openPicker(s){var c=getCard(s);if(!c)return;var mine=!!by[s]&&((st.base[s]||0)>0||(st.qty[s]||0)>0);PK={s:s,f:'All',sel:null,fin:null,mine:mine,t0:performance.now()};
  sheet('<div class="pk-head"><div><h3>Choose a printing</h3><small>'+esc(c.n)+' · paper printings from Scryfall</small></div><button class="ib" data-a="closesheet" aria-label="Close">'+I.x+'</button></div>'+
   '<div class="pk-prev" id="pkprev"></div><div class="pk-filter" id="pkf"></div><div class="pk-list"><div class="pk-grid" id="pkgrid">'+Array(7).join('<div class="ph"><span class="pim"></span><b></b><span></span></div>')+'</div></div>'+
   '<div class="pk-foot"><button class="btn" data-a="closesheet">Cancel</button><button class="btn pri" id="pkuse" data-a="useprint" disabled>'+(mine?'Use this printing':'Add this printing to Gandalf')+'</button></div>','picker');
  drawPrev(c,null);
  function ready(list){if(PK.s!==s||!document.getElementById('pkgrid'))return;PK.list=ordered(c,list);PK.cur=curPrintId(c,list);PK.sel=PK.list.filter(function(p){return p.id===PK.cur})[0]||PK.list[0]||null;
    var cp=curPr(c);PK.fin=cp?cp.finish:(PK.sel?((c.fin&&PK.sel.finishes.indexOf(c.fin[0])>-1)?c.fin[0]:PK.sel.finishes[0]):null);drawFilters();drawGrid();drawPrev(c,PK.sel);PK.ready=performance.now()}
  if(PC[c.s])ready(PC[c.s]);else loadPrints(c).then(ready).catch(function(){var g=document.getElementById('pkgrid');if(g)g.outerHTML='<p class="empty">Scryfall didn’t answer. Check your connection and try again.</p>'})}
function filt(p,f){f=f||PK.f;var t=printTags(p);if(f==='All')return true;if(f==='Alt art')return t.some(function(x){return /Borderless|Full art|Showcase|Extended|Alt frame/.test(x)});if(f==='Promos')return t.indexOf('Promo')>-1;if(f==='Secret Lair')return t.indexOf('Secret Lair')>-1;if(f==='Foil')return p.finishes.indexOf('foil')>-1||p.finishes.indexOf('etched')>-1;return true}
function drawFilters(){var f=document.getElementById('pkf');if(!f)return;f.innerHTML=['All','Alt art','Promos','Secret Lair','Foil'].map(function(k){var n=PK.list.filter(function(p){return filt(p,k)}).length;return n?'<button class="'+(PK.f===k?'on':'')+'" data-pf="'+k+'" aria-pressed="'+(PK.f===k)+'">'+k+' <span class="n">'+n+'</span></button>':''}).join('')}
function drawGrid(){var g=document.getElementById('pkgrid');if(!g)return;var key=PK.s+'|'+PK.list.length;
  if(g.dataset.k===key){[].forEach.call(g.querySelectorAll('button[data-pid]'),function(b){var p=PK.byId[b.dataset.pid],on=!!(PK.sel&&PK.sel.id===p.id);b.hidden=!filt(p);if(b.classList.contains('on')!==on){b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}});return}
  g.dataset.k=key;PK.byId={};var l=PK.list;
  g.innerHTML=l.map(function(p,ix){PK.byId[p.id]=p;var pr=pprice(p,p.finishes[0]),on=PK.sel&&PK.sel.id===p.id,u=iu(p).normal||'',dec=isDec(u);
    return '<button data-pid="'+p.id+'" class="'+(on?'on':'')+'" aria-pressed="'+on+'"'+(filt(p)?'':' hidden')+'><span class="pim"><span class="pt"><b>'+esc(p.set.toUpperCase())+'</b> #'+esc(p.collector_number)+'<br>'+(pr!=null?'$'+pr.toFixed(2):'')+'</span><img class="'+(dec?'on':'')+'" src="'+esc(u)+'" alt="'+esc(p.set_name)+' #'+esc(p.collector_number)+'" width="488" height="680" decoding="async"'+(ix>5?' loading="lazy"':'')+'></span><b>'+esc(p.set_name)+'</b><span>#'+esc(p.collector_number)+' · '+(pr!=null?'$'+pr.toFixed(2):'—')+'</span>'+(p.id===PK.cur?'<em>'+(PK.mine?'In your deck':'Default')+'</em>':printTags(p).length?'<em>'+esc(printTags(p)[0])+'</em>':'<em>&nbsp;</em>')+'</button>'}).join('')+
   (PK.list.more?'<p class="credit" style="grid-column:1/-1">Showing the newest '+PK.list.length+' printings.</p>':'')}
function drawPrev(c,p){var box=document.getElementById('pkprev');if(!box)return;
  if(!p){box.innerHTML='<img class="cardimg" src="'+esc(c.remote&&!by[c.s]?c.remote.normal:src(c))+'" alt="'+esc(c.n)+'" width="488" height="680"><div class="meta"><b>'+esc(printLabel(c))+'</b><span>Current printing</span><div class="fin"><button class="on" disabled>'+FIN[finOf(c)]+'<b>'+money(price(c))+'</b></button></div></div>';return}
  var fins=p.finishes.filter(function(f){return FIN[f]});if(fins.indexOf(PK.fin)<0)PK.fin=fins[0];var u=iu(p).normal;
  box.innerHTML='<img class="cardimg" src="'+esc(isDec(u)||!PK.ready?u:u)+'" alt="'+esc(c.n)+', '+esc(p.set_name)+'" width="488" height="680"><div class="meta"><b>'+esc(p.set_name)+'</b><span>'+esc(p.set.toUpperCase())+' #'+esc(p.collector_number)+' · '+esc((p.released_at||'').slice(0,4))+(p.artist?' · '+esc(p.artist):'')+'</span>'+(printTags(p).length?'<span class="iris">'+esc(printTags(p).join(' · '))+'</span>':'')+
  '<div class="fin" role="radiogroup" aria-label="Finish">'+fins.map(function(f){var v=pprice(p,f);return '<button role="radio" aria-checked="'+(PK.fin===f)+'" class="'+(PK.fin===f?'on':'')+'" data-fin="'+f+'">'+FIN[f]+'<b>'+(v!=null?'$'+v.toFixed(2):'—')+'</b></button>'}).join('')+'</div></div>';
  var b=document.getElementById('pkuse');if(b){var same=PK.mine&&p.id===PK.cur&&PK.fin===finOf(c);b.disabled=same;b.textContent=same?'Current printing':PK.mine?'Use this printing':'Add this printing to Gandalf'}}
function printObj(p,fin){var u=iu(p);return {id:p.id,set:p.set,set_name:p.set_name,cn:p.collector_number,finish:fin,usd:pprice(p,fin),normal:u.normal,large:u.large||u.normal,small:u.small,art:u.art_crop,artist:p.artist}}
function usePrint(){var c=getCard(PK.s),p=PK.sel;if(!p)return;
  if(!PK.mine){var nc=normCard(p);nc.fin=[PK.fin];nc.usd=pprice(p,PK.fin);closeSheet();addCard(nc);return}
  var prev=st.pr[c.s]||null;st.hist.push({t:'pr',s:c.s,prev:prev});st.pr[c.s]=printObj(p,PK.fin);
  closeSheet();toast('Printing changed to '+esc(p.set_name)+(c.s===CMD?'. Save to use its art for the deck':' · quantity, rating and bracket unchanged'),true);changed(c.s);drawSlides();drawInfo()}
document.addEventListener('load',function(e){var t=e.target;if(t.tagName==='IMG'&&t.parentNode&&t.parentNode.classList&&t.parentNode.classList.contains('pim'))t.classList.add('on')},true);
/* ---------- router ---------- */
var VIEWS={home:vHome,decks:vDecks,analyze:vAnalyze,cards:vCards,deck:vDeck,list:vList,analysis:vAnalysis,upgrades:vUpgrades,signin:vSignin,
  paste:function(){return vPaste('paste')},import:function(){return vPaste('import')},saved:function(){return vSaved(cur.id)},guide:function(){return vGuide(cur.id)},profile:vProfile,help:vHelp};
var DECKV={deck:1,list:1,analysis:1,upgrades:1},cur={base:null},pendingJump=null;
function parse(){var p=location.hash.replace(/^#\/?/,'').split('/'),b=p[0],id=null,card=null,anchor=null;
  if(b==='analyze'&&p[1]==='paste'){b='paste';p.splice(1,1)}else if(b==='analyze'&&p[1]==='saved'){b='saved';id=p[2];p.splice(1,2)}else if(b==='guide'){id=p[1];p.splice(1,1)}
  if(!VIEWS[b]||b==='signin')b='home';if(p[1]==='c')card=p[2];else if(p[1])anchor=p[1];
  if(!signedIn()){b='signin';card=null;anchor=null}return {base:b,id:id,card:card,anchor:anchor}}
function render(keep){var y=window.scrollY;document.body.classList.toggle('tint',!!DECKV[cur.base]);document.body.classList.toggle('si',cur.base==='signin');document.body.style.cssText=deckVars(gDeck());
  app.innerHTML=VIEWS[cur.base]();var hasAct=!!app.querySelector('.act');document.body.classList.toggle('has-actbar',hasAct);
  if(keep)window.scrollTo(0,y);fitNums(app);onScroll();bindInputs()}
function route(){var r=parse();
  if(r.base!==cur.base||r.id!==cur.id){if(cur.base)st.scroll[cur.base]=window.scrollY;cur.base=r.base;cur.id=r.id;closeSheet();closeDrawer();closeAdder();var o=document.querySelector('.toast');if(o)o.remove();
    var v=document.querySelector('.viewer');if(v){finish();v.remove();document.body.classList.remove('viewing');document.documentElement.style.overflow=''}
    if(DECKV[r.base]){SV.opened=Date.now()}
    render(false);var y=r.base==='list'?(st.scroll.list||0):0;
    if(r.base==='list'&&pendingJump){var el=document.getElementById('sec-'+pendingJump);pendingJump=null;if(el)y=el.getBoundingClientRect().top+window.scrollY-160}
    window.scrollTo(0,y);if(r.anchor){var a=document.getElementById(r.anchor);if(a)window.scrollTo(0,a.getBoundingClientRect().top+window.scrollY-70)}}
  if(r.card&&by[r.card]){if(!document.querySelector('.viewer'))st.scroll[cur.base]=window.scrollY;openViewer(cur.base,r.card)}else if(document.querySelector('.viewer'))closeViewer()}
window.addEventListener('hashchange',route);

/* ---------- inputs ---------- */
function onScroll(){var b=document.querySelector('.bar');if(b)b.classList.toggle('scrolled',window.scrollY>4)}
window.addEventListener('scroll',onScroll,{passive:true});
function bindInputs(){
  var q=document.getElementById('q');if(q)q.addEventListener('input',function(){st.q=q.value;var pos=q.selectionStart;render(true);var n=document.getElementById('q');n.focus();try{n.setSelectionRange(pos,pos)}catch(e){}});
  var dq=document.getElementById('dq');if(dq)dq.addEventListener('input',function(){LIB.q=dq.value;document.getElementById('dlist').innerHTML=libList()});
  var ds=document.getElementById('dsort');if(ds)ds.addEventListener('change',function(){LIB.sort=ds.value;document.getElementById('dlist').innerHTML=libList()});
  var cq=document.getElementById('cq');if(cq){cq.addEventListener('input',function(){CX.q=cq.value});bindSearch(cq,document.getElementById('cres'),'cx')}
  var pt=document.getElementById('ptext');if(pt)pt.addEventListener('input',function(){PS.text=pt.value});
  document.querySelectorAll('[data-pref]').forEach(function(e){e.addEventListener('change',function(){SV.prefs[e.dataset.pref]=e.type==='checkbox'?e.checked:parseInt(e.value,10);persist();toast('Saved on this phone.',false)})})}
function doPreview(){PS.text=(document.getElementById('ptext')||{}).value||PS.text;var rows=parseList(PS.text);if(!rows.length){toast('Paste a list first, one card per line.',false);return}
  PS.busy=true;PS.res=null;PS.saved=null;var pv=document.getElementById('pprev');if(pv)pv.innerHTML=previewHTML();var pr=document.getElementById('pres');if(pr)pr.innerHTML='';
  resolve(rows).then(function(r){PS.busy=false;PS.items=r.items;PS.missing=r.missing;var pv2=document.getElementById('pprev');if(pv2)pv2.innerHTML=previewHTML()})
  .catch(function(){PS.busy=false;var pv3=document.getElementById('pprev');if(pv3)pv3.innerHTML='<p class="empty">Scryfall didn’t answer. Try again.</p>'})}
function createDeck(s){var c=CXC[s],nm=(document.getElementById('nname')||{}).value||'';if(!c)return;
  var L={id:'n'+Date.now().toString(36),kind:'new',name:nm.trim()||c.n,cmd:c.n,count:1,art:c.remote.art,col:'#8B8CF8',cards:[{q:1,n:c.n,cmd:true}]};
  SV.lib.unshift(L);persist();closeSheet();toast('Added '+esc(L.name)+' to Decks.',false);if(cur.base==='decks')render(true);else location.hash='#/decks';
  artColor(c.remote.art).then(function(col){L.col=col;persist();if(cur.base==='decks')render(true)})}

/* ---------- taps ---------- */
document.addEventListener('click',function(e){
  var t=e.target.closest('[data-card],[data-inc],[data-dec],[data-more],[data-print],[data-sec],[data-jump],[data-jumpto],[data-pid],[data-pf],[data-fin],[data-addpick],[data-cxpick],[data-addto],[data-fill],[data-cov],[data-a]');if(!t)return;
  if(t.dataset.card){e.preventDefault();closeSheet();if(document.querySelector('.viewer')){var i=V.list.findIndex(function(c){return c.s===t.dataset.card});if(i>-1){finish();V.i=i;drawSlides();drawInfo();prefetchPrints(V.list[i]);return}}V.fromApp=true;location.hash='#/'+cur.base+(cur.id?'/'+cur.id:'')+'/c/'+t.dataset.card;return}
  if(t.dataset.inc){e.preventDefault();bump(t.dataset.inc,1);return}
  if(t.dataset.dec){e.preventDefault();bump(t.dataset.dec,-1);return}
  if(t.dataset.more){e.preventDefault();moreMenu(t.dataset.more);return}
  if(t.dataset.print!==undefined&&t.hasAttribute('data-print')){e.preventDefault();var ps=t.dataset.cur?V.list[V.i].s:t.dataset.print;openPicker(ps);return}
  if(t.dataset.sec){e.preventDefault();toggleSec(t.dataset.sec);return}
  if(t.dataset.jump){e.preventDefault();var el=document.getElementById('sec-'+t.dataset.jump);if(el)window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY-160,behavior:'smooth'});return}
  if(t.dataset.jumpto){pendingJump=t.dataset.jumpto;return}
  if(t.dataset.pid){var p=PK.list.filter(function(x){return x.id===t.dataset.pid})[0];PK.sel=p;PK.fin=(p.finishes.indexOf(PK.fin)>-1)?PK.fin:p.finishes[0];document.querySelectorAll('#pkgrid button').forEach(function(b){var on=b.dataset.pid===p.id;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});drawPrev(getCard(PK.s),p);return}
  if(t.dataset.pf){PK.f=t.dataset.pf;drawFilters();drawGrid();return}
  if(t.dataset.fin){PK.fin=t.dataset.fin;drawPrev(getCard(PK.s),PK.sel);return}
  if(t.dataset.addpick){e.preventDefault();var ac=CXC[t.dataset.addpick];if(ac)addCard(ac);return}
  if(t.dataset.cxpick){e.preventDefault();if(document.querySelector('.sheet.newdeck'))createDeck(t.dataset.cxpick);else cardSheet(t.dataset.cxpick);return}
  if(t.dataset.addto){e.preventDefault();var c2=CXC[t.dataset.addto];closeSheet();if(c2&&addCard(c2))setTimeout(function(){toast('Added '+esc(c2.n)+' to Gandalf’s draft. <a class="link" href="#/list">Open Decklist</a> to save.',true)},0);return}
  if(t.dataset.fill){var inp=document.getElementById('aq')||document.getElementById('cq');if(inp){inp.value=t.dataset.fill;inp.dispatchEvent(new Event('input'));inp.focus()}return}
  if(t.dataset.cov){setCover(t.dataset.cov);return}
  var a=t.dataset.a;
  if(a==='google'){SV.session={name:USER.name,at:Date.now()};persist();location.hash='#/home';route();return}
  if(a==='signout'){closeDrawer();delete SV.session;persist();location.hash='#/signin';route();return}
  if(a==='drawer'){openDrawer();return}
  if(a==='closedrawer'){closeDrawer();return}
  if(a==='newdeck'){closeDrawer();newDeckSheet();return}
  if(a==='import'){closeDrawer();location.hash='#/import';return}
  if(a==='other'){toast('Only Gandalf’s list is loaded in this concept. Kaalia and Gisa are here to judge the design with other art.',false);return}
  if(a==='analyze'){runAnalysis(cur.base==='analyze'?'Analyze tab':'Deck');if(t.dataset.go)location.hash='#/analysis';else{var b2=document.getElementById('ovan');if(b2)b2.outerHTML=ovAct();var l2=document.getElementById('astl');if(l2){l2.textContent=ovLine();l2.className='astl run'}}return}
  if(a==='adder'){openAdder();return}
  if(a==='closeadder'){closeAdder();return}
  if(a==='undo')undo();
  else if(a==='prev')go(-1);else if(a==='next')go(1);
  else if(a==='save')save();
  else if(a==='acc'){var box=t.parentNode,o=box.classList.toggle('open');t.setAttribute('aria-expanded',o)}
  else if(a==='close'){if(V.fromApp){V.fromApp=false;history.back()}else location.replace('#/'+cur.base)}
  else if(a==='flip'){V.back=!V.back;drawSlides();drawInfo()}
  else if(a==='remove'){closeSheet();var s2=t.dataset.s;setQty(s2,0,esc(by[s2].n)+' removed from the deck')}
  else if(a==='preview'){st.preview=true;render(true);var im=document.getElementById('impact');if(im)setTimeout(function(){window.scrollTo({top:im.getBoundingClientRect().top+window.scrollY-80,behavior:'smooth'})},50)}
  else if(a==='unpreview'){st.preview=false;render(true)}
  else if(a==='apply')sheet('<h3>Swap Kindred Judgment for Elspeth, Storm Slayer?</h3><p>Your draft updates on this phone. The bracket stays 4 and the deck still has 100 cards. Save from the decklist, or undo afterward.</p><div class="acts"><button class="btn" data-a="closesheet">Cancel</button><button class="btn pri" data-a="confirm">Apply swap</button></div>');
  else if(a==='closesheet')closeSheet();
  else if(a==='useprint')usePrint();
  else if(a==='confirm'){closeSheet();st.hist.push({t:'swap',s:KJ.s,prev:{el:st.qty[EL.s]||0,kj:st.qty[KJ.s]||0}});st.qty[KJ.s]=0;st.qty[EL.s]=1;st.preview=false;toast('Swap applied to your draft: Elspeth in, Kindred Judgment out.',true);render(true)}
  else if(a==='unswap'){st.qty[KJ.s]=st.base[KJ.s]||0;st.qty[EL.s]=st.base[EL.s]||0;if(swapOn()){st.qty[KJ.s]=1;st.qty[EL.s]=0}st.hist=st.hist.filter(function(h){return h.t!=='swap'});toast('Swap undone. Kindred Judgment is back.',false);render(true)}
  else if(a==='cover')openCover();
  else if(a==='covreset'){if(SV.cover){SV.cover=null;persist();closeSheet();render(true);toast('Deck cover follows Gandalf’s saved printing again.',false)}else closeSheet()}
  else if(a==='psample'){PS.text=SAMPLE;var pt=document.getElementById('ptext');if(pt)pt.value=SAMPLE;doPreview()}
  else if(a==='ppreview')doPreview();
  else if(a==='panalyze'){if(!PS.items)return;var prev=document.getElementById('pres');PS.res=analyzeItems(PS.items);if(prev)prev.innerHTML=pasteResultsHTML(PS.res);var pv=document.getElementById('pprev');if(pv)pv.innerHTML=previewHTML();if(prev)window.scrollTo({top:prev.getBoundingClientRect().top+window.scrollY-70,behavior:'smooth'})}
  else if(a==='psave'){if(!PS.items||PS.saved)return;var res=PS.res||analyzeItems(PS.items);var L={id:'p'+Date.now().toString(36),kind:'paste',name:(res.cmd||'Pasted list')+' · pasted',cmd:res.cmd,count:res.count,art:res.cmdArt,col:'#8B8CF8',cards:PS.items.map(function(x){return {q:x.q,n:x.c.n,cmd:x.cmd}}),run:res,runs:[res]};
    SV.lib.unshift(L);persist();PS.saved=L.id;var pv4=document.getElementById('pprev');if(pv4)pv4.innerHTML=previewHTML();toast('Saved to Decks. <a class="link" href="#/decks">Open Decks</a>',false);if(res.cmdArt)artColor(res.cmdArt).then(function(col){L.col=col;persist()})}
  else if(a==='reset'){sheet('<h3>Reset sample data?</h3><p class="mut" style="margin-top:6px;font-size:14px;line-height:1.5">Gandalf goes back to the original 100-card list: added cards, saved printings, deck cover, analysis history and pasted decks are cleared in this browser. You stay signed in.</p><div style="display:grid;gap:8px;margin-top:16px"><button class="btn pri" data-a="resetgo">Reset sample data</button><button class="btn" data-a="closesheet">Cancel</button></div>')}
  else if(a==='resetgo'){var ses=SV.session;localStorage.removeItem(LS);SV={session:ses};persist();location.reload()}
  else if(a==='fb'){var f=document.getElementById('fb');if(f&&f.value.trim()){SV.fb=(SV.fb||[]).concat([f.value.trim()]);persist();f.value='';toast('Kept on this phone. Nothing was sent.',false)}}
});
document.addEventListener('keydown',function(e){if(e.key==='Escape'){if(document.querySelector('.drawer'))return closeDrawer();if(document.querySelector('.sheet'))return closeSheet();if(document.querySelector('.adder'))return closeAdder();if(document.querySelector('.viewer'))document.querySelector('.v-top [data-a=close]').click();return}
  if(!document.querySelector('.viewer')||document.querySelector('.sheet'))return;if(e.key==='ArrowRight')go(1);if(e.key==='ArrowLeft')go(-1)});
window.addEventListener('resize',function(){if(document.querySelector('.viewer'))layoutSlots(false)});
if(TEST)window.__ec={V:V,DEC:DEC,isDec:isDec,src:src,cardAt:cardAt,st:st,SV:SV,calcRating:calcRating,bracketOf:bracketOf,lastRun:lastRun,anState:anState,PC:PC,pk:function(){return PK},deckArt:deckArt,finish:finish,by:by,fitNums:fitNums,gcList:gcList};
if(!location.hash)history.replaceState(null,'',location.pathname+location.search+(signedIn()?'#/home':'#/signin'));
route();
})();
