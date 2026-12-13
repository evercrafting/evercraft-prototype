(function(){"use strict";
// The report contains fixed event codes and counts only. It never stores payloads.
const diagnosticCounts=new Map();
const appBuild=document.currentScript?.src?new URL(document.currentScript.src).searchParams.get("v"):null;
function recordDiagnostic(code){
  diagnosticCounts.set(code,Math.min(999,(diagnosticCounts.get(code)||0)+1));
}
function networkDiagnostic(error){
  if(error?.name==="RulesSnapshotError"||error?.name==="SyntaxError")return "invalid-response";
  if(error?.name==="TimeoutError")return "timeout";
  if(error?.name==="AbortError")return "interrupted";
  if(navigator.onLine===false)return "browser-offline";
  return "request-failed";
}
function activeWorkerDiagnostic(){
  const controller=navigator.serviceWorker?.controller;
  if(!controller)return Promise.resolve("uncontrolled");
  return new Promise(resolve=>{
    const channel=new MessageChannel();
    const finish=value=>{clearTimeout(deadline);channel.port1.close();resolve(value)};
    const deadline=setTimeout(()=>finish("version-unavailable"),700);
    channel.port1.onmessage=event=>{
      if(controller!==navigator.serviceWorker.controller){finish("controller-changed");return}
      const version=event.data;
      finish(typeof version==="string"&&/^ec[0-9][a-z0-9.-]{0,2047}$/i.test(version)?version:"version-unavailable");
    };
    try{controller.postMessage({type:"shell-version"},[channel.port2])}
    catch{channel.port2.close();finish("version-unavailable")}
  });
}
async function revealDiagnosticReport(){
  const output=document.getElementById("diagnostic-report");
  if(!output||output.hasAttribute("aria-busy"))return;
  output.setAttribute("aria-busy","true");
  output.value="Checking build…";
  output.hidden=false;
  const worker=await activeWorkerDiagnostic();
  const build=/^[a-z0-9.-]{1,2048}$/i.test(appBuild||"")?appBuild:"version-unavailable";
  const rows=[...diagnosticCounts].sort().map(([code,count])=>code+": "+count);
  output.value=["EverCraft diagnostics (this session)","App build: "+build,"Active worker: "+worker,
    ...(rows.length?rows:["No diagnostic events recorded in this session."])].join("\n");
  output.removeAttribute("aria-busy");
}
const localQaHost=["localhost","127.0.0.1","[::1]"].includes(location.hostname);
var N=window.EC5,Bt=document.getElementById("app"),tt=localQaHost&&new URLSearchParams(location.search).has("test"),ye="#C9A45C";(function(){var t=window.EC5_OWNER;if(t){if(t.cards)for(var n in t.cards)N.cards[n]||(N.cards[n]=t.cards[n]);N.lists=t.lists||N.lists,N.ownerOracle=t.oracle||[],N._owner=1}})();function decodeRoutePart(value){
  try{return decodeURIComponent(value)}catch{return null}
}
function Cs(name){
  const match=location.search.match(new RegExp("[?&]"+name+"(?:=([^&]*))?"));
  return match?decodeRoutePart(match[1]??""):null;
}
function o(e){return String(e==null?"":e).replace(/[&<>"']/g,function(t){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[t]})}
function publicHttpsUrl(value,allowedHosts){
  if(typeof value!=="string")return "";
  try{
    const url=new URL(value);
    return url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&
      (!allowedHosts||allowedHosts.includes(url.hostname))?url.href:"";
  }catch{return ""}
}
const scryfallHosts=["scryfall.com","www.scryfall.com"];
const retailerHosts=["tcgplayer.com","www.tcgplayer.com"];
function externalHref(value,hosts){
  const url=publicHttpsUrl(value,hosts);
  return url?'href="'+o(url)+'"':'aria-disabled="true"';
}
function xe(e,t){return e==null||e===""?"Price unavailable":(t?"Preorder ":"")+"$"+Number(e).toFixed(2)}function Es(e){return e==null||e===""}function Ss(e,t,n){return'<b class="n'+(Es(e)?" unav":"")+'"'+(n?' id="'+n+'"':"")+">"+xe(e,t)+"</b>"}function Ot(e){if(!e)return"";var t=/^\d{4}-\d{2}-\d{2}/.test(e)?new Date(e.slice(0,10)+"T12:00:00Z"):new Date(e);return isNaN(t)?String(e):t.toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"}).replace(/ /g,"\xA0")}function Xu(){return document.querySelector("#app > main.screen")||document.scrollingElement}function re(){var e=document.querySelector("#app > main.screen");return e?e.scrollTop:window.scrollY}function ve(e,t){var n=document.querySelector("#app > main.screen");e=Math.max(0,e||0),n?t&&t.behavior?n.scrollTo({top:e,behavior:t.behavior}):n.scrollTop=e:t&&t.behavior?window.scrollTo({top:e,behavior:t.behavior}):window.scrollTo(0,e)}function Vn(e){ve(re()+(e||0))}function nt(e){return String(e).toLowerCase().replace(/\/\/.*$/,"").replace(/[’']/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}var D='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">',m={back:D+'<path d="m15 18-6-6 6-6"/></svg>',next:D+'<path d="m9 18 6-6-6-6"/></svg>',x:D+'<path d="M18 6 6 18M6 6l12 12"/></svg>',plus:D+'<path d="M12 5v14M5 12h14"/></svg>',minus:D+'<path d="M5 12h14"/></svg>',more:D+'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>',over:D+'<path d="M12 3 5 6v5c0 4.2 2.6 7.8 7 10 4.4-2.2 7-5.8 7-10V6z"/><path d="m9 12 2 2 4-4"/></svg>',refresh:D+'<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',tcg:D+'<path d="M3 7h3l2.2 9.2a1 1 0 0 0 1 .8h7.9a1 1 0 0 0 1-.8L20 10H7.2"/><circle cx="10" cy="20" r="1.2"/><circle cx="17" cy="20" r="1.2"/></svg>',warn:D+'<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',grid:D+'<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>',chart:D+'<path d="M4 4v15a1 1 0 0 0 1 1h15M8 15l4-4 3 2 5-6"/><path d="M16 7h4v4"/></svg>',swap:D+'<path d="M4 8h15m-4-4 4 4-4 4m5 4H5m4-4-4 4 4 4"/></svg>',down:D+'<path d="m6 9 6 6 6-6"/></svg>',search:D+'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',arrow:D+'<path d="M5 12h14M13 6l6 6-6 6"/></svg>',layers:D+'<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/></svg>',trash:D+'<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',ext:D+'<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',flip:D+'<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/></svg>',eye:D+'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',check:D+'<path d="M20 6 9 17l-5-5"/></svg>',menu:D+'<path d="M4 7h16M4 12h16M4 17h16"/></svg>',home:D+'<path d="m3 10 9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',decks:D+'<rect x="6.5" y="3.5" width="13.5" height="16" rx="2.5"/><path d="M4 7v12a3 3 0 0 0 3 3h9"/></svg>',cards:D+'<rect x="3.5" y="4" width="12.5" height="16" rx="2"/><path d="m19 6.5 1.2.4a2 2 0 0 1 1.3 2.5l-3 9.8M8 8h3.5M8 11h2"/></svg>',tools:D+'<path d="M15.8 4.1a5.2 5.2 0 0 0-6.4 6.5L4.2 15.8a2.8 2.8 0 0 0 4 4l5.2-5.2a5.2 5.2 0 0 0 6.5-6.4l-3.2 3.1-3.9-.9-.9-3.9z"/><path d="m7 17 .1-.1"/></svg>',grip:D+'<path d="M9 5v14M15 5v14"/></svg>',newd:D+'<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M12 8v8M8 12h8"/></svg>',imp:D+'<path d="M12 3v12m-4-4 4 4 4-4M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>',book:D+'<path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/></svg>',gauge:D+'<path d="M12 14l4-4"/><path d="M3.3 17a9 9 0 1 1 17.4 0"/></svg>',gear:D+'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',help:D+'<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>',out:D+'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>',image:D+'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/></svg>',paste:D+'<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>',sort:D+'<path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/></svg>',pin:D+'<path d="M12 17v5"/><path d="M9 3h6l-1 6 3 3v2H7v-2l3-3z"/></svg>',pencil:D+'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',lock:D+'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',link:D+'<path d="M10 13a5 5 0 0 0 7.5.5l1.5-1.5a5 5 0 0 0-7-7L10.5 6.5"/><path d="M14 11a5 5 0 0 0-7.5-.5L5 12a5 5 0 0 0 7 7l1.5-1.5"/></svg>',bell:D+'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>',spark:D+'<path d="M12 2.5c.8 5.5 2 6.7 7.5 7.5-5.5.8-6.7 2-7.5 7.5C11.2 12 10 10.8 4.5 10c5.5-.8 6.7-2 7.5-7.5Z"/><path d="M19 15.5v5m-2.5-2.5h5"/></svg>',install:D+'<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M12 7v7M9 11l3 3 3-3"/><path d="M11 18h2"/></svg>',user:D+'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',people:D+'<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 13.5a7 7 0 0 1 4 6.5"/></svg>',share:D+'<path d="M12 3v13M7 8l5-5 5 5"/><path d="M5 12v8h14v-8"/></svg>',note:D+'<path d="M4 4h16v12l-4 4H4z"/><path d="M16 20v-4h4"/><path d="M8 9h8M8 13h5"/></svg>',flask:D+'<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/></svg>',cam:D+'<path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/></svg>',dice:D+'<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/></svg>',mic:D+'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>'},cl='<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';function un(cost){
  const symbols=(cost||"").match(/\{[^}]+\}/g)||[];
  return '<span class="mana" role="img" aria-label="'+o(cost)+'">'+symbols.map(symbol=>{
    const code=symbol.slice(1,-1).replaceAll("/","");
    const id="mana-pip-"+code;
    return document.getElementById(id)
      ?'<svg aria-hidden="true" width="16" height="16"><use href="#'+o(id)+'"></use></svg>'
      :'<i class="ms">'+o(code)+'</i>';
  }).join("")+'</span>';
}var $n="ec5";
// Heavy, generated suggestion lists can exceed Web Storage on a busy library.
// Pack them losslessly only when required, retaining the engine summary and all
// user-authored state in the original, backward-readable library key.
const packedRecommendationEngines=new WeakMap();
const recommendationArchiveKey="recommendationArchiveLz1";
function readRecommendationArchives(library){
  const codec=globalThis.LZString;
  if(!codec)return library;
  for(const deck of Object.values(library.decks||{})){
    for(const run of Array.isArray(deck?.runs)?deck.runs:[]){
      const engine=run?.engine;
      const archive=engine?.[recommendationArchiveKey];
      if(typeof archive!=="string")continue;
      try{
        const [fits,swaps]=JSON.parse(codec.decompressFromUTF16(archive));
        if(!Array.isArray(fits)||!Array.isArray(swaps))continue;
        engine.synergyFits=fits;
        engine.synergyCandidates=swaps;
        delete engine[recommendationArchiveKey];
        packedRecommendationEngines.set(engine,{fits,swaps,archive});
      }catch(error){
        // Do not let a damaged derived cache hide the deck or its saved score.
      }
    }
  }
  return library;
}
function librarySnapshot(pack,library=h){
  const codec=globalThis.LZString;
  return JSON.stringify(library,function(key,value){
    if(key!=="engine"||this.manual!==true||!value||
       !Array.isArray(value.synergyFits)||!Array.isArray(value.synergyCandidates))return value;
    const {synergyFits:fits,synergyCandidates:swaps,...summary}=value;
    let cached=packedRecommendationEngines.get(value);
    if(cached?.fits!==fits||cached?.swaps!==swaps){
      if(!pack||!codec)return value;
      const raw=JSON.stringify([fits,swaps]);
      const archive=codec.compressToUTF16(raw);
      if(JSON.stringify(archive).length+64>=raw.length)return value;
      cached={fits,swaps,archive};
      packedRecommendationEngines.set(value,cached);
    }
    return {...summary,[recommendationArchiveKey]:cached.archive};
  });
}
let lastSavedLibrary;
function dl(){
  const readInitialLibrary=window.EC5ReadInitialLibrary;
  delete window.EC5ReadInitialLibrary;
  let current;
  try{
    current=localStorage.getItem($n);
    const library=(readInitialLibrary ? readInitialLibrary(current) : JSON.parse(current))||{};
    if(current!==null&&!current.trimStart().startsWith("{")){
      recordDiagnostic("storage.startup-invalid-snapshot");
      return {};
    }
    lastSavedLibrary=current;
    return readRecommendationArchives(library);
  }catch(error){
    recordDiagnostic(current===undefined?"storage.startup-read-unavailable":"storage.startup-invalid-snapshot");
    return {};
  }
}
var h=dl(),at={save:localQaHost&&Cs("fault")==="save",suggest:localQaHost&&Cs("fault")==="suggest"};// Quick analysis is derived from the deck. Keep it out of the saved library.
delete h.cache;
const quickAnalysisCache = new Map();

function deckSaveError(name,message){
  return Object.assign(new Error(message),{name});
}
function readLibraryForSave(){
  try{return localStorage.getItem($n)}
  catch(error){throw deckSaveError("LibraryReadError","Couldn’t read saved decks.")}
}
function writeLibrarySnapshot(snapshot, options={}){
  const expected=Object.hasOwn(options,"expected")?options.expected:lastSavedLibrary;
  if(lastSavedLibrary===undefined)throw deckSaveError("LibraryReadError","Couldn’t read saved decks.");
  if(readLibraryForSave()!==expected)throw deckSaveError("LibraryConflictError","Saved decks changed before this write.");
  localStorage.setItem($n,snapshot);
  lastSavedLibrary=snapshot;
}
// This merge is only used for an explicit Decklist save. Arrays and unknown
// records are atomic; never apply last-writer-wins to deck or profile data.
function deckSaveRecord(value){
  return value!==null&&typeof value==="object"&&!Array.isArray(value);
}
function deckSaveValue(record,key){
  return record&&Object.hasOwn(record,key)?record[key]:undefined;
}
function deckSaveEqual(a,b){return a===b||JSON.stringify(a)===JSON.stringify(b)}
function deckSaveKeys(...records){return new Set(records.flatMap(record=>Object.keys(record||{})))}
function mergeDeckSaveLibrary(base,local,latest,path=[]){
  if(deckSaveEqual(base,latest)||deckSaveEqual(local,latest))return local;
  if(deckSaveEqual(base,local))return latest;
  const [area,,field]=path;
  if(area==="decks"&&path.length===3&&field==="opened"&&
     typeof local==="number"&&typeof latest==="number")return Math.max(local,latest);
  const canMerge=path.length===0||path.length===1&&["decks","cardDB"].includes(area)||
    path.length===2&&area==="decks"||path.length===3&&area==="decks"&&["cards","pr","newAt"].includes(field);
  if(!canMerge||!deckSaveRecord(local)||!deckSaveRecord(latest)||
     (!deckSaveRecord(base)&&(base!==undefined||path.length===2&&area==="decks"))){
    throw deckSaveError("DeckEditConflict","Saved changes overlap. Your edit is still here.");
  }
  return Object.fromEntries([...deckSaveKeys(base,local,latest)].flatMap(key=>{
    const value=mergeDeckSaveLibrary(deckSaveValue(base,key),deckSaveValue(local,key),deckSaveValue(latest,key),[...path,key]);
    return value===undefined?[]:[[key,value]];
  }));
}
function parseDeckSaveLibrary(raw){
  if(raw===null)return {};
  let value;
  try{value=JSON.parse(raw)}catch(error){}
  if(!deckSaveRecord(value)||!deckSaveRecord(value.decks)){
    throw deckSaveError("LibraryReadError","Couldn’t read saved decks.");
  }
  delete value.cache; // derived, never overwrite or reintroduce it
  return readRecommendationArchives(value);
}
function rebaseDeckListDraft(draft,deck){
  if(!deck||!deckSaveRecord(deck.cards)||!deckSaveRecord(deck.pr)||!deckSaveEqual(draft.baseCmd,deck.cmd)){
    throw deckSaveError("DeckEditConflict","The saved deck or commander changed. Your edit is still here.");
  }
  const entries=new Map(Object.entries(deck.cards));
  const prints=new Map(Object.entries(deck.pr));
  for(const slug of deckSaveKeys(draft.base,draft.qty,draft.pr)){
    const was=deckSaveValue(draft.base,slug)||0, wanted=deckSaveValue(draft.qty,slug)||0;
    const now=entries.get(slug)||0, newPrint=deckSaveValue(draft.pr,slug);
    const beforePrint=deckSaveValue(draft.basePr,slug), savedPrint=prints.get(slug);
    const qtyEdit=wanted!==was, printEdit=newPrint!==undefined&&!deckSaveEqual(beforePrint,newPrint);
    if(!qtyEdit&&!printEdit)continue;
    if(qtyEdit&&now!==was&&now!==wanted||
       printEdit&&!deckSaveEqual(beforePrint,savedPrint)&&!deckSaveEqual(newPrint,savedPrint)||
       printEdit&&was>0&&!now||
       qtyEdit&&!wanted&&!deckSaveEqual(beforePrint,savedPrint)){
      throw deckSaveError("DeckEditConflict","The same card changed in the saved deck. Your edit is still here.");
    }
    if(qtyEdit){if(wanted>0)entries.set(slug,wanted);else entries.delete(slug)}
    if(printEdit)prints.set(slug,newPrint);
  }
  return {cards:Object.fromEntries(entries),pr:Object.fromEntries(prints)};
}
function xs(options){
  try{persistLibrary(options)}
  catch(error){
    const reason=error?.name==="LibraryReadError"?"read-unavailable":
      ["LibraryConflictError","DeckEditConflict"].includes(error?.name)?"changed-in-another-tab":
      error?.name==="QuotaExceededError"?"quota-exhausted":
      error?.name==="SecurityError"?"access-denied":"write-failed";
    recordDiagnostic("storage."+reason);
    throw error;
  }
}
function persistLibrary(options) {
  if (at.save && at.armed) throw new Error("Injected save failure");
  const snapshot = librarySnapshot(false,options?.library);
  try {
    writeLibrarySnapshot(snapshot,options);
  } catch (error) {
    if (error.name !== "QuotaExceededError") throw error;
    // Only reclaim data that can be fetched or rebuilt. The old library stays
    // in place until its replacement has been written successfully.
    for (const key of ["ec5tok", "evercraft.recommendation-art.v1", "evercraft.launch-tiles.v1",
      "ec5-game-changers-v1", "ec5-official-products-v1", "ec5-home-releases-v1"]) {
      localStorage.removeItem(key);
    }
    try {
      writeLibrarySnapshot(snapshot,options);
    } catch (retryError) {
      if (retryError.name !== "QuotaExceededError" || !globalThis.LZString) throw retryError;
      writeLibrarySnapshot(librarySnapshot(true,options?.library),options);
    }
  }
}
function P(options){try{return xs(options),!0}catch(e){return!1}}h.decks=h.decks||{},h.pins=h.pins||[],h.cardDB=h.cardDB||{},h.prefs=h.prefs||{noInfinite:!0,target:4,budget:null},h.profile=h.profile||{},h.feed=h.feed||{alerts:{},tests:{}},h.prefs.target=h.prefs.target||4,h.shares=h.shares||{},h.social=h.social||{};var X=function(){return Date.now()};function ul(){var e=X();h.decks.gandalf||(h.decks.gandalf={id:"gandalf",name:"Gandalf: Kingmaking and Betrayal",kind:"sample",cmd:["gandalf-the-white"],cards:JSON.parse(JSON.stringify(N.sample)),pr:{},cover:null,runs:[],plan:null,status:"complete",newAt:{},opened:e-36e5,created:e-864e6,edited:e-36e5,notes:[],tests:[],target:4,tag:"Tokens, lifegain, light stax"}),h.decks.mdfc||(h.decks.mdfc={id:"mdfc",name:"Gandalf: MDFC Land Test",kind:"test",cmd:["gandalf-the-white"],cards:JSON.parse(JSON.stringify(N.mdfcTest.cards)),pr:{},cover:null,runs:[],plan:null,status:"complete",newAt:{},opened:e-2592e5,created:e-2592e5,edited:e-2592e5,notes:[],tests:[],target:4,tag:"Test list: 36 lands + 2 land-face MDFCs"}),Ts("kaalia",{name:"Kaalia, Destroyer of Worlds: Extinction Event",cmdName:"Kaalia of the Vast",mc:"{R}{W}{B}",ci:["W","B","R"],art:"img/kaalia-of-the-vast-art.webp",artist:(N.other["Kaalia of the Vast"]||{}).artist,col:N.colors["kaalia-of-the-vast"],tag:"Angels, Demons and Dragons",opened:e-72e6,created:e-1e9}),Ts("gisa",{name:"Ghoulcaller Gisa: The Endless Horde",cmdName:"Ghoulcaller Gisa",mc:"{B}",ci:["B"],art:"img/ghoulcaller-gisa-art.webp",artist:(N.other["Ghoulcaller Gisa"]||{}).artist,col:N.colors["ghoulcaller-gisa"],tag:"Zombie tokens and sacrifice",opened:e-792e5,created:e-11e8})}function Ts(e,t){var n=N.lists&&N.lists[e],a=h.decks[e];if(n?.cards&&(!a||a.kind==="showcase")){(h.decks[e]={id:e,name:t.name,kind:"sample",cmd:(n.cmd||[]).slice(),cmdName:t.cmdName,mc:t.mc,ci:t.ci,cards:JSON.parse(JSON.stringify(n.cards)),pr:a&&a.pr||{},cover:null,runs:[],plan:null,status:"complete",newAt:{},opened:a&&a.opened||t.opened,created:a&&a.created||t.created,edited:X(),notes:a&&a.notes||[],tests:a&&a.tests||[],target:4,tag:t.tag,art:t.art,artist:t.artist,col:t.col,protect:e==="kaalia"?["Windcrag Siege"]:a&&a.protect||[]})}}function fl(){var e=h.decks&&h.decks.kaalia;if(!(!e||e.kind==="showcase")){var t=e.protect||[];t.indexOf("Windcrag Siege")<0&&(e.protect=t.concat(["Windcrag Siege"]))}}ul(),fl();function ee(e){return N.cards[e]||h.cardDB[e]||te[e]||null}function qt(e,registry=h.cardDB){if(!(!e||N.cards[e.s])){var t={};["s","sid","lang","n","tl","mc","mv","usd","set","setName","cn","artist","gc","uri","oid","any","fin","remote","remoteBack","ci","legal","sec","mdfcLand","ot","faces","kw","layout","produced","tcg","tcgE","pt","released","preview"].forEach(function(n){e[n]!==void 0&&(t[n]=e[n])}),registry[e.s]=t}}var te={},E=null,Kn="gandalf-the-white",Ha="",rt=[],F={},Ua={},b={id:null,qty:{},base:{},basePr:{},baseCmd:[],hist:[],pr:{},preview:null,closed:{},scroll:{},q:""},fn=["Commander","Planeswalker","Creature","Sorcery","Instant","Artifact","Enchantment","Battle","Land"];function Ms(e,deck=E){if(deck&&deck.cmd.indexOf(e.s)>-1)return"Commander";if(N.cards[e.s]&&N.cards[e.s].sec&&deck&&(deck.kind==="sample"||deck.kind==="test"))return N.cards[e.s].sec;for(var t=String(e.tl||"").split("//")[0],n=1;n<fn.length;n++)if(new RegExp(fn[n]).test(t))return fn[n];return"Enchantment"}function vt(e,t){var n=h.decks[e];if(!n||n.kind==="showcase")return!1;if(b.id===e&&!t)return!0;b.id&&Dt()&&(Ua[b.id]={qty:b.qty,base:b.base,basePr:b.basePr,baseCmd:b.baseCmd,hist:b.hist,pr:b.pr}),E=n,Kn=n.cmd[0],Ha=n.name,rt=[],F={};var a=Ua[e];delete Ua[e],b.id=e,b.base=a?.base||{},b.basePr=a?.basePr||Object.assign({},n.pr),b.baseCmd=a?.baseCmd||n.cmd.slice(),b.preview=null,b.closed={},b.q="";if(!a)for(var r in n.cards)b.base[r]=n.cards[r];if(a)b.qty=a.qty,b.hist=a.hist,b.pr=a.pr;else{b.qty={};for(var s in b.base)b.qty[s]=b.base[s];b.hist=[],b.pr={}}Object.keys(b.qty).concat(Object.keys(b.base)).forEach(function(l){if(!F[l]){var c=ee(l);c&&(c=Object.assign({},c),c.sec=Ms(c),F[l]=c,rt.push(c))}});return rt.sort(decklistCardOrder),!0}function Ga(e){if(!F[e.s]){var t=Object.assign({},e);t.sec=Ms(t),F[e.s]=t,rt.push(t),qt(e)}return F[e.s]}function ke(){var e=0;for(var t in b.qty)e+=b.qty[t];return e}function Dt(){var e=0,t={};for(var n in b.qty)t[n]=1;for(var a in b.base)t[a]=1;for(var r in t)(b.qty[r]||0)!==(b.base[r]||0)&&e++;return e+Object.keys(b.pr).length}function pl(e){return/Basic/.test(String(e.tl).split("//")[0])&&/Land/.test(e.tl)||e.any}function jt(e){return rt.filter(function(t){return t.sec===e&&((b.qty[t.s]||0)>0||(b.base[t.s]||0)>0)})}function Pt(){var e=[];return fn.forEach(function(t){jt(t).forEach(function(n){e.push(n)})}),e}function ge(e){return b.pr[e.s]||E&&E.pr[e.s]||null}function pn(e){return quoteUSD(deckPriceQuote(e))}function Ls(e){return e.reduce(function(t,n){return t+(pn(n)||0)*(b.qty[n.s]||0)},0)}function Wa(e){return e.reduce(function(t,n){return t+(b.qty[n.s]||0)},0)}function ml(){return Ls(Pt())}function Zu(e){return!!N.cards[e.s]&&!N.cards[e.s].remote}function We(e,t,n){return e?(t=t||"normal",n=n||"front","https://cards.scryfall.io/"+t+"/"+n+"/"+e.charAt(0)+"/"+e.charAt(1)+"/"+e+".jpg"):""}function mn(e,t){return We(e,t)}function Te(e,t,deck,selected){var n=selected!==undefined?selected:deck===null?null:deck&&deck!==E?deck.pr?.[e.s]:ge(e);if(n&&(t?n.large:n.normal))return t?n.large:n.normal;if(exactArtworkPrinting(n?.id))return We(n.id,t?"large":"normal");if(e.remote){var a=t&&e.remote.large||e.remote.normal;if(a&&a.indexOf("api.scryfall.com")>-1&&e.sid)return We(e.sid,t?"large":"normal");if(a)return a}return e.sid?We(e.sid,t?"large":"normal"):"img/"+e.s+(t?"-lg":"")+".webp"}function As(e,t){var n=E&&E.pr[e.s];return n&&(t?n.large:n.normal)?t?n.large:n.normal:Te(e,t)}function Is(e){return/^img\/[^\/]+\.webp$/.test(e)&&!/-(lg|art)\.webp$/.test(e)&&!/-back/.test(e)?e.replace("img/","img/t/"):e}var Ya=0;
function bundledUpgradeArtwork(card,deck){
  var printing=deck&&deck!==E?deck.pr?.[card.s]:ge(card);
  var art=window.EC_UPGRADE_ART?.[card.s];
  if(!art||printing)return null;
  if(card.remote?.normal||card.sid){
    var current=card.remote?.normal||We(card.sid);
    if(current.split("?")[0]!==art.normal.split("?")[0])return null;
  }
  return art;
}
function upgradeImage(card,deck){
  var printing=deck&&deck!==E?deck.pr?.[card.s]:ge(card);
  if(printing?.large||printing?.normal)return printing.large||printing.normal;
  if(exactArtworkPrinting(printing?.id))return We(printing.id,"large");
  const known=bundledUpgradeArtwork(card,deck)?.large;
  if(known)return known;
  if(card.remote?.normal||card.remote?.large||card.sid||N.cards[card.s])return Te(card,true,deck);
  const resolved=te[card.s];
  return resolved&&(resolved.remote?.normal||resolved.sid)?Te(resolved,true,deck):
    recommendationArt.get(card.s)?.large||null;
}
function decklistCardOrder(a,b){
  const x=N.order.indexOf(a.s),y=N.order.indexOf(b.s);
  return x>-1&&y>-1?x-y:x>-1?-1:y>-1?1:a.n<b.n?-1:1;
}
function deckTilePrinting(card,deck){return deck&&deck!==E?(Ua[deck.id]?.pr?.[card.s]||deck.pr?.[card.s]||null):ge(card);}
function deckTileSource(card,url,selected){
  const id=exactArtworkPrinting(selected?.id)?selected.id:(!selected&&exactArtworkPrinting(card.sid)?card.sid:null);
  return {id,url:id?recoveredPrintingArt.get(artworkRecoveryKey(url,id,"normal"))||url:url};
}
function responsiveCardTile(card,url){return url==="img/"+card.s+".webp";}
function be(card,options){
  options=options||{};
  var art=options.upgrade?bundledUpgradeArtwork(card):null;
  var url=options.source||(options.upgrade?upgradeImage(card):options.saved?As(card,options.lg):Te(card,options.lg));
  const deckTile=options.deckTile?deckTileSource(card,url,deckTilePrinting(card,E)):null;
  const deckPrinting=deckTile?.id;
  if(deckTile)url=deckTile.url;
  const upgradePrinting=options.upgrade?upgradeArtworkPrinting(card,url):null;
  if(upgradePrinting)url=recoveredPrintingArt.get(artworkRecoveryKey(url,upgradePrinting,"large"))||url;
  var responsive=!options.upgrade&&options.thumb&&!options.lg&&responsiveCardTile(card,url);
  var firstDeckRow=options.deckTile&&Ya++<9;
  var eager=options.eager||options.pri||firstDeckRow||Ps(url)||responsive&&Ps(Is(url));
  return '<img class="cardimg"'+(url?' src="'+o(url)+'"':"")+
    (responsive?' srcset="'+o(Is(url))+' 244w, '+o(url)+' 488w" sizes="(max-width:600px) 33vw, 240px"':"")+
    ' alt="'+(options.decorative?"":o(card.n))+'" width="488" height="680" loading="'+(eager?"eager":"lazy")+'"'+
    (options.pri||firstDeckRow&&Ya<=3?' fetchpriority="high"':"")+
    ' decoding="'+(art||Ps(url)?"sync":"async")+'" data-im="1"'+(options.upgrade?' data-upgrade-card="'+o(card.s)+'"':"")+
    (art?' data-print-art="'+o(art.large)+'"':"")+(card.sid?' data-sid="'+o(card.sid)+'"':"")+
    (deckPrinting?' data-import-printing="'+o(deckPrinting)+'"':"")+
    (upgradePrinting?' data-upgrade-printing="'+o(upgradePrinting)+'"':"")+">";
}
function deckCommanderImage(deck){
  const card=ee(deck.cmd?.[0]);
  if(!card)return "";
  const printing=deck.pr?.[card.s],id=printing?.id;
  if(exactArtworkPrinting(id)){
    const normal=printing.normal;
    const local=(N.cmdPrints||{})[id]?.normal;
    return normal&&(normal===local||normal.startsWith("https://cards.scryfall.io/")&&normal.includes("/front/")&&normal.includes("/"+id+"."))?
      normal:We(id,"normal");
  }
  return printing?.normal||card.remote?.normal||(card.sid?We(card.sid):"img/"+card.s+".webp");
}
function warmDeckArt(deck,count){
  if(!deck||navigator.connection?.saveData)return;
  const draft=Ua[deck.id]?.qty, saved=deck.cards||{};
  const cards=deck===E?Pt():[...new Set([...Object.keys(draft||{}),...Object.keys(saved)])]
    .filter(slug=>draft?.[slug]>0||saved[slug]>0).map(ee).filter(Boolean)
    .sort(decklistCardOrder)
    .map(card=>({card,section:fn.indexOf(Ms(card,deck))}))
    .sort((a,b)=>a.section-b.section).map(entry=>entry.card);
  const useThumb=(innerWidth<=600?innerWidth*.33:240)*(devicePixelRatio||1)<=244;
  const urls=cards.slice(0,count).map(card=>{
    const selected=deckTilePrinting(card,deck);
    const url=deckTileSource(card,Te(card,false,deck,selected),selected).url;
    return useThumb&&responsiveCardTile(card,url)?Is(url):url;
  });
  Zn([...new Set(urls)]);
  if(deck===E)Zn([...new Set(cards.slice(0,9).map(card=>Te(card,true,deck)))]);
}
var Ne={nonfoil:"Non-foil",foil:"Foil",etched:"Etched"};function Va(e){var t=ge(e);return t?t.set_name+" \xB7 #"+t.cn+(t.finish!=="nonfoil"?" \xB7 "+Ne[t.finish]:""):(e.setName||e.set)+" \xB7 #"+e.cn+(e.fin&&e.fin[0]&&e.fin[0]!=="nonfoil"?" \xB7 "+Ne[e.fin[0]]:"")}function hn(e){var t=ge(e);return t?t.finish:e.fin&&e.fin[0]||"nonfoil"}function hl(e,t){
  const printing=t||ge(e);
  const card=printing||e;
  const finish=printing?printing.finish:hn(e);
  const productId=finish==="etched"?card.tcgE:card.tcg;
  const product=/^[1-9][0-9]*$/.test(String(productId))?String(productId):"";
  const fallback=finish==="etched"?"":publicHttpsUrl(card.purchase,retailerHosts);
  if(!product&&!fallback)return null;
  const fin=finish==="foil"||finish==="etched"?"Foil":"Normal";
  const url=new URL(product?"https://www.tcgplayer.com/product/"+product:fallback);
  if(!url.searchParams.has("Printing")){
    url.searchParams.set("Language","English");
    url.searchParams.set("Printing",fin);
  }
  return{url:url.href,id:product,label:(card.set||"").toUpperCase()+" #"+card.cn,fin};
}
function $a(card,printing,id){
  const exact=hl(card,printing);
  if(!exact&&id!=="vtcg")return id?'<span id="'+id+'" hidden></span>':"";
  const finish=(printing?.finish||hn(card))==="nonfoil"?"Normal":"Foil";
  const name=card.n.split(" // ")[0];
  const url=exact?.url||"https://www.tcgplayer.com/search/magic/product?"+new URLSearchParams({
    productName:name,view:"grid",Printing:finish
  });
  const label=exact?"View this printing on TCGplayer":"Search TCGplayer for "+name;
  return '<a class="tcgi" '+(id?'id="'+id+'" ':"")+'href="'+o(url)+'" target="_blank" rel="noopener noreferrer" data-tcg="'+o(exact?.id||"")+'" title="'+o(label)+'" aria-label="'+o(label)+'">'+m.tcg+"</a>";
}
function vl(e,t,n,a,r,s){return'<div class="prc"><span class="prc-r">'+$a(e,t,r)+(n===false?Ss(null,!1,a):livePriceMarkup(e,t||ge(e),null,{tag:"b",id:a,split:a==="vprice"}))+"</span>"+(s?"<small>"+s+"</small>":"")+"</div>"}function Rt(e){if(e=e||E,!e)return{art:"",artist:"",col:ye};if(e.kind==="showcase")return{art:e.art,artist:e.artist,col:e.col};var t=e.cover;if(t)return{art:t.art,artist:t.artist,col:t.col,cover:!0,label:t.n};var n=e.cmd[0],a=e.pr[n];if(a){var r=(N.cmdPrints||{})[a.id];return{art:a.art||r&&r.art,artist:a.artist,col:r&&r.col||a.col||e.col||N.colors[n]||ye}}if(n==="gandalf-the-white")return{art:"img/gandalf-the-white-art.webp",artist:N.gcArtist,col:N.colors[n]||e.col||ye};if(n==="kaalia-of-the-vast")return{art:e.art||"img/kaalia-of-the-vast-art.webp",artist:e.artist||(N.other["Kaalia of the Vast"]||{}).artist,col:e.col||N.colors[n]||ye};if(n==="ghoulcaller-gisa")return{art:e.art||"img/ghoulcaller-gisa-art.webp",artist:e.artist||(N.other["Ghoulcaller Gisa"]||{}).artist,col:e.col||N.colors[n]||ye};if(e.art)return{art:e.art,artist:e.artist,col:e.col||N.colors[n]||ye};var s=ee(n);return{art:s&&s.remote?s.remote.art:"",artist:s?s.artist:"",col:e.col||N.colors[n]||ye}}function Ka(){var e=Rt(E);return{art:e.art,artist:e.artist,col:e.col||ye,cover:e.cover,label:e.label}}function qs(e){var t=Rt(e);return(!t.col||t.col===ye)&&t.art&&!e._colReq&&e.kind!=="showcase"&&(e._colReq=1,Ds(deckTileImage(t.art,true,e.cmd?.[0])).then(function(n){if(h.decks[e.id]!==e||Rt(e).art!==t.art){delete e._colReq;return}e.col=n;P();var tile=document.getElementById("dt-"+e.id);if(tile)tile.style.cssText=Ja({col:n});var dot=M.base==="home"&&e.id===Mn()&&document.querySelector(".resume-l i");if(dot)dot.style.background=n})),t.col||ye}function gl(e){return[1,3,5].map(function(t){return parseInt(e.substr(t,2),16)}).join(",")}function bl(e){return"#"+[1,3,5].map(function(t){var n=parseInt(e.substr(t,2),16);return n=Math.round(n+(255-n)*.5),("0"+n.toString(16)).slice(-2)}).join("")}function Ja(e){return"--deck:"+e.col+";--deck-rgb:"+gl(e.col)+";--deck-ink:"+bl(e.col)}function Jn(e,t,n,a){e=Math.max(0,Math.min(100,Number(e)||0));var r=t/2,s=(t-n)/2,i=n,l='<svg class="ring-svg" width="'+t+'" height="'+t+'" viewBox="0 0 '+t+" "+t+'" aria-hidden="true"><circle cx="'+r+'" cy="'+r+'" r="'+s+'" fill="none" stroke="#333d47" stroke-width="'+i+'"/>';function c(oe){return[parseInt(oe.slice(1,3),16),parseInt(oe.slice(3,5),16),parseInt(oe.slice(5,7),16)]}function u(oe,Be,It){return It=Math.max(0,Math.min(1,It)),"rgb("+oe.map(function(_a,Wn){return Math.round(_a+(Be[Wn]-_a)*It)}).join(",")+")"}var d=c("#B81A79"),f=c("#F452A2"),p=c("#FF9BC7");function y(oe){return oe<=.58?u(d,f,oe/.58):u(f,p,(oe-.58)/.42)}function v(oe){var Be=oe*2*Math.PI;return[r+s*Math.sin(Be),r-s*Math.cos(Be)]}var g="";if(e>0)for(var w=Math.max(8,Math.round(e*.72)),k=.55/w*(e/100),C=0;C<w;C++){var x=C/w,T=(C+1)/w,z=Math.max(0,x*e/100-(C>0?k:0)),J=Math.min(e/100,T*e/100+(C<w-1?k:0)),fe=v(z),pe=v(J),Pe=J-z>.5?1:0,ht=C===0||C===w-1?"round":"butt";g+='<path d="M '+fe[0].toFixed(3)+" "+fe[1].toFixed(3)+" A "+s+" "+s+" 0 "+Pe+" 1 "+pe[0].toFixed(3)+" "+pe[1].toFixed(3)+'" fill="none" stroke="'+y((x+T)/2)+'" stroke-width="'+i+'" stroke-linecap="'+ht+'"/>'}return'<span class="ring'+(e<=0?" empty":"")+'" style="--sz:'+t+"px;--sw:"+i+"px;width:"+t+"px;height:"+t+'px" aria-hidden="true">'+l+g+"</svg></span>"}function yl(e,t,n){e/=255,t/=255,n/=255;var a=Math.max(e,t,n),r=Math.min(e,t,n),s=(a+r)/2,i=0,l=0;if(a!==r){var c=a-r;l=s>.5?c/(2-a-r):c/(a+r),i=a===e?(t-n)/c+(t<n?6:0):a===t?(n-e)/c+2:(e-t)/c+4,i/=6}return[i,s,l]}function kl(e,t,n){function a(i,l,c){return c<0&&(c+=1),c>1&&(c-=1),c<1/6?i+(l-i)*6*c:c<.5?l:c<2/3?i+(l-i)*(2/3-c)*6:i}var r=t<.5?t*(1+n):t+n-t*n,s=2*t-r;return"#"+[a(s,r,e+1/3),a(s,r,e),a(s,r,e-1/3)].map(function(i){return("0"+Math.round(i*255).toString(16)).slice(-2)}).join("").toUpperCase()}function Ds(e){return new Promise(function(t){var n=new Image;n.crossOrigin="anonymous",n.onload=function(){try{var a=60,r=44,s=document.createElement("canvas");s.width=a,s.height=r;var i=s.getContext("2d");i.drawImage(n,0,0,a,r);for(var l=i.getImageData(0,0,a,r).data,c={},u=0;u<l.length;u+=4){var d=(l[u]>>5)+"-"+(l[u+1]>>5)+"-"+(l[u+2]>>5),f=c[d]||(c[d]=[0,0,0,0]);f[0]+=l[u],f[1]+=l[u+1],f[2]+=l[u+2],f[3]++}var p=null,y=a*r;for(var v in c){var g=c[v];if(!(g[3]/y<.02)){var w=yl(g[0]/g[3],g[1]/g[3],g[2]/g[3]),k=Math.sqrt(g[3]/y)*w[2]*w[2]*(w[1]>.15&&w[1]<.85?1:.2);(!p||k>p[0])&&(p=[k,w])}}t(p?kl(p[1][0],.62,Math.min(Math.max(p[1][2],.45),.72)):ye)}catch(C){t(ye)}},n.onerror=function(){t(ye)},n.src=e})}function Xn(e){[].forEach.call((e||document).querySelectorAll(".fit[data-fit]"),function(t){t.style.fontSize="";for(var n=+t.dataset.fit,a=parseFloat(getComputedStyle(t).fontSize),r=0;t.getBoundingClientRect().width>n&&a>9&&r++<40;)a-=.5,t.style.fontSize=a+"px"})}document.fonts&&document.fonts.ready&&document.fonts.ready.then(function(){Xn()});var I={},st={},Me={},Ye={},Xa=[],vn=0,js=4,gn=null;var readyArtwork=new Map();
const recoveredPrintingArt=new Map(),printingArtRecovery=new Map();
function exactArtworkPrinting(id){
  return /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id||"");
}
function upgradeArtworkPrinting(card,url){
  const selected=ge(card)?.id;
  if(exactArtworkPrinting(selected))return selected;
  const urlId=String(url||"").match(/^https:\/\/cards\.scryfall\.io\/[^?]*\/([a-f0-9-]{36})\.(?:jpg|png)(?:\?|$)/i)?.[1];
  const id=urlId||card.sid||te[card.s]?.sid||recommendationArt.get(card.s)?.sid;
  return exactArtworkPrinting(id)?id:null;
}
function artworkRecoveryKey(url,id,quality){return (url||"")+"|"+id+"|"+quality;}
function recoverPrintingArtwork(url,id,quality="normal"){
  if(!exactArtworkPrinting(id))return Promise.resolve(null);
  const key=artworkRecoveryKey(url,id,quality);
  if(printingArtRecovery.has(key))return printingArtRecovery.get(key);
  // Retry the identical printing. Upgrades prefers the full-size image.
  const primary=We(id,quality);
  const alternate=We(id,quality==="large"?"normal":"large");
  const candidates=[primary,primary+"?ec-art-retry=1",alternate].filter(next=>next!==url);
  const operation=(async()=>{
    for(const next of candidates){
      try{
        await bn(next,true);
        recoveredPrintingArt.set(key,next);
        if(recoveredPrintingArt.size>200)recoveredPrintingArt.delete(recoveredPrintingArt.keys().next().value);
        return next;
      }catch(error){}
    }
    return null;
  })().finally(()=>printingArtRecovery.delete(key));
  printingArtRecovery.set(key,operation);
  return operation;
}
function preloadImportedDeckArt(deck){
  if(navigator.connection?.saveData)return Promise.resolve();
  const order=new Map(N.order.map((slug,index)=>[slug,index]));
  const commanders=new Set(deck.cmd);
  function section(card){
    return commanders.has(card.s)?0:(fn.indexOf(Lc(card.tl))+1||fn.length);
  }
  const cards=[...new Set([...deck.cmd,...Object.keys(deck.cards)])].map(ee).filter(Boolean)
    .sort((a,b)=>section(a)-section(b)||(order.get(a.s)??Infinity)-(order.get(b.s)??Infinity)||a.n.localeCompare(b.n));
  const narrow=(innerWidth<=600?innerWidth*.33:240)*(devicePixelRatio||1)<=244;
  function image(card){
    const url=Te(card,false,deck);
    return narrow?Is(url):url;
  }
  const visible=cards.slice(0,9).map(card=>{
    const current=image(card);
    return bn(current,true).catch(()=>recoverPrintingArtwork(current,deck.pr?.[card.s]?.id||card.sid));
  });
  // The rest can warm progressively without delaying the import or saturating the connection.
  Zn([...new Set(cards.slice(9).map(image))]);
  return new Promise(resolve=>{
    const deadline=setTimeout(resolve,900);
    Promise.allSettled(visible).then(()=>{clearTimeout(deadline);resolve()});
  });
}
function Ps(url){return readyArtwork.has(url)}
function bn(url,urgent){
  if(!url)return Promise.reject(new Error("Missing artwork URL"));
  var ready=readyArtwork.get(url);
  if(ready){
    readyArtwork.delete(url);
    readyArtwork.set(url,ready);
    return Promise.resolve(ready);
  }
  var job=Ye[url];
  if(job){
    if(urgent&&!job.urgent){
      job.urgent=true;
      if(job.image)job.image.fetchPriority="high";
      Rs();
    }
    return job.promise;
  }
  job={urgent:!!urgent,image:null};
  job.promise=new Promise(function(resolve,reject){
    job.start=function(){
      vn++;
      var image=new Image;
      job.image=image;
      image.decoding="async";
      image.fetchPriority=job.urgent?"high":"low";
      var timer=setTimeout(function(){finish(false,true);image.removeAttribute("src")},12000);
      function finish(ok,timedOut){
        if(Ye[url]!==job)return;
        clearTimeout(timer);
        image.onload=image.onerror=null;
        delete Ye[url];
        vn--;
        if(ok){
          readyArtwork.set(url,image);
          if(readyArtwork.size>48)readyArtwork.delete(readyArtwork.keys().next().value);
          resolve(image);
        }else{
          const error=new Error("Artwork failed to load");
          if(timedOut)error.name="ArtworkTimeoutError";
          reject(error);
        }
        Rs();
      }
      image.onload=function(){
        if(!image.decode){finish(true);return}
        image.decode().then(function(){finish(true)},function(){finish(image.naturalWidth>0)});
      };
      image.onerror=function(){finish(false)};
      image.src=url;
    };
  });
  Ye[url]=job;
  Xa.push(job);
  Rs();
  return job.promise;
}
function Rs(){
  while(Xa.length&&vn<js+2){
    var urgent=Xa.findIndex(function(job){return job.urgent});
    if(urgent<0&&vn>=js)return;
    Xa.splice(urgent<0?0:urgent,1)[0].start();
  }
}
function Zn(e,t){(e||[]).forEach(function(n){n&&bn(n,t).catch(function(){})})}function Qn(e,t){if(e){var n=t||e.getAttribute("data-name")||"Card",a='<div class="ph-card img-fallback" role="img" aria-label="'+o(n)+', image unavailable"><span>'+o(n)+"</span><small>Image unavailable</small></div>",r=e.querySelector("img.cardimg, img");if(r){var s=document.createElement("div");s.innerHTML=a;
  const fallback=s.firstChild;
  if(r.dataset.upgradeCard)fallback.dataset.missingUpgradeArt=r.dataset.upgradeCard;
  if(exactArtworkPrinting(r.dataset.importPrinting)){
    fallback.dataset.retryDeckArtwork="1";
    fallback.deckArtworkRetry={image:r,id:r.dataset.importPrinting,url:r.currentSrc||r.getAttribute("src")||"",last:0};
  }
  r.replaceWith(fallback);
}else e.querySelector(".img-fallback")||e.insertAdjacentHTML("afterbegin",a)}}function wl(e){if(e){
  const printing=e.dataset.upgradePrinting||e.dataset.importPrinting;
  if(printing&&!e.dataset.importArtRecovered){
    if(e.dataset.importArtRecovering)return;
    e.dataset.importArtRecovering="1";
    e.setAttribute("aria-busy","true");
    const original=e.currentSrc||e.getAttribute("src")||"";
    // Keep the original tile mounted while the bounded loader tries the exact art.
    // Replacing it early makes a successful but slow retry unable to update it.
    recoverPrintingArtwork(original,printing,e.dataset.upgradePrinting?"large":"normal").then(url=>{
      if(!e.isConnected)return;
      delete e.dataset.importArtRecovering;
      e.removeAttribute("aria-busy");
      e.dataset.importArtRecovered="1";
      if(!url){Qn(e.parentElement,e.alt);return}
      e.removeAttribute("srcset");
      e.src=url;
    });
    return;
  }
  if(e.dataset.retried==="1"||e.dataset.importArtRecovered){Qn(e.parentElement,e.alt);return}e.dataset.retried="1";var t=e.getAttribute("data-sid");if(t&&e.src.indexOf("cards.scryfall.io")<0){e.src=We(t,"normal");return}Qn(e.parentElement,e.alt)}}
function refreshMissingDeckArtwork(){
  if(navigator.onLine===false||document.hidden||navigator.connection?.saveData)return;
  const now=Date.now(),height=window.visualViewport?.height||innerHeight;
  let queued=0;
  for(const fallback of document.querySelectorAll("#listmain [data-retry-deck-artwork]")){
    const state=fallback.deckArtworkRetry,rect=fallback.getBoundingClientRect();
    if(!state||state.pending||now-state.last<12000||rect.bottom<0||rect.top>height)continue;
    state.last=now;
    state.pending=true;
    recoverPrintingArtwork(state.url,state.id).then(url=>{
      if(!url||!fallback.isConnected||fallback.deckArtworkRetry!==state)return;
      const image=state.image;
      image.removeAttribute("srcset");
      image.dataset.importArtRecovered="1";
      image.src=url;
      fallback.replaceWith(image);
    }).finally(()=>{state.pending=false;});
    if(++queued>=9)break;
  }
}
window.addEventListener("online",refreshMissingDeckArtwork);
document.addEventListener("visibilitychange",refreshMissingDeckArtwork);
function Za(container,url,name){
  if(!container)return Promise.resolve();
  container.setAttribute("data-name",name||"");
  var request={};
  container.artworkRequest=request;
  var image=container.querySelector("img.cardimg, img");
  if(!url){
    Qn(container,name);
    return Promise.resolve();
  }
  if(image?.naturalWidth&&image.getAttribute("src")===url){
    image.alt=name||image.alt;
    return Promise.resolve();
  }
  return bn(url,true).then(function(){
    if(container.artworkRequest!==request||!container.isConnected)return;
    if(!image||!image.isConnected){
      image=document.createElement("img");
      image.className="cardimg";
      image.width=488;
      image.height=680;
      container.querySelector(".img-fallback")?.remove();
      container.prepend(image);
    }
    image.alt=name||image.alt;
    if(image.getAttribute("src")!==url)image.src=url;
  }).catch(function(){
    if(container.artworkRequest!==request||!container.isConnected)return;
    var sid=image?.dataset.sid;
    if(sid&&image.dataset.retried!=="1"&&url!==We(sid,"normal")){
      image.dataset.retried="1";
      return Za(container,We(sid,"normal"),name);
    }
    Qn(container,name);
  });
}
function Qa(e){e=e||document,bindCommanderCoverFraming(e),warmVisibleCardArt(e),[].forEach.call(e.querySelectorAll("img.cardimg, .duel img, .strip img, .cd-img img, .fr-th img"),function(t){t.dataset.imbound||(t.dataset.imbound="1",t.addEventListener("error",function(){wl(t)}))})}function warmUpgradeArt(swaps,deck,urgent){
  if(!swaps?.length||navigator.connection?.saveData)return;
  var cards=swaps.slice(0,5).flatMap(swap=>[swap.out,swap.inC]);
  Zn([...new Set(cards.map(card=>upgradeImage(card,deck)))],urgent);
  Zn(cards.map(card=>synergyArtSources(card,deck).find(url=>url.startsWith("data:"))));
  var needed=new Map(cards.filter(card=>!upgradeImage(card,deck)).map(card=>[card.s,card.n]));
  if(!needed.size)return;
  prepareSynergyCards([...needed.values()]).then(()=>{
    for(const [slug,name] of needed){
      const card=synergyCard(name);
      const url=upgradeImage(card,deck);
      if(!url)continue;
      bn(url,urgent).then(()=>{
        if(E!==deck||M.base!=="upgrades")return;
        document.querySelectorAll("img[data-upgrade-card]").forEach(image=>{
          if(image.dataset.upgradeCard===slug)image.src=url;
        });
        document.querySelectorAll("[data-missing-upgrade-art]").forEach(slot=>{
          if(slot.dataset.missingUpgradeArt!==slug)return;
          slot.insertAdjacentHTML("afterend",be(card,{upgrade:true,eager:true}));
          slot.remove();
        });
        Qa(Bt);
      }).catch(()=>{});
    }
  });
}
function featuredUpgradeSwaps(result,settings=Y){
  return upgradeSwapPage(result,settings,0).swaps;
}
function upgradeSwapPage(result,settings,page){
  let remaining=result?.valid?result.list.filter(swap=>matchesUpgradeFilters(swap,settings)):[];
  let swaps=[];
  for(let index=0;index<=page;index++){
    swaps=topUpgradeSwaps(remaining);
    if(!swaps.length)break;
    const shown=new Set(swaps.map(swap=>swap.inC.oid||swap.inC.s));
    remaining=remaining.filter(swap=>!shown.has(swap.inC.oid||swap.inC.s));
  }
  return {swaps,more:remaining.length>0};
}
const recommendationWarmupRuns=new WeakSet();
function warmDeckRecommendations(deck,urgent=false){
  if(!deck||navigator.connection?.saveData||Ht(deck)!=="current")return;
  const run=ue(deck);
  if(!run.recommendations&&run.engine?.recommendationCatalogCount&&!recommendationCardMap){
    if(M.base!=="analysis"||E!==deck||recommendationWarmupRuns.has(run))return;
    recommendationWarmupRuns.add(run);
    loadRecommendationCatalog().then(()=>{
      if(!recommendationCardMap||ue(deck)!==run||Ht(deck)!=="current")return;
      warmDeckRecommendations(deck,urgent);
    }).finally(()=>recommendationWarmupRuns.delete(run));
    return;
  }
  warmUpgradeArt(featuredUpgradeSwaps(Hl(deck)),deck,urgent);
  warmSynergyArt(deck);
}
function Cl(){var e=[].slice.call(document.querySelectorAll(".pair .duel figure img, .duel.sm figure img"));e.forEach(function(t,n){n<4?(t.loading="eager",t.setAttribute("fetchpriority","high"),bn(t.currentSrc||t.src,!0).catch(function(){})):n<12&&Zn([t.currentSrc||t.src])}),Qa(),"IntersectionObserver"in window&&(gn&&gn.disconnect(),gn=new IntersectionObserver(function(t){t.forEach(function(n){if(n.isIntersecting){var a=n.target,r=a.getAttribute("data-src")||a.currentSrc||a.src;a.getAttribute("data-src")&&(a.src=a.getAttribute("data-src"),a.removeAttribute("data-src")),r&&Zn([r]),gn.unobserve(a)}})},{root:document.querySelector("#app > main.screen")||null,rootMargin:"200% 0px",threshold:.01}),e.slice(4).forEach(function(t){gn.observe(t)}))}function Qu(e){if(!(!e||!e.length)){var t=e.slice(0,8).map(function(a){var r=Ke(a);return r.small||r.normal}).filter(Boolean),n=function(){Zn(t)};window.requestIdleCallback?requestIdleCallback(n,{timeout:800}):setTimeout(n,0)}}var gt="0.5.0";function we(e){return String(e.faces&&e.faces[0]&&e.faces[0].tl||e.tl||"").split(" // ")[0]}function er(e){return e.faces&&e.faces[1]?String(e.faces[1].tl||""):String(e.tl||"").split(" // ")[1]||""}function bt(e){return/\bLand\b/.test(we(e))}function tr(e){return/\bBasic\b/.test(we(e))&&bt(e)}function Fe(e){var t=e.ot||"";if(tr(e)||/A deck can have any number of cards named/.test(t))return 999;var n=t.match(/A deck can have up to (\w+) cards named/);return n&&({two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9}[n[1]]||parseInt(n[1],10))||1}function Nt(e){return/Legendary/.test(we(e))&&/Enchantment/.test(we(e))&&/Background/.test(we(e))}function yt(e){if(!e)return!1;var t=we(e);return/can be your commander/i.test(e.ot||"")?!0:/Legendary/.test(t)?!!(/Creature/.test(t)||(/Vehicle|Spacecraft/.test(t)&&e.pt)||/Planeswalker/.test(t)&&/isn['’]t on the battlefield, it['’]s a[^.]*creature/i.test(e.ot||"")):!1}function ea(e){var t=[];return String(e.ot||"").split(`
`).forEach(function(n){var a;n=n.trim(),/^Partner(\s*\(|$)/.test(n)?t.push({k:"partner"}):(a=n.match(/^Partner with ([^(]+?)\s*(\(|$)/))?t.push({k:"with",name:a[1].trim()}):(a=n.match(/^Partner\s*[—-]\s*([^(]+?)\s*(\(|$)/))?t.push({k:"text",t:a[1].trim().toLowerCase()}):/^Friends forever(\s*\(|$)/i.test(n)?t.push({k:"text",t:"friends forever"}):/^Choose a Background(\s*\(|$)/i.test(n)?t.push({k:"bg"}):/^Doctor['’]s companion(\s*\(|$)/i.test(n)&&t.push({k:"doc"})}),t}function Ns(e){var t=we(e);return/Legendary/.test(t)&&/Creature/.test(t)&&/—\s*Time Lord Doctor\s*$/.test(t)}function nr(e,t){var n=ea(e),a=ea(t),r=function(f,p){return f.some(function(y){return y.k===p})};if(r(n,"bg")&&Nt(t))return{ok:!0,rule:"702.124k",label:"Choose a Background"};if(r(a,"bg")&&Nt(e))return{ok:!0,rule:"702.124k",label:"Choose a Background"};if(r(n,"doc")&&Ns(t)&&/Creature/.test(we(e)))return{ok:!0,rule:"702.124m",label:"Doctor\u2019s companion"};if(r(a,"doc")&&Ns(e)&&/Creature/.test(we(t)))return{ok:!0,rule:"702.124m",label:"Doctor\u2019s companion"};if(r(n,"partner")&&r(a,"partner"))return{ok:!0,rule:"702.124h",label:"Partner"};for(var s=n.filter(function(f){return f.k==="text"}),i=a.filter(function(f){return f.k==="text"}),l=0;l<s.length;l++)for(var c=0;c<i.length;c++)if(s[l].t===i[c].t)return{ok:!0,rule:"702.124i",label:"Partner\u2014"+s[l].t.replace(/\b\w/g,function(f){return f.toUpperCase()})};var u=n.filter(function(f){return f.k==="with"}),d=a.filter(function(f){return f.k==="with"});return u.some(function(f){return f.name===t.n})&&d.some(function(f){return f.name===e.n})?{ok:!0,rule:"702.124j",label:"Partner with"}:{ok:!1,rule:"702.124f",msg:e.n+" and "+t.n+" can\u2019t be commanders together. Both need the same partner ability, or one needs Choose a Background and the other must be a Background."}}function Fs(e){var t=ea(e);if(!t.length)return null;var n=t[0];return n.k==="bg"?{label:"Add a Background",q:"t:background t:legendary"}:n.k==="doc"?{label:"Add a Time Lord Doctor",q:'t:"time lord" t:doctor t:legendary'}:n.k==="with"?{label:"Add "+n.name,q:'!"'+n.name+'"'}:n.k==="text"?{label:"Add a partner",q:'o:"partner\u2014'+n.t+'"'}:{label:"Add a partner",q:'keyword:partner -o:"partner with" -o:"partner\u2014" is:commander'}}function Ft(e){var t={};return e.forEach(function(n){(n.ci||[]).forEach(function(a){t[a]=1})}),"WUBRG".split("").filter(function(n){return t[n]})}function El(e){return e===1?"1 card":e+" cards"}function ta(e,t){t=t||{};var n=[],a=[],r=0,s=0,i=[],l=[];e.forEach(function(T){if(T.zone==="side"){r+=T.q;return}if(T.zone==="maybe"){s+=T.q;return}T.c||i.push(T),(T.zone==="cmd"?a:n).push(T)}),!a.length&&t.cmd&&t.cmd.length&&t.cmd.forEach(function(T){var z=n.findIndex(function(fe){return fe.c&&fe.c.n===T});if(z>-1){var J=n[z];if(J.q>1){
  n[z]={...J,q:J.q-1};
  a.push({...J,q:1,zone:"cmd"});
}else a.push(n.splice(z,1)[0]);}});var c=0;n.concat(a).forEach(function(T){c+=T.q});var u=a.filter(function(T){return T.c}).map(function(T){return T.c}),d=!1,f=[];
if(a.some(row=>row.q!==1))l.push({code:"cmdcount",msg:"Assign exactly one copy of each card to the command zone."});if(i.length&&l.push({code:"unresolved",msg:(i.length===1?"1 entry isn\u2019t a card Evercraft recognizes: ":i.length+" entries aren\u2019t cards Evercraft recognizes: ")+i.slice(0,4).map(function(T){return"\u201C"+T.name+"\u201D"}).join(", ")+(i.length>4?"\u2026":"")+". Fix the spelling or remove "+(i.length===1?"it":"them")+" to analyze.",names:i.map(function(T){return T.name})}),a.length)if(a.length>2)l.push({code:"cmdcount",msg:"A deck can have at most two commanders (CR 702.124g). Keep one or a legal pair."});else if(u.forEach(function(T){!yt(T)&&!(Nt(T)&&u.length===2)&&l.push({code:"cmdbad",msg:T.n+" can\u2019t be your commander. A commander must be a legendary creature or say it can be your commander (CR 903.3)."})}),u.length===2){var y=nr(u[0],u[1]);y.ok||l.push({code:"pair",msg:y.msg})}else u.length===1&&Nt(u[0])&&l.push({code:"cmdbad",msg:"A Background can only be a commander alongside a commander with Choose a Background (CR 702.124k)."});else{f=n.filter(function(T){return T.c&&(yt(T.c)||Nt(T.c))}).map(function(T){return T.c.n});var p=f.filter(function(T){var z=n.filter(function(J){return J.c&&J.c.n===T})[0];return z&&yt(z.c)});p.length?(d=!0,l.push({code:"choosecmd",msg:"Choose your commander to analyze."})):l.push({code:"nocmd",msg:"No card in this list can be your commander. A commander must be a legendary creature, a legendary Vehicle or a card that says it can be your commander (CR 903.3)."})}if(c!==100){var v=Math.abs(100-c);l.push({code:"count",count:c,msg:"You have "+El(c)+". "+(c>100?"Remove ":"Add ")+v+" to analyze.",detail:"A Commander deck is exactly 100 cards, including the commander (CR 903.5a)."})}var g={};n.concat(a).forEach(function(T){T.c&&(g[T.c.n]=(g[T.c.n]||0)+T.q)}),Object.keys(g).forEach(function(T){var z=n.concat(a).filter(function(J){return J.c&&J.c.n===T})[0];g[T]>Fe(z.c)&&l.push({code:"singleton",msg:T+" has "+g[T]+" copies. "+(Fe(z.c)===1?"Keep one.":"Keep "+Fe(z.c)+"."),detail:"Commander decks are singleton apart from basic lands and cards whose rules text allows more (CR 903.5b).",names:[T],s:z.c.s})});var w=Ft(u);if(u.length&&!l.some(function(T){return T.code==="cmdbad"||T.code==="pair"})){var k=n.filter(function(T){return T.c&&(T.c.ci||[]).some(function(z){return w.indexOf(z)<0})}).map(function(T){return T.c.n});k.length&&l.push({code:"ci",msg:(k.length===1?k[0]+" is":k.length+" cards are")+" outside your commander\u2019s color identity (CR 903.5c)"+(k.length>1?": "+k.slice(0,3).join(", ")+(k.length>3?"\u2026":""):"")+". Cut "+(k.length===1?"it":"them")+" to analyze.",names:k})}var C=n.concat(a).filter(function(T){return T.c&&T.c.legal&&T.c.legal!=="legal"}).map(function(T){return T.c.n});C.length&&l.push({code:"legal",msg:(C.length===1?C[0]+" isn\u2019t":C.length+" cards aren\u2019t")+" legal in Commander. Cut "+(C.length===1?"it":"them")+" to analyze.",names:C});var x=["unresolved","nocmd","choosecmd","cmdcount","cmdbad","pair","count","singleton","ci","legal"];return l.sort(function(T,z){return x.indexOf(T.code)-x.indexOf(z.code)}),{ok:!l.length,count:c,issues:l,fix:l.length?l[0].msg:"",cmds:u,needCmd:d,candidates:f,ci:w,excluded:{side:r,maybe:s}}}var yn={ramp:/\{T\}[^.]*: Add \{|Add (one|two|three) mana|create (a|one|two|X) Treasure|search your library for (up to \w+ )?(a )?basic (land|Plains|Island|Swamp|Mountain|Forest)[^.]*battlefield|spells you cast cost \{1\} less/i,draw:/\bdraws? (a|two|three|four|X|that many|\w+) cards?|\bdraw a card\b/i,tutor:/search your library for (a|an) (?!basic)[^.]*card/i,removal:/(destroy|exile) (up to one )?target (creature|artifact|enchantment|planeswalker|nonland permanent|permanent|artifact or)|deals? \d+ damage to (target|any target)|target creature gets -\d|return target (creature|nonland permanent) to its owner's hand|target player sacrifices/i,wipe:/(destroy|exile) all (creatures|other creatures|nonland permanents|artifacts|enchantments)|each player sacrifices (all|\w+) creatures|all creatures get -\d/i,counter:/counter target (spell|activated|triggered)/i,protection:/(gains?|have|has) (hexproof|indestructible|protection|shroud)|phases? out|prevent all (combat )?damage/i,recursion:/return (target|up to \w+ target|all)[^.]*from your graveyard to (the battlefield|your hand)/i,token:/create (a|an|one|two|three|four|five|X|that many|\w+) [^.]*tokens?/i,doubler:/twice that many|three times that many/i,anthem:/creatures you control get \+\d|other creatures you control get \+|creature tokens you control get \+/i,finisher:/double strike|additional combat phase|you win the game|get \+X\/\+X|gain flying and get \+/i,drain:/each opponent loses (\d+|X) life|loses life equal/i,stax:/can't cast more than|your opponents? can't|opponents control enter (the battlefield )?tapped|spells your opponents cast cost \{\d\} more|can't cast spells from/i,lifegain:/you gain (\d+|X) life|gain life equal|lifelink/i,extra:/take an extra turn/i,mld:/destroy all lands|each player sacrifices (all|\w+) lands|destroy all nonbasic lands/i,altwin:/you win the game/i,payoff:/whenever (one or more )?(another )?(creatures?|tokens?)[^.]*(you control )?enters?/i};function Ce(e){if(e.jobs)return e.jobs;if(e._j)return e._j;var t=Sl(e);try{Object.defineProperty(e,"_j",{value:t,enumerable:!1})}catch(n){}return t}function Sl(e){var t=e.ot||"",n=[];return bt(e)&&!/Creature/.test(we(e))?(yn.token.test(t)&&n.push("token"),yn.recursion.test(t)&&n.push("recursion"),(yn.removal.test(t)||/deals \d+ damage to target/.test(t))&&n.push("removal"),n):(Object.keys(yn).forEach(function(a){yn[a].test(t)&&n.push(a)}),n.indexOf("wipe")>-1&&/(opponents control|creatures your opponents)/i.test(t)&&n.splice(n.indexOf("wipe"),1,"wipe1"),n.indexOf("token")>-1&&(/Instant/.test(we(e))||(e.kw||[]).indexOf("Flash")>-1)&&n.push("rebuild"),n)}var _e={ramp:"Ramp",draw:"Card draw",tutor:"Tutor",removal:"Removal",wipe:"Board wipe",wipe1:"One-sided wipe",counter:"Counterspell",protection:"Protection",recursion:"Recursion",token:"Token maker",doubler:"Token doubler",anthem:"Anthem",finisher:"Finisher",drain:"Drain",stax:"Tax or lock",lifegain:"Lifegain",payoff:"Payoff",rebuild:"Instant rebuild",altwin:"Alternate win",extra:"Extra turn",mld:"Mass land denial"};function kn(e){var t={lands:0,mdfc:0,mdfcNames:[],transform:[],tapped:0,cond:0,sources:{},basics:0};return e.forEach(function(n){var a=n.c,r=n.q;if(!(!a||!r)){var s=bt(a),i=/\bLand\b/.test(er(a));if(s){t.lands+=r,tr(a)&&(t.basics+=r);var l=a.ot||"";/(This land|enters) tapped\.?(?! unless)/.test(l)&&!/unless/.test(l)?t.tapped+=r:/enters tapped unless/.test(l)&&(t.cond+=r),(a.produced||[]).forEach(function(c){t.sources[c]=(t.sources[c]||0)+r})}else (a.mdfcLand||i&&a.layout==="modal_dfc")?(t.mdfc+=r,t.mdfcNames.push(a.n),(a.produced||[]).forEach(function(c){t.sources[c]=(t.sources[c]||0)+r})):i&&t.transform.push(a.n)}}),t.eff=t.lands+t.mdfc,t}function na(e){return e.lands+" lands + "+e.mdfc+" land-face MDFC"+(e.mdfc===1?"":"s")+" = "+e.eff+" effective lands"}function ze(e,t){return t<=0?1:1-Math.pow(.5,e/(t/2))}var ce={tokens:{label:"Go-wide tokens",jobs:{token:14,doubler:3,payoff:6}},lifegain:{label:"Lifegain",jobs:{lifegain:12,payoff:5}},stax:{label:"Tax and lock",jobs:{stax:8,protection:4}},spells:{label:"Spellslinger",jobs:{draw:12,counter:5}},aristocrats:{label:"Sacrifice and drain",jobs:{drain:6,token:8,recursion:4}},reanimator:{label:"Graveyard recursion",jobs:{recursion:8,draw:8}},voltron:{label:"Commander damage",jobs:{protection:8,anthem:3}},midrange:{label:"Value midrange",jobs:{draw:10,removal:8}}};function ar(e){var t={};e.forEach(function(f){f.c&&/Instant/.test(we(f.c))&&(t[f.c.n]=1)});var n={},a={},r=0,s=0,i=0,l=0,c=[],u=[],d=[];return e.forEach(function(f){var p=f.c;if(!(!p||!f.q)){r+=f.q;var y=Ce(p);y.forEach(function(v){n[v]=(n[v]||0)+f.q,(a[v]=a[v]||[]).push(p.n)}),bt(p)||(s+=(p.mv||0)*f.q,i+=f.q),p.gc&&c.push(p.n),y.indexOf("mld")>-1&&u.push(p.n),y.indexOf("extra")>-1&&d.push(p.n),(y.indexOf("removal")>-1||y.indexOf("counter")>-1)&&(/Instant/.test(we(p))||(p.kw||[]).indexOf("Flash")>-1||p.fl)&&(l+=f.q)}}),Object.keys(a).forEach(function(f){a[f]=a[f].map(function(p,y){return[p,y]}).sort(function(p,y){var v=t[p[0]]?0:1,g=t[y[0]]?0:1;return v-g||p[1]-y[1]}).map(function(p){return p[0]})}),{J:n,T:a,n:r,avg:i?s/i:0,inst:l,gc:c,mld:u,extra:d}}function _s(e){var t=function(i){return e.J[i]||0},n={tokens:t("token")+2*t("doubler")+.5*t("payoff"),lifegain:t("lifegain")*.8+t("payoff")*.3,stax:t("stax")*1.1,spells:t("counter")*1.5+t("draw")*.5,aristocrats:t("drain")*1.5+t("recursion")*.5,reanimator:t("recursion")*1.2,voltron:t("protection")*.6,midrange:6},a=Object.keys(n).sort(function(i,l){return n[l]-n[i]||(i<l?-1:1)}),r=a[0],s=a.slice(1).filter(function(i){return i!=="midrange"&&n[i]>=n[r]*.3}).slice(0,2);return{id:r,label:ce[r].label,supportIds:s,support:s.map(function(i){return ce[i].label.toLowerCase()})}}function xl(e,t,n,a){var r=function(C){return e.J[C]||0},s=ce[n]||ce.midrange;a=(a||[]).filter(function(C){return C!==n&&ce[C]});var i=Math.round(37+(e.avg-3)*2-Math.floor(Math.min(r("ramp"),10)/3)),l=Math.max(0,1-Math.max(0,Math.abs(t.eff-i)-2)/6)-Math.min(.15,t.tapped*.015),c=20*(.35*Math.max(0,l)+.3*ze(r("ramp"),10)+.35*ze(r("draw")+r("tutor")*.5,10)),u=Object.keys(s.jobs),d=20*u.reduce(function(C,x,T){var z=T===0?.55:.45/(u.length-1);return C+z*ze(r(x),s.jobs[x])},0);if(a.length){var f=a.reduce(function(C,x){var T=Object.keys(ce[x].jobs)[0];return C+ze(r(T),ce[x].jobs[T])},0)/a.length;d=d*.8+20*.2*f}var p=(r("finisher")||r("anthem")?1:0)+(r("drain")?1:0)+(r("altwin")?1:0)+(r("doubler")&&r("token")>8?1:0),y=20*(.6*ze(r("finisher")+r("anthem")*.5+r("drain")*.7,5)+.4*Math.min(1,p/3)),v=r("wipe1")+(n==="tokens"?.5:1)*r("wipe"),g=v===0?0:Math.min(1,v/2)-(v>4?(v-4)*.15:0),w=20*(.5*ze(r("removal")+r("counter"),8)+.2*Math.max(0,g)+.15*Math.min(1,e.inst/Math.max(1,r("removal")+r("counter")))+.15*ze(r("stax"),5)),k=20*(.45*ze(r("protection"),6)+.35*ze(r("recursion"),4)+.2*ze(r("rebuild"),3));return{flow:c,plan:d,win:y,inter:w,res:k,rec:i}}var aa=[["flow","Mana & Card Flow"],["plan","Game Plan"],["win","Ways to Win"],["inter","Interaction"],["res","Resilience"]];function Le(e,t,n){return(e.T[t]||[]).slice(0,n||3)}function ne(e){return e.length<2?e.join(""):e.slice(0,-1).join(", ")+" and "+e[e.length-1]}function Tl(e,t,n,a){var r=function(u){return e.J[u]||0},s={};s.flow=t.eff<n.rec-2?t.eff+" effective lands is light for an average mana value of "+e.avg.toFixed(2)+"; about "+n.rec+" fits this curve.":t.eff>n.rec+2?t.eff+" effective lands is heavy for this curve; about "+n.rec+" would leave room for another spell.":r("draw")<8?"Only "+r("draw")+" card-draw sources, so long games can stall. "+ne(Le(e,"draw",2))+" carry the load.":t.eff+" effective lands fits the curve, and "+r("draw")+" draw sources such as "+ne(Le(e,"draw",2))+" keep cards coming.";var i=ce[a]||ce.midrange,l=Object.keys(i.jobs),c=l.slice().sort(function(u,d){return r(u)/i.jobs[u]-r(d)/i.jobs[d]})[0];return s.plan=r(c)>=i.jobs[c]?"The "+i.label.toLowerCase()+" plan is well supplied: "+l.map(function(u){return r(u)+" "+_e[u].toLowerCase()+(r(u)===1?"":"s")}).join(", ")+".":"The thinnest part of the "+i.label.toLowerCase()+" plan is "+_e[c].toLowerCase()+"s: "+r(c)+(r(c)?" ("+ne(Le(e,c,3))+")":"")+".",s.win=r("finisher")+r("drain")+r("altwin")<3?"Few ways to close: "+(ne(Le(e,"finisher",2).concat(Le(e,"drain",1)))||"none found")+". Games may drag after the board is built.":"Closes through "+ne(Le(e,"finisher",2).concat(Le(e,"drain",1)).concat(Le(e,"altwin",1)).filter(function(u,d,f){return f.indexOf(u)===d}).slice(0,3))+".",s.inter=r("removal")+r("counter")<6?"Only "+(r("removal")+r("counter"))+" targeted answers, so a single threat can run away with the game.":r("removal")+r("counter")+" targeted answers led by "+ne(Le(e,"removal",2))+", plus "+(r("wipe")+r("wipe1"))+" wipe"+(r("wipe")+r("wipe1")===1?"":"s")+(r("wipe")&&a==="tokens"?" (symmetric wipes such as "+Le(e,"wipe",1)[0]+" also hit your tokens)":"")+".",s.res=r("recursion")<3?ne(Le(e,"protection",3))+" protect the board, but only "+r("recursion")+" card"+(r("recursion")===1?"":"s")+" ("+(ne(Le(e,"recursion",2))||"none")+") rebuild after a wipe resolves.":r("protection")+" protection pieces and "+r("recursion")+" recursion cards, so the deck recovers from a wipe.",s}function Ml(e){for(var t=2166136261,n=0;n<e.length;n++)t^=e.charCodeAt(n),t=Math.imul(t,16777619);return("0000000"+(t>>>0).toString(16)).slice(-8)}function wn(e,t){return Ml(t.slice().sort().join("|")+"#"+e.filter(function(n){return n.c&&n.q>0}).map(function(n){return n.c.n+"\xD7"+n.q}).sort().join("|"))}function Ll(e,t){var n=2,a=[],r=[];return e.gc.length&&a.push(e.gc.length+" Game Changer"+(e.gc.length===1?"":"s")+": "+e.gc.join(", ")),e.gc.length>=1&&e.gc.length<=3&&(n=3),e.gc.length>3&&(n=4,a.push("More than three Game Changers puts a deck in Bracket 4.")),e.mld.length&&(n=4,a.push("Mass land denial ("+e.mld.join(", ")+") is Bracket 4.")),e.extra.length>=3?(n=Math.max(n,4),a.push(e.extra.length+" extra-turn cards can chain, which is Bracket 4.")):e.extra.length&&a.push(e.extra.length+" extra-turn card"+(e.extra.length===1?"":"s")+", fine in low numbers."),t==null?r.push("Two-card combos weren\u2019t checked for this list."):t.length?(n=Math.max(n,3),a.push(t.length+" two-card combo"+(t.length===1?"":"s")+" (Commander Spellbook). If "+(t.length===1?"it":"they")+" can come together early, that is Bracket 4.")):a.push("No two-card combos (Commander Spellbook)."),!e.gc.length&&!e.mld.length&&!e.extra.length&&a.unshift("No Game Changers, mass land denial or chained extra turns."),{b:n,why:a,missing:r,incomplete:r.length>0}}function ra(e,t,n){n=n||{};var a=n.validation;if(a&&!a.ok)return{valid:!1,fix:a.fix,issues:a.issues};var r=ar(e),s=kn(e),i=_s(r),l=n.plan||i.id,c=xl(r,s,l,n.plan&&n.plan!==i.id?[]:i.supportIds),u=Tl(r,s,c,l),d={},f=0;aa.forEach(function(y){var v=Math.round(c[y[0]]*10)/10;d[y[0]]={label:y[1],v,finding:u[y[0]]},f+=v});var p=Ll(r,n.combos);return{valid:!0,v:gt,key:wn(e,t),plan:l,planLabel:(ce[l]||ce.midrange).label,detected:i,score:Math.round(f*10)/10,sections:d,bracket:p.b,bwhy:p.why,incomplete:p.incomplete,missing:p.missing,gc:r.gc,lands:s,rec:c.rec,avg:r.avg,jobs:r.J,jobCards:r.T}}function Al(e,t,n,a){if(!e||!t||!e.valid||!t.valid)return null;var r=null;if(aa.forEach(function(u){var d=t.sections[u[0]].v-e.sections[u[0]].v;(!r||Math.abs(d)>Math.abs(r.d))&&(r={k:u[0],label:u[1],d})}),!r||Math.abs(r.d)<.5)return null;var s={},i={};n.forEach(function(u){u.c&&u.q&&(s[u.c.n]=u)}),a.forEach(function(u){u.c&&u.q&&(i[u.c.n]=u)});var l=Object.keys(s).filter(function(u){return!i[u]}),c=Object.keys(i).filter(function(u){return!s[u]});return{label:r.label,d:Math.round(r.d*10)/10,out:l,inn:c,msg:r.label+" "+(r.d>0?"+":"\u2212")+Math.abs(Math.round(r.d*10)/10)+(l.length?" \xB7 "+ne(l.slice(0,2))+" left the deck":"")+(c.length?(l.length?", ":" \xB7 ")+ne(c.slice(0,2))+" came in":"")}}var rr={consistent:{label:"More Consistent",secs:["flow"]},recover:{label:"Better Recovery",secs:["res"]},win:{label:"More Ways to Win",secs:["win"]},interact:{label:"Stronger Interaction",secs:["inter"]},plan:{label:"Stronger Game Plan",secs:["plan"]}};function sr(e,t,n,a,r){a=a||{},r=r||{};var s=ra(e,t,{plan:r.plan,combos:r.combos});if(!s.valid)return{valid:!1};var i=Ft(t.map(function(g){var w=e.filter(function(k){return k.c&&k.c.n===g})[0];return w&&w.c}).filter(Boolean)),l={};e.forEach(function(g){g.c&&g.q&&(l[g.c.n]=1)});var c=a.protect||[],u=a.budget==null?1/0:a.budget,d=a.target||4,f=e.filter(function(g){return g.c&&g.q>0&&t.indexOf(g.c.n)<0&&c.indexOf(g.c.n)<0&&!(tr(g.c)&&s.lands.eff<=s.rec)}),p=[];n.forEach(function(g){if(!(l[g.n]||g.legal!=="legal"&&!g.preview||(g.ci||[]).some(function(C){return i.indexOf(C)<0}))&&!(a.noInfinite&&g.combos&&g.combos.length)&&!(g.usd!=null&&g.usd>u)){var w=null,k=[];f.forEach(function(C){var x=e.map(function(J){return J===C?{c:J.c,q:J.q-1}:J}).concat([{c:g,q:1}]),T=ra(x,t,{plan:s.plan,combos:r.combos});if(!(T.bracket>d)){var z=T.score-s.score+(s.bracket>d?100:0);k.push({out:C.c,d:z,r:T}),(!w||z>w.d+1e-9||Math.abs(z-w.d)<1e-9&&C.c.n<w.out.n)&&(w={d:z,out:C.c,r:T})}}),w&&s.bracket>d&&(w.d-=100),w&&(w.d>=.3||s.bracket>d)&&p.push({inC:g,out:w.out,d:Math.round(w.d*10)/10,after:w.r,sec:zs(s,w.r),lowers:w.r.bracket<s.bracket,alts:k.sort(function(C,x){return x.d-C.d||(C.out.n<x.out.n?-1:1)}).slice(0,4).map(function(C){return{out:C.out,d:Math.round((C.d-(s.bracket>d?100:0))*10)/10,after:C.r}})})}}),p.sort(function(g,w){return w.d-g.d||(g.inC.n<w.inC.n?-1:1)}),p=p.slice(0,30);var y={},v=[];return p.forEach(function(g){if(!(v.length>=5)){var w=g.alts.filter(function(k){return!y[k.out.n]&&k.d>=g.d-.4})[0];w&&(y[w.out.n]=1,v.push(w.out===g.out?g:{inC:g.inC,out:w.out,d:w.d,after:w.after,sec:zs(s,w.after),lowers:w.after.bracket<s.bracket,alts:g.alts}))}}),{valid:!0,base:s,list:p,top:v,key:s.key+"|"+s.plan+"|"+JSON.stringify(a)+"|"+gt}}function zs(e,t){var n=null;return aa.forEach(function(a){var r=t.sections[a[0]].v-e.sections[a[0]].v;(!n||r>n.d)&&(n={k:a[0],d:r})}),n.k}typeof module!="undefined"&&(module.exports={validateDeck:ta,canCommander:yt,pairRule:nr,partnerAbilities:ea,partnerQuery:Fs,landStats:kn,landLine:na,analyzeDeck:ra,genUpgrades:sr,jobsOf:Ce,detectPlan:_s,tally:ar,swing:Al,listKey:wn,isBackground:Nt,ENGINE_V:gt});var Il={white:"W",blue:"U",black:"B",red:"R",green:"G"},Hs="flying|first strike|double strike|deathtouch|defender|haste|hexproof|indestructible|lifelink|menace|reach|trample|vigilance|ward(?:\\s+\\{[^}]+\\})?|decayed|flash|prowess|infect|wither|changeling",sa={Treasure:{n:"Treasure",pt:"",colors:[],tl:"Token Artifact \u2014 Treasure",ot:"{T}, Sacrifice this artifact: Add one mana of any color."},Food:{n:"Food",pt:"",colors:[],tl:"Token Artifact \u2014 Food",ot:"{2}, {T}, Sacrifice this artifact: You gain 3 life."},Clue:{n:"Clue",pt:"",colors:[],tl:"Token Artifact \u2014 Clue",ot:"{2}, Sacrifice this artifact: Draw a card."},Blood:{n:"Blood",pt:"",colors:[],tl:"Token Artifact \u2014 Blood",ot:"{1}, {T}, Discard a card, Sacrifice this artifact: Draw a card."},Map:{n:"Map",pt:"",colors:[],tl:"Token Artifact \u2014 Map",ot:"{1}, {T}, Sacrifice this artifact: Target creature you control explores."},Powerstone:{n:"Powerstone",pt:"",colors:[],tl:"Token Artifact \u2014 Powerstone",ot:"{T}: Add {C}. This mana can\u2019t be spent to cast a nonartifact spell."},Gold:{n:"Gold",pt:"",colors:[],tl:"Token Artifact \u2014 Gold",ot:"Sacrifice this artifact: Add one mana of any color."},Junk:{n:"Junk",pt:"",colors:[],tl:"Token Artifact \u2014 Junk",ot:"{T}, Sacrifice this artifact: Exile the top card of your library. You may play that card this turn. Activate only as a sorcery."}};function _t(e){return String(e||"").replace(/^Token\s+/i,"").replace(/\s+/g," ").trim().toLowerCase()}function Bl(text,name){
  const normalized=String(text||"")
    .replace(/\([^()]*\)/g," ")
    .replace(/[“”]/g,'"')
    .replace(/[’]/g,"'")
    .replace(/\bthis (?:artifact|creature|enchantment|land|permanent)\b/gi,"this token")
    .replace(/\s+/g," ").trim().replace(/\.$/,"").toLowerCase();
  const self=name&&" on "+name.replaceAll("’","'").toLowerCase();
  return self&&normalized.endsWith(self)?normalized.slice(0,-self.length)+" on this token":normalized;
}function Ol(e){var t=[],n={};return String(e||"").replace(/\b(white|blue|black|red|green)\b/gi,function(a){var r=Il[a.toLowerCase()];return r&&!n[r]&&(n[r]=1,t.push(r)),a}),["W","U","B","R","G"].filter(function(a){return t.indexOf(a)>-1})}function Us(e){var t={};return(e||[]).forEach(function(n){t[n]=1}),["W","U","B","R","G"].filter(function(n){return t[n]}).join("")}function kt(e){return[(e.n||"").toLowerCase(),e.pt||"",Us(e.colors),_t(e.tl),Bl(e.ot,e.n)].join("|")}function ql(e){return/twice that many|three times that many|those tokens are created instead|that many of those tokens are created instead|it creates twice that many|creates twice that many of those tokens/i.test(e)}function Gs(e){e=String(e||"").replace(/s$/i,"");var t=Object.keys(sa).filter(function(n){return n.toLowerCase()===e.toLowerCase()})[0];return t?Object.assign({},sa[t]):null}function Dl(e){return String(e||"").replace(/\b\w/g,function(t){return t.toUpperCase()}).replace(/\s+/g," ").trim()}function Ws(e){if(!e)return"";var t=e.ot||e.oracle_text||"";return(e.faces||[]).forEach(function(n){var a=n.ot||n.oracle_text||"";a&&t.indexOf(a)<0&&(t=(t?t+`
`:"")+a)}),t}function mechanicToken(text){
  const army=text.match(/\bamass\s+(Orcs|Zombies)\s+(?:\d+|X)\b/i);
  if(army){
    const name=army[1].toLowerCase()==="orcs"?"Orc Army":"Zombie Army";
    return {n:name,pt:"0/0",colors:["B"],tl:"Token Creature — "+name,ot:""};
  }
  if(/^living weapon\b/i.test(text))
    return {n:"Phyrexian Germ",pt:"0/0",colors:["B"],tl:"Token Creature — Phyrexian Germ",ot:""};
  return null;
}
function dynamicTokenCopy(){
  return {n:"Token copy",pt:"",colors:[],tl:"Token",ot:"A token that’s a copy of another token or permanent.",copy:true};
}
function ir(e){var t=[],n={};function a(r){if(!(!r||!r.n)){var s=r.selfCopy?"self copy":kt(r);n[s]||(n[s]=1,t.push(r))}}return String(e||"").replace(/[“”]/g,'"')
  .replace(/\b(tokens?)\.\s+(?:it has|they have)\s+(?=")/gi,"$1 with ").split(/\n+/).forEach(function(r){/\binvestigate\b/i.test(r)&&a(Object.assign({},sa.Clue)),String(r).split(/\.(?:\s+|$)/).forEach(function(s){var i=s.replace(/\s+/g," ").trim();if(!(!i||ql(i))){const mechanic=mechanicToken(i);
if(mechanic){a(mechanic);return}
if(/^(?:embalm|eternalize)\s+\{/i.test(i)){
  a({...dynamicTokenCopy(),selfCopy:true});
  return;
}
if(/\bpopulate\b(?=\s*(?:\(|$))/i.test(i)||/^(?:myriad|encore\s+\{)\b/i.test(i)||
   /create[s]?\s+(?:a\s+)?token(?:s)?\s+that(?:'s| is) a copy|create[s]?\s+token copies|create[s]?\s+a token copy/i.test(i)){a(dynamicTokenCopy());return}if(/\bincubate\s+(?:\d+|x)\b|\bcreates?\s+(?:an?|one|two|\d+)\s+Incubator tokens?\b/i.test(i)){
  a({n:"Incubator // Phyrexian",tl:"Token Artifact — Incubator // Token Artifact Creature — Phyrexian",
    pt:"",colors:[],ot:"{2}: Transform this artifact."});
}
const role=i.match(/\bcreates?\s+(?:(?:a|an|one|two)\s+)?(Cursed|Monster|Royal|Sorcerer|Virtuous|Wicked|Young Hero) Role tokens?\b/i);
if(role){
  a({n:Dl(role[1]),tl:"Token Enchantment — Aura Role",pt:"",colors:[],ot:"Enchant creature",role:true});
  return;
}
const replacement=i.match(/(?:would create|create) a Clue, Food, or Treasure token, instead create one of each/i);
if(replacement){
  for(const name of ["Clue","Food","Treasure"])a(Gs(name));
  return;
}
i=i.replace(/^(?:when(?:ever)?|if)\b[^,]*\bcreat(?:e|es)\b[^,]*,\s*/i,"");
var l=i.match(/create[s]?\s+(?:(?:a number of|one or more|that many|one|two|three|four|five|six|seven|eight|nine|ten|an|a|X|\d+)\s+)?((?:Treasure|Food|Clue|Blood|Map|Powerstone|Gold|Junk|Shard)s?)\s+tokens?/i);if(l){
  const chained=/(?:,\s*(?:and\s+)?|\b(?:and|or)\s+)(?:creat(?:e|es)\s+)?(?:(?:a|an|one|two|three|\d+)\s+)?((?:Treasure|Food|Clue|Blood|Map|Powerstone|Gold|Junk|Shard)s?)\s+tokens?\b/gi;
  a(Gs(l[1]));
  for(const match of i.matchAll(chained))a(Gs(match[1]));
  return;
}if(!(!/create[s]?\b/i.test(i)||!/\btokens?\b/i.test(i))){var c=(i.match(/\bnamed\s+([A-Z][^.,;]+?)(?=\s+with\b|\s*\.|$)/)||[])[1];c&&(c=c.replace(/\s+/g," ").trim());var u=i.match(/create[s]?\s+([\s\S]+?)\s+tokens?\b/i);if(u){var d=u[1].replace(/^(?:a number of|one or more|that many|one|two|three|four|five|six|seven|eight|nine|ten|an|a|X|\d+)\s+/i,"").replace(/^tapped(?: and attacking)?\s+/i,""),f=d.match(/^(\d+\/\d+|X\/X|\*\/\*)\s+/),p=f?f[1]:"";f&&(d=d.slice(f[0].length));var y=d.match(/^((?:white|blue|black|red|green|colorless)(?:(?:,|, and| and) (?:white|blue|black|red|green))*)\s+/i),v=y?y[1]:"";y&&(d=d.slice(y[0].length));var g=d.match(/\s*((?:artifact|creature|enchantment|planeswalker|land|battle|kindred)(?:\s+(?:artifact|creature|enchantment|planeswalker|land|battle|kindred))*)$/i);if(g){var w=Dl(g[1]),k=d.slice(0,g.index).replace(/^legendary\s+/i,"").trim(),C=/\bcolorless\b/i.test(v)?[]:Ol(v),x=w.split(/\s+/),T=x.indexOf("Artifact")>-1,z=x.indexOf("Creature")>-1,J=("Token"+(T?" Artifact":"")+(z?" Creature":"")+x.filter(function(Be){return Be!=="Artifact"&&Be!=="Creature"}).map(function(Be){return" "+Be}).join("")+(k?" \u2014 "+k:"")).replace(/\s+/g," ").trim(),fe=(i.match(/\bwith\s+"([^"]+)"/)||[])[1],pe=i.match(new RegExp("\\btokens?\\s+(?:named\\s+[^.]{1,80}\\s+)?with\\s+((?:(?:"+Hs+")(?:\\s+and\\s+(?:"+Hs+"))*))","i")),Pe=(fe||pe&&pe[1]||"").replace(/\s+/g," ").trim();if(/power and toughness are each equal/i.test(i+Pe)&&!p&&(p="*/*"),!(!c&&!k&&!p)&&!(!c&&!k)){var ht=c||k||"Token",oe=!c&&Gs(ht);if(oe){a(oe);return}a({n:ht,pt:p,colors:C,tl:J,ot:Pe})}}}}}})}),t}typeof module!="undefined"&&(module.exports={parseOracleTokens:ir,cardOracle:Ws,tkSig:kt,tkNormTypes:_t,tkColorSig:Us,TKPRESET:sa});var jl="land-mdfc-v2",zt="8c77bd346c5fc08e06c7ae3a258ef49f5ce6d8e3",Ys={gandalf:{score:85.9,bracket:4,gcCount:4,plan:{label:"Flash tokens",features:[{id:"flash-grant",label:"Casts legendary and artifact spells as though they had flash",weight:10}]},upgrades:[{add:"Smothering Tithe",cut:"Kindred Judgment",reason:`Smothering Tithe: "Whenever an opponent draws a card, that player may pay {2}. If the player doesn't, you create a Treasure token." Cut Kindred Judgment: "Choose a creature type. Destroy all creatures that aren't of the chosen type."`},{add:"Bennie Bracks, Zoologist",cut:"Galadriel's Dismissal",reason:`Bennie Bracks, Zoologist: "At the beginning of each end step, if you created a token this turn, draw a card." Cut Galadriel's Dismissal: "Kicker {2}{W}"`},{add:"Archivist of Oghma",cut:"Belladonna Took",reason:`Archivist of Oghma: "Whenever an opponent searches their library, you gain 1 life and draw a card." Cut Belladonna Took: "Whenever a token you control enters, you gain 1 life if this is the first time this ability has resolved this turn. If it's the second time, draw a card. If it's the third time, put a +1/+1 counter on each creature you control."`}],comboFlags:[],engineCommit:"8c77bd346c5fc08e06c7ae3a258ef49f5ce6d8e3",count:100},kaalia:{score:75.3,bracket:4,gcCount:3,plan:{label:"Cheat attack",features:[{id:"cheat-attack",label:"Puts an Angel, Demon, or Dragon into the attack",weight:7},{id:"attack",label:"Triggers on an attack",weight:4.5}]},upgrades:[{add:"Morbid Opportunist",cut:"Armageddon",reason:'Morbid Opportunist: "Whenever one or more other creatures die, draw a card. This ability triggers only once each turn." Cut Armageddon: "Destroy all lands."'},{add:"Skullclamp",cut:"Rogue's Gloves",reason:`Skullclamp: "Whenever equipped creature dies, draw two cards." Cut Rogue's Gloves: "Whenever equipped creature deals combat damage to a player, you may draw a card."`},{add:"Loran of the Third Path",cut:"Unholy Annex // Ritual Chamber",reason:'Loran of the Third Path: "When Loran enters, destroy up to one target artifact or enchantment." Cut Unholy Annex // Ritual Chamber: "At the beginning of your end step, draw a card. If you control a Demon, each opponent loses 2 life and you gain 2 life. Otherwise, you lose 2 life."'},{add:"Selfless Spirit",cut:"Galadriel's Dismissal",reason:`Selfless Spirit: "Sacrifice this creature: Creatures you control gain indestructible until end of turn." Cut Galadriel's Dismissal: "Kicker {2}{W}"`}],comboFlags:[{cards:["Dragon Tempest","Ancient Gold Dragon"],detail:"Each Faerie Dragon token entering makes Dragon Tempest deal damage equal to your Dragon count \u2014 up to 20 tokens from one hit."},{cards:["Kaalia of the Vast","Master of Cruelties"],detail:"Sets that opponent to 1 life; Kaalia\u2019s combat damage finishes them if she isn\u2019t blocked."}],engineCommit:"8c77bd346c5fc08e06c7ae3a258ef49f5ce6d8e3",count:100},gisa:{score:81.3,bracket:3,gcCount:2,plan:{label:"Zombie sacrifice",features:[{id:"zombie-sacrifice",label:"Sacrifices a creature for Zombie tokens",weight:7},{id:"token",label:"Creates tokens",weight:4.2}]},upgrades:[{add:"Cemetery Reaper",cut:"Pact of the Serpent",reason:'Cemetery Reaper: "{2}{B}, {T}: Exile target creature card from a graveyard. Create a 2/2 black Zombie creature token." Cut Pact of the Serpent: "Choose a creature type. Target player draws X cards and loses X life, where X is the number of creatures they control of the chosen type."'},{add:"Warren Soultrader",cut:"Sting, the Glinting Dagger",reason:'Warren Soultrader: "Pay 1 life, Sacrifice another creature: Create a Treasure token." Cut Sting, the Glinting Dagger: "At the beginning of each combat, untap equipped creature."'},{add:"Ashnod's Altar",cut:"Throne of the God-Pharaoh",reason:`Ashnod's Altar: "Sacrifice a creature: Add {C}{C}." Cut Throne of the God-Pharaoh: "At the beginning of your end step, each opponent loses life equal to the number of tapped creatures you control."`},{add:"Gray Merchant of Asphodel",cut:"Crypt Ghast",reason:'Gray Merchant of Asphodel: "When this creature enters, each opponent loses X life, where X is your devotion to black. You gain life equal to the life lost this way." Cut Crypt Ghast: "Whenever you tap a Swamp for mana, add an additional {B}."'}],comboFlags:[],engineCommit:"8c77bd346c5fc08e06c7ae3a258ef49f5ce6d8e3",count:100}},V={ready:!1,loading:null,live:null,ms:null,err:null};const currentScoreModel="plan-3.0.0";
function or(e){var t=location.pathname.replace(/[^\/]*$/,"");return t+e+"?v="+(e==="evercraft-engine.js"?"score-calibration3-role-evidence1":jl)}let recommendationCatalogRequest,recommendationCardMap,recommendationCatalogRevision;
const sharedCardData="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/";
async function loadCatalogShards(url, timeout, manifest=false){
  const controller=new AbortController();
  const deadline=setTimeout(()=>controller.abort(),timeout);
  try {
    let revision=null;
    if(manifest){
      const response=await fetch(sharedCardData+"catalog.json",{signal:controller.signal,cache:"no-cache"});
      if(!response.ok)throw new Error("Catalog manifest unavailable");
      const published=await response.json();
      if(published.schema!==1||!/^\d{14}$/.test(published.revision))throw new Error("Invalid catalog manifest");
      revision=published.revision;
      if(recommendationCatalogRevision&&revision<=recommendationCatalogRevision)return null;
      url=name=>sharedCardData+"catalog/"+revision+"/"+name;
    }
    const shards=await Promise.all(Array.from({length:6},async (_,shard)=>{
      const response=await fetch(url("upgrade-catalog-"+shard+".bin"),{signal:controller.signal});
      if(!response.ok||!response.body)throw new Error("Recommendation catalog unavailable");
      return new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).json();
    }));
    const sizes=shards.map(shard=>Array.isArray(shard)?shard.length:0);
    if(!Math.min(...sizes)||Math.max(...sizes)-Math.min(...sizes)>1)throw new Error("Incomplete recommendation catalog shards");
    const cards=shards.flat();
    if(cards.length<20000||cards.some(card=>typeof card?.name!=="string"||!card.name.trim())||
      new Set(cards.map(card=>card.name)).size!==cards.length)throw new Error("Invalid recommendation catalog");
    return {cards,revision};
  } finally {
    clearTimeout(deadline);
    controller.abort();
  }
}
function loadRecommendationCatalog({refresh=false}={}){
  const current=globalThis.EvercraftRecommendationCatalog;
  if(!globalThis.DecompressionStream||current&&!refresh)return Promise.resolve();
  if(recommendationCatalogRequest)return recommendationCatalogRequest;
  recommendationCatalogRequest=loadCatalogShards(null,3000,true)
    .catch(error=>{
      if(!current)return loadCatalogShards(or,3500);
      if(recommendationCatalogRevision)throw error;
      return null;
    })
    .then(result=>{
      if(!result)return true;
      const {cards,revision}=result;
      recommendationCardMap=new Map(cards.map(card=>[card.name,card]));
      recommendationCatalogRevision=revision;
      globalThis.EvercraftRecommendationCatalog=cards;
      return true;
    }).catch(()=>false).finally(()=>{recommendationCatalogRequest=null});
  return recommendationCatalogRequest;
}
function lr(){
  if(V.ready&&!V.oraclePartial&&globalThis.Evercraft?.analyze)return Promise.resolve();
  if(V.loading)return V.loading;

  V.err=null;
  var controller=new AbortController();
  var deadline=setTimeout(function(){controller.abort()},10000);
  var request={signal:controller.signal};
  V.loading=Promise.all([
    fetch(or("evercraft-ranks.bin"),request).then(function(response){
      if(!response.ok)throw new Error("Ranks file missing ("+response.status+")");
      return response.arrayBuffer();
    }),
    fetch(or("oracle-decks.json"),request).then(function(response){
      return response.ok?response.json():null;
    }).catch(function(){return null})
  ]).then(async function(files){
    globalThis.EvercraftRankBytes=new Uint8Array(files[0]);
    V.oracle={};
    V.oraclePartial=!Array.isArray(files[1]);
    function indexCard(card){
      if(!card?.name)return;
      V.oracle[card.name.toLowerCase()]=card;
      V.oracle[card.name.split(" // ")[0].toLowerCase()]=card;
    }
    (files[1]||[]).forEach(indexCard);
    (N.ownerOracle||[]).forEach(indexCard);
    if(!globalThis.Evercraft?.analyze){
      var response=await fetch(or("evercraft-engine.js"),request);
      if(!response.ok)throw new Error("Engine script missing ("+response.status+")");
      var source=await response.text();
      var marker="prefs:Oe,qualityPrior:!0";
      if(!source.includes(marker))throw new Error("Engine prefs input not found");
      var script=document.createElement("script");
      script.text=source.replace(marker,"prefs:Object.assign({},Oe,globalThis.EvercraftAnalyzePrefs||{}),qualityPrior:!0")+";globalThis.Evercraft=Evercraft;";
      document.head.appendChild(script);
      script.remove();
    }
    if(!globalThis.Evercraft?.analyze)throw new Error("Engine did not start");
    V.ready=true;
  }).catch(function(error){
    V.loading=null;
    V.err=error;
    throw error;
  }).finally(function(){clearTimeout(deadline);V.loading=null});
  return V.loading;
}function Pl(e,t){return{name:e&&(e.name||e.n)||t&&(t.n||t.name)||"",mana_cost:e&&(e.mana_cost||e.mc)||"",type_line:e&&(e.type_line||e.tl)||t&&(t.tl||t.type_line)||"",oracle_text:e&&(e.oracle_text||e.ot)||""}}function Vs(e){if(!e)return null;var t=e.faces&&e.faces.length?e.faces.map(function(n){return Pl(n,e)}):null;return{name:e.n||e.name,oracle_text:e.ot||e.oracle_text||"",type_line:e.tl||e.type_line||"",mana_cost:e.mc||e.mana_cost||"",cmc:e.mv!=null?e.mv:e.cmc,keywords:e.kw||e.keywords||[],color_identity:e.ci||e.color_identity||[],colors:e.colors||e.ci||[],layout:e.mdfcLand?"modal_dfc":e.layout||"normal",game_changer:!!(e.gc||e.game_changer),oracle_id:e.oid||e.oracle_id,faces:t,legal_commander:e.legal==="legal"||!!e.legal_commander}}function $s(e,t){t=t||E;var n=[];return Object.keys(e||{}).forEach(function(a){var r=e[a]||0,s=ee(a);if(!(!s||r<=0))for(var i=V.oracle&&(V.oracle[(s.n||"").toLowerCase()]||V.oracle[(s.n||"").split(" // ")[0].toLowerCase()]),l=i?(s.gc||s.game_changer)&&!i.game_changer?{...i,game_changer:true}:i:Vs(s),c=0;c<r;c++)n.push(l)}),n}function Rl(e,t,n,gameChangers){n=n||"engine";var a=de(e.cards,e),r={manual:true,at:X(),key:e.kind==="showcase"?"engine-seed":it(e),inputsKey:analysisInputsKey(e),from:n,score:t.score,bracket:t.bracket,plan:t.plan&&t.plan.label,count:a&&a.count||t.count||0,list:Object.assign({},e.cards||{}),incomplete:!!V.oraclePartial,swing:null,engine:t,engineCommit:t.engineCommit||zt,upgrades:t.upgrades||[],comboFlags:t.comboFlags||[],evidence:recordAnalysisEvidence(e,t),gameChangerCheck:gameChangers?{
  status:gameChangers.status,checkedAt:gameChangers.catalog?.checkedAt??null,key:gameChangers.catalog?.key??null
}:null};
  if(r.incomplete)throw new Error("Card data was incomplete. Try Analyze again.");
  if(!recommendationCardMap||!G||G.error)throw new Error("Recommendation data is unavailable. Try again.");
  const fits={},checkedReveals=[];
  const cards=Ve(e.cards,e).map(row=>row.c);
  const context={deck:e,run:r,cards,colors:Ft(e.cmd.map(ee).filter(Boolean)),
    owned:new Set(cards.map(card=>card.oid||card.s)),matches:new WeakMap()};
  for(const card of xa()){
    checkedReveals.push(card.oid||card.feedId);
    const [match]=De(card,[context]);
    if(match)fits[card.s]={why:match.why.replace(/ Preview\. Recheck at release\.$/,""),strength:match.strength,score:match.score};
  }
  // Catalog-backed rows must still resolve to the analyzed printing data after reload.
  for(const candidate of [...(t.synergyFits||[]),...(t.synergyCandidates||[])]){
    if(!candidate.catalog)continue;
    candidate.card=recommendationCardFields(recommendationCardMap.get(candidate.name));
    delete candidate.catalog;
  }
  r.recommendations={catalog:recommendationCatalogRevision||"bundled",releases:sharedReleaseFeed?.asOf||null,fits,checkedReveals};
  analysisSynergyFits(e,r);
  const result=analyzedUpgradeResult(e,r);
  upgradeResultsCache.set(r,{deck:e,source:t.synergyCandidates,evidence:r.evidence,catalog:null,policy:h.prefs.noInfinite,result});
  const previous=e.runs||[],last=previous.at(-1);
  const replace=last?.manual&&last.from==="engine"&&last.engineCommit===r.engineCommit&&
    last.engine?.scoreEvidence?.version===r.engine?.scoreEvidence?.version&&last.score===r.score&&last.key===r.key;
  e.runs=[...(replace?previous.slice(0,-1):previous),r].slice(-8);
  if(!P()){
    e.runs=previous;
    const error=new Error("Couldn’t save the analysis on this device.");
    error.name="AnalysisSaveError";
    throw error;
  }
  return r;
}function Nl(deck){
  const selected=deck.planOk&&deck.plan!=="engine"?deck.plan:null;
  const planId=selected==="spells"?"spellslinger":selected;
  const protectedCards=[...(deck.protect||[])].sort();
  return {
    protected:protectedCards.map(card=>ee(card)?.n||card),
    confirmedPlan:planId?{id:planId,source:"confirmed"}:null,
    noInfinite:h.prefs.noInfinite!==false
  };
}
function analysisInputsKey(deck){
  return JSON.stringify([it(deck),Nl(deck)]);
}function Ks(e,t,expandSynergy){var n=globalThis.EvercraftAnalyzePrefs;globalThis.EvercraftAnalyzePrefs=Object.assign({},Nl(t),{expandSynergy:!!expandSynergy,gameChangerCatalog:gameChangerCatalog(),recommendationFocuses,recommendationPrice});try{return Evercraft.analyze(e,Ae(t))}finally{globalThis.EvercraftAnalyzePrefs=n||null}}function cr(e,gameChangers){e=e||E;var t=$s(e.cards,e);if(!t.length)throw new Error("No recognizable cards to score");var n=typeof performance!="undefined"&&performance.now?performance.now():Date.now(),a=Ks(t,e,true),r=(typeof performance!="undefined"&&performance.now?performance.now():Date.now())-n;return V.ms=r,V.live={id:e.id,key:it(e),commit:a.engineCommit,ms:r},Rl(e,a,"engine",gameChangers)}function Fl(e){var t=e.engine||e,n=t.plan&&t.plan.features||[];return{valid:!0,score:t.score,bracket:t.bracket,planLabel:t.plan&&t.plan.label||e.plan||"",detected:{id:t.plan?.id||"engine",support:n.map(function(a){return a.label})},plan:"engine",engine:t,incomplete:!!e.incomplete,bwhy:["Game Changers in the list: "+(t.gcCount||0)+"."],bracketReasons:t.bracketReasons||[],comboCheckComplete:t.comboCheckComplete===true,missing:[],gc:[],lands:null,rec:null,avg:0,jobCards:{},comboFlags:t.comboFlags||e.comboFlags||[],roleCounts:t.roleCounts||{},features:n,engineCommit:t.engineCommit||e.engineCommit||zt,sections:null}}function dr(e){return e&&(e.from==="engine"||e.engineCommit)?'<em class="sample src">Plan-based</em>':e&&e.from==="sample"?'<em class="sample">Sample</em>':""}function _l(e){return'<button class="score-src" data-a="scoreinfo" type="button">Plan-based EverCraft Score</button>'}function Cn(e){if(!e)return null;var t=String(e).toLowerCase(),n=t.split(" // ")[0];function a(c){if(!c)return!1;var u=(c.n||"").toLowerCase();return u===t||u===n||u.split(" // ")[0]===n}var r,s,i=N.cards||{};for(r in i)if(a(i[r]))return i[r];if(h.cardDB){for(r in h.cardDB)if(a(h.cardDB[r]))return h.cardDB[r]}if(typeof te=="object"){for(r in te)if(a(te[r]))return te[r]}if(typeof F=="object"){for(r in F)if(a(F[r]))return F[r]}var l=n.replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");return{s:l,n:e,tl:"",mc:"",mv:0,usd:null,legal:"legal",ot:"",ci:[],kw:[],remote:null,layout:"normal"}}function recommendationCardFields(oracle){
  return {tl:oracle.type_line,ot:oracle.oracle_text||"",mv:oracle.cmc,ci:oracle.color_identity,
    layout:oracle.layout,mc:oracle.mana_cost,gc:oracle.game_changer,oid:oracle.oracle_id,
    faces:oracle.faces?.map(face=>({n:face.name,tl:face.type_line,ot:face.oracle_text,mc:face.mana_cost})),kw:oracle.keywords};
}
function upgradeEvidenceCard(candidate){
  const card=ee(nt(candidate.name))||Cn(candidate.name);
  const oracle=candidate.catalog?recommendationCardMap?.get(candidate.name):null;
  const metadata=oracle?recommendationCardFields(oracle):candidate.card;
  if(!card?.tl&&!metadata?.tl)return card;
  const fields=Object.fromEntries(Object.entries(metadata||{}).filter(([,value])=>value!==undefined));
  return {...card,...fields,n:candidate.name,s:card?.s||nt(candidate.name),
    usd:Object.hasOwn(candidate,"price")?candidate.price:card?.usd,
    priceEstimate:Object.hasOwn(candidate,"price"),
    legal:candidate.preview?"pending_release":card?.legal||oracle?.legal_commander||(metadata?.tl?"legal":undefined),
    preview:!!(candidate.preview||card?.preview)};
}
// Wizards’ October 21, 2025 list with the February 9, 2026 additions.
const bundledGameChangerNames=new Set(["ad nauseam", "ancient tomb", "aura shards", "biorhythm", "bolas's citadel", "braids, cabal minion", "chrome mox", "coalition victory", "consecrated sphinx", "crop rotation", "cyclonic rift", "demonic tutor", "drannith magistrate", "enlightened tutor", "farewell", "field of the dead", "fierce guardianship", "force of will", "gaea's cradle", "gamble", "gifts ungiven", "glacial chasm", "grand arbiter augustin iv", "grim monolith", "humility", "imperial seal", "intuition", "jeska's will", "lion's eye diamond", "mana vault", "mishra's workshop", "mox diamond", "mystical tutor", "narset, parter of veils", "natural order", "necropotence", "notion thief", "opposition agent", "orcish bowmasters", "panoptic mirror", "rhystic study", "seedborn muse", "serra's sanctum", "smothering tithe", "survival of the fittest", "teferi's protection", "tergrid, god of fright", "thassa's oracle", "the one ring", "the tabernacle at pendrell vale", "underworld breach", "vampiric tutor", "worldly tutor"]);
var gameChangerStorageKey="ec5-game-changers-v1";
var gameChangerCatalogCache;
function parseGameChangerCatalog(cards,checkedAt){
  if(!Array.isArray(cards)||!cards.length||!Number.isFinite(checkedAt))return null;
  var names=new Set(),ids=new Set();
  for(var card of cards){
    if(typeof card?.name!=="string"||!card.name.trim()||typeof card.oracle_id!=="string"||!card.oracle_id||ids.has(card.oracle_id))return null;
    names.add(card.name.split(" // ")[0].trim().toLowerCase().replace(/’/g,"'"));
    ids.add(card.oracle_id);
  }
  return {cards,names,ids,checkedAt,key:[...names].sort().join("|")+";"+[...ids].sort().join("|")};
}
function gameChangerCatalog(){
  if(gameChangerCatalogCache!==undefined)return gameChangerCatalogCache;
  try{
    var saved=JSON.parse(localStorage.getItem(gameChangerStorageKey));
    gameChangerCatalogCache=saved&&parseGameChangerCatalog(saved.cards,saved.checkedAt);
  }catch(error){gameChangerCatalogCache=null}
  return gameChangerCatalogCache;
}
async function refreshGameChangerCatalog(){
  var endpoint="https://api.scryfall.com/cards/search";
  var next=endpoint+"?q=is%3Agamechanger&unique=cards";
  var cards=[],total=null;
  var controller=new AbortController(),deadline=setTimeout(()=>controller.abort(),9500);
  try{
    while(next){
      var response=await fetch(next,{headers:{Accept:"application/json"},signal:controller.signal,cache:"no-cache"});
      if(!response.ok)throw new Error("Game Changers catalog unavailable");
      var page=await response.json();
      if(page.object!=="list"||!Number.isSafeInteger(page.total_cards)||page.total_cards<1||
        !Array.isArray(page.data)||!page.data.length||
        typeof page.has_more!=="boolean"||page.data.some(card=>card.game_changer!==true)||
        (total!==null&&total!==page.total_cards))throw new Error("Incomplete Game Changers catalog");
      total=page.total_cards;
      cards.push(...page.data.map(card=>({name:card.name,oracle_id:card.oracle_id})));
      if(cards.length>total||page.has_more&&cards.length>=total)throw new Error("Inconsistent Game Changers catalog");
      next=page.has_more?page.next_page:null;
      if(page.has_more&&(!next||!next.startsWith(endpoint+"?")))throw new Error("Invalid Game Changers page");
    }
    var catalog=cards.length===total&&parseGameChangerCatalog(cards,X());
    if(!catalog)throw new Error("Incomplete Game Changers catalog");
    gameChangerCatalogCache=catalog;
    try{localStorage.setItem(gameChangerStorageKey,JSON.stringify({cards:catalog.cards,checkedAt:catalog.checkedAt}))}catch(error){}
    return {catalog,status:"current"};
  }catch(error){
    var cached=gameChangerCatalog();
    return {catalog:cached,status:cached?"cached":"bundled"};
  }finally{clearTimeout(deadline)}
}
function gameChangerCatalogChanged(run){
  var catalog=gameChangerCatalog();
  return !!(run?.gameChangerCheck&&catalog&&run.gameChangerCheck.key!==catalog.key);
}
function gameChangerSourceNote(run){
  var check=run?.gameChangerCheck;
  if(!check)return "";
  if(check.status==="bundled")return "Used the bundled Game Changers list (Feb 9, 2026). Scryfall was unavailable.";
  if(check.status==="cached")return "Used the last Game Changers list checked with Scryfall · "+Oe(check.checkedAt)+".";
  return "Game Changers checked with Scryfall · "+Oe(check.checkedAt)+".";
}
function analyzedGameChangers(deck){
  var data=deck?ue(deck)?.engine:null;
  return data?.gameChangers??data?.bracketReasons?.find(reason=>reason.label==="Game Changers")?.cards??[];
}
function isDeckGameChanger(card,deck){
  if(!card)return false;
  var catalog=gameChangerCatalog();
  var canonical=String(card.n||"").split(" // ")[0].trim().toLowerCase().replace(/’/g,"'");
  if(catalog)return catalog.ids.has(card.oid)||catalog.names.has(canonical);
  if(bundledGameChangerNames.has(canonical)||card.gc||card.game_changer||globalThis.Evercraft?.isGameChanger?.(card.n))return true;
  var name=nt(card.n);
  return analyzedGameChangers(deck).some(match=>nt(match)===name);
}
function gameChangerBadge(){
  return '<span class="gcb2" title="Game Changer" aria-label="Game Changer">GC</span>';
}
function kaaliaPayloadEvidence(card,deck,rule){
  if(!deck.cmd.includes("kaalia-of-the-vast"))return "";
  var type=(card.tl||card.type_line||"").split(" // ")[0];
  var subtype=type.match(/^.*\bCreature\b.*?—.*?\b(Angel|Demon|Dragon)\b/)?.[1];
  if(!subtype||(card.mv??card.cmc??0)<5)return "";
  var deployment="Kaalia of the Vast can put this "+subtype+" from your hand onto the battlefield tapped and attacking.";
  if(card.s==="ancient-gold-dragon"&&/deals combat damage to a player, roll a d20\. You create a number of 1\/1 blue Faerie Dragon creature tokens with flying equal to the result/i.test(rule)){
    return deployment+" If it hits a player, roll a d20 and make that many 1/1 flying Faerie Dragons.";
  }
  if(card.s==="steel-hellkite"&&/destroy each nonland permanent with mana value X whose controller was dealt combat damage by this creature this turn/i.test(rule)){
    return deployment+" If it hits a player, pay X to destroy that player’s nonland permanents with mana value X.";
  }
  if(/^(?:when this creature enters|whenever this creature deals combat damage to a player)\b/im.test(rule)){
    return deployment+" Its own trigger still needs its stated condition to happen.";
  }
  return "";
}
function deckCardEvidence(card,deck){
  var facts=V.oracle?.[(card.n||"").toLowerCase()];
  var rule=facts?.oracle_text||card.ot||"";
  var roles=Ce(card).filter(role=>_e[role]);
  var evidence=kaaliaPayloadEvidence(card,deck,rule);
  if(card.s==="ancient-gold-dragon"&&evidence.includes("Faerie Dragons")){
    roles=[...new Set(["token","finisher",...roles])];
  }
  if(!evidence&&deck.cmd.includes(card.s))evidence="Your commander.";
  if(!evidence&&bt(card))evidence="Counts toward this deck’s effective lands.";
  if(!evidence&&(card.mdfcLand||card.layout==="modal_dfc"&&/\bLand\b/.test(er(card)))){
    evidence="Its land face counts toward your effective lands. You can choose the other face when you need its spell.";
  }
  if(!evidence&&card.note&&(deck.kind==="sample"||deck.kind==="test"))evidence=card.note;
  if(!evidence&&roles.length)evidence="Detected from its rules text: "+roles.slice(0,3).map(role=>_e[role].toLowerCase()).join(", ")+".";
  return {roles,evidence};
}
function recordAnalysisEvidence(deck,result){
  var cards=Ve(deck.cards,deck).map(row=>row.c);
  var cardsById=Object.fromEntries(cards.map(card=>[card.s,deckCardEvidence(card,deck)]));
  var candidates=result.synergyCandidates||[];
  var candidateEvidence=Object.fromEntries(candidates.map(candidate=>{
    var card=upgradeEvidenceCard(candidate);
    return [candidate.name,card?.tl?upgradeDeckEvidence(card,deck,cards):""];
  }));
  return {version:1,cards:cardsById,candidates:candidateEvidence};
}
function upgradeRoleEvidence(card,roleKeys){
  const roles=(roleKeys??Ce(card)).filter(role=>_e[role]).map(role=>_e[role].toLowerCase());
  const text=(card.ot||"").replace(/\([^)]*\)/g,"");
  if(/(?:^|[.,;:\n]\s*|\byou\s+)(?:may )?draw (?:a|one|two|three|four|\d+) cards?\b|\byou gain [^.;\n]+? and draw (?:a|one|two|three|four|\d+) cards?\b/i.test(text))roles.push("card draw");
  if(/\byou gain (?:a|one|two|three|four|\d+|X) life\b/i.test(text))roles.push("lifegain");
  const protection=/\b(?:hexproof|indestructible|protection from|phase out)\b/i;
  const boardProtection=/(?:creatures|permanents) you control[^.\n]{0,100}\b(?:gain|have|phase out)\b[^.\n]{0,120}/gi;
  if([...text.matchAll(boardProtection)].some(match=>protection.test(match[0])))roles.push("board protection");
  if(/if this spell was kicked[^.]*each creature target player controls phases out/i.test(text))roles.push("kicked mass phasing");
  if(/choose a creature type[.\s]+destroy all creatures that aren.t of the chosen type/i.test(text))roles.push("creature-type board wipe");
  if(/whenever a token you control enters[^.]*you gain/i.test(text))roles.push("life gain from token entries");
  if(/creature attacking causes a triggered ability[^.]*triggers an additional time/i.test(text))roles.push("doubled attack triggers");
  if(/beginning of each combat[^.]*untap equipped creature/i.test(text))roles.push("untap each combat");
  if(/player draws X cards[^.]*creatures they control of the chosen type/i.test(text))roles.push("creature-type draw");
  if(/destroy all tapped creatures/i.test(text))roles.push("tapped-creature sweep");
  if(/(?:can.t|cannot) cast more than one noncreature spell each turn/i.test(text))roles.push("one noncreature spell per turn");
  if(/(?:can.t|cannot) cast more than one spell each turn/i.test(text))roles.push("one spell per turn");
  if(/(?:can.t|cannot) cast spells from anywhere other than their hands/i.test(text))roles.push("casting from outside the hand is restricted");
  if(/spells[^.\n]{0,70}cost[^.\n]{0,35}more to cast/i.test(text))roles.push("spell tax");
  if(/\bEquipment\b/.test(card.tl||""))roles.push("Equipment");
  if(/(?:sacrifice (?:another|a) (?:creature|artifact):)/i.test(text)&&/\b(?:Creature|Artifact|Enchantment)\b/.test(card.tl||""))roles.push("repeatable sacrifice outlet");
  if(/\b(?:create|target player creates)\b[^.\n]*\bZombie\b[^.\n]*\btokens?\b/i.test(text))roles.push("Zombie token production");
  if(/\btarget creature gets -[0-9X]+\/-[0-9X]+[^.\n]*\bfor each Zombie\b/i.test(text))roles.push("removal","scaling Zombie removal");
  return [...new Set(roles)];
}
function upgradeDeathDraw(card){
  return /(?:^|\n)Whenever [^.\n]*creatures?[^.\n]*die(?:s)?[^.\n]*draw (?:a|one|two|three|four|\d+) cards?/i.test(card.ot||"");
}
function earlyUpgradeDeathDraw(card){
  return card.mv<=3&&upgradeDeathDraw(card);
}
function earlyUpgradeDeathDrawCount(deck,quantities){
  return Ve(quantities,deck).filter(({c})=>!deck.cmd.includes(c.s)&&earlyUpgradeDeathDraw(c)).length;
}
function upgradePairEvidence(out,incoming,deck,run){
  const rolesFor=card=>{
    const roles=upgradeRoleEvidence(card,run?.evidence?.cards?.[card.s]?.roles);
    if(upgradeDeathDraw(card))roles.push("card draw","card draw on creature deaths");
    return new Set([...roles,...(deck?upgradePlanRoles(card,deck,roles):[])]);
  };
  const outRoles=rolesFor(out),inRoles=rolesFor(incoming);
  const retained=[...outRoles].filter(role=>inRoles.has(role));
  const lost=[...outRoles].filter(role=>!inRoles.has(role));
  const gained=[...inRoles].filter(role=>!outRoles.has(role));
  const bothDeathDraw=retained.includes("card draw on creature deaths");
  const earlyDeathDrawLoss=earlyUpgradeDeathDraw(out)&&!earlyUpgradeDeathDraw(incoming);
  return {outRoles,retained,lost,gained,bothDeathDraw,earlyDeathDrawLoss};
}
function upgradeRoleCoverage(pair,run){
  const coreRoles={"card draw":"draw",ramp:"ramp",protection:"protection",removal:"removal",
    "board wipe":"wipe",counterspell:"counter",recursion:"recursion"};
  const counts=run?.engine?.roleCounts||{};
  const targets=run?.engine?.roleTargets||{};
  const changes=(roles,delta)=>roles.flatMap(role=>{
    const key=coreRoles[role];
    const count=counts[key],target=targets[key];
    return Number.isFinite(count)&&Number.isFinite(target)&&target>0&&count+delta>=0?
      [{role,count,target,after:count+delta}]:[];
  });
  return {added:changes(pair.gained,1),removed:changes(pair.lost,-1)};
}
function upgradeCoverageReason(coverage){
  const improves=coverage.added.filter(({count,target})=>count<target);
  const weakens=coverage.removed.filter(({after,target})=>after<target);
  const describe=({role,count,after,target})=>role+" ("+count+" → "+after+", plan target "+target+")";
  return [
    improves.length?"Builds up "+ne(improves.map(describe))+".":"",
    weakens.length?"Leaves the deck short on "+ne(weakens.map(describe))+".":""
  ].filter(Boolean).join(" ");
}
function upgradeSwapTrade(swap,run,deck){
  const pair=upgradePairEvidence(swap.out,swap.inC,deck,run);
  const {outRoles,retained,lost,gained,bothDeathDraw}=pair;
  const otherRetained=retained.filter(role=>!bothDeathDraw||!["card draw","card draw on creature deaths"].includes(role));
  const mana=Number.isFinite(swap.out.mv)&&Number.isFinite(swap.inC.mv)&&swap.out.mv!==swap.inC.mv?
    "Mana value "+swap.out.mv+" → "+swap.inC.mv+".":"";
  const costsLife=card=>/\b(?:you )?lose (?:1|one) life/i.test(card.ot||"");
  const draw=bothDeathDraw?"Both draw on creature deaths."+
    (costsLife(swap.out)&&!costsLife(swap.inC)?" The incoming draw trigger has no life cost.":""):"";
  return [
    draw,mana,upgradeCoverageReason(upgradeRoleCoverage(pair,run)),
    gained.length?"Adds "+ne(gained)+".":"",
    lost.length?"The addition has no matching tag for "+ne(lost)+".":"",
    otherRetained.length?"Both cards are tagged for "+ne(otherRetained)+".":"",
    !outRoles.size?"Cut role needs review.":""
  ].filter(Boolean).join(" ");
}
function upgradeRecursionAbility(card){
  return (card.ot||"").split("\n").find(line=>/return this card from your graveyard to the battlefield/i.test(line));
}
function upgradeRecursionRequirement(card){
  return /^[Ww]hen(?:ever)? an? ([A-Z][a-z]+) (?:enters|you control dies)\b/.exec(
    upgradeRecursionAbility(card)||"")?.[1];
}
function graveyardSpellFuel(card,cards,cut){
  if(!/\bexile an instant or sorcery card from your graveyard:/i.test(upgradeRecursionAbility(card)||""))return null;
  return cards.filter(existing=>{
    if(existing.s===card.s||existing.s===cut)return false;
    const types=(existing.tl||"").split(" // ");
    // In the graveyard, only split cards have both halves' characteristics.
    return (existing.layout==="split"?types:types.slice(0,1))
      .some(type=>/^(?:[A-Za-z]+ )*(?:Instant|Sorcery)\b/.test(type));
  });
}
function supportsUpgradeRecursion(card,cards,cut){
  const fuel=graveyardSpellFuel(card,cards,cut);
  if(fuel&&!fuel.length)return false;
  const type=upgradeRecursionRequirement(card);
  if(!type)return true;
  const subtype=new RegExp("\\b"+type+"\\b");
  const token=new RegExp("\\bcreate\\b[^.\\n]*\\b"+type+"\\b[^.\\n]*\\btokens?\\b","i");
  return cards.some(existing=>existing.s!==card.s&&existing.s!==cut&&(
    existing.tl?.split(" — ").slice(1).some(part=>subtype.test(part))||
    existing.kw?.some(keyword=>keyword==="Changeling")||
    token.test((existing.ot||"").replace(/\([^)]*\)/g,""))
  ));
}
function upgradeRecursionLosses(before,after,additions){
  const added=new Set(additions.map(card=>card.s));
  return after.filter(card=>
    !supportsUpgradeRecursion(card,after)&&
    (added.has(card.s)||supportsUpgradeRecursion(card,before)));
}
function preservesSwapRecursion(deck,cards,cut,add){
  const after=[...cards.filter(card=>card.s!==cut.s||deck.cards[cut.s]>1),add];
  return upgradeRecursionLosses(cards,after,[add]).length===0;
}
function upgradeCandidateEvidence(card,deck,cards,saved){
  return upgradeRecursionAbility(card)?upgradeDeckEvidence(card,deck,cards):
    saved??upgradeDeckEvidence(card,deck,cards);
}
function cardsDoubleCommanderDeaths(rule){
  return /creature dying causes a triggered ability[^.]+an additional time/i.test(rule);
}
function upgradeDeckEvidence(card,deck,cards){
  if(cardsDoubleCommanderDeaths(card.ot||"")&&deck.cmd.some(id=>id.startsWith("sephiroth-fabled-soldier")))return "Doubles Sephiroth’s death trigger while he’s equipped.";
  var proof=homeDeckEvidence(card,deck,cards);
  if(proof)return proof;
  var rule=card.ot||"";
  if(card.s==="skullclamp"&&/equipped creature gets \+1\/-1\.\s+Whenever equipped creature dies, draw two cards/i.test(rule)){
    var dragon=cards.find(item=>item.s==="ancient-gold-dragon");
    if(dragon&&/1\/1 blue Faerie Dragon creature tokens/i.test(V.oracle?.[dragon.n.toLowerCase()]?.oracle_text||dragon.ot||"")){
      return "Turns Ancient Gold Dragon’s 1/1 Faerie Dragons into two cards each as you equip them and they die.";
    }
  }
  if(deck.cmd.includes("cloud-ex-soldier")&&cards.filter(item=>/\bEquipment\b/.test(item.tl||"")).length>=4){
    if(/\bEquipment\b/.test(card.tl||"")&&/\bequip\b/i.test(rule)){
      return "Equips another attacker, which can add a card to Cloud’s attack trigger.";
    }
    if(/\b(?:whenever (?:an|one or more) equipped creatures? you control attacks?|Equipment you control have|equipped creature you control gets)\b/i.test(rule)){
      return "Works with the Equipment already in Cloud’s deck. Check the quoted ability for its trigger or target.";
    }
  }
  var zombies=cards.filter(item=>/\bCreature\b[^/]*—[^/]*\bZombie\b/.test(item.tl||""));
  if((deck.cmd.includes("ghoulcaller-gisa")||zombies.length>=8)&&
    /whenever a player loses life during your turn[^.]*create[^.]*Zombie creature tokens/i.test(rule)){
    const drains=cards.filter(item=>item.s!==card.s&&/\b(?:each opponent|target opponent) loses? (?:life|[0-9X]+ life)/i.test(item.ot||""));
    if(drains.length)return "Life loss from "+ne(drains.slice(0,2).map(item=>item.n))+
      " on your turn can make tapped Zombies once that turn."+
      (deck.cmd.includes("ghoulcaller-gisa")?" Gisa can sacrifice one of those tapped tokens.":"");
  }
  if(/draw a card for each sin counter[^.]*you lose 1 life for each card in your hand/i.test(rule)){
    const lifegain=cards.filter(item=>item.s!==card.s&&/\byou gain (?:(?:[0-9X]+|that much) life|life equal to)|\blifelink\b/i.test((item.ot||"")+" "+(item.kw||[]).join(" ")));
    if(lifegain.length>=2)return "Conditional draw engine. "+ne(lifegain.slice(0,2).map(item=>item.n))+" can help replenish life. After drawing, you lose 1 life for each card in hand.";
  }
  if(zombies.length>=8&&/\b(?:other Zombie(?: creatures|s) you control|another Zombie you control dies|for each Zombie on the battlefield|you cast a Zombie spell|another Zombie enters)\b/i.test(rule)){
    return "Its Zombie payoff works with "+ne(zombies.slice(0,2).map(item=>item.n))+" and the rest of this deck’s Zombie package.";
  }
  const returnAbility=upgradeRecursionAbility(card);
  if(returnAbility){
    if(!supportsUpgradeRecursion(card,cards))return "";
    const outlets=cards.filter(item=>item.s!==card.s&&/sacrifice (?:a|another) creature:/i.test(item.ot||""));
    if(outlets.length){
      const fuel=graveyardSpellFuel(card,cards);
      return returnAbility+" Once it returns, "+outlets[0].n+" can sacrifice it."+
        (fuel?" This list has "+fuel.length+" instant or sorcery "+(fuel.length===1?"card":"cards")+" that can fuel the return once in your graveyard.":"");
    }
  }
  if(/\bsacrifice (?:a|another) creature:/i.test(rule)){
    var payoffs=cards.filter(item=>/whenever (?:another|a|one or more) (?:creatures?|Zombies?)(?: you control)? die(?:s)?/i.test(item.ot||""));
    if(payoffs.length>=2)return "A sacrifice outlet for death triggers from "+ne(payoffs.slice(0,2).map(item=>item.n))+".";
    if(deck.cmd.includes("ghoulcaller-gisa")&&zombies.length>=8)return "An extra sacrifice outlet for the Zombie tokens Ghoulcaller Gisa creates.";
  }
  return "";
}
function comboDeckEntries(deck,quantities,addition){
  return Object.entries(quantities).flatMap(([id,qty])=>{
    if(!(qty>0))return [];
    const card=addition?.s===id?addition:ee(id);
    return card?[{card,qty,board:"main",commander:deck.cmd.includes(id)}]:[];
  });
}
function upgradeComboIssues(deck,before,after,addition){
  if(h.prefs.noInfinite===false)return [];
  const variants=EvercraftComboCheck.introducedComboVariants(
    comboDeckEntries(deck,before),comboDeckEntries(deck,after,addition));
  if(variants.length)return variants.map(variant=>
    "Introduces a listed combo setup: "+variant.cards.join(" + ")+". Check its conditions before play.");
  // Keep the earlier warning for likely Gravecrawler setups outside the reviewed variants.
  const knownRisk=["phyrexian-altar","warren-soultrader"].some(outlet=>
    after.gravecrawler>0&&after[outlet]>0&&!(before.gravecrawler>0&&before[outlet]>0));
  return knownRisk?["Introduces a Gravecrawler recursion risk. Check the additional pieces and conditions."]:[];
}
function upgradePlanRoles(card,deck,roles=upgradeRoleEvidence(card)){
  const rule=card.ot||"";
  const result=[];
  if(deck.cmd.includes("gandalf-the-white")){
    if(roles.includes("kicked mass phasing"))result.push("kicked mass phasing");
    if(roles.includes("life gain from token entries")&&/draw a card/i.test(rule))result.push("token-triggered life and draw");
  }
  if(deck.cmd.includes("kaalia-of-the-vast")&&roles.includes("doubled attack triggers"))result.push("doubled attack triggers");
  if(deck.cmd.includes("ghoulcaller-gisa")){
    if(roles.includes("untap each combat"))result.push("untap each combat");
    if(roles.includes("creature-type draw"))result.push("creature-type draw");
    if(roles.includes("Zombie token production"))result.push("Zombie token production");
    if(roles.includes("scaling Zombie removal"))result.push("scaling Zombie removal");
  }
  if(deck.cmd.some(id=>id.startsWith("sephiroth-fabled-soldier"))){
    if(cardsDoubleCommanderDeaths(rule))result.push("additional commander death triggers");
    if(/whenever [^.\n]*creatures?[^.\n]*die(?:s)?[^.\n]*draw/i.test(rule))result.push("card draw on creature deaths");
    if(/(?:at the beginning of [^.\n]*(?:upkeep|end step)|whenever [^.\n]*dies)[^.\n]*create[^.\n]*creature token/i.test(rule))result.push("repeatable sacrifice fodder");
  }
  if(deck.cmd.includes("cloud-ex-soldier")&&roles.includes("tapped-creature sweep"))result.push("tapped-creature sweep");
  if(deck.cmd.includes("pantlaza-sun-favored")&&/costs? [^.]+ less to cast if it targets a Dinosaur[^.]*\./i.test(rule)&&/fights target creature/i.test(rule))result.push("discounted Dinosaur fight");
  if(deck.cmd.includes("ellivere-of-the-wild-court")&&/whenever an Aura you control enters[^.]*draw/i.test(rule))result.push("Aura-entry draw");
  if(deck.cmd.includes("kasla-the-broken-halo")&&/whenever this creature becomes tapped[^.]*draw/i.test(rule))result.push("draw when tapped for convoke");
  if(deck.cmd.includes("kasla-the-broken-halo")&&/^convoke\b/im.test(rule))result.push("convoke spell");
  if(deck.cmd.includes("hakbal-of-the-surging-soul")){
    if(/other Merfolk (?:creatures )?you control get \+1\/\+1/i.test(rule))result.push("Merfolk lord");
    if(/creatures you control with \+1\/\+1 counters on them can't be blocked/i.test(rule))result.push("evasion for creatures with counters");
  }
  if(deck.cmd.includes("pantlaza-sun-favored")&&/other Dinosaurs you control have haste/i.test(rule))result.push("haste for Dinosaurs");
  if(deck.cmd.includes("ellivere-of-the-wild-court")&&/whenever an enchantment you control enters[^.]*draw/i.test(rule))result.push("enchantment-entry draw");
  if(deck.cmd.some(id=>id==="ghoulcaller-gisa"||id==="temmet-naktamuns-will")){
    if(/other Zombie(?: creatures)?(?: you control)? (?:get|have)/i.test(rule))result.push("Zombie lord");
    if(/whenever [^.]*Zombie[^.]*dies[^.]*draw/i.test(rule))result.push("Zombie death draw");
  }
  return result;
}
function allowedUpgradeCandidate(candidate,add,deck,colors,ownedOracleIds){
  return !!add?.tl&&add.legal==="legal"&&!deck.cards[add.s]&&!(add.oid&&ownedOracleIds.has(add.oid))&&!candidate.preview&&!add.preview&&
    Array.isArray(add.ci)&&add.ci.every(color=>colors.includes(color))&&
    !(h.prefs.noInfinite!==false&&candidate.flags?.includes("incidental-combo"));
}
function upgradeEvidenceRows(deck,run){
  var protectedCards=new Set(deck.protect||[]);
  var colors=Ft(deck.cmd.map(ee).filter(Boolean));
  const cards=Ve(deck.cards,deck).map(row=>row.c);
  const ownedOracleIds=new Set(cards.map(card=>card.oid).filter(Boolean));
  const earlyDrawEngines=earlyUpgradeDeathDrawCount(deck,deck.cards);
  const coreRoles={ "card draw":"draw", ramp:"ramp", protection:"protection", removal:"removal",
    "board wipe":"wipe", counterspell:"counter", recursion:"recursion" };
  const roleCounts=run.engine?.roleCounts||{};
  const roleTargets=run.engine?.roleTargets||{};
  const lostRoleCost=roles=>roles.reduce((cost,role)=>{
    const key=coreRoles[role];
    if(!key)return cost;
    const count=roleCounts[key],target=roleTargets[key];
    return cost+(Number.isFinite(count)&&Number.isFinite(target)&&count<=target ? .7 : .35);
  },0);
  const preservesEarlyDraw=(cut,add)=>earlyDrawEngines>2||!earlyUpgradeDeathDraw(cut)||earlyUpgradeDeathDraw(add);
  if(run.engine?.synergyEvidenceVersion!==2)return (run.upgrades||run.engine?.upgrades||[]).filter(option=>{
    const cut=Cn(option.cut),add=Cn(option.add);
    if(!cut?.tl||!(deck.cards[cut.s]>0)||deck.cmd.includes(cut.s)||
      protectedCards.has(cut.s)||protectedCards.has(cut.n)||
      !allowedUpgradeCandidate(option,add,deck,colors,ownedOracleIds)||
      !preservesSwapRecursion(deck,cards,cut,add)||
      Number.isFinite(option.afterBracket)&&option.afterBracket>run.bracket)return false;
    const cutRoles=upgradePlanRoles(cut,deck,upgradeRoleEvidence(cut,run.evidence?.cards?.[cut.s]?.roles));
    const addRoles=upgradePlanRoles(add,deck,upgradeRoleEvidence(add));
    if(cutRoles.some(role=>!addRoles.includes(role))||!preservesEarlyDraw(cut,add))return false;
    const after={...deck.cards,[cut.s]:deck.cards[cut.s]-1,[add.s]:1};
    return !upgradeComboIssues(deck,deck.cards,after,add).length;
  });
  return (run.engine.synergyCandidates||[]).flatMap(function(candidate){
    var add=upgradeEvidenceCard(candidate);
    if(!allowedUpgradeCandidate(candidate,add,deck,colors,ownedOracleIds))return [];
    const deckEvidence=upgradeCandidateEvidence(add,deck,cards,run.evidence?.candidates?.[candidate.name]);
    const oracle=candidate.oracle||add.ot?.split("\n").find(line=>line.length>20)||"";
    return [candidate,...(candidate.alternatives||[])].flatMap(function(option){
      var cut=Cn(option.cut);
      if(!cut?.tl||!deck.cards[cut.s]||deck.cmd.includes(cut.s)||protectedCards.has(cut.s)||
        protectedCards.has(cut.n)||!Number.isFinite(option.afterBracket)||option.afterBracket>run.bracket||
        !Number.isFinite(option.delta)||option.delta<=0||
        !preservesSwapRecursion(deck,cards,cut,add))return [];
      const cutRoles=upgradeRoleEvidence(cut,run.evidence?.cards?.[cut.s]?.roles);
      const addRoles=upgradeRoleEvidence(add);
      if((deck.cmd.includes("gandalf-the-white")||deck.plan==="stax")&&cutRoles.some(role=>
        (role==="one spell per turn"||role==="one noncreature spell per turn"||role==="casting from outside the hand is restricted"||role==="spell tax")&&
        !addRoles.includes(role)))return [];
      const planRoles=upgradePlanRoles(add,deck,addRoles);
      if(upgradePlanRoles(cut,deck,cutRoles).some(role=>!planRoles.includes(role)))return [];
      const pair=upgradePairEvidence(cut,add,deck,run);
      if(earlyDrawEngines<=2&&pair.earlyDeathDrawLoss)return [];
      const coverage=upgradeRoleCoverage(pair,run);
      if(coverage.removed.some(({after})=>after===0))return [];
      const fillsGap=coverage.added.some(({count,target})=>count<target);
      const cheaperRole=pair.retained.length>0&&!pair.lost.length&&add.mv<cut.mv;
      const rank=option.delta - lostRoleCost(pair.lost) - (pair.earlyDeathDrawLoss ? .5 : 0);
      var after={...deck.cards,[cut.s]:deck.cards[cut.s]-1,[add.s]:1};
      if(upgradeComboIssues(deck,deck.cards,after,add).length)return [];
      if(!te[add.s]||!te[add.s].tl)te[add.s]=add;
      const recheckEvidence=deck.cards[cut.s]===1&&(deckEvidence.includes(cut.n)||graveyardSpellFuel(add,cards)!==null);
      const evidence=recheckEvidence?upgradeDeckEvidence(add,deck,cards.filter(card=>card.s!==cut.s)):deckEvidence;
      if(rank<=0&&!evidence&&!fillsGap&&!cheaperRole)return [];
      return [{add:add.n,cut:cut.n,delta:option.delta,rank,afterScore:option.afterScore,
        afterBracket:option.afterBracket,reason:oracle,
        evidence:evidence||(fillsGap?"Adds support for a role your plan is short on.":
          cheaperRole?"Keeps the same detected roles at a lower mana value.":
          "The model estimates a score increase."+(oracle?" "+oracle:"")),
        hasDeckEvidence:!!(evidence||fillsGap||cheaperRole),planFit:!!(candidate.planFit||evidence||fillsGap),
        primary:option===candidate,candidate:candidate}];
    });
  }).sort((a,b)=>Number(b.hasDeckEvidence)-Number(a.hasDeckEvidence)||b.rank-a.rank||b.delta-a.delta||Number(b.primary)-Number(a.primary)||a.add.localeCompare(b.add)||a.cut.localeCompare(b.cut));
}
const synergyFitsCache=new WeakMap();
const upgradeResultsCache=new WeakMap();
function analysisSynergyFits(deck,run){
  const policy=h.prefs.noInfinite!==false;
  const cached=synergyFitsCache.get(run);
  if(cached?.policy===policy&&cached.deck===deck&&cached.source===run.engine?.synergyFits&&cached.swaps===run.engine?.synergyCandidates&&cached.catalog===(run.recommendations?null:recommendationCardMap))return cached.results;
  var cards=Ve(deck.cards,deck).map(row=>row.c);
  var colors=Ft(deck.cmd.map(ee).filter(Boolean));
  const ownedOracleIds=new Set(cards.map(card=>card.oid).filter(Boolean));
  var seen=new Set();
  var results=[];
  var directFits=new Set(run.engine?.synergyFits||[]);
  var pool=[...directFits,...(run.engine?.synergyCandidates||[])];
  for(var candidate of pool){
    var add=upgradeEvidenceCard(candidate);
    if(!allowedUpgradeCandidate(candidate,add,deck,colors,ownedOracleIds)||seen.has(add.oid||add.s)||!supportsUpgradeRecursion(add,cards)||
      upgradeComboIssues(deck,deck.cards,{...deck.cards,[add.s]:1},add).length)continue;
    var roles=Ce(add);
    if(run.bracket<4&&(roles.includes("mld")||roles.includes("extra")&&cards.some(card=>Ce(card).includes("extra"))))continue;
    if(isDeckGameChanger(add,deck)&&(run.bracket<3||run.bracket===3&&run.engine?.gcCount>=3))continue;
    const evidence=upgradeCandidateEvidence(add,deck,cards,run.evidence?.candidates?.[candidate.name]);
    if(!evidence&&!directFits.has(candidate))continue;
    if(!te[add.s]||!te[add.s].tl)te[add.s]=add;
    results.push({...candidate,filterCard:add,planFit:!!(candidate.planFit||evidence||directFits.has(candidate)),oracle:evidence||"Estimated plan fit: "+(candidate.oracle||add.ot?.split("\n").find(Boolean)||add.faces?.find(face=>face.ot)?.ot||add.tl)});
    seen.add(add.oid||add.s);
  }
  results.sort((a,b)=>Number(a.oracle.startsWith("Estimated plan fit:"))-Number(b.oracle.startsWith("Estimated plan fit:")));
  synergyFitsCache.set(run,{deck,policy,source:run.engine?.synergyFits,swaps:run.engine?.synergyCandidates,catalog:run.recommendations?null:recommendationCardMap,results});
  return results;
}
function topUpgradeSwaps(swaps){
  var cuts=new Set(),adds=new Set(),top=[];
  for(var swap of swaps){
    if(cuts.has(swap.out.s)||adds.has(swap.inC.oid||swap.inC.s))continue;
    cuts.add(swap.out.s);
    adds.add(swap.inC.oid||swap.inC.s);
    top.push(swap);
    if(top.length===5)break;
  }
  // Keep distinct cuts where possible. Multiple alternatives for the same cut are
  // useful individually, and the batch preview still disallows applying both.
  for(const swap of swaps){
    if(top.length===5)break;
    if(adds.has(swap.inC.oid||swap.inC.s))continue;
    adds.add(swap.inC.oid||swap.inC.s);
    top.push(swap);
  }
  return top;
}
function Hl(e){e=e||E;if(Ht(e)!=="current")return null;var t=ue(e);if(!t||!(t.upgrades||t.engine&&t.engine.upgrades))return null;
  const source=t.engine?.synergyCandidates;
  if(t.engine?.recommendationFilterVersion!==1)return analyzedUpgradeResult(e,t);
  const cached=upgradeResultsCache.get(t);
  if(cached?.deck===e&&cached.source===source&&cached.evidence===t.evidence&&cached.catalog===(t.recommendations?null:recommendationCardMap)&&cached.policy===h.prefs.noInfinite)return cached.result;
  const result=analyzedUpgradeResult(e,t);
  upgradeResultsCache.set(t,{deck:e,source,evidence:t.evidence,catalog:t.recommendations?null:recommendationCardMap,policy:h.prefs.noInfinite,result});
  return result;
}
function analyzedUpgradeResult(e,t){var n=upgradeEvidenceRows(e,t),a=n.map(function(r,s){var i=Cn(r.cut),l=r.candidate?upgradeEvidenceCard(r.candidate):Cn(r.add),c=r.delta!=null&&isFinite(Number(r.delta));return{out:i,inC:l,d:c?Number(r.delta):null,after:{score:c&&r.afterScore!=null?r.afterScore:t.score,bracket:c&&r.afterBracket!=null?r.afterBracket:t.bracket},sec:"plan",lowers:!!(c&&r.afterBracket!=null&&r.afterBracket<t.bracket),fw:r.reason||"",ft:"",evidence:r.evidence||"",checked:!0,engine:!0,planFit:r.planFit,alts:[]}}).filter(function(r){return r.out&&r.inC});return{valid:!0,engine:!0,base:{score:t.score,bracket:t.bracket,key:t.key,valid:!0},list:a,top:topUpgradeSwaps(a),feed:[],key:t.key+"|engine|"+(t.engineCommit||"")}}function Ul(e,t,n){for(var a=[],r=!1,s=String(t||"").split(" // ")[0],i=0;i<e.length;i++){var l=e[i]&&e[i].name||"";if(!r&&(l===t||l.split(" // ")[0]===s)){r=!0;continue}a.push(e[i])}var c=V.oracle&&(V.oracle[String(n).toLowerCase()]||V.oracle[String(n).split(" // ")[0].toLowerCase()]),u=c||Vs(Cn(n));return u&&a.push(u),{cards:a,removed:r,add:!!u}}function Gl(e){e=e||E;var t=ue(e),n=t&&(t.engine||null);if(!n||!V.ready||!globalThis.Evercraft||!Evercraft.analyze)return;var a=n.upgrades||t.upgrades||[];if(!a.length||a.every(function(p){return p.delta!=null&&isFinite(Number(p.delta))})||n._deltaState==="running")return;n._deltaState="running";var r=$s(e.cards,e),s=n.score,i=Ae(e),l=0,c=performance&&performance.now?performance.now():Date.now();function u(p){n._deltaState=p||"done",t&&(t.engine=n,t.upgrades=a),P(),typeof M!="undefined"&&E&&E.id===e.id&&(M.base==="upgrades"||M.base==="analysis"||M.base==="deck")&&typeof H=="function"&&H(!0),window.__ec&&(window.__ec.upgradeDeltas=a.map(function(y){return{add:y.add,cut:y.cut,delta:y.delta}}))}function d(p){try{for(;l<a.length;){if(a[l].delta!=null&&isFinite(Number(a[l].delta))){l++;continue}var y=p&&typeof p.timeRemaining=="function"?p.timeRemaining():50;if(l>0&&y<8){f();return}var v=performance&&performance.now?performance.now():Date.now();if(v-c>2e3){u("partial");return}var g=a[l],w=Ul(r,g.cut,g.add);if(!w.removed||!w.add||w.cards.length!==r.length){l++;continue}var k=Ks(w.cards,e);g.delta=Math.round((k.score-s)*10)/10,g.afterScore=k.score,g.afterBracket=k.bracket,l++}u("done")}catch(C){u("error")}}function f(){window.requestIdleCallback?requestIdleCallback(d,{timeout:400}):setTimeout(function(){d({timeRemaining:function(){return 50}})},0)}f()}function Js(){
  var deck=E;
  if(Ht(deck)!=="current")return;
  if(M.base!=="upgrades")warmDeckRecommendations(deck,true);
  if(V.ready&&!ue(deck).evidence&&!ue(deck).engine?._deltaState)Gl(deck);
}
function Yl(){
  const run=Ht()==="current"?ue():null;
  const proof=run?.engine?.scoreEvidence;
  const plan=run?.engine?.plan?.label;
  const parts=proof?.parts||[];
  const opening=proof?.openingLands;
  const percent=value=>new Intl.NumberFormat(undefined,{style:"percent",maximumFractionDigits:1}).format(value);
  const rows=parts.map(part=>'<li><div class="score-proof-heading"><strong>'+o(part.title)+'</strong><span class="n">'+
    part.points.toFixed(1)+' / '+part.max+'</span></div><meter aria-label="'+o(part.title)+'" min="0" max="'+part.max+
    '" value="'+part.points+'"></meter><p class="prose">'+o(part.detail)+'</p><p class="credit">'+o(analysisScoreReview[part.id]?.action||"")+'</p></li>').join("");
  le('<div class="pk-head"><div><h3>How it’s scored</h3><small>EverCraft Score</small></div><button class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div>'+
    '<p class="prose">The score measures how the saved list supports its plan. Play decisions, matchups and pod dynamics shape actual results. Commander Bracket is assessed separately.</p>'+
    (rows?'<h4 class="score-proof-summary">'+run.score.toFixed(1)+' / 100'+(plan?' · '+o(plan):'')+'</h4>'+
      (run.incomplete?'<p class="credit">Card data was incomplete for this run. Rerun online for the best available coverage.</p>':'')+
      '<details class="analysis-disclosure"><summary>Component evidence</summary><ul class="score-proof-list">'+rows+'</ul></details><p class="prose">Deck tension deduction '+proof.tensionPenalty.toFixed(1)+
      ' points. Component values are rounded for display.</p>'+
      (proof.tensions?.length?'<ul class="score-proof-list">'+proof.tensions.map(tension=>'<li>'+o(tension)+'</li>').join('')+'</ul>':''):
      '<p class="prose">Run analysis to capture the six component scores for this list.</p>')+
    (opening?'<h4 class="score-proof-summary">Opening mana</h4><p class="prose">'+opening.lands+' lands + '+opening.modalLands+
      ' spell-front land MDFCs in your '+opening.library+'-card library.</p><ul class="score-proof-list">'+
      '<li class="score-proof-heading"><span>Zero or one land option</span><strong>'+percent(opening.atMostOne)+'</strong></li>'+
      '<li class="score-proof-heading"><span>Five or more land options</span><strong>'+percent(opening.atLeastFive)+'</strong></li></ul>'+
      '<p class="credit">Random first seven cards before mulligans. Each land face is counted as an option. Colors, tapped lands and ramp are outside these two probabilities.</p>':''),"score-proof-sheet");
}
function Vl(e,t,registry){t=t||E;var n=[];for(var a in e)if(e[a]){var r=t===E&&F[a]||(registry?N.cards[a]||deckSaveValue(registry,a)||te[a]:ee(a));n.push({c:r,name:r?r.n:a,q:e[a],zone:t.cmd.indexOf(a)>-1?"cmd":"main"})}return n}function Ve(e,t){t=t||E;var n=[];for(var a in e)if(e[a]){var r=t===E&&F[a]||ee(a);r&&n.push({c:r,q:e[a]})}return n}function Ae(e){return e=e||E,e.cmd.map(function(t){var n=ee(t);return n?n.n:t})}function de(e,t,registry){return t=t||E,ta(Vl(e,t,registry))}function En(e){var t=[];for(var n in e)if(e[n]){var a=ee(n);if(!a)return null;if(N.sample[n]===void 0){if(!a.combos)return null;t=t.concat(a.combos)}}return N.combosBase.concat(t)}function $e(e,t){t=t||E;var n=de(e,t);if(!n.ok)return{valid:!1,fix:n.fix,issues:n.issues,count:n.count};var a=Ve(e,t),r=wn(a,Ae(t))+"|"+(t.plan||"auto")+"|"+gt;if(quickAnalysisCache.has(r))return quickAnalysisCache.get(r);
  var s=ra(a,Ae(t),{validation:n,plan:t.plan||null,combos:En(e)});
  s.ckey=r;
  quickAnalysisCache.set(r,s);
  if(quickAnalysisCache.size>40)quickAnalysisCache.delete(quickAnalysisCache.keys().next().value);
  return s}function ue(e){return (e||E)?.runs?.findLast(run=>run?.manual===true)||null}function $l(e){return e=e||E,e&&e.runs&&e.runs.length>1?e.runs[e.runs.length-2]:null}function it(e){e=e||E;var t=Ve(e.cards,e);return wn(t,Ae(e))+"|"+(e.plan||"auto")+"|"+gt}function Ht(e){if(e=e||E,!e||e.kind==="showcase")return"none";var t=de(e.cards,e);if(!t.ok)return"invalid";var n=ue(e);return n?n.key===it(e)&&(!n.inputsKey||n.inputsKey===analysisInputsKey(e))&&n.engine?.scoreEvidence?.version===currentScoreModel&&!gameChangerCatalogChanged(n)?"current":"stale":"none"}function Oe(e){var t=new Date(e),n=t.toLocaleDateString("en-US",{month:"short",day:"numeric",timeZone:"America/Chicago"}),a=t.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/Chicago"});return(n+", "+a+" CT").replace(/ /g,"\xA0")}var ot={running:!1},analysisReveal=null,analysisCompletion=null;function Kl(openResults){
  if(ot.running)return false;
  var deck=E,validation=de(deck.cards,deck),inputKey=analysisInputsKey(deck);
  if(Dt()){A("Save your deck changes before analyzing.",false);return false}
  if(!validation.ok){A(o(validation.fix),false);return false}

  analysisReveal=null;
  analysisCompletion=null;
  ot.running=true;
  ot.entryDeck=openResults?deck.id:null;
  if(openResults)location.hash="#/analysis/"+deck.id;
  var origin=location.hash;
  var previousToast=document.querySelector(".toast");
  if(previousToast?.textContent.startsWith("Analysis ready"))closeFloatingNotice({restore:false});

  const started=performance.now();
  function reportFailure(message,reason){
    recordDiagnostic("analysis."+reason);
    ot.running=false;
    ot.entryDeck=null;
    if(E===deck&&M.base==="analysis")H(true);
    var entry=document.getElementById("anbox");
    if(entry)entry.outerHTML=Vt();
    var rerun=document.getElementById("analysis-rerun");
    if(rerun){
      rerun.disabled=false;
      rerun.querySelector("span").textContent="Run again";
    }
    A(message,false);
  }

  const firstPaint=new Promise(resolve=>{
    if(!openResults||document.hidden){resolve();return}
    const fallback=setTimeout(resolve,120);
    requestAnimationFrame(()=>setTimeout(()=>{clearTimeout(fallback);resolve()},0));
  });
  firstPaint.then(()=>Promise.all([lr(),refreshGameChangerCatalog(),loadRecommendationCatalog({refresh:true}),refreshAnalysisReleases()])).then(function([,gameChangers,catalogReady]){
    if(h.decks[deck.id]!==deck||analysisInputsKey(deck)!==inputKey||(E===deck&&Dt())){
      reportFailure("The deck changed during analysis. Save your changes and run again.","input-changed");
      if(E===deck&&["analysis","upgrades"].includes(M.base))H(true);
      return;
    }
    const prior=ue(deck)?.recommendations;
    if(catalogReady===false||prior?.catalog&&prior.catalog!=="bundled"&&(!recommendationCatalogRevision||prior.catalog>recommendationCatalogRevision)||
       prior?.releases&&(!sharedReleaseFeed?.asOf||prior.releases>sharedReleaseFeed.asOf)){
      reportFailure("Couldn’t refresh recommendation data. Try Analyze again.","recommendation-data-unavailable");
      return;
    }
    var run;
    try{run=cr(deck,gameChangers)}
    catch(error){
      reportFailure("Couldn’t score this list ("+o(error.message)+").",error.name==="AnalysisSaveError"?"save-failed":"scoring-failed");
      return;
    }
    if(performance.now()-started>=4000)recordDiagnostic("analysis.completed-after-4s");

    ot.running=false;
    ot.entryDeck=null;
    if(E===deck)Y.batch=[];
    contributeAnalysis(deck,run);
    const roleLocal=location.protocol==="http:"&&["localhost","127.0.0.1"].includes(location.hostname);
    const roleHosted=location.origin==="https://evercrafting.github.io"&&location.pathname==="/evercraft-prototype/";
    if((roleLocal||roleHosted)&&navigator.globalPrivacyControl!==true&&run.manual&&!run.incomplete&&
       !["sample","showcase","test"].includes(deck.kind)){
      void import("./score-lab/role-stage-browser.mjs?v=2").then(({observeStageRole})=>
        observeStageRole({deck,run,oracleCardLookup:key=>{
          const card=ee(key);
          if(!card)return null;
          const name=(card.n||card.name||"").toLowerCase();
          return (card.oracle_id||card.oid)?card:(V.oracle?.[name]||V.oracle?.[name.split(" // ")[0]]||null);
        }})).catch(()=>{});
    }
    var message="Analysis ready · EverCraft Score "+run.score.toFixed(1)+" · Bracket "+run.bracket;
    var samePage=location.hash===origin;
    var showReveal=samePage&&(openResults||M.base==="analysis");
    if(showReveal)analysisReveal={id:deck.id,at:run.at,started:null};
    if(["analysis","deck","list","upgrades"].includes(M.base))H(true);
    else if(M.base==="home")updateHomeCardFeed();
    else if(M.base==="cards"&&document.getElementById("cq")?.value.trim().length<2)ts();
    if(!showReveal&&samePage)A(message,false);
    if(!showReveal)warmDeckRecommendations(deck,true);
  },function(error){
    const timedOut=error?.name==="AbortError"||error?.name==="TimeoutError";
    reportFailure(timedOut?"The scoring engine took too long to load. Try again.":"Couldn’t load the scoring engine. Try again.",
      timedOut?"dependency-timeout":"dependency-unavailable");
  });
  return true;
}function ia(e){e=e||E;var t=ue(e);if(!t)return null;if(t.engine||t.from==="engine")return Fl(t);var n=$e(t.list,Object.assign({},e,{cards:t.list}));return n.valid?n:null}function fr(e){var t=Ft(E.cmd.map(function(n){return ee(n)}).filter(Boolean));return(e.ci||[]).every(function(n){return t.indexOf(n)>-1})}function Jl(e){return!e.legal||e.legal==="legal"}function Xl(e){if(!e)return null;var t=typeof Se!="undefined"?Se[e.s]:null,n=e.legal,a=!!(e.preview||t&&t.status==="preview"||n==="pending_release"||n==="unknown_until_release"||n==="not_yet"),r=e.released||t&&t.released;if(!a&&r){var s=/^\d{4}-\d{2}-\d{2}/.test(r)?new Date(r.slice(0,10)+"T12:00:00Z"):new Date(r);!isNaN(s)&&s.getTime()>Date.now()&&(a=!0)}return a?{d:r}:null}function Xs(e){var t=e&&e.legal;if(t==="banned")return{k:"banned",t:"Banned"};if(t==="unverified")return{k:"notlegal",t:"Legality unverified"};var n=Xl(e);if(n){var a="Not yet legal";return n.d&&(a+=" (releases "+Ot(n.d)+")"),{k:"notlegal",t:a}}return t==="legal"||!t?{k:"legal",t:"Legal"}:{k:"notlegal",t:"Not legal"}}function Zs(e){var t=Xs(e);return'<span class="cmdleg '+t.k+'">Commander \xB7 '+o(t.t)+"</span>"}function Sn(e){var t=[];return E.cmd.indexOf(e.s)>-1||(fr(e)||t.push("Outside "+o(Ae()[0])+"\u2019s color identity"),Jl(e)||t.push(e.legal==="banned"?"Banned in Commander":"Not legal in Commander")),t}function Ut(e){return e===100?"100 / 100":e+" / 100 \xB7 "+(e>100?"cut "+(e-100):"add "+(100-e))}function pr(e,t,n,a){var r=b.qty[e]||0;t=Math.max(0,t),t!==r&&(b.hist.push({t:"q",s:e,prev:r}),b.qty[e]=t,n&&A(n,a!==!1),On(e))}function Qs(e,t){var n=F[e],a=b.qty[e]||0;if(n){if(t>0&&a>=Fe(n)){A(Fe(n)>1?o(n.n)+": a deck can have up to "+Fe(n)+" copies.":"Already in this deck. Commander decks are singleton.",!1);return}if(!(t<0&&a===0)){if(t<0&&E.cmd.indexOf(e)>-1){A("This is your commander. Change commanders from Deck settings.",!1);return}pr(e,a+t,t<0?a===1?o(n.n)+" cut from the deck":"Removed a copy of "+o(n.n):a===0?o(n.n)+" is back in":"Added a copy of "+o(n.n))}}}function mr(e,t){t=t||{};var n=F[e.s];if(n&&(b.qty[n.s]||0)>=Fe(n))return t.silent||A("Already in this deck. Commander decks are singleton.",!1),"dupe";n=Ga(e);var a=b.qty[n.s]||0;b.hist.push({t:"add",s:n.s,prev:a,prevPr:b.pr[n.s]||null}),b.qty[n.s]=a+1,b.base[n.s]===void 0&&(b.base[n.s]=0),t.pr&&(b.pr[n.s]=t.pr);var r=Sn(n),s=ke();return t.silent||A(r.length?'<b class="warn">'+o(n.n)+" added, with "+(r.length>1?"issues":"an issue")+":</b> "+o(r.join(". "))+".":"Added "+o(n.n)+" \xB7 "+Ut(s),!0),On(n.s,!0),"added"}function Zl(){var e=b.hist.pop();if(e?.t==="decklist-batch"){
  for(const {slug,count,printing} of e.rows){
    b.qty[slug]=count;
    if(printing!==undefined)b.pr[slug]=printing;else delete b.pr[slug];
  }
  if(M.base==="list")Pr(e.rows[0].slug,true);else On(e.rows[0].slug,true);
  ua();return;
}if(e?.t==="remove"){b.qty[e.s]=e.prev;if(e.pr!==undefined)b.pr[e.s]=e.pr;if(M.base==="list")updateDecklistMembership(e.s);else On(e.s,true);ua();return}if(!e){A("Nothing to undo",!1);return}e.t==="q"?b.qty[e.s]=e.prev:e.t==="add"?(b.qty[e.s]=e.prev,e.prevPr?b.pr[e.s]=e.prevPr:delete b.pr[e.s]):e.t==="pr"?e.prev?b.pr[e.s]=e.prev:delete b.pr[e.s]:e.t==="swap"&&e.prev.forEach(function(t){b.qty[t.s]=t.q}),A("Undone \xB7 "+o(e.t==="pr"?"printing restored":e.t==="swap"?"swap reversed":F[e.s]?F[e.s].n:"edit"),!1),e.t==="pr"&&M.base==="list"&&F[e.s]?(refreshDeckPrinting(F[e.s]),zr(),Xt()):On(e.s,!0),ua()}const deckNewCardDuration=24*60*60*1000;
function deckNewCardTimes(before,after,previousTimes,savedAt){
  const times={...previousTimes};
  for(const slug of Object.keys(after)){
    if(deckSaveValue(after,slug)>0&&!deckSaveValue(before,slug)){
      Object.defineProperty(times,slug,{value:savedAt,writable:true,enumerable:true,configurable:true});
    }
  }
  for(const slug of Object.keys(times))if(!(deckSaveValue(after,slug)>0))delete times[slug];
  return times;
}
function deckNewCardState(quantity,previousQuantity,savedAt,now){
  if(!(quantity>0))return null;
  if(!(previousQuantity>0))return {pending:true};
  if(!Number.isFinite(savedAt)||savedAt<=0||savedAt>now||now-savedAt>=deckNewCardDuration)return null;
  return {expires:savedAt+deckNewCardDuration};
}
function deckNewCardBadge(slug,quantity){
  const state=deckNewCardState(quantity,deckSaveValue(b.base,slug),deckSaveValue(E.newAt,slug),X());
  if(state?.pending)return '<span class="newtag pend" title="New addition · not yet saved" aria-label="New addition, not yet saved">NEW</span>';
  if(state)return '<span class="newtag" data-new-until="'+state.expires+'" title="Added within the last 24 hours">NEW</span>';
  return "";
}
let deckNewCardExpiryTimer;
function refreshDeckNewCardBadges(){
  clearTimeout(deckNewCardExpiryTimer);
  const now=X();
  let next=Infinity;
  for(const node of document.querySelectorAll("#decklist-results .newtag[data-new-until]")){
    const until=Number(node.dataset.newUntil);
    if(until<=now)node.remove();
    else next=Math.min(next,until);
  }
  if(Number.isFinite(next))deckNewCardExpiryTimer=setTimeout(refreshDeckNewCardBadges,next-now);
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshDeckNewCardBadges()});
window.addEventListener("pageshow",refreshDeckNewCardBadges);
function Ql(){
  if(!E||!Dt())return false;
  const id=E.id;
  let previous,deck,validation,wasRebased;
  try{
    at.armed=at.save;
    const expected=readLibraryForSave();
    if(lastSavedLibrary===undefined)throw deckSaveError("LibraryReadError","Couldn’t read saved decks.");
    wasRebased=expected!==lastSavedLibrary;
    let library=h;
    if(wasRebased){
      if(expected===null)throw deckSaveError("DeckEditConflict","The saved library was removed. Your edit is still here.");
      library=mergeDeckSaveLibrary(parseDeckSaveLibrary(lastSavedLibrary),h,parseDeckSaveLibrary(expected));
    }
    previous=deckSaveValue(library.decks,id);
    const edits=rebaseDeckListDraft(b,previous);
    const edited=X(),newAt=deckNewCardTimes(previous.cards,edits.cards,previous.newAt,edited);
    const cardDB={...library.cardDB};
    for(const card of rt)if(deckSaveValue(edits.cards,card.s)&&!deckSaveValue(cardDB,card.s))qt(card,cardDB);
    deck={...previous,...edits,newAt,edited};
    validation=de(deck.cards,deck,cardDB);
    deck.status=validation.ok?"complete":"draft";
    const candidate={...library,decks:{...library.decks,[id]:deck},cardDB};
    xs({expected,library:candidate});
    h=candidate;
  }catch(error){
    at.save=false;
    if(error?.name==="DeckEditConflict"||error?.name==="LibraryReadError")recordDiagnostic(
      error.name==="DeckEditConflict"?"storage.edit-overlap":"storage.read-unavailable");
    const count=Dt(),kept=count+" unsaved change"+(count===1?" is":"s are")+" still here.";
    A({title:error?.name==="DeckEditConflict"?"Deck changes conflict":"Couldn’t save",
      detail:error?.name==="DeckEditConflict"?error.message+" Undo the edit or review the saved copy.":
        error?.name==="LibraryReadError"?"Saved decks couldn’t be read. "+kept:kept},"retry");
    return false;
  }finally{at.armed=false}
  const listChanged=!deckSaveEqual(previous.cards,deck.cards);
  const printingOnly=!listChanged&&deckSaveEqual(previous.cmd,deck.cmd)&&!deckSaveEqual(previous.pr,deck.pr);
  const commander=deck.cmd[0];
  const commanderPrintChanged=!deckSaveEqual(deckSaveValue(previous.pr,commander),deckSaveValue(deck.pr,commander));
  for(const notice of floatingNotices.get(noticeScope())||[])if(notice.retry)removeFloatingNotice(notice);
  E=deck;
  b.base={...deck.cards};b.qty={...deck.cards};b.basePr={...deck.pr};b.baseCmd=deck.cmd.slice();b.pr={};b.hist=[];
  if(wasRebased)vt(id,true);
  confirmSuccess(printingOnly?"Saved":validation.ok?
    listChanged&&ue(deck)?"Saved. Reanalyze to update Analysis.":"Saved.":"Draft saved.");
  if(!wasRebased&&!listChanged&&M.base==="list")Tn(commanderPrintChanged?2:0);else H(true);
  return true;
}
const floatingNotices=new Map();
let floatingNotice=null;
function confirmSuccess(message){A(message,false,true)}
function noticeScope(){return (M.base||"")+"|"+(M.id||"")}
function closeFloatingNotice({acknowledge=false,animate=false,restore=true}={}){
  const current=floatingNotice;
  if(!current)return;
  floatingNotice=null;
  clearTimeout(current.timer);
  if(acknowledge&&current.spec.persistent)removeFloatingNotice(current.spec);
  const {node}=current,announcement=document.getElementById("success-announcement");
  if(announcement)announcement.textContent="";
  node.removeAttribute("role");
  if(node.contains(document.activeElement)&&current.previousFocus?.isConnected&&!current.previousFocus.closest("[inert]")){
    current.previousFocus.focus({preventScroll:true});
  }
  if(animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&node.animate){
    node.classList.remove("toast");
    node.inert=true;
    node.animate([{opacity:1},{opacity:0,transform:"translateY(-10px)"}],{duration:140,easing:"ease-out"}).finished.then(()=>node.remove(),()=>node.remove());
  }else node.remove();
  if(restore)syncFloatingNotice();
}
function removeFloatingNotice(spec){
  const queue=(floatingNotices.get(spec.scope)||[]).filter(item=>item!==spec);
  if(queue.length)floatingNotices.set(spec.scope,queue);
  else floatingNotices.delete(spec.scope);
}
function resolveFloatingNotice(key){
  for(const spec of floatingNotices.get(noticeScope())||[])if(spec.topic===key)removeFloatingNotice(spec);
}
function syncFloatingNotice(){
  const scope=noticeScope(),queue=floatingNotices.get(scope)||[];
  for(const spec of queue)if(spec.retry&&!Dt())removeFloatingNotice(spec);
  const modal=document.querySelector(".viewer,.sheet,.lb");
  if(floatingNotice&&(floatingNotice.spec.scope!==scope||
    floatingNotice.spec.retry&&(!(floatingNotices.get(scope)||[]).includes(floatingNotice.spec)||modal))){
    closeFloatingNotice({restore:false});
  }
  if(!floatingNotice&&!modal&&floatingNotices.has(scope))renderFloatingNotice(floatingNotices.get(scope)[0]);
}
function renderFloatingNotice(spec){
  const node=document.createElement("div"),overlay=document.querySelector(".viewer,.sheet,.lb");
  const {success,action,message,title,detail,persistent,retry}=spec;
  const adder=document.querySelector(".adder");
  const adding=!!(adder&&adder.offsetParent&&adder.offsetHeight>0&&getComputedStyle(adder).visibility!=="hidden");
  node.className="toast ec-notice"+(success?" success-toast":"")+
    (!success&&!retry?(overlay?" hi inv":adding?" hi":""):"")+
    (persistent?" ec-notice-important":"")+(action||persistent?" ec-notice-controls":"");
  const content=document.createElement("div");
  content.className="ec-notice-copy";
  const heading=document.createElement("strong");
  heading.className="ec-notice-title";
  // Legacy call sites pass escaped HTML for card names, and a vetted Open Decklist
  // link for additions. Structured notice titles/details are emitted as text.
  if(title)heading.textContent=title;
  else if(success)heading.textContent=message;
  else heading.innerHTML=message;
  content.append(heading);
  if(detail){
    const support=document.createElement("span");
    support.className="ec-notice-detail";
    support.textContent=detail;
    content.append(support);
  }
  node.innerHTML='<span class="ec-notice-icon" aria-hidden="true">'+(persistent?m.warn:success?m.check:m.info||m.check)+'</span>';
  node.append(content);
  if(action||persistent){
    const controls=document.createElement("div");
    controls.className="ec-notice-actions";
    if(action)controls.innerHTML=retry?'<button class="btn sm pri" data-a="save">Retry</button>':'<button class="btn sm" data-a="undo">Undo</button>';
    if(persistent){
      const dismiss=document.createElement("button");
      dismiss.type="button";
      dismiss.className="ib ec-notice-close";
      dismiss.setAttribute("aria-label","Dismiss notification");
      dismiss.innerHTML=m.x;
      dismiss.addEventListener("click",()=>closeFloatingNotice({acknowledge:true,animate:true}));
      controls.append(dismiss);
    }
    node.append(controls);
  }
  document.body.append(node);
  const current=floatingNotice={spec,node,timer:0,previousFocus:document.activeElement};
  const announcement=document.getElementById("success-announcement");
  if(announcement){
    announcement.textContent="";
    requestAnimationFrame(()=>{if(floatingNotice===current)announcement.textContent=content.textContent});
  }
  const duration=success?2100:action?6500:Math.min(6500,Math.max(3400,2400+content.textContent.length*28));
  function schedule(){
    clearTimeout(current.timer);
    if(!persistent)current.timer=setTimeout(()=>{
      if(floatingNotice!==current)return;
      if(document.hidden||node.contains(document.activeElement)||node.matches(":hover")&&matchMedia("(hover: hover)").matches){schedule();return}
      closeFloatingNotice({animate:true});
    },duration);
  }
  let start=null;
  node.addEventListener("pointerdown",event=>{
    if(!event.isPrimary||event.button!==0||event.target.closest("button,a"))return;
    start={id:event.pointerId,x:event.clientX,y:event.clientY};
    if(event.isTrusted)node.setPointerCapture(event.pointerId);
    clearTimeout(current.timer);
  });
  node.addEventListener("pointercancel",()=>{start=null;schedule()});
  node.addEventListener("pointerup",event=>{
    if(start?.id!==event.pointerId)return;
    const rise=start.y-event.clientY,side=Math.abs(start.x-event.clientX);
    start=null;
    if(rise>=36&&rise>side*1.3)closeFloatingNotice({acknowledge:true,animate:true});
    else schedule();
  });
  schedule();
}
function A(message,action,success=false){
  const retry=action==="retry",data=typeof message==="object"?message:{message};
  const spec={...data,action,success,retry,scope:noticeScope()};
  spec.persistent=retry||data.persistent===true;
  const queue=floatingNotices.get(spec.scope)||[];
  if(queue.length&&!spec.persistent)return;
  const key=JSON.stringify([spec.scope,spec.message,spec.title,spec.detail,action,success]);
  if(floatingNotice?.spec.key===key)return;
  spec.key=key;
  if(spec.persistent){
    if(queue.some(item=>item.key===key))return;
    const revised=queue.filter(item=>!(spec.retry&&item.retry||spec.topic&&item.topic===spec.topic));
    floatingNotices.set(spec.scope,[spec,...revised]);
  }
  closeFloatingNotice({restore:false});
  renderFloatingNotice(spec);
}
function xn(){var e=document.activeElement;e&&e!==document.body&&e.blur&&e.blur()}function hr(e){return e=e||document.querySelector(".sheet"),e?e.querySelector(".sheet-scroll")||e:null}function ti(e){var t=hr(e);return t?t.scrollTop:0}function vr(e,t){var n=hr(t);n&&e!=null&&(n.scrollTop=e)}const coreModalStates=new WeakMap(),modalBackgroundLocks=new WeakMap();
let sheetTitleSequence=0;
// The translucent page header belongs to the five root screens, not to the app
// window. Its real paint node is retired before an unrelated portal takes focus.
const primaryHeaderRoutes=new Set(["home","decks","tools","cards","new"]);
const primaryHeaderCovering="body > :is(.adder-viewport,.sheet,.sheet-bg,.drawer,.viewer,.lb,.scanv,[aria-modal=true]),dialog[open]";
let primaryHeaderBackdrop;
function syncPrimaryHeaderFrost(){
  const allowed=primaryHeaderRoutes.has(M?.base)&&document.body.classList.contains("chrome")&&
    !!Bt.querySelector(":scope > .bar:not(.over) + main.screen")&&!document.querySelector(primaryHeaderCovering);
  if(!allowed){
    primaryHeaderBackdrop?.remove();
    primaryHeaderBackdrop=null;
    return;
  }
  if(primaryHeaderBackdrop?.isConnected)return;
  primaryHeaderBackdrop=document.createElement("div");
  primaryHeaderBackdrop.className="primary-header-frost";
  primaryHeaderBackdrop.inert=true;
  primaryHeaderBackdrop.setAttribute("aria-hidden","true");
  Bt.prepend(primaryHeaderBackdrop);
}
new MutationObserver(syncPrimaryHeaderFrost).observe(document.body,{childList:true});
document.addEventListener("toggle",event=>{
  if(event.target.tagName==="DIALOG")syncPrimaryHeaderFrost();
},true);
function activateCoreModal(dialog,trigger=document.activeElement,initial=dialog){
  syncPrimaryHeaderFrost();
  const peers=[...document.querySelectorAll("#app,#dock,.viewer,.sheet,.adder,.scanv,.lb")]
    .filter(element=>element!==dialog&&!element.contains(dialog)&&!dialog.contains(element));
  for(const peer of peers){
    const lock=modalBackgroundLocks.get(peer)||{count:0,wasInert:peer.inert};
    lock.count++;
    modalBackgroundLocks.set(peer,lock);
    peer.inert=true;
  }
  coreModalStates.set(dialog,{peers,trigger});
  dialog.tabIndex=-1;
  dialog.addEventListener("keydown",event=>{
    if(event.key!=="Tab"||event.defaultPrevented)return;
    const controls=[...dialog.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]')]
      .filter(control=>control.tabIndex>=0&&!control.matches(":disabled")&&!control.closest("[inert]")&&
        control.getClientRects().length&&getComputedStyle(control).visibility==="visible");
    const first=controls[0],last=controls.at(-1);
    const active=document.activeElement;
    if(!first||event.shiftKey&&(active===first||active===dialog)||!event.shiftKey&&active===last){
      event.preventDefault();
      (event.shiftKey?last||dialog:first||dialog).focus();
    }
  });
  initial?.focus({preventScroll:true});
}
function releaseCoreModal(dialog,restore=true){
  const state=coreModalStates.get(dialog);
  if(!state)return;
  coreModalStates.delete(dialog);
  syncPrimaryHeaderFrost();
  for(const peer of state.peers){
    const lock=modalBackgroundLocks.get(peer);
    if(--lock.count===0){
      peer.inert=lock.wasInert;
      modalBackgroundLocks.delete(peer);
    }
  }
  if(restore&&state.trigger?.isConnected&&!state.trigger.closest("[inert]")){
    state.trigger.focus({preventScroll:true});
  }
}
function le(content,classes){
  const active=document.activeElement,previous=active?.closest(".sheet");
  const trigger=coreModalStates.get(previous)?.trigger||active;
  K(false);
  if(floatingNotice&&!floatingNotice.spec.persistent)closeFloatingNotice({restore:false});
  const backdrop=document.createElement("div");
  backdrop.className="sheet-bg";
  backdrop.dataset.a="closesheet";
  const sheet=document.createElement("div");
  sheet.className="sheet "+(classes||"");
  sheet.setAttribute("role","dialog");
  sheet.setAttribute("aria-modal","true");
  sheet.innerHTML='<div class="sheet-chrome"><div class="grab" aria-hidden="true"></div></div><div class="sheet-scroll" tabindex="0">'+content+"</div>";
  document.body.append(backdrop,sheet);
  const chrome=sheet.querySelector(".sheet-chrome"),scroll=sheet.querySelector(".sheet-scroll");
  const heading=sheet.querySelector("h1,h2,h3");
  if(heading){
    heading.id||="sheet-title-"+(++sheetTitleSequence);
    sheet.setAttribute("aria-labelledby",heading.id);
  }else sheet.setAttribute("aria-label","Options");
  const header=scroll.querySelector(".pk-head"),close=scroll.querySelector(".cdx"),footer=scroll.querySelector(".pk-foot");
  if(header)chrome.appendChild(header);
  if(close)chrome.appendChild(close);
  if(footer)sheet.appendChild(footer);
  if(!sheet.matches(".scratch-builder,.cover-framing-sheet"))ec(sheet);
  activateCoreModal(sheet,trigger);
  syncFloatingNotice();
  return sheet;
}
function K(restore=true,sync=true){
  const sheet=document.querySelector(".sheet");
  if(!sheet)return;
  const inbox=sheet.classList.contains("notification-sheet");
  const trigger=coreModalStates.get(sheet)?.trigger;
  xn();
  document.querySelectorAll(".sheet,.sheet-bg").forEach(element=>element.remove());
  releaseCoreModal(sheet,restore);
  if(restore&&sheet.classList.contains("infinite-combo-sheet")){
    Bt.querySelector(".infinite-combo-chip")?.focus({preventScroll:true});
  }
  if(restore&&inbox){
    const bell=Bt.querySelector(".notify-bell");
    if(bell&&bell!==trigger)bell.focus({preventScroll:true});
  }
  if(sync)oa();
  syncFloatingNotice();
}
function dismissSheet(sheet=document.querySelector(".sheet")){
  if(!sheet||sheet.dataset.dismissing)return;
  if(matchMedia("(prefers-reduced-motion: reduce)").matches||!sheet.animate||sheet.classList.contains("scratch-builder")){
    K();
    return;
  }
  const backdrop=sheet.previousElementSibling;
  const from=getComputedStyle(sheet).transform;
  sheet.dataset.dismissing="true";
  xn();
  sheet.inert=true;
  sheet.getAnimations().forEach(animation=>animation.cancel());
  const inbox=sheet.classList.contains("notification-sheet");
  const timing=inbox
    ?{duration:sheet.classList.contains("sheet-dragging")?320:270,easing:"cubic-bezier(.22,.66,.32,1)",fill:"both"}
    :{duration:210,easing:"cubic-bezier(.24,.7,.28,1)",fill:"both"};
  const exit=sheet.animate([{transform:from},{transform:"translateY(100%)"}],timing);
  if(backdrop?.classList.contains("sheet-bg")){
    backdrop.animate([{opacity:getComputedStyle(backdrop).opacity},{opacity:0}],timing);
  }
  function finish(){if(sheet.isConnected)K()}
  exit.finished.then(finish,finish);
}
I.closesheet=()=>dismissSheet();
function ec(sheet){
  let gesture=null,frame=0,offset=0;
  const inbox=sheet.classList.contains("notification-sheet");
  const backdrop=sheet.previousElementSibling;
  const reducedMotion=matchMedia("(prefers-reduced-motion: reduce)");
  const chrome=sheet.querySelector(".sheet-chrome");
  let topInset=0;
  function flush(){
    cancelAnimationFrame(frame);
    frame=0;
    if(reducedMotion.matches||sheet.dataset.dismissing||!sheet.isConnected)return;
    sheet.style.transform="translate3d(0,"+offset+"px,0)";
    if(inbox){
      const progress=Math.min(1,offset/110);
      sheet.style.clipPath=`inset(${topInset*progress}px 0 0 round ${24*progress}px ${24*progress}px 0 0)`;
      backdrop.style.opacity=String(1-.62*progress);
    }
  }
  function atTop(target){
    for(let element=target;element&&element!==sheet;element=element.parentElement){
      if(element.scrollTop>1)return false;
    }
    return true;
  }
  function start(point,target){
    if(sheet.dataset.dismissing)return;
    if(inbox&&(!chrome.contains(target)||target.closest("button,a")))return;
    if(target.closest("input,textarea,select,[contenteditable]"))return;
    gesture={id:point.identifier??point.pointerId,x:point.clientX,y:point.clientY,time:performance.now(),
      target,canPull:atTop(target),dragging:false,origin:0};
  }
  function move(point,event){
    if(sheet.dataset.dismissing||!gesture||gesture.id!==(point.identifier??point.pointerId))return;
    const dx=point.clientX-gesture.x,dy=point.clientY-gesture.y;
    const starting=!gesture.dragging;
    if(starting){
      if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;
      if(!gesture.canPull||dy<8||dy<Math.abs(dx)*1.2||!atTop(gesture.target)||!event.cancelable){
        gesture=null;
        return;
      }
      gesture.dragging=true;
      if(!reducedMotion.matches&&sheet.style.transition){
        const transform=getComputedStyle(sheet).transform;
        if(transform!=="none")gesture.origin=new DOMMatrixReadOnly(transform).m42;
      }
      if(inbox){
        topInset=parseFloat(getComputedStyle(chrome).paddingTop)||0;
        backdrop.style.transition="none";
      }
      if(event.pointerId!=null)sheet.setPointerCapture(event.pointerId);
      sheet.classList.add("sheet-dragging");
      sheet.style.transition="none";
    }
    if(event.cancelable)event.preventDefault();
    offset=Math.max(0,gesture.origin+dy);
    if(reducedMotion.matches)return;
    if(starting)flush();
    else if(!frame)frame=requestAnimationFrame(flush);
  }
  function end(point,event,cancelled){
    if(!gesture||point&&gesture.id!==(point.identifier??point.pointerId))return;
    const pull=gesture;
    gesture=null;
    if(!pull.dragging)return;
    if(!cancelled&&event.cancelable)event.preventDefault();
    const dy=point?point.clientY-pull.y:0,dx=point?point.clientX-pull.x:0;
    const speed=dy/Math.max(16,performance.now()-pull.time);
    if(!cancelled&&dy>=Math.abs(dx)*1.2&&(dy>=56||dy>=32&&speed>.45)){
      if(!inbox)offset=Math.max(0,pull.origin+dy);
      flush();
      dismissSheet(sheet);
      return;
    }
    sheet.classList.remove("sheet-dragging");
    flush();
    sheet.style.transition=reducedMotion.matches?"none":inbox?"transform 270ms cubic-bezier(.2,.75,.25,1), clip-path 270ms cubic-bezier(.2,.75,.25,1)":"transform .2s ease-out";
    sheet.style.transform="";
    if(inbox){
      sheet.style.clipPath="inset(0px 0 0 round 0px 0px 0px 0px)";
      backdrop.style.transition=reducedMotion.matches?"none":"opacity 270ms ease-out";
      backdrop.style.opacity="";
    }
  }

  // Claim a downward pull at the top before native scrolling cancels the pointer.
  sheet.addEventListener("touchstart",event=>{
    if(event.touches.length!==1){end(null,event,true);return}
    start(event.touches[0],event.target);
  },{passive:true});
  sheet.addEventListener("touchmove",event=>{
    if(event.touches.length===1)move(event.touches[0],event);
  },{passive:false});
  sheet.addEventListener("touchend",event=>end(event.changedTouches[0],event,false),{passive:false});
  sheet.addEventListener("touchcancel",event=>end(event.changedTouches[0],event,true));
  sheet.addEventListener("pointerdown",event=>{
    if(event.pointerType==="touch"||event.button!==0||event.target.closest("button,a,[data-a]"))return;
    start(event,event.target);
  });
  sheet.addEventListener("pointermove",event=>{if(event.pointerType!=="touch")move(event,event)});
  sheet.addEventListener("pointerup",event=>{if(event.pointerType!=="touch")end(event,event,false)});
  sheet.addEventListener("pointercancel",event=>{if(event.pointerType!=="touch")end(event,event,true)});
  sheet.addEventListener("lostpointercapture",event=>{if(event.target===sheet&&event.pointerType!=="touch")end(event,event,true)});
}
function oa(){var e=re();requestAnimationFrame(function(){ve(e),Tn(!0)}),setTimeout(function(){Tn(!0)},350)}function la(){return !!window.EvercraftAccount?.localAccess()||(!window.EvercraftAccount&&window.__EC5_LOCAL_DECK_MODE===true)}function markLocalShell(){if(la()&&!document.querySelector("#app .signin"))document.documentElement.classList.add("evercraft-shell-ready")}window.addEventListener("evercraft:account-changed",function(){
  ct();Gn();markLocalShell();
  const heading=document.querySelector("#deck-library-title .deck-library-display-name");
  if(heading)heading.textContent=deckLibraryDisplayName();
  const handle=document.querySelector(".profile-handle");
  if(handle){
    const value=profileUsername();
    handle.textContent=value;
    handle.hidden=!value;
  }
  updateHomeGreeting();
});window.addEventListener("evercraft:local-decks-ready",function(){Gn();markLocalShell()});function ni(){
  const local=String(h.profile.name??"").trim();
  if(local)return local;
  const account=window.EvercraftAccount?.snapshot?.();
  return account?.state==="signed-in"?account.name||"Player":"";
}function lt(){return ni()||"Player"}function Gt(variant,avatar,poster,giphyId){
  if(avatar===undefined){
    avatar=h.profile.avatar;
    poster=h.profile.avatarPoster;
    giphyId=h.profile.avatarGiphyId;
  }
  var image=avatar?'<img src="'+o(avatar)+'" alt="" width="40" height="40" fetchpriority="high">':"";
  if(image&&poster)image='<picture><source media="(prefers-reduced-motion: reduce)" srcset="'+o(poster)+'">'+image+'</picture>';
  return '<span class="avatar'+(variant?" "+variant:"")+'" aria-hidden="true">'+
    (profileGiphyPicture("avatar",giphyId)||image||o(lt().charAt(0).toUpperCase()))+'</span>';
}
window.EvercraftLocalChatAvatar=function(){
  if(!h.profile.avatar&&!h.profile.avatarGiphyId)return null;
  // Reuse the local profile renderer, including its reduced-motion poster.
  // No profile image is sent through the messaging transport.
  const template=document.createElement("template");
  template.innerHTML=Gt("dm-local-avatar");
  return template.content.firstElementChild;
};

function tc(){return'<a class="brand" href="#/home" aria-label="Evercraft home"><img class="i" src="brand/evercraft-icon-small-red.svg" alt="" width="28" height="28"><img class="w" src="brand/evercraft-wordmark-ivory.svg" alt="EverCraft" width="88" height="17"></a>'}// Social may restore focus to the menu trigger after its drawer link is removed.
document.addEventListener("pointerdown",event=>{
  if(event.target.closest?.('[data-a="drawer"],.drawer,.dr-bg,#staging-friends'))
    document.documentElement.setAttribute("data-menu-pointer","true");
},true);
const rememberNotificationPointer=event=>{
  if(event.target.closest?.(".notify-bell,.notification-sheet"))
    document.documentElement.setAttribute("data-notification-pointer","true");
};
document.addEventListener("pointerdown",rememberNotificationPointer,{capture:true,passive:true});
document.addEventListener("touchstart",rememberNotificationPointer,{capture:true,passive:true});
document.addEventListener("keydown",event=>{
  if(!["Alt","Control","Meta","Shift"].includes(event.key)){
    document.documentElement.removeAttribute("data-menu-pointer");
    document.documentElement.removeAttribute("data-notification-pointer");
  }
},true);
function ai(){return'<button class="ib" data-a="drawer" aria-label="Open menu" aria-haspopup="dialog">'+m.menu+"</button>"}Bt.addEventListener("change",event=>{
  const input=event.target,id=input.dataset?.alert;
  if(input.matches('[data-release-reminders-setting]')){
    const previous=h.feed.releaseRemindersPaused;
    h.feed.releaseRemindersPaused=!input.checked;
    if(!P()){
      h.feed.releaseRemindersPaused=previous;
      input.checked=previous!==true;
      A("Couldn’t save your notification setting.",false);
      return;
    }
    if(input.checked){
      if(!G)Xr();
      else refreshSharedReleases();
    }
    syncSecretLairReminders();
    refreshMagicReminderList();
    return;
  }
  if(!id)return;
  if(!setMagicReleaseReminder(id,input.checked,input.dataset.alertKind==="sl")){
    input.checked=!!h.feed.alerts[id];
  }
});
function setMagicReleaseReminder(id,enabled,isLair){
  if(isLair&&enabled&&!secretLairCanRemind(G?.sl?.find(item=>item.id===id))){
    A("This drop is no longer upcoming.",false);
    syncSecretLairReminders();
    return false;
  }
  const previous=h.feed.alerts[id];
  h.feed.alerts[id]=enabled;
  if(!P()){
    h.feed.alerts[id]=previous;
    A("Couldn’t save this reminder.",false);
    return false;
  }
  updateMagicReminderLabels(id);
  refreshMagicReminderList();
  if(isLair)syncSecretLairReminders();
  confirmSuccess(enabled?"Release reminder saved":"Release reminder off");
  return true;
}
function inboxItems(){
  const entries=[{id:"news:inbox",type:"News",title:"Notification center is here",detail:"Find release reminders and social updates in one place.",date:Date.UTC(2026,11,3)}];
  const seen=h.feed.inboxRead||{};
  const alerts=h.feed.alerts||{};
  const previous=h.feed.inboxReleases||{};
  let saved={...previous};
  let changed=false;
  if(h.feed.releaseRemindersPaused!==true&&G&&!G.error){
    for(const [group,list] of [["previews",G.previews],["precons",G.precons],["sl",G.sl]]){
      for(const item of list||[]){
        const lair=group==="sl";
        const date=lair?item.start:item.released;
        const due=lair?secretLairReminderAt(item):Date.parse(date);
        if(!alerts[item.id]||saved[item.id]||!Number.isFinite(due)||(lair?due>Date.now():!releaseDatePassed(date)))continue;
        if(group==="previews"&&item.rel_state!=="confirmed")continue;
        saved[item.id]={id:"release:"+item.id,type:"Release",title:item.deck||item.title||item.card?.n,
          detail:lair?"Check the official drop page for availability.":"Scheduled release day is here.",
          href:"#/new/"+group+"?release="+encodeURIComponent(item.id),date:due};
        changed=true;
      }
    }
  }
  if(changed){
    h.feed.inboxReleases=saved;
    if(!P())h.feed.inboxReleases=saved=previous;
  }
  entries.push(...Object.values(saved));
  return entries.sort((a,b)=>b.date-a.date).map(item=>({...item,unread:!seen[item.id]}));
}
// Opt in per browser. This setting is separate from the prototype's saved data.
const accountSocialBeta=(()=>{
  const preference="evercraft:account-social-beta";
  const optIn=new URLSearchParams(location.search).get("account-social");
  try{
    if(optIn==="on"||optIn==="off")localStorage.setItem(preference,optIn);
    return optIn!=="off"&&localStorage.getItem(preference)!=="off";
  }catch{return optIn!=="off"}
})();
const accountSocialOrigin=["https://","evercraft","evercraft-app","workers.dev"];
function accountSocialLink(path,label){
  const [scheme,...host]=accountSocialOrigin;
  return '<a href="'+scheme+host.join(".")+path+'" target="_blank" rel="noopener noreferrer">'+label+'</a>';
}
const notificationBell='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 20a2 2 0 0 0 4 0"/></svg>';
let socialBellUnread=false;
function inboxBell(){
  return '<button class="ib notify-bell" type="button" data-a="open-inbox" '+(accountSocialBeta?'data-social-alerts ':'')+'aria-haspopup="dialog" aria-label="Notifications">'+notificationBell+'<span class="notify-dot" hidden></span></button>';
}
function refreshInboxBell(items){
  const bell=Bt.querySelector(".notify-bell");
  if(!bell)return;
  const unread=(Array.isArray(items)?items:inboxItems()).filter(item=>item.unread).length;
  bell.querySelector(".notify-dot").hidden=!unread&&!socialBellUnread;
  bell.setAttribute("aria-label",unread?"Notifications, "+unread+" unread"+(socialBellUnread?", plus new Social activity":""):socialBellUnread?"Notifications, new Social activity":"Notifications");
}
const inboxDate=new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric"});
const inboxClock=new Intl.DateTimeFormat(undefined,{hour:"numeric",minute:"2-digit"});
const inboxPanels=new WeakMap();
function localReleaseRoute(value){
  return typeof value==="string"&&/^#\/new\/(?:previews|precons|sl)(?:\?|$)/.test(value)?value:"";
}
function inboxTimestamp(date,today){
  if(!Number.isFinite(date)||date<=0)return "";
  return (today?inboxClock:inboxDate).format(date);
}
function inboxItemRow(item){
  const destination=localReleaseRoute(item.href);
  const icon=item.type==="Release"?m.layers:item.type==="News"?m.spark:notificationBell;
  return '<li class="notify-row'+(item.unread?" unread":"")+'" data-note-key="'+o("local:"+item.id)+'" data-note-date="'+
    (Number.isFinite(item.date)?item.date:0)+'">'+
    (destination?'<a href="'+o(destination)+'" data-a="read-inbox" data-id="'+o(item.id)+'" data-href="'+o(destination)+'">':
      '<button type="button" data-a="read-inbox" data-id="'+o(item.id)+'">')+
    '<span class="notify-row-icon" aria-hidden="true">'+icon+'</span><span class="notify-row-copy"><b>'+o(item.title)+
    '</b><small>'+o(item.detail)+'</small></span><span class="notify-row-meta"><time></time>'+
    '<span class="notify-unread-label '+(item.unread?"":"is-read")+'">Unread</span></span>'+
    (destination?"</a>":"</button>")+'</li>';
}
function renderInboxLayout(sheet=document.querySelector(".notification-sheet")){
  const state=sheet&&inboxPanels.get(sheet);
  if(!state)return;
  const today=new Date();today.setHours(0,0,0,0);
  const groups=[[],[]];
  const rows=[...state.local.values(),...state.social].sort((a,b)=>+b.dataset.noteDate-+a.dataset.noteDate);
  for(const row of rows){
    if(state.hidden.has(row.dataset.noteKey)||(state.filter==="unread"&&!row.classList.contains("unread")))continue;
    const date=Number(row.dataset.noteDate),index=date>=+today?0:1;
    const time=row.querySelector("time");
    if(time){
      time.textContent=inboxTimestamp(date,!index);
      if(date>0&&Number.isFinite(date))time.dateTime=new Date(date).toISOString();
    }
    if(!row.querySelector(".notify-hide")){
      const hide=document.createElement("button");
      hide.className="notify-hide";hide.type="button";
      hide.setAttribute("aria-label","Hide notification from this view");
      hide.innerHTML=m.x;
      hide.onclick=()=>hideInboxRow(row,sheet);
      row.append(hide);
    }
    groups[index].push(row);
  }
  for(const [index,list] of [...sheet.querySelectorAll("[data-note-group]")].entries()){
    list.parentElement.hidden=!groups[index].length;
    // Reuse actual rows, preserving authorized artwork and attached click handlers.
    const wanted=new Set(groups[index]);
    for(const row of [...list.children])if(!wanted.has(row))row.remove();
    for(const [n,row] of groups[index].entries())if(list.children[n]!==row)list.insertBefore(row,list.children[n]||null);
  }
  const empty=sheet.querySelector(".notify-empty");
  empty.hidden=groups.some(list=>list.length);
  empty.textContent=state.filter==="unread"?"No unread notifications.":"No notifications yet.";
  for(const button of sheet.querySelectorAll("[data-inbox-filter]"))
    button.setAttribute("aria-pressed",String(button.dataset.inboxFilter===state.filter));
  const mark=sheet.querySelector('[data-a="read-all-inbox"]');
  const unread=rows.some(row=>row.classList.contains("unread"));
  if(!unread&&document.activeElement===mark)sheet.querySelector('[data-a="closesheet"]').focus({preventScroll:true});
  mark.disabled=!unread;
}
function hideInboxRow(row,sheet){
  const state=inboxPanels.get(sheet);
  if(!state||state.hidden.has(row.dataset.noteKey))return;
  state.hidden.add(row.dataset.noteKey);
  const active=row.contains(document.activeElement);
  const finish=()=>{
    if(!sheet.isConnected)return;
    renderInboxLayout(sheet);
    if(active)sheet.querySelector('[data-inbox-filter][aria-pressed="true"]')?.focus({preventScroll:true});
  };
  if(matchMedia("(prefers-reduced-motion: reduce)").matches||!row.animate)finish();
  else row.animate([{opacity:1,transform:row.style.transform||"none"},{opacity:0,transform:"translateX(-100px)"}],
    {duration:140,easing:"ease-out",fill:"both"}).finished.then(finish,finish);
}
function inboxRowsGesture(sheet){
  let drag,suppressUntil=0;
  const content=sheet.querySelector(".notify-content");
  content.addEventListener("pointerdown",event=>{
    // Only the compatibility click from the completed swipe is stale.
    // A new primary contact may immediately filter or open another row.
    if(event.isPrimary)suppressUntil=0;
    if(event.pointerType!=="touch"||!event.isPrimary)return;
    const row=event.target.closest(".notify-row");
    if(row)drag={row,id:event.pointerId,x:event.clientX,y:event.clientY,dx:0,active:false};
  });
  content.addEventListener("pointermove",event=>{
    if(!drag||drag.id!==event.pointerId)return;
    const x=event.clientX-drag.x,y=event.clientY-drag.y;
    if(!drag.active&&Math.max(Math.abs(x),Math.abs(y))>9){
      if(x>=-9||Math.abs(x)<Math.abs(y)*1.4){drag=null;return;}
      drag.active=true;
      try{content.setPointerCapture(event.pointerId);}catch{}
    }
    if(drag.active){
      drag.dx=x;
      if(!matchMedia("(prefers-reduced-motion: reduce)").matches)
        drag.row.style.transform="translateX("+Math.max(-85,Math.min(0,x))+"px)";
    }
  },{passive:true});
  function end(event){
    if(!drag||drag.id!==event.pointerId)return;
    const held=drag;drag=null;
    if(held.active)suppressUntil=performance.now()+300;
    if(event.type==="pointerup"&&held.active&&held.dx< -59)hideInboxRow(held.row,sheet);
    else held.row.style.transform="";
  }
  for(const event of ["pointerup","pointercancel","lostpointercapture"])content.addEventListener(event,end);
  content.addEventListener("click",event=>{
    if(event.detail&&performance.now()<suppressUntil){event.preventDefault();event.stopImmediatePropagation();}
  },true);
}
function setLocalInbox(sheet,items){
  const state=sheet&&inboxPanels.get(sheet);
  if(!state)return;
  const next=new Map();
  for(const item of items){
    let row=state.local.get(item.id);
    if(!row){const tmp=document.createElement("template");tmp.innerHTML=inboxItemRow(item);row=tmp.content.firstElementChild;}
    row.classList.toggle("unread",item.unread);
    row.querySelector(".notify-unread-label").classList.toggle("is-read",!item.unread);
    next.set(item.id,row);
  }
  state.local=next;renderInboxLayout(sheet);
}
function openInbox(){
  const sheet=le('<header class="pk-head notify-header"><h3 id="inbox-title">Notifications</h3><div class="notify-header-actions">'+
    '<button type="button" class="ib" data-a="read-all-inbox" aria-label="Mark all as read" title="Mark all as read" disabled>'+m.check+
    '</button><button class="ib" data-a="closesheet" aria-label="Close notifications">'+m.x+'</button></div></header>'+
    '<div class="notify-content"><div class="notify-actions" role="group" aria-label="Filter notifications">'+
    '<button type="button" data-inbox-filter="all" aria-pressed="true">All</button><button type="button" data-inbox-filter="unread" aria-pressed="false">Unread</button></div>'+
    (accountSocialBeta?'<div data-social-notifications><p role="status" class="mut" hidden></p></div>':"")+
    '<section hidden><h4>Today</h4><ul class="notify-list" data-note-group="today"></ul></section>'+
    '<section hidden><h4>Earlier</h4><ul class="notify-list" data-note-group="earlier"></ul></section><p class="mut notify-empty" hidden></p></div>',"notification-sheet");
  inboxPanels.set(sheet,{filter:"all",hidden:new Set(),local:new Map(),social:[]});
  for(const control of sheet.querySelectorAll("[data-inbox-filter]"))control.onclick=()=>{
    inboxPanels.get(sheet).filter=control.dataset.inboxFilter;renderInboxLayout(sheet);
  };
  inboxRowsGesture(sheet);
  sheet.setAttribute("aria-labelledby","inbox-title");
  sheet.querySelector('[data-a="closesheet"]').focus({preventScroll:true});
  setLocalInbox(sheet,inboxItems());
  window.dispatchEvent(new Event("evercraft:notifications-open"));
}
function refreshOpenInbox(){
  const sheet=document.querySelector(".notification-sheet");
  if(sheet)setLocalInbox(sheet,inboxItems());
}
window.addEventListener("evercraft:notification-rows",event=>{
  const {sheet,rows}=event.detail||{},state=sheet&&inboxPanels.get(sheet);
  if(!state||!sheet.isConnected||!Array.isArray(rows))return;
  state.social=rows;
  renderInboxLayout(sheet);
});
function markInboxRead(ids){
  const previous=h.feed.inboxRead;
  const unread=ids.filter(id=>!previous?.[id]);
  if(!unread.length)return true;
  h.feed.inboxRead={...previous};
  for(const id of unread)h.feed.inboxRead[id]=true;
  if(!P()){
    h.feed.inboxRead=previous;
    return false;
  }
  refreshInboxBell();
  return true;
}
I["open-inbox"]=function(){openInbox();if(!G)Xr();else refreshSharedReleases()};
I["read-inbox"]=function(action){
  if(!markInboxRead([action.id]))return;
  const destination=localReleaseRoute(action.href);
  if(!destination){refreshOpenInbox();return}
  K();
  if(location.hash===destination)focusReleaseCard(M.q.release);
  else location.hash=destination;
};
I["read-all-inbox"]=function(){
  if(markInboxRead(inboxItems().map(item=>item.id)))refreshOpenInbox();
  window.dispatchEvent(new Event("evercraft:notifications-mark-all"));
};
window.addEventListener("evercraft:social-notifications-changed",event=>{
  socialBellUnread=accountSocialBeta&&event.detail?.unread===true;
  refreshInboxBell();
  refreshOpenInbox();
});
let secretLairReminderTimer;
function syncSecretLairReminders(){
  clearTimeout(secretLairReminderTimer);
  if(document.hidden)return;
  const items=inboxItems();
  refreshInboxBell(items);
  const sheet=document.querySelector(".notification-sheet");
  if(sheet)setLocalInbox(sheet,items);
  let nextDue=Infinity;
  const now=Date.now();
  const drops=G?.error?[]:(G?.sl||[]);
  const byDrop=new Map(drops.map(item=>[item.id,item]));
  for(const item of byDrop.values()){
    const due=secretLairReminderAt(item);
    if(due>now&&due<nextDue)nextDue=due;
  }
  for(const input of Bt.querySelectorAll('[data-alert-kind="sl"]')){
    const drop=byDrop.get(input.dataset.alert);
    if(!secretLairCanRemind(drop,now)){
      const reminder=input.closest(".release-reminder");
      const card=reminder.closest("[data-release-id]");
      if(document.activeElement===input)card?.focus({preventScroll:true});
      if(drop&&card?.classList.contains("release-card")){
        card.querySelector(".release-status").textContent=secretLairReleaseStatus(drop,now);
        const date=card.querySelector(".magic-meta-date");
        if(date)date.outerHTML=secretLairBrowseDate(drop,now);
        card.querySelector("[data-magic-lair-countdown]")?.remove();
      }
      reminder.remove();
    }
  }
  if(Bt.querySelector(".magic-reminder-manager[open]"))refreshMagicReminderList();
  if(Number.isFinite(nextDue))secretLairReminderTimer=setTimeout(syncSecretLairReminders,Math.min(nextDue-now,21600000));
}
window.addEventListener("pageshow",syncSecretLairReminders);
document.addEventListener("visibilitychange",syncSecretLairReminders);
function nc(){return'<a class="avbtn" href="#/profile" aria-label="Profile: '+o(lt())+'">'+Gt("nav-avatar")+"</a>"}function ae(e){var t=e.back?'<a class="ib" href="'+e.back+'" aria-label="'+o(e.backLabel||"Back")+'">'+m.back+"</a>":ai()+tc(),n=e.title?'<div class="bar-title">'+('<b'+(["ask","stack","scan","upgrades","settings"].includes(M.base)?' role="heading" aria-level="1"':'')+'>'+o(e.title)+'</b>')+(e.sub?'<small id="barsub">'+e.sub+"</small>":"")+"</div>":'<span style="flex:1"></span>',a=e.back?(e.right||"")+ai():inboxBell()+nc();return'<header class="bar'+(e.over?" over":"")+'">'+'<div class="bar-row">'+t+n+a+"</div></header>"}var ac=[["home","Home",m.home],["decks","Decks",m.decks],["tools","Tools",m.tools],["cards","Cards",m.cards]],rc={tools:1,ask:1,stack:1,scan:1},sc=[["deck","Overview",m.over],["list","Decklist",m.grid],["analysis","Analysis",m.chart],["upgrades","Upgrades",m.swap]],ic="Evercraft is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. \xA9Wizards of the Coast LLC.",oc='Card data and images courtesy of <a class="link" href="https://scryfall.com" target="_blank" rel="noopener noreferrer">Scryfall</a>. Evercraft isn\u2019t produced by or endorsed by Scryfall.',se='<p class="legal">Decks, edits, printings, notes and covers are kept in this browser only and don\u2019t sync to other devices. Prices from Scryfall ('+N.fetched+"; search and printings load live). "+oc+" "+ic+"</p>",gr=null;function lc(){if(gr)return gr;var e=document.createElement("div");return e.id="dock",e.innerHTML='<div class="ub" id="ub" hidden><div class="ub-in"><div class="unsaved"><b id="ubn"></b><span id="ubc"></span></div><button class="btn sm" id="ubundo" data-a="undo" type="button">Undo</button><button class="btn sm pri" id="ubsave" aria-describedby="ubc" data-a="save" type="button">Save</button></div></div><nav class="cap" id="capnav" aria-label="Navigation"><div class="cap-in" id="capin"></div></nav>',document.body.appendChild(e),gr=e,window.ResizeObserver&&new ResizeObserver(function(){document.documentElement.style.setProperty("--dockh",e.offsetHeight+"px")}).observe(e),e}var ri="";function Tn(e){var t=lc(),n=M.base,a=!!et[n],r=!!qu[n],s=a?"d|"+b.id+"|"+n+"|"+Rt(E).art:r?"m|"+n:"none";if(s!==ri||e===2){ri=s;var i=document.getElementById("capin");if(a){var l=Ka();i.innerHTML='<a class="home" href="#/decks" aria-label="Back to Decks"><img id="dockthumb" class="dthumb" src="'+o(Is(F[E.cmd[0]]?As(F[E.cmd[0]]):l.art))+'" alt="" width="26" height="36"></a><span class="sep"></span>'+sc.map(function(v){return'<a href="#/'+v[0]+"/"+b.id+'" class="'+(n===v[0]?"on":"")+'"'+(n===v[0]?' aria-current="page"':"")+">"+v[2]+v[1]+"</a>"}).join(""),document.getElementById("capnav").className="cap"}else if(r){var c=rc[n]?"tools":n;i.innerHTML=ac.map(function(v){var g=c===v[0];return'<a href="#/'+v[0]+'" class="'+(g?"on":"")+'"'+(g?' aria-current="page"':"")+">"+v[2]+v[1]+"</a>"}).join(""),document.getElementById("capnav").className="cap tabs"}document.getElementById("capnav").hidden=!(a||r)}var u=a&&E?Dt():0,d=document.getElementById("ub"),show=!!u||M.base==="list"&&b.hist.at(-1)?.t==="remove";if(show){var f=ke();document.getElementById("ubn").textContent=u?u+" unsaved change"+(u>1?"s":""):"No unsaved changes";var y=document.getElementById("ubc");y.textContent=Ut(f),y.className=f===100?"":"neg"}document.getElementById("ubsave").disabled=!u;d.hidden=!show;document.body.classList.toggle("has-ub",show),document.body.classList.toggle("has-dock",a||r);syncFloatingNotice()}var menuPods=D+'<circle cx="12" cy="6" r="2.3"/><circle cx="5.5" cy="16" r="2.3"/><circle cx="18.5" cy="16" r="2.3"/><path d="m8 12 2-3m6 3-2-3m-5 9h6"/></svg>';
var menuBrackets=D+'<path d="M8 4H5v16h3m8-16h3v16h-3M9 8h6m-6 4h6m-6 4h6"/></svg>';
// A public app invitation has no account identifiers or private membership.
const appInviteUrl="https://evercrafting.github.io/evercraft-prototype/join/";
I["share-application"]=async function(){
  if(typeof navigator.share==="function"){
    try{
      await navigator.share({title:"You’re invited to join EverCraft",url:appInviteUrl});
      ct();
      return;
    }catch(error){if(error?.name==="AbortError")return}
  }
  if(typeof navigator.clipboard?.writeText==="function"){
    try{
      await navigator.clipboard.writeText(appInviteUrl);
      ct();
      confirmSuccess("Invite link copied");
      return;
    }catch(error){}
  }
  ct();
  le('<h3>Share EverCraft</h3><p class="prose">Select and copy this public invitation link.</p>'+
    '<label class="fld"><span>EverCraft invitation link</span><input id="evercraft-invite-url" type="url" readonly value="'+o(appInviteUrl)+'"></label>'+
    '<div class="acts"><button class="btn" data-a="closesheet">Done</button></div>');
  document.getElementById("evercraft-invite-url")?.select();
};
function accountSocialMenu(){
  return '<p class="dr-h">Social</p><a data-staging-social="friends" href="#/account-friends">'+m.people+
    '<span>Social</span>'+m.next+'</a>';
}
var cc=[["Quick Actions",[["newdeck","New Deck",m.newd],["import","Import Deck",m.imp]]],["Discover",[["install","Install EverCraft",m.install,"inst"],["share-application","Share EverCraft",m.link]]],["Social",[["./social-preview.html?view=friends","Friends",m.people,"social"],["./social-preview.html?view=pods","Pods",menuPods,"social"]]],["Resources",[["#/tools/ask","Ask a Rules Question",m.book],["#/tools","Tools",m.tools],["#/guide/brackets","Commander Brackets Guide",menuBrackets],["#/guide/score","How EverCraft Score Works",m.gauge]]],["Account",[["#/profile","Profile",m.user],["#/settings","Settings",m.gear],["#/help","Help & Feedback",m.help]]]];function dc(instant=false){if(document.querySelector(".drawer"))return;xn();var e=document.createElement("div");e.className="dr-bg",e.dataset.a="closedrawer";var t=document.createElement("aside");t.className="drawer",t.setAttribute("role","dialog"),t.setAttribute("aria-modal","true"),t.setAttribute("aria-label","Menu"),t.innerHTML='<div class="dr-top"><img src="brand/evercraft-icon-small-red.svg" alt="" width="34" height="34"><img class="w" src="brand/evercraft-wordmark-ivory.svg" alt="EverCraft" width="98" height="19"><button class="ib" data-a="closedrawer" aria-label="Close menu">'+m.x+'</button></div><a class="dr-acct" href="#/profile" data-a="closedrawer">'+Gt("lg")+"<div><b>"+o(window.EvercraftAccount?.snapshot().name||lt())+'</b><small>'+o(window.EvercraftAccount?.snapshot().state==="signed-in"?"Signed in":"Decks on this device")+'</small></div></a><nav class="dr-nav"><a href="#/new" data-a="closedrawer">'+m.spark+'<span>New Releases</span>'+m.next+'</a>'+(accountSocialBeta?accountSocialMenu():"")+cc.filter(a=>!accountSocialBeta||a[0]!=="Social").map(function(a){var r=a[1].filter(function(s){return!(s[3]==="inst"&&Qo())&&!(accountSocialBeta&&s[0]==="#/profile")});return r.length?'<p class="dr-h">'+a[0]+"</p>"+r.map(function(s){return s[3]==="social"||s[0][0]==="#"?'<a href="'+s[0]+'" data-a="closedrawer">'+s[2]+"<span>"+s[1]+"</span>"+m.next+"</a>":'<button data-a="'+s[0]+'">'+s[2]+"<span>"+s[1]+"</span>"+m.next+"</button>"}).join(""):""}).join("")+'<button class="out" data-a="signout">'+m.out+"<span>Sign Out</span></button></nav>",document.body.appendChild(e),document.body.appendChild(t);
  const reveal=()=>{t.classList.add("on");e.classList.add("on");};
  if(instant)reveal();else requestAnimationFrame(reveal);
  t.querySelector("[data-a=closedrawer]")?.focus({preventScroll:true});
  let start;
  t.addEventListener("touchstart",event=>{
    const touch=event.touches[0];
    start=event.touches.length===1&&touch.clientX<=32?touch:null;
  },{passive:true});
  t.addEventListener("touchcancel",()=>{start=null;},{passive:true});
  t.addEventListener("touchmove",event=>{
    if(!start||event.touches.length!==1)return;
    const touch=event.touches[0],dx=touch.clientX-start.clientX,dy=touch.clientY-start.clientY;
    if(Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>12)start=null;
    else if(dx>12&&event.cancelable)event.preventDefault();
  },{passive:false});
  t.addEventListener("touchend",event=>{
    const touch=Array.from(event.changedTouches).find(touch=>touch.identifier===start?.identifier);
    const from=start;
    start=null;
    if(!touch||event.touches.length)return;
    const dx=touch.clientX-from.clientX,dy=touch.clientY-from.clientY;
    if(dx<72||Math.abs(dy)>dx*.45)return;
    if(event.cancelable)event.preventDefault();
    closeDrawerFromInput();
  },{passive:false});
}
const drawerHistoryKey="evercraftDrawer";
const drawerHistoryActive=()=>history.state?.[drawerHistoryKey]===location.hash;
let drawerBackPending=false;
function openDrawerFromInput(){
  if(drawerBackPending||document.querySelector(".drawer"))return;
  if(!drawerHistoryActive())history.pushState({...history.state,[drawerHistoryKey]:location.hash},"",location.href);
  dc();
}
function closeDrawerFromInput(){
  if(drawerBackPending)return;
  if(drawerHistoryActive()){
    drawerBackPending=true;
    history.back();
  }else ct();
}
window.addEventListener("popstate",()=>{
  drawerBackPending=false;
  const route=location.hash;
  requestAnimationFrame(()=>{
    if(location.hash!==route||document.querySelector("#staging-friends[open]"))return;
    if(drawerHistoryActive())dc(true);
    else if(document.querySelector(".drawer")){
      ct();
      document.querySelector('.bar [data-a="drawer"]')?.focus({preventScroll:true});
    }
  });
});
function ct(){var e=document.querySelector(".drawer");document.querySelectorAll(".drawer,.dr-bg").forEach(function(t){t.remove()}),e&&oa()}function uc(){return'<main class="signin"><div class="si-col"><img class="si-logo" src="brand/evercraft-logo-ivory.svg" alt="EverCraft" width="1218" height="884" fetchpriority="high"><p class="si-w">Sign in to open your Grimoire.</p><button class="gbtn" data-a="google" data-verified-auth>'+cl+'<span>Continue with Google</span></button><button class="gbtn" data-a="google" data-verified-auth data-oauth-provider="discord" hidden disabled><span>Continue with Discord</span></button><div class="si-or">OR</div><button class="si-guest" type="button" data-evercraft-local>Continue as guest</button></div><p class="si-note"><button class="btn" type="button" data-evercraft-retry>Retry account check</button></p><p class="si-note" role="status" data-auth-status></p></main>'}function br(e){if(e.kind==="showcase")return e.count;var t=0;for(var n in e.cards)t+=e.cards[n];return t}function si(e){return e.kind==="showcase"?e.price:deckMarketSummary(e,{refresh:false}).usd}function ii(e){return ee(e.cmd[0])}function deckTileImage(source,cover,commander){
  return window.EC5TileAsset?.(source,cover,commander)||source||"";
}
// Commander and alternate covers use their exact art. Keep legacy explicit positioning untouched.
function deckUsesAutomaticCover(deck){
  return deck.kind!=="showcase"&&!deck.cover&&!deck.coverCrop&&!deck.coverPosition;
}
function deckCoverSource(deck,art=Rt(deck).art){
  if(!deckUsesAutomaticCover(deck))return art||"";
  const commander=deck.cmd?.[0],printing=deck.pr?.[commander];
  if(exactArtworkPrinting(printing?.id)){
    const id=printing.id.toLowerCase(),identity=source=>window.ECCommanderFraming?.artKey(source)?.split(":")[1];
    const illustration=window.ECCommanderFraming?.sameIllustrationSource(id);
    if(illustration)return illustration;
    const original=window.EC5FullCommanderIllustration?.(id)||(N.cmdPrints||{})[id]?.art;
    // These bundled exact originals are full art-only provider renditions, not tile crops.
    if(identity(printing.art)===id&&printing.art.includes("/art/"))return printing.art;
    if(original)return original;
    // Only accept an image from the exact printing's art-only source. Never use
    // the full card scan, the previous printing, or the generated tile artwork.
    if(identity(printing.art)===id)return printing.art;
    if(identity(art)===id)return art;
    return We(id,"art_crop");
  }
  const known=ee(commander),framing=window.ECCommanderFraming;
  const sharedIllustration=framing?.sameIllustrationSource(framing.artKey(art)?.split(":")[1]||(!art?known?.sid:null));
  if(sharedIllustration)return sharedIllustration;
  if(!art){
    if(exactArtworkPrinting(known?.sid))return We(known.sid,"art_crop");
  }
  return art||"";
}
function deckCanFrameCover(deck){
  return deckUsesAutomaticCover(deck)||!!(deck.cover&&!deck.coverCrop&&!deck.coverPosition&&
    !["x","y","zoom","z","position","crop"].some(key=>deck.cover[key]!=null));
}
function deckTileCoverSource(deck,art=Rt(deck).art){
  const source=deckCoverSource(deck,art);
  return deckCanFrameCover(deck)?source:deckTileImage(source,true,deck.cmd?.[0]);
}
function deckCoverFrameIdentity(deck,source){
  const framing=window.ECCommanderFraming,key=framing?.artKey(source);
  if(!key)return null;
  if(deck.cover)return "cover:"+key.split(":").slice(0,2).join(":");
  const selected=deck.pr?.[deck.cmd?.[0]]?.id;
  return !key.includes(":")&&exactArtworkPrinting(selected)?"front:"+selected.toLowerCase():key.split(":").slice(0,2).join(":");
}
function deckCoverNudge(deck,source){
  const nudge=deck.commanderArtNudge;
  return nudge?.key&&nudge.key===deckCoverFrameIdentity(deck,source)&&
    [nudge.x,nudge.y].every(n=>Number.isInteger(n)&&Math.abs(n)<=2)?nudge:null;
}
function deckCoverManualCrop(deck,source){
  const key=deckCoverFrameIdentity(deck,source);
  return key&&Array.isArray(deck.commanderArtCrops)?
    deck.commanderArtCrops.find(row=>row?.key===key&&window.ECCommanderFraming?.validCrop(row)):null;
}
function cinematicCoverRegion(crop,nudge){
  return crop?.cinematic===true||!crop&&!nudge;
}
function cinematicCoverRatio(img,surface){
  const [width,height]=commanderArtSize(img);
  const window=commanderIllustrationWindow(img)||[0,0,1,1];
  const ratio=width*(window[2]-window[0])/(height*(window[3]-window[1]));
  if(!Number.isFinite(ratio)||ratio<=0)return 626/457;
  const [min,max]=surface==="tile"?[1.14,2.2]:surface==="overview"?[1.05,2.25]:[1.18,2.35];
  return Math.max(min,Math.min(max,ratio));
}
function deckCoverFrameAttributes(deck,source,surface="tile"){
  if(!deckCanFrameCover(deck))return "";
  const framing=window.ECCommanderFraming,key=framing?.artKey(source);
  if(!key)return "";
  const exact=framing.explicitFrame(key),readable=/^(front|back):/.test(key)&&!exact;
  const crop=deckCoverManualCrop(deck,source),nudge=crop?null:deckCoverNudge(deck,source);
  return ' data-commander-frame="'+o(key)+'" data-commander-surface="'+surface+'"'+
    (["tile","overview","decklist"].includes(surface)&&cinematicCoverRegion(crop,nudge)?' data-commander-cinematic="1"':"")+
    (framing.sourceWindow(key)||framing.rotation(key)?' data-commander-illustration-window="1"':"")+
    (crop?' data-commander-crop="'+[crop.x,crop.y,crop.z,crop.a===true?1:0].join(",")+'"':"")+
    (nudge?' data-commander-nudge="'+nudge.x+','+nudge.y+'"':"")+
    (readable?' crossorigin="anonymous"':"");
}
const commanderFrameCacheKey="evercraft.commander-framing.v6";
const cachedCommanderFrames=new Map();
try{
  const stored=JSON.parse(localStorage.getItem(commanderFrameCacheKey)||"[]");
  if(Array.isArray(stored))for(const [key,frame] of stored.slice(-180)){
    if(typeof key==="string"&&key.length<128&&(frame===true||window.ECCommanderFraming?.valid(frame)))cachedCommanderFrames.set(key,frame);
  }
}catch(error){}
let commanderFrameSaveTimer,commanderFrameObserver,commanderFrameResize,commanderFrameWork=false;
const commanderFrameJobs=new Set();
const boundCommanderFrames=new Set();
function saveCommanderFrame(key,frame){
  cachedCommanderFrames.delete(key);
  cachedCommanderFrames.set(key,frame);
  if(cachedCommanderFrames.size>180)cachedCommanderFrames.delete(cachedCommanderFrames.keys().next().value);
  clearTimeout(commanderFrameSaveTimer);
  commanderFrameSaveTimer=setTimeout(()=>{
    try{localStorage.setItem(commanderFrameCacheKey,JSON.stringify([...cachedCommanderFrames]))}catch(error){}
  },350);
}
function commanderArtSize(img){
  return window.ECCommanderFraming.rotation(img.dataset.commanderFrame)?
    [img.naturalHeight,img.naturalWidth]:[img.naturalWidth,img.naturalHeight];
}
function commanderIllustrationWindow(img){
  return window.ECCommanderFraming.sourceWindow(img.dataset.commanderFrame,img.naturalWidth,img.naturalHeight);
}
function positionCommanderLayer(img,box,rotated,target,measured){
  const pct=n=>(n*100).toFixed(4)+"%";
  Object.assign(img.style,{maxWidth:"none",maxHeight:"none",right:"auto",bottom:"auto",objectFit:"fill",transform:"none"});
  if(rotated){
    const vw=measured?.width||target.clientWidth,vh=measured?.height||target.clientHeight,w=box.w*vw,h=box.h*vh;
    Object.assign(img.style,{width:h+"px",height:w+"px",
      left:(box.x*vw+(w-h)/2)+"px",top:(box.y*vh+(h-w)/2)+"px",transform:"rotate(-90deg)"});
  }else Object.assign(img.style,{width:pct(box.w),height:pct(box.h),left:pct(box.x),top:pct(box.y)});
}
function paintCommanderFrame(img){
  if(!img.isConnected||!img.naturalWidth||!img.commanderFrame)return;
  const surface=img.dataset.commanderSurface,thumbnail=surface==="thumbnail";
  const target=thumbnail?img:img.parentElement;
  const nudge=img.dataset.commanderNudge?.split(",").map(Number);
  const values=img.dataset.commanderCrop?.split(",").map(Number);
  const crop=values?.length>=3?{x:values[0],y:values[1],z:values[2],a:values[3]===1}:null;
  const framing=window.ECCommanderFraming,windowBox=commanderIllustrationWindow(img);
  if(img.dataset.commanderCinematic&&target.matches(".deck-tile-art,.lay-art,.decklist-commander-art")){
    const ratio=String(cinematicCoverRatio(img,surface));
    if(target.style.getPropertyValue("--ec-art-ratio")!==ratio)target.style.setProperty("--ec-art-ratio",ratio);
  }
  // Use fractional CSS dimensions for the new art planes. Integer rounding
  // can otherwise leave a one-pixel gap in an exact-aspect viewport.
  const measured=img.dataset.commanderCinematic&&target.matches(".deck-tile-art,.lay-art,.decklist-commander-art")
    ?target.getBoundingClientRect():null;
  const framed=framing.layout(img.commanderFrame===true?null:img.commanderFrame,
    ...commanderArtSize(img),measured?.width||target.clientWidth,measured?.height||target.clientHeight,
    {thumbnail,surface,nudge,crop,window:windowBox});
  const box=framing.imageBox(framed,windowBox);
  if(!box)return;
  img.dataset.commanderPainted="1";
  if(thumbnail){img.style.objectFit="cover";img.style.objectPosition=framed.px*100+"% "+framed.py*100+"%";return;}
  const rotated=!!framing.rotation(img.dataset.commanderFrame);
  positionCommanderLayer(img,box,rotated,target,measured);
  const [l,t,r,b]=windowBox||[0,0,1,1];
  const clip=windowBox?"inset("+[t,1-r,1-b,l].map(n=>n*100+"%").join(" ")+")":"";
  img.style.clipPath=clip;

}
function finishCommanderFrame(img,frame){
  img.commanderFrame=frame;
  paintCommanderFrame(img);
  img.dispatchEvent(new Event("commander-frame-ready"));
  const target=img.dataset.commanderSurface==="thumbnail"?img:img.parentElement;
  if(target){img.commanderFrameResizeTarget=target;commanderFrameResize?.observe(target);}
}
function runCommanderFrameJobs(){
  commanderFrameWork=false;
  const framing=window.ECCommanderFraming,job=commanderFrameJobs.values().next().value;
  if(!framing||!job)return;
  commanderFrameJobs.delete(job);
  if(job.isConnected&&job.naturalWidth){
    const key=job.dataset.commanderFrame;
    let frame=framing.explicitFrame(key)||cachedCommanderFrames.get(key);
    if(!frame){
      try{
        const width=job.naturalWidth,height=job.naturalHeight;
        if(width*height<=800000){
          const canvas=document.createElement("canvas");
          canvas.width=width;canvas.height=height;
          const ctx=canvas.getContext("2d",{willReadFrequently:true});
          if(ctx){
            ctx.drawImage(job,0,0);
            frame=framing.sample(framing.raster(ctx.getImageData(0,0,width,height).data,width,height))||true;
          }
        }
        if(frame)saveCommanderFrame(key,frame);
      }catch(error){/* CORS-restricted or unavailable pixels: fit the source without guessing. */}
    }
    finishCommanderFrame(job,frame||true);
  }
  scheduleCommanderFrameJobs();
}
function scheduleCommanderFrameJobs(){
  if(commanderFrameWork||!commanderFrameJobs.size)return;
  commanderFrameWork=true;
  if(window.requestIdleCallback)requestIdleCallback(runCommanderFrameJobs,{timeout:750});
  else setTimeout(runCommanderFrameJobs,60);
}
function bindCommanderCoverFraming(root){
  if(!window.ECCommanderFraming)return;
  if(!commanderFrameObserver&&globalThis.IntersectionObserver){
    commanderFrameObserver=new IntersectionObserver(entries=>{
      for(const {target,isIntersecting} of entries)if(isIntersecting){
        commanderFrameObserver.unobserve(target);
        commanderFrameJobs.add(target);
      }
      scheduleCommanderFrameJobs();
    },{rootMargin:"180px 0px"});
  }
  if(!commanderFrameResize&&globalThis.ResizeObserver){
    commanderFrameResize=new ResizeObserver(entries=>{
      for(const {target} of entries){
        const img=target.tagName==="IMG"?target:target.querySelector(":scope > img[data-commander-frame]");
        if(img)paintCommanderFrame(img);
      }
    });
  }
  for(const img of boundCommanderFrames)if(!img.isConnected){
    commanderFrameObserver?.unobserve(img);
    if(img.commanderFrameResizeTarget)commanderFrameResize?.unobserve(img.commanderFrameResizeTarget);
    commanderFrameJobs.delete(img);
    boundCommanderFrames.delete(img);
  }
  for(const img of root.querySelectorAll("img[data-commander-frame]")){
    if(boundCommanderFrames.has(img))continue;
    boundCommanderFrames.add(img);
    const ready=()=>{
      if(!img.isConnected||!img.naturalWidth)return;
      const key=img.dataset.commanderFrame;
      const frame=window.ECCommanderFraming.explicitFrame(key)||cachedCommanderFrames.get(key);
      if(frame){finishCommanderFrame(img,frame);return;}
      img.commanderFrame=true;
      paintCommanderFrame(img);
      if(commanderFrameObserver)commanderFrameObserver.observe(img);
      else{commanderFrameJobs.add(img);scheduleCommanderFrameJobs();}
    };
    const retryDisplay=()=>{
      const framing=window.ECCommanderFraming,key=img.dataset.commanderFrame;
      if(framing.rotation(key)){
        const source=We(key.split(":")[1],"art_crop");
        img.dataset.commanderFrame=framing.artKey(source);
        img.dataset.commanderSubstitute="1";
        // The portrait and the bounded poster have different source geometry.
        // Leave the stored crop alone and auto-frame only the substitute.
        delete img.dataset.commanderCrop;
        delete img.dataset.commanderNudge;
        delete img.dataset.commanderPainted;
        img.src=source;return;
      }
      if(!img.hasAttribute("crossorigin"))return;
      const src=img.getAttribute("src");
      img.removeAttribute("crossorigin");
      if(src)img.src=src;
    };
    img.addEventListener("load",ready);
    img.addEventListener("error",retryDisplay);
    if(img.complete){if(img.naturalWidth)ready();else retryDisplay();}
  }
}
function fc(deck,priority){
  var card=ii(deck),url=deckTileImage(deckCommanderImage(deck),false,card?.s);
  return url?'<img class="cardimg" src="'+o(url)+'" alt="'+o(card.n)+'" width="488" height="680"'+
    (priority?' loading="eager" fetchpriority="'+priority+'"':' loading="lazy"')+'>':"";
}
function deckCommanderLabel(names,colors,recent=false){
  const full=names.join(" + ");
  const compact=names.map(name=>name.split(/\s*\/\/\s*/,1)[0].trim()).join(" + ");
  const name=compact===full?o(full):'<span class="vh">'+o(full)+'</span><span aria-hidden="true">'+o(compact)+'</span>';
  const shell=recent?'<span class="dt-commander">':'<p class="eyebrow dc dt-commander">';
  return shell+'<span class="dt-commander-name" title="'+o(full)+'">'+name+
    '</span><span class="dt-commander-pips">'+ed(Array.isArray(colors)?colors:[])+'</span>'+(recent?'</span>':'</p>');
}
function Mn(){
  let latest;
  for(const id of Object.keys(h.decks)){
    if(latest===undefined||(h.decks[id].opened||0)>(h.decks[latest].opened||0))latest=id;
  }
  return latest;
}function ca(e,t){t=t||{};var n=Rt(e),cover=deckTileCoverSource(e,n.art),priority=t.lead?"high":t.priority||"",a=qs(e),r=ue(e),s=Ht(e),valuation=deckCoverState(e),i=valuation.count,l=h.pins.indexOf(e.id)>-1,c=e.kind!=="showcase"&&!valuation.complete,u=e.kind==="showcase"?[e.cmdName||""]:Ae(e),d=e.kind==="showcase"?e.ci:Ft((e.cmd||[]).map(ee).filter(Boolean)),f=e.kind==="showcase"?"":"#/deck/"+e.id,p=r&&s!=="invalid"?r.bracket:"\u2014",y=r&&s!=="invalid"?r.score.toFixed(1):"\u2014",v=r&&r.from==="sample"||!r&&e.kind!=="showcase",g=c?'<span class="chip draft"><b class="n">'+i+"</b> / 100 \xB7 Draft</span>":(s==="current"&&r?'<span class="chip"><b class="n">'+p+'</b> Bracket</span><span class="chip"><b class="n">'+y+'</b> EverCraft Score</span>':"")+(valuation.complete?deckCoverPriceChip(e):'<span class="chip"><b class="n">'+i+"</b> cards</span>");return'<div class="dtile'+(t.lead?" live":"")+'" style="'+Ja({col:a})+'" id="dt-'+o(e.id)+'">'+(f?'<a class="dt-hit" href="'+f+'" aria-label="Open '+o(e.name)+'"></a>':'<button class="dt-hit" data-a="other" aria-label="Open '+o(e.name)+'"></button>')+(cover?'<div class="deck-tile-art" aria-hidden="true"><img class="bg" src="'+o(cover)+'" alt="" width="626" height="457"'+deckCoverFrameAttributes(e,cover)+(priority?' loading="eager" fetchpriority="'+priority+'"':' loading="lazy"')+"></div>":"")+'<div class="sh"></div><div class="dt-card">'+(fc(e,priority)||(cover?'<img class="cardimg" src="'+o(cover)+'" alt="'+o(u.join(" + "))+'" width="488" height="680" loading="'+(t.lead?"eager":"lazy")+'">':""))+'</div><div class="dt-txt">'+deckCommanderLabel(u,d)+"<h2>"+o(e.name)+'</h2><div class="dt-meta">'+g+'</div></div>'+(n.artist||n.cover?'<p class="dt-cr">'+(n.artist?"Art by "+o(n.artist):"")+(n.cover?(n.artist?" \xB7 deck cover":"Deck cover"):"")+'</p>':"")+'<div class="dt-flags">'+(t.lastOpened?'<span class="lo-tag">Last opened</span>':"")+(l?'<span class="pin-tag" aria-label="Pinned">'+m.pin+"</span>":"")+'</div><button class="dt-more ib" data-dmore="'+o(e.id)+'" aria-label="More for '+o(e.name)+'">'+m.more+"</button></div>"}function pc(e){var t=h.decks[e],n=h.pins.indexOf(e)>-1,a=t.kind!=="showcase";le("<h3>"+o(t.name)+'</h3><div class="dmore" style="display:grid;gap:8px;margin-top:14px"><button class="printbtn" data-a="pin" data-id="'+o(e)+'" style="margin:0">'+m.pin+"<span><b>"+(n?"Unpin":"Pin to top")+"</b><small>"+(n?"Returns to its sorted place":"Keeps it at the top of Decks")+"</small></span></button>"+(a?'<a class="printbtn" href="#/deck/'+o(e)+'" style="margin:0">'+m.over+"<span><b>Open deck</b><small>Overview</small></span>"+m.next+'</a><button class="printbtn" data-a="export" data-id="'+o(e)+'" style="margin:0">'+m.share+'<span><b>Export decklist</b><small>Export as plain text</small></span></button><button class="printbtn" data-a="rename" data-id="'+o(e)+'" style="margin:0">'+m.pencil+'<span><b>Rename deck</b><small>Updates the name everywhere this deck appears</small></span></button><button class="printbtn" data-a="sharedeck" data-id="'+o(e)+'" style="margin:0">'+m.link+'<span><b>Share deck</b><small>Create a read-only link</small></span></button><button class="printbtn" data-a="vis" data-id="'+o(e)+'" style="margin:0">'+m.eye+"<span><b>Visibility</b><small>"+o(kc(t))+'</small></span></button><div class="menu-div" role="separator"></div><button class="printbtn danger" data-a="deldeck" data-id="'+o(e)+'" style="margin:0">'+m.trash+"<span><b>Delete deck</b><small>Removes it everywhere and revokes its links</small></span></button>":"")+"</div>")}function mc(){var e=new Date().getHours();return e>=5&&e<12?"Good morning":e>=12&&e<17?"Good afternoon":"Good evening"}function updateHomeGreeting(){
  const greeting=document.getElementById("home-greeting-time");
  const name=document.getElementById("home-greeting-name");
  const salutation=mc(),displayName=ni();
  if(greeting&&greeting.textContent!==salutation)greeting.textContent=salutation;
  if(name&&name.textContent!==displayName)name.textContent=displayName;
}
function scheduleHomeGreeting(){
  clearTimeout(scheduleHomeGreeting.timer);
  if(M.base!=="home"||document.hidden)return;
  const next=new Date(),hour=next.getHours();
  next.setHours(hour<5?5:hour<12?12:hour<17?17:29,0,0,0);
  scheduleHomeGreeting.timer=setTimeout(()=>{
    updateHomeGreeting();
    scheduleHomeGreeting();
  },Math.max(1000,next-Date.now()));
}
document.addEventListener("visibilitychange",()=>{
  if(M.base!=="home")return;
  if(!document.hidden)updateHomeGreeting();
  scheduleHomeGreeting();
});
const textMotionPreference=matchMedia("(prefers-reduced-motion: reduce)");
const textReveals=new WeakMap();
textMotionPreference.addEventListener("change",event=>{
  if(event.matches)document.getAnimations().forEach(animation=>{
    if(animation.id==="evercraft-text-reveal")animation.cancel();
  });
});
function revealText(element,{from=.15,delay=0,rise=false,offsetX=0}={}){
  if(!element?.animate||textMotionPreference.matches||document.hidden)return;
  textReveals.get(element)?.cancel();
  const transform=offsetX?"translateX":rise?"translateY":null;
  const frames=transform
    ?[{opacity:from,transform:transform+"("+(offsetX||5)+"px)"},{opacity:1,transform:transform+"(0)"}]
    :[{opacity:from},{opacity:1}];
  const animation=element.animate(frames,{
    duration:440,delay,easing:"cubic-bezier(.25,.55,.3,1)",fill:delay?"backwards":"none"
  });
  animation.id="evercraft-text-reveal";
  textReveals.set(element,animation);
}
function replayGreetingOnReturn(greeting,replay){
  var screen=greeting?.closest(".screen");
  if(!screen)return;
  function greetingIsAboveViewport(){
    var bar=screen.previousElementSibling;
    var top=Math.max(screen.getBoundingClientRect().top,bar?.classList.contains("bar")?bar.getBoundingClientRect().bottom:0);
    return greeting.getBoundingClientRect().bottom<=top;
  }

  var last=screen.scrollTop,away=greetingIsAboveViewport();
  screen.addEventListener("scroll",function(){
    var top=screen.scrollTop;
    var scrolledUp=top<last;
    last=top;
    if(greetingIsAboveViewport()){
      away=true;
    }else if(away&&scrolledUp){
      away=false;
      replay();
    }
  },{passive:true});
}
function revealHomeCopy(copy,delay=0){
  revealText(copy.querySelector("#home-title"),{rise:true});
  const greeting=copy.querySelector("#greet");
  if(!greeting?.animate||textMotionPreference.matches||document.hidden)return;
  textReveals.get(greeting)?.cancel();
  const animation=greeting.animate([
    {opacity:0,transform:"translate(-8px,-4px)"},
    {opacity:.55,transform:"translate(-1px,-3px)",offset:.57},
    {opacity:1,transform:"translate(0,0)"}
  ],{duration:1500,delay,easing:"cubic-bezier(.32,0,.32,1)",fill:"backwards"});
  animation.id="evercraft-text-reveal";
  textReveals.set(greeting,animation);
}
function playHomeIntro(){
  if(document.hidden)return;
  const copy=Bt.querySelector(".home-masthead .hello[data-home-intro]");
  if(!copy)return;
  // Let the first visible shell frame settle before the same lift used by section headings.
  revealHomeCopy(copy,140);
  copy.removeAttribute("data-home-intro");
}
document.addEventListener("visibilitychange",function(){
  if(M.base!=="home")return;
  if(document.hidden){
    const greeting=Bt.querySelector(".home-masthead .hello");
    if(greeting?.closest("main.screen")?.scrollTop<=1)greeting.setAttribute("data-home-intro","");
  }else{
    requestAnimationFrame(playHomeIntro);
  }
});
function presentHomeGreeting(){
  const greeting=Bt.querySelector("#greet");
  const copy=greeting?.closest(".hello");
  if(!copy)return;
  replayGreetingOnReturn(greeting,()=>{
    if(copy.hasAttribute("data-home-intro"))playHomeIntro();
    else revealHomeCopy(copy);
  });
  requestAnimationFrame(playHomeIntro);
}
let homeSkyStart;
function homeSkyMotion(){
  if(Cs("home-motion")==="0"||navigator.connection?.saveData)return "";
  const now=performance.now();
  if(homeSkyStart===undefined||(!Bt.querySelector(".home-masthead")&&now-homeSkyStart>=4400))homeSkyStart=now;
  const phase=Math.round(now-homeSkyStart);
  if(phase>=4400)return "";
  return '<div class="home-sky-motion" aria-hidden="true" style="--sky-phase:'+phase+'ms">'+
    '<div class="home-scene-clouds"></div><div class="home-scene-flock"><i></i><i></i><i></i><i></i><i></i></div></div>';
}
Me.home=function(){
  scheduleHomeGreeting();
  presentHomeGreeting();
  updateHomeCardFeed();
  refreshHomeReleases();
};
function deckLibraryDisplayName(){
  const name=ni();
  return name ? name+"’s" : "Your";
}
function revealLibraryTitle(title){
  revealText(title?.querySelector(".deck-library-display-name"),{offsetX:-12});
  revealText(title?.querySelector(".deck-library-label"),{from:0,delay:140});
}
Me.decks=function(){
  const title=Bt.querySelector("#deck-library-title");
  replayGreetingOnReturn(title,()=>revealLibraryTitle(title));
};
function renderRecentDeck(deck,showRecency) {
  var cover = deckTileCoverSource(deck);
  var showcase = deck.kind === "showcase";
  var commander = showcase ? [deck.cmdName||""] : Ae(deck);
  var colors = showcase ? deck.ci : Ft((deck.cmd || []).map(ee).filter(Boolean));
  var tag = showcase ? 'button type="button" data-a="other"' : 'a href="#/deck/'+o(deck.id)+'"';
  var elapsed = showRecency&&deck.opened ? Math.max(0, (Date.now()-deck.opened)/60000) : null;
  var when = elapsed === null ? "" : elapsed < 1 ? "Just now" : elapsed < 60 ? Math.floor(elapsed)+" m ago" : elapsed < 1440 ? Math.floor(elapsed/60)+" h ago" : Math.floor(elapsed/1440)+" d ago";
  return '<'+tag+' class="row-deck recent-deck" id="recent-'+o(deck.id)+'">'+
    (cover ? (deckCanFrameCover(deck)&&window.ECCommanderFraming?.artKey(cover)?'<span class="recent-deck-art"><img src="'+o(cover)+'" alt="" width="72" height="52"'+deckCoverFrameAttributes(deck,cover,"thumbnail-box")+'></span>':'<img src="'+o(cover)+'" alt="" width="72" height="52">') : '<span class="recent-deck-placeholder" aria-hidden="true">'+m.grid+'</span>')+
    '<div class="recent-deck-name"><b>'+o(deck.name)+'</b>'+deckCommanderLabel(commander,colors,true)+'</div>'+
    (when ? '<span class="when">'+o(when)+'</span>' : '')+(showcase ? '</button>' : '</a>');
}
function vc(){
  const featured=h.decks[Mn()];
  const decks=Object.values(h.decks);
  const hasOnlySamples=!decks.some(deck=>!["sample","test","showcase"].includes(deck.kind));
  const recent=decks.filter(deck=>deck!==featured).sort((a,b)=>(b.opened||0)-(a.opened||0)).slice(0,4);
  return ae({})+'<main class="screen"><section class="home-masthead" aria-labelledby="home-title">'+primaryArtwork("home","home-original-art",homeSkyMotion())+'<div class="hello"'+(document.querySelector(".hello:not([data-home-intro]) #greet")?"":" data-home-intro")+'><p class="eyebrow" id="greet"><span id="home-greeting-time">'+o(mc())+'</span> <span id="home-greeting-name">'+o(ni())+'</span></p><h1 id="home-title">Home</h1></div></section>'+
    (hasOnlySamples?'<div class="newdeck-top"><button class="btn pri" data-a="newdeck">'+m.plus+'Create your first deck</button></div>':"")+
    '<p class="resume-l"><i style="background:'+qs(featured)+'"></i>'+(hasOnlySamples?"Sample deck":"Last opened")+'</p>'+ca(featured,{lead:true,resume:true})+
    (recent.length?'<h2 class="vh2">'+(hasOnlySamples?"More sample decks":"Recent decks")+' <a class="link" href="#/decks">All decks '+m.next+"</a></h2>"+recent.map(deck=>renderRecentDeck(deck,!hasOnlySamples)).join(""):"")+'<div id="home-new-cards"></div>'+(Qo()?"":'<p class="instlink"><button class="link" data-a="install">'+m.install+"Install EverCraft on this phone</button></p>")+se+"</main>";
}
function ef(e){var t=Math.round((X()-(e||0))/6e4);if(t<1)return"now";if(t<60)return t+" min";var n=Math.round(t/60);return n<24?n+" h":Math.round(n/24)+" d"}const deckLibraryBatchSize=24;
var wt={q:"",sort:"opened",limit:deckLibraryBatchSize};
function gc(){
  const query=wt.q.trim().toLowerCase();
  let decks=Object.values(h.decks);
  if(query)decks=decks.filter(deck=>(deck.name+" "+(deck.kind==="showcase"?deck.cmdName:Ae(deck).join(" "))).toLowerCase().includes(query));
  const numericKey={opened:deck=>deck.opened||0,price:si,bracket:deck=>ue(deck)?.bracket||0}[wt.sort];
  if(!numericKey)return decks.sort((a,b)=>a.name.localeCompare(b.name)||(a.created||0)-(b.created||0));
  const values=new Map(decks.map(deck=>[deck,numericKey(deck)]));
  return decks.sort((a,b)=>values.get(b)-values.get(a)||(a.created||0)-(b.created||0));
}
function deckLibraryRows(){
  const remaining=new Map(gc().map(deck=>[deck.id,deck]));
  const pinned=[];
  for(const id of h.pins){
    const deck=remaining.get(id);
    if(deck){pinned.push(deck);remaining.delete(id)}
  }
  return {decks:[...pinned,...remaining.values()],pinned:pinned.length,latest:Mn()};
}
function kr(rows=deckLibraryRows(),start=0){
  if(!rows.decks.length)return '<p class="empty">No deck matches “'+o(wt.q)+'”.</p>';
  return rows.decks.slice(start,wt.limit).map((deck,offset)=>{
    const index=start+offset;
    const divider=rows.pinned&&index===rows.pinned?'<h2 class="vh2">All decks</h2>':"";
    return divider+ca(deck,{lastOpened:deck.id===rows.latest,resume:true,priority:index===0?"high":index<3?"auto":""});
  }).join("");
}
function deckLibraryMore(rows){
  const remaining=rows.decks.length-wt.limit;
  return remaining>0?'<button type="button" class="btn wide" data-a="deck-library-more">Show more decks ('+remaining+' remaining)</button>':"";
}
function renderDeckLibraryResults(){
  wt.limit=deckLibraryBatchSize;
  const rows=deckLibraryRows();
  const list=document.getElementById("dlist");
  list.innerHTML=kr(rows);
  document.getElementById("deck-library-more").innerHTML=deckLibraryMore(rows);
  Qa(list);
  bindDeckCoverPrices();
}
I["deck-library-more"]=function(){
  const rows=deckLibraryRows(),start=wt.limit;
  if(start>=rows.decks.length)return;
  wt.limit+=deckLibraryBatchSize;
  const list=document.getElementById("dlist");
  list.insertAdjacentHTML("beforeend",kr(rows,start));
  document.getElementById("deck-library-more").innerHTML=deckLibraryMore(rows);
  for(const deck of rows.decks.slice(start,wt.limit))Qa(document.getElementById("dt-"+deck.id));
  bindDeckCoverPrices();
  document.getElementById("dt-"+rows.decks[start].id)?.querySelector(".dt-hit,button")?.focus({preventScroll:true});
};
var deckSearchOpen={};
function deckSearch(id,label,placeholder,query){
  var open=!!deckSearchOpen[id];
  return '<div class="search deck-search'+(open?' is-open':'')+'">'+
    '<button type="button" class="deck-search-toggle" aria-controls="'+id+'" aria-expanded="'+open+'" aria-label="'+o(open?"Close search":label)+'">'+m.search+'</button>'+
    '<input id="'+id+'" type="search" aria-label="'+o(label)+'" placeholder="'+o(placeholder)+'" value="'+o(query)+'" autocomplete="off" enterkeyhint="search"'+(open?"":" disabled")+'></div>';
}
function bindDeckSearch(id,label){
  var input=document.getElementById(id),wrap=input?.closest(".deck-search");
  if(!wrap)return;
  var toggle=wrap.querySelector("button");
  var screen=wrap.closest(".sheet")?null:Bt.querySelector("main.screen"),scrollStart=Math.max(0,screen?.scrollTop||0);
  function close(restoreFocus){
    deckSearchOpen[id]=false;
    wrap.classList.remove("is-open");
    toggle.setAttribute("aria-expanded","false");
    toggle.setAttribute("aria-label",label);
    input.disabled=true;
    if(input.value){
      input.value="";
      input.dispatchEvent(new Event("input"));
    }
    if(restoreFocus)document.querySelector('[aria-controls="'+id+'"].deck-search-toggle')?.focus({preventScroll:true});
  }
  toggle.addEventListener("click",function(){
    if(deckSearchOpen[id]){close(true);return}
    scrollStart=Math.max(0,screen?.scrollTop||0);
    deckSearchOpen[id]=true;
    wrap.classList.add("is-open");
    toggle.setAttribute("aria-expanded","true");
    toggle.setAttribute("aria-label","Close search");
    input.disabled=false;
    input.focus({preventScroll:true});
  });
  screen?.addEventListener("scroll",function(){
    if(!deckSearchOpen[id]||!wrap.isConnected||(id==="dq"&&input.value.trim()))return;
    var top=Math.max(0,screen.scrollTop);
    scrollStart=Math.min(scrollStart,top);
    if(top-scrollStart>=44)close(false);
  },{passive:true});
  input.addEventListener("keydown",function(event){
    if(event.key==="Escape"&&!document.querySelector(".viewer,.sheet,.drawer")){
      event.preventDefault();
      close(true);
    }
  });
}
let libraryWarmupKey;
let launchArtWarmup,launchArtWarmupTimer;
function sendLaunchArtToWorker(){
  if(launchArtWarmup?.length&&navigator.onLine&&navigator.serviceWorker?.controller){
    navigator.serviceWorker.controller.postMessage({type:"warm-launch-art",urls:launchArtWarmup});
  }
}
function rememberLaunchArt(decks){
  const tiles={};
  const urls=[];
  for(const deck of decks){
    const slug=deck.cmd?.[0];
    const cover=deckTileCoverSource(deck);
    const card=deckTileImage(deckCommanderImage(deck),false,slug);
    tiles[deck.id]={key:window.EC5TileArtKey?.(deck,h.cardDB[slug]),cover,card};
    urls.push(cover,card);
  }
  try {
    const manifest=JSON.stringify(tiles);
    if(localStorage.getItem("evercraft.launch-tiles.v1")!==manifest)localStorage.setItem("evercraft.launch-tiles.v1",manifest);
  } catch(error) {}
  const avatar=Bt.querySelector(".nav-avatar img");
  urls.push(avatar?.currentSrc||avatar?.src);
  const images=[...new Set(urls.filter(url=>url&&!url.startsWith("data:")&&!url.startsWith("blob:")))];
  if(images.join("|")!==launchArtWarmup?.join("|")){
    launchArtWarmup=images;
    clearTimeout(launchArtWarmupTimer);
    launchArtWarmupTimer=setTimeout(sendLaunchArtToWorker,450);
  }
}
navigator.serviceWorker?.addEventListener("controllerchange",sendLaunchArtToWorker);
window.addEventListener("online",sendLaunchArtToWorker);
function warmLibraryArtwork(route){
  const restricted=navigator.connection?.saveData;
  const pinned=h.pins.map(id=>h.decks[id]).filter(Boolean);
  const recent=Object.values(h.decks).sort((a,b)=>(b.opened||0)-(a.opened||0));
  const limit=restricted?1:10;
  const candidates=new Set([...recent.slice(0,5),...pinned]);
  if(candidates.size<limit)for(const deck of gc()){
    candidates.add(deck);
    if(candidates.size===limit)break;
  }
  const visible=[...candidates].slice(0,limit);
  rememberLaunchArt(visible);
  if(restricted)return;
  const images=visible.slice(0,6).flatMap(deck=>[
    deckTileCoverSource(deck),
    deckTileImage(deckCommanderImage(deck),false,deck.cmd?.[0])
  ]);
  const key=images.join("|");
  if(key===libraryWarmupKey)return;
  Zn(images);
  const warmNext=()=>{
    if(M.base!==route||key===libraryWarmupKey)return;
    libraryWarmupKey=key;
    // Library may use a bundled tile, but Overview paints the exact original.
    // Give only the latest deck's distinct original a head start in the idle queue.
    const lead=recent[0], original=lead&&deckCoverSource(lead);
    if(original&&original!==deckTileImage(original,true,lead.cmd?.[0]))Zn([original]);
    Zn(["img/home-citadel.webp"]);
    recent.filter(deck=>deck.kind!=="showcase").slice(0,2).forEach((deck,index)=>{
      warmDeckRecommendations(deck,index===0);
      warmDeckArt(deck,index===0?12:6);
    });
  };
  if(window.requestIdleCallback)requestIdleCallback(warmNext,{timeout:600});
  else setTimeout(warmNext,140);
}
document.addEventListener("pointerdown",event=>{
  if(navigator.connection?.saveData)return;
  const link=event.target.closest?.('a[href^="#/"]');
  const [,route,id]=(link?.getAttribute("href")||"").split("/");
  if(route==="cards"||route==="new")Xr();
  if(Object.hasOwn(discoveryBanners,route)){
    const art=discoveryBanners[route];
    const size=innerWidth*(devicePixelRatio||1)>896?1672:896;
    Zn(["img/evercraft-"+art+"-banner-"+size+".webp"],true);
  }
  const deck=h.decks[id];
  if(deck&&route==="deck"){
    const cover=deckCoverSource(deck);
    Zn([cover,deckCommanderImage(deck)],true);
  }
},{passive:true});
const discoveryBanners=Object.freeze({decks:"library",cards:"directory",new:"magic"});
function primaryArtwork(route,style,decor=""){
  const selected=discoveryBanners[route],home=route==="home";
  const small=selected?"img/evercraft-"+selected+"-banner-896.webp":home?"img/home-citadel.webp":"img/deck-library.webp";
  const variants=selected?' srcset="'+small+' 896w, img/evercraft-'+selected+'-banner-1672.webp 1672w" sizes="100vw"':"";
  const klass=selected?" discovery-banner-image":home?" home-masthead-art":" tools-masthead-art";
  const size=route==="tools"?'1536" height="512':'1672" height="941';
  return '<div class="primary-artwork '+style+'" aria-hidden="true"><img class="primary-artwork-image'+klass+'" src="'+small+'"'+variants+
    ' width="'+size+'" alt="" decoding="async" fetchpriority="high">'+decor+'</div>';
}
// A first offline visit can still use the cached mobile rendition if the
// browser initially selects the high-density asset from srcset.
document.addEventListener("error",event=>{
  const image=event.target;
  if(image.matches?.(".discovery-banner-image[srcset]")&&image.currentSrc!==image.src)image.removeAttribute("srcset");
},true);
function bc(){
  const rows=deckLibraryRows();
  var options=[["opened","Last opened"],["name","Name"],["price","Price"],["bracket","Bracket"]];
  return ae({})+'<main class="screen decks-screen"><section class="deck-masthead" aria-labelledby="deck-library-title">'+
    primaryArtwork("decks","library-original-art")+
    '<h1 id="deck-library-title" class="deck-library-name"><span class="deck-library-display-name">'+o(deckLibraryDisplayName())+'</span> <span class="deck-library-label">Library</span></h1>'+
    '<div class="deck-masthead-row"><div class="deck-library-count">Decks <span class="n cnt">'+Object.keys(h.decks).length+'</span></div>'+
    '<button class="btn deck-create" data-a="newdeck">'+m.plus+'<span>New Deck</span></button></div>'+
    '<div class="libtools">'+deckSearch("dq","Search decks","Search decks",wt.q)+
    '<label class="sortsel">'+m.sort+'<span class="vh">Sort decks</span><select id="dsort">'+options.map(function(option){
      return '<option value="'+option[0]+'"'+(wt.sort===option[0]?' selected':'')+'>'+option[1]+'</option>';
    }).join("")+'</select></label></div></section>'+
    '<div id="dlist">'+kr(rows)+'</div><div id="deck-library-more">'+deckLibraryMore(rows)+'</div>'+se+'</main>';
}
function yc(){h.shares=h.shares||{},h.social=h.social||{},(!h.social.friends||!h.social.friends.length)&&(h.social.friends=[{id:"friend-1",name:"Alex Rivera"}]),(!h.social.pods||!h.social.pods.length)&&(h.social.pods=[{id:"pod-a",name:"Pod A",members:[{id:"mem-a",name:"Sam Chen"}]},{id:"pod-b",name:"Pod B",members:[{id:"mem-b",name:"Riley Cole"}]}]),Object.keys(h.decks).forEach(function(e){qe(h.decks[e])})}function qe(e){return e&&(e.visibility||(e.visibility="private"),e.audiences=e.audiences||{friends:!1,pods:[],discover:!1},Array.isArray(e.audiences.pods)||(e.audiences.pods=[]),e.audiences.discover=!1,e)}function oi(e){return(h.social.pods||[]).filter(function(t){return t.id===e})[0]}function dt(e){return Object.keys(h.shares||{}).map(function(t){return h.shares[t]}).filter(function(t){return t&&t.deckId===e&&!t.revoked})}function An(e){qe(e);var t=e.audiences;return!t.friends&&!t.pods.length&&!t.discover&&!dt(e.id).length}function kc(e){return An(e)?"Private \xB7 Only you can view this deck.":wr(e)}function wr(e){qe(e);var t=[],n=e.audiences,a=dt(e.id).length;return n.friends&&t.push("Friends"),(n.pods||[]).forEach(function(r){var s=oi(r);t.push(s?s.name:r)}),!t.length&&a?"A read-only share link is active. The link is the only way others can view this deck.":t.length?t.join(", ")+" can view this deck."+(a?" A read-only share link is also active.":""):"Private \xB7 Only you can view this deck."}function li(e,t){if(e==="owner")return{role:"owner"};if(e==="friend")return{role:"friend",id:(h.social.friends[0]||{}).id};if(e==="pod-a"||e==="pod-b"){var n=oi(e==="pod-a"?"pod-a":"pod-b");return{role:"pod",podId:n&&n.id,memberId:n&&n.members[0]&&n.members[0].id}}return e==="link"?{role:"link",token:t||(dt(ci())[0]||{}).token}:{role:"stranger"}}function ci(){var e=document.querySelector("[data-share-id]");return e&&e.getAttribute("data-share-id")}function di(e,t){if(!e)return!1;if(qe(e),t=t||{role:"owner"},t.role==="owner")return!0;if(t.role==="link"){var n=t.token&&h.shares[t.token];return!!(n&&n.deckId===e.id&&!n.revoked)}return t.role==="friend"?!!e.audiences.friends:t.role==="pod"?(e.audiences.pods||[]).indexOf(t.podId)>-1:!1}function wc(){var e=new Uint8Array(16);if(window.crypto&&crypto.getRandomValues)crypto.getRandomValues(e);else for(var t=0;t<16;t++)e[t]=Math.floor(Math.random()*256);return Array.prototype.map.call(e,function(n){return("0"+n.toString(16)).slice(-2)}).join("")}function Cr(e){return location.origin+location.pathname+"#/s/"+e}function ui(e){var t=wc();return h.shares[t]={token:t,deckId:e,revoked:!1,created:X()},P(),t}function Er(e){Object.keys(h.shares||{}).forEach(function(t){h.shares[t]&&h.shares[t].deckId===e&&(h.shares[t].revoked=!0)}),P()}function fi(e){var t=h.decks[e];t&&(qe(t),t.visibility="private",t.audiences={friends:!1,pods:[],discover:!1},Er(e),P())}function Cc(e,t){(navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(e):Promise.reject()).then(function(){A(t,!1)}).catch(function(){var n=document.createElement("textarea");n.value=e,n.setAttribute("readonly",""),n.style.cssText="position:fixed;left:-999px",document.body.appendChild(n),n.select();try{document.execCommand("copy"),A(t,!1)}catch(a){A("Select the text and copy it.",!1)}n.remove()})}function Ec(e){var t=h.decks[e];t&&(le('<div data-share-id="'+o(e)+'"><h3>Rename deck</h3><label class="fld" style="margin-top:12px"><span>Deck name</span><input id="renamein" type="text" maxlength="80" value="'+o(t.name)+'" autocomplete="off"></label><div class="acts"><button class="btn" data-a="closesheet">Cancel</button><button class="btn pri" data-a="renamesave" data-id="'+o(e)+'">Save</button></div></div>'),setTimeout(function(){var n=document.getElementById("renamein");n&&(n.focus(),n.select())},30))}I.rename=function(e){Ec(e.id)};
function refreshRenamedDeck(deck) {
  if (M.base !== "decks" && M.base !== "home") {
    H(true);
    return;
  }
  var tile = document.getElementById("dt-"+deck.id);
  if (tile) {
    tile.querySelector(".dt-txt h2").textContent = deck.name;
    tile.querySelector(".dt-hit").setAttribute("aria-label","Open "+deck.name);
    tile.querySelector(".dt-more").setAttribute("aria-label","More for "+deck.name);
  }
  var recent = document.getElementById("recent-"+deck.id);
  if (recent) recent.querySelector(".recent-deck-name b").textContent = deck.name;
  var list = M.base === "decks" && document.getElementById("dlist");
  if (!list || (wt.sort !== "name" && !wt.q.trim())) return;
  var expected = document.createElement("template");
  const rows=deckLibraryRows();
  expected.innerHTML = kr(rows);
  document.getElementById("deck-library-more").innerHTML=deckLibraryMore(rows);
  var existing = new Map(Array.from(list.children,function(node){
    return [node.id || node.tagName+":"+node.className,node];
  }));
  var remaining = new Set();
  Array.from(expected.content.children).forEach(function(next,index){
    var node = existing.get(next.id || next.tagName+":"+next.className) || next;
    remaining.add(node);
    if (list.children[index] !== node) list.insertBefore(node,list.children[index] || null);
  });
  Array.from(list.children).forEach(function(node){if(!remaining.has(node))node.remove()});
  Qa(list);
}
function storeDeckName(deck,name) {
  if(deck.name===name)return true;
  const previousName=deck.name,previousEdited=deck.edited;
  deck.name=name;
  deck.edited=X();
  if(!P()){
    deck.name=previousName;
    if(previousEdited===undefined)delete deck.edited;
    else deck.edited=previousEdited;
    return false;
  }
  if(b.id===deck.id)Ha=name;
  return true;
}
I.renamesave=function(data){
  const deck=h.decks[data.id],input=document.getElementById("renamein"),name=input?.value.trim();
  if(!deck)return;
  if(!name||!storeDeckName(deck,name)){
    input?.focus();
    A(name?"Couldn’t save this deck name. Try again.":"Enter a deck name.",false);
    return;
  }
  K();
  refreshRenamedDeck(deck);
  confirmSuccess("Deck renamed");
};
function decklistRenameTitle(deck){
  return '<h1 class="decklist-title"><span class="decklist-rename">'+
    '<span class="decklist-title-text" role="button" tabindex="0" data-a="rename-inline" data-id="'+o(deck.id)+
    '" aria-label="Rename deck: '+o(deck.name)+'">'+o(deck.name)+'</span>'+
    '<span class="decklist-rename-slot"><button type="button" class="decklist-rename-icon" data-a="rename-inline" data-id="'+
    o(deck.id)+'" aria-label="Edit deck name">'+m.pencil+'</button></span></span></h1>'+
    '<p class="vh" id="decklist-name-error" role="status"></p>';
}
function deckTitleSelectionAt(title,event){
  if(!event||!event.detail||!Number.isFinite(event.clientX))return null;
  const point=document.caretPositionFromPoint?.(event.clientX,event.clientY);
  const range=point?document.createRange():document.caretRangeFromPoint?.(event.clientX,event.clientY);
  if(point)try{range.setStart(point.offsetNode,point.offset);range.collapse(true)}catch(error){return null}
  return range&&title.contains(range.startContainer)?range.cloneRange():null;
}
I["rename-inline"]=function(data,trigger,event){
  const deck=h.decks[data.id];
  if(!deck||M.base!=="list"||b.id!==deck.id)return;
  const heading=trigger.closest(".decklist-title"),title=heading?.querySelector(".decklist-title-text");
  if(!title||title.isContentEditable)return;
  const confirm=heading.querySelector(".decklist-rename-icon"),status=document.getElementById("decklist-name-error");
  const art=document.querySelector(".decklist-commander-art");
  const caret=deckTitleSelectionAt(title,event);
  const initialHeight=heading.getBoundingClientRect().height;
  const artHeight=art?.getBoundingClientRect().height;
  const pencil=confirm.innerHTML;
  const priorArtHeight=art?.style.height||"";
  const listeners=new AbortController();
  const listen=(node,name,fn,options={})=>node.addEventListener(name,fn,{...options,signal:listeners.signal});
  let composing=false,finished=false;
  const announce=message=>{if(status)status.textContent=message;};
  function focusTitle(){
    try{title.focus({preventScroll:true});}catch(error){title.focus();}
  }
  function finish(name,{focus=false}={}){
    if(finished)return;
    finished=true;listeners.abort();
    title.textContent=name;
    for(const attr of ["contenteditable","enterkeyhint","inputmode","spellcheck","autocorrect","autocomplete","aria-multiline","aria-invalid","aria-describedby"])
      title.removeAttribute(attr);
    title.setAttribute("role","button");
    title.setAttribute("aria-label","Rename deck: "+name);
    title.dataset.a="rename-inline";
    confirm.dataset.a="rename-inline";
    confirm.setAttribute("aria-label","Edit deck name");
    confirm.innerHTML=pencil;
    heading.classList.remove("is-title-editing");
    heading.style.minHeight="";
    if(art)art.style.height=priorArtHeight;
    announce("");
    if(focus){title.blur();focusTitle();}
  }
  function save(){
    if(finished||composing)return;
    const name=title.textContent.replace(/[\r\n]+/g," ").trim();
    if(!name||Array.from(name).length>80||!storeDeckName(deck,name)){
      title.setAttribute("aria-invalid","true");
      announce(!name?"Enter a deck name.":Array.from(name).length>80?"Use 80 characters or fewer.":"Couldn’t save this deck name. Try again.");
      focusTitle();return;
    }
    finish(name,{focus:true});
  }
  function insertPlain(text){
    const value=text.replace(/[\r\n\t]+/g," ");
    if(!value)return;
    if(document.execCommand?.("insertText",false,value))return;
    const selection=getSelection();
    const range=selection?.rangeCount?selection.getRangeAt(0):null;
    if(!range||!title.contains(range.commonAncestorContainer))return;
    range.deleteContents();
    const node=document.createTextNode(value);
    range.insertNode(node);range.setStartAfter(node);range.collapse(true);
    selection.removeAllRanges();selection.addRange(range);
  }
  heading.style.minHeight=initialHeight+"px";
  if(artHeight)art.style.height=artHeight+"px";
  heading.classList.add("is-title-editing");
  delete title.dataset.a;delete confirm.dataset.a;
  title.setAttribute("contenteditable","plaintext-only");
  if(!title.isContentEditable)title.setAttribute("contenteditable","true");
  title.setAttribute("role","textbox");
  title.setAttribute("aria-label","Deck name");
  title.setAttribute("aria-multiline","false");
  title.setAttribute("aria-describedby","decklist-name-error");
  for(const [attribute,value] of [["enterkeyhint","done"],["inputmode","text"],["spellcheck","false"],
    ["autocorrect","off"],["autocomplete","off"]])title.setAttribute(attribute,value);
  confirm.setAttribute("aria-label","Save deck name");
  confirm.innerHTML=m.check;
  listen(title,"compositionstart",()=>{composing=true;});
  listen(title,"compositionend",()=>{composing=false;});
  listen(title,"beforeinput",event=>{
    if(!composing&&!event.isComposing&&/^(insertParagraph|insertLineBreak)$/.test(event.inputType)){
      event.preventDefault();save();
    }
  });
  listen(title,"keydown",event=>{
    if(composing||event.isComposing||event.keyCode===229)return;
    if(event.key==="Enter"){event.preventDefault();save();}
    if(event.key==="Escape"){event.preventDefault();finish(deck.name,{focus:true});}
  });
  listen(title,"input",()=>{title.removeAttribute("aria-invalid");announce("");});
  listen(title,"paste",event=>{
    const text=event.clipboardData?.getData("text/plain");
    if(text==null)return;
    event.preventDefault();insertPlain(text);
  });
  listen(title,"drop",event=>event.preventDefault());
  listen(heading,"focusout",event=>{
    if(!heading.contains(event.relatedTarget))finish(deck.name);
  });
  listen(document,"pointerdown",event=>{
    if(!heading.contains(event.target)){finish(deck.name);title.blur();}
  },{capture:true});
  listen(window,"hashchange",()=>finish(deck.name));
  listen(confirm,"pointerdown",event=>event.preventDefault());
  listen(confirm,"click",event=>{event.preventDefault();event.stopPropagation();save();});
  focusTitle();
  const selected=getSelection();
  const position=caret||document.createRange();
  if(!caret){position.selectNodeContents(title);position.collapse(false);}
  selected?.removeAllRanges();selected?.addRange(position);
};
document.addEventListener("keydown",event=>{
  const title=event.target.closest?.(".decklist-title-text[data-a='rename-inline']");
  if(event.defaultPrevented||!title||!["Enter"," "].includes(event.key))return;
  event.preventDefault();
  I["rename-inline"](title.dataset,title,event);
});
function pi(e){var t=h.decks[e];if(t){qe(t);var n=dt(e),a=n[0]&&n[0].token,r=a?Cr(a):"";le('<div data-share-id="'+o(e)+'"><h3>Share deck</h3><p class="mut" style="margin-top:6px;font-size:14px">A read-only link lets someone view this deck. It does not add Friends or Pods, and it is not the same as exporting the plain-text list.</p>'+(a?'<label class="fld" style="margin-top:14px"><span>Read-only link</span><input id="shareurl" class="share-url" type="text" readonly value="'+o(r)+'"></label><div class="acts"><button class="btn" data-a="sharecopy" data-id="'+o(e)+'">Copy link</button>'+(navigator.share?'<button class="btn pri" data-a="shareshare" data-id="'+o(e)+'">Share</button>':"")+'</div><p class="credit">This link is active. Anyone who has it can view the deck until you make the deck private, revoke the link, or delete the deck.</p>':'<div class="acts"><button class="btn pri" data-a="sharecreate" data-id="'+o(e)+'">Create a read-only link</button></div><p class="credit">No link is active. Creating one grants access through that link only.</p>')+'<p class="credit">This link works only in this browser. Export the decklist to share it with someone else.</p></div>')}}I.sharedeck=function(e){pi(e.id)},I.sharecreate=function(e){ui(e.id),pi(e.id)},I.sharecopy=function(e){var t=document.getElementById("shareurl");Cc(t?t.value:Cr(dt(e.id)[0].token),"Link copied.")},I.shareshare=function(e){var t=h.decks[e.id],n=document.getElementById("shareurl"),a=n?n.value:"";navigator.share&&navigator.share({title:t?t.name:"EverCraft deck",text:"A read-only EverCraft deck.",url:a}).catch(function(){})};function da(e){var t=h.decks[e];if(t){qe(t);var n=t.audiences,a=An(t),r=dt(e).length,s='<label class="vis-opt'+(n.friends?" on":"")+'"><input type="checkbox" data-vis="friend" data-id="'+o(e)+'"'+(n.friends?" checked":"")+"><span><b>Friends</b><small>"+o((h.social.friends||[]).map(function(l){return l.name}).join(", ")||"Your friends")+"</small></span></label>";(h.social.pods||[]).forEach(function(l){var c=n.pods.indexOf(l.id)>-1;s+='<label class="vis-opt'+(c?" on":"")+'"><input type="checkbox" data-vis="pod" data-id="'+o(e)+'" data-pod="'+o(l.id)+'"'+(c?" checked":"")+"><span><b>"+o(l.name)+"</b><small>"+o((l.members||[]).map(function(u){return u.name}).join(", "))+"</small></span></label>"});var i=Sr(t,"owner");le('<div data-share-id="'+o(e)+'"><h3>Visibility</h3><p class="vis-line" id="visline">'+o(wr(t))+'</p><div class="vis-opts">'+s+'</div><p class="credit">You can choose more than one audience. Discover is not in this menu yet.</p>'+(r?'<p class="credit">A read-only share link is active.</p>':'<p class="credit">No share link is active. Create one from Share deck.</p>')+(a?"":'<div class="acts"><button class="btn" data-a="visprivate" data-id="'+o(e)+'">Make private</button></div>')+'<div class="simbox"><p class="eyebrow">Simulated access check</p><label class="fld"><span>View as</span><select id="simview" data-id="'+o(e)+'"><option value="owner">You (owner)</option><option value="friend">A friend (Alex Rivera)</option><option value="pod-a">A member of Pod A (Sam Chen)</option><option value="pod-b">A member of Pod B (Riley Cole)</option><option value="link">Anyone with the active link</option><option value="stranger">Someone else</option></select></label><p id="simres">'+i+'</p><p class="credit">This check runs in this browser only. It is not server enforcement.</p></div></div>')}}function Sr(e,t){var n=(dt(e.id)[0]||{}).token,a=di(e,li(t,n));return t==="link"&&!n?"Cannot view this deck. No share link is active.":a?"Can view this deck.":"Cannot view this deck."}function tf(e){var t=h.decks[e],n=document.getElementById("visline"),a=document.getElementById("simres"),r=document.getElementById("simview");t&&(n&&(n.textContent=wr(t)),a&&r&&(a.textContent=Sr(t,r.value).replace(/<[^>]+>/g,"")))}I.vis=function(e){da(e.id)},I.visfriend=function(e){var t=h.decks[e.id];t&&(qe(t),t.audiences.friends=!t.audiences.friends,t.visibility=An(t)?"private":"shared",P(),da(e.id))},I.vispod=function(e){var t=h.decks[e.id];if(t){qe(t);var n=t.audiences.pods.indexOf(e.pod);n>-1?t.audiences.pods.splice(n,1):t.audiences.pods.push(e.pod),t.visibility=An(t)?"private":"shared",P(),da(e.id)}},I.visprivate=function(e){fi(e.id),da(e.id)},I.deldeck=function(e){var t=h.decks[e.id];t&&le("<h3>Delete "+o(t.name)+'?</h3><p class="mut" style="margin-top:6px;font-size:14px">This removes <b>'+o(t.name)+'</b> from My Decks, Pinned, Recent and any shared views, and revokes its links. This can\u2019t be undone.</p><div class="acts"><button class="btn" data-a="closesheet">Cancel</button><button class="btn danger" data-a="deldeckgo" data-id="'+o(e.id)+'">Delete deck</button></div>')},I.deldeckgo=function(e){var t=e.id,n=h.decks[t];if(!n){K();return}Er(t),delete h.decks[t],h.pins=h.pins.filter(function(a){return a!==t}),b.id===t&&(b.id=null,E=null,Ha=""),P(),K(),location.hash="#/decks",H(!0),confirmSuccess("Deck deleted")};function Sc(){return ae({back:"#/home",backLabel:"Home",title:"Shared deck"})+'<main class="screen share-page"><h1>This link is no longer active</h1><p class="mut">The owner made this deck private, revoked the link, or deleted the deck. Ask them for a new link if you still need it.</p><p class="credit">This preview is available only in this browser.</p></main>'}function xc(){var e=M.id,t=e&&h.shares[e],n=t&&!t.revoked&&h.decks[t.deckId];if(!n)return Sc();qe(n);var a=Ae(n),r=[],s=n.cards||{};Object.keys(s).forEach(function(l){var c=ee(l);c&&r.push({c,q:s[l]})}),r.sort(function(l,c){return l.c.n.localeCompare(c.c.n)});var i=r.map(function(l){return"<li><b>"+o(l.c.n)+"</b><span>"+l.q+"</span></li>"}).join("");return ae({back:"#/home",backLabel:"Home",title:"Shared deck"})+'<main class="screen share-page"><p class="eyebrow">Read-only shared deck</p><h1>'+o(n.name)+'</h1><p class="mut">Commander: <b>'+o(a.join(" + ")||"\u2014")+"</b> \xB7 "+br(n)+' cards</p><ul class="share-list">'+i+'</ul><p class="credit">You can view this deck through the link. You can\u2019t edit it. This is a local preview.</p></main>'}yc(),document.addEventListener("change",function(e){var t=e.target;if(t){if(t.id==="simview"){var n=t.getAttribute("data-id")||ci(),a=h.decks[n],r=document.getElementById("simres");a&&r&&(r.textContent=Sr(a,t.value))}t.getAttribute&&t.getAttribute("data-vis")==="friend"&&I.visfriend(t.dataset),t.getAttribute&&t.getAttribute("data-vis")==="pod"&&I.vispod(t.dataset)}}),document.addEventListener("keydown",function(e){if(e.key==="Enter"&&e.target&&e.target.id==="renamein"){e.preventDefault();var t=e.target.closest("[data-share-id]");I.renamesave({id:t&&t.getAttribute("data-share-id")})}});function mi(){
  return ae({})+'<main class="screen tools-page tools-hub">'+
    '<div class="tools-hero">'+primaryArtwork("tools","tools-original-art")+'<h1>Tools</h1></div><nav class="tools-grid" aria-label="Table tools">'+
    toolTile("scan",m.cam,"Card Price Scanner","Scan a card or search by name to check its printing and price.")+
    toolTile("ask",m.book,"Ask a Rules Question","Ask about a play and attach the cards involved.")+
    toolTile("stack",m.layers,"Build the Stack","Order spells and abilities, then resolve them in sequence.")+
    '</nav>'+toolsCredits()+'</main>';
}
function toolsCredits(){
  return '<details class="tools-credits"><summary>About this preview &amp; credits</summary>'+se+'</details>';
}
function toolTile(route,icon,title,description){
  return '<a class="tools-tile tools-tile-'+route+'" href="#/tools/'+route+'" aria-label="'+title+'">'+
    '<span class="tools-tile-icon" aria-hidden="true">'+icon+'</span><div class="tools-tile-copy">'+
    '<h2>'+title+'</h2><p>'+description+'</p></div><span class="tools-tile-arrow" aria-hidden="true">'+m.next+'</span></a>';
}
function hi(){return ae({back:"#/tools",backLabel:"Tools",title:"Card Price Scanner",sub:"Camera, photo, or name"})+'<main class="screen tools-page tool-workspace tool-workspace-scan"><section class="sec tool-form"><p class="prose">Find a card, then select its printing and finish to check the price.</p><div class="racts"><button class="btn pri" data-a="scan" data-m="detail" id="scango">'+m.cam+'Open camera</button><label class="btn upl">'+m.image+'Upload Photo<input type="file" accept="image/*" id="rup" class="vh"></label></div><label class="search" style="margin-top:12px">'+m.search+'<span class="vh">Search a card name</span><input id="rq" type="search" placeholder="Search a card name" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label><div id="rres" class="rres"></div><div id="rcards"></div><div id="price-history">'+priceHistoryMarkup()+'</div></section>'+toolsCredits()+"</main>"}function nf(){xo()}var Tr={cache:new Map(),pending:new Map()},In={next:{slow:0,fast:0},lock:0};function checkScryfallCooldown(){
  const remaining=In.lock-Date.now();
  if(remaining>0)throw new Error("Scryfall asked us to slow down. Try again in "+Math.ceil(remaining/1000)+" s.");
}
async function waitForScryfall(url,signal){
  if(signal.aborted)throw signal.reason;
  checkScryfallCooldown();
  const lane=/\/cards\/(search|collection)/.test(url)?"slow":"fast";
  const now=Date.now(),slot=Math.max(now,In.next[lane]);
  In.next[lane]=slot+(lane==="slow"?500:100);
  if(slot>now)await new Promise((resolve,reject)=>{
    const done=()=>{signal.removeEventListener("abort",abort);resolve()};
    const abort=()=>{clearTimeout(timer);reject(signal.reason)};
    const timer=setTimeout(done,slot-now);
    signal.addEventListener("abort",abort,{once:true});
  });
  if(signal.aborted)throw signal.reason;
  checkScryfallCooldown();
}
function scryfallRetryDelay(value){
  const seconds=value?.trim();
  const now=Date.now();
  const duration=/^\d+$/.test(seconds||"")?Number(seconds)*1000:seconds?Date.parse(seconds)-now:NaN;
  return Number.isFinite(duration)?Math.max(0,duration):30000;
}
async function Ee(url,options={}){
  const {retryTransient,...requestOptions}=options;
  const controller=options.signal?null:new AbortController();
  const signal=options.signal||controller.signal;
  const deadline=controller&&setTimeout(()=>controller.abort(new DOMException("Scryfall request timed out","TimeoutError")),12000);
  try{
    await waitForScryfall(url,signal);
    const request={headers:{Accept:"application/json"},...requestOptions,signal};
    let response=await fetch(url,request);
    if(retryTransient&&[502,503,504].includes(response.status)&&!response.headers.has("Retry-After")){
      response.body?.cancel().catch(()=>{});
      await waitForScryfall(url,signal);
      response=await fetch(url,request);
    }
    if(response.status===429){
      In.lock=Math.max(In.lock,Date.now()+scryfallRetryDelay(response.headers.get("Retry-After")));
      checkScryfallCooldown();
    }
    if(response.status===404)return {data:[],status:404};
    if(!response.ok)throw new Error("Scryfall "+response.status);
    const body=await response.json();
    if(!body||typeof body!=="object"||Array.isArray(body)||body.object==="error"){
      throw new Error("Scryfall response is invalid");
    }
    return body;
  }catch(error){
    // WebKit may reject fetch with AbortError even when the signal has a timeout reason.
    throw signal.aborted&&signal.reason?signal.reason:error;
  }finally{if(controller)clearTimeout(deadline)}
}
function Mc(e){return e.card_faces&&!e.image_uris?e.card_faces[0]:e}function Ke(e){return e.image_uris||e.card_faces&&e.card_faces[0].image_uris||{}}function Lc(e){var t=(e||"").split("//")[0];return/Creature/.test(t)?"Creature":/Planeswalker/.test(t)?"Planeswalker":/Land/.test(t)?"Land":/Instant/.test(t)?"Instant":/Sorcery/.test(t)?"Sorcery":/Artifact/.test(t)?"Artifact":/Battle/.test(t)?"Battle":"Enchantment"}function Wt(e){rememberPriceRow(e,priceReceivedAt.get(e)||Date.now());var t=Mc(e),n=Ke(e),a=(e.finishes||["nonfoil"])[0],r=e.card_faces||[],s=e.layout==="modal_dfc"&&r.length>1&&/Land/.test(r[1].type_line||"")&&!/Land/.test(r[0].type_line||""),i=r[1]&&r[1].image_uris;return{s:nt(e.name),n:e.name,q:0,tl:e.type_line||t.type_line||"",mc:t.mana_cost||e.mana_cost||"",mv:e.cmc||0,usd:Hr(e,a),purchase:e.purchase_uris&&e.purchase_uris.tcgplayer||null,set:(e.set||"").toUpperCase(),setName:e.set_name,cn:e.collector_number,artist:e.artist||"",gc:!!e.game_changer,uri:(e.scryfall_uri||"").split("?")[0],oid:e.oracle_id,sid:e.id,lang:e.lang,any:/A deck can have any number of cards named/.test(e.oracle_text||t.oracle_text||"")?1:0,fin:[a],remote:{small:n.small,normal:n.normal,large:n.large||n.normal,art:n.art_crop},remoteBack:i?{normal:i.normal,large:i.large}:null,ci:e.color_identity||[],legal:(e.legalities||{}).commander||"legal",sec:Lc(e.type_line),mdfcLand:s,back:0,ot:e.oracle_text||r.map(function(l){return l.oracle_text||""}).join(`
//
`),faces:(r.length?r:[e]).map(function(l){return{n:l.name,tl:l.type_line||"",mc:l.mana_cost||"",ot:l.oracle_text||""}}),kw:e.keywords||[],layout:e.layout,produced:e.produced_mana||[],tcg:e.tcgplayer_id||null,tcgE:e.tcgplayer_etched_id||null,pt:!!(e.power||r[0]&&r[0].power),released:e.released_at,preview:!!(e.preview&&e.preview.previewed_at)&&new Date(e.released_at)>new Date}}function Ac(e,t,n){var a=e.trim().toLowerCase(),r={};(n||[]).forEach(function(i,l){r[i.toLowerCase()]=l});function s(i){var l=i.n.toLowerCase(),c=l.split(" // ")[0];return l===a||c===a?0:c.indexOf(a)===0?1:(" "+c).indexOf(" "+a)>-1?2:r[l]!==void 0?3+r[l]/100:4}return t.map(function(i,l){return[s(i),l,i]}).sort(function(i,l){return i[0]-l[0]||i[1]-l[1]}).map(function(i){return i[2]})}function readRecentEntry(entries,key){
  const value=entries.get(key);
  if(value!==undefined){
    entries.delete(key);
    entries.set(key,value);
  }
  return value;
}
function rememberRecentEntry(entries,key,value,limit){
  entries.delete(key);
  entries.set(key,value);
  if(entries.size>limit)entries.delete(entries.keys().next().value);
}
function vi(query, filters){
  const text=query.trim();
  const terms=(text?text+" ":"")+"game:paper"+(filters?" "+filters:"");
  const key=terms.toLowerCase();
  const cached=readRecentEntry(Tr.cache,key);
  if(cached)return Promise.resolve(cached);
  if(Tr.pending.has(key))return Tr.pending.get(key);
  const controller=new AbortController();
  const deadline=setTimeout(()=>controller.abort(),12000);
  const options={signal:controller.signal};
  const search=Ee("https://api.scryfall.com/cards/search?order=edhrec&unique=cards&q="+encodeURIComponent(terms),options);
  const suggestions=filters?Promise.resolve([]):Ee("https://api.scryfall.com/cards/autocomplete?q="+encodeURIComponent(text),options)
    .then(result=>result.data||[]).catch(()=>[]);
  const pending=Promise.all([search,suggestions]).then(async ([result,names])=>{
    const cards=(result.data||[]).map(raw=>({...Wt(raw),directoryLegality:raw.legalities?.commander||"unverified"}));
    const lower=text.toLowerCase();
    const exact=names.find(name=>name.toLowerCase()===lower||name.toLowerCase().split(" // ")[0]===lower);
    if(exact&&!cards.some(card=>card.n===exact)){
      const found=await Ee("https://api.scryfall.com/cards/named?exact="+encodeURIComponent(exact),options).catch(()=>null);
      if(found?.name)cards.unshift({...Wt(found),directoryLegality:found.legalities?.commander||"unverified"});
    }
    const ranked=Ac(query,cards,names).slice(0,24);
    if(!controller.signal.aborted)rememberRecentEntry(Tr.cache,key,ranked,64);
    return ranked;
  }).finally(()=>{
    clearTimeout(deadline);
    Tr.pending.delete(key);
  });
  Tr.pending.set(key,pending);
  return pending;
}
function $(e){return F[e]||te[e]||ee(e)}function Ic(e,t){var n=[],a=Xs(e);n.push(["cmdleg "+a.k,a.t]);var r=E&&F[e.s];return t==="add"&&r&&(b.qty[r.s]||0)>0&&n.push(["in","In deck"+(b.qty[r.s]>1?" \xD7"+b.qty[r.s]:"")]),t==="add"&&E&&!fr(e)&&n.push(["bad","Off-color"]),e.gc&&n.push(["gc","Game Changer"]),e.mdfcLand&&n.push(["in","Land back face"]),e.preview&&n.push(["iris","Preview"]),n}function searchCardThumbnail(card){return card.remote?.small||Is(Te(card,false,null))}
function warmSearchCards(cards){
  const first=cards.slice(0,navigator.connection?.saveData?1:6);
  Zn(first.map(searchCardThumbnail),true);
  if(!navigator.connection?.saveData)Zn(first.slice(0,3).flatMap(card=>[
    Te(card,false,null),Te(card,true,null),reverseFaceArtwork(card,null,true)
  ]));
}
function gi(e,t){var n=Ic(e,t),a=t==="add"&&He.added[e.s];return'<li><button class="sr'+(a?" done":"")+'" data-'+(t==="add"?"addpick":t==="cmd"?"cmdpick":"cxpick")+'="'+o(e.s)+'"><img data-lb data-lbs="'+o(e.s)+'" src="'+o(searchCardThumbnail(e))+'" alt="Enlarge '+o(e.n)+'" width="146" height="204" loading="lazy" decoding="async"><span class="sr-t"><b>'+o(e.n)+"</b><small>"+o(e.tl)+" "+un(e.mc)+"</small>"+(n.length?'<span class="flags">'+n.map(function(r){return'<em class="'+r[0]+'">'+o(r[1])+"</em>"}).join("")+"</span>":"")+'</span><span class="sr-r"><span class="n">'+livePriceMarkup(e)+"</span>"+(t==="add"?a?'<i class="addok" aria-live="polite">'+m.check+"Added</i>":'<i class="addic" aria-hidden="true">'+m.plus+"</i>":"")+"</span></button></li>"}function catalogStatus(text, loading=false){
  return '<p class="empty catalog-status" role="status">'+
    (loading?'<span class="spin" aria-hidden="true"></span>':"")+o(text)+'</p>';
}
const directoryFilters={
  colors:["","W","U","B","R","G","C"],type:["","artifact","battle","creature","enchantment","instant","land","planeswalker","sorcery"],
  rarity:["","common","uncommon","rare","mythic"],mv:["","0","1","2","3","4","5","6+"],
  price:["","5","10","25","50","100"]
};
const directoryLabels={W:"White",U:"Blue",B:"Black",R:"Red",G:"Green",C:"Colorless"};
const directoryIcons={
  filters:'<path d="M4 7h16M4 12h16M4 17h16M8 5v4m8 1v4m-6 1v4"/>',
  grid:'<rect x="4" y="4" width="6" height="7" rx="1"/><rect x="14" y="4" width="6" height="7" rx="1"/><rect x="4" y="15" width="6" height="5" rx="1"/><rect x="14" y="15" width="6" height="5" rx="1"/>',
  list:'<path d="M9 6h11M9 12h11M9 18h11M4 6h1m-1 6h1m-1 6h1"/>'
};
function directoryIcon(key){
  return '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+directoryIcons[key]+'</svg>';
}
function cleanDirectoryFilters(value={}){
  const clean={};
  for(const [key,accepted] of Object.entries(directoryFilters)){
    const candidate=String(value?.[key]||"");
    if(accepted.includes(candidate)&&candidate)clean[key]=candidate;
  }
  if(/^[a-z0-9]{2,8}$/.test(value?.set||""))clean.set=value.set;
  return clean;
}
function directoryFilterTerms(filters){
  return [
    filters.colors&&(filters.colors==="C"?"id:c":"id>="+filters.colors.toLowerCase()),
    filters.type&&"t:"+filters.type,
    filters.mv&&(filters.mv==="6+"?"mv>=6":"mv="+filters.mv),
    filters.rarity&&"r:"+filters.rarity,
    filters.price&&"usd<="+filters.price,
    filters.set&&"set:"+filters.set
  ].filter(Boolean).join(" ");
}
function directoryFilterButton(){
  const count=Object.keys(cleanDirectoryFilters(h.prefs.cxFilters)).length;
  return directoryIcon("filters")+(count?'<span class="directory-filter-count" aria-hidden="true">'+count+'</span>':"");
}
function directorySyncFilterButton(){
  const button=document.querySelector("button[data-a=cxfilter]");
  if(!button)return;
  const count=Object.keys(cleanDirectoryFilters(h.prefs.cxFilters)).length;
  button.innerHTML=directoryFilterButton();
  button.setAttribute("aria-label",count?"Advanced filters, "+count+" active":"Advanced filters");
}
function directoryClearSearch(){
  const input=document.getElementById("cq");
  if(!input||M.base!=="cards")return;
  input.value="";
  input.dispatchEvent(new Event("input",{bubbles:true}));
  input.focus({preventScroll:true});
}
I.cxclear=directoryClearSearch;
I.cxclearfilters=function(){
  h.prefs.cxFilters={};
  P();
  directorySyncFilterButton();
  Et.refresh?.(0);
};
I.cxfilter=function(){
  const filters=cleanDirectoryFilters(h.prefs.cxFilters);
  const select=(key,title,format=value=>value[0].toUpperCase()+value.slice(1))=>'<label>'+title+'<select name="'+key+
    '">'+directoryFilters[key].map(value=>'<option value="'+o(value)+'"'+(value===(filters[key]||"")?" selected":"")+'>'+o(value?format(value):"Any")+'</option>').join("")+'</select></label>';
  le('<div class="pk-head"><div><h3>Advanced filters</h3><small>Search the paper card catalog.</small></div><button class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div>'+
    '<form class="directory-filter-form">'+select("colors","Color identity",value=>directoryLabels[value])+select("type","Card type")+
    select("mv","Mana value",value=>value)+select("rarity","Rarity")+select("price","USD price up to",value=>"$"+value)+
    '<label>Set code <input name="set" value="'+o(filters.set||"")+'" placeholder="e.g. MH1" maxlength="8" autocomplete="off" autocapitalize="off" spellcheck="false" pattern="[a-zA-Z0-9]{2,8}"></label>'+
    '<p>Color identity includes the chosen color. The price filter uses Scryfall’s USD nonfoil listings.</p>'+
    '<div class="directory-filter-actions"><button type="button" class="btn sm" data-directory-reset>Reset</button><button class="btn sm prime">Apply filters</button></div></form>',"picker directory-filter-sheet");
  const form=document.querySelector(".directory-filter-form");
  form.querySelector("[data-directory-reset]").onclick=()=>{for(const control of form.elements)if(control.name)control.value=""};
  form.addEventListener("submit",event=>{
    event.preventDefault();
    const values=Object.fromEntries(new FormData(form));
    values.set=values.set.trim().toLowerCase();
    h.prefs.cxFilters=cleanDirectoryFilters(values);
    P();
    K();
    directorySyncFilterButton();
    Et.refresh?.(0);
  });
};
function directorySearchResults(cards,query,filters,error){
  Et.exactCards??=new Map();
  Et.exactCards.clear();
  const list=h.prefs.cxLayout==="list";
  const all=discoveryDecks();
  const decks=directoryFitDecks(all);
  const best=cards.map(card=>({card,matches:h.prefs.cxFits?De(card,decks):[]}));
  const shown=h.prefs.cxFits?best.filter(entry=>entry.matches.length):best;
  Et.releaseViewer=[];
  Et.viewerResults=shown.map(({card})=>card.s);
  const toolbar=directoryToolbar("search",all,decks,best.filter(entry=>entry.matches.length).length);
  return toolbar+'<section class="directory-section" id="directory-panel" aria-label="Search results"><h2 class="directory-heading">Search results</h2>'+
    (error?directoryEmpty("Scryfall didn’t answer","Try again when your connection is ready.",'<button class="btn sm" data-a="cxretry">Retry search</button>'):
      shown.length?'<ul class="directory-results '+(list?"directory-list":"directory-grid")+'">'+shown.map(({card,matches},i)=>directoryCard(card,list,matches,i)).join("")+'</ul>':
      directoryEmpty(query?'No matches for “'+query+'”':'No matching cards',
        h.prefs.cxFits?"No checked deck fits in these results. Show all cards or choose other decks.":"Try a shorter name or fewer filters.",
        (query?'<button class="btn sm" data-a="cxclear">Clear search</button>':"")+
        (Object.keys(filters).length?'<button class="btn sm" data-a="cxclearfilters">Clear filters</button>':"")+
        (h.prefs.cxFits?'<button class="btn sm" data-a="cxshowall">Show all cards</button>':"")))+
    '</section>';
}
function bindDirectorySearch(input, results){
  let timer,sequence=0,rendered=null;
  const screen=results.closest(".directory-page");
  let pendingScroll=Et.scroll||0;
  function restoreScroll(){
    if(!pendingScroll)return;
    const saved=pendingScroll;
    requestAnimationFrame(()=>{
      if(!results.isConnected||!results.querySelector(".directory-section"))return;
      pendingScroll=0;
      screen.scrollTop=saved;
    });
  }
  screen.addEventListener("scroll",()=>{if(screen.isConnected&&!pendingScroll)Et.scroll=screen.scrollTop},{passive:true});
  function search(query, filters, signature, revision){
    const current=()=>results.isConnected&&revision===sequence;
    if(!current())return;
    const show=()=>{
      results.classList.remove("busy");
      results.setAttribute("aria-busy","false");
      directoryReplaceResults(results,directorySearchResults(rendered.cards,query,filters,rendered.error));
      restoreScroll();
    };
    if(rendered?.signature===signature&&!rendered.error)return show();
    results.classList.add("busy");
    results.setAttribute("aria-busy","true");
    vi(query,directoryFilterTerms(filters)).then(cards=>{
      if(!current())return;
      cards=cards.map(card=>({...card,legal:card.directoryLegality||card.legal}));
      rendered={signature,cards,error:false};
      cards.forEach(card=>{te[card.s]=card});
      warmSearchCards(cards);
      show();
    }).catch(()=>{
      if(!current())return;
      rendered={signature,cards:[],error:true};
      show();
    });
  }
  function update(delay){
    if(!results.isConnected)return;
    clearTimeout(timer);
    const revision=++sequence;
    const query=input.value.trim();
    const filters=cleanDirectoryFilters(h.prefs.cxFilters);
    const terms=directoryFilterTerms(filters);
    if(query.length<2&&!terms){
      results.classList.remove("busy");
      results.setAttribute("aria-busy","false");
      directoryReplaceResults(results,Br());
      restoreScroll();
      return;
    }
    const term=query.length>=2?query:"";
    const signature=term.toLowerCase()+"/"+terms;
    if(delay)timer=setTimeout(()=>search(term,filters,signature,revision),delay);
    else search(term,filters,signature,revision);
  }
  Et.refresh=update;
  input.addEventListener("input",()=>{pendingScroll=0;Et.scroll=0;screen.scrollTop=0;update(130)});
  results.addEventListener("keydown",event=>{
    const tab=event.target.closest("[role=tab][data-v]");
    if(!tab||!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
    const tabs=[...results.querySelectorAll("[role=tab][data-v]")];
    const index=event.key==="Home"?0:event.key==="End"?tabs.length-1:(tabs.indexOf(tab)+(event.key==="ArrowLeft"?-1:1)+tabs.length)%tabs.length;
    event.preventDefault();
    const key=tabs[index].dataset.v;
    I.cxv({v:key});
    document.getElementById("directory-tab-"+key)?.focus({preventScroll:true});
  });
  directorySyncFilterButton();
  update(0);
}
I.cxretry=function(){Et.refresh?.(0)};
I.cxshowall=function(){if(h.prefs.cxFits)I.cxfits()};
var He={y:0,anchor:null,added:{}};function bi(){for(var e=document.querySelectorAll("#listmain .gc"),t=Math.max(0,document.getElementById("listchrome")?.getBoundingClientRect().bottom||0),n=0;n<e.length;n++){var a=e[n].getBoundingClientRect();if(a.bottom>t+4)return{id:e[n].id,top:a.top}}return null}function localDeckMatches(query,eligible=()=>true){
  const key=importNameKey(query);
  return Object.values(N.cards).filter(card=>eligible(card)&&importNameKey(card.n).includes(key))
    .sort((a,b)=>Number(importNameKey(b.n).startsWith(key))-Number(importNameKey(a.n).startsWith(key)))
    .slice(0,12);
}
let adderHistorySequence=0;
function Bc(){
  if(document.querySelector(".adder"))return;
  He.y=re();
  He.anchor=bi();
  He.trigger=document.activeElement;
  He.overflow=document.documentElement.style.overflow;
  He.inert=Bt.inert;
  He.route=location.hash;
  He.overview=M.base==="list"?"#/deck/"+E.id:null;
  He.returnGuardUntil=0;
  He.historyEntry=null;
  He.added={};
  if(M.base==="list"){
    const entry=++adderHistorySequence;
    const state={...history.state,evercraftAdder:entry};
    try{
      // Native edge-back should dismiss this picker before it leaves the decklist.
      if(history.state?.evercraftAdder)history.replaceState(state,"");
      else history.pushState(state,"");
      He.historyEntry=entry;
    }catch{}
  }
  const dialog=document.createElement("div");
  dialog.className="adder";
  dialog.setAttribute("role","dialog");
  dialog.setAttribute("aria-modal","true");
  dialog.setAttribute("aria-labelledby","add-title");
  dialog.innerHTML='<header class="ad-chrome"><div class="ad-top">'+
    '<button class="ib ad-back" type="button" data-a="closeadder" aria-label="Back to decklist">'+m.back+'</button>'+
    '<div class="ad-t"><h2 id="add-title">Add cards</h2><small class="dk">'+o(E.name)+'</small></div>'+
    '<span id="adcount" class="ad-count"></span></div>'+
    '<div class="ad-controls"><label class="search ad-s">'+m.search+
    '<span class="vh">Search cards</span><input id="aq" type="search" placeholder="Search by card name" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label>'+
    '<button class="ib deck-scan-trigger ad-scan" type="button" data-a="scan" data-m="adder" aria-label="Scan into this deck">'+m.cam+'</button></div></header>'+
    '<div class="ad-res" id="ares"></div>';
  const viewport=document.createElement("div");
  viewport.className="adder-viewport";
  viewport.appendChild(dialog);
  document.body.appendChild(viewport);
  document.documentElement.style.overflow="hidden";
  document.body.classList.add("adding");
  Bt.inert=true;
  Ar();
  ua();
  const input=dialog.querySelector("#aq"),results=dialog.querySelector("#ares");
  bindAdderSwipe(dialog);
  const empty='<p class="ad-status">Type a card name, or use the camera to scan.</p>';
  const showStatus=(message)=>{
    results.innerHTML='<p class="ad-status" role="status">'+o(message)+'</p>';
  };
  function showStart(){
    const added=Object.keys(He.added).reverse().map(slug=>te[slug]).filter(Boolean);
    if(added.length)show(added,"Added this session");
    else results.innerHTML=empty;
  }
  showStart();
  results.addEventListener("mousedown",event=>{
    if(document.activeElement===input&&event.target.closest("[data-addpick]")&&!event.target.closest("[data-lb]"))
      event.preventDefault();
  });
  function show(cards,heading=""){
    let list=results.querySelector(".srl");
    if(!list){
      list=document.createElement("ul");
      list.className="srl";
      results.replaceChildren(list);
    }
    const title=results.querySelector(".ad-results-title");
    if(heading&&!title)list.insertAdjacentHTML("beforebegin",'<h3 class="ad-results-title">'+o(heading)+'</h3>');
    else if(!heading)title?.remove();

    const rows=new Map([...list.children].map(row=>[row.firstElementChild.dataset.addpick,row]));
    const wanted=new Map(cards.map(card=>[card.s,card]));
    const anchor=results.scrollTop>0?[...rows].find(([slug,row])=>
      wanted.has(slug)&&row.getBoundingClientRect().bottom>results.getBoundingClientRect().top)?.[1]:null;
    const previousTop=anchor?.getBoundingClientRect().top;
    for(const [slug,row] of rows)if(!wanted.has(slug))row.remove();
    const added=[];
    let cursor=list.firstElementChild;
    for(const [slug,card] of wanted){
      let row=rows.get(slug);
      if(!row){
        te[slug]=card;
        const entry=document.createElement("template");
        entry.innerHTML=gi(card,"add");
        row=entry.content.firstElementChild;
        added.push(card);
      }
      if(row===cursor)cursor=cursor.nextElementSibling;
      else list.insertBefore(row,cursor);
    }
    if(anchor)results.scrollTop+=anchor.getBoundingClientRect().top-previousTop;
    if(added.length)warmSearchCards(added);
  }
  let generation=0,timer=0,remoteTimer=0;
  input.addEventListener("keydown",event=>{
    if(event.key==="Enter"&&!event.isComposing)input.blur();
  });
  input.addEventListener("input",()=>{
    const current=++generation,query=input.value.trim();
    clearTimeout(timer);
    clearTimeout(remoteTimer);
    if(query.length<2){showStart();return}
    timer=setTimeout(()=>{
      if(!input.isConnected)return;
      const local=localDeckMatches(query);
      const key=importNameKey(query);
      const previous=[...results.querySelectorAll("[data-addpick]")]
        .map(button=>te[button.dataset.addpick])
        .filter(card=>card&&key&&importNameKey(card.n).includes(key));
      const provisional=[...local,...previous.filter(card=>!local.some(match=>match.s===card.s))];
      if(provisional.length)show(provisional);
      else showStatus("Searching cards…");
      remoteTimer=setTimeout(async()=>{
        if(!input.isConnected)return;
        try{
          const remote=await vi(query);
          if(!input.isConnected||current!==generation)return;
          const matches=[...local,...remote.filter(card=>!local.some(match=>match.s===card.s))];
          if(matches.length)show(matches);
          else showStatus("No cards match this search.");
        }catch{
          if(input.isConnected&&current===generation&&!provisional.length)
            showStatus("Couldn’t search the full catalog. Check your connection and try again.");
        }
      },110);
    },70);
  });
}
const sheetTextEntry='textarea:not([readonly]),input:not([type]):not([readonly]),input:is([type="text"],[type="search"],[type="email"],[type="url"],[type="tel"],[type="password"],[type="number"]):not([readonly])';
let keyboardSheet;
function fitKeyboardSheet(viewport){
  const field=document.activeElement;
  const focused=field?.matches(sheetTextEntry)?field.closest(".sheet:not(.scratch-builder):not(.notification-sheet)"):null;
  if(!focused&&!keyboardSheet)return;
  const height=document.documentElement.clientHeight;
  const top=Math.max(0,viewport.offsetTop);
  const keyboardVisible=Math.abs(viewport.scale-1)<.01&&height-viewport.height>1;
  const next=keyboardVisible?(focused||(keyboardSheet?.isConnected?keyboardSheet:null)):null;
  if(keyboardSheet!==next){
    keyboardSheet?.classList.remove("sheet-keyboard");
    keyboardSheet=next;
  }
  if(!next)return;
  const visibleHeight=Math.round(viewport.height)+"px";
  const bottom=Math.round(Math.max(0,height-top-viewport.height))+"px";
  if(next.style.getPropertyValue("--sheet-keyboard-bottom")===bottom&&
     next.style.getPropertyValue("--sheet-keyboard-height")===visibleHeight&&next.classList.contains("sheet-keyboard"))return;
  next.style.setProperty("--sheet-keyboard-bottom",bottom);
  next.style.setProperty("--sheet-keyboard-height",visibleHeight);
  next.classList.add("sheet-keyboard");
  if(!focused)return;
  const scroll=field.closest(".sheet-scroll");
  if(!scroll)return;
  const bounds=scroll.getBoundingClientRect(),input=field.getBoundingClientRect();
  if(input.bottom>bounds.bottom)scroll.scrollTop+=input.bottom-bounds.bottom+8;
  else if(input.top<bounds.top)scroll.scrollTop+=input.top-bounds.top-8;
}
function Ar(){
  const viewport=window.visualViewport;
  if(!viewport)return;
  fitKeyboardSheet(viewport);
  const height=Math.round(viewport.height)+"px";
  const offset=Math.round(viewport.offsetTop)+"px";
  for(const panel of document.querySelectorAll(".adder:not(.ad-returning),.scratch-builder")){
    if(panel.style.getPropertyValue("--search-height")!==height)panel.style.setProperty("--search-height",height);
    if(panel.style.getPropertyValue("--search-top")!==offset)panel.style.setProperty("--search-top",offset);
  }
}
let searchViewportFrame=0;
function scheduleSearchViewport(){
  if(searchViewportFrame)return;
  searchViewportFrame=requestAnimationFrame(()=>{searchViewportFrame=0;Ar()});
}
window.visualViewport?.addEventListener("resize",scheduleSearchViewport);
window.visualViewport?.addEventListener("scroll",scheduleSearchViewport);
function scheduleSheetFocusViewport(event){
  if(event.target.closest?.(".sheet"))scheduleSearchViewport();
}
document.addEventListener("focusin",scheduleSheetFocusViewport);
document.addEventListener("focusout",scheduleSheetFocusViewport);
function ua(){
  const count=document.getElementById("adcount");
  if(count&&E)count.textContent=ke()+" / 100";
}
function Oc(e,t,printing){var n=te[e];if(n){Zn([Te(n),Te(n,true)],true);var a=mr(n,{silent:!0,pr:printing}),r=t&&t.closest("li");if(a==="added"){He.added[e]=1;var s=Sn(F[e]);if(r){var i=document.createElement("div");i.innerHTML=gi(n,"add");const focused=r.contains(document.activeElement),next=i.firstChild;r.replaceWith(next);if(focused)next.querySelector(".sr").focus({preventScroll:true})}var l=ke();Ct("Added "+n.n+". "+l+" of 100."),s.length&&A('<b class="warn">'+o(n.n)+" added, with "+(s.length>1?"issues":"an issue")+":</b> "+o(s.join(". "))+".",!0)}else{if(r){var c=r.querySelector(".sr");c.classList.add("shake","dupe");var u=c.querySelector(".sr-r");u&&!u.querySelector(".already")&&u.insertAdjacentHTML("beforeend",'<i class="already" aria-live="polite">Already in this deck</i>')}Ct(n.n+": already in this deck.")}ua()}}function Ct(e){var t=document.getElementById("live");t||(t=document.createElement("div"),t.id="live",t.className="vh",t.setAttribute("aria-live","polite"),document.body.appendChild(t)),t.textContent=e}function bindAdderSwipe(results){
  let swipe;
  results.addEventListener("touchstart",event=>{
    const touch=event.touches[0];
    swipe=event.touches.length===1&&touch.clientX>=32&&!event.target.closest("input,textarea,select")?
      {id:touch.identifier,x:touch.clientX,y:touch.clientY,time:performance.now(),claimed:false}:null;
  },{passive:true});
  results.addEventListener("touchmove",event=>{
    if(!swipe||event.touches.length!==1){swipe=null;return}
    const touch=event.touches[0];
    if(touch.identifier!==swipe.id)return;
    const dx=touch.clientX-swipe.x,dy=Math.abs(touch.clientY-swipe.y);
    if(!swipe.claimed&&Math.max(Math.abs(dx),dy)>12){
      if(dx<dy*1.5){swipe=null;return}
      swipe.claimed=true;
    }
    if(swipe.claimed&&event.cancelable)event.preventDefault();
  },{passive:false});
  results.addEventListener("touchend",event=>{
    const start=swipe;
    swipe=null;
    if(!start?.claimed)return;
    const touch=Array.from(event.changedTouches).find(point=>point.identifier===start.id);
    if(!touch)return;
    const dx=touch.clientX-start.x,dy=Math.abs(touch.clientY-start.y);
    const speed=dx/Math.max(16,performance.now()-start.time);
    if(event.cancelable)event.preventDefault();
    if(dx>dy*1.5&&(dx>=86||(dx>=55&&speed>.55)))dismissAdder();
  },{passive:false});
  results.addEventListener("touchcancel",()=>{swipe=null},{passive:true});
}
function restoreAdderPosition(){
  ve(He.y);
  const anchor=He.anchor&&document.getElementById(He.anchor.id);
  if(anchor){
    const delta=anchor.getBoundingClientRect().top-He.anchor.top;
    if(Math.abs(delta)>.5)Vn(delta);
  }
}
function dismissAdder(){
  const dialog=document.querySelector(".adder");
  if(!dialog||dialog.classList.contains("ad-returning"))return;
  if(He.historyEntry!==null&&history.state?.evercraftAdder===He.historyEntry&&location.hash===He.route){
    dialog.dataset.backPending="true";
    He.returnGuardUntil=performance.now()+500;
    history.back();
  }
  animateAdderReturn(dialog);
}
window.addEventListener("popstate",()=>{
  const dialog=document.querySelector(".adder");
  if(He.overview&&location.hash===He.overview&&(dialog||performance.now()<He.returnGuardUntil)){
    // A native edge-back can land while the in-app close is consuming its history entry.
    try{history.pushState({...history.state,evercraftAdder:null},"",He.route)}catch{location.replace(He.route)}
  }
  if(!dialog||He.historyEntry===null||history.state?.evercraftAdder===He.historyEntry||location.hash!==He.route)return;
  if(j?.mode==="adder")Ba();
  if(!dialog.dataset.backPending)Ir();
});
function animateAdderReturn(dialog){
  if(dialog.classList.contains("ad-returning"))return;
  const bounds=dialog.getBoundingClientRect();
  dialog.classList.add("ad-returning");
  dialog.style.setProperty("--search-top",bounds.top+"px");
  dialog.style.setProperty("--search-height",bounds.height+"px");
  xn();
  if(!dialog.animate||matchMedia("(prefers-reduced-motion: reduce)").matches){Ir();return}
  restoreAdderPosition();
  document.body.classList.add("adder-returning");
  const distance=innerWidth-bounds.left;
  const slide=dialog.animate([{transform:"translateX(0)"},{transform:"translateX("+distance+"px)"}],
    {duration:220,easing:"cubic-bezier(.24,.72,.3,1)",fill:"forwards"});
  const finish=()=>{if(dialog.isConnected)Ir()};
  slide.finished.then(finish,finish);
}
function Ir(){
  const dialog=document.querySelector(".adder");
  if(!dialog)return;
  xn();
  dialog.closest(".adder-viewport").remove();
  document.documentElement.style.overflow=He.overflow;
  document.body.classList.remove("adding","adder-returning");
  Bt.inert=He.inert;
  restoreAdderPosition();
  He.trigger?.focus({preventScroll:true});
  document.querySelector(".toast.hi")?.classList.remove("hi");
  oa();
}var Et={q:""};
function qc(){
  return ae({})+'<main class="screen cards-page directory-page">'+primaryArtwork("cards","directory-hero")+
    '<div class="sec cards-surface directory-surface"><section class="directory-masthead" aria-labelledby="cards-title"><h1 id="cards-title">Card Directory</h1>'+
    '<div class="directory-search"><label class="search big">'+m.search+'<span class="vh">Find your next card</span><input id="cq" type="search" placeholder="Find your next card" value="'+o(Et.q)+
    '" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label>'+
    '<button type="button" class="directory-filter-button" data-a="cxfilter" aria-label="Advanced filters" aria-haspopup="dialog">'+directoryFilterButton()+'</button></div></section>'+
    '<div id="cres" class="cres"></div></div>'+directoryFooter()+'</main>';
}
function directoryFooter(){
  return '<footer class="directory-footer"><p class="legal">Your decks and edits stay in this browser. They don’t sync automatically to other devices.</p>'+
    '<p class="legal">Card data and market pricing from Scryfall. Last verified prices and estimates are labeled. '+oc+' '+ic+'</p></footer>';
}
function directoryPreviewNotice(card,feed){
  // The feed is indexed by card name; an alternate printing can already be released.
  if(feed&&card.sid&&feed.sid&&card.sid!==feed.sid)feed=null;
  if(!card.preview&&feed?.status!=="preview")return "";
  const date=feed?(feed.relState==="confirmed"?feed.released:null):card.released;
  const dateLabel=date?Ot(date):"";
  const showDate=dateLabel&&!Xs(card).t.includes(dateLabel);
  return '<div class="directory-preview-notice"><b>Not released yet</b>'+
    (showDate?'<span>Release date: '+o(dateLabel)+'</span>':'')+
    (feed?.source?'<a class="link" '+externalHref(feed.source.url)+' target="_blank" rel="noopener noreferrer">'+o(feed.source.label)+'</a>':'')+
    '</div>';
}
function Br(){return Jd()}
var q={};function ut(e,t){t=t||{};var n=t.directoryCard||$(e);if(n){var a=Object.keys(h.decks).map(function(l){return h.decks[l]}).filter(function(l){return l.kind!=="showcase"}),r=t.deck||(E&&E.kind!=="showcase"?E.id:Mn());(!h.decks[r]||h.decks[r].kind==="showcase")&&(r=a[0]&&a[0].id),q={s:e,c:n,p:null,tileArt:t.tileArt,fin:n.fin&&n.fin[0]||"nonfoil",deck:r,cameraMatch:!!t.cameraMatch,scanReference:t.scanReference||"",scanPrinting:t.scanPrinting||null};var s=De(n,M.base==="cards"?directoryFitDecks():undefined),i=Se[n.s];le('<div class="cd"><button class="ib cdx" data-a="closesheet" aria-label="Close card detail">'+m.x+'</button><div class="cd-head"><div class="cd-img" id="cdimg">'+yi()+'</div><div class="cd-meta card-detail-panel"><h3>'+o(n.n)+'</h3><p class="tl2">'+o(n.tl)+" "+un(n.mc)+'</p><p class="cd-leg" id="cdleg">'+Zs(n)+"</p>"+(isDeckGameChanger(n,E)?'<p><span class="gcword">Game Changer</span></p>':"")+(t.directoryCard?directoryPreviewNotice(n,i):(i&&i.status==="preview"?'<p class="pv"><span class="tag iris">Preview</span> '+o(i.setName||"")+(i.released?" \xB7 releases "+o(Ot(i.released)):"")+(i.source?' \xB7 <a class="link" ' + externalHref(i.source.url) + ' target="_blank" rel="noopener noreferrer">'+o(i.source.label)+"</a>":"")+"</p>":""))+'<div class="cd-price prc"><span class="prc-r"'+(t.cameraMatch?' id="scan-confirmed-price" hidden':"")+'><span id="cdtcgw">'+$a(n,Or(),"cdtcg")+"</span>"+livePriceMarkup(n,null,q.fin,{tag:"b",id:"cdprice",split:true,preorder:n.preview||i&&i.status==="preview"})+'</span><small id="cdfin">'+Ne[q.fin]+' \xB7 <span id="cdset">'+o(n.set+" #"+n.cn)+'</span></small></div></div></div>'+(t.directoryCard?'<h4 class="h3 directory-printings-heading">Printings</h4>':'<h4 class="h3" style="margin-top:14px">Printings <small class="mut">alt art, promos, Secret Lair, finishes</small></h4>')+'<div class="strip" id="cdstrip"><span class="ph"></span><span class="ph"></span><span class="ph"></span><span class="ph"></span></div>'+(t.directoryCard?'<h4 class="h3 directory-finish-heading">Finish</h4>':'')+'<div class="fin" id="cdfins" role="radiogroup" aria-label="Finish"></div>'+(M.base==="scan"?'<div class="scan-price-actions"><button id="scan-price-save" class="btn pri" data-a="save-price-check" disabled'+(t.cameraMatch?" hidden":"")+'>Save price check</button>'+(t.cameraMatch?'<p class="credit">Select the artwork on your card, then confirm its set, collector number, and finish.</p>'+(t.scanReference?'<div class="scan-print-reference">'+scanReferenceMarkup(t.scanReference)+'<span>Your scan</span></div>':"")+'<button id="scan-confirm-printing" class="btn pri" data-a="confirm-camera-printing" disabled>Confirm printing and view price</button>':"")+'<p id="scan-price-status" class="credit" role="status"></p></div>':"")+cardDeckFitDetails(s,M.base==="cards"?n:null)+(n.preview?(t.directoryCard?'<p class="credit directory-preview-action-note">Save to Test Next or preview a swap now. You can apply it after release if it’s Commander legal.</p>':'<p class="callout" style="margin-top:12px">Preview card: you can save it to Test Next or preview a swap now. Apply unlocks after release, and only if the card is legal in Commander.</p>'):"")+cardDeckAction(a,r,n.preview)+'<p class="cd-links"><a class="link" href="#/tools/ask?card='+o(n.s)+'" data-a="askcard" data-s="'+o(n.s)+'">Ask about this card</a> \xB7 <a class="link" id="cd-scryfall" '+(t.priceCheck||t.scanPrinting?'aria-disabled="true"':externalHref(n.uri,scryfallHosts))+' target="_blank" rel="noopener noreferrer">View on Scryfall</a></p></div>',"picker cdsheet"+(t.directoryCard?" directory-card-detail":"")),refreshPreviewFaceControl(document.getElementById("cdimg"),document.querySelector(".cd-meta")),t.sheetY&&requestAnimationFrame(function(){vr(t.sheetY)});
    var opened=q,requested=t.priceCheck,scanned=t.scanPrinting;
    q.cameraPrintingChosen=!!scanned;
    var exact=requested?Ee(printingApi(requested.set,String(requested.cn))).catch(()=>null):Promise.resolve(null);
    Promise.all([Ur(n).catch(function(error){if(!requested&&!scanned)throw error;return []}),exact]).then(function([rows,printing]){
      if(q!==opened||!document.getElementById("cdstrip"))return;
      var selected=scanned||requested&&(rows.find(card=>card.id===requested.id)||(printing?.id===requested.id?printing:null));
      if(scanned)rows=[scanned,...rows.filter(card=>card.id!==scanned.id)];
      else if(selected&&!rows.some(card=>card.id===selected.id))rows=[selected,...rows];
      q.list=scanned?[scanned,...rows.filter(card=>card.id!==scanned.id)]:rows;
      q.p=selected||rows.find(card=>n.sid?card.id===n.sid:card.set.toUpperCase()===n.set&&String(card.collector_number)===String(n.cn))||null;
      if(selected)q.fin=requested?.finish||selected.finishes[0];
      if(scanned)q.cameraPrintingChosen=true;
      qr();
      if(requested&&!selected)A("Saved printing unavailable. Confirm a printing to continue.",false);
    }).catch(function(){var l=document.getElementById("cdstrip");l&&(l.innerHTML='<p class="empty">Printings didn\u2019t load. The default printing is shown.</p>')})}}function priceHistoryMarkup(){
  if(!Array.isArray(h.priceChecks)||!h.priceChecks.length)return "";
  return '<section class="price-history"><h2 class="h3">Recent price checks</h2>'+h.priceChecks.map(function(row,index){
    return '<button class="printbtn" data-a="reopen-price-check" data-index="'+index+'">'+m.tcg+
      '<span><b>'+o(row.name)+'</b><small>'+o(row.set.toUpperCase()+" #"+row.cn+" · "+Ne[row.finish])+'</small></span>'+m.next+'</button>';
  }).join("")+'</section>';
}
function cameraPriceVisible(){
  return !q.cameraMatch||!!q.p&&q.confirmedPrinting===q.p.id&&q.confirmedFinish===q.fin;
}
I["confirm-camera-printing"]=function(){
  if(M.base!=="scan"||!q.cameraMatch||!q.cameraPrintingChosen||!q.p||!q.p.finishes.includes(q.fin))return;
  q.confirmedPrinting=q.p.id;
  q.confirmedFinish=q.fin;
  qr();
  document.getElementById("scan-price-save")?.focus({preventScroll:true});
};
I["save-price-check"]=function(){
  if(M.base!=="scan"||!q.p||!q.fin||!cameraPriceVisible())return;
  const saved=savePriceCheck(q.c,q.p,q.fin);
  var status=document.getElementById("scan-price-status");
  if(status)status.textContent=saved?"Saved to recent price checks.":"Price check couldn’t be saved.";
};
function savePriceCheck(card,printing,finish){
  var row={slug:card.s,name:card.n,id:printing.id,set:printing.set,cn:printing.collector_number,finish};
  var previous=h.priceChecks||[];
  h.priceChecks=[row,...previous.filter(item=>item.id!==row.id||item.finish!==row.finish)].slice(0,12);
  qt(card);
  if(!P()){h.priceChecks=previous;return false}
  var history=document.getElementById("price-history");
  if(history)history.innerHTML=priceHistoryMarkup();
  return true;
}
I["reopen-price-check"]=function(data){
  var row=h.priceChecks?.[Number(data.index)];
  if(row&&M.base==="scan")ut(row.slug,{priceCheck:row});
};
function Or(){return q.p?Wr(q.p,q.fin):null}function detailPrintingArtwork(printing){
  const images=Ke(printing);
  return images.normal||images.large||images.small||"";
}
function yi(){var e=q.cameraMatch&&!q.cameraPrintingChosen?(q.scanPrinting?detailPrintingArtwork(q.scanPrinting):q.scanReference):q.p?detailPrintingArtwork(q.p):q.tileArt||Te(q.c,false,null);if(!e)return '<p class="credit">'+(q.p?"Artwork unavailable for this printing":"Choose a printing")+'</p>';return'<img class="cardimg" data-lb data-lbs="'+o(q.c.s)+'" src="'+o(e)+'" alt="'+o(q.c.n)+'" width="488" height="680">'}function qr(){var e=document.getElementById("cdstrip");if(e){var t=q.p;t&&t.finishes.indexOf(q.fin)<0&&(q.fin=t.finishes[0]),e.className="strip"+(q.list&&q.list.length<2?" one":""),e.innerHTML=q.list.slice(0,40).map(function(a){var r=t&&a.id===t.id;return'<button data-cdp="'+a.id+'" class="'+(r?"on":"")+'" aria-pressed="'+r+'"><img src="'+o(Ke(a).small||Ke(a).normal)+'" alt="'+o(a.set_name)+" #"+o(a.collector_number)+'" width="146" height="204" loading="lazy"><span>'+o(a.set.toUpperCase())+" #"+o(a.collector_number)+"</span>"+(St(a)[0]?"<em>"+o(St(a)[0])+"</em>":"")+"</button>"}).join("");var n=document.getElementById("cdfins");n&&t&&(n.innerHTML=t.finishes.filter(function(a){return Ne[a]}).map(function(a){return'<button role="radio" aria-checked="'+(q.fin===a)+'" class="'+(q.fin===a?"on":"")+'" data-cdf="'+a+'">'+Ne[a]+(cameraPriceVisible()?livePriceMarkup(q.c,t,a,{tag:"b",preorder:q.c?.preview}):"")+"</button>"}).join("")),Dc()}}function Dc(){var e=q.p;var save=document.getElementById("scan-price-save"),status=document.getElementById("scan-price-status");var showPrice=cameraPriceVisible(),price=document.getElementById("scan-confirmed-price"),confirm=document.getElementById("scan-confirm-printing");
  if(price)price.hidden=!showPrice;
  if(confirm){confirm.hidden=showPrice;confirm.disabled=!e||!q.fin||!q.cameraPrintingChosen}
  if(save){save.disabled=!e||!q.fin||!showPrice;save.hidden=!!q.cameraMatch&&!showPrice}
  if(status)status.textContent="";if(e){var t=document.getElementById("cdimg"),n=q.cameraMatch&&!q.cameraPrintingChosen?q.scanReference:detailPrintingArtwork(e);
  if(t){
    if(t.querySelector("img")&&n)Za(t,n,q.c.n);
    else{
      delete t.artworkRequest;
      t.innerHTML=yi();
    }
  }var a=document.getElementById("cdprice");if(a){a.outerHTML=livePriceMarkup(q.c,e,q.fin,{tag:"b",id:"cdprice",split:!!a.closest(".directory-card-detail"),preorder:q.c?.preview})}var s=document.getElementById("cdset");s&&(s.textContent=e.set.toUpperCase()+" #"+e.collector_number+" \xB7 "+e.set_name);var i=document.getElementById("cdfin");i&&(i.firstChild.textContent=Ne[q.fin]+" \xB7 ");var source=document.getElementById("cd-scryfall");if(source){const uri=e.scryfall_uri?.split("?")[0];if(uri||!source.hasAttribute("aria-disabled")){const destination=publicHttpsUrl(uri||q.c.uri,scryfallHosts);
    if(destination){source.href=destination;source.removeAttribute("aria-disabled")}
    else{source.removeAttribute("href");source.setAttribute("aria-disabled","true")}}}var l=document.getElementById("cdtcgw");l&&(l.innerHTML=$a(q.c,Or(),"cdtcg"))}refreshPreviewFaceControl(document.getElementById("cdimg"),document.querySelector(".cd-meta"))}function cardDeckAction(decks,preferred,preview){
  const label=preview?"Save to Test Next":"Add to deck";
  const icon=preview?m.flask:m.plus;
  if(!decks.length)return '<p class="credit">Create a deck to '+(preview?'save this preview.':'add this card.')+'</p>';
  const action=preview?"cdtest":"cdadd";
  const choices=[...decks].sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred)||a.name.localeCompare(b.name));
  return '<div class="cd-add"><button type="button" class="btn pri" data-a="cdtargets" aria-controls="card-deck-targets" aria-expanded="false">'+
    icon+label+'</button><div class="card-deck-targets" id="card-deck-targets" hidden>'+
    '<p class="credit">'+(preview?"Save this preview to":"Add this card to")+'</p>'+
    '<ul>'+choices.map(deck=>'<li><button type="button" class="card-deck-target" data-a="'+action+'" data-d="'+o(deck.id)+
      '" aria-label="'+o(label+": "+deck.name)+'"><span>'+o(deck.name)+'</span>'+m.next+'</button></li>').join("")+'</ul></div></div>';
}
I.cdtargets=function(data,button){
  const targets=document.getElementById(button.getAttribute("aria-controls"));
  targets.hidden=!targets.hidden;
  button.setAttribute("aria-expanded",String(!targets.hidden));
  if(!targets.hidden){
    const first=targets.querySelector("button");
    first.focus({preventScroll:true});
    first.scrollIntoView({block:"nearest"});
  }
};
function Rc(e){var t=q.c;if(h.decks[e]&&vt(e)){var n=Or(),a=t;q.p&&!(q.p.set.toUpperCase()===t.set&&q.p.collector_number===t.cn&&q.fin===hn(t))||(n=null);var r=mr(a,{pr:n,silent:!0});K(),r==="added"?A("Added "+o(t.n)+(n?" ("+o(n.set.toUpperCase()+" #"+n.cn)+")":"")+" to "+o(E.name)+" \xB7 "+Ut(ke())+'. <a class="link" href="#/list/'+o(E.id)+'">Open Decklist</a>',!0):A(o(t.n)+" is already in "+o(E.name)+".",!1)}}var Z={};function Nc(){
  le('<div class="create-deck-heading"><h3>New Deck</h3><button class="ib" data-a="closesheet" aria-label="Close New Deck">'+m.x+'</button></div>'+
    '<div class="create-deck-options">'+
      '<button class="printbtn create-deck-option" data-a="ndscratch"><span class="create-deck-icon" aria-hidden="true">'+m.newd+'</span><span><b>Build from scratch</b><small>Choose a commander and start with an empty list</small></span>'+m.next+'</button>'+
      '<button class="printbtn create-deck-option" data-a="ndscan"><span class="create-deck-icon" aria-hidden="true">'+m.cam+'</span><span><b>Scan a deck</b><small>Scan cards one at a time into a saved draft</small></span>'+m.next+'</button>'+
      '<button class="printbtn create-deck-option create-deck-import" data-a="import"><span class="create-deck-icon" aria-hidden="true">'+m.imp+'</span><span><b>Import decklist</b><small>Paste a list and open it in the deck editor</small></span>'+m.next+'</button>'+
    '</div>',"newdeck");
}function Fc(scan=false){
  Z={name:"",cmd:[],scan};
  if(scan)warmToolsScanner();
  const sheet=le('<div class="pk-head scratch-head"><span class="create-deck-icon" aria-hidden="true">'+m.newd+'</span>'+
    '<h3 id="scratch-title">'+(scan?"Scan a deck":"Build from scratch")+'</h3><button class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div>'+
    '<div class="scratch-form"><label class="fld"><span>Deck name <small>Optional</small></span>'+
    '<input id="ndname" type="text" placeholder="Name your deck" maxlength="60" autocomplete="off"></label>'+
    '<div id="ndsel"></div>'+(scan?'<button class="btn scratch-scan" id="nd-scan-commander" data-a="scan-commander">'+m.cam+'Scan commander</button>':"")+'<div id="nd-search"><label class="search">'+m.search+
    '<span class="vh">Search commanders</span><input id="ndq" type="search" placeholder="Search commanders" autocomplete="off" autocapitalize="off" spellcheck="false"></label>'+
    '<div id="ndres" class="ad-res inline" aria-live="polite"></div></div></div>'+
    '<div class="pk-foot scratch-actions"><button class="btn pri" data-a="ndcreate" id="ndgo" disabled>'+(scan?"Start scanning":"Create deck")+'</button></div>',"picker newdeck scratch-builder");
  sheet.setAttribute("aria-labelledby","scratch-title");
  Ar();
  sheet.querySelector("#ndname").addEventListener("input",event=>{Z.name=event.target.value});
  Si();
}
function Ei(pair){
  const previous=document.getElementById("ndq");
  const results=document.getElementById("ndres");
  const input=previous.cloneNode(true);
  previous.replaceWith(input);
  input.value="";
  input.placeholder=pair?pair.label:"Search commanders";
  const first=Z.cmd[0];
  const eligible=card=>card.legal!=="banned"&&(first?card.s!==first.s&&nr(first,card).ok:yt(card));
  function show(cards){
    cards=cards.slice(0,12);
    cards.forEach(card=>{te[card.s]=card});
    results.innerHTML='<ul class="srl">'+cards.map(card=>'<li><button class="sr" data-cmdpick="'+o(card.s)+'">'+
      '<img src="'+o(card.remote?.small||Is(Te(card,false,null)))+'" alt="" width="146" height="204" loading="lazy">'+
      '<span class="sr-t"><b>'+o(card.n)+'</b><small>'+o(card.tl)+'</small></span>'+m.next+'</button></li>').join("")+"</ul>";
  }
  const starters=["gandalf-the-white","ghoulcaller-gisa","kaalia-of-the-vast"]
    .map(ee).filter(card=>card&&eligible(card));
  if(!pair&&starters.length)show(starters);
  else results.innerHTML="";
  let timer,generation=0;
  input.addEventListener("input",()=>{
    const current=++generation;
    results.scrollTop=0;
    clearTimeout(timer);
    const query=input.value.trim();
    if(query.length<2){
      if(!pair&&starters.length)show(starters);
      else results.innerHTML="";
      return;
    }
    const local=localDeckMatches(query,eligible);
    if(local.length)show(local);
    else results.innerHTML='<p class="empty">Searching commanders…</p>';
    timer=setTimeout(async()=>{
      try{
        const remote=await vi(query,(pair?pair.q:"is:commander")+" f:commander");
        if(!input.isConnected||current!==generation)return;
        const cards=[...local,...remote.filter(card=>eligible(card)&&!local.some(match=>match.s===card.s))];
        if(!local.length||cards.length>local.length)show(cards);
        if(!cards.length)results.innerHTML='<p class="empty">No eligible commanders match this search.</p>';
      }catch{
        if(input.isConnected&&current===generation&&!local.length)
          results.innerHTML='<p class="empty">Couldn’t search the full catalog. Try again when you’re connected.</p>';
      }
    },120);
  });
}
function _c(e){var t=te[e];if(t){if(Z.cmd.length===1){var n=Z.cmd[0],a=nr(n,t);if(!a.ok){A(o(a.msg),!1);return}Z.cmd.push(t),Z.pair=a}else{if(!yt(t)){A(o(t.n)+" can\u2019t be your commander.",!1);return}Z.cmd=[t]}Si()}}function Si(){
  const selection=document.getElementById("ndsel");
  if(!selection)return;
  const partner=Z.cmd.length===1?Fs(Z.cmd[0]):null;
  selection.innerHTML='<p class="scratch-label">'+(Z.cmd.length?"Commander":"Choose a commander")+'</p>'+
    Z.cmd.map((card,index)=>'<div class="ndc"><img src="'+o(Z.printings?.[card.s]?.normal||Te(card,false,null))+'" alt="" width="73" height="102"><div><b>'+
      o(card.n)+'</b><small>'+o(index?"Second commander · "+Z.pair.rule:card.tl)+'</small></div>'+
      '<button class="ib" data-a="ndrm" data-i="'+index+'" aria-label="Remove '+o(card.n)+'">'+m.x+'</button></div>').join("")+
    (partner?'<p class="credit">You can add a second commander or create the deck now.</p>':"");
  const search=document.getElementById("nd-search");
  search.hidden=Z.cmd.length>0&&!partner;
  if(!search.hidden)Ei(partner);
  const scan=document.getElementById("nd-scan-commander");
  if(scan)scan.hidden=search.hidden;
  document.getElementById("ndgo").disabled=!Z.cmd.length;
}
function zc(){
  if(!Z.cmd.length)return;
  const now=X(),id="d"+now.toString(36),cards={};
  const name=Z.name.trim()||Z.cmd.map(card=>card.n.split(",")[0]).join(" & ")+" Deck";
  Z.cmd.forEach(card=>{qt(card);cards[card.s]=1});
  const deck={id,name,kind:"built",cmd:Z.cmd.map(card=>card.s),cards,pr:{},cover:null,runs:[],
    plan:null,status:"draft",newAt:{},opened:now,created:now,edited:now,notes:[],tests:[],
    target:h.prefs.target,visibility:"private"};
  if(Z.printings)deck.pr=Object.fromEntries(deck.cmd.filter(slug=>Z.printings[slug]).map(slug=>[slug,Z.printings[slug]]));
  if(Z.scan)deck.scanBuild=true;
  h.decks[id]=deck;
  if(!P()){
    delete h.decks[id];
    A({topic:"new-deck",topic:"import",title:"Couldn’t save the deck",detail:"Your setup is still here.",persistent:true},false);
    return;
  }
  warmDeckArt(deck,deck.cmd.length);
  Z={};
  K();
  const route="#/list/"+id;
  if(deck.scanBuild)window.addEventListener("hashchange",()=>{
    if(location.hash===route&&E?.id===id)ds("deck");
  },{once:true});
  location.hash=route;
}
var B={text:"",rows:null,items:null,missing:[],busy:!1,saved:null,cmd:null,run:null,draft:null},xi=`Commander
1 Adeline, Resplendent Cathar

Deck
1 Sol Ring
1 Smothering Tithe
1 Enlightened Tutor
1 Swords to Plowshares
1 Esper Sentinel
1 Anointed Procession
1 Wrath of God
1 Teferi's Protection
1 Emeria's Call // Emeria, Shattered Skyclave
1 Sejiri Shelter // Sejiri Glacier
10 Plains

Sideboard
1 Elspeth, Storm Slayer`;function importNameKey(name){
  return String(name||"").normalize("NFKC").replace(/[’‘]/g,"'").replace(/\s*\/\/\s*/g," // ").replace(/\s+/g," ").trim().toLowerCase();
}
function Hc(text){
  const rows=[];
  let zone="main",commanderRows=0;
  const zones={commander:"cmd",commanders:"cmd","command zone":"cmd",deck:"main",main:"main",mainboard:"main","main deck":"main",sideboard:"side",side:"side",companion:"side",companions:"side",tokens:"side",token:"side",maybe:"maybe",maybeboard:"maybe",considering:"maybe"};
  text.split(/\r\n?|\n/).forEach((source,index)=>{
    let line=source.replace(/[\u200B-\u200D\uFEFF]/g,"").replace(/\u00A0/g," ").trim();
    if(!line){if(zone==="cmd"&&commanderRows)zone="main";return}
    if(/^#/.test(line))return;
    const heading=line.replace(/^\/\/\s*/,"").replace(/\s*\(\d+\)\s*$/,"").replace(/[:\s]+$/,"").replace(/^\[([^\]]+)\]$/,"$1").toLowerCase();
    if(Object.hasOwn(zones,heading)){zone=zones[heading];commanderRows=0;return}
    if(/^(artifacts?|creatures?|enchantments?|instants?|lands?|planeswalkers?|sorcery|sorceries|battles?)$/.test(heading)){zone="main";return}
    if(/^\/\//.test(line))return;
    let rowZone=zone;
    line=line.replace(/^(SB|Commander|CMDR)\s*:\s*/i,(_,prefix)=>{rowZone=prefix.toLowerCase()==="sb"?"side":"cmd";return ""});
    const quantity=line.match(/^(\d+)\s*[x×]?\s+(.+)$/i);
    if(quantity)line=quantity[2];
    line=line.replace(/\s+#.*$/,"").trim();
    line=line.replace(/\s*(?:\((?:commander|cmdr)\)|\[(?:commander|cmdr)\]|\*CMDR\*)\s*/gi,()=>{rowZone="cmd";return " "});
    const foil=/\s+(?:\*F\*|\[foil\]|\(foil\))\s*$/i.test(line);
    const etched=/\s+(?:\*E\*|\[etched\]|\(etched\))\s*$/i.test(line);
    line=line.replace(/\s+(?:\*[FEN]\*|\[(?:foil|etched|nonfoil)\]|\((?:foil|etched|nonfoil)\))\s*$/i,"").trim();
    const printing=line.match(/\s+(?:\(([A-Za-z0-9]{2,8})\)|\[([A-Za-z0-9]{2,8})\])\s+([A-Za-z0-9][\w★☆*-]*)$/);
    if(printing)line=line.slice(0,printing.index).trim();
    if(zone==="cmd"&&rowZone==="cmd")commanderRows++;
    rows.push({q:quantity?Number(quantity[1]):1,n:line,zone:rowZone,line:index+1,
      print:printing?{set:(printing[1]||printing[2]).toLowerCase(),cn:printing[3]}:null,
      finish:etched?"etched":foil?"foil":null});
  });
  return rows;
}
function importCardKeys(card){
  const name=card.n||card.name||"";
  return [name,card.printed_name,card.flavor_name,...name.split(" // "),...(card.card_faces||[]).flatMap(face=>[face.name,face.printed_name])].filter(Boolean).map(importNameKey);
}
async function Uc(rows,isCurrent){
  const items=rows.map(row=>({...row,name:row.n,c:null}));
  const active=items.filter(item=>item.zone==="cmd"||item.zone==="main");
  const lookup=new Map(),printings=new Map();
  const requests=new Map(), checked=new Set(), warmed=new Set();
  function warmMatches(){
    if(!isCurrent()||navigator.connection?.saveData)return;
    const firstRows=[...active.filter(item=>item.zone==="cmd"),...active.filter(item=>item.zone==="main")].slice(0,9);
    for(const item of firstRows){
      const key=importNameKey(item.name);
      const exact=item.print&&printings.get(item.print.set+"/"+item.print.cn);
      const card=item.print?(exact&&importCardKeys(exact.raw).includes(key)?exact.card:null):lookup.get(key);
      if(!card||warmed.has(card.s))continue;
      warmed.add(card.s);
      const url=Te(card,false,null);
      const tileWidth=innerWidth<=600?innerWidth*.33:240;
      Zn([tileWidth*(devicePixelRatio||1)<=244?Is(url):url],true);
    }
  }
  for(const item of active){
    const key=importNameKey(item.name);
    if(!key)continue;
    const name=item.name.replace(/[’‘]/g,"'").replace(/\s*\/\/\s*/g," // ").trim();
    if(!checked.has(key)){
      checked.add(key);
      const local=Cn(name);
      if(local?.tl&&importCardKeys(local).includes(key)){
        lookup.set(key,local);
        if(!N.cards[local.s]&&!local.sid&&!local.remote?.normal)requests.set("name:"+key,{name});
      }else requests.set("name:"+key,{name});
    }
    if(item.print)requests.set(item.print.set+"/"+item.print.cn,{set:item.print.set,collector_number:item.print.cn});
  }
  let unavailable=false;
  function add(card){
    if(!card?.name||!card.type_line)return;
    const mapped=Wt(card);
    const canonical=Cn(card.name);
    if(canonical?.tl&&importNameKey(canonical.n)===importNameKey(card.name))mapped.s=canonical.s;
    if(card.id)mapped.sid=card.id;
    for(const key of importCardKeys(card)){
      const before=lookup.get(key);
      if(!before||!N.cards[before.s]&&!before.sid&&!before.remote?.normal&&mapped.sid)lookup.set(key,mapped);
    }
    const printKey=card.set+"/"+card.collector_number;
    printings.set(printKey,{raw:card,card:mapped});
    if(isCurrent()){
      cacheTokenParts(mapped,card);
      if(canonical?.s===mapped.s)_.byCard[Pa(canonical)]=_.byCard[Pa(mapped)];
    }
  }
  async function request(url,options){
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),9500);
    try{return await Ee(url,{...options,signal:controller.signal})}
    finally{clearTimeout(timeout)}
  }
  const ids=[...requests.values()];
  warmMatches();
  for(let i=0;i<ids.length&&isCurrent()&&!unavailable;i+=225){
    const batches=[];
    for(let offset=i;offset<Math.min(ids.length,i+225);offset+=75){
      batches.push(request("https://api.scryfall.com/cards/collection",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({identifiers:ids.slice(offset,offset+75)})})
        .then(response=>({response}),()=>({failed:true})));
    }
    for(const batch of batches){
      const {response,failed}=await batch;
      if(failed)unavailable=true;
      if(!isCurrent())break;
      (response?.data||[]).forEach(add);
      warmMatches();
    }
  }
  const missing=[...new Map(active.filter(item=>item.name&&!lookup.has(importNameKey(item.name))).map(item=>[importNameKey(item.name),item.name])).values()];
  if(!unavailable){
    for(const name of missing.slice(0,6)){
      if(!isCurrent())break;
      const candidate=name.replace(/[’‘]/g,"'").split(/\s*\/\/\s*/)[0].trim();
      try{add(await request("https://api.scryfall.com/cards/named?exact="+encodeURIComponent(candidate)))}
      catch(error){unavailable=true;break}
    }
  }
  for(const item of active){
    const key=importNameKey(item.name);
    const exact=item.print&&printings.get(item.print.set+"/"+item.print.cn);
    const matches=exact&&importCardKeys(exact.raw).includes(key);
    item.c=matches?exact.card:lookup.get(key)||null;
    if(matches){
      const finishes=exact.raw.finishes||["nonfoil"];
      const finish=finishes.includes(item.finish)?item.finish:finishes.includes("nonfoil")?"nonfoil":finishes[0];
      item.printing=Wr(exact.raw,finish);
      if(item.finish&&item.finish!==finish)item.printNotice="Requested finish unavailable";
    }else if(item.c&&item.print)item.printNotice="Requested printing could not be verified";
    else if(item.c&&item.finish)item.printNotice="Add a set and collector number to keep the finish";
  }
  const deckPrintings=new Map();
  for(const item of active){
    if(!item.c||!item.printing)continue;
    const chosen=deckPrintings.get(item.c.s);
    if(!chosen)deckPrintings.set(item.c.s,item.printing);
    else if(chosen.id!==item.printing.id||chosen.finish!==item.printing.finish)
      item.printNotice="Copies share the first listed printing in this deck";
  }
  return {items,unavailable};
}
function Yt(){return B.items?ta(B.items,{cmd:B.cmd?[B.cmd]:null}):null}
function Ti(){
  return ae({back:"#/decks",backLabel:"Decks",title:"Import Deck"})+
    '<main class="screen"><section class="sec import-deck"><div class="import-source box">'+
    '<div class="import-heading"><span class="create-deck-icon" aria-hidden="true">'+m.imp+'</span><div><label for="ptext">Paste your decklist</label>'+
    '<p id="import-help">Paste a plain-text export. Include a commander section or mark your commander with (Commander).</p></div></div>'+
    '<textarea id="ptext" class="ptext" rows="7" spellcheck="false" autocorrect="off" autocapitalize="off" aria-describedby="import-help" placeholder="1 Giada, Font of Hope (Commander)&#10;1 Sol Ring&#10;36 Plains">'+o(B.text)+'</textarea>'+
    '<div class="import-actions"><button class="btn" data-a="ppaste">Paste</button><button class="btn pri import-primary" data-a="pimport" id="import-check"'+(B.busy||!B.text.trim()?" disabled":"")+'><span>'+(B.busy?"Importing…":"Import Deck")+'</span>'+m.next+'</button></div><p class="credit" id="import-paste-status" role="status"></p></div>'+
    '<div id="pprev" aria-live="polite">'+ft()+'</div>'+
    '<details class="import-extras"><summary>Examples and prebuilt decks</summary><div class="chips wrap"><button class="chip btnchip" data-a="psample">Try a sample</button>'+
    N.precons.map((deck,index)=>'<button class="chip btnchip" data-precon="'+index+'">'+o(deck.label)+'</button>').join("")+'</div></details>'+
    '</section>'+se+'</main>';
}
function importCanSave(result){
  return !!result?.cmds.length&&!result.issues.some(issue=>["unresolved","cmdcount","cmdbad","pair"].includes(issue.code));
}
function ft(){
  if(B.busy)return '<p class="import-status" role="status">'+(B.saved?"Loading card previews…":"Checking your decklist…")+'</p>';
  if(B.error)return '<div class="import-status" role="status">'+o(B.error)+'</div>';
  if(!B.items)return "";
  const result=Yt();
  const active=B.items.filter(item=>item.zone==="cmd"||item.zone==="main");
  const unmatched=active.filter(item=>!item.c);
  const notices=active.filter(item=>item.printNotice);
  const ignored=result.excluded.side+result.excluded.maybe;
  const problems=result.issues.filter(issue=>!["unresolved","choosecmd"].includes(issue.code));
  return '<div class="pcard box import-review" tabindex="-1"><div class="pc-row"><b class="n big">'+result.count+'</b><span>/ 100 cards</span></div>'+
    '<p class="pc-cmd">'+(result.cmds.length?'<b>'+o(result.cmds.map(card=>card.n).join(" + "))+'</b> · Commander':"Choose your commander to continue.")+'</p>'+
    (ignored?'<p class="credit">'+ignored+' card'+(ignored===1?'':'s')+' outside the main deck excluded.</p>':'')+
    (unmatched.length?'<div class="unres"><strong>'+o(B.unavailable?'Card lookup interrupted':'Check these card names')+'</strong>'+
      '<ul>'+unmatched.map(item=>'<li>Line '+item.line+' · '+o(item.name||"Empty card name")+'</li>').join("")+'</ul>'+
      '<button class="btn sm" data-a="'+(B.unavailable?(B.openAfterCheck?'pimport':'ppreview'):'pedit')+'">'+(B.unavailable?'Retry lookup':'Edit decklist')+'</button></div>':'')+
    (result.needCmd?'<div class="chips wrap">'+[...new Set(result.candidates)].map(name=>'<button class="chip btnchip" data-pcmd="'+o(name)+'">'+o(name)+'</button>').join("")+'</div>':'')+
    (problems.length?'<ul class="morefix">'+problems.map(issue=>'<li>'+o(issue.msg.replace(/ to analyze\./,"."))+'</li>').join("")+'</ul>':'')+
    (notices.length?'<details><summary>'+notices.length+' printing or finish note'+(notices.length===1?'':'s')+'</summary><ul class="prows">'+notices.map(item=>'<li>'+o(item.name)+' · '+o(item.printNotice)+'</li>').join("")+'</ul></details>':'')+
    '<div class="import-actions">'+(B.saved?'<a class="btn pri" href="#/list/'+o(B.saved)+'">Open deck</a>':
      importCanSave(result)?'<button class="btn pri" data-a="psave">'+(result.ok?'Import deck':'Import as draft')+'</button>':'')+
    '<button class="btn" data-a="pedit">Edit list</button></div>'+
    (B.run?.valid?'<p class="credit">EverCraft Score '+B.run.score.toFixed(1)+' · Bracket '+B.run.bracket+'</p>':'')+
    '<details class="import-matches"><summary>Review '+active.filter(item=>item.c).length+' matched lines</summary><ul class="prows">'+
    active.filter(item=>item.c).map(item=>'<li>'+item.q+' '+o(item.c.n)+'</li>').join("")+'</ul></details></div>';
}
function renderImportReview(focus){
  const review=document.getElementById("pprev");
  if(review)review.innerHTML=ft();
  const check=document.getElementById("import-check");
  if(check){check.disabled=B.busy||!B.text.trim();check.querySelector("span").textContent=B.busy?"Importing…":"Import Deck"}
  if(focus&&review?.firstElementChild)review.firstElementChild.focus({preventScroll:true}),review.scrollIntoView({block:"start"});
}
function resetImportReview(text){
  Object.assign(B,{text,items:null,cmd:null,busy:false,error:null,unavailable:false,saved:null,run:null,draft:null});
  B.request=null;
  B.pasteRequest=null;
  B.openAfterCheck=false;
  const status=document.getElementById("import-paste-status");
  if(status)status.textContent="";
}
async function Bn(openAfterCheck=false){
  const input=document.getElementById("ptext");
  if(B.busy)return;
  const text=input?input.value:B.text;
  resetImportReview(text);
  B.openAfterCheck=openAfterCheck;
  if(/^https?:\/\/\S+$/i.test(text.trim())){
    B.error="Export the deck as plain text, then paste the card list here.";
    renderImportReview(false);
    return;
  }
  const maxBytes=256*1024, maxLines=2000, maxCards=2000;
  if(text.length>maxBytes||new TextEncoder().encode(text).length>maxBytes){
    B.error="Paste a plain-text decklist of at most 256 KiB.";
    renderImportReview(false);
    return;
  }
  if(text.split(/\r\n?|\n/,maxLines+2).length>maxLines){
    B.error="Paste a decklist with at most 2,000 lines.";
    renderImportReview(false);
    return;
  }
  const rows=Hc(text);
  if(!rows.some(row=>row.zone==="cmd"||row.zone==="main")||rows.some(row=>!Number.isSafeInteger(row.q)||row.q<1)){
    B.error="Paste a main deck with positive card quantities.";
    renderImportReview(false);
    return;
  }
  const deckQuantity=rows.reduce((total,row)=>row.zone==="cmd"||row.zone==="main"?total+row.q:total,0);
  if(deckQuantity>maxCards){
    B.error="Paste a main deck and command zone with at most 2,000 cards total.";
    renderImportReview(false);
    return;
  }
  input?.blur();
  const request={};
  B.request=request;
  B.busy=true;
  renderImportReview(false);
  try{
    const response=await Uc(rows,()=>B.request===request&&M.base==="import");
    if(B.request!==request)return;
    B.items=response.items;
    B.unavailable=response.unavailable;
  }catch(error){
    if(B.request!==request)return;
    B.error="Couldn’t check the list. Your text is still here. Try again.";
  }
  if(B.request===request){
    B.busy=false;
    if(openAfterCheck&&input?.isConnected&&canOpenImportedDeck()&&openImportedDeck())return;
    renderImportReview(true);
  }
}
function canOpenImportedDeck(){
  return importCanSave(Yt())&&!B.items.some(item=>item.printNotice);
}
function openImportedDeck(){
  const id=Gc();
  if(!id)return false;
  const deck=h.decks[id];
  B.busy=true;
  renderImportReview(false);
  preloadImportedDeckArt(deck).catch(()=>{}).then(()=>{
    if(B.saved!==id||M.base!=="import")return;
    resetImportReview("");
    location.hash="#/list/"+id;
    resolveFloatingNotice("import");
  confirmSuccess(deck.status==="draft"?"Draft imported":"Deck imported");
  });
  return true;
}
I.pimport=function(){Bn(true)};
I.ppaste=async function(){
  const input=document.getElementById("ptext");
  const status=document.getElementById("import-paste-status");
  if(!input||!status)return;
  const request={};
  B.pasteRequest=request;
  status.textContent="";
  let text;
  try{text=await navigator.clipboard.readText()}catch{}
  if(!input.isConnected||B.pasteRequest!==request)return;
  B.pasteRequest=null;
  if(text?.trim()){
    input.value=text;
    resetImportReview(text);
    renderImportReview(false);
    return;
  }
  status.textContent="Paste directly into the decklist field if EverCraft can’t read your clipboard.";
  input.focus({preventScroll:true});
};
I.pedit=function(){
  const input=document.getElementById("ptext");
  input?.focus({preventScroll:true});
  input?.scrollIntoView({block:"nearest"});
};
function Gc(){
  const result=Yt();
  if(B.saved||!importCanSave(result))return null;
  const deck=Wc();
  if(!deck)return null;
  const id="i"+X().toString(36);
  const now=X();
  h.decks[id]={...deck,id,newAt:{},opened:now,created:now,edited:now,notes:[],tests:[],visibility:"private",unresolved:[]};
  if(!P()){delete h.decks[id];A({title:"Couldn’t save the deck",detail:"Your pasted list is still here.",persistent:true},false);return null}
  B.saved=id;
  return id;
}
function Wc(){
  const result=Yt();
  if(!result?.cmds.length)return null;
  const cards={},pr={};
  for(const item of B.items){
    if(!item.c||(item.zone!=="main"&&item.zone!=="cmd"))continue;
    const slug=item.c.s;
    qt(item.c);
    cards[slug]=(cards[slug]||0)+item.q;
    if(item.printing&&!pr[slug])pr[slug]=item.printing;
  }
  return {name:result.cmds.map(card=>card.n.split(",")[0]).join(" & ")+" (imported)",kind:"import",cmd:result.cmds.map(card=>card.s),cards,pr,cover:null,runs:[],plan:null,status:result.ok?"complete":"draft",target:h.prefs.target};
}
function Mi(){var e=Wc();if(!e)return null;var t=$e(e.cards,e);return B.draft=e,B.run=t,t}function af(e){var t=Ht(e),n=ue(e);return e.kind==="showcase"?["none","Showcase tile \xB7 list not loaded"]:t==="invalid"?["invalid",de(e.cards,e).fix]:t==="none"?["none","No analysis yet"]:t==="stale"?["stale","Deck changed \xB7 Reanalyze"]:["current","Sample score "+n.score.toFixed(1)+" \xB7 Bracket "+n.bracket]}function Yc(e){var t=e==="brackets",n=t?'<section class="sec guide bracket-guide"><h1>Commander Brackets Guide</h1><p class="prose">Commander Brackets are Wizards of the Coast\u2019s optional guide for the conversation before a game. There are five. Each bracket describes an intent; the Game Changers count is the one hard card rule.</p>'+[["1","Exhibition","Theme over power. No Game Changers, no intentional two-card infinite combos, no mass land denial, no extra-turn cards. Expect at least nine turns."],["2","Core","Unoptimized and straightforward. No Game Changers, no intentional two-card infinite combos, no mass land denial. Extra turns only in low numbers, never chained. Expect at least eight turns."],["3","Upgraded","Strong synergy and card quality. Up to three Game Changers. No mass land denial, no chained extra turns, and no two-card infinite combos that tend to end games early. Expect at least six turns."],["4","Optimized","Lethal, consistent and fast. Any number of Game Changers; only the banned list applies. Expect at least four turns."],["5","cEDH","Built for the competitive metagame. Any number of Game Changers. Games can end on any turn."]].map(function(a){return'<div class="gb"><span class="num n">'+a[0]+"</span><div><b>"+a[1]+"</b><p>"+a[2]+"</p></div></div>"}).join("")+'<h2 class="h3" style="margin-top:22px">How Evercraft assesses a bracket</h2><p class="prose">Evercraft assigns an <b>assessed bracket</b> after you analyze the deck and lists the factors that affect it. Four or more Game Changers, mass land denial or chained extra turns put a deck at Bracket 4. One to three Game Changers allow Bracket 3. Two-card combos come from Commander Spellbook; when they haven\u2019t been checked for a list, the result says <b>Incomplete</b>. Evercraft never assigns Bracket 1 or 5 on its own: those describe intent and the competitive metagame.</p><p class="credit" style="margin-top:14px">Sources: <a class="link" href="https://magic.wizards.com/en/formats/commander" target="_blank" rel="noopener noreferrer">Commander format page</a>, <a class="link" href="https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-october-21-2025" target="_blank" rel="noopener noreferrer">October 21, 2025 update</a>, <a class="link" href="https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-february-9-2026" target="_blank" rel="noopener noreferrer">February 9, 2026 update</a>. Brackets are still in beta.</p></section>':'<section class="sec guide"><p class="prose"><b>EverCraft Score</b> (0\u2013100) measures how well a list does the jobs its own game plan needs. It is separate from the bracket: a tight Bracket 3 deck can outscore a loose Bracket 4 deck.</p><ul class="rows box pad" style="margin-top:14px">'+[["Mana & Card Flow","Effective lands (lands plus MDFCs with a land face) against the curve, ramp, card draw and tutors. Enters-tapped lands cost a little."],["Game Plan","The detected plan\u2019s own jobs, such as token makers, doublers and payoffs for go-wide, plus any support themes."],["Ways to Win","Finishers, anthems, drain and alternate wins, and how many different routes the deck has."],["Interaction","Targeted answers (weighted for instant speed), wipes read against your own board, and taxes or locks."],["Resilience","Protection, recursion and instant-speed rebuilding after a wipe."]].map(function(a){return"<li><span>"+a[0]+"</span><b>up to 20</b><small>"+a[1]+"</small></li>"}).join("")+'</ul><p class="prose" style="margin-top:14px">Each job has diminishing returns: the tenth ramp spell is worth less than the third. The score is deterministic and cached by the list, the plan and the scoring version, so reordering cards or changing a printing never moves it. A saved edit triggers one recalculation, and the previous result stays in history. Large swings name the cards that caused them.</p><p class="prose" style="margin-top:10px">Analysis only runs on a legal list: exactly 100 cards including the commander (CR 903.5a), a valid commander or partner pair (CR 903.3, 702.124), singleton (903.5b), color identity (903.5c) and Commander legality, with every card identified on Scryfall.</p><p class="callout" style="margin:14px 0 0">In this concept every score is a <b>sample</b> from rules-based engine '+gt+". Roles are read from Scryfall oracle text; the Gandalf list\u2019s roles were checked by hand.</p></section>";return ae({back:"#/home",backLabel:"Home",title:t?"":"How EverCraft Score Works"})+'<main class="screen">'+n+se+"</main>"}function profileUsername(){
  const account=window.EvercraftAccount?.snapshot?.();
  return account?.state==="signed-in"&&account.handle?"@"+account.handle:"";
}
function Vc(){
  const profile=h.profile,username=profileUsername();
  return ae({back:"#/home",backLabel:"Home",title:"Profile"})+
    '<main class="screen"><section class="sec"><div class="profile-card box">'+profileMedia(profile)+
    '<div class="profile-copy"><b class="pn">'+o(lt())+'</b>'+
    '<p class="profile-handle"'+(username?'':' hidden')+'>'+o(username)+'</p>'+
    (profile.bio?'<p class="bio">'+o(profile.bio)+'</p>':'')+'</div></div>'+
    '<a class="btn profile-edit-link" href="#/profile/edit">'+m.pencil+'Edit Profile</a></section>'+se+'</main>';
}
var profileEditIcon=D+'<path d="m15 5 4 4M4 20l1-5L16 4a2.8 2.8 0 0 1 4 4L9 19l-5 1Z"/></svg>';

function profileCrop(profile){
  var crop=profile.bannerCrop||{};
  function clamp(value,min,max,fallback){
    return Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;
  }
  return {x:clamp(crop.x,0,100,50),y:clamp(crop.y,0,100,50),zoom:clamp(crop.zoom,1,2.5,1)};
}
function profileCropStyle(crop){
  return "--banner-x:"+crop.x+"%;--banner-y:"+crop.y+"%;--banner-zoom:"+crop.zoom;
}
function profileMedia(profile,editable){
  var crop=profileCrop(profile);
  return '<div class="profile-header"><div class="profile-banner" style="'+profileCropStyle(crop)+'">'+
    (profileGiphyPicture("banner",profile.bannerGiphyId)||(profile.banner?'<picture>'+
      (profile.bannerPoster?'<source media="(prefers-reduced-motion: reduce)" srcset="'+o(profile.bannerPoster)+'">':"")+
      '<img src="'+o(profile.banner)+'" alt="" fetchpriority="high"></picture>':""))+
    (editable?'<button class="profile-edit-mark banner-mark" data-a="pfmedia" data-key="banner" aria-label="Edit banner" aria-haspopup="dialog">'+profileEditIcon+'</button>':"")+
    '</div><div class="profile-portrait">'+Gt("xl",profile.avatar||null,profile.avatarPoster,profile.avatarGiphyId)+
    (editable?'<button class="profile-edit-mark portrait-mark" data-a="pfmedia" data-key="avatar" aria-label="Edit profile photo" aria-haspopup="dialog">'+profileEditIcon+'</button>':"")+
    '</div></div>';
}
function $c(){
  var profile=h.profile;
  return ae({back:"#/profile",backLabel:"Profile",title:"Edit Profile"})+
    '<main class="screen"><section class="sec"><div id="profile-media" class="profile-card box profile-edit-preview">'+profileMedia(profile,true)+'</div>'+
    '<input type="file" id="avup" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif" aria-label="Choose profile photo" hidden>'+
    '<input type="file" id="bannerup" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif" aria-label="Choose profile banner" hidden>'+
    '<div class="profile-crop-controls" id="pf-crop-controls" hidden>'+
       '<p id="pf-crop-help">Drag the image to position it. Use arrow keys when the banner is focused.</p>'+
       '<label><span>Zoom</span><input id="pf-crop-zoom" type="range" min="1" max="2.5" step=".01"></label>'+
       '<div class="prow"><button class="btn sm grow" data-a="pfcropreset">Reset crop</button><button class="btn pri sm grow" data-a="pfcropdone">Done</button></div>'+
    '</div>'+
    '<label class="fld"><span>Display name <small class="mut">optional</small></span><input id="pfname" type="text" maxlength="80" value="'+o(ni())+'"></label>'+
    '<div class="profile-username-field" data-evercraft-profile-username hidden></div>'+
    '<label class="fld"><span>Bio <small class="mut" id="biocnt">'+(profile.bio||"").length+'/280</small></span>'+
    '<textarea id="pfbio" class="ptext" rows="3" maxlength="280" placeholder="What do you like to build?">'+String.fromCharCode(10)+o(profile.bio||"")+'</textarea></label>'+
    '<section class="profile-social-fields" data-evercraft-profile-account aria-label="Social settings" hidden></section>'+
    '<div class="prow"><a class="btn grow" href="#/profile">Cancel</a><button class="btn pri grow" data-a="pfsave">Save</button></div>'+
    '<p id="profile-save-status" class="credit" role="status"></p>'+
    '</section>'+se+'</main>';
}
async function saveEditedProfile(button){
  if(button.disabled)return;
  if(dn.pending.size){A("Wait for your image to finish loading.",!1);return}
  const social=document.querySelector("[data-evercraft-profile-account]");
  const signedIn=window.EvercraftAccount?.snapshot?.().state==="signed-in";
  if(signedIn&&!social.querySelector("input")){
    A({topic:"profile",title:"Account settings aren’t ready",detail:"Your edits are still here.",persistent:true},false);
    return;
  }
  if([...document.querySelectorAll("[data-evercraft-profile-username] input, [data-evercraft-profile-account] input")].some(input=>!input.reportValidity()))return;
  const name=document.getElementById("pfname");
  const bio=document.getElementById("pfbio");
  const previous=h.profile;
  const details={
    name:name.value.trim()&&name.value.trim()!==name.defaultValue.trim()?name.value.trim():undefined,
    bio:bio.value!==bio.defaultValue?bio.value:undefined,
    save:null
  };
  h.profile={...dn.profile,name:name.value.trim()||previous.name,bio:bio.value};
  if(!P()){
    h.profile=previous;
    A("Couldn’t save your profile. Try a smaller image.",!1);
    return;
  }
  for(const key of ["avatar","banner"]){
    const id=h.profile[key+"GiphyId"];
    if(giphyPosters[key]?.id!==id){
      delete giphyPosters[key];
      try{localStorage.removeItem(giphyPosterKeys[key])}catch{}
    }
    const media=activeGiphyMedia[key].get(id);
    if(media)persistProfileGiphy(key,id,media);
    else if(!id)try{localStorage.removeItem("evercraft.giphy-rendition."+key)}catch{}
  }
  const status=document.getElementById("profile-save-status");
  button.disabled=true;
  status.textContent="Saving your profile…";
  try{
    social.dispatchEvent(new CustomEvent("evercraft:save-profile",{detail:details}));
    if(signedIn&&!details.save)throw Error("Social profile unavailable");
    const saved=await details.save;
    if(!button.isConnected)return;
    location.hash="#/profile";
    if(saved)void window.EvercraftAccount?.getStatus?.({force:true});
    resolveFloatingNotice("profile");
  confirmSuccess(saved?"Profile saved":"Profile saved on this device");
  }catch(error){
    if(!button.isConnected)return;
    status.textContent=error?.status===401
      ?"Your sign-in expired. Sign in again to save your account settings."
      :error?.status===409
        ?"The account couldn’t accept this change. Check your username and try again."
        :"We couldn’t confirm your account settings. Your choices are still here. Tap Save to retry.";
  }finally{
    button.disabled=false;
  }
}
function makeBrowserBackup(state,createdAt){
  const decks=Object.fromEntries(Object.entries(state.decks).filter(([,deck])=>deck.kind!=="showcase"));
  const profile=state.profile||{};
  const profileFields=["name","bio","avatar","avatarPoster","avatarGiphyId","banner","bannerPoster","bannerGiphyId","bannerCrop"];
  return{
    format:"evercraft-browser-backup",
    version:1,
    createdAt,
    data:{
      decks,
      pins:state.pins.filter(id=>Object.hasOwn(decks,id)),
      cards:state.cardDB,
      profile:Object.fromEntries(profileFields.filter(key=>Object.hasOwn(profile,key)).map(key=>[key,profile[key]])),
      preferences:state.prefs,
      priceChecks:state.priceChecks||[],
      feed:state.feed
    }
  };
}
I["download-browser-backup"]=function(){
  try{
    const date=new Date().toISOString();
    const backup=JSON.stringify(makeBrowserBackup(h,date),null,2);
    const url=URL.createObjectURL(new Blob([backup],{type:"application/json"}));
    const link=document.createElement("a");
    link.href=url;
    link.download="evercraft-backup-"+date.slice(0,19).replace(/:/g,"-")+".json";
    document.body.appendChild(link);
    try{link.click()}finally{
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    }
  }catch{
    A({title:"Couldn’t download the backup",detail:"Your saved decks are still in this browser.",persistent:true},false);
  }
};
function settingsRow(label,detail,target,action){
  const tag=action?"button":"a";
  return '<'+tag+' class="tog settings-row" '+(action?'type="button" data-a="'+target+'"':'href="'+target+'"')+'><span><b>'+label+'</b><small>'+detail+'</small></span>'+m.next+'</'+tag+'>';
}
function Kc(){
  const prefs=h.prefs;
  return ae({back:"#/home",backLabel:"Home",title:"Settings"})+
    '<main class="screen"><section class="sec settings-hub">'+
      '<h2 class="h3">Account</h2><div class="box">'+
      settingsRow("Edit Profile","Update your profile and privacy preferences","#/profile/edit")+
      '</div>'+
      '<h2 class="h3">Notifications</h2><div class="box">'+
      settingsRow("Notification Inbox","See release reminders and recent alerts","open-inbox",true)+
      '<label class="tog"><span><b>Magic release reminders</b><small>In-app inbox only on this device. Turning this off pauses new reminders without removing your saved choices or past alerts.</small></span><input type="checkbox" aria-label="Magic release reminders" data-release-reminders-setting'+(h.feed.releaseRemindersPaused!==true?' checked':'')+'><i></i></label>'+
      '</div>'+
      '<h2 class="h3">Deck Preferences</h2><div class="box">'+
      '<label class="tog"><span><b>No infinite combos</b><small>Exclude known infinite combos from verified recommendations</small></span><input type="checkbox" data-pref="noInfinite"'+(prefs.noInfinite?' checked':'')+'><i></i></label>'+
      '<label class="tog"><span><b>Upgrade budget</b><small>Maximum price per suggested card</small></span><select data-pref="budget">'+
      [["","Any"],["5","$5"],["20","$20"],["50","$50"]].map(([value,label])=>'<option value="'+value+'"'+(String(prefs.budget||"")===value?' selected':'')+'>'+label+'</option>').join("")+
      '</select></label></div>'+
      '<h2 class="h3">Data on This Device</h2><div class="box">'+
      settingsRow("Download saved data","Save a private JSON copy of your decks, notes, profile and price checks","download-browser-backup",true)+
      '</div>'+
      '<div data-account-settings-section hidden><h2 class="h3">Account Management</h2><div id="installed-account-settings" class="box settings-account-management">'+
      '<div data-account-setting="controls" hidden>'+
      '<div class="tog"><span><b>Connected sign-ins</b><small data-account-setting="providers"></small></span></div>'+
      '<label class="tog"><span><b>Friend request alerts</b><small>For devices with phone alerts enabled.</small></span><input type="checkbox" data-account-setting="friendRequests"><i></i></label>'+
      '<label class="tog"><span><b>Direct message alerts</b><small>For devices with phone alerts enabled.</small></span><input type="checkbox" data-account-setting="directMessages"><i></i></label>'+
      '<button class="tog settings-row" type="button" data-account-setting="save"><b>Save notification preferences</b></button></div>'+
      '<div data-account-setting="deletion" hidden>'+
      '<button class="tog settings-row" type="button" data-account-setting="openDeletion"><span><b>Request account deletion</b><small>Review what happens before submitting.</small></span>'+m.next+'</button>'+
      '<div class="settings-deletion-confirm" data-account-setting="confirmation" hidden><p>This sends a request to delete your account and server data. It does not erase anything now or clear decks saved on this device.</p>'+
      '<label><input type="checkbox" data-account-setting="confirm"> I want to request deletion of my account and data.</label>'+
      '<div class="settings-deletion-actions"><button type="button" class="btn" data-account-setting="cancel">Cancel</button><button type="button" class="btn" data-account-setting="submit" disabled>Submit deletion request</button></div></div></div>'+
      '<p class="settings-account-status" data-account-setting="status" role="status"></p></div></div>'+
      '<h2 class="h3">Support</h2><div class="box">'+
      settingsRow("Help &amp; Feedback","Get help or report a problem","#/help")+
      settingsRow("Privacy","How EverCraft handles data","privacy.html")+
      settingsRow("Legal & artwork credits","Fan content and original rights notices","privacy.html#artwork-credits")+
      settingsRow("Terms of use","EverCraft terms","https://evercraft.evercraft-app.workers.dev/terms")+
      '</div></section>'+se+'</main>';
}
function installedFeedbackForm(){
  return '<form data-installed-feedback><label for="feedback-category">Category</label><select id="feedback-category" class="ptext"><option value="bug">Bug</option><option value="idea">Idea</option><option value="data">Wrong data or score</option><option value="price">Price</option><option value="other">Other</option></select><label for="fb">What should change?</label><textarea class="ptext" required maxlength="4000" rows="4" id="fb"></textarea><label for="feedback-shots">Screenshots (optional)</label><input class="ptext" id="feedback-shots" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple><div class="prow"><button type="submit" class="btn sm pri feedback-submit">Submit</button></div><p class="credit feedback-status" role="status" aria-live="polite"></p></form>';
}
function openFeedbackReview(category,description){
  if(document.querySelector(".feedback-review"))return;
  const dialog=document.createElement("dialog");
  dialog.className="feedback-review";
  dialog.setAttribute("aria-labelledby","feedback-review-title");
  dialog.innerHTML='<header class="pk-head"><h2 id="feedback-review-title">Help &amp; Feedback</h2>'+
    '<button class="ib" type="button" aria-label="Close" autofocus>'+m.x+'</button></header>'+
    '<p class="credit">Review your report, then submit it to EverCraft.</p>'+installedFeedbackForm();
  dialog.querySelector("select").value=category;
  dialog.querySelector("textarea").value=description;
  const form=dialog.querySelector("form");
  const isSending=()=>form.querySelector('button[type="submit"]').disabled;
  dialog.querySelector("header button").onclick=()=>{if(!isSending())dialog.close()};
  dialog.addEventListener("cancel",event=>{if(isSending())event.preventDefault()});
  dialog.addEventListener("keydown",event=>{if(event.key==="Escape")event.stopPropagation()});
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  document.body.append(dialog);
  dialog.showModal();
}
function Jc(){return ae({back:"#/home",backLabel:"Home",title:"Help & Feedback"})+'<main class="screen"><section class="sec"><ul class="faq box">'+[["Where are my decks saved?","In this concept, in this browser only. They don\u2019t sync to your other devices yet; that comes with real accounts."],["Why won\u2019t Analyze run?","Analysis needs a legal Commander deck: exactly 100 cards including the commander, a valid commander, singleton, color identity and every card recognized. The message beside Analyze says exactly what to fix."],["Why does a printing change not move the score?","The score and bracket read which cards are in the list. Art, set and finish don\u2019t change how a deck plays."],["What does Sample mean?","The value comes from a rules-based prototype engine. It is never presented as a final number."]].map(function(e){return"<li><b>"+e[0]+"</b><p>"+e[1]+"</p></li>"}).join("")+'</ul><h2 class="h3" style="margin-top:22px">Feedback</h2>'+installedFeedbackForm()+
    '<details class="box" style="margin-top:22px;padding:12px"><summary>Technical diagnostics</summary>'+
    '<p class="credit">Review a local report of build versions and diagnostic counts. You can copy it into your feedback.</p>'+
    '<button type="button" class="btn" data-a="show-diagnostic-report">Show diagnostic report</button>'+
    '<textarea id="diagnostic-report" class="ptext" aria-label="Diagnostic report" rows="8" readonly hidden></textarea>'+
    '</details></section>'+se+"</main>"}
I["show-diagnostic-report"]=revealDiagnosticReport;
function Xc(e){var t=["Commander"];return e.cmd.forEach(function(n){var a=ee(n);a&&t.push("1 "+a.n)}),t.push("","Deck"),Object.keys(e.cards).filter(function(n){return e.cmd.indexOf(n)<0&&e.cards[n]>0}).map(function(n){return ee(n)}).filter(Boolean).sort(function(n,a){return n.n<a.n?-1:1}).forEach(function(n){var a=e.pr[n.s];t.push(e.cards[n.s]+" "+n.n+(a?" ("+a.set.toUpperCase()+") "+a.cn+(a.finish==="foil"?" *F*":a.finish==="etched"?" *E*":""):n.set?" ("+n.set+") "+n.cn:""))}),t.join(`
`)}function Zc(e){var t=h.decks[e],n=Xc(t);le('<div class="pk-head"><div><h3>Export decklist</h3><small>Export as plain text</small></div><button class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div><textarea class="ptext" id="extext" rows="12" readonly>'+o(n)+'</textarea><div class="pk-foot"><button class="btn" data-a="excopy">Copy</button>'+(navigator.share?'<button class="btn pri" data-a="exshare">Share</button>':"")+'</div><p class="credit">Includes set and collector number.</p>',"picker")}function Qc(e){var t={W:"white",U:"blue",B:"black",R:"red",G:"green"};return e.length?e.length===1?"Mono-"+t[e[0]]:e.map(function(n){return t[n]}).join("-"):"Colorless"}function ed(e){return un(e.length?e.map(function(t){return"{"+t+"}"}).join(""):"{C}")}function Li(){var e=de(E.cards);return e.ok?$e(E.cards):null}function jr(e,t,compact){return'<div class="lands" id="'+t+'"><b class="n">'+e.eff+"</b> effective lands<small>"+o(compact?e.lands+" lands + "+e.mdfc+" land-face MDFC"+(e.mdfc===1?"":"s"):na(e))+"</small>"+(e.transform.length?'<small class="mut">Not counted: '+o(e.transform.map(function(n){return n.split(" // ")[0]}).join(", "))+" (transform into lands, so they count as spells)</small>":"")+(e.tapped?'<small class="mut">'+e.tapped+" enter tapped"+(e.cond?", "+e.cond+" only sometimes":"")+"</small>":"")+"</div>"}function Vt(){var e=Ht(),t=de(E.cards),n=ue(),a=Dt(),r=ot.running?'<a class="btn glassbtn" href="#/analysis/'+b.id+'" id="ovan"><span class="dot"></span>Analyzing\u2026</a>':e==="invalid"?'<button class="btn glassbtn" id="ovan" disabled aria-describedby="anfix">'+m.chart+"Analyze deck</button>":e==="none"?'<button class="btn glassbtn" data-a="analyze" id="ovan">'+m.chart+"Analyze deck</button>":e==="stale"?'<button class="btn glassbtn stale" data-a="analyze" id="ovan">'+m.warn+(n?.engine?.scoreEvidence?.version!==currentScoreModel?"Reanalyze with updated model":"Deck changed \xB7 Reanalyze")+"</button>":'<button class="btn glassbtn" data-a="analyze" data-go="1" id="ovan">'+m.chart+"Analyze deck</button>",s=e==="invalid"?'<p class="fixmsg" id="anfix" role="status">'+o(t.fix)+(t.issues[0].detail?"<small>"+o(t.issues[0].detail)+"</small>":"")+(n?"<small>Previous analysis from "+Oe(n.at)+" is kept.</small>":"")+"</p>":'<p class="astl '+e+(ot.running?" run":"")+'" id="astl">'+(ot.running?"Analyzing \xB7 previous results stay available":e==="none"?"Exactly 100 and Commander-legal \xB7 ready to analyze":e==="stale"?n?.engine?.scoreEvidence?.version!==currentScoreModel?"Score model updated · earlier analysis kept":gameChangerCatalogChanged(n)?"Game Changers list updated · Reanalyze":"Saved edits since "+Oe(n.at):"Analysis current \xB7 "+Oe(n.at))+"</p>";return'<div id="anbox" class="anbox">'+r+s+(a?'<p class="credit">Analysis reads the saved list. Save your '+a+" pending change"+(a>1?"s":"")+" first.</p>":"")+"</div>"}function td(){var e=E,t=F[Kn],n=Ka(),cover=deckCoverSource(e,n.art),a=ue(),r=Ht(),s=r==="current"?ia():null,i=kn(Ve(b.base)),l=ar(Ve(b.base)),c=e.cmd.map(function(y){return F[y]}).filter(Boolean),u=Ft(c),d=Ai(b.base),f=s?.planLabel,p=a&&r==="current";return ae({back:"#/decks",backLabel:"Decks",title:"",right:'<a class="ib" href="#/list/'+e.id+'" aria-label="Decklist">'+m.grid+"</a>"})+'<main class="screen deck-overview"><section class="lay" style="'+Ja(n)+'">'+(cover?'<div class="lay-art'+(n.cover?'':' lay-art-commander')+'" aria-hidden="true"><img id="heroart" src="'+o(cover)+'" alt="" width="626" height="457" fetchpriority="high"'+deckCoverFrameAttributes(e,cover,"overview")+'></div>':"")+'<div class="lay-glow" aria-hidden="true"></div><div class="lay-in"><div class="lay-head">'+c.map(function(y,v){return'<button class="lay-card'+(v?" second":"")+'" data-card="'+y.s+'" aria-label="Open '+o(y.n)+(isDeckGameChanger(y,e)?", Game Changer":"")+'">'+be(y,{eager:!0,saved:!0}).replace("<img ",v?"<img ":'<img id="herocard" ')+(isDeckGameChanger(y,e)?gameChangerBadge():"")+"</button>"}).join("")+'<div class="lay-side"><span class="credit-chip" id="herocredit">'+(n.artist?"Art by "+o(n.artist):"Art")+'</span><button class="cover-btn" data-a="cover">'+m.image+'<span>'+(n.cover?"Cover: "+o(n.label):"Deck cover")+'</span></button></div></div><p class="eyebrow dc">Commander \xB7 '+Qc(u)+" "+ed(u)+"</p><h1>"+o(e.name)+'</h1><p class="by">'+o(c.map(function(y){return y.n}).join(" + "))+(f?" \xB7 "+o(f):e.tag?" \xB7 "+o(e.tag):"")+'</p><div class="chips"><span class="chip"><b class="n" id="ov-total">'+d+"</b> / 100 "+(r!=="invalid"?'<span class="pos">'+m.check+"legal</span>":'<span class="neg">not yet</span>')+'</span><span class="chip"><b class="n">'+l.avg.toFixed(2)+'</b> avg MV</span><span class="chip gcchip"><b class="n">'+(p&&a.engine?analyzedGameChangers(e).length:Ve(b.base,e).filter(row=>isDeckGameChanger(row.c,e)).length)+'</b> Game Changers</span>'+infiniteComboBadge(e)+overviewMarketMarkup(e)+"</div>"+overviewMarketNote(e)+(Number.isFinite(a?.score)?'<div class="duo overview-ratings"><a class="glass sc" href="#/analysis/'+e.id+'"><div class="k score-wordmark">'+scoreWordmark()+'</div><div class="row">'+overviewScoreDial(a.score)+'</div></a>'+(p?'<a class="glass br" href="#/analysis/'+e.id+'?section=bracket"><div class="k">Commander Bracket</div><div class="row"><span class="bn n" id="ovbracket">'+(p?a.bracket:"\u2014")+'</span><span class="brs"><span class="why">Why this bracket?</span></span></div></a>':"")+'</div>':"")+Vt()+overviewQuickView(e,i,l)+"</div></section>"+
    '<div class="overview-details">'+Ii(s)+(p&&(e.id==="gandalf"||e.id==="mdfc")?nd(l):"")+cd()+id()+"</div>"+se+"</main>";
}
function deckInfiniteCombos(deck){
  return EvercraftComboCheck.matchComboVariants(comboDeckEntries(deck,deck.cards));
}
function infiniteComboBadge(deck){
  const found=deckInfiniteCombos(deck).length>0;
  return '<button type="button" class="chip infinite-combo-chip" data-a="infinite-combos" aria-haspopup="dialog">'+
    '<span>Infinite combos</span><b class="'+(found?'combo-found':'combo-none')+'">'+(found?'Found':'None found')+'</b>'+
    '<span class="combo-chevron" aria-hidden="true">›</span></button>';
}
function comboCardTile(part,entries,deck){
  const card=entries.find(entry=>EvercraftComboCheck.matchesComboPart(entry,part))?.card;
  if(!card)return '<span class="combo-card-name">'+o(part.name)+'</span>';
  const printing=deck.pr?.[card.s];
  const art=printing?.normal||printing?.large||Te(card,false,null);
  return '<button type="button" class="combo-card" data-a="combo-card" data-lbs="'+o(card.s)+'" aria-label="Enlarge '+o(card.n)+'">'+
    '<span class="combo-card-art">'+be(card,{source:art,eager:true})+'</span><span class="combo-card-name">'+o(card.n)+'</span></button>';
}
I["combo-card"]=(_data,button)=>Sa(button.querySelector("img"));
function showInfiniteCombos(deck){
  const entries=comboDeckEntries(deck,deck.cards);
  const matches=EvercraftComboCheck.matchComboVariants(entries);
  const results=matches.map(variant=>{
    const guide=EvercraftComboCheck.guides[variant.id];
    const setup=guide?.setup||variant.prerequisites.join(" ");
    const steps=guide?.steps||[];
    return '<article class="combo-result"><h4>'+o(variant.cards.join(" + "))+'</h4>'+
      '<ul class="combo-effects" aria-label="Combo results">'+variant.detail.split("; ").map(effect=>'<li>'+o(effect)+'</li>').join("")+'</ul>'+
      '<div class="combo-cards" aria-label="Combo cards">'+variant.parts.map(part=>comboCardTile(part,entries,deck)).join("")+'</div>'+
      (setup?'<div class="combo-setup"><h5>Setup</h5><p>'+o(setup)+'</p></div>':'')+
      (steps.length?'<details class="combo-steps"><summary>How it loops</summary><ol>'+steps.map(step=>'<li>'+o(step)+'</li>').join("")+'</ol></details>':'')+
      '</article>';
  }).join("");
  const sheet=le('<div class="pk-head"><div><h3 id="infinite-combo-title">Infinite combos</h3><small>Saved deck · '+matches.length+
    ' '+(matches.length===1?'match':'matches')+'</small></div><button type="button" class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div>'+
    (results||'<p class="prose">No documented infinite combos matched your saved deck.</p>')+
    '<p class="credit">Coverage is limited to reviewed Commander Spellbook combos.</p>',"picker infinite-combo-sheet");
  sheet.setAttribute("aria-labelledby","infinite-combo-title");
  sheet.querySelector('[data-a="closesheet"]').focus({preventScroll:true});
}
function overviewQuickView(deck,lands,roles){
  var stats=[["Effective lands",lands.eff],["Ramp",roles.J.ramp||0],["Card draw",roles.J.draw||0],["Removal",roles.J.removal||0]];
  return '<div class="overview-lower"><div class="overview-actions">'+
    '<a class="btn pri" href="#/list/'+o(deck.id)+'">'+m.grid+'Decklist</a>'+
    '<a class="btn" href="#/play/'+o(deck.id)+'">'+m.dice+'Playtest</a></div>'+
    '<section class="overview-snapshot" aria-labelledby="overview-snapshot-title"><h2 id="overview-snapshot-title">Deck at a glance</h2>'+
    '<dl>'+stats.map(function([label,value]){return '<div><dt>'+o(label)+'</dt><dd class="n">'+value+'</dd>'+(label==="Effective lands"?'<dd class="overview-stat-note"><small>'+o(lands.lands+" lands + "+lands.mdfc+" MDFC"+(lands.mdfc===1?"":"s"))+'</small></dd>':"")+'</div>'}).join("")+'</dl>'+
    overviewManaCurve(deck)+'</section></div>';
}
function overviewManaCurve(deck){
  const counts=Array(8).fill(0);
  let unknown=0;
  for(const [slug,quantity] of Object.entries(deck.cards)){
    const card=ee(slug);
    if(!card||!Number.isFinite(card.mv)){unknown+=quantity;continue}
    if(!/\bLand\b/.test(we(card).split("—")[0]))counts[Math.min(7,Math.floor(card.mv))]+=quantity;
  }
  const max=Math.max(...counts);
  const bars=counts.map((count,value)=>{
    const label=value===7?"7+":String(value);
    return '<li><b>'+count+'</b><span class="overview-curve-bar" aria-hidden="true" style="--bar-height:'+
      (max?count/max*100:0)+'%"></span><span>'+label+'</span></li>';
  }).join("");
  return '<button type="button" class="overview-curve-toggle" data-a="overview-mana-curve" aria-expanded="false" aria-controls="overview-mana-curve">Mana curve '+m.next+'</button>'+
    '<div class="overview-curve-panel" id="overview-mana-curve" inert><div><div class="overview-curve-content">'+
    (max?'<ol aria-label="Card count by mana value">'+bars+'</ol><p>Mana value of nonland cards in the deck. Spell-front MDFCs are included.</p>':'<p>Add nonland cards to see your mana curve.</p>')+
    (unknown?'<p>'+unknown+' '+(unknown===1?'card is':'cards are')+' awaiting card data.</p>':'')+'</div></div></div>';
}
I["overview-mana-curve"]=function(data,button){
  const expanded=button.getAttribute("aria-expanded")==="true";
  button.setAttribute("aria-expanded",String(!expanded));
  document.getElementById(button.getAttribute("aria-controls")).inert=expanded;
};
function Ai(e){var t=0;for(var n in e)t+=e[n];return t}const commanderArchetypeNames={
  "flash-tokens":"Flash Tokens","cheat-attack":"Cheat Into Play","landfall":"Landfall",
  "spellslinger":"Spellslinger","enchantress":"Enchantress","artifacts":"Artifacts",
  "poison":"Poison","attack":"Combat Aggro","exile":"Impulse Draw","blitz":"Blitz",
  "etb":"ETB Value","etb-draw":"ETB Value","face-down":"Face-Down","politics":"Politics",
  "voltron":"Voltron","tokens":"Go-Wide Tokens","stax":"Stax","lifegain":"Lifegain",
  "counters":"Counters","blink":"Blink","reanimator":"Reanimator"
};
function commanderPlanPresentation(report,run){
  const plan=report.engine.plan;
  const label=report.planLabel;
  const id=plan?.id;
  if(!id||id==="unclear")return {name:label};
  const cards=Object.keys(run?.list||{}).map(ee).filter(Boolean);
  const texts=cards.map(card=>({name:card.n,text:[card.ot,...(card.faces||[]).map(face=>face.ot)].filter(Boolean).join("\n")}));
  const outlets=texts.filter(card=>/\bsacrifice (?:another |a |any number of |one or more )?(?:(?:nontoken|other|token) )?creatures?\b/i.test(card.text));
  const deathPayoffs=texts.filter(card=>/\bwhenever (?:[^.\n]{0,100}\bcreatures?\b[^.\n]{0,60}\b(?:dies|die)\b|you sacrifice (?:[^.\n]{0,55}\bcreatures?\b))/i.test(card.text));
  if(outlets.length>=3&&deathPayoffs.length>=3){
    const name=id==="zombie-aristocrats"?"Zombie Aristocrats":"Aristocrats";
    const examples=items=>ne(items.slice(0,2).map(card=>card.name));
    return {name,detail:"Sacrifice outlets such as "+examples(outlets)+" fuel death payoffs such as "+examples(deathPayoffs)+"."};
  }
  let name=commanderArchetypeNames[id];
  if(id==="kindred"&&plan.primary?.startsWith("tribe-")){
    const type=plan.primary.slice(6).replace(/(^|[- ])\w/g,letter=>letter.toUpperCase()).replace(/-/g," ");
    name=type+" Kindred";
  }
  if(/opponents? loses? life|opponents? lose life/i.test(label))name="Life-Loss Payoffs";
  if(id==="zombie-aristocrats"&&!name)name="Zombie Tokens";
  if(id==="aristocrats"&&!name){
    name=outlets.length>=3?"Creature Sacrifice":deathPayoffs.length>=3?"Death-Trigger Payoffs":label;
  }
  return {name:name||label,detail:name&&name!==label?label:""};
}
function enginePlanMarkup(report,deck){
  const {name,detail}=commanderPlanPresentation(report,ue(deck));
  return '<div class="planrow box"><div><small class="mut">Detected archetype</small><b>'+o(name)+'</b>'+
    (detail?'<small class="analysis-plan-evidence">'+o(detail)+'</small>':"")+'</div></div>';
}
function Ii(e){var t=E;if(!e)return'<section class="sec flow"><h2 class="h3">What the deck does</h2><p class="prose">'+(de(t.cards).ok?"Analyze the deck to detect its plan.":"Evercraft detects the plan once the list is a legal 100.")+"</p></section>";if(e.engine)return'<section class="sec flow"><h2 class="h3">What the deck does</h2>'+enginePlanMarkup(e,t)+(t.id==="gandalf"?'<p class="prose" style="margin-top:10px">Go wide with tokens, gain life as they enter, and tax the table while <b>Gandalf lets you cast legendary spells and artifacts at instant speed</b>.</p>':"")+"</section>";var n=e.detected,a=t.plan&&t.planOk;return'<section class="sec flow"><h2 class="h3">What the deck does</h2><div class="planrow box"><div><small class="mut">'+(t.plan&&t.plan!==n.id?"Your plan":"Detected plan")+"</small><b>"+o(e.planLabel)+"</b>"+(n.support.length&&!t.plan?'<span class="mut"> with '+o(n.support.join(" and "))+" support</span>":"")+"</div>"+(a?'<span class="tag pos">'+m.check+'Confirmed</span><button class="btn sm" data-a="plan">Change</button>':'<button class="btn sm pri" data-a="planok">Confirm</button><button class="btn sm" data-a="plan">Correct</button>')+"</div>"+(t.id==="gandalf"?'<p class="prose" style="margin-top:10px">Go wide with tokens, gain life as they enter, and tax the table while <b>Gandalf lets you cast legendary spells and artifacts at instant speed</b>.</p>':"")+"</section>"}function nd(e){var t=e.J,n=[["T1\u20132","Bodies hit the table","Soul Warden and Ocelot Pride start the lifegain early.","ocelot-pride"],["T3","The engine comes online","Sol Ring and <em>"+(t.ramp||0)+"</em> ramp pieces put a doubler or Skullclamp out around turn three.","anointed-procession"],["T5","Gandalf, at instant speed","Legendary and artifact spells can be cast on opponents\u2019 turns once he\u2019s out, so you pass with mana up.",Kn],["Late","Lock it, then swing wide","<em>"+(t.stax||0)+"</em> taxes and locks slow the table while <em>"+(t.token||0)+"</em> token makers build the army.","archon-of-emeria"]];return'<section class="sec flow"><h2 class="h3">How a game goes <span>tap a card to read it</span></h2><ol class="tl">'+n.filter(function(a){return F[a[3]]&&(b.base[a[3]]||0)>0}).map(function(a){return'<li><span class="t">'+a[0]+"</span><div><b>"+a[1]+"</b><p>"+a[2]+'</p></div><button data-card="'+a[3]+'" aria-label="Open '+o(F[a[3]].n)+'">'+be(F[a[3]],{saved:a[3]===Kn})+"</button></li>"}).join("")+'</ol><p class="credit">Turns are mana-value estimates, not a simulated game.</p></section>'}var $t={flow:"Mana & Card Flow",plan:"Game Plan",win:"Ways to Win",inter:"Interaction",res:"Resilience"};function coverTileAspectRatio(deck,art,cinematic){
  const available=Bt.querySelector("main")?.clientWidth||window.innerWidth;
  const template=document.createElement("template");
  template.innerHTML=ca(h.decks[deck.id]||deck);
  const tile=template.content.firstElementChild;
  if(!tile)return Math.max(1,available-26)/248;
  tile.removeAttribute("id");
  for(const img of tile.querySelectorAll("img")){
    img.removeAttribute("src");img.removeAttribute("srcset");
  }
  const probe=document.createElement("div");
  probe.className="decks-screen cover-tile-measure";
  probe.inert=true;probe.setAttribute("aria-hidden","true");
  probe.style.width=available+"px";
  const layer=tile.querySelector(".deck-tile-art"),preview=layer?.querySelector("img");
  if(preview){
    preview.toggleAttribute("data-commander-cinematic",cinematic);
    if(cinematic)layer.style.setProperty("--ec-art-ratio",String(cinematicCoverRatio(art,"tile")));
  }
  probe.append(tile);document.body.append(probe);
  const frame=layer||tile;
  const ratio=frame.clientHeight?frame.clientWidth/frame.clientHeight:Math.max(1,available-26)/248;
  probe.remove();return ratio;
}
window.addEventListener("resize",()=>document.querySelector(".cover-framing-sheet")?.syncCoverAspect?.(),{passive:true});
function openCoverFraming(){
  const deck=E,source=deckCoverSource(deck),key=deckCoverFrameIdentity(deck,source),framing=window.ECCommanderFraming;
  if(!key||!deckCanFrameCover(deck))return;
  const prior=deckCoverManualCrop(deck,source),legacy=deckCoverNudge(deck,source);
  const sheet=le('<div class="pk-head"><div><h3>Adjust framing</h3><small>Drag to move · Pinch to zoom</small></div></div>'+
    '<div class="cover-framing-preview" tabindex="0" role="group" aria-label="Cover crop preview" aria-describedby="cover-framing-keys">'+
    '<img alt="" draggable="false" src="'+o(source)+'"'+deckCoverFrameAttributes(deck,source,"tile")+'><span class="crop-guides" aria-hidden="true"></span></div>'+
    '<p class="credit cover-framing-error" role="status" hidden>Artwork couldn’t load. Try again when you’re online.</p>'+
    '<p class="sr-only" id="cover-framing-keys">Use arrow keys to move, Home or End to reach the top or bottom of the art, and plus or minus to zoom.</p>'+
    '<details class="cover-framing-access"><summary>Fine controls</summary><div>'+
    [["left","Move artwork left","←"],["up","Move artwork up","↑"],["down","Move artwork down","↓"],["right","Move artwork right","→"],
      ["out","Zoom out","−"],["in","Zoom in","+"],["top","Show top of artwork","Top"],["bottom","Show bottom of artwork","Bottom"]].map(([action,label,icon])=>'<button class="btn" type="button" data-crop-step="'+action+'" aria-label="'+label+'">'+icon+'</button>').join("")+
    '</div></details>'+
    '<div class="pk-foot cover-framing-footer"><button class="btn" type="button" data-frame-reset>Reset</button>'+
    '<button class="btn" type="button" data-frame-cancel>Cancel</button><button class="btn pri" type="button" data-frame-save disabled>Save</button></div>',"picker cover-framing-sheet");
  const view=sheet.querySelector(".cover-framing-preview"),img=view.querySelector("img"),save=sheet.querySelector("[data-frame-save]");
  // Reproduce the deck-grid cover viewport, scaled to fit this editor without changing the cover itself.
  const pointers=new Map();
  let draft=prior,keepLegacy=!!legacy&&!prior,gesture=null,raf=0;
  let cinematic=cinematicCoverRegion(prior,legacy);
  sheet.syncCoverAspect=()=>view.style.setProperty("--cover-preview-ratio",String(coverTileAspectRatio(deck,img,cinematic)));
  sheet.syncCoverAspect();
  const dimensions=()=>[...commanderArtSize(img),view.clientWidth,view.clientHeight];
  const framed=(options={})=>framing.layout(img.commanderFrame===true?null:img.commanderFrame,
    ...dimensions(),{...options,window:commanderIllustrationWindow(img)});
  const base=()=>framed();
  function readLegacy(){
    const b=base();
    if(draft?.a===true)return framed({crop:draft})?.coverCrop||{x:0,y:0,z:1};
    if(keepLegacy&&b){
      const g=framed({nudge:[legacy.x,legacy.y]});
      return {x:(g.x-b.x)/b.w,y:(g.y-b.y)/b.h,z:1};
    }
    return draft||{x:0,y:0,z:1};
  }
  function paint(){
    raf=0;
    if(!view.isConnected)return;
    if(draft)img.dataset.commanderCrop=[draft.x,draft.y,draft.z,draft.a===true?1:0].join(",");
    else delete img.dataset.commanderCrop;
    if(!keepLegacy)delete img.dataset.commanderNudge;
    paintCommanderFrame(img);
  }
  function queuePaint(){if(!raf)raf=requestAnimationFrame(paint);}
  function change(before,after,factor){
    const b=base();
    if(!b)return;
    draft=framing.gestureCrop(b,readLegacy(),before,after,factor);
    keepLegacy=false;
    queuePaint();
  }
  function position(){
    const box=view.getBoundingClientRect(),p=[...pointers.values()];
    if(!p.length||!box.width||!box.height)return null;
    const [a,b=a]=p;
    return {x:((a.x+b.x)/2-box.left)/box.width,y:((a.y+b.y)/2-box.top)/box.height,
      d:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  view.addEventListener("pointerdown",event=>{
    if(save.disabled||(event.pointerType==="mouse"&&event.button!==0)||pointers.size>=2)return;
    event.preventDefault();
    view.focus({preventScroll:true});
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    try{view.setPointerCapture(event.pointerId);}catch(error){/* Pointer already ended. */}
    gesture=position();
    view.classList.add("is-editing");
  });
  view.addEventListener("pointermove",event=>{
    if(!pointers.has(event.pointerId))return;
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    const next=position();
    if(gesture&&next)change(gesture,next,gesture.d>6&&next.d>6?next.d/gesture.d:1);
    gesture=next;
  });
  function end(event){
    if(!pointers.delete(event.pointerId))return;
    gesture=position();
    if(!gesture)view.classList.remove("is-editing");
  }
  for(const name of ["pointerup","pointercancel","lostpointercapture"])view.addEventListener(name,end);
  function step(key){
    if(save.disabled)return false;
    if(key==="top"||key==="bottom"){
      const b=base();
      if(!b)return false;
      draft=framing.verticalEndpoint(b,readLegacy(),key);
      keepLegacy=false;queuePaint();return true;
    }
    const offsets={left:[-.035,0,1],right:[.035,0,1],up:[0,-.035,1],down:[0,.035,1],in:[0,0,1.13],out:[0,0,1/1.13]};
    if(!Object.hasOwn(offsets,key))return false;
    const [x,y,z]=offsets[key];
    change({x:.5,y:.5},{x:.5+x,y:.5+y},z);
    return true;
  }
  view.addEventListener("keydown",event=>{
    const key={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up",ArrowDown:"down",Home:"top",End:"bottom","+":"in","=":"in","-":"out"}[event.key];
    if(key&&step(key))event.preventDefault();
  });
  for(const control of sheet.querySelectorAll("[data-crop-step]"))control.onclick=()=>step(control.dataset.cropStep);
  sheet.querySelector("[data-frame-reset]").onclick=()=>{
    draft=null;keepLegacy=false;cinematic=true;sheet.syncCoverAspect();queuePaint();
  };
  sheet.querySelector("[data-frame-cancel]").onclick=()=>dismissSheet(sheet);
  save.onclick=()=>{
    if(save.disabled||img.dataset.commanderSubstitute||E!==deck||!deckCanFrameCover(deck)||deckCoverFrameIdentity(deck,deckCoverSource(deck))!==key)return;
    if(keepLegacy){K();return;}
    // Confirm live geometry rather than saving a crop that was not rendered.
    const normalized=draft?{x:+draft.x.toFixed(4),y:+draft.y.toFixed(4),z:Math.max(1,+draft.z.toFixed(4)),...(draft.a===true?{a:true}:{}),...(cinematic?{cinematic:true}:{})}:null;
    if(!framing.fullCoverage(framed({crop:normalized})))return;
    draft=normalized;paint();
    const previous=deck.commanderArtCrops,previousNudge=deck.commanderArtNudge;
    const rows=(Array.isArray(previous)?previous:[]).filter(row=>row?.key!==key&&typeof row?.key==="string"&&row.key.length<128&&framing.validCrop(row));
    if(draft)rows.push({key,...draft});
    if(rows.length)deck.commanderArtCrops=rows;else delete deck.commanderArtCrops;
    if(previousNudge?.key===key)delete deck.commanderArtNudge;
    if(!P()){
      if(previous)deck.commanderArtCrops=previous;else delete deck.commanderArtCrops;
      if(previousNudge)deck.commanderArtNudge=previousNudge;
      A("Framing could not be saved on this device.");return;
    }
    K();H(true);confirmSuccess(draft?"Framing saved":"Automatic framing restored");
  };
  const loadStatus=sheet.querySelector(".cover-framing-error");
  img.addEventListener("commander-frame-ready",()=>{
    if(img.dataset.commanderSubstitute){
      // A cropped poster isn't a valid preview of changes to the saved original.
      draft=null;keepLegacy=false;
      sheet.querySelectorAll("[data-frame-reset],[data-crop-step]").forEach(control=>control.disabled=true);
      loadStatus.textContent="Showing temporary artwork. Your saved framing is unchanged. Try again when the original artwork loads.";
      loadStatus.hidden=false;
      return;
    }
    sheet.syncCoverAspect();paint();
    save.disabled=false;loadStatus.hidden=true;
  },{once:true});
  img.addEventListener("error",()=>{if(!img.hasAttribute("crossorigin"))loadStatus.hidden=false;});
  if(img.complete&&!img.naturalWidth&&!img.hasAttribute("crossorigin"))loadStatus.hidden=false;
  bindCommanderCoverFraming(sheet);
}
function rd(){var auto=Object.assign({},E,{cover:null,coverCrop:null,coverPosition:null}),e=Rt(auto),source=deckCoverSource(auto),t=E.cover,n=Pt().filter(function(a){return!/Basic Land/.test(a.tl)&&E.cmd.indexOf(a.s)<0&&b.base[a.s]>0});const sheet=le('<div class="pk-head"><div><h3>Deck cover</h3><small>Artwork on Home, Decks, Overview and Decklist</small></div><button class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div><button class="covuse'+(t?"":" on")+'" data-a="covreset">'+(source?'<span class="cover-choice-image"><img src="'+o(source)+'" alt="" width="96" height="70"'+deckCoverFrameAttributes(auto,source,"thumbnail-box")+'></span>':"")+"<span><b>Use commander art</b><small>Follows the commander\u2019s saved printing"+(e.artist?" \xB7 Art by "+o(e.artist):"")+'</small></span>' +(t?"":m.check)+'</button>'+(deckCanFrameCover(E)&&window.ECCommanderFraming?.artKey(deckCoverSource(E))?'<button class="cover-framing-open" data-a="cover-framing">'+m.image+'<span>Adjust framing</span>'+m.next+'</button>':"")+'<p class="h3 cover-art-heading">Artwork from this deck</p><div class="pk-list"><div class="pk-grid cov">'+n.map(function(a){return'<button data-cov="'+a.s+'" class="'+(t&&t.s===a.s?"on":"")+'" aria-pressed="'+!!(t&&t.s===a.s)+'">'+be(a,{saved:!0,decorative:true})+"<b>"+o(a.n)+"</b></button>"}).join("")+"</div></div>","picker cover-art-sheet");bindCommanderCoverFraming(sheet)}function sd(e){var t=F[e],n=E.pr[e],a=E,r=document.querySelector('[data-cov="'+e+'"]');r&&r.classList.add("wait");var s=n&&n.art?Promise.resolve({art:n.art,artist:n.artist}):t.remote&&t.remote.art?Promise.resolve({art:t.remote.art,artist:t.artist}):Ee("https://api.scryfall.com/cards/"+t.set.toLowerCase()+"/"+encodeURIComponent(t.cn)).then(function(i){return{art:Ke(i).art_crop,artist:i.artist}});s.then(function(i){return Pn(i.art).then(function(){return Ds(i.art)}).then(function(l){a.cover={s:e,n:t.n,art:i.art,artist:i.artist,col:l},P(),K(),H(!0),A("Deck cover set to "+o(t.n)+". Choose Use commander art to go back.",!1)})}).catch(function(){r&&r.classList.remove("wait"),A("Scryfall didn\u2019t answer. Try again.",!1)})}let caesarChat = null;
function caesarAvatar(){
  return '<img class="caesar-avatar" src="img/ask-caesar.webp" alt="" width="42" height="42">';
}

function id(){
  const notes=E.notes;
  return '<section class="sec notes caesar" id="notes" aria-label="Ask Caesar">'+
    '<button type="button" class="caesar-launch" data-a="caesar-open">'+caesarAvatar()+
    '<span><strong>Ask Caesar</strong><small>Deck advice and game-night reviews</small></span>'+m.next+'</button>'+
    (notes.length?'<details class="nhist"><summary>Saved game night notes ('+notes.length+')</summary>'+
      notes.map((note,index)=>({note,index})).reverse().map(({note,index})=>
        '<details class="note-history-entry"><summary>'+o(Oe(note.at))+' · '+o(note.text.slice(0,65))+'</summary>'+od(note,index)+'</details>').join("")+'</details>':"")+'</section>';
}

function caesarMessageRow(content, outgoing=false){
  return '<div class="caesar-row'+(outgoing?' caesar-outgoing':'')+'">'+
    (outgoing?Gt("caesar-profile-avatar"):caesarAvatar())+content+'</div>';
}

function openCaesar(button){
  if(caesarChat)return;
  const dialog=document.createElement("dialog");
  dialog.className="caesar-dm";
  dialog.setAttribute("aria-labelledby","caesar-title");
  dialog.innerHTML='<div class="caesar-layout"><header class="caesar-header">'+
    '<button class="caesar-icon" type="button" data-a="caesar-close" aria-label="Close chat">'+m.back+'</button>'+
    caesarAvatar()+'<div><h2 id="caesar-title" tabindex="-1" autofocus>Ask Caesar</h2><p>'+o(E.name)+'</p></div>'+
    '<button class="caesar-icon caesar-reset" type="button" data-a="caesar-reset" aria-label="Start over" hidden>'+
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 11a8 8 0 1 1 2.4 6M4 5v6h6"/></svg></button></header>'+
    '<div class="caesar-log" aria-label="Conversation with Caesar"><div class="caesar-thread"></div>'+
    '<div class="caesar-status" role="status"></div></div>'+
    '<form class="caesar-form" id="caesar-form">'+Gt("caesar-profile-avatar")+'<textarea rows="1" maxlength="4000" enterkeyhint="send" aria-label="Ask Caesar" placeholder="Message Caesar"></textarea>'+
    '<button class="caesar-icon caesar-send" type="submit" aria-label="Send" disabled>'+
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3.7 4.2a.7.7 0 0 1 .95-.69l16.56 7.85a.7.7 0 0 1 0 1.28L4.65 20.49a.7.7 0 0 1-.95-.69l.78-6.27L13.2 12l-8.72-1.53-.78-6.27Z"/></svg></button></form></div>';
  const viewport=window.visualViewport;
  const log=dialog.querySelector(".caesar-log");
  const fit=()=>{
    if(!viewport)return;
    const follow=log.scrollHeight-log.scrollTop-log.clientHeight<80;
    dialog.style.setProperty("--caesar-height",viewport.height+"px");
    dialog.style.setProperty("--caesar-top",viewport.offsetTop+"px");
    if(follow)log.scrollTop=log.scrollHeight;
  };
  const chat={dialog,turns:[],pending:false,close(){
    if(caesarChat!==chat)return;
    caesarChat=null;
    viewport?.removeEventListener("resize",fit);
    viewport?.removeEventListener("scroll",fit);
    dialog.close();
    dialog.remove();
    document.body.classList.remove("caesar-open");
    if(button.isConnected)button.focus({preventScroll:true});
  }};
  caesarChat=chat;
  dialog.addEventListener("cancel",event=>{event.preventDefault();chat.close()});
  document.body.append(dialog);
  document.body.classList.add("caesar-open");
  fit();
  viewport?.addEventListener("resize",fit);
  viewport?.addEventListener("scroll",fit);
  dialog.showModal();
  dialog.querySelector("#caesar-title").focus({preventScroll:true});
  refreshCaesar();
}

function caesarAnswerMarkup(review){
  const [first,...rest]=review.advice;
  const step=item=>'<div class="caesar-step"><h3>'+o(item.title)+'</h3><p>'+o(item.body)+'</p>'+
    item.evidence.map(card=>{
      const modes=EvercraftGameNight.modesOf(ee(card.slug)||{});
      const text=card.oracle||modes.find(mode=>mode.n===card.name)?.ot;
      return '<details class="caesar-card"><summary>'+o(card.name)+'</summary><p>'+o(card.type)+
        (text?'\n'+o(text):'')+'</p></details>';
    }).join("")+'</div>';
  return step(first)+(rest.length?'<details><summary>More advice ('+rest.length+')</summary>'+rest.map(step).join("")+'</details>':"")+
    (review.rulesDate?'<p class="caesar-source"><a href="https://magic.wizards.com/en/rules" target="_blank" rel="noopener noreferrer">Wizards Comprehensive Rules</a> · '+o(review.rulesDate)+'</p>':"")+
    (review.swap?'<div class="caesar-step"><h3>Swap to test</h3><p>'+o(review.swap.cut)+' → '+o(review.swap.add)+'</p><p>'+o(review.swap.reason)+'</p></div>':"");
}

function caesarFeedbackMarkup(topic){
  return '<details class="caesar-feedback" data-topic="'+o(topic)+'"><summary>Report an answer</summary>'+
    '<label>What should Caesar get right?<textarea rows="2" maxlength="1000" placeholder="Write your feedback"></textarea></label>'+
    '<p>Your report includes your note, the answer category, and the Caesar version.</p>'+
    '<button type="button" class="btn sm" data-a="caesar-review-feedback">Open feedback form</button>'+
    '<p role="status"></p></details>';
}

I["caesar-review-feedback"]=(_data,button)=>{
  const report=button.closest(".caesar-feedback");
  const input=report.querySelector("textarea");
  const note=input.value.trim();
  const status=report.querySelector("[role=status]");
  if(!note){
    status.textContent="Write a note first.";
    input.focus();
    return;
  }
  status.textContent="";
  openFeedbackReview("bug","Ask Caesar feedback · version "+EvercraftGameNight.version+
    "\nAnswer category: "+report.dataset.topic+"\n"+note);
};

function refreshCaesar(){
  const chat=caesarChat;
  if(!chat)return;
  const thread=chat.dialog.querySelector(".caesar-thread");
  if(!chat.turns.length&&!thread.firstElementChild){
    thread.innerHTML=caesarMessageRow('<article class="caesar-answer"><b>Caesar</b><p>Hey, ask me anything about this deck.</p></article>');
  }
  const reset=chat.dialog.querySelector(".caesar-reset");
  reset.hidden=!chat.turns.length;
  const input=chat.dialog.querySelector(".caesar-form textarea");
  input.style.height="auto";
  input.style.height=Math.min(input.scrollHeight,112)+"px";
  chat.dialog.querySelector(".caesar-send").disabled=chat.pending||!input.value.trim();
}

function caesarDeckStep(title,body,evidence=[]){
  return {title,body,evidence};
}

async function caesarGroundedReview(turn,deck,context){
  const query=turn.text;
  const coach=EvercraftGameNight;
  const intent=coach.deckIntent(query,context);
  const checkedRun=Ht(deck)==="current"?ue(deck):null;
  const manualRun=checkedRun?.manual===true&&!checkedRun.incomplete&&!checkedRun.engine?.incomplete?checkedRun:null;
  const rows=Ve(deck.cards,deck);
  const cards=rows.map(row=>row.c);
  const reply=(...advice)=>({advice,swap:null});
  if(intent==="legality"){
    const report=de(deck.cards,deck);
    return report.ok?reply(caesarDeckStep("This deck passes the Commander checks","The saved deck passes EverCraft’s checks for card count, commander, singleton limits, color identity, and currently available card legality.")):
      reply(caesarDeckStep("What to fix before analyzing",report.fix),...(report.issues||[]).slice(0,4).filter(issue=>issue.detail).map(issue=>caesarDeckStep(issue.msg,issue.detail)));
  }
  if(intent==="rules"){
    const rules=await loadRulesIndex().catch(()=>null);
    if(!rules)return reply(caesarDeckStep("Official rules are unavailable","I can’t verify this ruling right now. For a card interaction, send the exact card names and describe what is on the stack."));
    const exact=query.match(/\b(?:[1-9]\d{2})\.\d{1,3}[a-z]{0,2}\b/gi)||[];
    const references=(exact.length?exact:fu(query.toLowerCase())).filter(id=>rules.by[id]).slice(0,3);
    const advice=references.map(id=>caesarDeckStep("CR "+id,uu(id)));
    if(!advice.length)advice.push(caesarDeckStep("Tell me the exact play","Which cards are involved, whose turn is it, and which spell or ability is on the stack? I need those details to check an interaction."));
    return {...reply(...advice),rulesDate:rules.R.effective||rules.R.date};
  }
  if(intent==="combos"){
    const named=coach.namedDeckCards(query,cards);
    const matches=deckInfiniteCombos(deck).filter(combo=>
      !named.length||named.every(card=>combo.cards.some(name=>coach.cardNameMatches(name,card.n))));
    return matches.length?reply(...matches.slice(0,4).map(combo=>{
      const guide=EvercraftComboCheck.guides[combo.id];
      const setup=guide?.setup||combo.prerequisites.join(" ");
      return caesarDeckStep(combo.cards.join(" + "),[combo.detail,setup,...(guide?.steps||[])].filter(Boolean).join("\n\n"));
    }),caesarDeckStep("Combo source","Reviewed Commander Spellbook combinations in EverCraft. An unmatched interaction may need a separate rules check.")):
      reply(caesarDeckStep("No documented match","The reviewed Commander Spellbook snapshot found no matching loop in this saved deck. Share the cards and the steps you expect to repeat, including their starting zones and costs."));
  }
  if(intent==="card"){
    const matches=coach.namedDeckCards(query,cards);
    if(!matches.length)return reply(caesarDeckStep("Which card in your saved deck?","Send the card’s full name and tell me what you want to understand about it."));
    return reply(...matches.slice(0,3).map(card=>{
      const evidence=manualRun?.evidence?.cards?.[card.s];
      const roles=upgradeRoleEvidence(card,evidence?.roles);
      const modes=coach.modesOf(card);
      const count=deck.cards[card.s];
      const body=[deck.cmd.includes(card.s)?"Your commander.":count+" in your saved deck.",
        evidence?.evidence,roles.length?"Detected roles: "+ne(roles)+".":""].filter(Boolean).join(" ");
      return caesarDeckStep(card.n,body,modes.map(mode=>({name:mode.n,type:mode.tl,slug:mode.slug,oracle:mode.ot})));
    }));
  }
  if(intent==="swaps"){
    const prior=context.at(-1);
    const earlier=prior&&coach.deckIntent(prior,context.slice(0,-1))==="swaps"?
      context.slice().reverse().find(message=>coach.deckIntent(message)==="swaps")||"":"";
    const budget=coach.swapBudget(query)??(earlier?coach.swapBudget(earlier):null);
    const lowerMana=/\b(?:lower|less) mana(?: value)?\b/i.test(query);
    if(/\bcheaper\b/i.test(query)&&budget===null&&!lowerMana)return reply(caesarDeckStep("Which cost should come down?","Do you mean lower mana value or a lower purchase price? For price, try “under $5.”"));
    if(!manualRun)return reply(caesarDeckStep("Analyze the saved deck first","A current analysis is needed to compare adds and cuts against your plan, Commander legality, and bracket. Once it completes, ask again or name a card you’re considering."));
    const requested=coach.namedDeckCards(query,cards);
    const named=requested.length?requested:coach.namedDeckCards(earlier,cards);
    const scope=coach.swapRole(query)||coach.swapRole(earlier);
    const picks=upgradeEvidenceRows(deck,manualRun).flatMap(row=>{
      if(!Number.isFinite(row.delta)||row.delta<=0||!Number.isFinite(row.afterBracket)||row.afterBracket>manualRun.bracket)return [];
      if(named.length&&!named.some(card=>coach.cardNameMatches(row.cut,card.n)))return [];
      const inC=upgradeEvidenceCard(row.candidate||{name:row.add});
      const out=cards.find(card=>coach.cardNameMatches(row.cut,card.n));
      if(!inC||!out||scope&&!upgradeRoleEvidence(inC).some(role=>scope.includes(role)))return [];
      if(lowerMana&&!(Number.isFinite(inC.mv)&&Number.isFinite(out.mv)&&inC.mv<out.mv))return [];
      if(budget!==null&&!matchesUpgradeFilters({inC},{goal:"all",budget}))return [];
      return [{...row,inC,out}];
    });
    const unique=coach.distinctSwaps(picks,named.length===1?1:3);
    if(!unique.length)return reply(caesarDeckStep("No checked swap for that request",
      budget===null?"I couldn’t find a positive, bracket-safe match in the current analysis. Try a different role or card.":
        "No checked matches have an estimated purchase price of "+xe(budget)+" or less. Cards with unknown prices are excluded."));
    return reply(...unique.map(row=>{
      const modes=[...coach.modesOf(row.inC).slice(0,1),...coach.modesOf(row.out).slice(0,1)];
      const summary=[row.evidence||row.reason,upgradeSwapTrade(row,manualRun,deck),
        "Estimated score change: +"+row.delta.toFixed(1)+". Assessed bracket: "+row.afterBracket+".",
        recommendationQuote(row.inC)?"Estimated purchase price: "+quoteText(recommendationQuote(row.inC))+".":""].filter(Boolean).join(" ");
      return caesarDeckStep("Add "+row.add+" · Cut "+row.cut,summary,
        modes.map(mode=>({name:mode.n,type:mode.tl,slug:mode.slug,oracle:mode.ot})));
    }),caesarDeckStep("Test one at a time","These are individual alternatives from your current analysis. Recheck the full batch in Upgrades before applying multiple swaps."));
  }
  if(intent==="overview"){
    const lands=kn(rows),stats=ar(rows);
    const advice=[caesarDeckStep("Your mana and early setup",lands.lands+" lands + "+lands.mdfc+" land-face MDFCs = "+lands.eff+" effective lands. Average mana value "+stats.avg.toFixed(2)+". EverCraft detects "+(stats.J.ramp||0)+" ramp sources, "+(stats.J.draw||0)+" draw sources, and "+(stats.J.removal||0)+" removal sources. Check when those cards first become usable in an opening hand.")];
    if(manualRun?.engine?.plan?.label)advice.push(caesarDeckStep("Your analyzed game plan",manualRun.engine.plan.label+". Keep enough independent ways to advance that plan if your commander is priced out or removed."));
    const gaps=coach.roleGaps(manualRun?.engine?.roleCounts,manualRun?.engine?.roleTargets);
    if(gaps.length)advice.push(caesarDeckStep("Roles to review",gaps.map(gap=>gap.label+" · "+gap.count+" detected, "+gap.target+" target").join("\n")+". Prioritize the shortfall that matches how your games are ending."));
    return reply(...advice);
  }
  return reviewGameNightNote(turn,deck,context);
}

function askCaesar(text){
  const chat=caesarChat;
  text=text.trim();
  if(!chat||chat.pending||!text||M.base!=="deck")return;
  const deck=E;
  const input=chat.dialog.querySelector(".caesar-form textarea");
  const thread=chat.dialog.querySelector(".caesar-thread");
  const log=chat.dialog.querySelector(".caesar-log");
  const status=chat.dialog.querySelector(".caesar-status");
  if(!chat.turns.length)thread.replaceChildren();
  const turn={text};
  chat.turns.push(turn);
  chat.pending=true;
  input.value="";
  thread.insertAdjacentHTML("beforeend",caesarMessageRow('<p class="caesar-message"><span class="caesar-sr">You: </span>'+o(text)+'</p>',true));
  const message=thread.lastElementChild;
  status.innerHTML='<span class="caesar-sr">Caesar is typing…</span>'+caesarMessageRow('<span class="caesar-typing" aria-hidden="true"><i></i><i></i><i></i></span>');
  refreshCaesar();
  log.scrollTop=log.scrollHeight;
  const started=performance.now();
  setTimeout(async()=>{
    if(caesarChat!==chat||!chat.pending||chat.turns.at(-1)!==turn)return;
    try{
      const context=chat.turns.slice(-5,-1).map(item=>item.text);
      const markup=/^(?:hi|hello|hey|hiya|yo)(?:\s+caesar)?[.!?\s]*$/i.test(text)
        ? '<p>Hey! What are we working on today? Tell me what happened in a game or ask me about your deck.</p>'
        : caesarAnswerMarkup(await caesarGroundedReview(turn,deck,context));
      const pause=Math.min(2800,1200+markup.length);
      const remaining=pause-(performance.now()-started);
      if(remaining>0)await new Promise(resolve=>setTimeout(resolve,remaining));
      if(caesarChat!==chat||chat.turns.at(-1)!==turn)return;
      const follow=log.scrollHeight-log.scrollTop-log.clientHeight<80;
      const topic=EvercraftGameNight.deckIntent(text,context);
      thread.insertAdjacentHTML("beforeend",caesarMessageRow('<article class="caesar-answer"><b>Caesar</b>'+markup+
        (markup.startsWith("<p>Hey!")?"":caesarFeedbackMarkup(topic))+'</article>'));
      status.innerHTML='<span class="caesar-sr">Caesar replied.</span>';
      if(follow)log.scrollTo({top:log.scrollHeight,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    }catch(error){
      if(caesarChat!==chat||chat.turns.at(-1)!==turn)return;
      chat.turns.pop();
      message.remove();
      if(!input.value.trim())input.value=text;
      status.textContent="Couldn’t finish that reply. Try sending it again.";
    }
    chat.pending=false;
    refreshCaesar();
  },0);
}

document.addEventListener("input",event=>{
  if(event.target.matches(".caesar-form textarea"))refreshCaesar();
});
document.addEventListener("keydown",event=>{
  if(event.key==="Enter"&&!event.shiftKey&&!event.isComposing&&event.target.matches(".caesar-form textarea")){
    event.preventDefault();
    askCaesar(event.target.value);
  }
});
document.addEventListener("submit",event=>{
  if(event.target.id!=="caesar-form")return;
  event.preventDefault();
  askCaesar(event.target.querySelector("textarea").value);
});
function noteReviewMarkup(review,index,replyIndex){
  const sameList=review.inputsKey===analysisInputsKey(E);
  const evidence=items=>items.length?'<ul class="note-review-evidence">'+items.map(item=>
    '<li><button class="link" data-card="'+o(item.slug)+'">'+o(item.name)+'</button><small>'+o(item.type)+'</small></li>').join("")+'</ul>':"";
  return '<h3>Game night review</h3>'+
    (sameList?"":'<p class="credit">Reviewed against an earlier version of this deck.</p>')+
    (review.plan?'<p class="credit">Analyzed plan · '+o(review.plan)+'</p>':"")+
    review.advice.map(item=>'<div class="note-review-step"><h4>'+o(item.title)+'</h4><p>'+o(item.body)+'</p>'+
      evidence(item.evidence)+'</div>').join("")+
    (review.swap?'<div class="note-review-step"><h4>One change to test</h4><p>'+o(review.swap.cut)+' → '+o(review.swap.add)+'</p><p>'+o(review.swap.reason)+'</p>'+
      (sameList?'<button class="btn sm" data-a="ntest" data-i="'+index+'"'+
        (Number.isInteger(replyIndex)?' data-r="'+replyIndex+'"':"")+'>'+m.flask+'Test Next</button>':"")+'</div>':"");
}
function noteReplyMarkup(reply,index,replyIndex){
  return '<section class="note-thread-turn" tabindex="-1"><small class="mut">'+o(Oe(reply.at))+'</small>'+
    '<blockquote class="quote">'+o(reply.text)+'</blockquote>'+noteReviewMarkup(reply.review,index,replyIndex)+'</section>';
}
function od(note,index=E.notes.length-1){
  const recorded=note.review?.version===EvercraftGameNight.version;
  const sameList=recorded&&note.review.inputsKey===analysisInputsKey(E);
  return '<article class="sugg note-review"><small class="mut">'+o(Oe(note.at))+'</small>'+
    '<blockquote class="quote">'+o(note.text)+'</blockquote>'+
    (recorded?noteReviewMarkup(note.review,index):'<p class="credit">This note predates the current review. Review it against your saved deck.</p>')+
    (!sameList?'<button class="btn sm" data-a="nretry" data-i="'+index+'">Review with current deck</button>':"")+
    '<div class="note-thread" id="note-thread-'+index+'">'+(note.replies||[]).map((reply,replyIndex)=>noteReplyMarkup(reply,index,replyIndex)).join("")+'</div>'+
    '<button class="btn sm" data-a="nreplyopen" aria-controls="note-reply-'+index+'" aria-expanded="false">Reply to review</button>'+
    '<div class="note-reply-form" id="note-reply-'+index+'" hidden><textarea class="ptext" rows="2" maxlength="4000" aria-label="Follow-up" placeholder="Add a detail or ask a follow-up"></textarea>'+
    '<button class="btn pri sm" data-a="nreplysend" data-i="'+index+'">Send reply</button></div></article>';
}
function openNoteReply(button){
  const form=document.getElementById(button.getAttribute("aria-controls"));
  form.hidden=!form.hidden;
  button.setAttribute("aria-expanded",String(!form.hidden));
  if(!form.hidden)form.querySelector("textarea").focus();
}
function postNoteReply(index){
  const note=E.notes[index],form=document.getElementById("note-reply-"+index);
  const input=form?.querySelector("textarea"),text=input?.value.trim();
  if(!note||!text){A("Add a follow-up first.",false);return}
  const replies=note.replies||[];
  const draft={at:X(),text};
  try{draft.review=reviewGameNightNote(draft,E,[note.text,...replies.slice(-3).map(reply=>reply.text)])}
  catch(error){A({title:"Couldn’t review the reply",detail:"Your draft is still here.",persistent:true},false);return}
  note.replies=[...replies,draft];
  if(!P()){note.replies=replies;A("Couldn’t save the reply in this browser.",false);return}
  input.value="";
  input.blur();
  form.hidden=true;
  form.previousElementSibling.setAttribute("aria-expanded","false");
  const thread=document.getElementById("note-thread-"+index);
  thread.insertAdjacentHTML("beforeend",noteReplyMarkup(draft,index,replies.length));
  thread.lastElementChild.focus({preventScroll:true});
  thread.lastElementChild.scrollIntoView({block:"nearest"});
}
function noteCheckedSwap(deck,run,topics){
  if(!run||run.manual!==true||run.incomplete||run.engine?.incomplete)return null;
  const coach=EvercraftGameNight;
  const checks=[
    ["commander",coach.protectsTarget,"Test protection against targeted removal. Check what the spell can protect."],
    ["wipe",coach.rebuilds,"Test a way to return a creature after a wipe. Check the card’s timing and graveyard target."],
    ["interaction",coach.answersSpell,"Test an instant that can counter an eligible spell."],
    ["draw",coach.drawSpell,"Test another draw spell if you regularly run out of cards."],
  ].filter(([topic])=>topics.includes(topic));
  if(!checks.length)return null;
  for(const row of upgradeEvidenceRows(deck,run)){
    if(!Number.isFinite(row.delta)||row.delta<=0||!Number.isFinite(row.afterBracket)||row.afterBracket>run.bracket)continue;
    const card=upgradeEvidenceCard(row.candidate||{name:row.add});
    const match=checks.find(([,check])=>coach.modesOf(card).some(check));
    if(match)return {cut:row.cut,add:row.add,reason:match[2],runAt:run.at};
  }
  return null;
}
function reviewGameNightNote(note,deck,context=[]){
  const rows=Ve(deck.cards,deck);
  const cards=[...new Map([...rows.map(row=>row.c),...deck.cmd.map(ee).filter(Boolean)].map(card=>[card.s,card])).values()];
  const run=Ht(deck)==="current"?ue(deck):null;
  const review=EvercraftGameNight.review(note.text,cards,kn(rows),context);
  let swap=null;
  try{swap=noteCheckedSwap(deck,run,review.topics)}catch(error){console.warn("Game night swap check failed",error)}
  return {...review,inputsKey:analysisInputsKey(deck),plan:run?.engine?.plan?.label||"",swap};
}
function Bi(index){
  const deck=E,note=deck.notes[index];
  if(!note)return;
  const oldReview=note.review;
  try{note.review=reviewGameNightNote(note,deck)}
  catch(error){
    A({title:"Couldn’t review the note",detail:"Your note is still here.",persistent:true},false);
    return;
  }
  if(!P()){
    note.review=oldReview;
    A("Couldn’t save the note in this browser.",false);
    return;
  }
  H(true);
}
function testGameNightSwap(index,replyIndex){
  const root=E.notes[index],replies=root?.replies||[];
  const note=Number.isInteger(replyIndex)?replies[replyIndex]:root,review=note?.review,swap=review?.swap;
  if(!swap)return;
  const context=Number.isInteger(replyIndex)?[root.text,...replies.slice(Math.max(0,replyIndex-3),replyIndex).map(reply=>reply.text)]:[];
  const current=reviewGameNightNote(note,E,context).swap;
  if(review.inputsKey!==analysisInputsKey(E)||current?.cut!==swap.cut||current?.add!==swap.add||current.runAt!==swap.runAt){
    A("Review this note again to check the swap against your current deck.",false);
    return;
  }
  fa(swap.cut,swap.add,swap.reason,"note");
  H(true);
}
function cd(){var e=E.tests||[];return e.length?'<section class="sec" id="tests"><h2 class="h3">Test next</h2><ul class="tests">'+e.map(function(t,n){return'<li class="box'+(t.status!=="testing"?" done":"")+'"><div><b>'+o(t.out?t.out+" \u2192 "+t.inn:t.inn)+"</b><p>"+o(t.why)+'</p><small class="mut">'+(t.status==="testing"?"Saved "+Oe(t.at)+" \xB7 not applied":t.status==="helped"?"Tested \xB7 helped":t.status==="nohelp"?"Tested \xB7 didn\u2019t help":"Dismissed")+"</small></div>"+(t.status==="testing"?'<div class="prow"><button class="btn sm" data-a="trec" data-i="'+n+'" data-v="helped">Helped</button><button class="btn sm" data-a="trec" data-i="'+n+'" data-v="nohelp">Didn\u2019t help</button><button class="btn sm" data-a="trec" data-i="'+n+'" data-v="dismissed">Dismiss</button></div>':"")+"</li>"}).join("")+'</ul><p class="credit">Test Next only records the idea. Apply swaps from Upgrades.</p></section>':""}function testNextHas(deck,out,name,printing){
  const samePrint=row=>!printing||!row.printing||
    ["id","set","cn","lang","finish"].every(key=>row.printing[key]===printing[key]);
  return (deck.tests||[]).some(row=>row.status==="testing"&&row.inn===name&&row.out===out&&samePrint(row));
}
function fa(out,name,why,source,deck=E,printing=null){
  const tests=deck.tests||(deck.tests=[]);
  if(testNextHas(deck,out,name,printing)){
    A("Already in Test Next.",false);
    return false;
  }
  tests.push({out,inn:name,why,at:X(),status:"testing",src:source||"",...(printing?{printing}:{})});
  if(!P()){
    tests.pop();
    A("Couldn’t save to Test Next. Please try again.",false);
    return false;
  }
  A("Saved to Test Next on the Overview. Nothing in the deck changed.",false);
  return true;
}function Oi(e,t){var n=b.qty[e.s]||0,r=Sn(e),s=Fe(e),i=n>s,gameChanger=isDeckGameChanger(e,E);return'<div class="gc'+(n===0?" out":"")+'" id="g-'+e.s+'"><button class="open" data-card="'+e.s+'" aria-keyshortcuts="Shift+F10" aria-label="'+o(e.n)+(n>1?", "+n+" copies"+(i?", more than Commander allows":""):"")+(gameChanger?", Game Changer":"")+', open card detail">'+be(e,{thumb:1,deckTile:true})+'<span class="decklist-row-copy"><b>'+o(e.n)+'</b><small>'+
 decklistRowMetadata(e,n)+"</small></span></button>"+(n>1?'<span class="qb n'+(i?" bad":"")+'"'+(i?' title="'+o(e.n)+" has "+n+" copies. Keep "+(s===1?"one":s)+'."':"")+">"+(i?m.warn:"")+n+"\xD7</span>":"")+(r.length?'<span class="flag" title="'+o(r.join(". "))+'">'+(e.legal==="banned"?"Banned":fr(e)?"Not legal":"Off-color")+"</span>":"")+deckNewCardBadge(e.s,n)+(gameChanger?'<span class="gcb" title="Game Changer" aria-hidden="true">GC</span>':"")+'</div>'}
function decklistRowMetadata(card,count){
  const printing=Va(card);
  return [count+"×",printing,hn(card)==="nonfoil"?Ne.nonfoil:""].filter(Boolean).map(o).join(" · ");
}
function decklistQuickButton(label,action,slug,extra=""){
  return '<button type="button" class="btn" data-a="'+action+'" data-s="'+o(slug)+'" '+extra+'>'+o(label)+'</button>';
}
function openDecklistCardActions(button){
  const slug=button?.dataset.card,card=F[slug],count=b.qty[slug]||0;
  if(M.base!=="list"||decklistSelected()||!card||!count||document.querySelector(".sheet,.viewer,.adder"))return false;
  const commander=E.cmd.includes(slug),protectedCard=decklistProtected(slug),canReduce=!protectedCard&&count>1;
  const sheet=le('<div class="pk-head"><div><h3 id="deck-card-actions-title">'+o(card.n)+'</h3><small>'+decklistRowMetadata(card,count)+'</small></div><button type="button" class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div>'+
    '<div class="deck-card-actions-list">'+decklistQuickButton("View card details","deck-card-detail",slug)+
    '<button type="button" class="btn" data-print="'+o(slug)+'">'+m.layers+'Change printing or finish</button>'+
    (!commander?(count<Fe(card)?decklistQuickButton("Add one copy","deck-card-quantity",slug,'data-v="1"'):"")+
      (canReduce?decklistQuickButton("Remove one copy","deck-card-quantity",slug,'data-v="-1"'):"")+
      decklistQuickButton(protectedCard?"Unprotect card":"Protect card","deck-card-protect",slug):"")+
    decklistQuickButton("Save to Test Next","deck-card-test",slug)+
    ($a(card,ge(card))||"")+
    (!protectedCard?decklistQuickButton("Remove from deck","deck-card-remove",slug):"")+'</div>',"picker deck-card-actions");
  sheet.setAttribute("aria-labelledby","deck-card-actions-title");
  return true;
}
I["deck-card-detail"]=function({s}){
  const button=document.getElementById("g-"+s)?.querySelector(".open");
  K(false,false);
  button?.click();
};
I["deck-card-quantity"]=function({s,v}){
  if(M.base!=="list"||!F[s]||!(b.qty[s]>0)||E.cmd.includes(s))return;
  const change=Number(v);
  if(change!==1&&(change!==-1||decklistProtected(s)||b.qty[s]<=1))return;
  if(change===1&&b.qty[s]>=Fe(F[s]))return;
  K(false,false);
  Qs(s,change);
};
I["deck-card-protect"]=function({s}){
  if(M.base!=="list"||!F[s]||!(b.qty[s]>0)||E.cmd.includes(s))return;
  const prior=E.protect,was=decklistProtected(s);
  E.protect=was?(prior||[]).filter(item=>item!==s&&item!==F[s].n):[...(prior||[]),s];
  if(!P()){
    if(prior===undefined)delete E.protect;else E.protect=prior;
    A("Couldn’t save card protection.",false);
    return;
  }
  K(false,false);
  A(was?"Card unprotected.":"Card protected from suggested swaps and bulk removal.",false);
};
I["deck-card-test"]=function({s}){
  const card=F[s];
  if(M.base!=="list"||!card||!(b.qty[s]>0))return;
  const choice=ge(card),printing={id:choice?.id||card.sid||"",set:choice?.set||card.set||"",cn:String(choice?.cn??card.cn??""),lang:choice?.lang||card.lang||"en",finish:hn(card)};
  if(fa("",card.n,"Saved from the Decklist.","decklist",E,printing))K(false,false);
};
I["deck-card-remove"]=function({s}){
  if(M.base==="list"&&!decklistProtected(s))removeDecklistCard(s);
};
let deckCardPress=null,deckCardSuppress=null;
function clearDeckCardPress(){
  clearTimeout(deckCardPress?.timer);
  deckCardPress=null;
}
document.addEventListener("pointerdown",event=>{
  const button=event.target.closest?.("#decklist-results .gc>.open");
  if(!button||!event.isPrimary||event.button!==0){clearDeckCardPress();return}
  deckCardSuppress=null;
  clearDeckCardPress();
  deckCardPress={id:event.pointerId,x:event.clientX,y:event.clientY,timer:setTimeout(()=>{
    clearDeckCardPress();
    if(button.isConnected&&openDecklistCardActions(button))deckCardSuppress=button;
  },480)};
},true);
document.addEventListener("pointermove",event=>{
  if(deckCardPress?.id===event.pointerId&&Math.hypot(event.clientX-deckCardPress.x,event.clientY-deckCardPress.y)>9)
    clearDeckCardPress();
},{capture:true,passive:true});
for(const type of ["pointerup","pointercancel","scroll","visibilitychange"])document.addEventListener(type,clearDeckCardPress,true);
document.addEventListener("click",event=>{
  if(event.detail!==0&&deckCardSuppress?.contains(event.target)){
    deckCardSuppress=null;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
},true);
document.addEventListener("contextmenu",event=>{
  const button=event.target.closest?.("#decklist-results .gc>.open");
  if(!button)return;
  clearDeckCardPress();
  event.preventDefault();
  if(openDecklistCardActions(button))deckCardSuppress=button;
});
document.addEventListener("keydown",event=>{
  const button=event.target.closest?.("#decklist-results .gc>.open");
  if(button&&(event.key==="ContextMenu"||event.shiftKey&&event.key==="F10")&&openDecklistCardActions(button))
    event.preventDefault();
});
const decklistGroups={type:"Card type",role:"Strategic role",mana:"Mana value",color:"Color",none:"Ungrouped"};
const decklistSorts={name:"Card name",mana:"Mana value",price:"Price",recent:"Recently added"};
function decklistGroup(){return Object.hasOwn(decklistGroups,h.prefs.decklistGroup)?h.prefs.decklistGroup:"type"}
function decklistSort(){return Object.hasOwn(decklistSorts,h.prefs.decklistSort)?h.prefs.decklistSort:"name"}
const decklistRoleLabels={ramp:"Ramp",draw:"Draw",removal:"Targeted interaction",wipe:"Board wipes",protection:"Protection",stax:"Disruption",tutor:"Search",token:"Token production",lifegain:"Life gain",recovery:"Recovery evidence",sacrifice:"Sacrifice evidence",finishers:"Win-condition evidence",other:"Other cards",unknown:"Role unverified"};
const decklistRoleIndex=new WeakMap();
function decklistScoredRoles(){
  if(Dt()||Ht(E)!=="current")return null;
  const run=ue(E),names=run?.engine?.roleCardNames;
  if(!names||typeof names!=="object")return null;
  const prior=decklistRoleIndex.get(names);
  if(prior)return prior;
  const index=new Map();
  // Stable display priority only. The analyzer can attribute multiple roles.
  for(const key of Object.keys(decklistRoleLabels))for(const name of Array.isArray(names[key])?names[key]:[]){
    if(typeof name==="string"&&!index.has(name.toLowerCase()))index.set(name.toLowerCase(),key);
  }
  // Supplemental evidence is positive-only, not an engine count or a score
  // attribution. Existing analysis roles and exact-card sacrifice evidence
  // may clarify otherwise ungrouped cards without changing the analyzer.
  for(const [slug,evidence] of Object.entries(run.evidence?.cards||{})){
    const card=F[slug];
    if(!card?.n||index.has(card.n.toLowerCase()))continue;
    const roles=Array.isArray(evidence?.roles)?evidence.roles:[];
    const supplemental=roles.some(role=>["recursion","rebuild"].includes(role))?"recovery":
      (roles.some(role=>["sacrificeOutlet","deathTrigger"].includes(role))||deckCreatureSacrificeOutlet(card))?"sacrifice":
      roles.some(role=>["finisher","altwin"].includes(role))?"finishers":null;
    if(supplemental)index.set(card.n.toLowerCase(),supplemental);
  }
  decklistRoleIndex.set(names,index);
  return index;
}
function decklistItemGroup(card,roles=null){
  if(card.sec==="Commander")return "Commander";
  switch(decklistGroup()){
    case "role":{
      if(bt(card))return "Land";
      return "role-"+(roles?roles.get(card.n.toLowerCase())||"other":"unknown");
    }
    case "mana":return bt(card)?"Land":Number.isFinite(card.mv)?"mv-"+card.mv:"mv-unknown";
    case "color":{
      if(bt(card))return "Land";
      const colors=[...new Set(card.ci||[])];
      return colors.length>1?"multi":colors[0]||"colorless";
    }
    case "none":return "all";
    default:return card.sec;
  }
}
function decklistSectionLabel(section){
  if(section.startsWith("role-"))return decklistRoleLabels[section.slice(5)]||"Role unverified";
  return ({all:"Main deck",multi:"Multicolor",colorless:"Colorless",W:"White",U:"Blue",B:"Black",R:"Red",G:"Green","mv-unknown":"Mana value unverified"})[section]
    ||(section.startsWith("mv-")?"Mana value "+section.slice(3):section);
}
function decklistCards(section){
  if(decklistGroup()==="type"&&decklistSort()==="name")return jt(section).filter(card=>b.qty[card.s]>0);
  const roles=decklistGroup()==="role"?decklistScoredRoles():null;
  const rows=rt.filter(card=>b.qty[card.s]>0&&decklistItemGroup(card,roles)===section);
  const sort=decklistSort();
  const rank=card=>{
    if(sort==="mana")return Number.isFinite(card.mv)?card.mv:Infinity;
    if(sort==="recent")return -(E.newAt?.[card.s]||0);
    if(sort==="price"){
      const quote=resolvePrice(priceSubject(card,ge(card),hn(card)),{refresh:false});
      return quote?.currency==="USD"?-quote.amount:Infinity;
    }
    return 0;
  };
  const ranks=new Map(rows.map(card=>[card.s,rank(card)]));
  return rows.sort((a,b)=>(ranks.get(a.s)-ranks.get(b.s))||a.n.localeCompare(b.n));
}
function decklistLandStats(){return kn(Ve(b.qty))}
function pa(){
  if(decklistGroup()==="type")return fn.filter(section=>decklistCards(section).length||section==="Land"&&decklistLandStats().mdfc);
  const mode=decklistGroup(),roles=mode==="role"?decklistScoredRoles():null;
  const active=[...new Set(rt.filter(card=>b.qty[card.s]>0).map(card=>decklistItemGroup(card,roles)))].filter(section=>section!=="Commander"&&section!=="Land");
  if(mode==="role")active.sort((a,b)=>Object.keys(decklistRoleLabels).indexOf(a.slice(5))-Object.keys(decklistRoleLabels).indexOf(b.slice(5)));
  if(mode==="mana")active.sort((a,b)=>(Number(a.slice(3))||0)-(Number(b.slice(3))||0));
  if(mode==="color")active.sort((a,b)=>["W","U","B","R","G","multi","colorless"].indexOf(a)-["W","U","B","R","G","multi","colorless"].indexOf(b));
  return ["Commander",...active,...(mode==="none"?[]:["Land"])].filter(section=>decklistCards(section).length||section==="Land"&&decklistLandStats().mdfc);
}
function qi(section,staticHeading=false){
  const stats=section==="Land"?decklistLandStats():null;
  const count=stats?stats.lands:Wa(decklistCards(section));
  const title='<h2>'+o(decklistSectionLabel(section))+'</h2><span class="c">'+(stats?.mdfc?'('+count+')':count)+'</span>';
  const summary=stats?.mdfc?'<span class="land-mdfc-summary">'+stats.eff+' including '+(stats.mdfc===1?"MDFC":"MDFCs")+'</span>':"";
  return title+summary+(staticHeading?"":m.down);
}
function decklistCommanderArt(){
  return E?deckCoverSource(E):"";
}
function decklistCommanderImage(deck,source){
  return source?'<img src="'+o(source)+'" alt="" fetchpriority="high" decoding="async"'+
    deckCoverFrameAttributes(deck,source,"decklist")+'>':"";
}
function refreshDecklistCommanderArt(){
  const layer=document.querySelector(".decklist-commander-art");
  if(!layer)return;
  const source=decklistCommanderArt();
  if(layer.querySelector(":scope > img")?.getAttribute("src")===source)return;
  layer.innerHTML=decklistCommanderImage(E,source);
  bindCommanderCoverFraming(layer);
}
function decklistSearchResults(sections=pa(),empty=true){
  const query=b.q.trim().toLowerCase();
  const results=sections.map(section=>{
    const cards=decklistCards(section);
    const matches=query?cards.filter(card=>card.n.toLowerCase().includes(query)):cards;
    const staticLand=!query&&!matches.length&&section==="Land"&&decklistLandStats().mdfc>0;
    if(!matches.length&&!staticLand)return "";
    const closed=!staticLand&&b.closed[section]&&!query;
    const heading=staticLand?'<div class="dsec-h static">'+qi(section,true)+'</div>':
      '<button class="dsec-h" data-sec="'+section+'" aria-expanded="'+!closed+'">'+qi(section)+'</button>';
    return '<section class="dsec'+(closed?" closed":"")+'" id="sec-'+section+'">'+
      '<div class="dsec-hr">'+heading+'</div>'+
      '<div class="grid">'+matches.map(card=>Oi(card,section)).join("")+'</div></section>';
  }).join("");
  return results||(empty&&query?'<p class="empty">No card in this deck matches “'+o(b.q)+'”.</p>':"");
}
function updateDecklistSearch(input){
  const results=document.getElementById("decklist-results");
  if(!results||b.q===input.value)return;
  b.q=input.value;
  results.innerHTML=decklistSearchResults();
  Xn(results);
  Qa(results);
  refreshDecklistSelection();
  refreshDeckNewCardBadges();
  ha();
}
function decklistJumpButtons(n){return n.map(function(i){return'<button data-jump="'+i+'">'+o(decklistSectionLabel(i))+' <span class="n" data-cnt="'+i+'">'+Wa(decklistCards(i))+"</span></button>"}).join("")+'<button data-jump="Tokens">Tokens <span class="n" data-cnt="Tokens">'+on().length+'</span></button>'}
let decklistSelection=null;
function decklistSelected(){
  return decklistSelection?.deck===b.id?decklistSelection.cards:null;
}
function decklistProtected(slug){
  const card=F[slug],protectedCards=E?.protect||[];
  return !card||E.cmd.includes(slug)||protectedCards.includes(slug)||protectedCards.includes(card.n);
}
function refreshDecklistSelection(){
  const main=document.getElementById("listmain"),selection=decklistSelected();
  if(!main)return;
  main.classList.toggle("selecting-cards",!!selection);
  for(const button of main.querySelectorAll("#decklist-results .gc>.open")){
    const selected=!!selection?.has(button.dataset.card);
    button.parentElement.classList.toggle("decklist-selected",selected);
    if(selection)button.setAttribute("aria-pressed",String(selected));
    else button.removeAttribute("aria-pressed");
  }
  const mode=main.querySelector("[data-a=decklist-select]");
  if(mode){
    mode.textContent=selection?"Done selecting":"Select";
    mode.setAttribute("aria-pressed",String(!!selection));
  }
  const bar=main.querySelector("#decklist-selection");
  if(bar){
    bar.hidden=!selection;
    bar.querySelector("span").textContent=(selection?.size||0)+" selected";
    bar.querySelector("button").disabled=![...(selection||[])].some(slug=>!decklistProtected(slug));
  }
}
I["decklist-select"]=function(){
  if(M.base!=="list")return;
  decklistSelection=decklistSelected()?null:{deck:b.id,cards:new Set()};
  refreshDecklistSelection();
};
document.addEventListener("click",event=>{
  const button=event.target.closest?.("#decklist-results .gc>.open"),selection=decklistSelected();
  if(!button||!selection||M.base!=="list")return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const slug=button.dataset.card;
  if(selection.has(slug))selection.delete(slug);
  else selection.add(slug);
  refreshDecklistSelection();
},true);
I["decklist-batch-confirm"]=function(){
  const selection=decklistSelected();
  if(!selection||M.base!=="list")return;
  const count=[...selection].filter(slug=>b.qty[slug]>0&&!decklistProtected(slug)).length;
  if(!count)return;
  le('<div class="pk-head"><h3>Remove '+count+' selected '+(count===1?"card":"cards")+'?</h3></div>'+
    '<p class="credit">Commanders and protected cards stay in the deck. This edits your draft. You can undo it or save it.</p>'+
    '<div class="deck-card-actions-list"><button type="button" class="btn" data-a="closesheet">Cancel</button>'+
    '<button type="button" class="btn pri danger" data-a="decklist-batch-remove">Remove selected</button></div>',"picker");
};
I["decklist-batch-remove"]=function(){
  const selection=decklistSelected();
  if(!selection||M.base!=="list")return;
  const rows=[...selection].filter(slug=>b.qty[slug]>0&&!decklistProtected(slug))
    .map(slug=>({slug,count:b.qty[slug],printing:deckSaveValue(b.pr,slug)}));
  if(!rows.length)return;
  b.hist.push({t:"decklist-batch",rows});
  for(const {slug} of rows){b.qty[slug]=0;delete b.pr[slug]}
  const anchor=bi();
  decklistSelection=null;
  K(false,false);
  H(true);
  const tile=anchor&&document.getElementById(anchor.id);
  if(tile)Vn(tile.getBoundingClientRect().top-anchor.top);
  document.getElementById("ubundo")?.focus({preventScroll:true});
  ua();
};
function decklistLayout(){
  return h.prefs.decklistLayout==="list"?"list":"grid";
}
function decklistLayoutControls(){
  return '<div class="decklist-layout-bar" role="group" aria-label="Decklist layout">'+
    ["grid","list"].map(layout=>'<button type="button" class="btn sm" data-a="decklist-layout" data-v="'+layout+'" aria-pressed="'+(decklistLayout()===layout)+'">'+
      (layout==="grid"?m.grid:m.list||"")+(layout==="grid"?"Grid":"List")+"</button>").join("")+'<button type="button" class="btn sm" data-a="decklist-organize">Organize</button><button type="button" class="btn sm" aria-pressed="false" data-a="decklist-select">Select</button></div>'+
    '<div class="decklist-selection-bar" id="decklist-selection" hidden><span role="status">0 selected</span><button type="button" class="btn sm" data-a="decklist-batch-confirm" disabled>Remove</button></div>';
}
I["decklist-layout"]=function({v},button){
  if(M.base!=="list"||!["grid","list"].includes(v)||decklistLayout()===v)return;
  const main=document.getElementById("listmain"),anchor=bi();
  if(!main)return;
  const previous=h.prefs.decklistLayout;
  h.prefs.decklistLayout=v;
  if(!P()){
    if(previous===undefined)delete h.prefs.decklistLayout;else h.prefs.decklistLayout=previous;
    A("Couldn’t save the view preference.",false);
    return;
  }
  main.dataset.decklistLayout=v;
  for(const option of button.parentElement.querySelectorAll("[data-v]"))
    option.setAttribute("aria-pressed",String(option.dataset.v===v));
  const tile=anchor&&document.getElementById(anchor.id);
  if(tile)main.scrollTop+=tile.getBoundingClientRect().top-anchor.top;
};
function decklistOrganizeOptions(values,selected,action){
  return Object.entries(values).map(([key,label])=>'<button type="button" class="btn" data-a="'+action+'" data-v="'+key+
    '" aria-pressed="'+(key===selected)+'">'+o(label)+'</button>').join("");
}
I["decklist-organize"]=function(){
  le('<div class="pk-head"><h3>Organize cards</h3><button type="button" class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div>'+
    '<div class="deck-card-actions-list"><h4>Group by</h4>'+decklistOrganizeOptions(decklistGroups,decklistGroup(),"decklist-set-group")+
    '<h4>Sort by</h4>'+decklistOrganizeOptions(decklistSorts,decklistSort(),"decklist-set-sort")+
    '<p class="credit">Color uses Commander color identity. Role grouping uses your current saved analysis and lists each card once. Evidence groups are examples, not scored role totals. Price sorts available USD amounts high to low; amounts may be estimates.</p>'+
    '<button type="button" class="btn" data-a="decklist-expand-all">Expand all</button><button type="button" class="btn" data-a="decklist-collapse-all">Collapse all</button></div>',"picker deck-card-actions");
};
function changeDecklistOrganization(key,value,options){
  if(M.base!=="list"||!Object.hasOwn(options,value))return;
  const old=h.prefs[key];
  h.prefs[key]=value;
  if(!P()){
    if(old===undefined)delete h.prefs[key];else h.prefs[key]=old;
    A("Couldn’t save the organization preference.",false);
    return;
  }
  const anchor=bi();
  K(false,false);
  H(true);
  const tile=anchor&&document.getElementById(anchor.id);
  if(tile)Vn(tile.getBoundingClientRect().top-anchor.top);
  document.querySelector('#listmain [data-a="decklist-organize"]')?.focus({preventScroll:true});
}
I["decklist-set-group"]=({v})=>changeDecklistOrganization("decklistGroup",v,decklistGroups);
I["decklist-set-sort"]=({v})=>changeDecklistOrganization("decklistSort",v,decklistSorts);
function toggleAllDecklistSections(close){
  K(false,false);
  const sections=document.querySelectorAll("#decklist-results .dsec");
  for(const section of sections){
    const button=section.querySelector("button.dsec-h");
    if(!button)continue;
    section.classList.toggle("closed",close&&!b.q.trim());
    b.closed[button.dataset.sec]=close;
    button.setAttribute("aria-expanded",String(!close||!!b.q.trim()));
  }
  document.querySelector('#listmain [data-a="decklist-organize"]')?.focus({preventScroll:true});
}
I["decklist-expand-all"]=()=>toggleAllDecklistSections(false);
I["decklist-collapse-all"]=()=>toggleAllDecklistSections(true);
function ud(){var n=pa(),r=ke(),s=de(b.qty),art=decklistCommanderArt();return'<main class="screen" id="listmain" data-decklist-layout="'+decklistLayout()+'"><div class="list-chrome" id="listchrome"><div class="decklist-commander-art" aria-hidden="true">'+decklistCommanderImage(E,art)+'</div>'+ae({back:"#/deck/"+b.id,backLabel:"Overview",title:"Decklist"})+'<div class="tools"><div class="decklist-summary">'+decklistRenameTitle(E)+'<dl id="decklist-stats" class="decklist-stats">'+Pi()+'</dl></div><div class="trow">'+deckSearch("q","Find a card in this deck","Find a card",b.q)+'<button class="btn deck-scan-trigger" type="button" data-a="scan-deck" aria-label="Scan cards" title="Scan cards">'+m.cam+'</button><button class="btn sm pri addbtn" data-a="adder">'+m.plus+'Add Cards</button></div>'+decklistLayoutControls()+'<div class="jump" id="jump" role="navigation" aria-label="Jump to section">'+decklistJumpButtons(n)+'</div></div></div>'+(r!==100||!s.ok?'<div class="vstrip" id="vstrip">'+ji()+"</div>":"")+'<div id="decklist-results" style="display:contents">'+decklistSearchResults(n)+'</div>'+Ho()+(r<20?'<div class="emptydeck"><p>'+(r===1?"Just the commander so far.":r+" cards so far.")+" Tap <b>+ Add Cards</b> and keep typing names; search stays open.</p></div>":"")+se+'</main><button class="decklist-return" id="decklist-return" type="button" aria-label="Back to deck controls" hidden>'+D+'<path d="m6 15 6-6 6 6"/></svg></button>'}function ji(){var e=de(b.qty),t=ke();return'<b class="n">'+t+' / 100</b><span id="vfix">'+(e.ok?"Ready to save and analyze":e.issues.length===1&&e.issues[0].code!=="singleton"?o(e.fix):'<span class="vis">'+e.issues.map(function(n){return n.code==="singleton"&&n.s?'<button class="vdup" data-a="dupopen" data-s="'+o(n.s)+'">'+m.warn+"<span>"+o(n.msg)+"</span>"+m.next+"</button>":'<span class="vi">'+o(n.msg)+"</span>"}).join("")+"</span>")+"</span>"+(tt?'<button class="btn sm" data-a="tfill" data-n="99">Test: fill to 99</button><button class="btn sm" data-a="tfill" data-n="100">Test: fill to 100</button>':"")}var decklistUSD=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
function Pi(){
  var count=ke();
  var lands=kn(Ve(b.qty));
  const summary=deckMarketSummary(E),notes=deckMarketNotes(summary);
  return '<div><dt>Cards</dt><dd><span id="subtotal" class="'+(count!==100?"neg":"")+'">'+count+'</span><small> / 100</small></dd></div>'+
    '<div><dt>Effective lands</dt><dd>'+lands.eff+'</dd>'+
      (lands.mdfc?'<dd class="decklist-stat-note">'+lands.lands+' lands + '+lands.mdfc+' MDFC'+(lands.mdfc===1?"":"s")+'</dd>':"")+'</div>'+
    '<div><dt>Est. deck value</dt><dd>'+o(deckMarketAmount(summary))+'</dd>'+
      (notes.length?'<dd class="decklist-stat-note decklist-price-notes">'+notes.map(line=>'<span>'+o(line)+'</span>').join("")+'</dd>':"")+'</div>';
}
function syncDecklistLandHeading(results){
  const land=results.querySelector("#sec-Land");
  const landCards=decklistCards("Land").length,hasModalLand=decklistLandStats().mdfc>0;
  if(!landCards&&!hasModalLand){land?.remove();return}
  if(land){
    const heading=land.querySelector(".dsec-h");
    heading.innerHTML=qi("Land",heading.tagName!=="BUTTON");
  }else if(!landCards&&!b.q.trim()){
    results.insertAdjacentHTML("beforeend",decklistSearchResults(["Land"],false));
  }
}
// Patch only the affected card/section so nearby art and scroll stay mounted.
function updateDecklistMembership(slug,scroll=re()){
  const main=document.getElementById("listmain"),results=document.getElementById("decklist-results"),card=F[slug];
  if(!main||!results||!card||M.base!=="list")return;
  if(decklistGroup()==="role"){Pr(slug,true);return}
  const section=decklistItemGroup(card),beforeScroll=main.scrollTop;
  const id="sec-"+section,tileID="g-"+slug;
  const bounds=main.getBoundingClientRect(),top=bounds.top+decklistHeaderInset();
  const previousTile=document.getElementById(tileID);
  const changedAbove=previousTile&&previousTile.getBoundingClientRect().bottom<=top;
  const anchor=[...results.querySelectorAll(".gc")].find(tile=>{
    if(tile.id===tileID||!tile.offsetParent)return false;
    const r=tile.getBoundingClientRect();
    return r.bottom>top&&r.top<bounds.bottom;
  });
  const anchorTop=anchor?.getBoundingClientRect().top;
  const template=document.createElement("template");
  template.innerHTML=decklistSearchResults([section],false);
  const next=template.content.firstElementChild,old=document.getElementById(id);
  if(!next)old?.remove();
  else if(!old){
    const ordered=pa(),position=ordered.indexOf(section);
    const after=[...results.children].find(node=>ordered.indexOf(node.id.slice(4))>position);
    results.querySelector(".empty")?.remove();
    results.insertBefore(next,after||null);
    Qa(next);
  }else{
    const oldHeading=old.querySelector(".dsec-h"),heading=next.querySelector(".dsec-h");
    old.classList.toggle("closed",next.classList.contains("closed"));
    if(oldHeading.tagName!==heading.tagName)oldHeading.replaceWith(heading);
    else oldHeading.innerHTML=heading.innerHTML;
    const grid=old.querySelector(".grid");
    const nextTiles=[...next.querySelector(".grid").children];
    const index=nextTiles.findIndex(tile=>tile.id===tileID);
    if(index<0)previousTile?.remove();
    else if(!previousTile){
      const after=nextTiles.slice(index+1).map(tile=>document.getElementById(tile.id)).find(Boolean);
      grid.insertBefore(nextTiles[index],after||null);
      Qa(nextTiles[index]);
    }
  }
  if(section!=="Land"&&decklistGroup()!=="none")syncDecklistLandHeading(results);
  if(!results.children.length&&b.q.trim())results.innerHTML=decklistSearchResults([]);
  const jump=document.getElementById("jump");
  const sections=pa();
  if(jump){
    const current=[...jump.querySelectorAll("button[data-jump]")].map(button=>button.dataset.jump);
    if(!deckSaveEqual(current,[...sections,"Tokens"])){
      const left=jump.scrollLeft;
      jump.innerHTML=decklistJumpButtons(sections);
      jump.scrollLeft=left;
      qn.active=null;
    }else for(const label of jump.querySelectorAll("[data-cnt]"))label.textContent=label.dataset.cnt==="Tokens"?on().length:Wa(decklistCards(label.dataset.cnt));
  }
  const stats=document.getElementById("decklist-stats");
  if(stats)stats.innerHTML=Pi();
  const strip=document.getElementById("vstrip"),valid=ke()===100&&de(b.qty).ok;
  if(valid)strip?.remove();
  else if(strip)strip.innerHTML=ji();
  else document.getElementById("listchrome").insertAdjacentHTML("afterend",'<div class="vstrip" id="vstrip">'+ji()+'</div>');
  const tokenSection=document.getElementById("sec-Tokens");
  if(tokenSection&&Number(tokenSection.querySelector(".c")?.textContent)!==on().length)zn();
  const emptyPrompt=main.querySelector(".emptydeck");
  const count=ke();
  if(count>=20)emptyPrompt?.remove();
  else if(emptyPrompt&&!emptyPrompt.contains(document.activeElement)){
    emptyPrompt.querySelector("p").firstChild.textContent=count===1?"Just the commander so far. ":count+" cards so far. ";
  }else if(!emptyPrompt){
    document.getElementById("sec-Tokens")?.insertAdjacentHTML("afterend",'<div class="emptydeck"><p>'+(count===1?"Just the commander so far.":count+" cards so far.")+' Tap <b>+ Add Cards</b> and keep typing names; search stays open.</p></div>');
  }
  Tn();
  const nowTile=document.getElementById(tileID);
  const restoredAbove=!previousTile&&nowTile&&nowTile.getBoundingClientRect().bottom<=top;
  const adjust=anchor?.isConnected&&(changedAbove||restoredAbove||Boolean(strip)===valid);
  const offset=adjust?anchor.getBoundingClientRect().top-anchorTop+main.scrollTop-beforeScroll:0;
  main.scrollTop=scroll+offset;
  refreshDeckNewCardBadges();
  ha();
}
let decklistRemovalClosing=false;
function removeDecklistCard(slug){
  if(decklistRemovalClosing||M.base!=="list"||!E||E.id!==b.id||!F[slug]||E.cmd.includes(slug)||!(b.qty[slug]>0))return;
  const viewer=document.querySelector(".viewer");
  if(viewer&&L.list[L.i]?.s!==slug)return;
  const scroll=viewer?(b.scroll.list??re()):re();
  // The saved printing is untouched. Retain a pending printing in Undo too.
  b.hist.push({t:"remove",s:slug,prev:b.qty[slug],pr:deckSaveValue(b.pr,slug)});
  delete b.pr[slug];
  b.qty[slug]=0;
  if(floatingNotice&&!floatingNotice.spec.persistent)closeFloatingNotice({restore:false});
  if(viewer){
    const fromApp=L.fromApp;
    L.fromApp=false;
    Rd({keepPosition:true});
    if(fromApp){
      decklistRemovalClosing=true;
      history.back();
    }else{
      history.replaceState(history.state,"",location.pathname+location.search+"#/list/"+encodeURIComponent(b.id));
      Gn();
    }
  }else K(false,false);
  updateDecklistMembership(slug,scroll);
  document.getElementById("ubundo")?.focus({preventScroll:true});
  ua();
}
function Pr(e,t){if(!t&&F[e]&&!b.qty[e]){updateDecklistMembership(e);return}if(t){var n=bi();if(H(!0),n){var a=document.getElementById(n.id);if(a){var r=a.getBoundingClientRect().top-n.top;Math.abs(r)>.5&&Vn(r)}}return}var s=document.getElementById("g-"+e);if(s){var i=F[e],l=s.closest(".dsec").id.slice(4),c=document.createElement("div");c.innerHTML=Oi(i,l),s.replaceWith(c.firstChild)}else{Pr(e,!0);return}pa().forEach(function(p){var y=document.querySelector("#sec-"+p+" .dsec-h");y&&(y.innerHTML=qi(p,y.tagName!=="BUTTON"));var v=document.querySelector('[data-cnt="'+p+'"]');v&&(v.textContent=Wa(decklistCards(p)))});var d=document.getElementById("decklist-stats");d&&(d.innerHTML=Pi());var f=document.getElementById("vstrip");f&&(f.innerHTML=ji()),Tn()}function On(e,t){if(typeof Go=="function"&&setTimeout(Go,0),M.base==="list"&&!t){var n=document.getElementById("g-"+e);Pr(e,!n)}else M.base==="list"?Pr(e,!0):document.querySelector(".viewer")?Tn():H(!0);Xt(),ua()}function Ri(e){var t=document.getElementById("sec-"+e);if(t){var n=t.querySelector(".dsec-h"),a=n.getBoundingClientRect().top,r=document.getElementById("listmain");r&&(r.style.minHeight=Math.max(r.offsetHeight,parseFloat(r.style.minHeight)||0)+"px");var s=!t.classList.contains("closed");t.classList.toggle("closed",s),b.closed[e]=s,n.setAttribute("aria-expanded",!s);var i=n.getBoundingClientRect().top-a;Math.abs(i)>.5&&Vn(i)}}var qn={lock:0,active:null};function rf(){var e=document.querySelector(".tools");return e?e.getBoundingClientRect().bottom:0}function Ni(e){if(qn.active!==e){qn.active=e;var t=document.getElementById("jump");t&&[].forEach.call(t.children,function(n){var a=n.dataset.jump===e;if(n.classList.toggle("on",a),n.setAttribute("aria-current",a?"true":"false"),a){var r=n.offsetLeft,s=r+n.offsetWidth;r<t.scrollLeft+8?t.scrollTo({left:Math.max(0,r-12),behavior:"smooth"}):s>t.scrollLeft+t.clientWidth-8&&t.scrollTo({left:s-t.clientWidth+12,behavior:"smooth"})}})}}function decklistHeaderInset(){
  return matchMedia("(max-width:700px)").matches?0:document.getElementById("listchrome")?.offsetHeight||0;
}
function decklistScrollBehavior(){
  return matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth";
}
function Kt(){
  refreshDecklistSelection();
  var main=document.getElementById("listmain"),header=document.getElementById("listchrome");
  var button=document.getElementById("decklist-return");
  if(!main||!header||!button)return;
  function sync(){
    button.hidden=main.scrollTop<header.offsetHeight;
  }
  main.addEventListener("scroll",sync,{passive:true});
  button.addEventListener("click",function(){
    header.querySelector(".bar a")?.focus({preventScroll:true});
    ve(0,{behavior:decklistScrollBehavior()});
  });
  sync();
}
function pd(section){
  var target=document.getElementById("sec-"+section),main=document.getElementById("listmain");
  if(!target||!main)return;
  Ni(section);
  qn.lock=performance.now()+900;
  if(b.closed[section])Ri(section);
  var top=target.getBoundingClientRect().top-main.getBoundingClientRect().top+main.scrollTop;
  ve(top-decklistHeaderInset()-4,{behavior:decklistScrollBehavior()});
}
function ha(){
  if(M.base!=="list"||performance.now()<qn.lock)return;
  const main=document.getElementById("listmain");
  const sections=document.getElementById("decklist-results")?.children;
  if(!main||!sections)return;
  const inset=main.getBoundingClientRect().top+decklistHeaderInset()+8;
  for(let index=sections.length-1;index>=0;index--){
    const section=sections[index];
    if(section.id.startsWith("sec-")&&section.getBoundingClientRect().top<=inset){
      Ni(section.id.slice(4));
      return;
    }
  }
  const first=document.querySelector("#jump [data-jump]:not([data-jump='Tokens'])");
  if(first)Ni(first.dataset.jump);
}
var Nr=0;window.addEventListener("scroll",function(){Nr||(Nr=requestAnimationFrame(function(){Nr=0,ha()}))},{passive:!0});function Hi(e){var t=E.cmd.map(function(l){return F[l]}),n=Ft(t),a={W:"plains",U:"island",B:"swamp",R:"mountain",G:"forest"}[n[0]]||"wastes",r={plains:"Plains",island:"Island",swamp:"Swamp",mountain:"Mountain",forest:"Forest",wastes:"Wastes"},s=ee(a)||{s:a,n:r[a],tl:"Basic Land \u2014 "+r[a],mc:"",mv:0,usd:.25,set:"FDN",cn:"",ci:[],legal:"legal",ot:"",faces:[{n:r[a],tl:"Basic Land \u2014 "+r[a],mc:"",ot:""}],produced:n.length?[n[0]]:["C"],remote:null,layout:"normal",kw:[]};if(!s.remote&&a!=="plains"){A("Test helper needs a basic for this color; fetching from Scryfall\u2026",!1),Ee("https://api.scryfall.com/cards/named?exact="+r[a]).then(function(l){var c=Wt(l);te[c.s]=c,qt(c),Hi(e)});return}var i=e-ke();if(i<=0){A("Already at "+ke()+".",!1);return}Ga(s),b.hist.push({t:"q",s:s.s,prev:b.qty[s.s]||0}),b.qty[s.s]=(b.qty[s.s]||0)+i,b.base[s.s]===void 0&&(b.base[s.s]=0),A("Test helper: pasted "+i+" "+r[a]+" \xB7 "+Ut(ke()),!0),On(s.s,!0)}function analysisCardLink(card,label,context,count=1,art=false){
  const image=art&&card?.tl?'<span class="analysis-card-thumb" aria-hidden="true">'+be(card,{saved:true,thumb:true,decorative:true})+'</span>':"";
  return card?.tl?'<button type="button" class="analysis-card-link" data-card="'+o(card.s)+'" data-ctx="'+o(context)+'">'+image+'<span>'+o(label)+'</span>'+
    (count>1?'<small>×'+count+'</small>':"")+'</button>':'<span class="analysis-card-label">'+o(label)+'</span>';
}
function md(report){
  const reasons=report.bracketReasons||[];
  const source=gameChangerSourceNote(ue());
  const evidence=reasons.length?reasons.map(reason=>'<li><h3>'+o(reason.label)+'</h3><p>'+o(reason.detail)+'</p>'+
    (reason.cards?.length?'<div class="analysis-card-list">'+reason.cards.map(name=>analysisCardLink(Cn(name),name,"an",1,true)).join("")+'</div>':"")+'</li>').join(""):
    (report.bwhy||[]).map(reason=>'<li><p>'+o(reason)+'</p></li>').join("");
  return '<section class="sec" id="bracket"><h2 class="h3" tabindex="-1">Why Bracket '+report.bracket+'?</h2>'+
    '<div class="analysis-group analysis-bracket-panel"><p class="analysis-section-note">Bracket is a separate estimate for finding a suitable pod. It does not come from your EverCraft Score or predict wins.</p><ul class="analysis-reasons">'+evidence+'</ul>'+
    '<div class="analysis-source">'+(source?'<small>'+o(source)+'</small>':"")+
    '<a class="link" href="#/guide/brackets">Commander Brackets Guide</a></div></div></section>'+
    analysisComboChecks(report.comboFlags||[],report.comboCheckComplete,E);
}
function analysisPlanSignals(report){
  const signals=report?.features||[];
  if(!signals.length)return "";
  return '<details class="analysis-disclosure analysis-plan-signals"><summary><span>How the game plan was detected</span></summary>'+
    '<ul>'+signals.map(signal=>'<li><span>'+o(signal.label)+'</span>'+
    (signal.weight!=null?'<b class="n">'+o(signal.weight)+'</b>':"")+'</li>').join("")+'</ul></details>';
}
function hd(e){var t=typeof Cn=="function"?Cn(e):null;return'<figure class="combo-th"><button type="button" data-card="'+(t&&t.s?o(t.s):o(nt(e)))+'" data-ctx="an" aria-label="Open '+o(e)+'">'+be(t||{s:nt(e),n:e},{eager:!0,pri:!0})+"</button><figcaption>"+o(e)+"</figcaption></figure>"}var vd={"ancient gold dragon+dragon tempest":"Each Faerie Dragon token entering makes Dragon Tempest deal damage equal to your Dragon count \u2014 up to 20 tokens from one hit.","kaalia of the vast+master of cruelties":"Sets that opponent to 1 life; Kaalia\u2019s combat damage finishes them if she isn\u2019t blocked."};function gd(e){var t=(e.cards||[]).map(function(n){return String(n).toLowerCase()}).slice().sort().join("+");return vd[t]||e.detail||""}function analysisComboChecks(flags,complete,deck){
  const matches=EvercraftComboCheck.matchComboVariants(comboDeckEntries(deck,deck.cards));
  const reviewed=matches.length?'<ul class="analysis-reasons">'+matches.map(variant=>'<li><a class="link" ' + externalHref(variant.source) + ' target="_blank" rel="noopener noreferrer">'+
    o(variant.cards.join(" + "))+'</a><p>'+o(variant.prerequisites.join(" ")||"See the source for setup and zone requirements.")+'</p></li>').join("")+"</ul>":
    '<p>No reviewed setups matched this deck.</p>';
  const active=flags.map(flag=>'<div class="combo-flag box"><p class="combo-k">Two-card win</p><div class="combo-row">'+
    (flag.cards||[]).map((card,index)=>(index?'<span class="combo-plus" aria-hidden="true">+</span>':"")+hd(card)).join("")+
    '</div><p class="combo-detail">'+o(gd(flag))+'</p></div>').join("");
  const status=flags.length?flags.length+(flags.length===1?" potential combo flagged":" potential combos flagged"):
    matches.length?"Known setups to review":"No combo flags found";
  return '<section class="sec" id="combos"><h2 class="h3" tabindex="-1">Combo checks</h2><div class="analysis-group">'+
    '<div class="analysis-combo-summary"><span class="analysis-combo-indicator" aria-hidden="true">'+m.grid+'</span><div><h3>'+status+'</h3>'+
    (complete?"":'<p>Coverage is partial. No match is not proof that the deck has no infinite combos.</p>')+'</div></div>'+active+
    '<details class="analysis-disclosure analysis-combo-details"><summary><span>Reviewed combo setups</span><span class="analysis-count">'+matches.length+' matched</span></summary>'+
    reviewed+'<p class="credit">Partial coverage: '+EvercraftComboCheck.snapshot.variants.length+
    ' Commander Spellbook variants. Check the required zones and board conditions before attempting a setup.</p></details></div></section>';
}

const analysisRoleGroups=[
  ["Resources",["ramp","draw","tutor"]],
  ["Interaction and recovery",["removal","wipe","wipe1","counter","protection","recursion","rebuild","stax"]],
  ["Game plan and finishers",["token","doubler","anthem","finisher","drain","lifegain","payoff","altwin","extra","mld"]]
];
const analysisRoleLabels={sacrificeOutlet:"Sacrifice outlets",deathTrigger:"Death-trigger payoffs",tutor:"Card search (tutor)",wipe:"Board wipes",wipe1:"One-sided wipes",recursion:"Graveyard recovery",rebuild:"Rebuild at instant speed",anthem:"Team boosts (anthem)"};
const analysisEvidenceViews=new WeakMap();
function analysisEvidenceView(run,deck){
  const cached=analysisEvidenceViews.get(run);
  if(cached?.deck===deck)return cached;
  const roles={};
  const rows=Ve(run.list,deck);
  rows.forEach(row=>{
    const detected=run.evidence?.cards?.[row.c.s]?.roles??deckCardEvidence(row.c,deck).roles;
    detected.forEach(role=>{if(_e[role])(roles[role]||=[]).push(row)});
  });
  const engineRoles=run.engine?.roleCardNames;
  const counts=run.engine?.roleCounts||{};
  const byName=new Map(rows.map(row=>[row.c.n.toLowerCase(),row]));
  const savedEngineRoles={};
  if(engineRoles)for(const [role,names] of Object.entries(engineRoles)){
    if(!Object.hasOwn(counts,role)||!Array.isArray(names))continue;
    savedEngineRoles[role]=[...new Set(names)].map(name=>byName.get(String(name).toLowerCase())).filter(Boolean);
    roles[role]=savedEngineRoles[role];
  }
  const view={deck,roles,rows,counts,savedEngineRoles};
  analysisEvidenceViews.set(run,view);
  return view;
}
function analysisEvidenceCards(rows,context){
  if(!rows?.length)return "";
  const list='<div class="analysis-card-list analysis-art-list">'+
    rows.map(({c,q})=>analysisCardLink(c,c.n,context,q,true)).join("")+'</div>';
  return context==="synergy"?list:'<template class="analysis-lazy-evidence">'+list+'</template>';
}
document.addEventListener("toggle",event=>{
  const details=event.target;
  if(!details.open||!details.closest?.(".analysis-screen"))return;
  for(const template of details.querySelectorAll("template.analysis-lazy-evidence")){
    if(template.closest("details")!==details)continue;
    const content=template.content.firstElementChild;
    template.replaceWith(template.content);
    if(content)Qa(content);
  }
},true);
function analysisRowsFor(roles,keys){
  const rows=new Map();
  for(const key of keys)for(const row of roles[key]||[])rows.set(row.c.s,row);
  return [...rows.values()];
}
function deckSynergyEvidence(run,deck){
  const view=analysisEvidenceView(run,deck);
  const {roles,rows}=view;
  const synergyRoles={...roles,sacrificeOutlet:[],deathTrigger:[]};
  for(const row of rows){
    const rules=[row.c.ot,...(row.c.faces||[]).map(face=>face.ot)].filter(Boolean).join("\n");
    if(/\bSacrifice (?:another|a) (?:nontoken )?creature:/i.test(rules))synergyRoles.sacrificeOutlet.push(row);
    if(/\bwhenever (?:another |a |one or more )?(?:nontoken )?creatures?(?: you control)? (?:dies|die)\b/i.test(rules))synergyRoles.deathTrigger.push(row);
  }
  const pairings=[
    ["Turn sacrifices into value","sacrificeOutlet","deathTrigger","Sacrificing a creature can trigger payoffs when it dies. Check which creatures each payoff counts."],
    ["Get more tokens","token","doubler","When the doubler’s wording covers the token being made, a single effect can put more bodies on the board."],
    ["Turn tokens into pressure","token","anthem","Token makers give team-wide buffs more creatures to strengthen."],
    ["Rebuild after a board wipe","wipe","rebuild","After a wipe resolves, a token maker you can play at instant speed can start rebuilding your board."]
  ].filter(([,left,right])=>synergyRoles[left]?.some(first=>synergyRoles[right]?.some(second=>first.c.s!==second.c.s)));
  const count=role=>Number.isFinite(view.counts[role])?view.counts[role]:roles[role]?.reduce((total,row)=>total+row.q,0)||0;
  const label=role=>analysisRoleLabels[role]||_e[role];
  const cardList=analysisEvidenceCards;
  const known=new Set(analysisRoleGroups.flatMap(([,keys])=>keys));
  const others=Object.keys(roles).filter(role=>!known.has(role));
  const roleGroups=[...analysisRoleGroups,["Other roles",others]].map(([title,keys])=>{
    const found=keys.filter(role=>count(role)>0);
    if(!found.length)return "";
    const preview=found.slice(0,3).map(role=>label(role)+" "+count(role)).join(" · ")+
      (found.length>3?" · +"+(found.length-3)+" roles":"");
    return '<details class="analysis-disclosure analysis-role-group" name="analysis-role-groups"><summary><span><strong>'+o(title)+
      '</strong><small>'+o(preview)+'</small></span></summary><div class="analysis-role-contents">'+
      found.map(role=>'<details class="analysis-disclosure analysis-role" name="analysis-roles"><summary><span>'+o(label(role))+
        '</span><span class="analysis-count">'+count(role)+(count(role)===1?' card':' cards')+'</span></summary>'+
        (Number.isFinite(view.counts[role])&&!Object.hasOwn(view.savedEngineRoles,role)?
          '<p class="analysis-section-note">This earlier run saved the count, not its card list. Run again to refresh the evidence.</p>':
          cardList(roles[role],"role-"+role))+'</details>').join("")+'</div></details>';
  }).join("");
  const combos=pairings.length?'<section class="sec" id="analysis-synergies"><h2 class="h3" tabindex="-1">Card synergies</h2>'+
    '<div class="analysis-synergy-list">'+pairings.map(([title,left,right,description])=>
      '<article class="analysis-group analysis-synergy"><small class="analysis-eyebrow">Conditional pairing</small><h3>'+o(title)+'</h3><p>'+o(description)+'</p>'+
      '<div class="analysis-synergy-pair">'+[left,right].map(role=>
        '<div><h4>'+o(label(role))+'</h4>'+cardList(synergyRoles[role].filter(row=>synergyRoles[role===left?right:left].some(other=>other.c.s!==row.c.s)).slice(0,2),"synergy")+'</div>').join("")+
      '</div></article>').join("")+'</div></section>':"";
  return combos+'<section class="sec" id="analysis-roles"><h2 class="h3" tabindex="-1">Card roles</h2>'+
    (roleGroups?'<div class="analysis-group">'+roleGroups+'</div><p class="analysis-section-note">Cards can fill more than one role.</p>':
      '<p class="analysis-group analysis-evidence credit">No card roles were detected in this run.</p>')+'</section>';
}
const analysisRevealDuration=15000;
function analysisRevealProgress(elapsed){
  var ratio=Math.min(1,Math.max(0,elapsed)/analysisRevealDuration);
  return ratio*ratio*(3-2*ratio);
}
const forgeStrikeInterval=690;
function forgeVein(radius,phase){
  const points=[];
  for(let step=0;step<=180;step++){
    const angle=step*Math.PI/90;
    const ripple=Math.sin(angle*17+phase)*.72+Math.sin(angle*41+phase*2)*.34;
    const distance=radius+ripple;
    points.push((step?"L":"M")+(90+Math.sin(angle)*distance).toFixed(2)+" "+(90-Math.cos(angle)*distance).toFixed(2));
  }
  return points.join(" ")+" Z";
}
function paintForgeSparks(embers,elapsed){
  const envelope=Math.min(1,elapsed/250,Math.max(0,(analysisRevealDuration-elapsed)/510));
  for(let index=0;index<embers.length;index++){
    const bank=Math.floor(index/12);
    const shard=index%12;
    const strike=Math.floor((elapsed+250)/forgeStrikeInterval)-bank;
    const start=strike*forgeStrikeInterval-250+shard%4*16;
    const age=elapsed-start;
    const lifespan=440+(shard*97)%620;
    const spark=embers[index];
    if(start<0||age<0||age>=lifespan){
      spark.style.opacity="0";
      continue;
    }
    const launch=(analysisRevealProgress(start)*360-90)*Math.PI/180;
    const spread=(-1.13+shard*.205)+Math.sin(strike*2+shard)*.17;
    const speed=50+(shard*43)%169;
    const t=age/1000,heading=launch+spread;
    const vx=Math.cos(heading)*speed,vy=Math.sin(heading)*speed;
    const x=90+Math.cos(launch)*79+vx*t;
    const y=90+Math.sin(launch)*79+vy*t+36*t*t;
    const turn=Math.atan2(vy+72*t,vx)*180/Math.PI;
    const fraction=age/lifespan;
    spark.setAttribute("transform","translate("+x+" "+y+") rotate("+turn+") scale("+(1-fraction*.45)+" 1)");
    spark.style.opacity=String(envelope*(1-fraction)**1.65*(shard%3===0?1:.72));
  }
}
function createAnalysisFire(canvas){
  if(!canvas)return null;
  const gl=canvas.getContext("webgl",{alpha:true,antialias:false,premultipliedAlpha:true});
  if(!gl)return null;
  const program=gl.createProgram();
  function attach(type,source){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);return false}
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
    return true;
  }
  const vertex="attribute vec2 p; void main(){gl_Position=vec4(p,0.,1.);}";
  const fragment=`
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform vec2 size;
    uniform float time, fill, power;
    float hash(vec2 p){
      vec3 v=fract(vec3(p.xyx)*.1031);
      v+=dot(v,v.yzx+19.19);
      return fract((v.x+v.y)*v.z);
    }
    float noise(vec2 p){
      vec2 a=floor(p),b=fract(p); b=b*b*(3.-2.*b);
      return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),
         mix(hash(a+vec2(0,1)),hash(a+vec2(1,1)),b.x),b.y);
    }
    float fbm(vec2 p){
      return .52*noise(p)+.27*noise(p*2.04)+.14*noise(p*4.19)+.07*noise(p*8.4);
    }
    void main(){
      vec2 p=(gl_FragCoord.xy/size-.5)*3.06;
      float r=length(p), d=r-.79;
      float angle=fract(atan(p.x,p.y)/6.2831853+1.);
      if(fill<=0. || r<.66 || r>1.30 || angle>fill){
        gl_FragColor=vec4(0.);
        return;
      }
      // Ease the two feathered ends into the same continuous flame as the gap closes.
      float join=smoothstep(.97,1.,fill);
      float feather=smoothstep(0.,.009,angle)*(1.-smoothstep(max(0.,fill-.012),fill,angle));
      float edge=mix(feather,1.,join);
      vec2 flow=p*8.0-vec2(0.,time*3.4);
      vec2 warp=vec2(fbm(flow+time*.6),fbm(flow+vec2(7.,time*.4)))-.5;
      float n=fbm(flow+warp*3.8);
      float detail=fbm(p*39.+warp*4.-vec2(0.,time*6.3));
      float lick=pow(clamp(n*1.35,0.,1.),3.)*(.37+.25*smoothstep(-.8,.75,p.y));
      float skin=d+(detail-.5)*.039;
      float tongues=(1.-smoothstep(-.02,lick+.052,skin))*smoothstep(-.086,.006,skin);
      tongues*=smoothstep(.28,.67,n*.69+detail*.47);
      float core=exp(-abs(skin)*26.)*(.50+detail*.65);
      float strands=pow(smoothstep(.37,.78,detail),1.8)*exp(-abs(skin)*15.5);
      float glow=exp(-abs(d)*6.6)*.29;
      float tip=(1.-join)*exp(-abs(angle-fill)*55.)*exp(-abs(d)*7.)*.2;
      float light=core*.78+tongues*.76+strands*.63+tip;
      vec3 red=vec3(1.,.114,.012), orange=vec3(1.,.405,.04), gold=vec3(1.,.80,.29);
      vec3 color=mix(red,orange,smoothstep(.1,.48,light));
      color=mix(color,gold,smoothstep(.49,.92,light));
      color=mix(color,vec3(1.,.96,.79),smoothstep(.85,1.25,light));
      float boundary=smoothstep(.66,.75,r)*(1.-smoothstep(1.17,1.30,r));
      float alpha=clamp((light+glow)*edge*power*boundary,0.,1.);
      gl_FragColor=vec4(color*alpha,alpha);
    }`;
  if(!attach(gl.VERTEX_SHADER,vertex)||!attach(gl.FRAGMENT_SHADER,fragment)){
    gl.deleteProgram(program);return null;
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return null}
  const width=Math.round(canvas.getBoundingClientRect().width*Math.min(devicePixelRatio||1,1.35));
  if(width<1){gl.deleteProgram(program);return null}
  canvas.width=canvas.height=width;
  gl.viewport(0,0,width,width);
  gl.useProgram(program);
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const position=gl.getAttribLocation(program,"p");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  const size=gl.getUniformLocation(program,"size"),time=gl.getUniformLocation(program,"time");
  const fill=gl.getUniformLocation(program,"fill"),power=gl.getUniformLocation(program,"power");
  gl.uniform2f(size,width,width);
  return (progress,elapsed,intensity,displayWidth)=>{
    if(canvas.width!==displayWidth){
      canvas.width=canvas.height=displayWidth;
      gl.viewport(0,0,displayWidth,displayWidth);
      gl.uniform2f(size,displayWidth,displayWidth);
    }
    gl.uniform1f(time,elapsed/1000);
    gl.uniform1f(fill,progress);
    gl.uniform1f(power,intensity);
    gl.drawArrays(gl.TRIANGLES,0,3);
  };
}
const animatedScoreDials=new WeakSet();
let scoreFireRenderer=null;
let disposeScoreDial;
function attachScoreFire(placeholder){
  if(!placeholder)return null;
  if(scoreFireRenderer){
    scoreFireRenderer.canvas.hidden=false;
    placeholder.replaceWith(scoreFireRenderer.canvas);
    return scoreFireRenderer;
  }
  const draw=createAnalysisFire(placeholder);
  if(!draw)return null;
  const renderer={canvas:placeholder,draw,onLost:null};
  scoreFireRenderer=renderer;
  placeholder.addEventListener("webglcontextlost",()=>{
    if(scoreFireRenderer===renderer)scoreFireRenderer=null;
    renderer.onLost?.();
  },{once:true});
  return renderer;
}
function analysisCompletionMarkup(){
  return '<span aria-hidden="true">'+m.check+'</span>Analysis ready';
}
function animateScoreDial(id,numberId){
  const number=document.getElementById(numberId),arc=document.getElementById(id+"-score-arc");
  if(!number||!arc||number.hasAttribute("data-score-pending")||animatedScoreDials.has(number))return;
  animatedScoreDials.add(number);
  const reveal=id==="analysis"&&analysisReveal?.id===E?.id?analysisReveal:null;
  const score=Number(number.dataset.score);
  const art=arc.closest("svg"),dial=art.parentElement;
  const embers=art.querySelectorAll(".forge-ember");
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  const placeholder=dial.querySelector(".analysis-fire");
  const renderer=motion.matches?null:attachScoreFire(placeholder);
  const canvas=renderer?.canvas||placeholder;
  let fire=renderer?.draw;
  const width=canvas?Math.max(1,Math.round(canvas.getBoundingClientRect().width*Math.min(devicePixelRatio||1,1.35))):0;
  const started=performance.now();
  let visible=true,lastFire=-Infinity;
  if(reveal&&reveal.started===null)reveal.started=started;
  const scoreText=number.firstChild;
  function setProgress(progress){
    const formatted=(score*progress).toFixed(1);
    if(scoreText.data!==formatted)scoreText.data=formatted;
    arc.setAttribute("stroke-dasharray",(progress*100)+" 100");
    arc.style.opacity=progress>0?"1":"0";
  }
  function finish(){
    setProgress(1);
    for(const ember of embers)ember.style.opacity="0";
    if(reveal&&analysisReveal===reveal){
      analysisReveal=null;
      analysisCompletion={id:reveal.id,at:reveal.at};
      const status=document.getElementById("analysis-completion");
      if(status)status.innerHTML=analysisCompletionMarkup();
      const feedback=document.querySelector(".analysis-feedback-entry");
      if(feedback)feedback.disabled=false;
      showAnalysisFeedbackPrompt(E,ue());
      const completedDeck=E;
      const warm=()=>warmDeckRecommendations(completedDeck,true);
      if(window.requestIdleCallback)requestIdleCallback(warm,{timeout:800});
      else setTimeout(warm,0);
    }
  }
  if(motion.matches){finish();return}
  let frameId=0,settleTimer=0,stopped=false,wasOnScreen;
  let observer;
  const revealing=()=>reveal&&analysisReveal===reveal;
  function clearWork(){
    cancelAnimationFrame(frameId);
    clearTimeout(settleTimer);
    frameId=settleTimer=0;
  }
  function sync(){
    if(stopped)return;
    const onScreen=visible&&!document.hidden;
    if(onScreen!==wasOnScreen){
      wasOnScreen=onScreen;
      dial.classList.toggle("forge-effects-paused",!onScreen);
    }
    if(onScreen&&(fire||revealing())){
      clearTimeout(settleTimer);
      settleTimer=0;
      if(!frameId)frameId=requestAnimationFrame(frame);
    }else{
      cancelAnimationFrame(frameId);
      frameId=0;
      if(document.hidden){
        clearTimeout(settleTimer);
        settleTimer=0;
      }else if(revealing()&&!settleTimer){
        settleTimer=setTimeout(()=>{
          settleTimer=0;
          if(number.isConnected&&revealing()&&!document.hidden)finish();
        },Math.max(0,analysisRevealDuration-(performance.now()-reveal.started)));
      }
    }
  }
  function stop(){
    stopped=true;
    clearWork();
    observer?.disconnect();
    document.removeEventListener("visibilitychange",sync);
    motion.removeEventListener("change",onMotionChange);
    if(renderer?.onLost===onContextLost)renderer.onLost=null;
  }
  function onMotionChange(event){
    if(!event.matches)return;
    stop();
    finish();
    if(canvas)canvas.hidden=true;
    dial.classList.remove("forge-vector-burn","forge-live-render");
  }
  disposeScoreDial=()=>{
    stop();
    if(renderer)canvas.remove();
  };
  function showVectorFire(){
    if(canvas)canvas.hidden=true;
    dial.classList.remove("forge-live-render");
    dial.classList.add("forge-vector-burn");
  }
  if(!fire)showVectorFire();
  else renderer.onLost=onContextLost;
  function onContextLost(){
    fire=null;
    showVectorFire();
    sync();
  }
  observer=window.IntersectionObserver&&new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    sync();
  },{rootMargin:"24px"});
  observer?.observe(dial);
  document.addEventListener("visibilitychange",sync);
  motion.addEventListener("change",onMotionChange);
  function frame(now){
    frameId=0;
    if(!number.isConnected){stop();return}
    if(stopped||!visible||document.hidden){sync();return}
    const elapsed=reveal?now-reveal.started:0;
    const activeReveal=revealing();
    let progress=1;
    if(activeReveal){
      if(elapsed>=analysisRevealDuration)finish();
      else{
        progress=analysisRevealProgress(elapsed);
        setProgress(progress);
        paintForgeSparks(embers,elapsed);
      }
    }
    if(fire&&now-lastFire>=30){
      const settle=activeReveal?Math.max(0,Math.min(1,(analysisRevealDuration-elapsed)/900)):0;
      const emphasis=.12*settle*settle*(3-2*settle);
      const intensity=activeReveal?Math.min(1,elapsed/340)*(.88+emphasis):.88;
      fire(progress,now,intensity,width);
      if(progress>0)dial.classList.add("forge-live-render");
      lastFire=now;
    }
    sync();
  }
  frame(started);
}
function charredDialTrack(){
  const steps=180;
  let seed=481;
  function grain(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  function point(angle,radius){
    return [90+Math.sin(angle)*radius,90-Math.cos(angle)*radius];
  }
  function polygon(points){
    return "M"+points.map(pair=>pair.map(value=>value.toFixed(2)).join(",")).join("L")+"Z";
  }
  function rim(radius){
    return polygon(Array.from({length:steps},(_,index)=>{
      const angle=index*Math.PI*2/steps;
      return point(angle,radius+Math.sin(angle*13)*.62+Math.sin(angle*29)*.32+(grain()-.5)*1.5);
    }));
  }
  function fragment(x,y,size){
    return polygon(Array.from({length:6},(_,index)=>{
      const angle=index*Math.PI/3,reach=size*(.54+grain()*.66);
      return [x+Math.cos(angle)*reach,y+Math.sin(angle)*reach*.72];
    }));
  }
  const silhouette=rim(87)+rim(71);
  const bed=rim(85.8)+rim(72.1);
  const ashLayers=["#383737","#555250","#817b73","#9b9489"];
  const ash=ashLayers.map((shade,layer)=>{
    const fragments=Array.from({length:94},()=>{
      const angle=grain()*Math.PI*2;
      const deposit=(Math.sin(angle*9+.9)+Math.sin(angle*19)*.52)*1.65;
      const radius=81.6+deposit+(grain()-.55)*(layer===0?11:5);
      const [x,y]=point(angle,radius);
      return fragment(x,y,(2.5-layer*.53)*(.25+grain()));
    }).join("");
    return '<path d="'+fragments+'" fill="'+shade+'" opacity="'+(.61-layer*.09)+'"/>';
  }).join("");
  const pores=Array.from({length:210},()=>{
    const [x,y]=point(grain()*Math.PI*2,72.8+grain()*12.5);
    return fragment(x,y,.27+grain()**2*1.45);
  }).join("");
  return '<g class="charred-score-track">'+
    '<path d="'+silhouette+'" fill="#090909" fill-rule="evenodd"/>'+
    '<path d="'+bed+'" fill="#242322" fill-rule="evenodd"/>'+
    ash+'<path d="'+pores+'" fill="#0e0d0d" opacity=".92"/></g>';
}
function scoreDialArtwork(id,score,effects=false){
  const shown=Math.max(0,Math.min(100,score));
  return `<svg class="score-dial-art forge-art" viewBox="0 0 180 180" aria-hidden="true">
    <defs>
      <linearGradient id="${id}-bezel" x1="16%" y1="0%" x2="78%" y2="100%"><stop stop-color="#e9efff" stop-opacity=".72"/><stop offset=".28" stop-color="#8c98b0" stop-opacity=".25"/><stop offset=".62" stop-color="#43506a" stop-opacity=".12"/><stop offset="1" stop-color="#b6c4dd" stop-opacity=".55"/></linearGradient>
      <linearGradient id="${id}-molten" x1="8%" y1="10%" x2="93%" y2="88%"><stop stop-color="#ffb172"/><stop offset=".23" stop-color="#ff733e"/><stop offset=".48" stop-color="#c62934"/><stop offset=".72" stop-color="#ff5031"/><stop offset="1" stop-color="#ffc16d"/></linearGradient>
      <linearGradient id="${id}-vein" x1="92%" y1="16%" x2="16%" y2="88%"><stop stop-color="#fff0be"/><stop offset=".35" stop-color="#ffbe69"/><stop offset=".68" stop-color="#ff7138"/><stop offset="1" stop-color="#ffc681"/></linearGradient>
      <linearGradient id="${id}-depth" x1="28%" y1="10%" x2="78%" y2="92%"><stop stop-color="#ff834f"/><stop offset=".32" stop-color="#8d211d"/><stop offset=".58" stop-color="#f54a22"/><stop offset="1" stop-color="#6e171d"/></linearGradient>
      <filter id="${id}-bloom" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="2.6"/></filter>
      <mask id="${id}-progress"><circle class="score-dial-arc" id="${id}-score-arc" cx="90" cy="90" r="79" pathLength="100" transform="rotate(-90 90 90)" stroke="white" stroke-dasharray="${shown} 100"${shown>0?"":' style="opacity:0"'}/></mask>
    </defs>
    ${id==="analysis"||id==="overview"?charredDialTrack():`<circle class="score-dial-track" cx="90" cy="90" r="79"/>
    <circle class="score-dial-edge" cx="90" cy="90" r="85.5" stroke="url(#${id}-bezel)"/>
    <circle class="score-dial-inner" cx="90" cy="90" r="73" stroke="url(#${id}-bezel)"/>`}
    <g class="forge-bloom forge-vector-fill" filter="url(#${id}-bloom)"><g mask="url(#${id}-progress)">
      <circle cx="90" cy="90" r="79" stroke="#ff4521" stroke-width="11" opacity=".8"/>
    </g></g>
    <g class="forge-vector-fill" mask="url(#${id}-progress)">
      <circle cx="90" cy="90" r="79" stroke="url(#${id}-depth)" stroke-width="9.5"/>
      <path d="${forgeVein(79,.8)}" stroke="url(#${id}-molten)" stroke-width="5.1"/>
      <path d="${forgeVein(79,1.9)}" stroke="#592023" stroke-width=".8" stroke-dasharray="10 2 4 5 3 2"/>
      <path d="${forgeVein(79.1,.13)}" stroke="url(#${id}-vein)" stroke-width="2.35" stroke-linecap="round"/>
      <path d="${forgeVein(78.7,2.5)}" stroke="#fff0a9" stroke-width=".75" stroke-opacity=".9" stroke-dasharray="3 2 1 4 5 2"/>
      <path d="${forgeVein(81,5)}" stroke="#ffb055" stroke-width=".8" stroke-opacity=".78" stroke-dasharray="2 6 5 7"/>
    </g>
    ${effects?`<g class="forge-embers">${Array.from({length:24},(_,index)=>{
      const length=2.4+(index*7)%5;
      return '<g class="forge-ember" opacity="0"><path d="M-'+length+' 0 L0 0" stroke="'+
        (index%3?"#ff6d35":"#ffb058")+'" stroke-width="'+(index%3?".65":".92")+'"/><circle r="'+
        (index%3?".52":".76")+'" fill="'+(index%3?"#ffc17f":"#fff0b6")+'"/></g>';
    }).join("")}</g>`:""}
  </svg>`;
}
function overviewScoreDial(score){
  const motion=!matchMedia("(prefers-reduced-motion: reduce)").matches;
  return '<span class="rw score-dial-face overview-fire-ring">'+scoreDialArtwork("overview",100)+
    (motion?'<canvas class="analysis-fire" aria-hidden="true"></canvas>':"")+
    '<b class="n"><i class="fit" data-fit="38" id="ovrating" data-score="'+score+'">'+score.toFixed(1)+'</i></b></span>';
}
function analysisDial(score,deck,pending=false){
  const motion=!matchMedia("(prefers-reduced-motion: reduce)").matches;
  const revealing=motion&&analysisReveal?.id===deck.id;
  const progress=pending?0:revealing?analysisRevealProgress(analysisReveal.started===null?0:performance.now()-analysisReveal.started):1;
  return '<div class="analysis-dial score-dial-face" role="img" aria-label="'+
    (pending?"Calculating EverCraft Score":"EverCraft Score "+score.toFixed(1)+" out of 100")+'">'+
    scoreDialArtwork("analysis",progress*100,revealing)+(motion&&!pending?'<canvas class="analysis-fire" aria-hidden="true"></canvas>':"")+
    '<div class="analysis-dial-number" aria-hidden="true"><b id="anrating" class="n" data-score="'+score+'"'+(pending?' data-score-pending':"")+'>'+
    (score*progress).toFixed(1)+'</b><small>out of 100</small></div></div>';
}
const analysisScoreReview={
  plan:{label:"Game plan", action:"Check which cards set up your main plan and which actually close the game."},
  flow:{label:"Card flow", action:"Look at which draw effects you can use repeatedly and what each one needs to get started."},
  mana:{label:"Mana", action:"Check your early land drops, available colors and the cost of your first key spells."},
  interaction:{label:"Interaction", action:"Review what your removal, counters and protection can cover at your usual table."},
  timing:{label:"Timing", action:"Check which low-cost plays start your plan and which effects make it work at the right time."},
  resilience:{label:"Resilience", action:"Check how you can protect your engine, recover it after removal, or replace it."}
};
function jumpToAnalysis(section){
  const target=document.getElementById(section);
  const heading=target?.querySelector("h2");
  if(!heading||!target.closest(".analysis-screen"))return;
  heading.focus({preventScroll:true});
  target.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
}
I.analysisbracket=()=>jumpToAnalysis("bracket");
I.analysissection=data=>jumpToAnalysis(data.section);
function analysisShortcut(section,label){
  return '<button type="button" class="analysis-jump" data-a="analysissection" data-section="'+section+'">'+label+'</button>';
}
const analysisComponentRoles={
  plan:["token","doubler","payoff","finisher","anthem","drain","altwin"],
  flow:["draw","tutor"],mana:["ramp"],interaction:["removal","counter","protection","wipe","wipe1","stax"],
  timing:["ramp","draw","token","removal","protection"],resilience:["protection","recursion","rebuild"]
};
function analysisComponentRows(view,id){
  if(id==="mana")return [...view.rows.filter(row=>bt(row.c)||row.c.mdfcLand||
    row.c.layout==="modal_dfc"&&/\bLand\b/.test(er(row.c))),...analysisRowsFor(view.roles,["ramp"])]
    .filter((row,index,rows)=>rows.findIndex(other=>other.c.s===row.c.s)===index);
  const rows=analysisRowsFor(view.roles,analysisComponentRoles[id]||[]);
  return id==="timing"?rows.filter(row=>Number.isFinite(row.c.mv)&&row.c.mv<=3):rows;
}
function analysisTensionRows(view,tension){
  if(/token production/i.test(tension))return analysisRowsFor(view.roles,["wipe","token"]).slice(0,8);
  if(/noncreature spell/i.test(tension))return view.rows.filter(row=>
    /(?:can.t|cannot) cast more than one noncreature spell each turn/i.test(row.c.ot||""));
  if(/tapped and untapped/i.test(tension))return view.rows.filter(row=>/enters? (?:the battlefield )?(?:un)?tapped/i.test(row.c.ot||"")).slice(0,8);
  return [];
}
function analysisInsights(run,report){
  const view=analysisEvidenceView(run,E);
  const proof=run.engine?.scoreEvidence;
  if(!proof?.parts?.length){
    return '<section class="sec" id="analysis-scores"><h2 class="h3" tabindex="-1">Score breakdown</h2>'+
      '<p class="analysis-group analysis-evidence credit">Run analysis again to capture the breakdown and opening-hand odds for this deck.</p>'+analysisPlanSignals(report)+'</section>';
  }
  const parts=proof.parts;
  const ranked=parts.slice().sort((left,right)=>left.points/left.max-right.points/right.max);
  const lowest=ranked[0],highest=ranked[ranked.length-1];
  const focus=analysisScoreReview[lowest.id];
  const best=analysisScoreReview[highest.id];
  const showFocus=!run.incomplete&&focus&&lowest.points/lowest.max<highest.points/highest.max;
  const format=part=>part.points.toFixed(1)+' / '+part.max;
  const exampleCards=analysisComponentRows(view,lowest.id).filter(row=>!bt(row.c)).slice(0,3);
  return (showFocus?'<section class="sec"><div class="analysis-priority analysis-group">'+
    '<small class="analysis-eyebrow">Where to look first</small><h2>Review '+o(focus.label.toLowerCase())+'</h2><p>'+o(focus.action)+'</p>'+
    (exampleCards.length?'<p class="analysis-priority-cards"><b>Start with:</b> '+o(ne(exampleCards.map(row=>row.c.n)))+'.</p>':"")+
    '<div class="analysis-priority-meta"><span>'+o(focus.label)+' <strong>'+format(lowest)+'</strong></span>'+
    (best?'<span>Strongest component · '+o(best.label)+' <strong>'+format(highest)+'</strong></span>':"")+'</div>'+
    '</div></section>':"")+
    '<nav class="sec analysis-jumps" aria-label="Analysis sections">'+analysisShortcut("analysis-scores","Breakdown")+
    analysisShortcut("analysis-plan","Snapshot")+analysisShortcut("analysis-roles","Card roles")+
    analysisShortcut("bracket","Bracket")+analysisShortcut("combos","Combos")+
    ((run.manual===true)?analysisShortcut("analysis-history","History"):"")+'</nav>'+
    '<section class="sec" id="analysis-scores"><h2 class="h3" tabindex="-1">Score breakdown</h2>'+
    '<div class="analysis-group analysis-breakdown"><div class="analysis-component-grid">'+
    parts.map(part=>{
      const rows=analysisComponentRows(view,part.id);
      const status=part===lowest&&showFocus?"review":part===highest&&showFocus?"strength":"neutral";
      return '<details class="analysis-disclosure analysis-component" data-signal="'+status+'"><summary><span>'+
        o(analysisScoreReview[part.id]?.label||part.title)+'</span><strong class="n">'+format(part)+'</strong>'+
        '<meter aria-label="'+o(part.title)+'" min="0" max="'+part.max+'" value="'+part.points+'"></meter></summary>'+
        '<div class="analysis-component-detail"><p>'+o(part.detail)+'</p>'+
        (rows.length?'<p class="analysis-eyebrow">Related cards · roles can overlap</p>'+analysisEvidenceCards(rows,"analysis-score-"+part.id):"")+
        '</div></details>';
    }).join("")+'</div>'+
    (proof.tensionPenalty?'<details class="analysis-disclosure analysis-tensions"><summary><span>Deck tension</span><strong>−'+
      proof.tensionPenalty.toFixed(1)+'</strong></summary><div class="analysis-component-detail">'+
      (proof.tensions||[]).map(tension=>{
        const rows=analysisTensionRows(view,tension);
        return '<p>'+o(tension)+'</p>'+(rows.length?'<p class="analysis-eyebrow">Related cards</p>'+analysisEvidenceCards(rows,"analysis-tension"):"");
      }).join("")+
      '</div></details>':"")+
    '<button type="button" class="analysis-evidence-button link" data-a="scoreinfo">See what contributed <span aria-hidden="true">›</span></button>'+analysisPlanSignals(report)+'</div></section>';
}
const contributionPlanGroups=new Map([
  ["flash-tokens","tokens"],["tokens","tokens"],["go-wide","tokens"],
  ["zombie-aristocrats","aristocrats"],["aristocrats","aristocrats"],
  ["cheat-attack","combat"],["attack","combat"],["voltron","combat"],
  ["spellslinger","spells"],["landfall","lands"],["enchantress","enchantments"],
  ["artifacts","artifacts"],["reanimator","graveyard"],["unclear","unclear"]
]);
let contributionConfigRequest;
const contributedDeckRuns=new WeakMap();

function readContributionConfig(){
  return contributionConfigRequest??=fetch("analysis-contribution-config.json",{cache:"no-store",credentials:"omit"})
    .then(response=>response.ok?response.json():null)
    .then(config=>{
      if(!config||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.key))return null;
      const endpoint=new URL(config.url);
      return /^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/analysis-contributions$/.test(endpoint.href)?
        {url:endpoint.href,key:config.key}:null;
    }).catch(()=>null);
}
function contributionsAllowed(){
  return navigator.globalPrivacyControl!==true;
}
function queueContribution(signal){
  void readContributionConfig().then(config=>{
    if(!config||!contributionsAllowed())return;
    return fetch(config.url,{method:"POST",mode:"cors",credentials:"omit",redirect:"error",
      referrerPolicy:"no-referrer",cache:"no-store",headers:{"Content-Type":"application/json",apikey:config.key},
      body:JSON.stringify(signal)});
  }).catch(()=>{});
}
function contributeAnalysis(deck,run){
  if(!contributionsAllowed())return;
  const day=new Date().toISOString().slice(0,10);
  const key=day+"|"+run.inputsKey;
  const previous=contributedDeckRuns.get(deck);
  if(previous?.day===day&&previous.keys.has(key))return;
  const keys=previous?.day===day?previous.keys:new Set();
  if(keys.size>=20)return;
  keys.add(key);
  contributedDeckRuns.set(deck,{day,keys});
  queueContribution({event:"deck-analysis",plan:contributionPlanGroups.get(run.engine.plan?.id)||"other",
    outcome:run.incomplete?"incomplete":"complete",scoreBand:Math.max(0,Math.min(10,Math.floor(run.score/10)))});
}

const analysisFeedbackOptions=[
  "The analysis fits my deck",
  "I have feedback on the Analyzer beta",
  "The game plan is wrong",
  "The score or bracket feels off",
  "The analysis missed an important card or interaction",
  "A recommended swap would hurt my deck",
  "My game played out differently"
];
function analysisFeedbackReport(run,observation,comment){
  const {scoreEvidence,plan}=run.engine;
  return ["EverCraft analysis feedback","Observation: "+observation,
    "Detected plan: "+(plan?.label||"Unknown"),"Score: "+run.score.toFixed(1)+" / 100",
    "Assessed bracket: "+run.bracket,"Model: "+scoreEvidence.version,
    "Card data: "+(run.incomplete?"Incomplete":"Available for this run"),
    "Components: "+scoreEvidence.parts.map(part=>part.title+" "+part.points+"/"+part.max).join(", "),
    comment.trim()&&"Player notes: "+comment.trim()].filter(Boolean).join("\n");
}
const analysisFeedbackPrompted=new WeakMap();
const analysisFeedbackDrafts=new WeakMap();
function clearAnalysisFeedbackPrompt({restoreFocus=false}={}){
  const prompt=document.querySelector(".analysis-feedback-prompt");
  const entry=prompt?.parentElement?.querySelector(".analysis-feedback-entry");
  prompt?.remove();
  if(entry){
    entry.hidden=false;
    if(restoreFocus)entry.focus({preventScroll:true});
  }
}
function showAnalysisFeedbackPrompt(deck,run){
  if(!deck||!run?.engine?.scoreEvidence?.parts?.length||document.hidden||
     analysisFeedbackPrompted.get(deck)===run.inputsKey)return;
  const slot=document.querySelector(".analysis-feedback-slot");
  const entry=slot?.querySelector(".analysis-feedback-entry");
  if(!entry||slot.querySelector(".analysis-feedback-prompt"))return;
  analysisFeedbackPrompted.set(deck,run.inputsKey);
  entry.hidden=true;
  slot.insertAdjacentHTML("beforeend",
    '<aside class="analysis-feedback-prompt" aria-label="Analysis feedback invitation">'+
    '<button class="analysis-feedback-prompt-action" type="button" data-a="analysisfeedback" aria-label="Give analysis feedback">'+
    '<strong>Did the analysis fit?</strong><span>Give feedback</span></button>'+
    '<button class="ib" type="button" data-a="analysis-feedback-dismiss" aria-label="Dismiss feedback prompt">'+m.x+'</button></aside>');
}
I["analysis-feedback-dismiss"]=()=>clearAnalysisFeedbackPrompt({restoreFocus:true});
I.analysisfeedback=()=>{
  if(Ht()!=="current"||ot.running||analysisReveal?.id===E?.id)return;
  const run=ue();
  if(!run?.engine?.scoreEvidence?.parts?.length)return;
  clearAnalysisFeedbackPrompt();
  const draft=analysisFeedbackDrafts.get(run)||{observation:"",notes:""};
  const sheet=le('<div class="pk-head"><h3 id="analysis-feedback-title">How did the analysis do?</h3>'+
    '<button type="button" class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div>'+
    '<p class="credit analysis-feedback-privacy">The report includes the score, assessed bracket, plan, scoring model, component results, and notes you enter. Review it before sending. Your deck name and card list are not included automatically.</p>'+
    '<div class="analysis-feedback-fields">'+
    '<label for="analysis-feedback-observation">What stood out?</label>'+
    '<select id="analysis-feedback-observation"><option value="">Choose a topic (optional)</option>'+
    analysisFeedbackOptions.map(value=>'<option>'+o(value)+'</option>').join("")+'</select>'+
    '<label for="analysis-feedback-notes">Your feedback</label>'+
    '<textarea class="ptext" id="analysis-feedback-notes" rows="3" maxlength="1000" placeholder="What did we get right or miss?"></textarea>'+
    '<details class="analysis-feedback-preview"><summary>Review what you’ll share</summary>'+
    '<label for="analysis-feedback-report">Report preview</label>'+
    '<textarea class="ptext" id="analysis-feedback-report" rows="5" readonly></textarea></details></div>'+
    '<div class="pk-foot analysis-feedback-footer">'+
    '<button type="button" class="btn pri" id="analysis-feedback-review">Open feedback form</button>'+
    '<p class="credit" id="analysis-feedback-status" role="status"></p></div>',"analysis-feedback-sheet");
  sheet.setAttribute("aria-labelledby","analysis-feedback-title");
  const observation=sheet.querySelector("#analysis-feedback-observation");
  const notes=sheet.querySelector("#analysis-feedback-notes");
  const preview=sheet.querySelector("#analysis-feedback-report");
  const status=sheet.querySelector("#analysis-feedback-status");
  const review=sheet.querySelector("#analysis-feedback-review");
  observation.value=draft.observation;
  notes.value=draft.notes;
  function refresh(){
    analysisFeedbackDrafts.set(run,{observation:observation.value,notes:notes.value});
    preview.value=analysisFeedbackReport(run,observation.value||"General feedback",notes.value);
    status.textContent="";
  }
  observation.addEventListener("change",refresh);
  notes.addEventListener("input",refresh);
  review.addEventListener("click",()=>{
    if(!observation.value&&!notes.value.trim()){
      status.textContent="Choose a topic or write a note.";
      notes.focus();
      return;
    }
    openFeedbackReview("data",preview.value);
  });
  refresh();
};
function analysisHistory(deck){
  const runs=(deck.runs||[]).filter(run=>run?.manual===true).reverse();
  if(!runs.length)return "";
  const entry=(run,latest=false,older=null)=>'<li><strong class="analysis-history-score n">'+run.score.toFixed(1)+'</strong>'+
    '<div><h3>'+(latest?"Latest analysis":o(Oe(run.at)))+'</h3><p>'+
    (latest?o(Oe(run.at))+' · ':"")+run.count+' cards analyzed'+(run.engine?.scoreEvidence?.version!==currentScoreModel?' · Earlier score model':'')+'</p>'+
    analysisHistoryChange(run,older)+'</div><span class="analysis-history-bracket">Bracket '+run.bracket+'</span></li>';
  const past=runs.slice(1);
  return '<section class="sec" id="analysis-history"><h2 class="h3" tabindex="-1">History</h2><div class="analysis-group">'+
    '<ol class="analysis-history-list">'+entry(runs[0],true,runs[1])+'</ol>'+
    (past.length?'<details class="analysis-disclosure analysis-past-runs"><summary><span>Earlier analyses</span><span class="analysis-count">'+past.length+
      '</span></summary><ol class="analysis-history-list">'+past.map((run,index)=>entry(run,false,past[index+1])).join("")+'</ol></details>':"")+'</div></section>';
}
function analysisHistoryChange(run,previous){
  const model=run.engine?.scoreEvidence?.version;
  if(!previous||!model||model!==previous.engine?.scoreEvidence?.version||run.incomplete||previous.incomplete||
    run.count!==previous.count||!Number.isFinite(previous.score))return "";
  const difference=run.score-previous.score;
  const status=Math.abs(difference)<.05?"No score change":(difference>0?"+":"−")+Math.abs(difference).toFixed(1)+" points";
  return '<small class="analysis-history-change">'+o(status)+' vs. prior analysis</small>';
}
const analysisSnapshotMetrics=[
  ["Ramp","ramp"],["Card draw","draw"],["Targeted answers","removal"],["Board wipes","wipe"],
  ["Disruption and taxes","stax"],["Protection","protection"],["Token makers","token"],
  ["Recovery and resilience",null,["recursion","rebuild"]],
  ["Other strategy support",null,["doubler","payoff","tutor"]],
  ["Ways to finish",null,["finisher","anthem","drain","altwin"]]
];
function analysisSnapshotEvidence(run,deck){
  const view=analysisEvidenceView(run,deck);
  const quantity=rows=>rows.reduce((total,row)=>total+row.q,0);
  const countDraw=rows=>{
    // Only count identified recurring draw triggers, not every repeatable engine.
    const trigger=/\b(?:whenever|at the beginning of)[^.!\n]{0,170}\bdraws?\b/i;
    return rows.filter(row=>trigger.test(row.c.ot||"")&&!/\b(?:Instant|Sorcery)\b/.test(we(row.c).split("—")[0]));
  };
  const metrics=analysisSnapshotMetrics.map(([label,key,related],index)=>{
    const rows=key?view.savedEngineRoles[key]||[]:analysisRowsFor(view.roles,related);
    const verified=key&&Object.hasOwn(view.savedEngineRoles,key);
    const count=key&&Number.isFinite(view.counts[key])?String(view.counts[key]):!key&&rows.length?String(quantity(rows)):"—";
    const repeated=key==="draw"&&verified?countDraw(rows):[];
    const detail=key==="draw"&&verified&&rows.length?'<p class="analysis-section-note">'+quantity(repeated)+
      ' with an identified recurring draw trigger. The card-flow count can also include some effects that put lands into hand.</p>':"";
    return '<details class="analysis-disclosure analysis-metric"><summary><b class="n">'+count+'</b><span>'+o(label)+'</span></summary>'+
      detail+(!key&&rows.length?'<p class="analysis-section-note">Examples from known card roles, not an engine total.</p>':"")+
      (analysisEvidenceCards(rows,"snapshot-"+index)||'<p class="analysis-section-note">'+
        (key&&!verified&&count!=="0"?"This earlier run saved the count, not its card list. Run again to refresh the evidence.":
          key?"No cards identified in this role.":"No examples were captured for this run.")+'</p>')+'</details>';
  }).join("");
  const curve=Array.from({length:8},()=>[]);
  for(const row of view.rows)if(!bt(row.c)&&Number.isFinite(row.c.mv)&&row.c.mv>=0)curve[Math.min(7,Math.floor(row.c.mv))].push(row);
  const max=Math.max(1,...curve.map(quantity));
  const bars=curve.map((rows,index)=>'<div><b class="n">'+quantity(rows)+'</b><i style="--an-curve-value:'+quantity(rows)/max*100+'%" aria-hidden="true"></i><span>'+index+(index===7?"+":"")+'</span></div>').join("");
  return '<div class="analysis-metrics">'+metrics+'</div><p class="analysis-section-note">Cards can count in more than one metric.</p>'+
    '<details class="analysis-disclosure analysis-curve"><summary>Mana curve</summary><div class="analysis-curve-bars" aria-hidden="true">'+bars+'</div>'+
    '<p class="analysis-section-note">Nonland front faces, including spell-front MDFCs. The commander is shown here but does not appear in the opening hand.</p>'+
    curve.map((rows,index)=>rows.length?'<details class="analysis-disclosure"><summary>Mana value '+index+(index===7?"+":"")+' · '+quantity(rows)+'</summary>'+
      analysisEvidenceCards(rows,"snapshot-curve-"+index)+'</details>':"").join("")+'</details>';
}
function analysisSnapshot(report,run,deck){
  const {name,detail}=commanderPlanPresentation(report,run);
  const lands=kn(Ve(run.list,deck));
  const opening=run.engine?.scoreEvidence?.openingLands;
  const odds=opening?new Intl.NumberFormat(undefined,{style:"percent",maximumFractionDigits:1}).format(opening.atMostOne):"";
  const planDetail=name==="Aristocrats"||name==="Zombie Aristocrats"?
    "Sacrifice creatures to trigger effects when they die. Payoffs can drain opponents or keep your engine running.":name==="Impulse Draw"?
    "This deck uses effects that let you play cards from exile. Those effects can give you temporary access to more cards.":detail;
  return '<section class="sec analysis-snapshot" id="analysis-plan"><h2 class="h3" tabindex="-1">Deck snapshot</h2><div class="analysis-group analysis-snapshot-panel">'+
    '<div class="analysis-plan planrow"><div><small class="mut">Game plan</small><b>'+o(name||"Plan unclear")+'</b>'+
    (planDetail?'<p class="analysis-plan-evidence">'+o(planDetail)+'</p>':"")+'</div></div>'+
    '<div class="analysis-mana">'+jr(lands,"anlands",true)+
    (odds?'<p class="analysis-opening"><strong>'+odds+'</strong> chance of 0 or 1 land option in seven cards before mulligans.</p>':"")+
    '<details class="analysis-disclosure"><summary>See land cards</summary>'+analysisEvidenceCards(analysisComponentRows(analysisEvidenceView(run,deck),"mana").filter(row=>bt(row.c)||row.c.mdfcLand||
      row.c.layout==="modal_dfc"&&/\bLand\b/.test(er(row.c))),"snapshot-lands")+'</details></div>'+
    analysisSnapshotEvidence(run,deck)+'</div></section>';
}
function scoreWordmark(){
  return '<img src="brand/evercraft-wordmark-ivory.svg" width="1203" height="231" alt="EverCraft"> <span>Score</span>';
}
const analyzerBetaEnabled=true;
document.addEventListener("toggle",async event=>{
  const panel=event.target;
  if(!analyzerBetaEnabled||panel.id!=="analyzer-beta"||!panel.open||!E)return;
  const deck=E;
  const root=panel.querySelector(".analyzer-beta-result");
  if(!root||root.childElementCount)return;
  try {
    const {mountAnalyzerBeta}=await import("./score-lab/analyzer-beta.mjs?v=plan-beta-1");
    if(!panel.isConnected||!panel.open||deck!==E||Ht(deck)!=="current")return;
    const run=deck.runs?.at(-1);
    if(!run?.manual||run.incomplete||run.from!=="engine")return;
    const commanders=new Set(Ae(deck));
    const entries=$s(deck.cards,deck).map(card=>({card,qty:1,board:"main",commander:commanders.has(card.name)}));
    mountAnalyzerBeta(root,entries,run.bracket,deck.planOk?deck.plan:run.engine?.plan?.id||"");
  }catch{
    root.textContent="Analyzer beta is unavailable for this run.";
  }
},true);
function analysisScoreTitle(){
  return '<h1 id="analysis-score-title" class="score-wordmark">'+scoreWordmark()+'</h1>';
}
function yd(){
  const deck=E;
  const header=ae({back:"#/deck/"+deck.id,backLabel:"Overview",title:"Analysis",sub:o(deck.name)});
  const entering=ot.entryDeck===deck.id;
  const run=ue(),state=Ht();
  const a=state==="current"&&run?ia():null;
  if(entering&&!a){
    return header+'<main class="screen analysis-screen" aria-busy="true"><section class="sec dial analysis-summary analysis-entering">'+
      '<div class="analysis-summary-head">'+analysisScoreTitle()+'</div><div class="analysis-hero-body">'+
      '<div class="analysis-score-stage"><span class="analysis-score-placeholder" aria-hidden="true"></span></div>'+
      '<div class="analysis-result"><div class="analysis-bracket"><span class="analysis-bracket-number n">—</span>'+
      '<span class="analysis-bracket-copy"><b>Assessed bracket</b></span></div></div></div>'+
      '<div class="analysis-meta"><span class="evald" role="status">Calculating score…</span></div></section></main>';
  }
  if(!a){
    const title=state==="invalid"?"Deck needs attention":state==="stale"?"Analysis out of date":"Analyze your deck";
    const intro=state==="none"?'<p class="prose">See your deck’s score, assessed bracket, and the roles its cards play.</p>':
      state==="stale"&&run?.engine?.scoreEvidence?.version!==currentScoreModel?
        '<p class="prose">Run analysis to score this deck with the updated model. Your earlier score stays in History.</p>':"";
    return header+'<main class="screen analysis-screen"><section class="sec analysis-entry"><div class="analysis-group analysis-entry-panel">'+
      '<span class="analysis-entry-icon" aria-hidden="true">'+m.chart+'</span><h1>'+title+'</h1>'+intro+Vt()+
      '</div></section><section class="sec"><h2 class="h3">Mana base</h2><div class="analysis-group analysis-mana">'+
      jr(kn(Ve(deck.cards,deck)),"anlands",true)+'</div></section>'+se+'</main>';
  }
  const completion=ot.running?"Recalculating…":analysisCompletion?.id===deck.id&&analysisCompletion.at===run.at?analysisCompletionMarkup():analysisReveal?.id===deck.id?"Score calculated · Revealing result…":"";
  const primaryBracketReason=a.bracketReasons?.[0];
  const bracketHint=primaryBracketReason?.label==="Game Changers"&&primaryBracketReason.cards?.length?
    primaryBracketReason.cards.length+(primaryBracketReason.cards.length===1?" Game Changer":" Game Changers"):
    primaryBracketReason?.label||"See the assessment";
  const method=a.engine?'<button type="button" class="link analysis-method" data-a="scoreinfo">How it’s scored</button>':dr(run);
  const hero='<section class="sec dial analysis-summary'+(entering?' analysis-entering':'')+'" aria-labelledby="analysis-score-title">'+
    '<div class="analysis-summary-head">'+analysisScoreTitle()+method+'</div>'+
    '<div class="analysis-hero-body"><div class="analysis-score-stage">'+analysisDial(a.score,deck,ot.running)+'</div>'+
    '<div class="analysis-result"><p class="analysis-hero-plan"><small class="analysis-eyebrow">Deck strategy</small><strong>'+o((a.engine?commanderPlanPresentation(a,run).name:a.planLabel)||"Plan unclear")+'</strong></p><button type="button" class="analysis-bracket" data-a="analysisbracket">'+
    '<span class="analysis-bracket-number n" id="anbracket">'+a.bracket+'</span>'+
    '<span class="analysis-bracket-copy"><b>Assessed bracket</b><small>'+o(bracketHint)+'</small></span>'+
    '<span class="analysis-chevron" aria-hidden="true"></span></button>'+
    '</div></div><div class="analysis-upgrades"><a class="btn pri" href="#/upgrades/'+deck.id+'">'+m.swap+'<span>Find Upgrades</span></a>'+
    '<button type="button" class="btn" id="analysis-rerun" data-a="analyze"'+(ot.running?' disabled':'')+'>'+m.chart+
    '<span>'+(ot.running?"Analyzing…":"Run again")+'</span></button></div>'+
    '<div class="analysis-meta"><p class="evald">'+run.count+' cards analyzed <span aria-hidden="true">·</span> <span class="when">'+o(Oe(run.at))+'</span></p>'+
    '<div class="analysis-completion" id="analysis-completion" role="status">'+completion+'</div></div>'+
    (a.engine?.scoreEvidence?.parts?.length?'<div class="analysis-feedback-slot"><button type="button" class="link analysis-feedback-entry" data-a="analysisfeedback"'+(ot.running||analysisReveal?.id===deck.id?' disabled':"")+'>Give analysis feedback</button></div>':"")+
    (a.incomplete?'<p class="analysis-coverage">Card data was incomplete for this run.</p>':"")+
    (run.swing?'<p class="swing">'+m.warn+o(run.swing.msg)+'</p>':"")+'</section>';
  const beta=analyzerBetaEnabled&&run.manual&&run.from==="engine"&&!run.incomplete?'<section class="sec"><details class="analysis-disclosure" id="analyzer-beta"><summary>Explore Analyzer beta</summary><div class="analysis-group analyzer-beta-result"></div></details></section>':"";
  return header+'<main class="screen analysis-screen">'+hero+
    (a.engine?analysisInsights(run,a)+analysisSnapshot(a,run,deck):Ii(a))+deckSynergyEvidence(run,deck)+
    (a.engine?md(a):'<section class="sec"><h2 class="h3">Five parts of the score</h2>'+aa.map(function(l){var c=a.sections[l[0]];return'<div class="psec box"><div class="ph"><b>'+l[1]+'</b><span class="n">'+c.v.toFixed(1)+'<small>/20</small></span></div><div class="pbar"><i style="width:'+c.v*5+'%"></i></div><p>'+o(c.finding)+"</p><details><summary>Evidence</summary>"+wd(a,l[0])+"</details></div>"}).join("")+'</section><section class="sec"><h2 class="h3">Mana</h2>'+jr(a.lands,"anlands")+'<p class="credit">About '+a.rec+" effective lands suits an average mana value of "+a.avg.toFixed(2)+'.</p></section><section class="sec" id="bracket"><h2 class="h3" tabindex="-1">Why Bracket '+a.bracket+'?</h2><ul class="why2">'+a.bwhy.map(function(l){return"<li>"+o(l)+"</li>"}).join("")+a.missing.map(function(l){return'<li class="warn">'+o(l)+" The bracket is marked Incomplete.</li>"}).join("")+"</ul>"+(a.gc.length?'<div class="gcrow">'+a.gc.map(function(l){var c=rt.filter(function(u){return u.n===l})[0];return c?'<button data-card="'+c.s+'" data-ctx="gc" aria-label="Open '+o(l)+'">'+be(c)+'<span class="gccap">GC \xB7 '+o(l.split(",")[0])+"</span></button>":""}).join("")+"</div>":"")+'<p class="credit"><a class="link bracket-guide-link" href="#/guide/brackets">Commander Brackets Guide</a> \xB7 combos from Commander Spellbook, checked '+o(N.combosChecked)+" for the bundled cards.</p></section>")+analysisHistory(deck)+beta+'<details class="analysis-credits"><summary>Data sources and app information</summary>'+se+'</details></main>';
}
var kd={flow:["ramp","draw","tutor"],plan:null,win:["finisher","anthem","drain","altwin"],inter:["removal","counter","wipe","wipe1","stax"],res:["protection","recursion","rebuild"]};function wd(e,t){var n=kd[t]||Object.keys((ce[e.plan]||ce.midrange).jobs);return n.filter(function(a){return e.jobCards[a]&&e.jobCards[a].length}).map(function(a){return'<p class="evh">'+_e[a]+" \xB7 "+e.jobCards[a].length+'</p><div class="evl">'+e.jobCards[a].map(function(r){var s=rt.filter(function(i){return i.n===r})[0];return s?'<button class="chip btnchip" data-card="'+s.s+'" data-ctx="ev">'+o(r.split(" // ")[0])+"</button>":""}).join("")+"</div>"}).join("")||'<p class="mut">Nothing in the list does this job.</p>'}var Y={key:null,res:null,goal:"all",budget:h.prefs.budget??null,all:!1,batch:[],preview:null,focus:null};function Ui(e){var t={},n=[];return N.cands.map(function(a){return N.cards[a]}).concat(e&&e.id==="gandalf"?[]:xa()).forEach(function(a){a&&!t[a.s]&&(t[a.s]=1,n.push(a))}),n}function pt(e){if(e=e||E,!e||Ht(e)!=="current")return null;var t=Hl(e);if(t&&t.valid)return t;var n=de(e.cards,e);if(!n.ok)return{valid:!1,fix:n.fix};var a=Ve(e.cards,e),r={noInfinite:h.prefs.noInfinite,target:ue(e).bracket,budget:Y.budget,protect:e.protect||[]},s=wn(a,Ae(e))+"|"+(e.plan||"")+"|"+JSON.stringify(r)+"|"+Gi().v+"|"+Ui(e).length+"|"+(G?1:0);if(jn[s])return jn[s];var i=Gi().gen(a,Ae(e),Ui(e),r,{plan:e.plan||null,combos:En(e.cards)});return i.feed=i.valid?su(e,i):[],jn[s]=i,i}var jn={};function Gi(){var e=window.EvercraftUpgradeEngine;return e&&typeof e.genUpgrades=="function"?{gen:e.genUpgrades,v:"ext:"+(e.version||"?")}:{gen:sr,v:gt}}var Cd={"smothering-tithe>kindred-judgment":"Makes a Treasure whenever an opponent draws a card and doesn\u2019t pay two mana, which your token doublers and payoffs can use. Kindred Judgment is a one-shot typal wipe and doesn\u2019t make tokens or help the flash-token plan.","bennie-bracks-zoologist>galadriels-dismissal":"Draws a card at the end of any turn you made a token, which this list does often. Galadriel\u2019s Dismissal phases a creature out for a turn, or a whole team if you pay the kicker, and doesn\u2019t add to the token plan.","bennie-bracks-zoologist>galadriel-s-dismissal":"Draws a card at the end of any turn you made a token, which this list does often. Galadriel\u2019s Dismissal phases a creature out for a turn, or a whole team if you pay the kicker, and doesn\u2019t add to the token plan.","archivist-of-oghma>belladonna-took":"Flashes in and draws a card, and gains a life, whenever an opponent searches their library. Belladonna Took already turns the first three tokens each turn into life, a card, and counters, and the list has other token payoffs doing similar work.","idol-of-oblivion>windcrag-siege":"Draws a card every turn you make a token, and later becomes a 10/10. Windcrag Siege\u2019s Mardu mode only copies attack triggers, which Kaalia already gets.","morbid-opportunist>armageddon":"Draws a card the first time another creature dies each turn, which this list does through combat and removal. Armageddon destroys all lands, including yours, and doesn\u2019t support the cheat-attack plan.","skullclamp>rogues-gloves":"Equips for one mana and draws two cards whenever that creature dies, a cheap way to turn combat and chump blocks into cards. Rogue\u2019s Gloves only draws when the equipped creature deals combat damage to a player.","loran-of-the-third-path>unholy-annex":"Destroys an artifact or enchantment when it enters, and can tap to have you and an opponent each draw a card. Unholy Annex draws at your end step but makes you lose 2 life each time unless you control a Demon.","loran-of-the-third-path>unholy-annex-ritual-chamber":"Destroys an artifact or enchantment when it enters, and can tap to have you and an opponent each draw a card. Unholy Annex draws at your end step but makes you lose 2 life each time unless you control a Demon.","selfless-spirit>galadriels-dismissal":"Can be sacrificed to give your creatures indestructible for a turn, which protects Kaalia and the creatures she cheats in. Galadriel\u2019s Dismissal phases a creature out for a turn, or a whole team if you pay the kicker.","selfless-spirit>galadriel-s-dismissal":"Can be sacrificed to give your creatures indestructible for a turn, which protects Kaalia and the creatures she cheats in. Galadriel\u2019s Dismissal phases a creature out for a turn, or a whole team if you pay the kicker.","cemetery-reaper>pact-of-the-serpent":"Gives your other Zombies +1/+1 and can exile a creature card from a graveyard to make a Zombie token, which this sacrifice plan can use again. Pact of the Serpent is a one-shot spell that makes a player draw cards equal to their creatures of a chosen type and lose that much life.","warren-soultrader>sting-the-glinting-dagger":"Pays one life and a creature to make a Treasure, which this Zombie-sacrifice list can repeat. Sting gives one creature a power boost, haste, and a combat untap, and doesn\u2019t feed the sacrifice plan.","ashnods-altar>throne-of-the-god-pharaoh":"Sacrificing a creature adds two colorless mana, which this list can spend on Gisa and more Zombies. Throne of the God-Pharaoh drains opponents from your tapped creatures at the end step, but it doesn\u2019t make or sacrifice tokens.","gray-merchant-of-asphodel>crypt-ghast":"Hits every opponent for your devotion to black when it enters and gains you that much life, a direct payoff for a black Zombie list. Crypt Ghast adds extra black from Swamps and a little Extort drain, but it doesn\u2019t close a game the way the devotion drain does."};function Ed(e){var t=(e.inC&&e.inC.s||"")+">"+(e.out&&e.out.s||"");return Cd[t]||""}function Sd(e){return e=String(e||""),/\{[TQWUBRG0-9CXYZ]+\}|•\s|\n/.test(e)||/:\s*"/.test(e)}function xd(e){function t(n,a){if(!n)return"";var r=[];return n.faces&&n.faces.length&&n.faces.forEach(function(s){s.ot&&r.push((n.faces.length>1&&s.n?s.n+`
`:"")+s.ot)}),!r.length&&n.ot&&r.push(n.ot),r.length?'<p class="prose ot"><b>'+o(a)+" \xB7 "+o(n.n)+"</b><br>"+o(r.join(`

`)).replace(/\n/g,"<br>")+"</p>":""}return t(e.inC,"IN")+t(e.out,"OUT")}function Ge(e){if(e.engine&&ue(E)?.evidence)return{why:e.evidence||e.fw||"See the cited card text.",trade:upgradeSwapTrade(e,ue(E),E),inter:[],verified:e.checked};var t=Ed(e);if(t)return{why:t,trade:e.ft||"",inter:[],verified:e.checked};if(e.fw&&!Sd(e.fw))return{why:e.fw,trade:e.ft,inter:[],verified:e.checked};var n=Ce(e.inC).filter(function(p){return Ce(e.out).indexOf(p)<0&&_e[p]}),a=Ce(e.out).filter(function(p){return Ce(e.inC).indexOf(p)<0&&_e[p]}),r=Li(),s=r?r.jobCards:{},i=[],l=E.cmd.indexOf("gandalf-the-white")>-1,c=String(e.inC.tl);Ce(e.inC).indexOf("token")>-1&&(s.doubler||[]).length&&i.push(ne(s.doubler.slice(0,3).map(function(p){return p.split(",")[0].split(" // ")[0]}))+" multiply its tokens"),Ce(e.inC).indexOf("doubler")>-1&&(s.token||[]).length&&i.push("it doubles the tokens from "+ne(s.token.slice(0,2).map(function(p){return p.split(",")[0]}))),l&&(/Legendary/.test(c.split("//")[0])||/Artifact/.test(c.split("//")[0]))&&!/Instant/.test(c)&&i.push("Gandalf lets you cast it at instant speed because it\u2019s "+(/Legendary/.test(c)?"legendary":"an artifact")),Ce(e.inC).indexOf("recursion")>-1&&(s.protection||[]).length&&i.push("it brings back what a wipe takes, alongside "+ne((s.recursion||[]).slice(0,2).map(function(p){return p.split(",")[0].split(" // ")[0]})||["nothing else"])),n.indexOf("altwin")>-1&&n.indexOf("finisher")>-1&&(n=n.filter(function(p){return p!=="finisher"}));var u=(n.length?"Adds "+ne(n.map(function(p){return _e[p].toLowerCase()}))+" for "+$t[e.sec]+". ":"Does the same job better for "+$t[e.sec]+". ")+(i.length?i[0].charAt(0).toUpperCase()+i[0].slice(1)+".":""),d=a.length?"You give up "+e.out.n.split(",")[0]+"\u2019s "+ne(a.map(function(p){return _e[p].toLowerCase()}))+".":"Little lost: "+e.out.n.split(",")[0]+" does a job the deck already covers.",f=(e.inC.mv||0)-(e.out.mv||0);return f&&(d+=" Mana value "+(f>0?"+":"\u2212")+Math.abs(f)+"."),{why:u,trade:d,inter:i}}function Fr(swap){
  const incoming=quoteUSD(recommendationQuote(swap.inC)),outgoing=pn(swap.out);
  return [incoming,outgoing].every(price=>price!=null&&price!==""&&Number.isFinite(Number(price)))?
    Number(incoming)-Number(outgoing):null;
}function _r(e){return!e.preview&&(!e.released||new Date(e.released)<=new Date)}const upgradeFocusRoles={
  consistent:["ramp","draw","tutor"],
  recover:["protection","recursion","rebuild"],
  win:["anthem","finisher","drain","altwin"],
  interact:["counter","removal","wipe","wipe1","stax"]
};
const recommendationFocusCache=new WeakMap();
function recommendationFocuses(card){
  const cached=recommendationFocusCache.get(card);
  if(cached)return cached;
  const faces=card.faces?.map(face=>face.ot??face.oracle_text).filter(Boolean);
  const text=(faces?.join("\n")||card.ot||card.oracle_text||"").replace(/\([^)]*\)/g,"");
  const roles=new Set(Sl({
    tl:card.tl||card.type_line,ot:text,kw:card.kw||card.keywords,layout:card.layout,mv:card.mv??card.cmc
  }));
  const recovery=/\b(?:return|put) [^.\n]*\bfrom (?:your|a|any) graveyard[^.\n]*\b(?:battlefield|your hand)|\bwhen [^.\n]*dies[^.\n]*return [^.\n]*battlefield/i;
  if(recovery.test(text))roles.add("recursion");
  if(roles.has("rebuild")&&!/create (?:two|three|four|five|six|seven|eight|nine|ten|X|that many|\d+) [^.\n]*tokens?|create [^.\n]*tokens? for each/i.test(text))roles.delete("rebuild");
  if(roles.has("drain")&&!/\b(?:opponent|opponents|each player|target player)\b[^.\n]*\bloses? [^.\n]*life|\bloses? [^.\n]*life[^.\n]*\bfor each opponent/i.test(text))roles.delete("drain");
  const focuses=Object.keys(upgradeFocusRoles).filter(focus=>upgradeFocusRoles[focus].some(role=>roles.has(role)));
  recommendationFocusCache.set(card,focuses);
  return focuses;
}
function recommendationQuote(card,refresh=false){
  const subject=priceSubject(card);
  const exact=resolvePrice(subject,{refresh});
  if(exact)return exact;
  const amount=card?.priceEstimate?priceNumber(card.usd):null;
  return amount==null?null:{amount,currency:"USD",kind:"estimate",label:"Estimate · catalog printing, finish may vary"};
}
function recommendationPrice(card){
  const slug=nt(card.name);
  const known=ee(slug)||te[slug];
  const quote=known&&recommendationQuote(known);
  if(quote?.currency==="USD")return quote.amount;
  return priceNumber(card.price);
}
function recommendationPriceMarkup(card){
  return livePriceMarkup(card,null,null,{recommendation:true});
}
function matchesUpgradeFilters(swap,settings=Y){
  const price=quoteUSD(recommendationQuote(swap.inC));
  const {budget,goal}=settings;
  if(budget!=null&&!(price!=null&&price!==""&&Number.isFinite(Number(price))&&Number(price)>=0&&Number(price)<=budget))return false;
  if(goal==="all")return true;
  if(!swap.engine)return rr[goal]?.secs.includes(swap.sec)??false;
  return goal==="plan"?!!swap.planFit:recommendationFocuses(swap.inC).includes(goal);
}
I["upgrade-page"]=function({page}){
  const next=Number(page);
  if(!Number.isInteger(next)||next<0||!upgradeSwapPage(pt(),Y,next).swaps.length)return;
  Y.page=next;
  H(true);
  const heading=document.getElementById("upgrade-swaps-heading");
  heading?.focus({preventScroll:true});
  heading?.scrollIntoView({block:"start"});
};
let expandedSynergyDeck=null;
const visibleSynergyRows=new WeakMap();
I["synergy-more"]=function(){
  const run=ue(E);
  if(!run)return;
  visibleSynergyRows.set(run,(visibleSynergyRows.get(run)||24)+24);
  H(true);
};
const recommendationArtKey="evercraft.recommendation-art.v1";
const recommendationArt=new Map();
try{
  const saved=JSON.parse(localStorage.getItem(recommendationArtKey)||"[]");
  for(const [slug,art] of saved.slice(-96)){
    if(typeof slug==="string"&&typeof art?.large==="string"&&art.large.startsWith("https://cards.scryfall.io/")){
      recommendationArt.set(slug,art);
    }
  }
}catch(error){}
function rememberRecommendationArt(card){
  if(!card.remote?.large?.startsWith("https://cards.scryfall.io/"))return;
  const {normal,large,small}=card.remote;
  recommendationArt.delete(card.s);
  recommendationArt.set(card.s,{normal,large,small,sid:card.sid});
  if(recommendationArt.size>96)recommendationArt.delete(recommendationArt.keys().next().value);
}
function saveRecommendationArt(){
  try{
    const snapshot=JSON.stringify([...recommendationArt]);
    if(localStorage.getItem(recommendationArtKey)!==snapshot)localStorage.setItem(recommendationArtKey,snapshot);
  }catch(error){}
}
const synergyArtRequests=new Map();
const resolvedSynergyCards=new Map();
const synergyStubs=new Map();
function synergyCard(name){
  const slug=nt(name);
  let card=resolvedSynergyCards.get(slug)||ee(slug)||synergyStubs.get(slug);
  if(!card){
    card=Cn(name);
    synergyStubs.set(slug,card);
    if(synergyStubs.size>2400)synergyStubs.delete(synergyStubs.keys().next().value);
  }
  const cached=recommendationArt.get(slug);
  return cached&&!card?.sid&&!card?.remote?.normal&&!N.cards[slug]?
    {...card,sid:cached.sid,remote:cached}:card;
}
function refreshSynergyViewer(name){
  if(!L.ctx?.synergyIndex||!document.querySelector(".viewer"))return;
  const index=L.ctx.synergyIndex.get(nt(name));
  if(index==null||Math.abs(index-L.i)>3)return;
  const card=synergyCard(name);
  if(L.list[index]!==card){
    L.list[index]=card;
    ba(false);
    if(index===L.i)Xt();
  }
}
const synergyPrintingDetails=new Map();
function synergyPrintingId(card){
  return upgradeImage(card)?.match(/\/([0-9a-f-]{36})\.jpg(?:[?#]|$)/i)?.[1]||card.sid;
}
function synergyDisplayPrice(card){
  const id=synergyPrintingId(card);
  return !ge(card)&&exactArtworkPrinting(id)&&id!==card.sid?null:pn(card);
}
function loadSynergyPrintingDetails(card){
  if(ge(card)||hl(card))return;
  const id=synergyPrintingId(card);
  if(!exactArtworkPrinting(id)||synergyPrintingDetails.has(id))return;
  const request=Ee("https://api.scryfall.com/cards/"+id).then(raw=>{
    if(raw.id!==id||!isPaperPrintingFor(raw,card.oid||raw.oracle_id)||nt(raw.name)!==nt(card.n)){
      throw new Error("Printing identity mismatch");
    }
    const exact=Wt(raw);
    const detailed={...card,sid:id,set:exact.set,setName:exact.setName,cn:exact.cn,
      layout:exact.layout,faces:exact.faces,remoteBack:exact.remoteBack,fin:exact.fin,
      tcg:exact.tcg,tcgE:exact.tcgE,purchase:exact.purchase,uri:exact.uri,usd:Hr(raw,exact.fin[0])};
    resolvedSynergyCards.set(nt(card.n),detailed);
    if(!L.ctx?.synergy||!document.querySelector(".viewer"))return;
    let active=false;
    L.list.forEach((entry,index)=>{
      if(entry.s!==card.s||ge(entry)||synergyPrintingId(entry)!==id)return;
      L.list[index]=detailed;
      active=active||index===L.i;
    });
    if(active){
      const keepCartFocus=document.activeElement?.id==="vtcg";
      Xt();
      if(keepCartFocus)document.getElementById("vtcg")?.focus({preventScroll:true});
    }
  }).catch(()=>synergyPrintingDetails.delete(id));
  synergyPrintingDetails.set(id,request);
}
function synergyArtSources(card,deck){
  const printing=deck&&deck!==E?deck.pr?.[card.s]:ge(card);
  if(printing)return [...new Set([printing.large,We(printing.id,"large"),printing.normal,
    We(printing.id,"normal"),We(printing.id,"small")].filter(Boolean))];
  const bundled=bundledUpgradeArtwork(card,deck);
  const primary=upgradeImage(card,deck);
  if(!primary)return [];
  const resolved=te[card.s];
  const known=card.remote?.normal||card.sid||N.cards[card.s]?card:
    resolved?.remote?.normal||resolved?.sid?resolved:null;
  const normal=known?Te(known,false,deck):null;
  const cached=recommendationArt.get(card.s);
  const id=upgradeArtworkPrinting(card,primary);
  const same=url=>!id||!url?.startsWith("https://cards.scryfall.io/")||
    (url.includes("/front/")&&url.includes("/"+id+"."));
  const cachedVariants=id&&cached?.large.includes("/"+id+".")?[cached.normal,cached.small]:[];
  return [...new Set([primary,normal,id&&We(id,"normal"),known?.remote?.small,
    ...cachedVariants,id&&We(id,"small"),bundled?.thumb?"data:image/webp;base64,"+bundled.thumb:null]
    .filter(url=>url&&same(url)))];
}
function synergyThumbnailSources(card,deck){
  const printing=deck&&deck!==E?deck.pr?.[card.s]:ge(card);
  const bundled=bundledUpgradeArtwork(card,deck);
  if(bundled?.thumb)return ["data:image/webp;base64,"+bundled.thumb];
  const primary=upgradeImage(card,deck);
  const id=printing?.id||upgradeArtworkPrinting(card,primary);
  if(exactArtworkPrinting(id)){
    const small=[printing?.small,card.remote?.small,recommendationArt.get(card.s)?.small]
      .find(url=>url?.startsWith("https://cards.scryfall.io/small/front/")&&url.includes("/"+id+"."));
    return [...new Set([small,We(id,"small"),We(id,"normal")].filter(Boolean))];
  }
  const local=primary&&!/^https?:/.test(primary)?Is(primary):null;
  return [...new Set([local,primary].filter(Boolean))];
}
const synergyExactLookups=new Map();
const synergyLookupBackoff=new Map();
function lookupSynergyCard(name,{persistArt=true,urgent=false}={}){
  const slug=nt(name);
  if(synergyExactLookups.has(slug))return synergyExactLookups.get(slug);
  if(!urgent&&Date.now()<(synergyLookupBackoff.get(slug)||0))
    return Promise.reject(new Error("Art lookup cooling down"));
  const request=Io(name).then(card=>{
    if(!upgradeImage(card))throw new Error("No artwork for exact card");
    resolvedSynergyCards.set(slug,card);
    rememberRecommendationArt(card);
    if(persistArt)saveRecommendationArt();
    synergyLookupBackoff.delete(slug);
    return card;
  }).catch(error=>{
    synergyLookupBackoff.set(slug,Date.now()+5000);
    if(synergyLookupBackoff.size>200)synergyLookupBackoff.delete(synergyLookupBackoff.keys().next().value);
    throw error;
  }).finally(()=>synergyExactLookups.delete(slug));
  synergyExactLookups.set(slug,request);
  return request;
}
function prepareSynergyCards(names,onReady){
  const pending=[...new Set(names)].filter(name=>!upgradeImage(synergyCard(name))&&
    !synergyArtRequests.has(name)&&Date.now()>=(synergyLookupBackoff.get(nt(name))||0));
  for(let index=0;index<pending.length;index+=24){
    const batch=pending.slice(index,index+24);
    const requests=new Map(batch.map(name=>[importNameKey(name),name]));
    const done=new Map();
    for(const name of batch){
      const promise=new Promise(resolve=>done.set(name,resolve));
      synergyArtRequests.set(name,promise);
    }
    const finish=(name,card)=>{
      const resolve=done.get(name);
      if(!resolve)return;
      done.delete(name);
      synergyArtRequests.delete(name);
      resolve(card);
    };
    Ee("https://api.scryfall.com/cards/collection",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({identifiers:batch.map(name=>({name}))})
    }).then(response=>{
      for(const item of response.data||[]){
        if(!paperCardIdentity(item))continue;
        const name=importCardKeys(item).map(key=>requests.get(key)).find(Boolean);
        if(!name||!done.has(name))continue;
        const card=Wt(item);
        if(!card.remote?.normal&&!card.remote?.large&&!card.remote?.small)continue;
        te[card.s]=card;
        resolvedSynergyCards.set(nt(name),card);
        rememberRecommendationArt(card);
        finish(name,card);
      }
    }).catch(()=>{}).then(async()=>{
      // Successful rows start painting immediately; a slow exact fallback cannot stall other rows.
      await Promise.allSettled([...done.keys()].map(async name=>{
        const card=await lookupSynergyCard(name,{persistArt:false}).catch(()=>null);
        finish(name,card);
      }));
      saveRecommendationArt();
    });
  }
  return Promise.all(names.map(async name=>{
    const card=await synergyArtRequests.get(name)||synergyCard(name);
    onReady?.(name,card);
    return card;
  }));
}
async function loadSynergyArt(card,deck,priority){
  const sources=synergyThumbnailSources(card,deck);
  const ready=sources.find(Ps);
  if(ready)return ready;
  for(const url of sources)try{await bn(url,priority);return url}catch(error){}
  return null;
}
const synergyWarmupKeys=new WeakMap();
function warmSynergyArt(deck){
  const run=ue(deck);
  if(!run||navigator.connection?.saveData)return;
  const names=filteredSynergyCandidates(deck).slice(0,8).map(candidate=>candidate.name);
  const key=names.join("|");
  if(!key||synergyWarmupKeys.get(run)===key)return;
  synergyWarmupKeys.set(run,key);
  const requests=[];
  // Warm thumbnails for the first group and only two full images for an immediate viewer open.
  const full=new Set(names.slice(0,2));
  prepareSynergyCards(names,(name,card)=>{
    requests.push(loadSynergyArt(card,deck));
    if(full.has(name))Zn(synergyArtSources(card,deck).slice(0,1));
  }).then(()=>Promise.allSettled(requests))
    .then(results=>{
      if(results.some(result=>!result.value)&&synergyWarmupKeys.get(run)===key)synergyWarmupKeys.delete(run);
    });
}
function renderSynergyRowArt(button,card=synergyCard(button.dataset.synergyName),priority=false){
  const image=button.querySelector(".synergy-row-art");
  if(!image)return Promise.resolve(false);
  const request={};
  image.artworkRequest=request;
  return loadSynergyArt(card,E,priority).then(url=>{
    if(!image.isConnected||image.artworkRequest!==request||!url)return false;
    image.src=url;
    image.hidden=false;
    if(L.ctx?.synergy&&!L.tileArt?.has(card.s))L.tileArt?.set(card.s,url);
    return true;
  });
}
function synergyCandidateRows(candidates){
  return candidates.map(candidate=>{
    const card=synergyCard(candidate.name);
    const name='<b>'+o(candidate.name)+'</b>'+(candidate.preview?' <span class="iris">Preview</span>':"");
    const text='<span class="fr-t">'+name+'<small>'+o(candidate.oracle)+'</small><small class="synergy-price">'+recommendationPriceMarkup(candidate.filterCard)+'</small></span>';
    const ready=synergyThumbnailSources(card).find(url=>Ps(url)||url.startsWith("data:image/"));
    return '<li><button class="frow" data-card="'+o(card.s)+'" data-ctx="synergy" data-synergy-name="'+o(candidate.name)+'">'+
      '<img class="synergy-row-art" alt="" width="42" height="59" decoding="async"'+(ready?' src="'+o(ready)+'"':' hidden')+'>'+text+m.next+'</button></li>';
  }).join("");
}
function synergySummary(count){
  var symbol=D+'<path d="m12 3 8 5-8 5-8-5 8-5Zm-8 10 8 5 8-5m-16 5 8 5 8-5"/></svg>';
  return '<summary><span class="synergy-summary-icon">'+symbol+'</span><span class="synergy-summary-title">Best Synergies</span>'+
    (count?'<span class="synergy-summary-count" aria-label="'+count+' deck-specific matches">'+count+'</span>':"")+m.down+'</summary>';
}
function filteredSynergyCandidates(deck){
  const run=ue(deck);
  return run?.engine?.synergyEvidenceVersion===2?analysisSynergyFits(deck,run).filter(candidate=>{
    return matchesUpgradeFilters({engine:true,inC:candidate.filterCard,planFit:candidate.planFit});
  }):[];
}
function synergyCandidatesMarkup(deck){
  const candidates=filteredSynergyCandidates(deck);
  const count=candidates.length;
  const limit=visibleSynergyRows.get(ue(deck))||24;
  return '<details class="psec box synergy-candidates"'+(expandedSynergyDeck===deck.id?" open":"")+'>'+synergySummary(count)+
    (count?'<ul class="flist">'+synergyCandidateRows(candidates.slice(0,limit))+'</ul>'+
      (count>limit?'<button class="btn sm wide" data-a="synergy-more">Show more ('+(count-limit)+')</button>':""):'<p class="credit">No checked synergies match these filters yet.</p>')+'</details>';
}
let disconnectSynergyArt;
function bindSynergyArt(){
  const section=document.querySelector(".synergy-candidates");
  const rows=[...section?.querySelectorAll("[data-synergy-name]")||[]];
  if(!rows.length)return;
  const deck=E, jobs=new WeakMap();
  const byName=new Map(rows.map(row=>[row.dataset.synergyName,row]));
  function prepareRows(buttons,priority=false){
    const pending=buttons.filter(button=>{
      const state=jobs.get(button);
      return !state||Date.now()>=state.retry;
    });
    if(!pending.length)return;
    for(const row of pending)jobs.set(row,{retry:Infinity});
    prepareSynergyCards(pending.map(row=>row.dataset.synergyName),(name,card)=>{
      const row=byName.get(name);
      if(!row?.isConnected||E!==deck)return;
      refreshSynergyViewer(name);
      renderSynergyRowArt(row,card,priority).then(ok=>{
        if(!ok)jobs.set(row,{retry:Date.now()+2500});
      });
    });
  }
  let observer;
  const reconnect=()=>{
    if(section.isConnected&&section.open){
      for(const row of rows)if(row.querySelector("img")?.hidden)jobs.delete(row);
      warmNearby();
    }
  };
  disconnectSynergyArt=()=>{
    observer?.disconnect();
    window.removeEventListener("online",reconnect);
  };
  function warmNearby(){
    const screen=section.closest(".screen");
    const bounds=screen?.getBoundingClientRect();
    const nearby=bounds?rows.filter(row=>{
      const pos=row.getBoundingClientRect();
      return pos.bottom>bounds.top-600&&pos.top<bounds.bottom+900;
    }):rows.slice(0,10);
    prepareRows(nearby.slice(0,18),true);
    if(!globalThis.IntersectionObserver)return;
    observer?.disconnect();
    observer=new IntersectionObserver(entries=>{
      if(!section.isConnected)return;
      const near=entries.filter(entry=>entry.isIntersecting).map(entry=>entry.target);
      const visible=near.filter(row=>{
        const pos=row.getBoundingClientRect();
        return pos.bottom>screen.getBoundingClientRect().top&&pos.top<screen.getBoundingClientRect().bottom;
      });
      prepareRows(visible,true);
      prepareRows(near.filter(row=>!visible.includes(row)));
    },{root:screen,rootMargin:navigator.connection?.saveData?"160px 0px":"750px 0px"});
    rows.forEach(row=>observer.observe(row));
  }
  window.addEventListener("online",reconnect);
  section.addEventListener("toggle",()=>{
    if(!section.isConnected)return;
    if(section.open){expandedSynergyDeck=deck.id;warmNearby()}
    else{
      observer?.disconnect();
      if(expandedSynergyDeck===deck.id)expandedSynergyDeck=null;
    }
  });
  section.addEventListener("pointerdown",event=>{
    const row=event.target.closest("[data-synergy-name]");
    if(row)prepareRows([row],true);
  },{passive:true});
  if(section.open)warmNearby();
  else if(!navigator.connection?.saveData)prepareRows(rows.slice(0,5));
}
function Td(){
  const e=E,t=pt(),a=Y.goal;
  const run=ue(e);
  if(Y.pageRun!==run){Y.pageRun=run;Y.page=0}
  const page=Y.page||0;
  const {swaps:featured,more}=upgradeSwapPage(t,Y,page);
  if(Y.budget!=null&&t?.valid){
    activePriceBudget={deck:e.id,budget:Y.budget,key:priceBudgetKey(t,e)};
  }else activePriceBudget=null;
  const n=ae({back:"#/analysis/"+e.id,backLabel:"Analysis",title:"Upgrades",
    sub:t?.valid?(featured.length?featured.length+" suggested "+(featured.length===1?"swap":"swaps"):"No matching swaps"):"Analysis required"});
  if(!t?.valid)return n+'<main class="screen"><section class="sec">'+Vt()+'<p class="prose" style="margin-top:12px">Analyze the saved deck to see its recommended swaps.</p></section>'+se+"</main>";
  const repeatedCuts=new Set(featured.map(swap=>swap.out.s)).size<featured.length;
  const catalogCount=ue(e)?.engine?.recommendationCatalogCount||0;
  warmUpgradeArt(featured,e,true);
  if(more&&!navigator.connection?.saveData)warmUpgradeArt(upgradeSwapPage(t,Y,page+1).swaps,e,false);
  const pageHeading=page?"Swaps "+(page*5+1)+"–"+(page*5+featured.length):featured.length===5?"Top 5 swaps":"Suggested swaps";
  const pageControls='<div class="racts" style="margin-bottom:10px">'+
    (page>1?'<button class="btn sm" data-a="upgrade-page" data-page="'+(page-1)+'">Previous 5</button>':"")+
    (page?'<button class="btn sm" data-a="upgrade-page" data-page="0">Back to top 5</button>':"")+
    (more?'<button class="btn sm" data-a="upgrade-page" data-page="'+(page+1)+'">Show next 5</button>':"")+'</div>';
  function renderSwap(swap,index){return va(swap,index,t.base.bracket)}
  return n+'<main class="screen"><section class="sec" style="padding-top:12px"><div class="upf"><label class="upgrade-filter"><span>Focus</span><span class="sortsel"><select id="upgoal">'+
    [["all","All upgrades"],...Object.entries(rr).map(([key,goal])=>[key,goal.label])].map(function([key,label]){
      return '<option value="'+o(key)+'"'+(a===key?' selected':'')+'>'+o(label)+'</option>';
    }).join("")+'</select></span></label>'+
    '<label class="upgrade-filter"><span>Card budget</span><span class="sortsel"><select id="upbudget">'+
    [["","Any budget"],["5","Up to $5"],["20","Up to $20"],["50","Up to $50"]].map(function([value,label]){
      return '<option value="'+value+'"'+(String(Y.budget??"")===value?' selected':'')+'>'+label+'</option>';
    }).join("")+'</select></span></label></div>'+
    '<p class="credit upgrade-filter-note">Both lists use these filters. Budget uses the estimated price of each card added.</p>'+
    '<p class="credit upgrade-target">Analyzed at Bracket '+t.base.bracket+(h.prefs.noInfinite?" · Exclude known infinite combos":"")+'</p>'+
    '<p class="credit">'+(catalogCount?catalogCount.toLocaleString()+" Commander-legal paper cards in the analysis catalog":"Run analysis again to use the full catalog when it’s available.")+'</p>'+
    (repeatedCuts?'<p class="credit">Swaps that remove the same card are alternatives. Pick one per cut.</p>':"")+
    (Y.batch.length?Ad():"")+
    (featured.length?'<h2 class="h3" id="upgrade-swaps-heading" tabindex="-1" style="margin-top:14px">'+pageHeading+'</h2>'+pageControls+featured.map(renderSwap).join(""):'<p class="empty">'+(t.list.length?'No checked swaps match these filters.':'No score-improving swaps kept this deck’s protected cards, roles, and bracket. Browse Best Synergies below for cards that fit.')+'</p>')+
    synergyCandidatesMarkup(e)+"</section>"+se+"</main>"}
function Md(e){if(e.d==null||!isFinite(Number(e.d)))return"";var t=e.engine||e.feed?"EverCraft Score ":$t[e.sec]+" ",n=Number(e.d);return'<span class="'+(n>=0?"pos":"neg")+'">'+t+(n>=0?"+":"")+n.toFixed(1)+"</span>"}function va(swap,index,baseBracket){
  var reason=(swap.evidence||Ge(swap).why).trim();
  var summary=reason;
  var cut=swap.out,add=swap.inC;
  var key=cut.s+">"+add.s;
  var inBatch=Y.batch.includes(key);
  var preview=Se[add.s];
  var eager=index==null||index<5;
  var cutPrice=pn(cut),addPrice=quoteUSD(recommendationQuote(add));
  const deltaKey=E?.id+":"+key;
  priceDeltas.set(deltaKey,swap);
  if(priceDeltas.size>150)priceDeltas.delete(priceDeltas.keys().next().value);
  const price=upgradeValueDelta(swap);
  var after=swap.after?.bracket;
  var bracket=after==null?"Bracket unavailable":baseBracket===after?"Bracket "+after:"Bracket "+baseBracket+" → "+after;
  var score=Md(swap);
  function cardFigure(card,label,side,amount,status){
    return '<figure class="swap-side '+side+'"><span class="swap-direction">'+label+'</span><button type="button" data-card="'+o(card.s)+'" data-ctx="up" aria-label="Open '+o(card.n)+'">'+
      be(card,{eager:eager,pri:eager,upgrade:true})+'</button><figcaption><b>'+o(card.n)+'</b>'+(side==="swap-add"?recommendationPriceMarkup(card):livePriceMarkup(card,ge(card)))+(status?' · <span class="iris">'+o(status)+'</span>':"")+'</figcaption></figure>';
  }
  return '<article class="pair box swap-card'+(inBatch?" inb":"")+'" id="p-'+o(key)+'">'+
    '<div class="duel sm">'+cardFigure(cut,"Remove","swap-remove",cutPrice)+cardFigure(add,"Add","swap-add",addPrice,preview?.statusLabel)+'</div>'+
    '<p class="pwhy">'+o(summary)+'</p>'+
    (swap.engine&&ue(E)?.evidence?'<p class="credit swap-trade">'+o(upgradeSwapTrade(swap,ue(E),E))+'</p>':"")+
    '<div class="pmeta">'+score+'<span data-price-delta="'+o(deltaKey)+'">'+o(price)+'</span><span class="'+(swap.lowers?"swap-bracket-down":"")+'">'+o(bracket)+'</span></div>'+
    '<div class="swap-actions"><button class="btn pri" data-a="uppreview" data-p="'+o(key)+'">'+m.eye+'Preview swap</button>'+
    '<div class="swap-secondary"><button class="btn sm" data-a="updetail" data-p="'+o(key)+'">Details</button>'+
    '<button class="btn sm" data-a="upbatch" data-p="'+o(key)+'" aria-pressed="'+inBatch+'">'+(inBatch?m.check+"In batch":m.plus+"Add to batch")+'</button></div></div></article>';
}
function ga(e){var t=pt();if(!t?.valid)return null;var n=e.split(">"),a=(t.feed||[]).concat(t.list).filter(function(l){return l.out.s===n[0]&&l.inC.s===n[1]})[0];if(a)return a;var r=t.list.filter(function(l){return l.inC.s===n[1]})[0];if(r){var s=r.alts.filter(function(l){return l.out.s===n[0]})[0];if(s)return{inC:r.inC,out:s.out,d:s.d,after:s.after,sec:r.sec,lowers:s.after.bracket<t.base.bracket,alts:r.alts}}var i=t.top.filter(function(l){return l.out.s===n[0]&&l.inC.s===n[1]})[0];return i||null}function Ld(e){var t=Object.assign({},b.qty);return e.forEach(function(n){t[n.out.s]=(t[n.out.s]||0)-1,t[n.out.s]<=0&&delete t[n.out.s],t[n.inC.s]=1}),t}function Wi(e){var t={},n={},a=[];return e.forEach(function(r){t[r.out.s]&&a.push("Two swaps cut "+r.out.n+". Keep one."),n[r.inC.s]&&a.push(r.inC.n+" is added twice."),t[r.out.s]=1,n[r.inC.s]=1}),a}function upgradeBatchCoverageIssues(swaps,deck,quantities,run){
  if(!run?.engine?.roleTargets)return [];
  const deltas=new Map();
  for(const {out,inC} of swaps){
    const coverage=upgradeRoleCoverage(upgradePairEvidence(out,inC,deck,run),run);
    for(const {role} of coverage.added)deltas.set(role,(deltas.get(role)||0)+1);
    for(const {role} of coverage.removed)deltas.set(role,(deltas.get(role)||0)-1);
  }
  const lost=[...deltas].filter(([,delta])=>delta<0);
  if(!lost.length)return [];
  const available=new Map();
  for(const {c,q} of Ve(quantities,deck)){
    for(const role of upgradeRoleEvidence(c,run.evidence?.cards?.[c.s]?.roles)){
      available.set(role,(available.get(role)||0)+(q??quantities[c.s]));
    }
  }
  return lost.flatMap(([role,delta])=>{
    const count=available.get(role)||0;
    return count>0&&count+delta<=0?["Keep at least one "+role+" source for this plan."]:[];
  });
}
function upgradeDraftIssues(swaps){
  const problems=Wi(swaps),protectedCards=new Set(E.protect||[]);
  const beforeCards=Ve(b.qty,E).map(({c})=>c);
  const oracleIds=new Set(beforeCards.map(card=>card.oid).filter(Boolean));
  for(const {out,inC} of swaps){
    if(!(b.qty[out.s]>0))problems.push(out.n+" is already absent from your draft.");
    else if(E.cmd.includes(out.s)||protectedCards.has(out.s)||protectedCards.has(out.n))problems.push(out.n+" is protected.");
    if(b.qty[inC.s]>0||inC.oid&&oracleIds.has(inC.oid))problems.push(inC.n+" already appears in your draft or this batch.");
    if(inC.oid)oracleIds.add(inC.oid);
    if(!inC.tl||!_r(inC)||inC.legal!=="legal")problems.push(inC.n+" is unavailable or lacks verified card data.");
  }
  if(!problems.length){
    const draft=Ld(swaps);
    problems.push(...upgradeBatchCoverageIssues(swaps,E,b.qty,ue(E)));
    if(swaps.some(({out})=>earlyUpgradeDeathDraw(out))){
      const before=earlyUpgradeDeathDrawCount(E,b.qty);
      const after=earlyUpgradeDeathDrawCount(E,draft);
      if(after<Math.min(2,before))problems.push("Keep more early death-draw engines. This batch leaves "+after+".");
    }
    const additions=swaps.map(({inC})=>inC);
    const afterCards=[...beforeCards.filter(card=>draft[card.s]>0),...additions];
    for(const card of upgradeRecursionLosses(beforeCards,afterCards,additions)){
      const type=upgradeRecursionRequirement(card);
      problems.push(type?card.n+" needs a "+type+" source in the deck for its return ability.":
        card.n+" needs an instant or sorcery available to put into your graveyard for its return ability.");
    }
    const bracket=ue(E)?.bracket;
    if(Number.isInteger(bracket)&&bracket<4){
      const limit=bracket<3?0:3;
      const count=cards=>new Set(cards.filter(card=>isDeckGameChanger(card,E)).map(card=>card.oid||card.s)).size;
      const afterCount=count(afterCards);
      if(afterCount>limit&&afterCount>count(beforeCards)){
        problems.push("This batch would leave "+afterCount+" total Game Changers. Bracket "+bracket+" allows "+limit+".");
      }
    }
    problems.push(...upgradeComboIssues(E,b.qty,draft));
  }
  return problems;
}
function Ad(){var t=Y.batch.map(ga).filter(Boolean),n=upgradeDraftIssues(t),prices=t.map(Fr),i=prices.every(Number.isFinite)?prices.reduce((sum,price)=>sum+price,0):null;
if(t.length!==Y.batch.length)n.push("A selected swap is no longer available. Clear the batch and select your swaps again.");
else if(!t.length)n.push("No current swaps are selected.");
var r=n.length?null:$e(Ld(t)),s=r?.valid?$e(b.qty):null;
if(r&&!r.valid)n.push(r.fix||"This batch would leave an invalid deck.");return Y.batchScore=r&&r.valid?r.score:null,'<div class="batch box" id="batch"><b>Batch preview \xB7 '+t.length+" swap"+(t.length===1?"":"s")+"</b>"+(n.length?'<p class="fixmsg">'+n.map(o).join(" ")+"</p>":'<div class="tri"><div><div class="v n">'+r.score.toFixed(1)+(s?.valid?'<em class="'+(r.score>=s.score?"pos":"neg")+'">'+(r.score>=s.score?"+":"\u2212")+Math.abs(r.score-s.score).toFixed(1)+'</em>':'')+'</div><div class="l">Draft score estimate</div></div><div><div class="v n">'+r.bracket+(s?.valid?'<em class="mut">'+(r.bracket===s.bracket?"=":r.bracket<s.bracket?"\u2193":"\u2191")+'</em>':'')+'</div><div class="l">Bracket</div></div><div><div class="v n">'+(i==null?"—":(i>=0?"+":"\u2212")+xe(Math.abs(i)))+'</div><div class="l">Price</div></div></div><ul class="chg">'+t.map(function(c){return"<li><span>"+o(c.out.n)+" \u2192 "+o(c.inC.n)+"</span><em>"+o(Ge(c).trade)+"</em></li>"}).join("")+"</ul>")+'<div class="prow"><button class="btn sm" data-a="upclear">Clear</button><button class="btn sm pri grow" data-a="upapply"'+(n.length?" disabled":"")+">Apply "+t.length+" swap"+(t.length===1?"":"s")+' to draft</button></div><p class="credit">Applying changes your draft. Save the deck, then analyze it for its updated score and bracket.</p></div>'}function Id(e){var t=ga(e);if(t){var n=Ge(t),a=Fr(t),r=pt(),s=r.list.filter(function(l){return l.sec===t.sec&&l.inC.s!==t.inC.s&&l.inC.usd!=null&&t.inC.usd!=null&&l.inC.usd<t.inC.usd*.6&&t.d!=null&&l.d!=null&&l.d>=t.d*.5})[0],i=_r(t.inC)&&t.inC.legal==="legal";le('<div class="pk-head"><div><h3>'+o(t.out.n)+" \u2192 "+o(t.inC.n)+"</h3><small>"+$t[t.sec]+(t.d==null||!isFinite(Number(t.d))?"":" "+(Number(t.d)>=0?"+":"")+Number(t.d).toFixed(1))+" \xB7 Bracket "+r.base.bracket+" \u2192 "+(t.after&&t.after.bracket!=null?t.after.bracket:"\u2014")+'</small></div><button class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div><div class="duel"><figure><span class="lab o">OUT</span>'+be(t.out,{eager:!0})+'</figure><figure><span class="lab i">IN</span>'+be(t.inC,{eager:!0})+'</figure></div><h4 class="h3">Why it fits</h4><p class="prose">'+o(n.why)+"</p>"+(n.inter.length>1?'<ul class="why2">'+n.inter.slice(1).map(function(l){return"<li>"+o(l.charAt(0).toUpperCase()+l.slice(1))+".</li>"}).join("")+"</ul>":"")+'<h4 class="h3" style="margin-top:10px">Oracle text</h4>'+xd(t)+'<h4 class="h3" style="margin-top:10px">Trade-off</h4><p class="prose">'+o(n.trade)+'</p>'+(t.feed&&t.d<0?'<p class="credit">EverCraft Score does not yet model commander trigger doubling. Review the full swap preview before applying.</p>':"")+'<p class="pmeta"><span>Price '+(a==null?"\u2014":(a>=0?"+":"\u2212")+xe(Math.abs(a)))+" (Scryfall)</span><span>Score "+r.base.score.toFixed(1)+" \u2192 "+t.after.score.toFixed(1)+"</span></p>"+(s?'<p class="callout">Cheaper alternative: <b>'+o(s.inC.n)+"</b> ("+xe(s.inC.usd)+"), "+$t[s.sec]+(s.d==null||!isFinite(Number(s.d))?"":" "+(Number(s.d)>=0?"+":"")+Number(s.d).toFixed(1))+".</p>":"")+(i?"":'<p class="fixmsg">'+o(t.inC.n)+" is a preview card. You can preview the swap now; Apply unlocks once it\u2019s released and legal in Commander.</p>")+'<div class="pk-foot"><button class="btn" data-a="uptest" data-p="'+o(e)+'">'+m.flask+'Test Next</button><button class="btn pri" data-a="uppreview" data-p="'+o(e)+'">'+m.eye+"Preview swap</button></div>","picker")}}Me.deck=function(){animateScoreDial("overview","ovrating")};
Me.analysis=function(){animateScoreDial("analysis","anrating");Js();if(M.q.section==="bracket"){delete M.q.section;requestAnimationFrame(function(){if(M.base==="analysis")I.analysisbracket()})}},Me.upgrades=function(){
  Js();Cl();bindSynergyArt();
  if(Ht(E)!=="current")return;
  const deck=E,run=ue(deck);
  if(!run.recommendations&&run.engine?.recommendationCatalogCount&&!recommendationCardMap){
    loadRecommendationCatalog().then(()=>{
      if(recommendationCardMap&&M.base==="upgrades"&&E===deck&&ue(deck)===run)H(true);
    });
  }
};var L={list:[],i:0,fromApp:!1,back:!1,slots:[],pend:0,slide:null};function Pn(e){return e?bn(e).then(function(){return!0},function(){return!1}):Promise.resolve()}function Yi(e){return Ps(e)}function Bd(e){if(e==="upgrades"&&L.ctx?.synergy)return L.ctx.synergy.map(synergyCard);return e==="list"?Pt().filter(card=>b.qty[card.s]>0):e==="analysis"||e==="upgrades"?(L.ctx||[]).map(function(t){return $(t)}).filter(Boolean):Pt()}function Vi(){return Math.min(272,Math.round(window.innerWidth*.66))}function viewerIndex(offset){
  const index=L.i+offset,length=L.list.length;
  return L.ctx?.synergy?index:((index%length)+length)%length;
}
function $i(offset){return L.list[viewerIndex(offset)]}const physicalDoubleFaceLayouts=new Set(["transform","modal_dfc","double_faced_token","reversible_card","art_series","battle"]);
function reverseFaceArtwork(card,printing,large){
  if(!card)return null;
  const size=large?"large":"normal";
  const layout=printing?.layout||card.layout;
  if(layout&&!physicalDoubleFaceLayouts.has(layout))return null;
  const reverse=printing?printing.reverse:card.remoteBack;
  for(const url of [reverse?.[size],reverse?.normal,reverse?.large]){
    if(!url)continue;
    // A legacy printing record can contain stale reverse metadata.
    if(printing?.id&&url.startsWith("https://cards.scryfall.io/")&&
       (!url.includes("/back/")||!url.includes("/"+printing.id+".")))continue;
    return url;
  }
  if(!printing&&card.back)return "img/"+card.s+(large?"-back-lg.webp":"-back.webp");
  const front=(printing?printing.normal||printing.large:card.remote?.normal||card.remote?.large)||"";
  const imageId=/^https:\/\/cards\.scryfall\.io\/[^/]+\/front\/[^/]+\/[^/]+\/([a-f0-9-]{36})\./i.exec(front)?.[1];
  const id=(printing?printing.id:card.sid)||imageId;
  return id&&(physicalDoubleFaceLayouts.has(layout)||!layout&&card.back)?We(id,size,"back"):null;
}
function faceControl(className,action){
  const icon=D+'<rect x="3" y="3" width="11" height="15" rx="2"/><path d="M10 21h9a2 2 0 0 0 2-2V8M7 10h3m-1.5-1.5v3"/></svg>';
  return '<button type="button" class="card-face-control '+className+'"'+(action?' data-a="'+action+'"':"")+' hidden>'+icon+'<span>Flip card</span></button>';
}
function updateFaceControl(button,reverse,back){
  if(!button)return;
  button.hidden=!reverse;
  button.setAttribute("aria-label",back?"Flip card to front face":"Flip card to back face");
}
async function decodedFaceArtwork(primary,fallback){
  const sources=[...new Set([primary,fallback].filter(Boolean))];
  const ready=sources.find(Ps);
  if(ready)return ready;
  return Promise.any(sources.map(url=>bn(url,true).then(()=>url)));
}
const cardTurnMotions=new WeakMap();
function stopCardTurn(element){
  const motion=element&&cardTurnMotions.get(element);
  if(!motion)return;
  cardTurnMotions.delete(element);
  motion.cancel();
}
async function animateCardTurn(element,current,swap){
  if(!current())return;
  stopCardTurn(element);
  if(matchMedia("(prefers-reduced-motion: reduce)").matches||!element.animate){
    swap();
    return;
  }
  let owned=element.animate([{rotate:"y 0deg"},{rotate:"y -90deg"}],{
    duration:105,easing:"cubic-bezier(.35,0,.75,.35)",fill:"forwards"
  });
  cardTurnMotions.set(element,owned);
  try{
    await owned.finished;
    if(!current()||cardTurnMotions.get(element)!==owned)return;
    const out=owned;
    swap();
    owned=element.animate([{rotate:"y 90deg"},{rotate:"y 0deg"}],{
      duration:145,easing:"cubic-bezier(.18,.7,.3,1)"
    });
    cardTurnMotions.set(element,owned);
    out.cancel();
    await owned.finished;
  }catch(error){
    if(error?.name!=="AbortError")throw error;
  }finally{
    if(cardTurnMotions.get(element)===owned){
      cardTurnMotions.delete(element);
      owned.cancel();
    }
  }
}
async function flipViewerFace(){
  const card=L.list[L.i],slot=L.slots.find(slot=>slot.k===0);
  if(!card||!slot||L.faceTurn)return;
  const printing=ge(card),reverse=reverseFaceArtwork(card,printing,true);
  if(!reverse)return;
  const back=!L.back,turn={};
  L.faceTurn=turn;
  const button=document.querySelector(".v-face");
  const current=()=>L.faceTurn===turn&&L.list[L.i]===card&&ge(card)===printing&&slot.k===0&&slot.el.isConnected;
  button?.setAttribute("aria-busy","true");
  try{
    const front=M.base==="upgrades"?upgradeImage(card):Te(card,true);
    await decodedFaceArtwork(back?reverse:front,back?reverseFaceArtwork(card,printing,false):Te(card,false));
    await animateCardTurn(slot.el.querySelector(".slide"),current,()=>{
      L.back=back;
      zr();
      Xt();
    });
  }catch{
    if(current())A("Couldn’t load the other face. Tap Flip card to retry.",false);
  }finally{
    if(L.faceTurn===turn){
      L.faceTurn=null;
      button?.removeAttribute("aria-busy");
    }
  }
}
function Od(e,t){if(L.back&&t===0){const back=reverseFaceArtwork(e,ge(e),true);if(back)return back}return M.base==="upgrades"?upgradeImage(e):Te(e,!0)}function Ki(){
  for(let offset=-3;offset<=3;offset++){
    if(L.list.length<2&&offset)continue;
    const card=$i(offset);
    if(!card)continue;
    if(Math.abs(offset)<=1)Zn([reverseFaceArtwork(card,ge(card),true)],offset===0);
    if(M.base==="upgrades"){
      if(Math.abs(offset)<=2)Zn(synergyThumbnailSources(card),offset===0);
      if(Math.abs(offset)<=1)Zn(synergyArtSources(card).slice(0,1),offset===0);
      continue;
    }
    Pn(Te(card,false));
    if(Math.abs(offset)<=2)Pn(Od(card,offset));
    if(Math.abs(offset)<=1&&(b.qty[card.s]||b.base[card.s])>0)Pn(viewerPanelArtwork(card,ge(card)));
  }
}function Ji(e,t){const trigger=document.activeElement;if(floatingNotice&&!floatingNotice.spec.persistent)closeFloatingNotice({restore:false});if(L.list=Bd(e),L.i=L.list.findIndex(function(s){return s.s===t}),L.i<0){var a=$(t);if(!a)return;L.list=[a],L.i=0}L.back=!1,L.pend=0,Jt();var r=document.querySelector(".viewer");r||(r=document.createElement("div"),r.className="viewer",r.setAttribute("role","dialog"),r.setAttribute("aria-modal","true"),r.setAttribute("aria-label","Card viewer"),r.innerHTML='<div class="scrim" data-a="close"></div><div class="v-content"><div class="v-top">'+cardViewerGrip()+'<button class="ib v-close" data-a="close" aria-label="Close and return">'+m.x+'</button><span class="vh" id="viewer-announcement" role="status"></span><span class="v-count n" id="vcount"></span><span style="width:44px" aria-hidden="true"></span></div><div class="v-body"><div class="car" id="car"><button class="v-arrow l" data-a="prev" aria-label="Previous card">'+m.back+'</button><div class="track" id="track"></div><button class="v-arrow r" data-a="next" aria-label="Next card">'+m.next+'</button></div>'+faceControl('v-face','flip')+'<div id="vinfo"></div></div></div>',document.body.appendChild(r),activateCoreModal(r,trigger,r.querySelector(".v-top button")),document.documentElement.style.overflow="hidden",document.body.classList.add("viewing"),qd(),jd(document.getElementById("car"))),ba(!0),Xt(),Ki(),ka(L.list[L.i]),syncFloatingNotice()}function qd(){var e=document.getElementById("track");L.slots=[],e.innerHTML="";for(var t=-2;t<=2;t++){var n=document.createElement("div");n.className="slot",n.innerHTML='<div class="slide"><img class="cardimg lo" alt="" width="488" height="680" decoding="async"><img class="cardimg hi" alt="" width="672" height="936" decoding="async"></div>',e.appendChild(n),L.slots.push({el:n,k:t,lo:n.querySelector(".lo"),hi:n.querySelector(".hi"),key:null})}}function Dd(e,t){var n=L.list.length,a=$i(e.k);
  if(a&&L.ctx?.synergy){
    const index=viewerIndex(e.k);
    a=L.list[index]=synergyCard(L.ctx.synergy[index]);
  }
  if(!a){
    e.centered=false;
    e.artworkRequest=null;
    e.key=null;
    e.el.style.visibility="hidden";
    e.el.setAttribute("aria-hidden","true");
    return;
  }
  const r=Od(a,e.k),s=a.s+"|"+r;
  e.el.style.visibility=n<2&&e.k!==0||n===2&&Math.abs(e.k)>1?"hidden":"";
  e.el.classList.toggle("side",e.k!==0);
  e.el.setAttribute("aria-hidden",e.k!==0);
  e.el.dataset.s=a.s;
  e.hi.alt=e.k===0?a.n:"";
  const selectedBack=L.back&&e.k===0&&reverseFaceArtwork(a,ge(a),false);
  const exact=ge(a);
  const upgrade=M.base==="upgrades";
  const fallback=selectedBack||Te(a,false);
  const tile=!selectedBack&&L.tileArt?.get(a.s);
  const sources=upgrade&&!selectedBack?synergyArtSources(a):
    [...new Set([r,fallback,Is(fallback)].filter(Boolean))];
  const promoted=e.k===0&&!e.centered;
  e.centered=e.k===0;
  if(e.key===s&&!t&&(!promoted||e.hi.classList.contains("on"))&&
    (!L.ctx?.synergy||e.k!==0||e.hi.classList.contains("on")))return;
  const request={};
  e.artworkRequest=request;
  const current=()=>e.artworkRequest===request&&e.key===s&&e.el.isConnected&&
    !e.el.closest(".viewer[data-artwork-frozen]");
  const previous=e.hi.dataset.viewerArt;
  if(e.key!==s&&previous!==tile&&!sources.includes(previous)){
    e.hi.classList.remove("on");
    e.hi.removeAttribute("src");
    delete e.hi.dataset.viewerArt;
  }
  e.key=s;
  delete e.el.dataset.artUnavailable;
  e.el.querySelector(".slide").dataset.artName=upgrade?a.n:"";
  function show(url){
    if(!current())return;
    if(e.hi.getAttribute("src")!==url)e.hi.src=url;
    if(e.hi.dataset.viewerArt!==url)delete e.hi.dataset.transitionReturned;
    e.hi.dataset.viewerArt=url;
    delete e.el.dataset.artUnavailable;
    e.hi.classList.add("on");
  }
  const attempted=new Set();
  function load(index,retry=false){
    const url=sources[index];
    if(!retry&&attempted.has(index))return;
    attempted.add(index);
    if(!current())return;
    if(!url){
      if(!upgrade||selectedBack||e.k!==0)return; // Reassess a cold neighbor when it becomes active.
      const failed=()=>{if(current()&&!e.hi.classList.contains("on"))e.el.dataset.artUnavailable="true"};
      const originalId=upgradeArtworkPrinting(a,r);
      if(originalId){
        if(!e.hi.classList.contains("on"))recoverPrintingArtwork(r,originalId,"large").then(recovered=>recovered?show(recovered):failed());
      }else if(!exact){
        lookupSynergyCard(a.n,{urgent:true}).catch(async error=>{
          if(!current()||navigator.onLine===false||In.lock>Date.now())throw error;
          await new Promise(resolve=>setTimeout(resolve,450));
          if(!current())throw error;
          return lookupSynergyCard(a.n,{urgent:true});
        }).then(card=>{
          if(!current()||M.base!=="upgrades")return;
          const index=L.list.indexOf(a);
          if(index<0)return;
          L.list[index]=card;
          ba(false);
          if(index===L.i)Xt();
        }).catch(failed);
      }else failed();
      return;
    }
    if(Yi(url)){const shown=sources.indexOf(e.hi.dataset.viewerArt);if(shown<0||index<shown)show(url);return}
    const priority=e.k===0||upgrade&&Math.abs(e.k)===1;
    const timer=upgrade&&priority&&sources[index+1]?setTimeout(()=>{
      if(current()&&!e.hi.classList.contains("on"))load(index+1);
    },650):null;
    bn(url,priority).then(()=>{
      clearTimeout(timer);
      const shown=sources.indexOf(e.hi.dataset.viewerArt);
      if(shown<0||index<shown)show(url);
    },()=>{
      clearTimeout(timer);
      load(index+1);
      if(upgrade&&priority&&index===0&&!retry)setTimeout(()=>{
        if(current()&&e.hi.dataset.viewerArt!==url)load(0,true);
      },400);
    });
  }
  const ready=sources.find(url=>Ps(url)||url===tile||url===e.hi.dataset.viewerArt)||tile;
  if(ready)show(ready);
  if(upgrade&&!selectedBack&&!ready){
    const quick=synergyThumbnailSources(a).find(url=>sources.includes(url)||url.startsWith("data:image/"));
    if(quick)bn(quick,e.k===0).then(()=>{
      if(!e.hi.classList.contains("on"))show(quick);
    }).catch(()=>{});
  }
  if(sources[0]!==ready||!ready)load(0);
}function ba(e){var t=Vi(),n=12,a=document.getElementById("track");
  if(a){
    document.querySelector("#car .v-arrow.l").disabled=!$i(-1);
    document.querySelector("#car .v-arrow.r").disabled=!$i(1);
  }
  a&&(a.style.setProperty("--sw",t+"px"),a.style.left=(window.innerWidth-t)/2+"px",L.slots.forEach(function(r){r.el.style.transform="translateX("+r.k*(t+n)+"px)",Dd(r,e)}),document.getElementById("vcount").textContent=L.i+1+" / "+L.list.length)}function zr(){ba(!0)}function Rn(offset,settle){
  var track=document.getElementById("track");
  if(!track)return;
  track.style.transition=settle&&!matchMedia("(prefers-reduced-motion: reduce)").matches?"transform .17s cubic-bezier(.2,.75,.25,1)":"none";
  track.style.transform="translate3d("+offset+"px,0,0)";
}
function Jt(){
  L.faceTurn=null;
  document.querySelector(".v-face")?.removeAttribute("aria-busy");
  L.slide?.cancel();
  L.slide=null;
  Rn(0,false);
}
function Nn(step,dragOffset){
  var track=document.getElementById("track");
  if(!track||L.list.length<2)return;
  if(!$i(step)){Rn(0,true);return}
  if(L.slide&&dragOffset==null){
    var transform=getComputedStyle(track).transform;
    if(transform!=="none")dragOffset=new DOMMatrixReadOnly(transform).m41;
  }
  Jt();
  var start=step*(Vi()+12)+(dragOffset||0);
  L.i=viewerIndex(step);
  L.back=false;
  L.slots.forEach(function(slot){
    slot.k-=step;
    if(slot.k<-2)slot.k+=5;
    if(slot.k>2)slot.k-=5;
  });
  ba(false);
  Xt();
  history.replaceState(null,"",location.pathname+location.search+"#/"+M.base+"/"+b.id+"/c/"+L.list[L.i].s);
  var card=L.list[L.i];
  Zn([reverseFaceArtwork(card,ge(card),true)],true);
  function settle(){
    if(!track.isConnected||L.list[L.i]!==card)return;
    Ki();
    ka(card);
  }
  if(matchMedia("(prefers-reduced-motion: reduce)").matches||!track.animate){settle();return}
  var motion=track.animate([{transform:"translate3d("+start+"px,0,0)"},{transform:"translate3d(0,0,0)"}],
    {duration:185,easing:"cubic-bezier(.2,.75,.25,1)"});
  L.slide=motion;
  motion.onfinish=function(){if(L.slide===motion){L.slide=null;settle()}};
}
const cardViewerLearnKey="evercraft.card-viewer.swipe-learned";
let cardViewerLearned=false;
try{cardViewerLearned=localStorage.getItem(cardViewerLearnKey)==="1"}catch(error){}
function cardViewerGrip(){
  return '<div class="card-viewer-grip" aria-hidden="true">'+
    (cardViewerLearned?"":'<span class="card-viewer-hint">Swipe down to close</span>')+'</div>';
}
function markCardViewerSwipe(){
  if(cardViewerLearned)return;
  cardViewerLearned=true;
  try{localStorage.setItem(cardViewerLearnKey,"1")}catch(error){}
}
function cardPullSample(pull,y){
  const now=performance.now();
  pull.samples.push({y,now});
  while(pull.samples.length>2&&now-pull.samples[0].now>95)pull.samples.shift();
}
function cardPullSpeed(pull){
  const now=performance.now(),sample=pull.samples.at(-1);
  const first=pull.samples.find(step=>now-step.now<=95&&sample.now-step.now>=12);
  return first&&now-sample.now<=65?Math.max(-2,Math.min(2,(sample.y-first.y)/(sample.now-first.now))):0;
}
function shouldDismissCardPull(down,across,speed,height){
  const threshold=Math.max(92,Math.min(132,height*.155));
  return down>=Math.abs(across)*1.45&&(down>=threshold||
    down>=42&&speed>=.51&&down+speed*105>=threshold);
}
function cardPullTransform(y,scale){return "translate3d(0,"+y+"px,0) scale("+scale+")";}
function cardPullFrame(y,height){
  y=Math.max(0,y);
  const progress=Math.min(1,y/Math.max(155,height*.43));
  return {y,scale:1-.062*progress,shade:1-.86*progress,opacity:1};
}
function paintCardPull(panel,backdrop,frame){
  panel.style.transform=cardPullTransform(frame.y,frame.scale);
  backdrop.style.opacity=frame.shade;
}
function readCardPull(panel,backdrop){
  const transform=getComputedStyle(panel).transform;
  const matrix=transform==="none"?null:new DOMMatrixReadOnly(transform);
  return {y:matrix?.m42||0,scale:matrix?.m11||1,shade:Number(getComputedStyle(backdrop).opacity),opacity:1};
}
function settleCardPull(panel,backdrop,from,to,dismiss,velocity,done){
  const duration=dismiss?Math.max(135,Math.min(200,185-24*velocity)):245;
  const keys=Array.from({length:15},(_,i)=>{
    const t=i/14,k=7.5;
    // Critically damped return, with no overshoot. Exit releases more quickly
    // after a flick and fades the moving surface only after travel has started.
    const ease=dismiss?1-(1-t)**1.55:(1-(1+k*t)*Math.exp(-k*t))/(1-(1+k)*Math.exp(-k));
    const mix=(a,b)=>a+(b-a)*ease;
    return {offset:t,transform:cardPullTransform(mix(from.y,to.y),mix(from.scale,to.scale)),
      shade:mix(from.shade,to.shade),opacity:dismiss?1-ease:1};
  });
  const options={duration,fill:"both"};
  const motion=panel.animate(keys.map(({offset,transform,opacity})=>({offset,transform,opacity})),options);
  const background=backdrop.animate(keys.map(({offset,shade:opacity})=>({offset,opacity})),options);
  let retired=false,watchdog;
  function clear(){
    clearTimeout(watchdog);
    motion.onfinish=null;
  }
  const finish=()=>{
    if(retired)return;
    retired=true;clear();
    try{done();}finally{motion.cancel();background.cancel();}
  };
  motion.onfinish=finish;
  function verifyCompletion(){
    if(retired)return;
    // A deliberately paused animation (e.g. an inspector) has not reached rest.
    if(motion.playState==="paused"){watchdog=setTimeout(verifyCompletion,120);return;}
    finish();
  }
  // WebKit can finish the style without delivering CSS compositor completion.
  // Detach the owned presentation rather than depending on another input event.
  watchdog=setTimeout(verifyCompletion,duration+120);
  return {cancel(){retired=true;clear();motion.cancel();background.cancel();}};
}
function bindViewerPullToClose(carousel){
  const viewer=carousel.closest(".viewer"),body=carousel.closest(".v-body");
  const panel=viewer.querySelector(".v-content"),backdrop=viewer.querySelector(".scrim");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let pull,raf=0,settle,closing=false;
  const reset=()=>{panel.style.transform="";backdrop.style.opacity="";};
  function navigate(){
    // Retire the actual DOM portal before canceling finished compositor effects.
    // An invisible but still mounted view can paint again on some GPU paths.
    navigateCardViewerClose(viewer);
  }
  function exit(from,speed=0){
    if(closing||!viewer.isConnected)return;
    closing=true;
    freezeViewerArtwork(viewer);
    viewer.classList.add("v-dismissing","is-card-pulling");
    viewer.inert=true;
    panel.inert=true;backdrop.inert=true;
    if(reduced.matches||!panel.animate){navigate();return;}
    const travel=Math.min(155,Math.max(80,viewer.clientHeight*.14+speed*10));
    const to={y:from.y+travel,scale:Math.min(from.scale,.955),shade:0};
    settle=settleCardPull(panel,backdrop,from,to,true,speed,navigate);
  }
  viewer.closePresentation=()=>{
    if(closing)return;
    const from=readCardPull(panel,backdrop);
    pull=null;cancelAnimationFrame(raf);raf=0;
    settle?.cancel();settle=null;
    exit(from);
  };
  viewer.disposeCardPresentation=()=>{
    closing=true;pull=null;cancelAnimationFrame(raf);raf=0;
    settle?.cancel();settle=null;
  };
  function finish(event,cancel=false){
    if(!pull||closing)return;
    const finished=pull;
    pull=null;
    cancelAnimationFrame(raf);raf=0;
    if(!finished.dragging)return;
    L.swiped=performance.now();
    const touch=Array.from(event.changedTouches).find(item=>item.identifier===finished.id);
    const down=touch?touch.clientY-finished.y:finished.down;
    const across=touch?touch.clientX-finished.x:finished.across;
    const speed=cardPullSpeed(finished);
    const dismiss=!cancel&&event.type==="touchend"&&shouldDismissCardPull(down,across,speed,finished.height);
    const from=cardPullFrame(finished.origin+down,finished.height);
    if(dismiss){
      markCardViewerSwipe();
      exit(from,speed);
      return;
    }
    if(reduced.matches||!panel.animate){reset();viewer.classList.remove("is-card-pulling");return;}
    settle=settleCardPull(panel,backdrop,from,{y:0,scale:1,shade:1},false,speed,()=>{
      settle=null;reset();viewer.classList.remove("is-card-pulling");
    });
  }
  panel.addEventListener("touchstart",event=>{
    if(closing)return;
    if(event.touches.length!==1){finish(event,true);return;}
    const handle=event.target.closest(".card-viewer-grip");
    if(!handle&&(body.scrollTop>2||!event.target.closest(".slot:not(.side)")||event.target.closest(".v-arrow")))return;
    const {identifier:id,clientX:x,clientY:y}=event.touches[0];
    pull={id,x,y,down:0,across:0,origin:0,height:viewer.clientHeight,dragging:false,samples:[]};
    cardPullSample(pull,y);
  },{passive:true});
  panel.addEventListener("touchmove",event=>{
    if(!pull)return;
    if(event.touches.length!==1){finish(event,true);return;}
    const touch=event.touches[0];
    const down=touch.clientY-pull.y,across=touch.clientX-pull.x;
    if(!pull.dragging){
      if(Math.max(Math.abs(down),Math.abs(across))<7)return;
      if(down<7||down<Math.abs(across)*1.45||!event.cancelable){pull=null;return;}
      pull.dragging=true;pendingCardOpen=null;viewer.classList.add("is-card-pulling");
      if(settle){
        const current=readCardPull(panel,backdrop);
        settle.cancel();settle=null;
        pull.origin=current.y;
        if(!reduced.matches)paintCardPull(panel,backdrop,current);
      }
    }
    if(event.cancelable)event.preventDefault();
    pull.down=down;pull.across=across;cardPullSample(pull,touch.clientY);
    if(!reduced.matches&&!raf)raf=requestAnimationFrame(()=>{
      raf=0;
      if(pull?.dragging)paintCardPull(panel,backdrop,cardPullFrame(pull.origin+pull.down,pull.height));
    });
  },{passive:false});
  panel.addEventListener("touchend",finish,{passive:true});
  panel.addEventListener("touchcancel",event=>finish(event,true),{passive:true});
}
function jd(carousel){
  bindViewerPullToClose(carousel);
  var drag,paint=0;
  carousel.addEventListener("pointerdown",function(event){
    if(event.pointerType==="touch"&&!event.isPrimary){
      if(drag?.active){
        cancelAnimationFrame(paint);
        paint=0;
        Rn(0,true);
        L.swiped=performance.now();
      }
      drag=null;
      return;
    }
    L.swiped=0;
    if(drag||L.list.length<2||event.button>0||event.target.closest(".v-arrow"))return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,started:performance.now(),dx:0,base:0,active:false};
  },{passive:true});
  carousel.addEventListener("pointermove",function(event){
    if(!drag||event.pointerId!==drag.id)return;
    drag.dx=event.clientX-drag.x;
    var dy=event.clientY-drag.y;
    if(!drag.active){
      if(Math.max(Math.abs(drag.dx),Math.abs(dy))<=6)return;
      if(Math.abs(dy)>=Math.abs(drag.dx)){drag=null;return}
      var track=document.getElementById("track");
      var transform=getComputedStyle(track).transform;
      if(transform!=="none")drag.base=new DOMMatrixReadOnly(transform).m41;
      Jt();
      pendingCardOpen=null;
      drag.active=true;
      carousel.setPointerCapture(drag.id);
    }
    if(!paint)paint=requestAnimationFrame(function(){
      paint=0;
      if(drag?.active&&carousel.isConnected&&!carousel.closest(".viewer[data-artwork-frozen]"))
        Rn(drag.base+drag.dx,false);
    });
  },{passive:true});
  function end(event){
    if(!drag||event.pointerId!==drag.id)return;
    var finished=drag;
    drag=null;
    cancelAnimationFrame(paint);
    paint=0;
    if(!finished.active)return;
    var dx=event.clientX-finished.x,dy=event.clientY-finished.y;
    var distance=Math.abs(dx),speed=distance/Math.max(16,performance.now()-finished.started);
    if(event.type==="pointerup"&&distance>=Math.abs(dy)*1.2&&(distance>64||distance>20&&speed>.4)){
      Nn(dx<0?1:-1,dx+finished.base);
    }else Rn(0,true);
    L.swiped=performance.now();
  }
  carousel.addEventListener("pointerup",end,{passive:true});
  carousel.addEventListener("pointercancel",end,{passive:true});
  carousel.addEventListener("lostpointercapture",function(event){if(event.target===carousel)end(event)},{passive:true});
  carousel.addEventListener("touchend",function(event){
    var arrow=event.target.closest(".v-arrow");
    if(!arrow||!event.cancelable||event.touches.length)return;
    var touch=event.changedTouches[0];
    if(!touch||!document.elementFromPoint(touch.clientX,touch.clientY)?.closest(".v-arrow")?.isSameNode(arrow))return;
    event.preventDefault();
    Nn(arrow.dataset.a==="next"?1:-1);
  },{passive:false});
  carousel.addEventListener("click",function(event){
    if(L.swiped&&performance.now()-L.swiped<350&&!event.target.closest(".v-arrow")){
      event.stopPropagation();
      event.preventDefault();
    }
  },true);
}
function Pd(card){
  if(Ht()!=="current")return "Analyze this deck to see this card’s role.";
  var run=ue();
  if(!run?.list?.[card.s]){
    if(E.cards[card.s])return "Analyze the saved list to check this card’s role.";
    return run?.evidence?.candidates?.[card.n]||"This card isn’t in the analyzed list.";
  }
  var context=run.evidence?.cards?.[card.s]??deckCardEvidence(card,E);
  return context.evidence||"Deck-specific role unverified for this card.";
}const viewerDetailParts=new WeakMap();
function viewerPanelArtwork(card,selected){
  const source=deckTileSource(card,Te(card,false,E,selected),selected).url;
  return responsiveCardTile(card,source)?Is(source):source;
}
function setViewerDetailPart(parts,name,markup){
  const part=parts[name];
  if(part.markup===markup)return;
  const selected=document.activeElement;
  const id=part.node.contains(selected)?selected.id:"";
  const step=part.node.contains(selected)?selected.getAttribute("data-inc")||selected.getAttribute("data-dec"):null;
  const plus=step&&selected.hasAttribute("data-inc");
  part.markup=markup;
  part.node.hidden=!markup;
  part.node.innerHTML=markup;
  const replacement=id?document.getElementById(id):step?[...part.node.querySelectorAll(plus?"[data-inc]":"[data-dec]")]
    .find(control=>control.getAttribute(plus?"data-inc":"data-dec")===step):null;
  if(replacement&&!replacement.disabled)replacement.focus({preventScroll:true});
}
function Xt(){
  const host=document.getElementById("vinfo"),card=L.list[L.i];
  if(!host||!card)return;
  const announcement=document.getElementById("viewer-announcement");
  const label=card.n+", "+(L.i+1)+" of "+L.list.length;
  if(announcement&&announcement.textContent!==label)announcement.textContent=label;
  const selected=ge(card);
  updateFaceControl(document.querySelector(".v-face"),reverseFaceArtwork(card,selected,true),L.back);
  const count=b.qty[card.s]||0,inDeck=(b.base[card.s]||0)>0||count>0;
  const commander=E?.cmd.includes(card.s),limit=Fe(card),gameChanger=isDeckGameChanger(card,E);
  if(L.ctx?.synergy)loadSynergyPrintingDetails(card);
  let parts=viewerDetailParts.get(host);
  if(!parts){
    const panel=document.createElement("div");
    panel.className="v-info card-detail-panel";
    parts={};
    for(const [name,className] of Object.entries({identity:"card-panel-identity",market:"v-row card-panel-market",
      duplicate:"card-panel-duplicate",printing:"card-panel-printing",role:"card-panel-role",warning:"card-panel-warning",
      actions:"card-panel-actions",credit:"card-panel-attribution"})){
      const node=document.createElement("div");
      node.className=className;
      panel.append(node);
      parts[name]={node};
    }
    panel.addEventListener("error",event=>{
      if(event.target.matches(".card-panel-mini img"))event.target.hidden=true;
    },true);
    host.replaceChildren(panel);
    viewerDetailParts.set(host,parts);
  }
  host.dataset.s=card.s;
  setViewerDetailPart(parts,"identity",'<div class="v-h"><h2 id="vname">'+o(card.n)+'</h2></div><p class="tl2">'+
    o(card.tl)+" "+un(card.mc)+(gameChanger?' <span class="gcword">Game Changer</span>':"")+'</p><p class="v-leg">'+Zs(card)+'</p>');

  const countLabel=inDeck&&!commander?(limit>1?'<div class="stepper" role="group" aria-label="Copies in deck">'+
    '<button data-dec="'+card.s+'" aria-label="Remove a copy"'+(!count?" disabled":"")+'>'+m.minus+'</button><span class="n" id="vqty">'+count+
    '</span><button data-inc="'+card.s+'" aria-label="Add a copy"'+(count>=limit?" disabled":"")+'>'+m.plus+'</button></div>':
    '<span class="tag n" id="vqty">'+(!count?"Removed":count+(count===1?" copy":" copies"))+"</span>"):
    '<span class="tag">'+(commander?"Commander":"Not in your deck")+"</span>";
  const marketUnresolved=L.ctx?.synergy&&synergyPrintingId(card)!==card.sid&&!selected;
  const marketLabel="Scryfall · "+Ne[hn(card)]+(L.ctx?.synergy&&card.set&&card.cn?" · "+card.set.toUpperCase()+" #"+card.cn:"");
  setViewerDetailPart(parts,"market",countLabel+vl(card,null,marketUnresolved?false:null,"vprice","vtcg",o(marketLabel)));

  setViewerDetailPart(parts,"duplicate",count>limit?'<div class="dupfix" role="alert">'+m.warn+
    '<div><b>'+o(card.n)+" has "+count+" copies. Keep "+(limit===1?"one":limit)+
    '.</b><small>Commander decks are singleton apart from basic lands and cards whose rules text allows more (CR 903.5b).</small></div>'+
    '<button class="btn sm pri" data-a="keepone" data-s="'+card.s+'">'+(limit===1?"Keep one copy":"Keep "+limit)+"</button></div>":"");

  const printArt=inDeck?viewerPanelArtwork(card,selected):"";
  const printingName=Va(card);
  const finish=Ne[hn(card)];
  const finishLabel=finish&&!printingName.endsWith(finish)?" · "+finish:"";
  setViewerDetailPart(parts,"printing",inDeck?'<button class="printbtn card-panel-printbtn" data-print="" data-cur="1" id="vprintbtn">'+
    '<span class="card-panel-mini" aria-hidden="true">'+m.layers+
    (printArt?'<img src="'+o(printArt)+'" alt="" width="32" height="45" decoding="async" fetchpriority="low" draggable="false">':"")+
    '</span><span><b>Change printing</b><small id="vprint">'+o(printingName+finishLabel)+'</small></span>'+m.next+'</button>'+
    (commander?'<p class="credit card-panel-caption">Saving a new commander printing also updates the deck art'+
      (E.cover?" unless a deck cover is chosen (yours is "+o(E.cover.n)+")":"")+".</p>":""):"");
  const roles=card.roles?.length?card.roles:Ce(card).map(key=>_e[key]).filter(Boolean);
  setViewerDetailPart(parts,"role",'<div class="why"><h3>In this deck</h3><p>'+o(Pd(card))+'</p>'+
    ((roles.length||gameChanger)&&Ht()==="current"?'<div class="tags">'+roles.map(role=>'<span class="tag">'+o(role)+'</span>').join("")+
      (gameChanger?'<span class="gcword">Game Changer: counts toward the bracket</span>':"")+"</div>":"")+"</div>");
  const issues=Sn(card);
  setViewerDetailPart(parts,"warning",issues.length?'<p class="warn">'+o(issues.join(". "))+".</p>":"");
  setViewerDetailPart(parts,"actions",inDeck&&!commander&&count>0?'<button class="printbtn rm" data-a="remove" data-s="'+card.s+'">'+m.trash+
    '<span><b class="neg">Remove from deck</b><small>'+(count>1?"All "+count+" copies · ":"")+"Undo stays available</small></span></button>":"");
  const artist=selected?.artist||card.artist;
  const source=selected?.scryfall_uri||selected?.uri||card.uri;
  setViewerDetailPart(parts,"credit",'<p class="credit">'+(artist?'Illustrated by '+o(artist)+' · ':"")+
    '<a class="link" '+externalHref(source,scryfallHosts)+' target="_blank" rel="noopener noreferrer">Scryfall</a></p>');
}
function freezeViewerArtwork(viewer){
  if(!viewer)return;
  viewer.dataset.artworkFrozen="1";
  pendingCardOpen=null;
  L.faceTurn=null;
  viewer.querySelector(".v-face")?.removeAttribute("aria-busy");
  for(const slot of L.slots){
    slot.artworkRequest=null;
    stopCardTurn(slot.el.querySelector(".slide"));
  }
  L.slide?.cancel();L.slide=null;
}
let retiringViewer;
function settleViewerRoute(){
  if(!retiringViewer||location.hash===retiringViewer.from)return;
  const {timer,dest,queued}=retiringViewer;
  clearTimeout(timer);retiringViewer=null;
  if(queued&&location.hash.split("?")[0]===dest)
    queueMicrotask(()=>{if(queued.isConnected&&location.hash.split("?")[0]===dest)queued.click();});
}
function navigateCardViewerClose(viewer){
  if(!viewer?.isConnected||retiringViewer)return;
  const from=location.hash,dest="#/"+M.base+"/"+b.id;
  const back=L.fromApp;
  L.fromApp=false;
  const transaction=retiringViewer={from,dest,timer:0};
  Rd();
  transaction.timer=setTimeout(()=>{
    if(retiringViewer!==transaction)return;
    if(location.hash===from)location.replace(dest);
    settleViewerRoute();
  },300);
  if(back){try{history.back();return;}catch(error){}}
  location.replace(dest);
}
function Rd({keepPosition=false}={}){
  const viewer=document.querySelector(".viewer");
  if(!viewer)return;
  const previous=b.scroll[M.base]||0;
  freezeViewerArtwork(viewer);
  // The portal no longer paints before any child effect or image is detached.
  viewer.hidden=true;
  viewer.style.display="none";
  if(W?.sourceSurface===viewer)finishSharedLightbox(W,{restore:false});
  viewer.remove();
  viewer.disposeCardPresentation?.();
  for(const animation of viewer.getAnimations({subtree:true}))animation.cancel();
  xn();
  releaseCoreModal(viewer,!keepPosition);
  L.slots=[];L.tileArt=null;
  document.body.classList.remove("viewing");
  document.documentElement.style.overflow="";
  K(!keepPosition,!keepPosition);
  floatingNotice?.node.classList.remove("hi","inv");
  syncFloatingNotice();
  if(!keepPosition&&Math.abs(re()-previous)>1)ve(previous);
}
function Nd(e){var t=F[e];ka(t),le("<h3>"+o(t.n)+'</h3><p class="mut" style="margin-top:2px;font-size:13px">'+o(Va(t))+'</p><div style="display:grid;gap:8px;margin-top:14px"><button class="printbtn" data-print="'+e+'" style="margin:0">'+m.layers+"<span><b>Change printing</b><small>Alternate art, promos, Secret Lair, foils</small></span>"+m.next+'</button><button class="printbtn" data-card="'+e+'" style="margin:0">'+m.eye+"<span><b>Open card</b><small>Card detail, full size</small></span>"+m.next+"</button>"+(b.qty[e]>0&&E.cmd.indexOf(e)<0?'<button class="printbtn" data-a="remove" data-s="'+e+'" style="margin:0">'+m.trash+'<span><b class="neg">Remove all copies</b><small>Undo stays available</small></span></button>':"")+'<a class="printbtn" ' + externalHref(t.uri,scryfallHosts) + ' target="_blank" rel="noopener noreferrer" style="margin:0">'+m.ext+"<span><b>Scryfall</b><small>Rules text, rulings and legality</small></span></a></div>")}var O={};function St(e){var t=[];return(e.set==="sld"||/secret lair/i.test(e.set_name))&&t.push("Secret Lair"),(e.promo||e.set_type==="promo")&&t.push("Promo"),e.border_color==="borderless"&&t.push("Borderless"),e.full_art&&t.push("Full art"),(e.frame_effects||[]).forEach(function(n){n==="showcase"&&t.push("Showcase"),n==="extendedart"&&t.push("Extended art"),n==="inverted"&&t.indexOf("Borderless")<0&&t.push("Alt frame")}),t}function ya(e){return Ke(e)}function Hr(printing,finish){
  if(!Array.isArray(printing?.finishes)||!printing.finishes.includes(finish)||!Object.hasOwn(Ne,finish))return null;
  const key=finish==="foil"?"usd_foil":finish==="etched"?"usd_etched":"usd";
  const amount=printing.prices?.[key];
  if(typeof amount!=="number"&&(typeof amount!=="string"||!/^\d+(?:\.\d+)?$/.test(amount)))return null;
  const price=Number(amount);
  return priceNumber(price);
}
/* Shared paper pricing. Public printing IDs only; never persist deck contents here. */
const priceFreshFor=6*60*60*1000,priceMissingFor=15*60000,priceKeepFor=30*24*60*60*1000;
const priceReceivedAt=new WeakMap();
const priceDeltas=new Map();
let activePriceBudget=null;
function priceBudgetKey(result,deck){
  const swaps=result.list.filter(swap=>matchesUpgradeFilters(swap)).map(swap=>swap.out.s+">"+swap.inC.s);
  const synergies=filteredSynergyCandidates(deck).map(row=>row.name);
  return JSON.stringify([swaps,synergies]);
}
function upgradeValueDelta(swap){
  const from=pn(swap.out),to=quoteUSD(recommendationQuote(swap.inC));
  if(from==null||to==null)return "Value unavailable";
  const delta=Math.round(to*100)-Math.round(from*100);
  return delta===0?"Same estimated value":xe(Math.abs(delta)/100)+(delta<0?" lower estimated deck value":" higher estimated deck value");
}
const priceQuotes=new Map(),priceRetry=new Map(),pricePending=new Map(),priceViews=new Map(),priceRelated=new Map();
const priceStoreKey="evercraft.public-price-quotes.v1";
const priceUUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const euroQuote=new Intl.NumberFormat("en-US",{style:"currency",currency:"EUR"});
let priceTimer=0,priceViewTimer=0,priceRunning=false,priceWrite=false;
function priceNumber(value){
  if(typeof value!=="number"&&(typeof value!=="string"||!/^\d+(?:\.\d+)?$/.test(value)))return null;
  const amount=Number(value);
  return Number.isFinite(amount)&&amount>0?amount:null;
}
function priceAge(time){const age=Date.now()-time;return age>=0?age:Infinity}
try{
  const rows=JSON.parse(localStorage.getItem(priceStoreKey)||"[]");
  if(Array.isArray(rows))for(const [id,row] of rows.slice(-700)){
    if(priceUUID.test(id)&&priceAge(row.usdAt)<priceKeepFor)
      priceQuotes.set(id,row);
  }
}catch(error){}
function priceSubject(card,printing=null,finish=null){
  if(!card&&!printing)return null;
  const raw=Array.isArray(printing?.finishes);
  if(raw&&!priceReceivedAt.has(printing))rememberPriceRow(printing);
  return {id:printing?printing.id:card?.sid,set:String((printing?printing.set:card?.set)||"").toLowerCase(),
    cn:String((printing?printing.collector_number??printing.cn:card?.cn)??""),
    lang:(printing?printing.lang:card?.lang)||"en",oracle:printing?.oracle_id||card?.oid,name:printing?.name||card?.n,
    finish:finish||printing?.finish||card?.fin?.[0]||"nonfoil",
    legacy:raw||card?.priceEstimate&&!printing?null:printing?printing.usd:card?.usd};
}
function exactPriceKey(subject){
  if(priceUUID.test(subject?.id||""))return subject.id.toLowerCase();
  if(/^[a-z0-9]{2,8}$/.test(subject?.set||"")&&subject.cn&&subject.cn.length<=24&&!subject.cn.includes("/")&&/^[a-z]{2,3}$/.test(subject.lang))
    return [subject.set,subject.cn,subject.lang].join("/");
  return null;
}
function rememberPriceRow(raw,checkedAt=Date.now(),alias=null){
  if(!priceUUID.test(raw?.id||"")||!Array.isArray(raw.games)||!Array.isArray(raw.finishes))return;
  priceReceivedAt.set(raw,checkedAt);
  const id=raw.id.toLowerCase(),paper=raw.games.includes("paper"),previous=priceQuotes.get(id);
  if(previous?.checkedAt>=checkedAt&&priceAge(previous.checkedAt)!==Infinity){if(alias&&!priceQuotes.has(alias))priceQuotes.set(alias,previous);return}
  const markets={};
  if(paper)for(const finish of raw.finishes){
    if(!Object.hasOwn(Ne,finish))continue;
    const [usdKey,eurKey]=finish==="etched"?["usd_etched","eur_etched"]:finish==="foil"?["usd_foil","eur_foil"]:["usd","eur"];
    const usd=priceNumber(raw.prices?.[usdKey]),eur=eurKey?priceNumber(raw.prices?.[eurKey]):null;
    markets[finish]={usd,eur,last:usd??previous?.markets?.[finish]?.last??null,
      lastAt:usd!==null?checkedAt:previous?.markets?.[finish]?.lastAt??0};
  }
  const entry={id,oracle:raw.oracle_id,name:raw.name,paper,checkedAt,usdAt:checkedAt,markets};
  for(const key of [id,alias].filter(Boolean)){priceQuotes.delete(key);priceQuotes.set(key,entry)}
  while(priceQuotes.size>900)priceQuotes.delete(priceQuotes.keys().next().value);
  priceWrite=true;
}
function resolvePrice(subject,{refresh=true,estimate=true,onRefresh}={}){
  if(!subject||!Object.hasOwn(Ne,subject.finish))return null;
  const key=exactPriceKey(subject),record=key&&priceQuotes.get(key);
  if(record){
    // A legacy set/collector can point at another card even when the provider returns it successfully.
    const nameKey=value=>String(value||"").split(" // ")[0].normalize("NFKC").trim().toLowerCase();
    const wrongOracle=subject.oracle&&record.oracle&&subject.oracle!==record.oracle;
    const wrongAlias=key.includes("/")&&subject.name&&nameKey(subject.name)!==nameKey(record.name);
    if(wrongOracle||wrongAlias)return null;
  }
  const row=record?.markets?.[subject.finish],age=priceAge(record?.checkedAt);
  const oracle=record?.oracle||subject.oracle;
  const amount=row&&priceNumber(row.usd);
  const fresh=record&&age<priceFreshFor;
  if(refresh&&key&&(!fresh||amount==null&&age>=priceMissingFor)){
    queueExactPrice(key);
    if(pricePending.has(key)||Date.now()>=(priceRetry.get(key)?.until||0))onRefresh?.();
  }

  if(fresh&&amount!=null)return {amount,currency:"USD",kind:"market",label:"Scryfall"};
  const prior=row&&priceAge(row.lastAt)<priceKeepFor?priceNumber(row.last):null;
  if(prior!=null)return {amount:prior,currency:"USD",kind:"last",label:"Last verified · "+new Date(row.lastAt).toISOString().slice(0,10)};
  const eur=row&&age<priceKeepFor?priceNumber(row.eur):null;
  if(eur!=null)return {amount:eur,currency:"EUR",kind:"alternative",label:age<priceFreshFor?"Cardmarket":"Last verified · Cardmarket"};
  if(estimate&&oracle&&record&&(row||record.paper===false)){
    const known=priceRelated.get(oracle);
    const candidates=[];
    for(const id of known?.ids||[]){
      if(id===record.id)continue;
      const other=priceQuotes.get(id);
      if(!other?.paper||other.oracle!==oracle||priceAge(other.checkedAt)>=priceFreshFor)continue;
      const comparable=priceNumber(other.markets?.[subject.finish]?.usd);
      if(comparable!=null)candidates.push(comparable);
    }
    if(candidates.length){
      // Use an actual same-finish comparable, not an interpolated or guessed price.
      candidates.sort((a,b)=>a-b);
      return {amount:candidates[Math.floor((candidates.length-1)/2)],currency:"USD",kind:"estimate",label:record.paper?"Estimate · other printing, same finish":"Estimate · paper printing, same finish"};
    }
    if(refresh&&(!known||priceAge(known.checkedAt)>=priceFreshFor)){
      queueComparablePrice(oracle);
      const related="oracle:"+oracle;
      if(priceUUID.test(oracle)&&(pricePending.has(related)||Date.now()>=(priceRetry.get(related)?.until||0)))onRefresh?.();
    }
  }
  // Old snapshots have no provenance timestamp. Keep them only as a last-resort estimate.
  const legacy=record&&!row?null:priceNumber(subject.legacy);
  if(estimate&&legacy!=null&&key)return {amount:legacy,currency:"USD",kind:"saved",label:"Saved estimate"};
  return null;
}
function priceStillChecking(subject){
  const key=exactPriceKey(subject),record=key&&priceQuotes.get(key);
  if(!key)return false;
  const oracle=record?.oracle||subject.oracle;
  return pricePending.has(key)||priceRetry.get(key)?.attempts>0||
    !!oracle&&(pricePending.has("oracle:"+oracle)||priceRetry.get("oracle:"+oracle)?.attempts>0);
}
function quoteText(quote,preorder=false,subject=null){
  if(!quote)return priceStillChecking(subject)?"Checking price…":"Price unavailable";
  const amount=quote.currency==="EUR"?euroQuote.format(quote.amount):xe(quote.amount,preorder);
  return quote.kind==="market"?amount:amount+" · "+quote.label;
}
// Directory captions show price and certainty, not the full quote provenance.
function directoryQuoteText(quote,subject){
  if(!quote)return priceStillChecking(subject)?"Checking…":"No price";
  const amount=quote.currency==="EUR"?euroQuote.format(quote.amount):xe(quote.amount,false);
  if(quote.kind==="estimate"||quote.kind==="saved")return amount+" est.";
  if(quote.kind==="last"||quote.kind==="alternative"&&quote.label.startsWith("Last verified"))return amount+" last";
  return amount;
}
function quoteUSD(quote){return quote?.currency==="USD"?quote.amount:null}
function cardPanelPriceParts(text){
  const split=text.indexOf(" · ");
  return split<0?[text,""]:[text.slice(0,split),text.slice(split+3)];
}
function cardPanelPriceHTML(text){
  const [amount,detail]=cardPanelPriceParts(text);
  return o(amount)+(detail?' <small class="card-panel-price-status">'+o(detail)+"</small>":"");
}
function livePriceMarkup(card,printing,finish,options={}){
  const subject=priceSubject(card,printing,finish);
  const key=exactPriceKey(subject);
  const stamp=key?"price:"+(key+"|"+subject.finish+"|"+(options.recommendation?"estimate:"+priceNumber(card?.usd):options.preorder?"p":"r")):null;
  if(stamp){
    if(priceViews.size>=1600)priceViews.delete(priceViews.keys().next().value);
    priceViews.set(stamp,{subject,preorder:options.preorder,recommendation:options.recommendation?card:null});
  }
  const tag=options.tag||"span";
  const quote=options.recommendation?recommendationQuote(card,true):resolvePrice(subject);
  const text=options.directory?directoryQuoteText(quote,subject):quoteText(quote,options.preorder,subject);
  return "<"+tag+(options.id?' id="'+options.id+'"':"")+(stamp?' data-card-price="'+o(stamp)+'"':"")+
    (options.directory?' data-directory-price':"")+
    (options.split?' data-price-split data-price-copy="'+o(text)+'"':"")+
    ' class="n">'+(options.split?cardPanelPriceHTML(text):o(text))+"</"+tag+">";
}
function quoteUI(){
  clearTimeout(priceViewTimer);
  priceViewTimer=setTimeout(()=>{
    for(const element of document.querySelectorAll("[data-card-price]")){
      const item=priceViews.get(element.dataset.cardPrice);
      if(!item)continue;
      const quote=item.recommendation?recommendationQuote(item.recommendation,true):resolvePrice(item.subject);
      const label=element.hasAttribute("data-directory-price")?directoryQuoteText(quote,item.subject):quoteText(quote,item.preorder,item.subject);
      if(element.hasAttribute("data-price-split")){
        if(element.dataset.priceCopy!==label){
          element.dataset.priceCopy=label;
          element.innerHTML=cardPanelPriceHTML(label);
        }
      }else if(element.textContent!==label)element.textContent=label;
    }
    if(M.base==="upgrades"&&E?.id&&activePriceBudget?.deck===E.id&&Y.budget===activePriceBudget.budget&&
      !document.querySelector(".viewer,.sheet")&&!document.activeElement?.matches("select")){
      const current=pt();
      if(current?.valid&&priceBudgetKey(current,E)!==activePriceBudget.key){
        if(Y.page&&!upgradeSwapPage(current,Y,Y.page).swaps.length)Y.page=0;
        H(true);
      }
    }
    for(const node of document.querySelectorAll("[data-price-delta]")){
      const entry=priceDeltas.get(node.dataset.priceDelta);
      if(entry){
        const value=upgradeValueDelta(entry);
        if(node.textContent!==value)node.textContent=value;
      }
    }
    const stats=document.getElementById("decklist-stats");
    if(stats&&M.base==="list"){const html=Pi();if(stats.innerHTML!==html)stats.innerHTML=html}
    if(M.base==="deck")updateOverviewMarket();
    if(M.base==="home"||M.base==="decks")updateRenderedCoverMarkets();
    if(j?.priceResult&&!j.pricePicker){
      const previous=j.el.querySelector("[data-live-scan-amount]");
      if(previous){const state=j.priceResult,printing=state.printing||state.referencePrinting;
        const label=scanResultLabel(state,printing,state.finish||scanPricedFinish(printing)||printing?.finishes?.find(f=>Object.hasOwn(Ne,f)));
        if(previous.textContent!==label)renderScanPrice(j)}
    }
  },35);
}
function queueExactPrice(key){
  const gate=priceRetry.get(key);
  if(gate&&Date.now()<gate.until)return;
  if(pricePending.has(key)||pricePending.size>=400)return;
  pricePending.set(key,"exact");
  planPriceRequests();
}
function queueComparablePrice(oracle){
  const key="oracle:"+oracle;
  if(!priceUUID.test(oracle)||pricePending.size>=400||pricePending.has(key)||Date.now()<(priceRetry.get(key)?.until||0))return;
  pricePending.set(key,"related");
  planPriceRequests();
}
function planPriceRequests(delay=120){
  if(priceTimer||priceRunning||!pricePending.size||document.hidden||navigator.onLine===false)return;
  priceTimer=setTimeout(()=>{priceTimer=0;void fetchPrices()},delay);
}
function rememberPriceAttempt(key,success,missing=false){
  const attempts=success?0:Math.min(5,(priceRetry.get(key)?.attempts||0)+1);
  const wait=success?(missing?priceFreshFor:0):Math.max(Math.max(0,In.lock-Date.now()),Math.min(30*60000,15000*2**(attempts-1)));
  priceRetry.delete(key);
  if(wait)priceRetry.set(key,{attempts,until:Date.now()+wait});
  while(priceRetry.size>1000)priceRetry.delete(priceRetry.keys().next().value);
}
async function fetchPrices(){
  if(priceRunning||!pricePending.size||document.hidden||navigator.onLine===false)return;
  priceRunning=true;
  try{
    const ids=[...pricePending.keys()].filter(key=>priceUUID.test(key)).slice(0,75);
    if(ids.length){
      try{
        const data=await Ee("https://api.scryfall.com/cards/collection",{method:"POST",cache:"no-store",
          headers:{"Content-Type":"application/json",Accept:"application/json"},retryTransient:true,
          body:JSON.stringify({identifiers:ids.map(id=>({id}))})});
        if(!Array.isArray(data.data)||!Array.isArray(data.not_found))throw new Error("Invalid price response");
        const asked=new Set(ids),seen=new Set(),absent=new Set(data.not_found.map(row=>row.id));
        for(const row of data.data)if(asked.has(row.id)&&Array.isArray(row.games)&&Array.isArray(row.finishes)){
          rememberPriceRow(row);seen.add(row.id);
        }
        ids.forEach(id=>rememberPriceAttempt(id,seen.has(id)||absent.has(id),absent.has(id)));
      }catch(error){ids.forEach(id=>rememberPriceAttempt(id,false))}
      finally{ids.forEach(key=>pricePending.delete(key))}
    }else{
      const [key]=pricePending.keys();
      try{
        if(key.startsWith("oracle:")){
          const oracle=key.slice(7);
          // Single bounded comparison page. Don't use other languages, variants of a different card or another finish.
          const response=await Ee("https://api.scryfall.com/cards/search?unique=prints&order=released&dir=desc&q="+
            encodeURIComponent("oracleid:"+oracle+" game:paper lang:en"),{cache:"no-store",retryTransient:true});
          if(!Array.isArray(response.data))throw new Error("Invalid comparison response");
          const rows=response.data.filter(row=>isPaperPrintingFor(row,oracle)&&row.lang==="en"&&row.released_at<=new Date().toISOString().slice(0,10)).slice(0,100);
          for(const row of rows)rememberPriceRow(row);
          priceRelated.set(oracle,{checkedAt:Date.now(),ids:rows.map(row=>row.id)});
          if(priceRelated.size>100)priceRelated.delete(priceRelated.keys().next().value);
          rememberPriceAttempt(key,true);
        }else{
          const [set,cn,lang]=key.split("/");
          const row=await Ee("https://api.scryfall.com/cards/"+set+"/"+encodeURIComponent(cn)+"/"+lang,{cache:"no-store",retryTransient:true});
          if(row.status===404)rememberPriceAttempt(key,true,true);
          else{
            if(row.set!==set||String(row.collector_number)!==cn||row.lang!==lang||!priceUUID.test(row.id||""))
              throw new Error("Price response identity mismatch");
            rememberPriceRow(row,Date.now(),key);
            rememberPriceAttempt(key,true);
          }
        }
      }catch(error){rememberPriceAttempt(key,false)}
      finally{pricePending.delete(key)}
    }
  }finally{
    priceRunning=false;
    if(priceWrite){
      priceWrite=false;
      try{localStorage.setItem(priceStoreKey,JSON.stringify([...priceQuotes].filter(([id])=>priceUUID.test(id)).slice(-700)))}catch(error){}
    }
    quoteUI();
    planPriceRequests(Math.max(180,In.lock-Date.now()));
  }
}
window.addEventListener("online",()=>{quoteUI();planPriceRequests()});
document.addEventListener("visibilitychange",()=>{if(!document.hidden){quoteUI();planPriceRequests()}});
setInterval(()=>{if(!document.hidden&&navigator.onLine!==false){quoteUI();planPriceRequests()}},30000);
function deckPriceQuote(card,printing=ge(card)){return resolvePrice(priceSubject(card,printing))}
function deckPriceSummary(cards,qty,{selected=ge,refresh=true,cover=false}={}){
  let cents=0,count=0,priced=0,foreign=0,estimated=0,missing=0,checking=0,refreshing=false;
  const scope=cover?new Map():null;
  if(scope)for(const [slug,num] of Object.entries(qty))if(num>0)scope.set(slug,[slug,num]);
  const onRefresh=cover?()=>{refreshing=true}:undefined;
  for(const card of cards){
    const quantity=qty[card.s]||0;
    if(!quantity)continue;
    count+=quantity;
    const subject=priceSubject(card,selected(card));
    if(scope)scope.set(card.s,[card.s,quantity,exactPriceKey(subject),subject.finish]);
    const quote=resolvePrice(subject,{refresh,onRefresh});
    if(quote?.currency==="USD"){
      cents+=Math.round(quote.amount*100)*quantity;priced+=quantity;
      if(quote.kind!=="market")estimated+=quantity;
    }else if(quote?.currency==="EUR")foreign+=quantity;
    else if(priceStillChecking(subject))checking+=quantity;
    else missing+=quantity;
  }
  const unresolved=Object.values(qty).reduce((sum,num)=>sum+(num>0?num:0),0)-count;
  const summary={usd:cents/100,count:count+unresolved,priced,foreign,estimated,missing:missing+unresolved,checking};
  return scope?{...summary,refreshing,scope:JSON.stringify([...scope.keys()].sort().map(slug=>scope.get(slug)))}:summary;
}
function deckMarketDraft(deck){
  return deck.id===b.id?b:Ua[deck.id];
}
function deckMarketSummary(deck,{refresh=true,cover=false}={}){
  const draft=deckMarketDraft(deck);
  const qty=draft?.qty||deck.cards||{};
  const selected=card=>draft?.pr?.[card.s]||deck.pr?.[card.s]||null;
  return deckPriceSummary(Ve(qty,deck).map(row=>row.c),qty,{selected,refresh,cover});
}
function deckMarketAmount(summary){
  return summary.priced?decklistUSD.format(summary.usd):"—";
}
function deckMarketNotes(summary){
  const notes=[];
  if(summary.priced<summary.count)notes.push(summary.priced?"Partial total":"No USD prices verified yet");
  if(summary.checking)notes.push(summary.checking+" checking price");
  if(summary.missing)notes.push(summary.missing+" unpriced");
  if(summary.foreign)notes.push(summary.foreign+" EUR only · excluded from USD total");
  if(summary.estimated)notes.push(summary.estimated+" estimated or last known");
  return notes;
}
function deckMarketAccessibleLabel(summary){
  const amount=summary.priced?"USD deck value "+deckMarketAmount(summary):"USD deck value unavailable";
  return [amount,...deckMarketNotes(summary)].join("; ");
}
function deckCoverState(deck){
  if(deck.kind==="showcase")return {count:br(deck),complete:false};
  const draft=deckMarketDraft(deck);
  const qty=draft?.qty||deck.cards;
  const count=Ai(qty);
  const edited=draft===b?Dt()>0:!!draft;
  const complete=count===100&&(edited||deck.status!=="complete"?de(qty,deck).ok:true);
  return {count,complete};
}
// Cover totals represent a complete pricing pass, not whichever provider batch arrived first.
const deckCoverMarketSnapshots=new WeakMap();
function deckCoverMarketSnapshot(deck,refresh){
  const summary=deckMarketSummary(deck,{refresh,cover:true});
  const previous=deckCoverMarketSnapshots.get(deck);
  const prior=previous?.scope===summary.scope?previous:null;
  const offline=navigator.onLine===false;
  if(!refresh){
    // A cover may be created before IntersectionObserver has started its quote pass.
    return prior||((summary.priced===summary.count&&!summary.estimated)||offline?summary:null);
  }
  if(!offline&&(summary.refreshing||summary.checking))return prior;
  deckCoverMarketSnapshots.set(deck,summary);
  return summary;
}
function deckCoverMarketLabel(summary){
  return summary?deckMarketAccessibleLabel(summary):"Checking deck market value";
}
function deckCoverPriceChip(deck){
  const summary=deckCoverMarketSnapshot(deck,false),label=deckCoverMarketLabel(summary);
  return '<span class="chip"><b class="n" data-deck-cover-value="'+o(deck.id)+'" title="'+o(label)+
    '" aria-label="'+o(label)+'">'+o(summary?deckMarketAmount(summary):"—")+'</b></span>';
}
let deckCoverPriceObserver,deckCoverPriceScreen,deckCoverScrollTimer,deckCoverScrollUntil=0;
const nearDeckCoverPrices=new Set();
function deckCoverPriceScrolled(){
  deckCoverScrollUntil=performance.now()+220;
  clearTimeout(deckCoverScrollTimer);
  deckCoverScrollTimer=setTimeout(updateRenderedCoverMarkets,245);
}
function bindDeckCoverPrices(){
  deckCoverPriceObserver?.disconnect();
  deckCoverPriceScreen?.removeEventListener("scroll",deckCoverPriceScrolled);
  clearTimeout(deckCoverScrollTimer);
  nearDeckCoverPrices.clear();
  if(M.base!=="home"&&M.base!=="decks"){deckCoverPriceScreen=null;deckCoverScrollUntil=0;return}
  const covers=[...document.querySelectorAll("[data-deck-cover-value]")];
  if(!covers.length)return;
  const screen=covers[0].closest("main.screen");
  if(deckCoverPriceScreen!==screen)deckCoverScrollUntil=0;
  deckCoverPriceScreen=screen;
  screen?.addEventListener("scroll",deckCoverPriceScrolled,{passive:true});
  if(globalThis.IntersectionObserver){
    deckCoverPriceObserver=new IntersectionObserver(entries=>{
      let gained=false;
      for(const {target,isIntersecting} of entries){
        if(!target.isConnected)continue;
        if(isIntersecting){nearDeckCoverPrices.add(target);gained=true}
        else nearDeckCoverPrices.delete(target);
      }
      if(gained)updateRenderedCoverMarkets();
    },{root:screen,rootMargin:"400px 0px"});
    covers.forEach(node=>deckCoverPriceObserver.observe(node));
  }else{
    covers.slice(0,6).forEach(node=>nearDeckCoverPrices.add(node));
    updateRenderedCoverMarkets();
  }
}
function updateRenderedCoverMarkets(){
  const scrolling=performance.now()<deckCoverScrollUntil;
  for(const node of nearDeckCoverPrices){
    const deck=h.decks[node.dataset.deckCoverValue];
    if(!node.isConnected||!deck){nearDeckCoverPrices.delete(node);continue}
    const summary=deckCoverMarketSnapshot(deck,true);
    if(scrolling)continue;
    const amount=summary?deckMarketAmount(summary):"—",label=deckCoverMarketLabel(summary);
    if(node.textContent!==amount)node.textContent=amount;
    if(node.title!==label){node.title=label;node.setAttribute("aria-label",label)}
  }
}
function overviewMarketMarkup(deck){
  const summary=deckMarketSummary(deck);
  return '<span class="chip"><b class="n" id="deck-overview-price" title="USD deck value">'+o(deckMarketAmount(summary))+"</b></span>";
}
function overviewMarketNote(deck){
  const notes=deckMarketNotes(deckMarketSummary(deck)).join(" · ");
  return '<p class="credit" id="deck-overview-price-note"'+(notes?"":" hidden")+'>'+o(notes)+'</p>';
}
function updateOverviewMarket(){
  const element=document.getElementById("deck-overview-price");
  if(!element||!E)return;
  const summary=deckMarketSummary(E),amount=deckMarketAmount(summary);
  if(element.textContent!==amount)element.textContent=amount;
  const note=document.getElementById("deck-overview-price-note");
  if(note){
    const label=deckMarketNotes(summary).join(" · ");
    if(note.textContent!==label)note.textContent=label;
    note.hidden=!label;
  }
}
function isPaperPrintingFor(row,oracle){
  return !!oracle&&row?.oracle_id===oracle&&typeof row.id==="string"&&!!row.id&&
    typeof row.set==="string"&&!!row.set&&typeof row.collector_number==="string"&&!!row.collector_number&&
    Array.isArray(row.games)&&row.games.includes("paper")&&Array.isArray(row.finishes)&&
    row.finishes.some(finish=>Object.hasOwn(Ne,finish));
}
function addPaperPrintings(result,rows,oracle){
  for(const row of rows)if(isPaperPrintingFor(row,oracle)&&!result.has(row.id))result.set(row.id,row);
}
const printingMetadataCache="ec5-printing-metadata-v1";
const printingFreshness=6*60*60*1000,printingCacheLimit=48;
function printingRecordIsFresh(record){
  if(!record)return false;
  const age=Date.now()-record.checkedAt;
  return age>=0&&age<printingFreshness;
}
function availablePrintingRows(record){
  return record.rows.map(row=>{
    rememberPriceRow(row,record.checkedAt);
    if(printingRecordIsFresh(record))return row;
    const stale={...row,prices:null};
    priceReceivedAt.set(stale,record.checkedAt);
    return stale;
  });
}
const printingRecords=new Map(),printingRequests=new Map();
function printingCacheKey(oracle){
  return new URL("printing-cache/"+encodeURIComponent(oracle),location.href).href;
}
async function cachedPrintings(oracle){
  const memory=readRecentEntry(printingRecords,oracle);
  if(memory)return memory;
  try{
    const cache=await caches.open(printingMetadataCache);
    const response=await cache.match(printingCacheKey(oracle));
    if(response){
      const record=await response.json();
      if(Array.isArray(record.rows)&&record.rows.length&&Number.isFinite(record.checkedAt)){
        const rows=new Map();
        addPaperPrintings(rows,record.rows,oracle);
        const newer=readRecentEntry(printingRecords,oracle);
        if(newer)return newer;
        if(rows.size){
          const clean={rows:[...rows.values()],checkedAt:record.checkedAt};
          rememberRecentEntry(printingRecords,oracle,clean,printingCacheLimit);
          return clean;
        }
      }
    }
  }catch(error){}
  return null;
}
async function storePrintings(oracle,record){
  rememberRecentEntry(printingRecords,oracle,record,printingCacheLimit);
  try{
    const cache=await caches.open(printingMetadataCache);
    const key=printingCacheKey(oracle);
    await cache.put(key,new Response(JSON.stringify(record)));
    const entries=await cache.keys();
    await Promise.all(entries.slice(0,Math.max(0,entries.length-printingCacheLimit)).map(entry=>cache.delete(entry)));
  }catch(error){}
}
function Ur(card,onCached,{fresh=false}={}){
  if(!card.oid)return Io(card.n).then(resolved=>{
    if(!resolved.oid)throw new Error("Missing Oracle ID");
    return Ur(resolved,onCached,{fresh});
  });
  const oracle=card.oid;
  const memory=readRecentEntry(printingRecords,oracle);
  if(memory)onCached?.(availablePrintingRows(memory));
  else if(onCached)cachedPrintings(oracle).then(record=>record&&onCached(availablePrintingRows(record)));
  if(!fresh&&printingRecordIsFresh(memory))return Promise.resolve(availablePrintingRows(memory));
  const requestKey=fresh?oracle+":live":oracle;
  if(printingRequests.has(requestKey))return printingRequests.get(requestKey);
  const request=(async()=>{
    const cached=fresh?null:memory||await cachedPrintings(oracle);
    if(printingRecordIsFresh(cached))return availablePrintingRows(cached);
    const rows=new Map(),pages=new Set();
    let url="https://api.scryfall.com/cards/search?order=released&dir=desc&unique=prints&q="+encodeURIComponent("oracleid:"+oracle+" game:paper");
    try{
      while(url){
        if(pages.has(url)||pages.size>=24)throw new Error("Printing results did not finish");
        pages.add(url);
        const page=await Ee(url,{retryTransient:pages.size===1,...(fresh?{cache:"no-cache"}:{})});
        if(!Array.isArray(page.data))throw new Error("Printing results are invalid");
        addPaperPrintings(rows,page.data,oracle);
        url=null;
        if(page.has_more){
          const next=new URL(page.next_page);
          if(next.origin!=="https://api.scryfall.com"||next.pathname!=="/cards/search"||next.username||next.password){
            throw new Error("Printing page is unavailable");
          }
          url=next.href;
        }
      }
      if(!rows.size)throw new Error("No paper printings returned");
      const record={rows:[...rows.values()],checkedAt:Date.now()};
      await storePrintings(oracle,record);
      return availablePrintingRows(record);
    }catch(error){
      if(cached)return availablePrintingRows(cached);
      throw error;
    }
  })().finally(()=>printingRequests.delete(requestKey));
  printingRequests.set(requestKey,request);
  return request;
}function Xi(card,rows){
  const id=ge(card)?.id||card.sid;
  if(id)return id;
  return rows.find(row=>row.set.toUpperCase()===card.set&&row.collector_number===card.cn)?.id||null;
}function Zi(e,t){var n=Xi(e,t);if(!n)return t;var a=t.filter(function(r){return r.id===n});return a.concat(t.filter(function(r){return r.id!==n}))}
function printingThumbnail(printing){
  var images=ya(printing);
  return images.small||images.normal||"";
}
function ka(card){
  if(!card?.oid||navigator.connection?.saveData)return;
  Ur(card).then(function(printings){
    const likely=Zi(card,printings).slice(0,18);
    Zn(likely.map(printingThumbnail));
    Zn(likely.slice(0,4).map(print=>ya(print).normal));
  }).catch(function(){});
}
function warmPrintingFromControl(event){
  var control=event.target.closest?.("[data-print]");
  if(control)ka($(control.dataset.print));
}
document.addEventListener("pointerdown",warmPrintingFromControl,{passive:true});
document.addEventListener("focusin",warmPrintingFromControl);
function Qi(e,requested){var t=$(e);if(!t)return;var n=!!F[e]&&((b.base[e]||0)>0||(b.qty[e]||0)>0);var picker=O={s:e,f:"All",sel:null,fin:null,mine:n,t0:performance.now()};le('<div class="pk-head"><div><h3>Choose a printing</h3><small>'+o(t.n)+' \xB7 paper printings from Scryfall</small></div><button class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div><div class="pk-prev" id="pkprev"></div><div class="pk-filter" id="pkf"></div><div class="pk-list"><div class="pk-grid" id="pkgrid">'+Array(7).join('<div class="ph"><span class="pim"></span><b></b><span></span></div>')+'</div></div><div class="pk-foot"><button class="btn" data-a="closesheet">Cancel</button><button class="btn pri" id="pkuse" data-a="useprint" disabled>'+(n?"Use this printing":"Add this printing to "+o(E.name))+"</button></div>","picker"),wa(t,null);function show(printings,exact){
  if(O!==picker||!document.getElementById("pkgrid"))return;
  picker.rendered=true;
  O.list=Zi(t,printings);
  O.cur=Xi(t,printings);
  if(exact&&!O.list.some(row=>row.id===exact.id))O.list=[exact,...O.list];
  const selection=O.sel&&O.list.find(row=>row.id===O.sel.id);
  const finish=selection?O.fin:requested?.finish;
  O.sel=selection||exact||O.list.find(row=>row.id===O.cur)||O.list[0]||null;
  O.fin=O.sel?.finishes.includes(finish)?finish:O.sel?.finishes.includes(hn(t))?hn(t):O.sel?.finishes[0];
  eo();to();wa(t,O.sel);
  O.ready=performance.now();
  if(requested&&!exact)A("That printing is unavailable. Choose from the available printings.",false);
}
const requestedRow=rows=>requested&&rows.find(row=>row.set===requested.set.toLowerCase()&&String(row.collector_number)===requested.cn);
var list=Ur(t,rows=>{
  if(picker.rendered)return;
  const exact=requestedRow(rows);
  if(!requested||exact)show(rows,exact);
});
if(requested){
  var exact=Ee(printingApi(requested.set,requested.cn)).then(function(row){
    return isPaperPrintingFor(row,t.oid)&&row.set===requested.set.toLowerCase()&&row.collector_number===requested.cn?row:null;
  }).catch(()=>null);
  exact.then(row=>{if(row&&!picker.rendered)show([row],row)});
  Promise.all([list.catch(()=>[]),exact]).then(function([rows,selected]){
    show(rows,selected||requestedRow(rows));
  });
}else list.then(rows=>show(rows,null)).catch(function(){
  var grid=O===picker&&document.getElementById("pkgrid");
  if(grid)grid.outerHTML='<p class="empty">Printings couldn’t load. Check your connection and try again.</p>';
});
}function Gr(e,t){t=t||O.f;var n=St(e);return t==="All"?!0:t==="Alt art"?n.some(function(a){return/Borderless|Full art|Showcase|Extended|Alt frame/.test(a)}):t==="Promos"?n.indexOf("Promo")>-1:t==="Secret Lair"?n.indexOf("Secret Lair")>-1:t==="Foil"?e.finishes.indexOf("foil")>-1||e.finishes.indexOf("etched")>-1:!0}function eo(){var e=document.getElementById("pkf");e&&(e.innerHTML=["All","Alt art","Promos","Secret Lair","Foil"].map(function(t){var n=O.list.filter(function(a){return Gr(a,t)}).length;return n?'<button class="'+(O.f===t?"on":"")+'" data-pf="'+t+'" aria-pressed="'+(O.f===t)+'">'+t+' <span class="n">'+n+"</span></button>":""}).join(""))}function to(){var e=document.getElementById("pkgrid");if(e){var t=O.s+"|"+O.list.map(row=>row.id).join(",");if(e.dataset.k===t){[].forEach.call(e.querySelectorAll("button[data-pid]"),function(a){var r=O.byId[a.dataset.pid],s=!!(O.sel&&O.sel.id===r.id);a.hidden=!Gr(r),a.classList.contains("on")!==s&&(a.classList.toggle("on",s),a.setAttribute("aria-pressed",s))});warmPrintingGrid(e);return}e.dataset.k=t,O.byId={};var n=O.list;e.innerHTML=n.map(function(a,r){O.byId[a.id]=a;var i=O.sel&&O.sel.id===a.id,l=printingThumbnail(a),c=Yi(l);return'<button data-pid="'+a.id+'" class="'+(i?"on":"")+'" aria-pressed="'+i+'"'+(Gr(a)?"":" hidden")+'><span class="pim"><span class="pt"><b>'+o(a.set.toUpperCase())+"</b> #"+o(a.collector_number)+"<br>"+livePriceMarkup(null,a,a.finishes[0])+'</span><img class="'+(c?"on":"")+'" src="'+o(l)+'" alt="'+o(a.set_name)+" #"+o(a.collector_number)+'" width="488" height="680" decoding="async"'+(r>8?' loading="lazy"':' loading="eager"')+"></span><b>"+o(a.set_name)+"</b><span>#"+o(a.collector_number)+" \xB7 "+livePriceMarkup(null,a,a.finishes[0])+"</span>"+(a.id===O.cur?"<em>"+(O.mine?"In your deck":"Default")+"</em>":St(a).length?"<em>"+o(St(a)[0])+"</em>":"<em>&nbsp;</em>")+"</button>"}).join("")+(O.list.more?'<p class="credit" style="grid-column:1/-1">Showing the newest '+O.list.length+" printings.</p>":"");
  e.querySelectorAll(".pim img").forEach(function(image){
    if(image.complete&&image.naturalWidth)image.classList.add("on");
    if(cardArtObserver)cardArtObserver.observe(image);
  });
  warmPrintingGrid(e);
}}function warmPrintingGrid(grid){
  const images=[...grid.querySelectorAll("button:not([hidden]) img")].slice(0,18);
  for(const image of images)image.loading="eager";
  Zn(images.map(image=>image.getAttribute("src")));
}
function wa(e,t){var n=document.getElementById("pkprev");if(n){var a,r=e.n,s;if(!t)a=Te(e),s='<div class="meta"><b>'+o(Va(e))+'</b><span>Current printing</span><div class="fin"><button class="on" disabled>'+Ne[hn(e)]+livePriceMarkup(e,ge(e),hn(e),{tag:"b"})+"</button></div></div>";else{var i=t.finishes.filter(function(d){return Ne[d]});i.indexOf(O.fin)<0&&(O.fin=i[0]),a=ya(t).normal,r=e.n+", "+t.set_name,s='<div class="meta"><b>'+o(t.set_name)+"</b><span>"+o(t.set.toUpperCase())+" #"+o(t.collector_number)+" \xB7 "+o((t.released_at||"").slice(0,4))+(t.artist?" \xB7 "+o(t.artist):"")+"</span>"+(St(t).length?'<span class="iris">'+o(St(t).join(" \xB7 "))+"</span>":"")+'<div class="fin" role="radiogroup" aria-label="Finish">'+i.map(function(d){return'<button role="radio" aria-checked="'+(O.fin===d)+'" class="'+(O.fin===d?"on":"")+'" data-fin="'+d+'">'+Ne[d]+livePriceMarkup(e,t,d,{tag:"b"})+"</button>"}).join("")+"</div>"+(O.fin?$a(e,Wr(t,O.fin)):"")+"</div>"}n.querySelector("img, .img-fallback")||(n.innerHTML='<img class="cardimg" alt="'+o(r)+'" width="488" height="680" decoding="async"><div class="meta"></div>');var l=n.querySelector(".meta");l?l.outerHTML=s:n.insertAdjacentHTML("beforeend",s);
  const preview=n.querySelector("img");
  const thumbnail=t&&printingThumbnail(t);
  if(preview&&thumbnail&&!Ps(a)&&Ps(thumbnail)){preview.src=thumbnail;preview.alt=r}
  Za(n,a,r);
  refreshPreviewFaceControl(n,n.querySelector(".meta"));
  var c=document.getElementById("pkuse");if(c){var u=O.mine&&t&&t.id===O.cur&&O.fin===hn(e);c.disabled=!t||u,c.textContent=u?"Current printing":O.mine?"Use this printing":"Add this printing to "+E.name}}}function Wr(e,t){var n=ya(e),back=e.card_faces?.[1]?.image_uris;return{id:e.id,layout:e.layout,reverse:back?{normal:back.normal||back.large,large:back.large||back.normal}:null,set:e.set,set_name:e.set_name,cn:e.collector_number,finish:t,lang:e.lang,usd:Hr(e,t),normal:n.normal,large:n.large||n.normal,small:n.small,art:n.art_crop,artist:e.artist,tcg:e.tcgplayer_id||null,tcgE:e.tcgplayer_etched_id||null,purchase:e.purchase_uris&&e.purchase_uris.tcgplayer||null}}function refreshDeckPrinting(card){
  var button=document.getElementById("g-"+card.s)?.querySelector("button.open");
  var url=Te(card);
  const metadata=button?.querySelector(".decklist-row-copy small");
  if(metadata)metadata.innerHTML=decklistRowMetadata(card,b.qty[card.s]||0);
  if(button&&url){
    var previous=button.querySelector("img.cardimg");
    if(previous?.getAttribute("src")!==url){
      bn(url,true).then(function(){
        if(!button.isConnected||Te(card)!==url)return;
        var template=document.createElement("template");
        template.innerHTML=be(card,{thumb:1,eager:true});
        const art=template.content.firstElementChild;
        if(previous)previous.replaceWith(art);else button.prepend(art);
        Qa(button);
      }).catch(function(){
        if(button.isConnected&&Te(card)===url)Qn(button,card.n);
      });
    }
  }
  var stats=document.getElementById("decklist-stats");
  if(stats)stats.innerHTML=Pi();
  if(E.cmd[0]===card.s)refreshDecklistCommanderArt();
  Tn();
}
function Fd(){var e=$(O.s),t=O.sel;if(t){if(!O.mine){var n=te[e.s]||Wt(t);K(),mr(n,{pr:Wr(t,O.fin)});return}var a=b.pr[e.s]||null;b.hist.push({t:"pr",s:e.s,prev:a}),b.pr[e.s]=Wr(t,O.fin),K(),M.base==="list"?refreshDeckPrinting(e):On(e.s,!0),Jt(),L.back=false,zr(),Xt(),_d()}}var Ca=null;function _d(){var e=Ca;if(Ca=null,!(!e||M.base!=="list"||document.querySelector(".viewer"))){var t=document.getElementById("g-"+e.s);if(!t){ve(e.y);return}var n=t.getBoundingClientRect().top-e.top;Math.abs(n)>.5&&Vn(n);var a=getComputedStyle(document.documentElement).getPropertyValue("--chrome-accent").trim();t.animate([{boxShadow:"0 0 0 3px "+a},{boxShadow:"0 0 0 0 transparent"}],{duration:1100,easing:"ease-out"})}}document.addEventListener("load",function(e){var t=e.target;t.tagName==="IMG"&&t.parentNode&&t.parentNode.classList&&t.parentNode.classList.contains("pim")&&t.classList.add("on")},!0);var W=null,Xe=null,Ea=0;function no(e){if(!e)return e;if(/^https:\/\/cards\.scryfall\.io\/(small|normal)\//.test(e))return e.replace(/\/(small|normal)\//,"/large/");if(/^https:\/\/api\.scryfall\.com\/cards\//.test(e)&&/format=image/.test(e))return/version=/.test(e)?e.replace(/version=(?!png\b)[a-z_]+/,"version=large"):e+"&version=large";var t=e.match(/^(.*\/)?img\/(?:t\/)?([a-z0-9-]+?)(-back)?(-lg)?\.webp(.*)$/);return t?(t[1]||"")+"img/"+t[2]+(t[3]||"")+"-lg.webp":e}var cardArtObserver=typeof IntersectionObserver==="function"?new IntersectionObserver(function(entries){
  entries.forEach(function(entry){
    if(!entry.isIntersecting)return;
    cardArtObserver.unobserve(entry.target);
    if(entry.target.isConnected){
      const image=entry.target;
      image.loading="eager";
      const nearby=image.currentSrc||image.getAttribute("src");
      Zn([nearby],true);
      if(!image.closest("#pkgrid"))Zn([enlargedArtwork(image)]);
    }
  });
},{rootMargin:"150% 0px"}):null;
function warmVisibleCardArt(root){
  if(!cardArtObserver||navigator.connection?.saveData)return;
  root.querySelectorAll("img.cardimg, img[data-lb], [data-lb] img, .fr-th img, #cdimg img, #pkprev img").forEach(function(image){
    if(image.dataset.warmArtwork)return;
    image.dataset.warmArtwork="1";
    cardArtObserver.observe(image);
  });
}
function enlargedArtwork(image){
  if(image.closest(".slot")&&L.list.length)return image.dataset.viewerArt||Od(L.list[L.i],0);
  return no(image.getAttribute("data-print-art")||image.getAttribute("data-src")||image.currentSrc||image.getAttribute("src"));
}
var pendingCardOpen;
function displayedCardArt(control){
  const image=control.querySelector("img");
  return image?.complete&&image.naturalWidth&&!image.hidden?image.currentSrc||image.src:null;
}
function rememberViewerTiles(control){
  const pair=control.closest(".pair");
  const list=control.closest(".synergy-candidates");
  const controls=pair?pair.querySelectorAll("[data-card]"):list?list.querySelectorAll("[data-synergy-name]"):[control];
  L.tileArt=new Map();
  for(const tile of controls){
    const url=displayedCardArt(tile);
    if(url)L.tileArt.set(tile.dataset.card,url);
  }
}
function zd(e){var t=e.closest("[data-s],[data-card],[data-lbs]");return t?t.getAttribute("data-lbs")||t.getAttribute("data-card")||t.getAttribute("data-s"):null}function ao(e,t){if(!e||e.tagName!=="IMG"||document.querySelector(".lb")||e.closest(".lb,.brand,.dthumb,.home,.si-col,.row-deck,.dtile,.lay-art,.covuse,.mana,.pk-list,#pkgrid,.cd-prints"))return!1;if(e.closest(".slot")){var n=e.closest(".slot");return!n.classList.contains("side")&&!(L.swiped&&performance.now()-L.swiped<400)}return e.closest("#cdimg,#pkprev,[data-lb]")?!0:!(!e.classList.contains("cardimg")||e.closest("[data-card],[data-cxpick],[data-addpick],[data-a],[data-pid],[data-print],a[href]"))}function Vr(e,hasReverse){var t=getComputedStyle(document.documentElement),n=parseFloat(t.getPropertyValue("--sat"))||0,a=parseFloat(t.getPropertyValue("--sab"))||0,r=window.innerWidth,s=window.innerHeight,i=r<700?10:24,l=Math.max(n+8+44+8,n+i),c=a+i+(hasReverse?52:0),u=Math.max(1,r-2*i),d=Math.max(1,s-l-c);(!e||!isFinite(e))&&(e=63/88);var f,p;return u/d>e?(p=d,f=p*e):(f=u,p=f/e),{x:(r-f)/2,y:l+(d-p)/2,w:f,h:p}}function Hd(e,t){if(e.closest(".slot")&&L.list.length)return{list:L.list.map(card=>card.s),i:L.i,fromCD:false};var n=[],a={};function r(s){s&&!a[s]&&$(s)&&(a[s]=1,n.push(s))}if(e.closest(".disc .fr-th")&&Et.viewerResults)Et.viewerResults.forEach(r);else [document.querySelector("main.screen"),document.querySelector(".sheet")].forEach(function(s){s&&[].forEach.call(s.querySelectorAll("[data-cxpick],[data-slcard],[data-card],[data-lbs]"),function(i){r(i.getAttribute("data-cxpick")||i.getAttribute("data-slcard")||i.getAttribute("data-card")||i.getAttribute("data-lbs"))})});t&&n.indexOf(t)<0&&n.unshift(t);return{list:n,i:t?Math.max(0,n.indexOf(t)):0,fromCD:!!(e&&(e.closest("#cdimg")||document.querySelector(".cdsheet")))}}
function enlargedNeighborSources(view,card,printing){
  const tile=view.tileArt?.get(card.s);
  if(printing){
    const id=exactArtworkPrinting(printing.id)?printing.id:null;
    // A saved or release printing cannot borrow the base card's artwork.
    const exact=url=>url&&(!id||!url.startsWith("https://cards.scryfall.io/")||
      (url.includes("/front/")&&url.includes("/"+id+".")));
    return [...new Set([printing.large,id&&We(id,"large"),printing.normal,id&&We(id,"normal"),
      id&&We(id,"small"),tile].filter(exact))];
  }
  if(view.upgrades)return [...new Set([...synergyArtSources(card,view.deck),tile].filter(Boolean))];
  const normal=Te(card,false,view.deck);
  return [...new Set([no(Te(card,true,view.deck)),normal,Is(normal),tile].filter(Boolean))];
}
function enlargedNeighbor(view,index){
  const release=view.releaseCards?.[index];
  const name=view.synergy?.[index],slug=view.list[index];
  let card=release?.card||(name?synergyCard(name):view.carouselCards?.[index]||slug&&$(slug));
  if(!card)return null;
  view.neighbors ||= new Map();
  if(view.neighbors.has(index))return view.neighbors.get(index);
  const printing=release?.printing||(view.deck?(view.deck===E?ge(card):view.deck.pr?.[card.s]):null);
  const image=new Image();
  image.className="lb-img";
  image.alt=card.n;
  image.draggable=false;
  image.dataset.lbs=card.s;
  const neighbor={image,card,printing,url:null,loadingUrl:null,decoded:false,urgent:false};
  view.neighbors.set(index,neighbor);
  const current=()=>W===view&&view.neighbors.get(index)===neighbor;
  async function load(){
    let sources=enlargedNeighborSources(view,card,printing);
    if(!sources.length&&name&&!printing){
      await prepareSynergyCards([name]);
      if(!current())return false;
      card=synergyCard(name);
      if(!upgradeImage(card,view.deck)&&neighbor.urgent&&navigator.onLine!==false&&In.lock<=Date.now())
        card=await lookupSynergyCard(name,{urgent:true}).catch(()=>card);
      if(!current())return false;
      neighbor.card=card;
      image.dataset.lbs=card.s;
      sources=enlargedNeighborSources(view,card,null);
    }
    neighbor.preferred=sources[0];
    neighbor.failure=sources.length?"source-load-failed":"no-source";
    if(name&&!printing){
      const quick=synergyThumbnailSources(card,view.deck);
      sources=[...new Set([...sources.filter(Ps),...quick,...sources])];
      if(neighbor.preferred)bn(neighbor.preferred,neighbor.urgent).catch(()=>{});
    }
    if(navigator.onLine===false){
      sources=[...sources.filter(Ps),...sources.filter(url=>!Ps(url))];
    }
    for(const url of sources){
      if(!current())return false;
      neighbor.loadingUrl=url;
      try{
        await bn(url,neighbor.urgent);
        if(!current())return false;
        image.src=url;
        if(image.decode)await image.decode();
        if(!current())return false;
        if(!image.naturalWidth){neighbor.failure="decode-failed";continue}
        neighbor.url=url;
        neighbor.decoded=true;
        return true;
      }catch(error){
        neighbor.failure=error?.name==="ArtworkTimeoutError"?"source-timeout":
          error?.name==="EncodingError"?"decode-failed":"source-load-failed";
      }
    }
    return false;
  }
  neighbor.ready=load().catch(()=>false).finally(()=>{neighbor.loadingUrl=null});
  return neighbor;
}
function warmEnlargedNeighbors(view){
  var nearby=new Set([-1,1,-2,2].map(offset=>view.i+offset));
  nearby.delete(view.i);
  for(var index of view.neighbors?.keys()||[]){
    if(!nearby.has(index))view.neighbors.delete(index);
  }
  for(var index of nearby)enlargedNeighbor(view,index);
}
function enlargedStatus(view,text){
  var status=view.d.querySelector(".lb-status");
  if(status){status.textContent=text;status.hidden=!text}
}
function drainEnlargedSteps(view){
  if(W!==view||view.phase!=="open"||view.dragging||view.slide||view.requestedIndex!=null)return;
  while(view.queuedSteps?.length){
    if(commitEnlargedStep(view,view.queuedSteps.shift()))return;
  }
}
function stepEnlarged(view,step){
  if(view.phase==="closing"||view.phase==="leaving")return false;
  view.retryStep=null;
  if(view.phase==="entering"||view.slide||view.requestedIndex!=null||view.queuedSteps?.length){
    const backlog=view.queuedSteps ||= [];
    if(backlog.at(-1)===-step)backlog.pop();
    else if(backlog.length<8)backlog.push(step);
    return true;
  }
  return commitEnlargedStep(view,step);
}
function commitEnlargedStep(view,step){
  var index=view.i+step;
  if(!view.list?.[index])return false;
  var next=enlargedNeighbor(view,index);
  if(!next)return false;
  enlargedStatus(view,"");
  if(next.decoded){showEnlargedNeighbor(view,index,next,step);return true}
  view.requestedIndex=index;
  next.urgent=true;
  if(next.loadingUrl)bn(next.loadingUrl,true).catch(()=>{});
  clearEnlargedDragPreview(view);
  view.tx=0;
  view.ty=0;
  Ze(view,!view.red);
  // Keep the last card visible until both its return and neighbor decode finish.
  const settling=view.artSettle;
  Promise.all([next.ready,settling?.finished.catch(()=>{})]).then(function([ok]){
    if(W!==view||view.phase!=="open"||view.requestedIndex!==index)return;
    if(ok){
      const show=()=>{if(W===view&&view.phase==="open"&&view.requestedIndex===index)showEnlargedNeighbor(view,index,next,step,false)};
      if(view.dragging)view.afterDrag=show;
      else show();
    }else{
      view.requestedIndex=null;
      view.queuedSteps=[];
      view.neighbors.delete(index);
      view.retryStep=step;
      recordDiagnostic("artwork.swipe-"+(navigator.onLine===false?"browser-offline":next.failure||"unavailable"));
      enlargedStatus(view,"Couldn’t load "+next.card.n+". Swipe again to retry.");
    }
  });
  return true;
}
window.addEventListener("online",()=>{
  const view=W;
  if(!view&&L.ctx?.synergy&&document.querySelector(".viewer")){
    const center=L.slots.find(slot=>slot.k===0);
    if(center&&!center.hi.classList.contains("on"))Dd(center,true);
  }
  if(!view||view.phase!=="open"||view.dragging||view.faceTurn||view.slide||view.requestedIndex!=null)return;
  if(view.retryStep){stepEnlarged(view,view.retryStep);return}
  if(view.back||view.s!==1||!view.preferredFront||view.preferredFront===view.front)return;
  const image=view.img,url=view.preferredFront;
  bn(url,true).then(()=>{
    if(W!==view||view.phase!=="open"||view.img!==image||view.back||view.faceTurn||view.dragging||view.s!==1||view.requestedIndex!=null)return;
    view.front=view.lo=url;
    image.src=url;
  }).catch(()=>{});
});
function clearEnlargedDragPreview(view){
  if(view.dragPreview)view.dragPreview.image.remove();
  view.dragPreview=null;
}
function paintEnlargedDrag(view){
  Ze(view,false);
  var direction=Math.sign(-view.tx);
  var next=direction&&view.neighbors?.get(view.i+direction);
  if(view.red||lightboxReducedMotion.matches||view.s!==1||view.ty||!next?.decoded){
    clearEnlargedDragPreview(view);
    return;
  }
  if(view.dragPreview!==next){
    clearEnlargedDragPreview(view);
    view.exiting?.remove();
    var image=next.image;
    var frame=Vr(image.naturalWidth/image.naturalHeight||view.ar,!!reverseFaceArtwork(next.card,next.printing,true));
    image.style.cssText="left:"+frame.x+"px;top:"+frame.y+"px;width:"+frame.w+"px;height:"+frame.h+"px;pointer-events:none";
    image.setAttribute("aria-hidden","true");
    view.img.after(image);
    view.dragPreview=next;
  }
  var distance=Math.max(view.f.w+18,window.innerWidth);
  next.image.style.transform="translate3d("+(direction*distance+view.tx)+"px,0,0)";
}
function showEnlargedNeighbor(view,index,next,direction,animate=true){
  if(W!==view||view.phase!=="open")return;
  enlargedStatus(view,"");
  view.requestedIndex=null;
  view.retryStep=null;
  view.exiting?.remove();
  var outgoing=view.img, image=next.image;
  var distance=Math.max(view.f.w+18,window.innerWidth);
  if(view.dragPreview!==next)clearEnlargedDragPreview(view);
  view.dragPreview=null;
  image.removeAttribute("aria-hidden");
  Ze(view,false);
  var start=direction*distance+(view.s===1?view.tx:0);
  var frame=Vr(image.naturalWidth&&image.naturalHeight?image.naturalWidth/image.naturalHeight:view.ar,!!reverseFaceArtwork(next.card,next.printing,true));
  if(image.naturalWidth&&image.naturalHeight)view.ar=image.naturalWidth/image.naturalHeight;
  view.neighbors.delete(index);
  view.i=index;
  view.img=image;
  view.c=next.card;
  view.printing=next.printing;
  view.lo=view.front=next.url;
  view.preferredFront=next.preferred;
  view.f=frame;
  view.s=1;
  view.tx=0;
  view.ty=0;
  view.back=false;
  view.d.dataset.zoom="1";
  view.d.setAttribute("aria-label","Enlarged card: "+next.card.n);
  var flip=view.d.querySelector(".lb-flip");
  flip.removeAttribute("aria-busy");
  view.faceTurn=null;
  const reverse=enlargedReverse(view);
  updateFaceControl(flip,reverse,false);
  Zn([reverse],true);
  image.style.cssText="left:"+frame.x+"px;top:"+frame.y+"px;width:"+frame.w+"px;height:"+frame.h+"px";
  if(view.red||lightboxReducedMotion.matches||!animate||!image.animate){
    outgoing.replaceWith(image);
  }else{
    view.exiting=outgoing;
    if(outgoing.nextElementSibling!==image)outgoing.after(image);
    var timing={duration:145,easing:"cubic-bezier(.2,.75,.25,1)",fill:"forwards"};
    var current=outgoing.style.transform||"none";
    outgoing.setAttribute("aria-hidden","true");
    outgoing.style.pointerEvents="none";
    var exit=outgoing.animate(
      [{transform:current},{transform:"translate3d("+(-direction*distance)+"px,0,0)"}],timing
    );
    view.slideExit=exit;
    const discard=()=>{if(view.exiting===outgoing){view.exiting=null;view.slideExit=null;}outgoing.remove();};
    exit.finished.then(discard,discard);
    view.slide=image.animate(
      [{transform:"translate3d("+start+"px,0,0)"},{transform:"translate3d(0,0,0)"}],
      {duration:timing.duration,easing:timing.easing}
    );
    var slide=view.slide;
    slide.finished.then(()=>{
      if(W!==view||view.slide!==slide)return;
      view.slide=null;
      drainEnlargedSteps(view);
    },()=>{});
  }
  warmEnlargedNeighbors(view);
  if(!view.slide&&view.queuedSteps?.length)queueMicrotask(()=>drainEnlargedSteps(view));
}
const printingPreviewRows="#pkgrid [data-pid], #cdstrip [data-cdp]";
const printingPreviewTargets=printingPreviewRows+", #pkprev img, .cdsheet #cdimg img";
function printingPreviewSelection(card,row,finish){
  const images=Ke(row);
  const sources=[...new Set([images.png,images.large,no(images.normal),images.normal].filter(Boolean))];
  return {card,printing:Wr(row,finish),printingPreview:sources};
}
function enlargedSelection(image){
  const row=image.closest(printingPreviewRows);
  if(row){
    const printing=row.dataset.pid?O.byId?.[row.dataset.pid]:q.list?.find(item=>item.id===row.dataset.cdp);
    const card=row.dataset.pid?$(O.s):q.c;
    return printing&&card?{...printingPreviewSelection(card,printing,printing.finishes[0]),printingRow:true}:null;
  }
  const slot=image.closest(".slot");
  if(slot){
    const card=L.list[L.i];
    if(!card||slot.classList.contains("side")||slot.dataset.s!==card.s)return null;
    return {card,printing:ge(card),back:L.back,carousel:true};
  }
  if(image.closest("#pkprev")){
    const card=$(O.s);
    return O.sel?printingPreviewSelection(card,O.sel,O.fin):{card,printing:card&&ge(card)};
  }
  if(image.closest("#cdimg"))return q.p?printingPreviewSelection(q.c,q.p,q.fin):{card:q.c,printing:null};
  const slug=zd(image),card=(image.dataset.directoryArt?Et.exactCards?.get(image.dataset.directoryArt):null)||(slug?$(slug):null);
  if(card&&image.dataset.releaseArt)
    return releaseViewerEntry(card,image.dataset.releaseArt,image.dataset.releaseSid,image.dataset.releaseKey);
  const combo=!!image.closest(".combo-card");
  return {card,printing:combo&&card?E?.pr?.[card.s]||null:null,combo};
}
function selectedEnlargedArtwork(image,selection){
  if(selection?.printingPreview)return selection.printingPreview[0];
  if(!selection?.carousel&&selection?.printing){
    return no(selection.printing.large||selection.printing.normal)||enlargedArtwork(image);
  }
  if(selection?.combo&&selection.card)return Te(selection.card,true,null)||enlargedArtwork(image);
  return enlargedArtwork(image);
}
function refreshPreviewFaceControl(container,target){
  if(!container||!target)return;
  let button=target.querySelector(".preview-face");
  if(!button){
    target.insertAdjacentHTML("beforeend",faceControl("preview-face","previewface"));
    button=target.querySelector(".preview-face");
    button.querySelector("span").textContent="View back face";
  }
  const image=container.querySelector("img");
  const selected=image&&enlargedSelection(image);
  button.hidden=!reverseFaceArtwork(selected?.card,selected?.printing,true);
  button.dataset.preview=container.id;
}
I.previewface=data=>{
  const image=document.getElementById(data.preview)?.querySelector("img");
  if(image)Sa(image,true);
};
const lightboxReducedMotion=matchMedia("(prefers-reduced-motion: reduce)");
let lightboxHistorySequence=0;
const lightboxHistoryEpoch=Math.random().toString(36).slice(2);
function visibleCardRect(element){
  if(!element?.isConnected)return null;
  const r=element.getBoundingClientRect();
  if(r.width<2||r.height<2||r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth)return null;
  return {x:r.left,y:r.top,w:r.width,h:r.height};
}
function sharedCardMatrix(rect,frame){
  return "translate3d("+(rect.x-frame.x)+"px,"+(rect.y-frame.y)+"px,0) scale("+rect.w/frame.w+","+rect.h/frame.h+")";
}
function hideSharedOrigin(view,node){
  if(view.hiddenSource===node)return;
  view.hiddenSource?.classList.remove("lb-shared-source-hidden");
  view.hiddenSource=node;
  node?.classList.add("lb-shared-source-hidden");
}
function stopSharedMotion(view){
  clearTimeout(view.sharedWatchdog);view.sharedWatchdog=0;
  if(!view.sharedMotion)return;
  const old=view.sharedMotion;
  view.sharedMotion=null;
  old.forEach(animation=>{animation.onfinish=null;animation.cancel();});
}
function animateSharedCard(view,{from,to,shadeFrom,shadeTo,surfaceFrom,surfaceTo,duration,done}){
  stopSharedMotion(view);
  const image=view.img,bg=view.d.querySelector(".lb-bg"),surface=view.sourceContent;
  const timing={duration,easing:"cubic-bezier(.24,.72,.26,1)",fill:"both"};
  const start=sharedCardMatrix(from,view.f),end=sharedCardMatrix(to,view.f);
  image.style.transformOrigin="0 0";
  image.style.transform=end;
  bg.style.opacity=shadeTo;
  if(surface)surface.style.opacity=surfaceTo;
  view.d.classList.add("is-shared-moving");
  const art=image.animate([{transform:start},{transform:end}],timing);
  const backdrop=bg.animate([{opacity:shadeFrom},{opacity:shadeTo}],timing);
  const underlay=surface?.animate([{opacity:surfaceFrom},{opacity:surfaceTo}],timing);
  const controls=[...view.d.querySelectorAll(".lb-x,.lb-flip,.card-viewer-grip")].map(el=>
    el.animate([{opacity:shadeFrom},{opacity:shadeTo}],timing));
  const motions=[art,backdrop,underlay,...controls].filter(Boolean);
  view.sharedMotion=motions;
  const finish=()=>{
    if(W!==view||view.sharedMotion!==motions)return;
    stopSharedMotion(view);
    view.d.classList.remove("is-shared-moving");
    done();
  };
  art.onfinish=finish;
  const verifyCompletion=()=>{
    if(W!==view||view.sharedMotion!==motions)return;
    if(art.playState==="paused"){view.sharedWatchdog=setTimeout(verifyCompletion,120);return;}
    finish();
  };
  view.sharedWatchdog=setTimeout(verifyCompletion,duration+120);
}
function completeSharedEntry(view){
  if(W!==view)return;
  stopSharedMotion(view);
  view.d.classList.remove("is-shared-moving");
  view.phase="open";
  view.img.style.transform="";
  view.img.style.transformOrigin="";
  view.d.querySelector(".lb-bg").style.opacity="1";
  if(view.sourceContent)view.sourceContent.style.opacity="0";
  if(view.flipOnEnter){view.flipOnEnter=false;Gd();}
  drainEnlargedSteps(view);
}
function startSharedEntry(view,from){
  const bg=view.d.querySelector(".lb-bg"),surface=view.sourceContent;
  const startShade=Number(getComputedStyle(bg).opacity);
  const startSurface=surface?Number(getComputedStyle(surface).opacity):1;
  view.phase="entering";
  view.d.classList.add("in");
  if(!from||view.red||lightboxReducedMotion.matches||!view.img.animate){completeSharedEntry(view);return;}
  animateSharedCard(view,{from,to:view.f,shadeFrom:startShade,shadeTo:1,surfaceFrom:startSurface,surfaceTo:0,
    duration:235,done:()=>completeSharedEntry(view)});
}
function syncSharedReturn(view){
  const viewer=view.sourceSurface;
  if(!viewer?.isConnected||!view.c)return visibleCardRect(view.srcImg);
  const index=L.list.findIndex(card=>card.s===view.c.s);
  if(index>=0&&(index!==L.i||L.back!==view.back)){
    Jt();
    L.i=index;L.back=view.back;
    zr();Xt();ka(L.list[index]);
  }
  const center=L.slots.find(slot=>slot.k===0);
  if(index>=0&&center?.el.dataset.s===view.c.s){
    const slide=center.el.querySelector(".slide");
    hideSharedOrigin(view,slide);
    view.returnSlot=center;
    return visibleCardRect(slide);
  }
  return visibleCardRect(view.srcImg);
}
function stopLightboxWork(view){
  view.intent=null;view.requestedIndex=null;view.afterDrag=null;view.queuedSteps=[];view.retryStep=null;
  view.faceTurn=null;stopCardTurn(view.img);
  view.artSettle?.cancel();view.artSettle=null;
  view.slide?.cancel();view.slide=null;
  view.slideExit?.cancel();view.slideExit=null;
  clearEnlargedDragPreview(view);
  view.exiting?.remove();view.exiting=null;
  for(const image of view.d.querySelectorAll(".lb-stage .lb-img"))if(image!==view.img)image.remove();
}
function promoteSharedReturn(view,restore=true){
  if(view.artworkReturned)return;
  view.artworkReturned=true;
  // Atomically promote the already-decoded returning bitmap before uncovering
  // the regular viewer. Do not ask the old slot to reload the same artwork.
  const center=view.returnSlot;
  if(restore&&center?.el.isConnected&&center.el===view.hiddenSource?.closest(".slot")&&
       center.el.dataset.s===view.c?.s&&view.img.naturalWidth&&view.img.currentSrc){
    const bitmap=view.img,previous=center.hi;
    bitmap.className="cardimg hi on";
    bitmap.style.cssText="";
    bitmap.dataset.viewerArt=bitmap.getAttribute("src")||view.lo;
    bitmap.dataset.transitionReturned="1";
    bitmap.removeAttribute("aria-hidden");
    bitmap.alt=view.c.n;
    previous.replaceWith(bitmap);center.hi=bitmap;
  }
  view.d.hidden=true;
  view.d.style.display="none";
  view.d.remove();
  hideSharedOrigin(view,null);
  if(view.sourceSurface){
    if(view.sourceContent)view.sourceContent.style.opacity=view.sourceOpacity;
    view.sourceSurface.classList.remove("lb-source-fading");
    delete view.sourceSurface.dataset.artworkFrozen;
    if(restore&&view.sourceSurface.isConnected)
      for(const slot of L.slots)if(!slot.hi.classList.contains("on"))Dd(slot,true);
  }
  releaseCoreModal(view.d,false);
}
function finishSharedLightbox(view,{restore=true}={}){
  if(view.finished)return;
  view.finished=true;
  clearTimeout(view.exitFallback);
  stopSharedMotion(view);
  view.cancelPull?.();
  stopLightboxWork(view);
  promoteSharedReturn(view,restore);
  if(W===view)W=null;
  if(!restore)return;
  if(view.sourceSurface?.isConnected&&view.c&&L.list[L.i]?.s===view.c.s&&et[M.base]&&location.hash.includes("/c/")){
    history.replaceState(history.state,"",location.pathname+location.search+"#/"+M.base+"/"+b.id+"/c/"+view.c.s);
  }
  const reopen=view.fromCD&&view.c&&(q?.s!==view.c.s||!document.querySelector(".cdsheet"));
  if(reopen)ut(view.c.s,{sheetY:view.sheetY});
  else if(view.sheetY!=null)vr(view.sheetY);
  if(Math.abs(re()-view.y)>1)ve(view.y);
  const focus=view.src?.isConnected?view.src:document.querySelector(".v-top button");
  try{focus?.focus({preventScroll:true});}catch(error){}
  if(view.reopen?.isConnected){
    const wanted=view.reopen;
    queueMicrotask(()=>{if(!W&&wanted.isConnected)Sa(wanted);});
  }
}
function leaveSharedHistory(view,fromHistory){
  if(W!==view)return;
  if(!fromHistory&&history.state?.lb===view.historyKey){
    view.phase="leaving";
    view.d.inert=true;
    // The animated image remains mounted only until the atomic bitmap handoff.
    // No post-transition raster is permitted while the browser traverses history.
    view.d.style.visibility="hidden";
    promoteSharedReturn(view);
    try{
      history.back();
      view.exitFallback=setTimeout(()=>{
        if(W!==view||view.phase!=="leaving")return;
        if(history.state?.lb===view.historyKey)history.replaceState(view.previousHistory,"");
        finishSharedLightbox(view);
      },300);
      return;
    }catch(error){}
  }
  finishSharedLightbox(view);
}
function Sa(e,showBack=false){
  if(W){
    if(W.phase==="closing"&&e===W.srcImg)startSharedEntry(W,visibleCardRect(W.img));
    else if(W.phase==="leaving")W.reopen=e;
    return;
  }
  const selection=enlargedSelection(e),url=selectedEnlargedArtwork(e,selection);
  if(!selection)return;
  if(!url){if(selection.printingPreview)A("Full-size artwork is unavailable for this printing.",false);return}
  const intent={};
  pendingCardOpen=intent;
  function open(image,source=url){
    if(pendingCardOpen!==intent||W||!e.isConnected)return;
    const current=enlargedSelection(e);
    if(selectedEnlargedArtwork(e,current)!==url)return;
    if(current?.card!==selection.card||current?.back!==selection.back||
       current?.printing?.id!==selection.printing?.id)return;
    pendingCardOpen=null;
    openDecodedCard(e,source,image,selection);
    if(showBack)Gd();
  }
  const cached=readyArtwork.get(url);
  if(cached){open(cached);return}
  async function load(){
    for(const source of selection.printingPreview||[url]){
      if(pendingCardOpen!==intent||!e.isConnected)return;
      const image=await bn(source,true).catch(()=>null);
      if(image){open(image,source);return}
    }
    throw new Error("Artwork unavailable");
  }
  load().catch(()=>{
    if(pendingCardOpen!==intent||!e.isConnected)return;
    pendingCardOpen=null;
    A({title:"Artwork unavailable",detail:"Tap the card to retry."},false);
  });
}
function openDecodedCard(e,r,image,selection){
  const {card:l,printing:p,back:i=false,carousel}=selection;
  const sourceSurface=carousel?e.closest(".viewer"):null;
  const sourceBox=sourceSurface?e.closest(".slide"):e;
  const origin=visibleCardRect(e)||visibleCardRect(sourceBox);
  var a=l?.s||zd(e),s=image.naturalWidth/image.naturalHeight||488/680,c=l?l.n:e.alt||"Card",
    f=e.closest("button,a,[tabindex]")||e,y=performance.now(),v=re(),g=typeof ti=="function"?ti():0,
    w=matchMedia("(prefers-reduced-motion: reduce)").matches,k=document.createElement("div");
  k.className="lb",k.setAttribute("role","dialog"),k.setAttribute("aria-modal","true"),k.setAttribute("aria-label","Enlarged card: "+c),k.innerHTML='<div class="lb-bg"></div>'+cardViewerGrip()+'<div class="lb-stage"><p class="lb-status" role="status" hidden></p><img class="lb-img" alt="'+o(c)+'" draggable="false"></div><button class="lb-x ib" aria-label="Close enlarged card">'+m.x+"</button>"+faceControl('lb-flip');var placeholder=k.querySelector(".lb-img");
  // Reuse the detached decoded preload, otherwise read the already-decoded
  // resource into the one new authoritative layer without moving another viewer’s element.
  const C=image.isConnected?image.cloneNode(false):image;
  C.className="lb-img";C.alt=c;C.draggable=false;
  C.removeAttribute("aria-hidden");
  if(C.getAttribute("src")!==r)C.src=r;
  placeholder.replaceWith(C);
  document.body.appendChild(k);var reverse=reverseFaceArtwork(l,p,true),x=Vr(s,!!reverse);updateFaceControl(k.querySelector(".lb-flip"),reverse,i);C.style.cssText="left:"+x.x+"px;top:"+x.y+"px;width:"+x.w+"px;height:"+x.h+"px",W={d:k,img:C,src:f,srcImg:e,y:v,sheetY:g,f:x,s:1,tx:0,ty:0,t0:y,red:w,c:l,back:i,ar:s,opened:0,lo:r};var T=Hd(e,a);W.list=T.list,W.i=T.i,W.fromCD=T.fromCD;
  const view=W;
  view.sourceSurface=sourceSurface;
  // Fade the controls and neighboring cards, not the original deck scrim.
  // Otherwise cross-fading the entire dialog exposes the deck behind both portals.
  view.sourceContent=sourceSurface?.querySelector(".v-content");
  view.sourceOpacity=view.sourceContent?.style.opacity||"";
  view.previousHistory=history.state;
  view.historyKey="card-"+lightboxHistoryEpoch+"-"+(++lightboxHistorySequence);
  if(sourceSurface){
    freezeViewerArtwork(sourceSurface);
    // Snapshot the entry position before canceling obsolete opening effects.
    for(const motion of sourceSurface.getAnimations())motion.cancel();
    sourceSurface.classList.add("lb-source-fading");
  }
  hideSharedOrigin(view,sourceBox);
  if(selection.release){
    const list=e.closest("[data-release-group],.flist");
    const entries=releaseViewerEntries(list);
    const index=entries.findIndex(item=>item.key===selection.key);
    W.releaseCards=index>=0?entries:[selection];
    W.list=W.releaseCards.map(item=>item.card.s);
    W.i=Math.max(0,index);
  }
  if(selection.combo||selection.printingRow){
    // Each card returns to its original tile after the art closes.
    W.list=[a];W.i=0;
  }
  W.deck=carousel?E:null;
  W.printing=p;
  if(carousel){
    W.carouselCards=L.list.slice();
    W.upgrades=M.base==="upgrades";
    W.tileArt=new Map(L.tileArt||[]);
    for(const slot of L.slots){
      if(slot.hi.complete&&slot.hi.naturalWidth&&slot.hi.dataset.viewerArt)W.tileArt.set(slot.el.dataset.s,slot.hi.dataset.viewerArt);
    }
  }
  W.front=i?(M.base==="upgrades"?upgradeImage(l):Te(l,true,W.deck)):r;
  if(carousel)W.preferredFront=M.base==="upgrades"?upgradeImage(l):Te(l,true,W.deck);
  if(e.closest(".slot")&&L.ctx?.synergy){W.synergy=L.ctx.synergy.slice();W.deck=E}
  Zn([reverse],true);
  warmEnlargedNeighbors(W);
  var pe=Ea||y;Ea=0;
  requestAnimationFrame(()=>{
    if(W!==view)return;
    view.opened=performance.now()-y;view.vis=performance.now()-pe;
    if(tt)window.__lbs={open:view.opened,vis:view.vis,hi:null};
  });
  Ud(k);
  try{history.pushState({...view.previousHistory,lb:view.historyKey},"");}catch(error){}
  const close=k.querySelector(".lb-x");
  activateCoreModal(k,f,close);
  startSharedEntry(view,origin);
}

// Keep the native iOS callout from enlarging the list thumbnail.
let printingHold, consumedPrintingHold;
function cancelPrintingHold(){
  clearTimeout(printingHold?.timer);
  printingHold=null;
}
document.addEventListener("pointerdown",event=>{
  cancelPrintingHold();
  if(consumedPrintingHold)pendingCardOpen=null;
  consumedPrintingHold=null;
  if(W||!event.isPrimary||event.pointerType!=="touch")return;
  const target=event.target.closest(printingPreviewTargets);
  const image=target?.matches("img")?target:target?.querySelector("img");
  if(!image)return;
  const hold=printingHold={id:event.pointerId,x:event.clientX,y:event.clientY};
  hold.timer=setTimeout(()=>{
    if(!target.isConnected||target.closest("[hidden],.out"))return;
    consumedPrintingHold=target;
    Sa(image);
  },500);
},{capture:true,passive:true});
document.addEventListener("pointermove",event=>{
  if(printingHold?.id===event.pointerId&&Math.hypot(event.clientX-printingHold.x,event.clientY-printingHold.y)>10)
    cancelPrintingHold();
},{capture:true,passive:true});
for(const type of ["pointerup","pointercancel"]){
  document.addEventListener(type,event=>{
    if(printingHold?.id===event.pointerId)cancelPrintingHold();
  },{capture:true,passive:true});
}
document.addEventListener("contextmenu",event=>{
  if(event.target.closest(printingPreviewTargets))event.preventDefault();
});
document.addEventListener("click",event=>{
  if(consumedPrintingHold&&event.detail&&consumedPrintingHold.contains(event.target)){
    event.preventDefault();
    event.stopImmediatePropagation();
  }
},true);
window.addEventListener("resize",()=>{
  const view=W;
  if(!view)return;
  if(view.phase==="closing"){leaveSharedHistory(view,false);return;}
  if(view.phase==="entering")completeSharedEntry(view);
  const frame=Vr(view.ar,!!enlargedReverse(view));
  view.f=frame;
  Object.assign(view.img.style,{left:frame.x+"px",top:frame.y+"px",width:frame.w+"px",height:frame.h+"px"});
  ro(view);
  Ze(view,false);
});
function Ze(view,animate){
  const img=view.img;
  const next=view.s===1&&!view.tx&&!view.ty?"none":"translate3d("+view.tx+"px,"+view.ty+"px,0) scale("+view.s+")";
  const shouldAnimate=animate&&view.phase==="open"&&!view.red&&!lightboxReducedMotion.matches&&img.animate&&img.style.transform!==next;
  const previous=shouldAnimate?getComputedStyle(img).transform:"";
  view.artSettle?.cancel();view.artSettle=null;
  img.style.transformOrigin="50% 50%";
  img.style.transform=next;
  if(shouldAnimate){
    const motion=img.animate([{transform:previous},{transform:next}],
      {duration:165,easing:"cubic-bezier(.16,.82,.25,1)"});
    view.artSettle=motion;
    motion.onfinish=()=>{if(view.artSettle===motion)view.artSettle=null;};
  }
}
function ro(e){if(e.s<=1){e.s=1,e.tx=0,e.ty=0;return}var t=(e.f.w*e.s-e.f.w)/2+40,n=(e.f.h*e.s-e.f.h)/2+40;e.tx=Math.max(-t,Math.min(t,e.tx)),e.ty=Math.max(-n,Math.min(n,e.ty))}function Jr(e,t,n,a){t=Math.max(1,Math.min(5,t));var r=e.f.x+e.f.w/2+e.tx,s=e.f.y+e.f.h/2+e.ty,i=t/e.s;e.tx+=(n-r)*(1-i),e.ty+=(a-s)*(1-i),e.s=t,ro(e)}function Ud(e){var t=W,n={},a=null,r=null,s=null,i=0,l=!1,c=null,paint=0;
  const stage=e.querySelector(".lb-stage"),shade=e.querySelector(".lb-bg"),reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let pullMotion,closing=false;
  const resetPull=()=>{stage.style.transform="";shade.style.opacity="";};
  t.cancelPull=()=>{pullMotion?.cancel();pullMotion=null;resetPull();};

  function finishPull(dismiss,speed=0){
    if(dismiss&&visibleCardRect(t.srcImg)){
      markCardViewerSwipe();
      en(false,false);
      return;
    }
    const from=readCardPull(stage,shade);
    pullMotion?.cancel();pullMotion=null;
    t.ty=0;
    if(dismiss)markCardViewerSwipe();
    if(reduced.matches||!stage.animate){resetPull();e.classList.remove("is-card-pulling");if(dismiss)en(false,true);return;}
    if(!dismiss&&!from.y){resetPull();e.classList.remove("is-card-pulling");return;}
    if(dismiss){closing=true;e.inert=true;}
    pullMotion=settleCardPull(stage,shade,from,dismiss?{y:e.clientHeight*.84,scale:.91,shade:0}:{y:0,scale:1,shade:1},
      dismiss,speed,()=>{pullMotion=null;resetPull();e.classList.remove("is-card-pulling");if(dismiss&&W===t)en(false,true);});
    resetPull();
  }
  function draw(){
    if(paint)return;
    paint=requestAnimationFrame(function(){paint=0;if(W===t&&t.phase==="open"&&!t.slide&&t.requestedIndex==null){
      if(s?.axis==="y"&&t.s===1){
        if(!reduced.matches)paintCardPull(stage,shade,cardPullFrame((s.pullOrigin||0)+t.ty,s.height));
        return;
      }
      if(s)s.paintedX=t.tx;
      paintEnlargedDrag(t);var zoom=t.s.toFixed(2);if(e.dataset.zoom!==zoom)e.dataset.zoom=zoom}});
  }
  function flush(){if(paint){cancelAnimationFrame(paint);paint=0}}
e.addEventListener("pointerdown",function(d){if(!closing&&t.phase!=="closing"&&t.phase!=="leaving"&&!d.target.closest(".lb-x,.lb-flip")){if(t.artSettle&&t.s===1){
  const visible=getComputedStyle(t.img).transform;
  const matrix=visible==="none"?null:new DOMMatrixReadOnly(visible);
  t.tx=matrix?.m41||0;t.ty=0;Ze(t,false);
}n[d.pointerId]={x:d.clientX,y:d.clientY,t:performance.now()},l=!1,c={x:d.clientX,y:d.clientY,t:performance.now()};var f=Object.keys(n);t.dragging=true;if(f.length===2){if(t.phase==="entering")completeSharedEntry(t);pullMotion?.cancel();pullMotion=null;resetPull();e.classList.remove("is-card-pulling");if(s?.axis==="y")t.ty=0;clearEnlargedDragPreview(t);var p=n[f[0]],y=n[f[1]];a={d:Math.hypot(p.x-y.x,p.y-y.y)||1,s:t.s,cx:(p.x+y.x)/2,cy:(p.y+y.y)/2},r=null,s=null}else f.length===1&&t.s>1?r={x:d.clientX,y:d.clientY,tx:t.tx,ty:t.ty}:f.length===1&&t.s===1&&(s={x:d.clientX,y:d.clientY,t:performance.now(),tx:t.tx,axis:null,paintedX:0,height:e.clientHeight,samples:[{y:d.clientY,now:performance.now()}]})}}),e.addEventListener("pointermove",function(d){if(n[d.pointerId]){n[d.pointerId]={x:d.clientX,y:d.clientY,t:performance.now()},c&&Math.hypot(d.clientX-c.x,d.clientY-c.y)>8&&(l=!0);var f=Object.keys(n);if(a&&f.length>=2){var p=n[f[0]],y=n[f[1]],v=Math.hypot(p.x-y.x,p.y-y.y),g=a.s*v/a.d;Jr(t,g,a.cx,a.cy),draw(),s=null}else if(r)t.tx=r.tx+d.clientX-r.x,t.ty=r.ty+d.clientY-r.y,ro(t),draw();else if(s&&t.s===1){var w=d.clientX-s.x,k=d.clientY-s.y;if(s.axis===null){
  if(Math.max(Math.abs(w),Math.abs(k))<6)return;
  if(Math.abs(Math.abs(w)-Math.abs(k))<5)return;
  s.axis=Math.abs(w)>=Math.abs(k)?"x":"y";
  if(s.axis==="y")e.classList.add("is-card-pulling");
  if(s.axis==="y"&&pullMotion){
    const current=readCardPull(stage,shade);
    pullMotion.cancel();pullMotion=null;
    s.pullOrigin=current.y;
    if(!reduced.matches)paintCardPull(stage,shade,current);
  }
  if(s.axis==="x")try{e.setPointerCapture(d.pointerId)}catch(error){}
}
if(t.slide||t.requestedIndex!=null){
  // Resume from the finger’s last position during the preceding slide.
  s.handoffX=w;s.handoffY=k;return
}
if(s.axis==="x"){t.tx=s.tx+w-(s.handoffX||0);t.ty=0}else{t.tx=0;t.ty=Math.max(0,k-(s.handoffY||0));cardPullSample(s,d.clientY)}
draw()}}});function u(d){if(!n[d.pointerId])return;flush();var f=n[d.pointerId],pan=r;t.dragging=Object.keys(n).length>1;
    if(!t.dragging){
      if(t.afterDrag){queueMicrotask(t.afterDrag);t.afterDrag=null}
      queueMicrotask(()=>drainEnlargedSteps(t));
    }
    if(d.type!=="pointerup"){if(s?.axis==="y")finishPull(false);clearEnlargedDragPreview(t);delete n[d.pointerId];a=null;r=null;s=null;if(t.s===1){t.tx=0;t.ty=0}Ze(t,true);return}
    if(f&&pan&&t.s>1&&Object.keys(n).length===1){
      var dx=d.clientX-pan.x,dy=d.clientY-pan.y;
      var bound=(t.f.w*t.s-t.f.w)/2+40;
      var overflow=Math.max(0,Math.abs(pan.tx+dx)-bound);
      var next=t.i+(dx<0?1:-1);
      if(Math.abs(dx)>Math.abs(dy)*1.3&&overflow>56&&t.list?.[next]){
        delete n[d.pointerId];r=null;s=null;stepEnlarged(t,dx<0?1:-1);return;
      }
      Ze(t,false);
    }
    f=n[d.pointerId];if(delete n[d.pointerId],Object.keys(n).length<2&&(a=null),Object.keys(n).length||(r=null),s&&t.s===1&&f){var p=d.clientX-s.x,y=d.clientY-s.y,v=Math.max(16,performance.now()-s.t),g=p/v,k=s.axis==="x"&&Math.abs(p)>=Math.abs(y)*1.2,C=k&&(Math.abs(p)>64||Math.abs(p)>20&&Math.abs(g)>.4),vertical=s.axis==="y",speed=vertical?cardPullSpeed(s):0,x=vertical&&shouldDismissCardPull(y,p,speed,e.clientHeight);if(C&&t.list&&t.list.length>1){t.tx=t.slide?0:s.paintedX;t.ty=0;s=null;if(stepEnlarged(t,p<0?1:-1))return;clearEnlargedDragPreview(t);t.tx=0,t.ty=0,Ze(t,!0);return}s=null;clearEnlargedDragPreview(t);if(vertical){finishPull(x,speed);return}t.tx=0,t.ty=0,Ze(t,!0);return}s=null}e.addEventListener("pointerup",u),e.addEventListener("pointercancel",u),e.addEventListener("lostpointercapture",d=>{if(d.target===e)u(d)}),e.addEventListener("click",function(d){if(t.phase==="closing"){if(d.target===t.img)startSharedEntry(t,visibleCardRect(t.img));return;}if(closing||t.phase==="leaving")return;if(d.target.closest(".lb-x")){en();return}if(d.target.closest(".lb-flip")){Gd();return}if(l){l=!1;return}var f=performance.now();if(d.target===t.img){if(f-i<320){i=0,t.s>1?(t.s=1,t.tx=0,t.ty=0):Jr(t,2.5,d.clientX,d.clientY),Ze(t,!0),e.dataset.zoom=t.s.toFixed(2);return}i=f;return}if(t.s>1){t.s=1,t.tx=0,t.ty=0,Ze(t,!0);return}en()}),e.addEventListener("dblclick",function(d){d.preventDefault()}),e.addEventListener("wheel",function(d){d.preventDefault(),Jr(t,t.s*Math.exp(-d.deltaY*.0022),d.clientX,d.clientY),Ze(t,!1),e.dataset.zoom=t.s.toFixed(2)},{passive:!1}),e.addEventListener("touchmove",function(d){d.preventDefault()},{passive:!1}),e.addEventListener("keydown",function(d){if(d.key==="Tab"){var f=[].slice.call(e.querySelectorAll("button:not([hidden])")),p=f.indexOf(document.activeElement);d.preventDefault(),f[(p+(d.shiftKey?-1:1)+f.length)%f.length].focus();return}if(d.key==="ArrowLeft"&&t.list&&t.i>0){d.preventDefault(),stepEnlarged(t,-1);return}if(d.key==="ArrowRight"&&t.list&&t.i<t.list.length-1){d.preventDefault(),stepEnlarged(t,1);return}d.key==="Escape"&&(d.preventDefault(),en())})}function enlargedReverse(view){
  return reverseFaceArtwork(view.c,view.printing,true);
}
async function Gd(){
  const view=W,card=view?.c;
  if(!card||view.faceTurn)return;
  const reverse=enlargedReverse(view);
  if(!reverse)return;
  const back=!view.back,turn={};
  view.faceTurn=turn;
  view.intent=turn;
  view.requestedIndex=null;
  view.retryStep=null;
  const button=view.d.querySelector(".lb-flip");
  const current=()=>W===view&&view.intent===turn&&view.c===card&&
    view.phase!=="closing"&&view.phase!=="leaving"&&!view.finished;
  button?.setAttribute("aria-busy","true");
  try{
    const printing=view.printing;
    const url=await decodedFaceArtwork(back?reverse:view.front,
      back?reverseFaceArtwork(card,printing,false):null);
    await animateCardTurn(view.img,current,()=>{
      view.back=back;
      updateFaceControl(button,reverse,back);
      view.lo=url;
      view.img.src=url;
      const decoded=readyArtwork.get(url);
      if(decoded?.naturalWidth&&decoded.naturalHeight){
        view.ar=decoded.naturalWidth/decoded.naturalHeight;
        view.f=Vr(view.ar,true);
        Object.assign(view.img.style,{left:view.f.x+"px",top:view.f.y+"px",width:view.f.w+"px",height:view.f.h+"px"});
        ro(view);
        Ze(view,false);
      }
      view.img.alt=card.faces?.[back?1:0]?.n||card.n;
      enlargedStatus(view,"");
      view.img.style.visibility="";
    });
  }catch{
    if(current())enlargedStatus(view,"Couldn’t load the other face. Tap flip again to retry.");
  }finally{
    if(view.faceTurn===turn){
      view.faceTurn=null;
      button?.removeAttribute("aria-busy");
    }
  }
}
function en(fromHistory=false,instant=false){
  const view=W;
  if(!view)return;
  if(view.phase==="leaving"){if(fromHistory)finishSharedLightbox(view);return;}
  if(view.phase==="closing"&&!fromHistory)return;
  const from=visibleCardRect(view.img);
  const bg=view.d.querySelector(".lb-bg"),surface=view.sourceContent;
  const shadeFrom=Number(getComputedStyle(bg).opacity);
  const surfaceFrom=surface?Number(getComputedStyle(surface).opacity):1;
  const target=syncSharedReturn(view);
  stopSharedMotion(view);
  view.cancelPull?.();
  stopLightboxWork(view);
  view.phase="closing";
  const stage=view.d.querySelector(".lb-stage");
  for(const animation of stage.getAnimations?.()||[])animation.cancel();
  stage.style.transform="";
  view.d.classList.remove("is-card-pulling");
  if(instant||view.red||lightboxReducedMotion.matches||!from||!target||!view.img.animate){
    leaveSharedHistory(view,fromHistory);return;
  }
  animateSharedCard(view,{from,to:target,shadeFrom,shadeTo:0,surfaceFrom,surfaceTo:1,
    duration:shadeFrom>.95?225:Math.max(110,225*shadeFrom),done:()=>leaveSharedHistory(view,fromHistory)});
}
addEventListener("popstate",event=>{
  if(W&&event.state?.lb!==W.historyKey)en(true);
});
addEventListener("keydown",event=>{
  if(event.key!=="Escape")return;
  pendingCardOpen=null;
  if(W){event.preventDefault();event.stopImmediatePropagation();en();}
},true);
document.addEventListener("pointerdown",function(e){Xe={x:e.clientX,y:e.clientY,t:performance.now(),touch:e.pointerType==="touch"};var image=Wd(e.target);if(image&&ao(image,e))Zn([enlargedArtwork(image)],true)},!0);var xt=0,lightboxTapSource=null;function Wd(e){if(!e||!e.closest)return null;var t=e.closest("img")||e.closest(".fr-th")?.querySelector("img");if(!t){var n=e.closest(".slot .slide");n&&(t=n.querySelector("img.hi.on")||n.querySelector("img.lo"))}return t}document.addEventListener("pointerup",function(e){if(!(e.pointerType!=="touch"||!Xe||!Xe.touch||W)&&!(performance.now()-Xe.t>500||Math.hypot(e.clientX-Xe.x,e.clientY-Xe.y)>10)){var t=Wd(e.target);!t||!ao(t,e)||(Ea=e.timeStamp||0,xt=performance.now(),lightboxTapSource=t.closest(".slide,.pim,.cd-img")||t,Sa(t))}},!0),document.addEventListener("touchend",function(e){xt&&performance.now()-xt<400&&lightboxTapSource?.contains(e.target)&&e.cancelable&&(e.preventDefault(),xt=0,lightboxTapSource=null)},{capture:!0,passive:!1}),document.addEventListener("click",function(e){if(xt&&performance.now()-xt<700&&lightboxTapSource?.contains(e.target)){xt=0;lightboxTapSource=null;e.preventDefault();e.stopImmediatePropagation();return}xt=0;lightboxTapSource=null;var t=e.target&&e.target.closest?e.target:null;if(t){var n=Wd(t);n&&(e.detail&&Xe&&Math.hypot(e.clientX-Xe.x,e.clientY-Xe.y)>10||ao(n,e)&&(Ea=e.timeStamp||0,e.preventDefault(),e.stopImmediatePropagation(),Sa(n)))}},!0),I.enlarge=function(e){var t=document.querySelector(e.t||""),n=t&&(t.tagName==="IMG"?t:t.querySelector("img"));n&&Sa(n)},document.addEventListener("keydown",function(e){if(!(W||e.key!=="Enter"&&e.key!==" ")){var t=e.target;if(!(!t||!t.matches||!t.matches("[data-lb][tabindex]"))){var n=t.querySelector("img");n&&(e.preventDefault(),Sa(n))}}});var G=null,Se={},Fn=null;
function applyReleaseFeed(e,background=false){
  magicSearchIndex=undefined;
if(G=e,Se={},e.previews.forEach(function(a){var r=a.card,s=a.rel_state==="confirmed"&&releaseDay(a.released)<=todayReleaseDay(),i={s:r.s,n:r.n,tl:r.tl,mc:r.mc,mv:r.mv,ot:r.ot,ci:r.ci,kw:r.kw,gc:r.gc,uri:r.uri,oid:r.oid,sid:r.sid,set:(a.set.code||"").toUpperCase(),setName:a.set.name,cn:r.cn,legal:s?r.legal||"legal":r.legal||"pending_release",faces:r.faces?.length?r.faces:[{n:r.n,tl:r.tl,mc:r.mc,ot:r.ot}],layout:r.layout||"normal",produced:[],usd:null,fin:["nonfoil"],remote:r.sid?{small:mn(r.sid,"small"),normal:mn(r.sid,"normal"),large:mn(r.sid,"large"),art:mn(r.sid,"art_crop")}:null,preview:!s,status:s?"released":"preview",statusLabel:s?"New release":"Preview",released:a.released,relState:a.rel_state,source:a.source?{url:a.source,label:"Official source"}:null,pv:a.pv,feedId:a.id,reprint:r.reprint};Se[r.s]=i,te[r.s]||(te[r.s]=i)}),e.fitsG.forEach(function(a){var r=Se[nt(a.n)];r&&a.usd!=null&&r.usd==null&&(r.usd=a.usd)}),warmCardFeedArt(),syncSecretLairReminders(),M.base==="cards"){ts()}else if(M.base==="new")refreshMagicFeed();
else if(M.base==="home"){updateHomeCardFeed();refreshHomeReleases()}else if(!background&&M.base==="upgrades")H(!0);return e
}
const bundledReleaseUrl="feed5.json?v=zeta-sale-details1";
const releaseRefreshInterval=30*60*1000;
let lastReleaseCheck=0,lastBundledReleaseCheck=0,bundledReleaseFeed,sharedReleaseFeed,sharedReleaseSignature,printingArt={};
function fetchCurrentJson(url,signal){
  return fetch(url,{cache:"no-cache",signal}).then(response=>{
    if(!response.ok)throw new Error("JSON request failed: "+response.status);
    return response.json();
  });
}
function validBundledReleases(feed){
  return !!feed&&["previews","prints","precons","sl"].every(key=>Array.isArray(feed[key]));
}
const officialProductUrl="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/product-data/products.json";
const officialProductKey="ec5-official-products-v1";
let officialProducts,officialProductSignature;
function validOfficialProducts(value){
  return value?.schema===1&&["precons","sl"].every(kind=>Array.isArray(value[kind])&&
    value[kind].every(item=>typeof item.id==="string"&&typeof item.title==="string"&&
      /^https:\/\/(?:www\.)?magic\.wizards\.com\/en\/news\//.test(item.source)));
}
function saveOfficialProducts(value){
  if(!validOfficialProducts(value))return false;
  const signature=JSON.stringify(value);
  if(signature===officialProductSignature)return false;
  officialProducts=value;
  officialProductSignature=signature;
  try{localStorage.setItem(officialProductKey,signature)}catch{}
  return true;
}
function combineOfficialProducts(kind){
  const rows=new Map(bundledReleaseFeed[kind].map(item=>[item.id,item]));
  for(const item of officialProducts?.[kind]||[]){
    const previous=rows.get(item.id);
    const combined={...previous,...item};
    if(kind==="precons"&&previous?.status==="list_confirmed"&&item.status==="list_pending"){
      combined.status=previous.status;
    }
    rows.set(item.id,combined);
  }
  return [...rows.values()];
}
function validSharedReleaseFeed(feed){
  if(feed?.schema!==1||!Number.isFinite(releaseDay(feed.asOf))||
     !Array.isArray(feed.previews)||!Array.isArray(feed.prints))return false;
  const names=values=>values.every(value=>typeof value==="string"&&value.trim());
  return feed.previews.every(row=>row?.set&&row.card&&
    names([row.id,row.set.code,row.set.name,row.card.n,row.card.tl,row.card.cn])&&
    exactArtworkPrinting(row.card.oid)&&exactArtworkPrinting(row.card.sid)&&
    Number.isFinite(releaseDay(row.released))&&Array.isArray(row.card.ci)&&
    Array.isArray(row.card.faces)&&row.card.faces.every(face=>names([face?.n])))&&
    feed.prints.every(row=>Array.isArray(row)&&
      names([row[0],row[2],row[3],row[7]])&&exactArtworkPrinting(row[1])&&exactArtworkPrinting(row[8])&&
      Number.isFinite(releaseDay(row[4]))&&Array.isArray(row[5])&&Array.isArray(row[6]));
}
function mergedReleaseFeed(){
  const products={precons:combineOfficialProducts("precons"),sl:combineOfficialProducts("sl")};
  if(!sharedReleaseFeed)return {...bundledReleaseFeed,...products};
  const previews=new Map(bundledReleaseFeed.previews.map(row=>[row.card.oid,row]));
  for(const row of sharedReleaseFeed.previews){
    const curated=previews.get(row.card.oid);
    const card={...row.card,s:nt(row.card.n)};
    previews.set(card.oid,curated?{...row,...curated,
      released:row.set.code===curated.set.code?row.released:curated.released,
      card:{...card,s:curated.card.s,sid:curated.card.sid,cn:curated.card.cn,uri:curated.card.uri}}:{...row,card});
  }
  const prints=new Map();
  for(const row of [...bundledReleaseFeed.prints,...sharedReleaseFeed.prints]){
    const key=row[2].toLowerCase()+"/"+row[3];
    prints.set(key,row);
  }
  return {...bundledReleaseFeed,...products,error:0,previews:[...previews.values()],prints:[...prints.values()]};
}
let releaseRefreshRequest;
async function refreshAnalysisReleases(){
  await Xr();
  return refreshSharedReleases(true,true);
}
function releaseFeedActive(){
  return ["home","cards","new"].includes(M.base)||!!document.querySelector(".notification-sheet")||
    (h.feed.releaseRemindersPaused!==true&&Object.entries(h.feed.alerts||{}).some(([id,enabled])=>
      enabled&&!h.feed.inboxReleases?.[id]));
}
function refreshSharedReleases(checkBundled=true,manual=false){
  if(releaseRefreshRequest)return releaseRefreshRequest;
  const now=Date.now();
  if(!bundledReleaseFeed||!manual&&(document.hidden||!releaseFeedActive()||now-lastReleaseCheck<releaseRefreshInterval))return;
  releaseRefreshRequest=readSharedReleases(checkBundled&&(bundledReleaseFeed.error||now-lastBundledReleaseCheck>=releaseRefreshInterval))
    .finally(()=>{releaseRefreshRequest=null});
  return releaseRefreshRequest;
}
async function readSharedReleases(checkBundled){
  lastReleaseCheck=Date.now();
  const controller=new AbortController();
  const deadline=setTimeout(()=>controller.abort(),6500);
  try {
    const [live,bundled,products]=await Promise.allSettled([
      fetchCurrentJson(sharedCardData+"releases.json",controller.signal),
      checkBundled?fetchCurrentJson(bundledReleaseUrl,controller.signal):null,
      fetchCurrentJson(officialProductUrl,controller.signal)
    ]);
    let changed=saveOfficialProducts(products.value);
    const next=live.value;
    if(validSharedReleaseFeed(next)&&
       (!sharedReleaseFeed||releaseDay(next.asOf)>=releaseDay(sharedReleaseFeed.asOf))){
      const signature=JSON.stringify([next.previews,next.prints]);
      sharedReleaseFeed=next;
      if(signature!==sharedReleaseSignature){
        sharedReleaseSignature=signature;
        if(mt)appendScanNames(mt,liveScanNames());
        changed=true;
      }
    }
    const productFeed=bundled.value;
    if(validBundledReleases(productFeed)&&!productFeed.error)lastBundledReleaseCheck=Date.now();
    if(validBundledReleases(productFeed)&&!productFeed.error&&
       (bundledReleaseFeed.error||productFeed.generated>bundledReleaseFeed.generated)){
      bundledReleaseFeed=productFeed;
      changed=true;
    }
    if(changed)applyReleaseFeed(mergedReleaseFeed(),true);
  } catch {} finally {clearTimeout(deadline)}
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)Aa()});
setInterval(refreshSharedReleases,releaseRefreshInterval);
function Xr(){
  if(!Fn)Fn=Promise.all([
    fetchCurrentJson(bundledReleaseUrl,globalThis.AbortSignal?.timeout?.(6500)).catch(()=>null),
    fetch("printing-art.json?v=1",{signal:globalThis.AbortSignal?.timeout?.(4000)}).then(response=>response.ok?response.json():{}).catch(()=>({}))
  ]).then(([feed,art])=>{
    printingArt=art&&typeof art==="object"?art:{};
    bundledReleaseFeed=validBundledReleases(feed)?feed:{error:1,previews:[],precons:[],sl:[],prints:[],fitsG:[],printsG:[]};
    if(!bundledReleaseFeed.error)lastBundledReleaseCheck=Date.now();
    try{saveOfficialProducts(JSON.parse(localStorage.getItem(officialProductKey)))}catch{}
    applyReleaseFeed(mergedReleaseFeed());
    refreshSharedReleases(false);
    return bundledReleaseFeed;
  });
  return Fn;
}function xa(){
  return Object.values(Se).filter(card=>!card.reprint&&card.relState==="confirmed"&&
    (releaseDay(card.released)>todayReleaseDay()||recentlyReleased(card.released,releaseWindows.cards)))
    .map(card=>{
      const preview=releaseDay(card.released)>todayReleaseDay();
      if(card.preview===preview)return card;
      return {...card,preview,status:preview?"preview":"released",
        statusLabel:preview?"Preview":"New release",legal:preview?"pending_release":card.legal==="pending_release"?"legal":card.legal};
    });
}function discoveryDecks(){
  return Object.values(h.decks).flatMap(deck=>{
    if(deck.kind==="showcase"||deck.kind==="test"||Ht(deck)!=="current")return [];
    const run=ue(deck);
    if(run?.manual!==true||run.incomplete||run.engine?.incomplete)return [];
    const cards=Ve(deck.cards,deck).map(row=>row.c);
    return [{deck,run,cards,colors:Ft(deck.cmd.map(ee).filter(Boolean)),
      owned:new Set(cards.map(card=>card.oid||card.s)),matches:new WeakMap()}];
  });
}
// Keep analyzed positives and negatives. Re-check only a genuinely new reveal
// against the same still-current reviewed deck, using the same evidence gates.
function discoveryAfterAnalysis(card,run){
  if(!card.feedId||card.relState!=="confirmed"||card.reprint)return false;
  if(Array.isArray(run.recommendations?.checkedReveals))
    return !run.recommendations.checkedReveals.includes(card.oid||card.feedId);
  const revealed=releaseDay(card.pv?.previewed_at);
  // The shared feed falls back to the release date when no preview date was
  // observed. That fallback alone doesn't prove this card was not evaluated.
  if(revealed===releaseDay(card.released)&&!card.pv?.outlet_url)return false;
  return Number.isFinite(run.at)&&revealed>run.at&&revealed<=todayReleaseDay();
}
function De(card,decks=discoveryDecks()){
  if(!decks.length||!card?.ot||!Array.isArray(card.ci)||
    (card.legal!=="legal"&&!(card.preview&&["pending_release","unknown_until_release"].includes(card.legal)))||
    Ce(card).some(role=>role==="mld"||role==="extra"))return [];
  return decks.flatMap(context=>{
    const {deck,run,cards,colors,owned,matches}=context;
    const snapshot=run.recommendations;
    if(snapshot){
      const fit=Object.hasOwn(snapshot.fits||{},card.s)?snapshot.fits[card.s]:null;
      if(fit)return card.ci.every(color=>colors.includes(color))?[{...fit,deck,
        why:fit.why+(card.preview?" Preview. Recheck at release.":""),src:"analysis"}]:[];
      if(M.base!=="cards"||!discoveryAfterAnalysis(card,run))return [];
    }
    if(!matches.has(card)){
      let match=null;
      if(!owned.has(card.oid||card.s)&&!deck.cmd.includes(card.s)&&!deck.cards[card.s]&&card.ci.every(color=>colors.includes(color))&&
        !(isDeckGameChanger(card,deck)&&(run.bracket<3||run.bracket===3&&(run.engine?.gcCount??3)>=3))){
        const evidence=upgradeDeckEvidence(card,deck,cards)||discoveryPackageEvidence(card,context);
        if(evidence&&!upgradeComboIssues(deck,deck.cards,{...deck.cards,[card.s]:1},card).length){
          const saved=(run.engine?.synergyFits||[]).some(candidate=>candidate.name===card.n);
          const conditional=evidence.startsWith("Conditional ");
          const why=card.preview?evidence+" Preview. Recheck at release.":evidence;
          match={deck,why,strength:conditional?"conditional":"strong",score:(saved?2:1)-(conditional ? .5 : 0),src:snapshot?"new-release":"analysis"};
        }
      }
      matches.set(card,match);
    }
    const match=matches.get(card);
    return match?[match]:[];
  }).sort((a,b)=>b.score-a.score||a.deck.name.localeCompare(b.deck.name));
}
function deckCreatureSacrificeOutlet(card){
  return /(?:^|\n)(?:[^.\n:]*, )?Sacrifice (?:a|another) creature:/im.test((card.ot||"").replace(/\([^)]*\)/g,""));
}
function discoveryPackageEvidence(card,{cards,run}){ 
  const monarchTreasure=/another nontoken creature dies while you.re the monarch, you may pay 1 life\. If you do, create a Treasure token/i;
  if(monarchTreasure.test((card.ot||"").replace(/\([^)]*\)/g,""))){
    const outlet=cards.find(existing=>deckCreatureSacrificeOutlet(existing)&&run.evidence?.cards?.[existing.s]);
    if(outlet)return "Conditional Treasure engine. "+outlet.n+" can trigger it by sacrificing a nontoken creature while you’re the monarch. Each Treasure costs 1 life.";
  }
  const rule=(card.ot||"").replace(/\([^)]*\)/g,"");
  const artifactDeath=/\bwhenever (?:you sacrifice (?:an|one or more) artifacts?|(?:an|one or more) artifacts? you control (?:is|are) put into a graveyard from the battlefield)\b/i;
  const treasureMaker=rule=>rule.split(/[.!\n]/).some(line=>
    /\bcreate (?:a|one|two|three|X|\d+) Treasure tokens?\b/i.test(line)&&
    !/\b(?:opponent|player|controller)s? (?:may )?creates?\b/i.test(line));
  const roles=run.evidence?.cards;
  if(!roles)return "";
  const packageCards=cards.filter(existing=>roles[existing.s]);
  if(artifactDeath.test(rule)){
    const makers=packageCards.filter(existing=>treasureMaker(existing.ot||""));
    if(makers.length>=3)return "Sacrificing Treasures made by "+ne(makers.slice(0,2).map(item=>item.n))+" can trigger this payoff.";
  }
  if(treasureMaker(rule)){
    const payoffs=packageCards.filter(existing=>artifactDeath.test(existing.ot||""));
    if(payoffs.length>=2)return "The Treasures can be sacrificed to trigger "+ne(payoffs.slice(0,2).map(item=>item.n))+".";
  }
  return "";
}
function directoryFitDecks(decks=discoveryDecks()){
  const excluded=new Set(h.prefs.cxFitExcluded||[]);
  return decks.filter(({deck})=>!excluded.has(deck.id));
}
function directoryFitOptions(){
  const all=discoveryDecks().sort((a,b)=>a.deck.name.localeCompare(b.deck.name));
  const enabled=new Set(directoryFitDecks(all).map(({deck})=>deck.id));
  return '<button class="btn sm" data-a="cxfitall">Include all analyzed decks</button>'+
    '<ul class="fit-deck-options">'+all.map(({deck,run})=>'<li><button class="tog" data-a="cxfitdeck" data-d="'+o(deck.id)+
      '" aria-pressed="'+enabled.has(deck.id)+'"><span><b>'+o(deck.name)+'</b>'+
      (run.engine?.plan?.label?'<small>'+o(run.engine.plan.label)+'</small>':'')+'</span>'+
      '<span aria-hidden="true">'+(enabled.has(deck.id)?m.check:"")+'</span></button></li>').join("")+'</ul>';
}
I.cxfitmanage=function(){
  const id="fit-deck-search",label="Find a deck";
  deckSearchOpen[id]=false;
  le('<div class="pk-head"><div><h3>Decks to match</h3><small>Newly analyzed decks are included by default.</small></div>'+
    '<button class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div>'+
    '<div class="fit-deck-search-row">'+deckSearch(id,label,label,"")+'</div>'+
    '<div id="fit-deck-options">'+directoryFitOptions()+'</div>',"picker fit-deck-sheet");
  bindDeckSearch(id,label);
};
function filterDirectoryFitOptions(){
  const query=document.getElementById("fit-deck-search")?.value.trim().toLowerCase()||"";
  document.querySelectorAll(".fit-deck-options li").forEach(row=>{row.hidden=!row.textContent.toLowerCase().includes(query)});
}
document.addEventListener("input",event=>{if(event.target.id==="fit-deck-search")filterDirectoryFitOptions()});
function updateDirectoryFitOptions(){
  P();
  const options=document.getElementById("fit-deck-options"),key=document.activeElement?.dataset.d;
  if(options){
    options.innerHTML=directoryFitOptions();
    filterDirectoryFitOptions();
    [...options.querySelectorAll("button")].find(button=>key?button.dataset.d===key:button.dataset.a==="cxfitall")?.focus({preventScroll:true});
  }
  Et.lim=12;
  ts();
}
I.cxfitdeck=function({d}){
  const excluded=new Set(h.prefs.cxFitExcluded||[]);
  if(excluded.has(d))excluded.delete(d);
  else excluded.add(d);
  h.prefs.cxFitExcluded=[...excluded];
  updateDirectoryFitOptions();
};
I.cxfitall=function(){h.prefs.cxFitExcluded=[];updateDirectoryFitOptions()};
function directoryCardStrategy(card){
  const rule=(card.ot||"").replace(/\([^)]*\)/g,"");
  let roles=upgradeRoleEvidence(card).slice(0,3);
  let limit="",summary="";
  if(/another nontoken creature dies while you.re the monarch, you may pay 1 life\. If you do, create a Treasure token/i.test(rule)){
    roles=["conditional Treasure production","repeatable creature removal"];
    summary="Can make Treasures and remove creatures.";
    limit="Token deaths don’t qualify. You must be the monarch and pay 1 life for each Treasure.";
  }else if(/draw a card for each sin counter[^.]*you lose 1 life for each card in your hand/i.test(rule)){
    roles=["repeatable card draw"];
    summary="A conditional draw engine.";
    limit="After drawing, lose 1 life for every card in your hand.";
  }else if(/whenever a player loses life during your turn[^.]*create[^.]*Zombie creature tokens/i.test(rule)&&/only once each turn/i.test(rule)&&/tapped/i.test(rule)){
    roles=["Zombie token production"];
    summary="Makes Zombie tokens when a player loses life.";
    limit="The trigger is limited to once each turn, on your turn. The Zombies enter tapped.";
  }
  return {roles,limit,summary};
}
function directoryStrategyMarkup({roles,limit}){
  return (roles.length?'<p><b>Role:</b> '+o(ne(roles))+'.</p>':"")+
    (limit?'<p><b>Trade-off:</b> '+o(limit)+'</p>':"");
}
function directoryFitReason(why){
  const text=String(why||"").replace(/ Preview\. Recheck at release\.$/,"").trim();
  return text&&!/[.!?]$/.test(text)?text+".":text;
}
function directoryFitRows(items,card){
  return '<ul class="fits">'+items.map(({deck,why,src})=>'<li><b>'+o(deck.name)+'</b><p>'+
    o(card?directoryFitReason(why):why)+'</p>'+
    (src==="new-release"?'<small>New reveal checked against your last completed analysis.</small>':"")+'</li>').join("")+'</ul>';
}
function cardDeckFitDetails(matches,card=null){
  const strategy=card?directoryStrategyMarkup(directoryCardStrategy(card)):"";
  if(!matches.length&&!strategy)return "";
  const role=strategy?'<section class="directory-card-strategy"><h4 class="h3 card-fit-heading">Card strategy</h4>'+strategy+'</section>':"";
  return role+(matches.length?'<h4 class="h3 card-fit-heading">Fits your decks</h4>'+directoryFitRows(matches.slice(0,3),card)+
    (matches.length>3?'<details class="card-fit-more"><summary>'+ (matches.length-3)+' more matching decks</summary>'+directoryFitRows(matches.slice(3),card)+'</details>':''):"");
}
function io(e){var t=e.map(function(n){return n.deck.name.split(":")[0].split(",")[0]});return t=t.filter(function(n,a){return t.indexOf(n)===a}),t.length>2?t.slice(0,2).join(", ")+" and "+(t.length-2)+" more":t.join(" and ")}const releaseDayMs=86400000;
const releaseWindows={cards:30,printings:45,precons:30,secretLair:14};
const parsedReleaseDays=new Map();
function releaseDay(value){
  const date=String(value||"").split("T")[0];
  const cached=parsedReleaseDays.get(date);
  if(cached!==undefined)return cached;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return NaN;
  const time=Date.parse(date);
  const day=Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===date?time:NaN;
  if(parsedReleaseDays.size>=512)parsedReleaseDays.delete(parsedReleaseDays.keys().next().value);
  parsedReleaseDays.set(date,day);
  return day;
}
function todayReleaseDay(){
  const now=new Date();
  return Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
}
function recentlyReleased(value,days){
  const age=todayReleaseDay()-releaseDay(value);
  return age>=0&&age<days*releaseDayMs;
}
function releaseTimeline(dateOf){
  const today=todayReleaseDay();
  return (a,b)=>{
    const first=releaseDay(dateOf(a)),second=releaseDay(dateOf(b));
    const futureA=first>today,futureB=second>today;
    return Number(futureB)-Number(futureA)||(futureA?first-second:second-first)||a.id.localeCompare(b.id);
  };
}
function visiblePrecons(){
  return G.precons.filter(item=>item.source&&(releaseDay(item.released)>todayReleaseDay()||
    recentlyReleased(item.released,releaseWindows.precons))).sort(releaseTimeline(item=>item.released));
}
function visibleSecretDrops(){
  return G.sl.filter(item=>{
    if(secretLairCanRemind(item))return true;
    if(!item.source||!Number.isFinite(releaseDay(item.start)))return false;
    if(releaseDay(item.start)>todayReleaseDay())return true;
    const end=releaseDay(item.end);
    return end>=todayReleaseDay()||recentlyReleased(Number.isFinite(end)?item.end:item.start,releaseWindows.secretLair);
  });
}
function newPrintingOrder(a,b){
  return releaseDay(b.released)-releaseDay(a.released)||
    Number(b.finishes.includes("nonfoil"))-Number(a.finishes.includes("nonfoil"))||
    a.set.localeCompare(b.set)||String(a.cn).localeCompare(String(b.cn),undefined,{numeric:true});
}
function Qr(){
  if(!G?.prints)return [];
  const rows=new Map();
  const drops=new Map();
  for(const drop of G.sl){
    for(const print of drop.cards||[])drops.set(print.set.toLowerCase()+"/"+print.cn,{drop,print});
  }
  for(const deck of Object.values(h.decks)){
    if(deck.kind==="showcase"||deck.kind==="test")continue;
    const cards=new Map();
    for(const slug of new Set([...(deck.cmd||[]),...Object.keys(deck.cards||{}).filter(slug=>deck.cards[slug]>0)])){
      const card=ee(slug);
      if(card?.oid&&!pl(card))cards.set(card.oid,card);
    }
    function add(oid,set,cn,released,finishes,promo,uri,sl,sid,illustration){
      const card=cards.get(oid);
      if(!card||!set||!cn||!recentlyReleased(released,releaseWindows.printings))return;
      const current=deck.pr?.[card.s]||card;
      const currentNumber=current.cn??current.collector_number;
      const key=set.toLowerCase()+"/"+cn;
      if(String(current.set).toLowerCase()+"/"+currentNumber===key)return;
      let row=rows.get(key);
      if(!row){
        row={deck,card,set,cn,released,finishes:finishes||[],promo:promo||[],uri,sl,sid,illustration:illustration||printingArt[key],targets:new Map()};
        rows.set(key,row);
      }
      row.targets.set(deck.id,{deck,card});
    }
    for(const [,oid,set,cn,released,finishes,promo,uri,sid,illustration] of G.prints){
      if(!set||!cn)continue;
      const linked=drops.get(set.toLowerCase()+"/"+cn);
      if(linked?.print.new)continue;
      // A sale can repeat; only the printing feed establishes a printing's release date.
      // Drop-only cards remain in the product list until a dated printing is available.
      add(oid,set,cn,released,finishes,promo,uri,linked?.drop,sid,illustration);
    }
  }
  const byArt=new Map();
  for(const row of [...rows.values()].sort(newPrintingOrder)){
    const key=row.illustration?row.card.oid+"/"+row.illustration:row.set+"/"+row.cn;
    const group=byArt.get(key);
    if(!group){
      byArt.set(key,row);
      continue;
    }
    for(const [id,target] of row.targets)if(!group.targets.has(id))group.targets.set(id,{...target,printing:row});
  }
  return [...byArt.values()].sort((a,b)=>releaseDay(b.released)-releaseDay(a.released)||
    a.card.n.localeCompare(b.card.n)||newPrintingOrder(a,b));
}
function Kd(){
  return G?visibleSecretDrops().flatMap(drop=>(drop.cards||[]).filter(card=>card.new).map(k=>({drop,k}))):[];
}
var feedEagerRemaining=0;
// Indexed by printing so a reprint never borrows another edition's thumbnail.
var revealImages=new Map(Object.entries({
  "sld/2912": {
    "small": "https://cards.scryfall.io/small/front/3/0/30473f74-454b-4622-9c38-f71dea3b7139.jpg?1796042075",
    "normal": "https://cards.scryfall.io/normal/front/3/0/30473f74-454b-4622-9c38-f71dea3b7139.jpg?1796042075",
    "large": "https://cards.scryfall.io/large/front/3/0/30473f74-454b-4622-9c38-f71dea3b7139.jpg?1796042075"
  },
  "sld/2913": {
    "small": "https://cards.scryfall.io/small/front/9/d/9dd5c140-dbde-4d2a-b957-e832f759f073.jpg?1796042102",
    "normal": "https://cards.scryfall.io/normal/front/9/d/9dd5c140-dbde-4d2a-b957-e832f759f073.jpg?1796042102",
    "large": "https://cards.scryfall.io/large/front/9/d/9dd5c140-dbde-4d2a-b957-e832f759f073.jpg?1796042102"
  },
  "sld/2914": {
    "small": "https://cards.scryfall.io/small/front/5/2/5254fa46-3984-43ac-902b-e0771b3c6e36.jpg?1796042118",
    "normal": "https://cards.scryfall.io/normal/front/5/2/5254fa46-3984-43ac-902b-e0771b3c6e36.jpg?1796042118",
    "large": "https://cards.scryfall.io/large/front/5/2/5254fa46-3984-43ac-902b-e0771b3c6e36.jpg?1796042118"
  },
  "sld/2915": {
    "small": "https://cards.scryfall.io/small/front/9/0/90923093-b29e-44d6-8e86-7e7c12dd3c92.jpg?1796042123",
    "normal": "https://cards.scryfall.io/normal/front/9/0/90923093-b29e-44d6-8e86-7e7c12dd3c92.jpg?1796042123",
    "large": "https://cards.scryfall.io/large/front/9/0/90923093-b29e-44d6-8e86-7e7c12dd3c92.jpg?1796042123"
  },
  "sld/2916": {
    "small": "https://cards.scryfall.io/small/front/6/e/6eb17c62-1ba0-4d5f-8947-ff04e09f0b84.jpg?1796042145",
    "normal": "https://cards.scryfall.io/normal/front/6/e/6eb17c62-1ba0-4d5f-8947-ff04e09f0b84.jpg?1796042145",
    "large": "https://cards.scryfall.io/large/front/6/e/6eb17c62-1ba0-4d5f-8947-ff04e09f0b84.jpg?1796042145"
  },
  "sld/2917": {
    "small": "https://cards.scryfall.io/small/front/5/8/589100fa-b201-417f-ade3-5ad531b2d1c5.jpg?1796042154",
    "normal": "https://cards.scryfall.io/normal/front/5/8/589100fa-b201-417f-ade3-5ad531b2d1c5.jpg?1796042154",
    "large": "https://cards.scryfall.io/large/front/5/8/589100fa-b201-417f-ade3-5ad531b2d1c5.jpg?1796042154"
  },
  "sld/2918": {
    "small": "https://cards.scryfall.io/small/front/3/2/3259dcf4-ed05-4d7e-93ed-d9b17f8e2a8a.jpg?1796042162",
    "normal": "https://cards.scryfall.io/normal/front/3/2/3259dcf4-ed05-4d7e-93ed-d9b17f8e2a8a.jpg?1796042162",
    "large": "https://cards.scryfall.io/large/front/3/2/3259dcf4-ed05-4d7e-93ed-d9b17f8e2a8a.jpg?1796042162"
  },
  "sld/2919": {
    "small": "https://cards.scryfall.io/small/front/6/3/63d31118-94db-43c0-822e-ec7f84de2cea.jpg?1796042169",
    "normal": "https://cards.scryfall.io/normal/front/6/3/63d31118-94db-43c0-822e-ec7f84de2cea.jpg?1796042169",
    "large": "https://cards.scryfall.io/large/front/6/3/63d31118-94db-43c0-822e-ec7f84de2cea.jpg?1796042169"
  },
  "sld/2920": {
    "small": "https://cards.scryfall.io/small/front/b/1/b1ad67bd-6f37-434b-b6b4-876b4c238a43.jpg?1796042190",
    "normal": "https://cards.scryfall.io/normal/front/b/1/b1ad67bd-6f37-434b-b6b4-876b4c238a43.jpg?1796042190",
    "large": "https://cards.scryfall.io/large/front/b/1/b1ad67bd-6f37-434b-b6b4-876b4c238a43.jpg?1796042190"
  }
}));
var pendingRevealImages=new Set();
function revealPrintKey(card){
  return card.set&&card.cn?card.set.toLowerCase()+"/"+card.cn:"";
}
function revealImage(card){
  return revealImages.get(revealPrintKey(card))||card.remote;
}
function resolveRevealImage(card,key){
  if(!key||pendingRevealImages.has(key))return;
  pendingRevealImages.add(key);
  var api="https://api.scryfall.com/cards/"+encodeURIComponent(card.set.toLowerCase())+"/"+encodeURIComponent(card.cn);
  Ee(api).then(function(print){
    if(print.set!==card.set.toLowerCase()||String(print.collector_number)!==String(card.cn)||print.image_status==="missing")return;
    var images=Ke(print);
    if(!images.normal&&!images.small)return;
    revealImages.set(key,images);
    card.remote=images;
    document.querySelectorAll("[data-reveal-print]").forEach(function(placeholder){
      if(placeholder.dataset.revealPrint!==key)return;
      var template=document.createElement("template");
      template.innerHTML=Ta(card);
      placeholder.replaceWith(template.content.firstElementChild);
    });
    Qa();
  }).catch(function(){
    // A connection failure can be retried on a later visit.
    setTimeout(function(){pendingRevealImages.delete(key)},60000);
  });
}
const bundledPreviewPrintings=new Set(["60b48730-3590-4c8c-b0e8-6007bb36d6b6","7082199e-318e-4e4e-9102-61e79af8a10c","fca11cb7-0896-4927-8f11-0e9dec2de416","7750d4bb-0463-43fd-bdf3-a14271cace20","738f0bc9-075c-45de-a1c3-7509b8bdb55b","bccc5d74-f9bf-4a75-9a45-e2a32f5651f1","60e252e3-88ea-49f2-a14f-ae9d0712bafe","2369ddb5-fa0b-46a0-a393-f213ec86818d","09ac862f-0a51-44dd-b86f-9412b8218b13","1335d293-3dd2-4f13-bd2c-22181f4528ee","b233b117-9369-45c1-80c5-cc857386b6be","85177bd7-6c50-48da-b692-ae5fe7bd357c","2e781bfd-f8cb-4d20-b977-4359f3a21311"]);
function bundledPreviewThumbnail(card){
  return bundledPreviewPrintings.has(card.sid)?"img/upcoming/"+card.sid+".webp":"";
}
function feedThumbnail(card){
  var images=revealImage(card);
  return bundledPreviewThumbnail(card)||images&&(images.small||images.normal)||(card.sid?mn(card.sid,"small"):"");
}
function updateHomeCardFeed(){
  var feed=document.getElementById("home-new-cards");
  if(!feed)return;
  const markup=Xd();
  if(feed.renderedMarkup===markup)return;
  feed.renderedMarkup=markup;
  feed.innerHTML=markup;
  Qa(feed);
}
function feedAlternateThumbnail(card){
  const images=revealImage(card);
  return bundledPreviewThumbnail(card)&&images?.small||images?.normal||images?.large||"";
}
function warmDirectoryThumbnails(view,urgent){
  if(!G||G.error||navigator.connection?.saveData)return;
  if(view==="printings"){
    Zn([...new Set(Qr().map(newPrintingThumbnail))].filter(url=>!url.startsWith("data:")).slice(0,8),urgent);
    return;
  }
  const cards=view==="upcoming"?Ma():lo().slice(0,8);
  cards.slice(0,12).forEach((card,index)=>{
    const thumbnail=feedThumbnail(card);
    if(thumbnail)bn(thumbnail,urgent&&index<6).catch(()=>{
      const alternate=feedAlternateThumbnail(card);
      if(alternate&&alternate!==thumbnail)Zn([alternate],urgent&&index<6);
    });
    else resolveRevealImage(card,revealPrintKey(card));
  });
}
function isToolsRoute(){return ["tools","scan","rules","ask","stack"].includes(M.base)}
function warmCardFeedArt(){
  if(isToolsRoute()||navigator.connection?.saveData)return;
  const active=h.prefs.cxView||"released";
  // Preview rows can start without waiting for deck-fit sorting or the rest of the feed.
  warmDirectoryThumbnails("upcoming",true);
  if(M.base==="cards"&&active!=="upcoming")warmDirectoryThumbnails(active,true);
  const rest=()=>{
    if(isToolsRoute())return;
    warmDirectoryThumbnails("released",false);
    warmDirectoryThumbnails("printings",false);
    if(M.base==="new")warmMagicThumbnails();
    else Zn(Object.values(releaseArtwork).slice(0,6).map(art=>art[0]));
  };
  if(window.requestIdleCallback)window.requestIdleCallback(rest,{timeout:600});
  else setTimeout(rest,120);
}
document.addEventListener("pointerover",warmDirectoryIntent,{passive:true});
document.addEventListener("focusin",warmDirectoryIntent);
function warmDirectoryIntent(event){
  const tab=event.target.closest?.('[data-a="cxv"]');
  if(tab&&!tab.contains(event.relatedTarget))warmDirectoryThumbnails(tab.dataset.v,true);
}
document.addEventListener("error",event=>{
  const image=event.target;
  const alternate=image.dataset?.feedFallback;
  if(alternate){
    delete image.dataset.feedFallback;
    if(alternate!==image.getAttribute("src")){
      image.src=alternate;
      return;
    }
  }
  if(image.hasAttribute?.("data-magic-preview-thumb")){
    image.hidden=true;
    const label=image.nextElementSibling;
    if(label?.classList.contains("magic-preview-art-placeholder"))label.hidden=false;
  }
},true);
var magicThumbnailsWarmed=false;
function warmMagicThumbnails(){
  if(magicThumbnailsWarmed||!G||G.error||navigator.connection?.saveData)return;
  magicThumbnailsWarmed=true;
  var firstCards=Ma().slice(0,12).concat(oo().slice(0,8));
  Zn(firstCards.map(feedThumbnail),M.base==="new");
  Zn(Object.values(releaseArtwork).map(art=>art[0]));
}
function releaseViewerEntry(card,large,id,key){
  const layout=card.layout;
  const reverse=id&&physicalDoubleFaceLayouts.has(layout)?{large:We(id,"large","back")}:null;
  return {card,printing:{large,id,layout,reverse},key,release:true};
}
function releaseViewerKey(card){
  return revealPrintKey(card)||card.s;
}
function releaseViewerArt(card,exactThumbnail){
  return no(exactThumbnail||revealImage(card)?.large||revealImage(card)?.normal||feedThumbnail(card));
}
function releaseViewerEntries(list){
  const group=list?.dataset.releaseGroup;
  const feedCard=card=>releaseViewerEntry(card,releaseViewerArt(card),card.sid,releaseViewerKey(card));
  const printing=row=>releaseViewerEntry(row.card,releaseViewerArt(row.card,newPrintingRemoteThumbnail(row)),
    row.sid,String(row.set).toLowerCase()+"/"+row.cn);
  if(group==="directory")return (Et.releaseViewer||[]).map(row=>row.targets?
    releaseViewerEntry(directoryPrintingCard(row),directoryPrintingArtwork(row),row.sid,String(row.set).toLowerCase()+"/"+row.cn):
    feedCard(row)).filter(row=>row.printing.large);
  if(group==="previews")return magicPreviewPresentationGroups(Ma()).flatMap(group=>group.rows).map(feedCard).filter(row=>row.printing.large);
  if(group==="releases")return oo().map(feedCard).filter(row=>row.printing.large);
  if(group==="printings")return Qr().map(printing);
  if(group==="lair")return Kd().map(({k,drop})=>feedCard(po(k,drop))).filter(row=>row.printing.large);
  return [...(list?.querySelectorAll("img[data-release-art]")||[])].map(enlargedSelection).filter(item=>item?.release);
}
function Ta(card,exactThumbnail){
  var url=exactThumbnail||feedThumbnail(card);
  var alternate=exactThumbnail?"":feedAlternateThumbnail(card);
  const fullArt=releaseViewerArt(card,exactThumbnail?card.remote?.small:null);
  if(alternate&&alternate!==url&&Ps(alternate)&&!Ps(url)){url=alternate;alternate=""}
  if(!url){
    var key=revealPrintKey(card);
    resolveRevealImage(card,key);
    return '<span class="fr-th" data-reveal-print="'+o(key)+'"><span class="ph-card">Art pending</span></span>';
  }
  return '<button type="button" class="fr-th" aria-label="Enlarge '+o(card.n)+'">'+
    '<img data-lb data-lbs="'+o(card.s)+'" src="'+o(url)+'"'+
    (fullArt?' data-print-art="'+o(fullArt)+'" data-release-art="'+o(fullArt)+'" data-release-sid="'+o(card.sid||"")+'" data-release-key="'+o(releaseViewerKey(card))+'"':"")+
    (alternate&&alternate!==url?' data-feed-fallback="'+o(alternate)+'"':"")+
    ' alt="" width="146" height="204" loading="'+
    (feedEagerRemaining-->0||Ps(url)?"eager":"lazy")+'" decoding="'+(exactThumbnail&&url.startsWith("data:")?"sync":"async")+'"></button>';
}
function es(card,options){
  options=options||{};
  var matches=options.showFits?options.matches||De(card):[];
  var date=card.released?Ot(card.released):"";
  var preview=card.status==="preview";
  return '<li class="fitem-row"'+(M.base==="new"&&card.feedId?' data-release-id="'+o(card.feedId)+'" tabindex="-1"':"")+'>'+Ta(card)+'<button class="frow" data-cxpick="'+o(card.s)+'">'+
    '<span class="fr-t"><b>'+o(card.n)+'</b><small>'+o(card.setName)+
    (date?' · <span class="fdate">'+(preview?"Releases ":"Released ")+o(date)+'</span>':"")+
    '</small>'+(matches.length?'<span class="card-fit-line"><em class="fits1">Could fit '+o(options.compactFits?matches[0].deck.name.split(/[:,]/)[0]:io(matches))+'</em>'+(options.compactFits&&matches.length>1?'<span class="card-fit-count">+'+(matches.length-1)+' more</span>':'')+'</span>':"")+
    '</span>'+(preview?'<span class="tag iris preview-at-end">Preview</span>':m.next)+'</button>'+
    (M.base==="new"&&preview&&card.feedId&&card.released?releaseReminder({id:card.feedId,n:card.n},card.released):"")+'</li>';
}
function Ma(){return xa().filter(function(e){return e.status==="preview"}).sort(function(e,t){return(t.pv&&t.pv.previewed_at||"")<(e.pv&&e.pv.previewed_at||"")?-1:1})}function oo(){const decks=discoveryDecks();return xa().filter(function(e){return e.status==="released"}).map(function(e){return[e,De(e,decks)]}).filter(function(e){return e[1].length}).sort(function(e,t){var n=e[1][0],a=t[1][0];return(a.strength==="strong")-(n.strength==="strong")||a.score-n.score}).map(function(e){return e[0]})}var La={released:"Just Released",upcoming:"Upcoming",printings:"New Printings"};function lo(){
  return xa().filter(card=>card.status==="released").sort((a,b)=>releaseDay(b.released)-releaseDay(a.released)||a.n.localeCompare(b.n));
}
function directoryEmpty(title,detail,actions=""){
  return '<div class="directory-empty" role="status"><b>'+o(title)+'</b><p>'+o(detail)+'</p>'+(actions?'<div>'+actions+'</div>':"")+'</div>';
}
function directoryToolbar(view,allDecks,decks,count){
  const list=h.prefs.cxLayout==="list",fits=!!h.prefs.cxFits;
  return '<div class="directory-toolbar"><div class="seg directory-tabs" role="tablist" aria-label="Discover">'+
    Object.keys(La).map(key=>'<button role="tab" id="directory-tab-'+key+'" aria-controls="directory-panel" tabindex="'+((key===view||view==="search"&&key===(h.prefs.cxView||"released"))?"0":"-1")+
      '" aria-selected="'+(key===view)+'" class="'+(key===view?"on":"")+'" data-a="cxv" data-v="'+key+'">'+La[key]+'</button>').join("")+
    '</div><div class="directory-tools">'+(view==="printings"?'<span class="directory-tools-note">Printings for your decks</span>':
      '<button class="chip cxfit'+(fits?" on":"")+'" data-a="cxfits" aria-pressed="'+fits+'">'+(fits?m.check:"")+
      'Fits my decks'+'<span class="n">'+count+'</span>'+'</button>'+
      (allDecks.length?'<button class="directory-deck-button" data-a="cxfitmanage" aria-label="Choose analyzed decks, '+decks.length+' selected">'+decks.length+' '+(decks.length===1?"deck":"decks")+'</button>':""))+
    '<div class="directory-layout" role="group" aria-label="Card layout">'+["list","grid"].map(layout=>'<button type="button" data-a="cxlayout" data-v="'+layout+
      '" aria-pressed="'+(layout===(list?"list":"grid"))+'" aria-label="'+(layout==="list"?"List":"Grid")+' view">'+directoryIcon(layout)+'</button>').join("")+'</div></div></div>';
}
function directoryReplaceResults(root,markup){
  const active=root.contains(document.activeElement)?document.activeElement:null;
  const key=active?.dataset.a, value=active?.dataset.v;
  if(root.directoryMarkup===markup)return;
  root.directoryMarkup=markup;
  root.innerHTML=markup;
  if(key)[...root.querySelectorAll("[data-a]")].find(button=>button.dataset.a===key&&button.dataset.v===value)?.focus({preventScroll:true});
  Qa(root);
}
function directoryPrintingArtwork(row){
  const known=revealImages.get(String(row.set).toLowerCase()+"/"+row.cn);
  return no(known?.large||(exactArtworkPrinting(row.sid)?We(row.sid,"large"):null)||known?.normal||
    printingApi(row.set,row.cn)+"?format=image&version=large");
}
function directoryPrintingCard(row){
  return {...row.card,set:row.set,cn:row.cn,sid:row.sid||"",setName:row.set.toUpperCase(),uri:row.uri||null,
    usd:null,lang:row.lang||"en",remote:{small:newPrintingRemoteThumbnail(row)},fin:row.finishes||[]};
}
function directoryCard(card,list,matches=[],index=0,printing=null,recommended=false,options={}){
  const magicPreview=options.magicPreview===true;
  const exact=printing?directoryPrintingCard(printing):card;
  const primary=printing?newPrintingThumbnail(printing):feedThumbnail(exact)||searchCardThumbnail(exact);
  const url=primary&&Ps(primary)?primary:printing?primary:(exact.remote?.normal||primary);
  const fallback=primary!==url?primary:feedAlternateThumbnail(exact);
  const key=exact.sid||exact.set+"/"+exact.cn+":"+exact.s;
  if(magicPreview)magicPreviewExactCards.set(key,exact);
  else Et.exactCards.set(key,exact);
  const large=printing?directoryPrintingArtwork(printing):releaseViewerArt(exact);
  const eager=index<6&&!navigator.connection?.saveData;
  const placeholder='<span class="magic-preview-art-placeholder" aria-hidden="true"'+(url?' hidden':"")+'>'+m.image+'<span>Art unavailable</span></span>';
  const image=url?'<img src="'+o(url)+'"'+(magicPreview?' data-magic-preview-thumb':"")+(fallback&&fallback!==url?' data-feed-fallback="'+o(fallback)+'"':"")+
    (large?' data-directory-art="'+o(key)+'" data-lbs="'+o(exact.s)+'" data-release-key="'+o(printing?String(printing.set).toLowerCase()+"/"+printing.cn:releaseViewerKey(exact))+'" data-release-art="'+o(large)+'" data-release-sid="'+o(exact.sid||"")+'"':"")+
    ' alt="" width="146" height="204" loading="'+(eager?"eager":"lazy")+'" decoding="async"'+(index<3&&eager?' fetchpriority="high"':"")+'>'+(magicPreview?placeholder:""):(magicPreview?placeholder:'<span>Art unavailable</span>');
  if(recommended)return directoryRecommendation(exact,key,image,matches);
  const title='<b>'+o(exact.n)+'</b>';
  const finish=Ne[exact.fin?.[0]]||"";
  const language=exact.lang&&exact.lang!=="en"?exact.lang.toUpperCase():"";
  const subtitle=[!magicPreview&&exact.preview&&exact.released?"Releases "+Ot(exact.released):"",!exact.preview&&finish,language].filter(Boolean).join(" · ");
  const edition=[magicPreview?exact.set.toUpperCase():exact.setName||exact.set,exact.cn?"#"+exact.cn:""].filter(Boolean).join(" · ");
  const match=matches[0];
  const fit=match?'<span class="card-fit-line"><em class="fits1">Could fit '+o(match.deck.name.split(/[:,]/)[0])+'</em>'+(matches.length>1?'<span class="card-fit-count">+'+(matches.length-1)+' more</span>':"")+'</span>':"";
  const printMeta=[(printing||magicPreview)&&exact.set&&exact.cn&&exact.set.toUpperCase()+" #"+exact.cn,!exact.preview&&finish,language].filter(Boolean).join(" · ");
  const printLabel=printMeta?'<small class="directory-print-id">'+o(printMeta)+'</small>':"";
  const caption=list?'<span class="fr-t">'+title+'<small>'+o(edition)+(edition?' · ':"")+o(Xs(exact).t)+'</small>'+(subtitle?'<small>'+o(subtitle)+'</small>':"")+fit+
+'</span>':'<span class="directory-card-name">'+title+'</span>'+printLabel+fit;
  const price=magicPreview?"":'<span class="directory-price">'+(exact.preview?'<small class="directory-preview">Preview</small>':livePriceMarkup(exact,null,exact.fin?.[0],{directory:true}))+'</span>';
  const attr='data-cxpick="'+o(exact.s)+'" '+(magicPreview?'data-magic-preview-exact':'data-directory-exact')+'="'+o(key)+'"';
  const body='<span class="directory-card-art">'+image+'</span>'+caption+price;
  const target=printing?.targets?.values().next().value;
  const action=printing?(printing.targets.size===1?'<a class="directory-card frow" href="'+o(newPrintingDeckLink(printing,target))+'">'+body+'</a>':
    '<button class="directory-card frow" data-a="printing-decks" data-set="'+o(printing.set)+'" data-cn="'+o(printing.cn)+'">'+body+'</button>'):
    '<button type="button" class="directory-card frow" '+attr+'>'+body+'</button>';
  const enlarge=large&&url?'<button type="button" class="directory-enlarge" data-a="directory-enlarge" aria-label="Enlarge '+o(exact.n)+' artwork"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/></svg></button>':"";
  const reminder=magicPreview&&exact.feedId?releaseReminder({id:exact.feedId,n:exact.n},exact.released):"";
  return '<li class="fitem-row"'+(magicPreview&&exact.feedId?' data-release-id="'+o(exact.feedId)+'" tabindex="-1"':"")+'>'+action+enlarge+reminder+'</li>';
}
function directoryTestPrinting(card){
  return {id:card.sid||"",set:card.set||"",cn:String(card.cn??""),lang:card.lang||"en",finish:card.fin?.[0]||""};
}
function directoryRecommendation(card,key,image,matches){
  const strategy=directoryCardStrategy(card);
  const preview=!!card.preview;
  const legality=Xs(card);
  // The preview date belongs here once, not again in the Commander status.
  const date=preview&&card.relState==="confirmed"&&card.released?Ot(card.released):"";
  const legalText=preview?legality.t.replace(/ \(releases .*\)$/,""):legality.t;
  const printing=[card.set&&String(card.set).toUpperCase(),card.cn&&"#"+card.cn].filter(Boolean).join(" ");
  const finish=Ne[card.fin?.[0]];
  const details='<button type="button" class="directory-rec-card" data-cxpick="'+o(card.s)+
    '" data-directory-exact="'+o(key)+'"><span class="directory-card-art">'+image+'</span><span class="directory-rec-meta">'+
    '<b class="directory-rec-name">'+o(card.n)+'</b>'+
    '<small>'+o([preview?"Preview":"",date,printing,finish].filter(Boolean).join(" · "))+'</small>'+
    '<span class="cmdleg '+legality.k+'">Commander · '+o(legalText)+'</span>'+
    (preview?"":'<span class="directory-rec-price">'+livePriceMarkup(card,null,card.fin?.[0],{directory:true})+'</span>')+'</span></button>';
  const names=matches.map(({deck})=>deck.name).join(" · ");
  const summary=strategy.summary||directoryFitReason(matches[0].why);
  const drawback=strategy.limit;
  const save=deck=>{
    const saved=testNextHas(deck,"",card.n,directoryTestPrinting(card));
    const label=saved?"Saved to Test Next":"Save to Test Next";
    return '<button type="button" class="btn directory-rec-save" data-a="cxrecommendtest" data-k="'+o(key)+
    '" data-d="'+o(deck.id)+'" aria-label="'+o(label+": "+deck.name)+'">'+m.flask+
    '<span>'+o(label)+(matches.length>1?' · '+o(deck.name):"")+'</span></button>';
  };
  const saveMarkup=matches.length===1?save(matches[0].deck):
    '<details class="directory-rec-choose"><summary class="btn directory-rec-save">'+m.flask+
    '<span>Save to Test Next</span>'+m.next+'</summary><div>'+matches.map(({deck})=>save(deck)).join("")+'</div></details>';
  return '<li class="directory-rec">'+details+'<div class="directory-rec-fit"><b>Potential fit for '+matches.length+
    (matches.length===1?" deck":" decks")+'</b><p class="directory-rec-decks">'+o(names)+'</p><p>'+o(summary)+'</p>'+
    (drawback?'<p class="directory-rec-tradeoff"><b>Trade-off:</b> '+o(drawback)+'</p>':"")+
    '<small class="directory-rec-note">A fit to test, not a verified upgrade.</small></div><details class="directory-rec-why"><summary>Why it fits '+m.next+
    '</summary>'+
    directoryFitRows(matches,card)+'</details>'+saveMarkup+'</li>';
}
I.cxrecommendtest=function({k,d},button){
  if(M.base!=="cards")return;
  const card=Et.exactCards?.get(k);
  const match=card&&De(card,directoryFitDecks()).find(row=>row.deck.id===d);
  if(!match){A("This fit is out of date. Analyze your current deck to check it again.",false);return;}
  if(fa("",card.n,directoryFitReason(match.why),"directory",match.deck,directoryTestPrinting(card))){
    button.querySelector("span").textContent="Saved to Test Next"+(button.closest(".directory-rec-choose")?" · "+match.deck.name:"");
    button.setAttribute("aria-label","Saved to Test Next: "+match.deck.name);
  }
};
I["directory-enlarge"]=function(action,button){
  const art=button.closest("li")?.querySelector("img[data-directory-art]");
  if(art)Sa(art);
};
function Jd(){
  Et.exactCards??=new Map();
  Et.exactCards.clear();
  const view=Object.hasOwn(La,h.prefs.cxView)?h.prefs.cxView:"released";
  const list=h.prefs.cxLayout==="list",fits=!!h.prefs.cxFits,limit=Et.lim||12;
  const allDecks=view==="printings"?[]:discoveryDecks();
  const decks=directoryFitDecks(allDecks);
  if(!G){Xr();return directoryToolbar(view,allDecks,decks,0)+catalogStatus('Loading new releases…',true)}
  if(G.error)return directoryToolbar(view,allDecks,decks,0)+directoryEmpty("What’s new didn’t load","You can still search the full card catalog.");
  const cards=view==="printings"?Qr().map(printing=>({card:printing.card,printing,matches:[]})):
    (view==="upcoming"?Ma():lo()).map(card=>({card,matches:De(card,decks)}));
  const matched=cards.filter(row=>row.matches.length);
  const visible=fits&&view!=="printings"?matched:cards;
  const size=visible.length;
  const upcomingFallback=!visible.length&&!fits&&view==="released"?Ma().slice(0,6):[];
  Et.releaseViewer=upcomingFallback.length?upcomingFallback:visible.map(({card,printing})=>printing||card);
  Et.viewerResults=view==="printings"?null:visible.map(({card})=>card.s);
  const link=view==="printings"?"#/new/printings":view==="upcoming"?"#/new/previews":"#/new/releases";
  const empty=fits&&view!=="printings"?
    directoryEmpty(decks.length?"No checked fits in this tab":allDecks.length?"No decks selected":"Analyze a saved deck first",
      decks.length?"Browse all cards or choose more analyzed decks.":"Fits my decks uses analysis for your current saved list.",
      '<button class="btn sm" data-a="cxshowall">Show all cards</button>'+(allDecks.length?'<button class="btn sm" data-a="cxfitmanage">Choose decks</button>':'<a class="btn sm" href="#/decks">Open Decks</a>')):
    directoryEmpty("Nothing here yet",view==="printings"?"New art and treatments for cards in your decks will appear here.":"Try another tab or search the full card catalog.",
      '<button class="btn sm" data-a="cxsearchfocus">Search cards</button>');
  const recommended=!fits&&view!=="printings"?matched.slice().sort((a,b)=>(b.matches[0].strength==="strong")-(a.matches[0].strength==="strong")||b.matches[0].score-a.matches[0].score).slice(0,3):[];
  return directoryToolbar(view,allDecks,decks,matched.length)+'<section class="directory-section" id="directory-panel" role="tabpanel" aria-labelledby="directory-tab-'+view+'">'+
    '<div class="directory-heading-row"><h2 class="directory-heading">'+(upcomingFallback.length?"Upcoming previews":view==="released"?"Discover cards":La[view])+'</h2>'+
    (upcomingFallback.length?'<button class="link" data-a="cxv" data-v="upcoming">See all '+m.next+'</button>':'<a class="link" href="'+link+'">See all '+m.next+'</a>')+'</div>'+
    (visible.length?'<ul class="directory-results '+(list?"directory-list":"directory-grid")+'" data-release-group="directory">'+
      visible.slice(0,limit).map(({card,matches,printing},index)=>directoryCard(card,list,matches,index,printing)).join("")+'</ul>'+
      (size>limit?'<button class="btn sm wide" data-a="cxmore">Show more ('+(size-limit)+')</button>':""):
      upcomingFallback.length?'<ul class="directory-results '+(list?"directory-list":"directory-grid")+'" data-release-group="directory">'+
        upcomingFallback.map((card,index)=>directoryCard(card,list,[],index)).join("")+'</ul>'+
        '<p class="directory-browse-note">No recent releases. <button class="link" data-a="cxsearchfocus">Search all cards</button></p>':empty)+'</section>'+
    (recommended.length?'<section class="directory-section directory-personal"><h2 class="directory-heading">Recommended for you</h2><ul class="directory-results directory-recommendations">'+
      recommended.map(({card,matches})=>directoryCard(card,true,matches,12,null,true)).join("")+'</ul></section>':"");
}
I.cxsearchfocus=function(){document.getElementById("cq")?.focus()};
I.cxlayout=function({v}){
  if(!["list","grid"].includes(v))return;
  h.prefs.cxLayout=v;
  P();
  ts();
};
function co(e){var t=(e.promo||[]).map(function(a){return String(a).toLowerCase()}),n=[];return t.some(function(a){return/borderless|showcase|extended|fullart|full art|secret lair|textless|retro|oldframe|poster|inverted|serialized/.test(a)})&&n.push("Alternate art"),(e.finishes||[]).forEach(function(a){a==="foil"&&n.push("Foil"),a==="etched"&&n.push("Etched foil")}),n}function printingApi(set,number){
  return "https://api.scryfall.com/cards/"+encodeURIComponent(set.toLowerCase())+"/"+encodeURIComponent(number);
}
function newPrintingRemoteThumbnail(row){
  var key=String(row.set).toLowerCase()+"/"+row.cn;
  var known=revealImages.get(key);
  return known?.small||known?.normal||(row.sid?mn(row.sid,"small"):null)||printingApi(row.set,row.cn)+"?format=image&version=small";
}
function newPrintingThumbnail(row){
  var packed=window.EC_PRINTING_THUMBNAILS?.[String(row.set).toLowerCase()+"/"+row.cn];
  return packed?"data:image/webp;base64,"+packed:newPrintingRemoteThumbnail(row);
}
function newPrintingDeckLink(row,{deck,card,printing=row}){
  const params=new URLSearchParams({print:"1",set:printing.set,cn:printing.cn,finish:printing.finishes[0]||""});
  return "#/list/"+encodeURIComponent(deck.id)+"/c/"+encodeURIComponent(card.s)+"?"+params.toString();
}
function uo(row){
  const {card,deck,targets}=row;
  const flags=co(row);
  const detail=[row.sl?.title,row.released?Ot(row.released):"",row.finishes.join(" / ")].filter(Boolean);
  const exact={...card,set:row.set,cn:row.cn,sid:row.sid||"",remote:{small:newPrintingRemoteThumbnail(row)}};
  const edition=row.set.toUpperCase()+" #"+row.cn;
  const decks=targets.size===1?"In "+deck.name.split(":")[0]:"In "+targets.size+" decks";
  const body='<span class="fr-t"><b>'+o(card.n)+'</b><small>'+o(edition+" · "+decks)+'</small>'+
    (detail.length?'<small>'+o(detail.join(" · "))+'</small>':"")+
    (flags.length?'<span class="flags">'+flags.map(flag=>'<em class="iris">'+o(flag)+'</em>').join("")+'</span>':"")+
    '</span>'+m.next;
  const action=targets.size===1
    ?'<a class="frow" href="'+o(newPrintingDeckLink(row,targets.values().next().value))+'">'+body+'</a>'
    :'<button type="button" class="frow" data-a="printing-decks" data-set="'+o(row.set)+'" data-cn="'+o(row.cn)+'">'+body+'</button>';
  return '<li class="fitem-row printing-row">'+Ta(exact,newPrintingThumbnail(row))+action+'</li>';
}
I["printing-decks"]=function(data){
  const row=Qr().find(print=>print.set===data.set&&String(print.cn)===data.cn);
  if(!row)return;
  le('<div class="pk-head"><div><h3>Choose a deck</h3><small>'+
    o(row.card.n+" · "+row.set.toUpperCase()+" #"+row.cn)+'</small></div>'+
    '<button class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div>'+
    '<div class="create-deck-options">'+[...row.targets.values()].map(target=>
    '<a class="printbtn create-deck-option" href="'+o(newPrintingDeckLink(row,target))+'"><b>'+
    o(target.deck.name)+'</b>'+m.next+'</a>').join("")+'</div>',"picker");
};
function Aa(){
  if(!la()||!releaseFeedActive())return;
  if(Fn){refreshSharedReleases();return}
  if(Aa.q)return;
  Aa.q=1;
  const load=()=>{
    Aa.q=0;
    if(!document.hidden&&releaseFeedActive())Xr();
  };
  if(window.requestIdleCallback)window.requestIdleCallback(load,{timeout:400});
  else setTimeout(load,120);
}var homeReleaseDay=86400000;
var homeReleaseKey="ec5-home-releases-v1";
var homeReleaseCache=null,homeReleaseRequest=null,homeReleaseAttempt=0,homeReleaseRenderDay;
function getHomeReleaseCache(){
  if(homeReleaseCache)return homeReleaseCache;
  try{homeReleaseCache=JSON.parse(localStorage.getItem(homeReleaseKey))}catch(error){}
  if(!Array.isArray(homeReleaseCache?.cards))homeReleaseCache={checkedAt:0,cards:[]};
  return homeReleaseCache;
}
function refreshHomeReleases(){
  if(M.base!=="home"||document.hidden||!la()||!G||G.error||homeReleaseRequest)return;
  var cache=getHomeReleaseCache();
  var now=Date.now();
  if(now-cache.checkedAt<6*3600000||now-homeReleaseAttempt<15*60000)return;
  if(!Object.values(h.decks).some(deck=>deck.kind!=="showcase"&&deck.kind!=="test"))return;
  homeReleaseAttempt=now;
  var first=new Date(now-30*homeReleaseDay).toISOString().slice(0,10);
  var last=new Date(now).toISOString().slice(0,10);
  var params=new URLSearchParams({q:"game:paper f:commander is:firstprint date>="+first+" date<="+last,order:"released",dir:"desc",unique:"cards"});
  homeReleaseRequest=Ee("https://api.scryfall.com/cards/search?"+params).then(function(result){
    var cards=(result.data||[]).filter(card=>card.name&&card.oracle_id&&card.legalities?.commander==="legal"&&!card.reprint).map(function(card){
      return {...Wt(card),status:"released",preview:false};
    });
    homeReleaseCache={checkedAt:now,cards:cards};
    try{localStorage.setItem(homeReleaseKey,JSON.stringify(homeReleaseCache))}catch(error){}
    if(M.base==="home")updateHomeCardFeed();
  }).catch(function(){
    // Preserve the last usable snapshot and leave future checks throttled.
  }).finally(function(){homeReleaseRequest=null});
}
document.addEventListener("visibilitychange",function(){
  if(!document.hidden&&M.base==="home"&&G){updateHomeCardFeed();refreshHomeReleases()}
});
setInterval(function(){
  if(M.base==="home"&&!document.hidden&&G){
    if(todayReleaseDay()!==homeReleaseRenderDay)updateHomeCardFeed();
    refreshHomeReleases();
  }
},15*60000);
function homeDeckEvidence(card,deck,cards){
  var text=card.ot||"";
  var type=String(card.tl||"").split("//")[0];
  var createsTokens=rule=>{
    const rules=rule.replace(/\([^)]*\)/g,"");
    return /\bcreate\b[^.\n]{0,120}\btokens?\b/i.test(rules)&&
      !/(?:opponent|target player|that player|its controller)[^.\n]{0,70}\bcreate\b/i.test(rules);
  };
  var doublesTokens=rule=>/(one or more tokens (?:would be created under your control|under your control)|create one or more tokens under your control)[^.\n]{0,100}twice/i.test(rule);
  var findCards=predicate=>cards.filter(existing=>predicate(existing.ot||""));
  if(deck.cmd.includes("gandalf-the-white")&&/\b(?:Artifact|Legendary)\b/.test(type)){
    if(/when this (?:creature|artifact|permanent) (?:enters|dies|leaves the battlefield)\b/i.test(text)){
      return "Gandalf the White doubles this card’s own enter or leave trigger.";
    }
    if(/whenever [^.,\n]{0,95}another nontoken legendary permanent you control enters/i.test(text)&&
      cards.filter(existing=>/\bLegendary\b/.test(existing.tl||"")).length>=5){
      return "Gandalf the White doubles this trigger when another legendary permanent you control enters.";
    }
  }
  if(createsTokens(text)){
    var doublers=findCards(doublesTokens);
    if(doublers.length)return doublers[0].n+" doubles the tokens this card creates.";
  }
  if(doublesTokens(text)){
    var makers=findCards(createsTokens);
    if(makers.length>=3)return "Doubles tokens from "+ne(makers.slice(0,2).map(existing=>existing.n))+".";
  }
  if(/whenever (?:another|a|one or more) creatures?(?: you control)? die(?:s)?\b/i.test(text)){
    var outlets=findCards(rule=>/sacrifice (?:another|a) creature:/i.test(rule));
    if(outlets.length>=2||deck.cmd.includes("ghoulcaller-gisa")&&outlets.length){
      return outlets[0].n+" can trigger this death ability by sacrificing a creature.";
    }
  }
  return kaaliaPayloadEvidence(card,deck,text);
}
function Xd(){
  if(!G){Aa();return ""}
  if(G.error)return "";
  const decks=discoveryDecks();
  homeReleaseRenderDay=todayReleaseDay();
  const recent=new Map();
  for(const card of [...lo(),...getHomeReleaseCache().cards]){
    if(card.preview||card.reprint||card.legal!=="legal"||!recentlyReleased(card.released,releaseWindows.cards))continue;
    const key=card.oid||card.s;
    if(!recent.has(key))recent.set(key,card);
  }
  const groups=new Map(),rows=[];
  for(const card of recent.values()){
    for(const fit of De(card,decks)){
      if(!te[card.s])te[card.s]=card;
      rows.push({card,fit,date:releaseDay(card.released),group:fit.deck.cmd.slice().sort().join("|")});
    }
  }
  rows.sort((a,b)=>b.fit.score-a.fit.score||b.date-a.date||a.card.n.localeCompare(b.card.n));
  for(const row of rows)if(!groups.has(row.group))groups.set(row.group,row);
  var picked=[],seen=new Set();
  [...groups.values(),...rows].some(function(row){
    if(!seen.has(row.card.oid||row.card.s)){
      seen.add(row.card.oid||row.card.s);
      picked.push(row);
    }
    return picked.length===3;
  });
  var heading='<h2 class="vh2">New for your decks <a class="link" href="#/new">New Releases '+m.next+'</a></h2>';
  if(!picked.length)return heading+'<p class="credit">'+(decks.length?"No releases from the last 30 days have a checked fit yet.":"Analyze a saved deck to get new card matches.")+'</p>';
  feedEagerRemaining=3;
  return heading+'<ul class="flist compact">'+picked.map(function({card,fit}){
    return '<li class="fitem-row">'+Ta(card)+'<button class="frow" data-cxpick="'+o(card.s)+'"><span class="fr-t"><b>'+o(card.n)+' <span class="mut">· '+(card.status==="preview"?"Preview":"New")+'</span></b><small>For '+o(fit.deck.name.split(":")[0])+': '+o(Zd(fit.why))+'</small></span>'+m.next+'</button></li>';
  }).join("")+"</ul>";
}
function Zd(e){return e=String(e).replace(/^[^:]{0,60}:\s*/,""),e.length>140?e.slice(0,137).replace(/\s+\S*$/,"")+"\u2026":e}function cardSearchHeader(title,query,placeholder,hint){
  placeholder=placeholder||"Search cards";
  hint=hint||"Commander legality is shown on each result.";
  return '<section class="cards-masthead" aria-labelledby="cards-title"><h1 id="cards-title">'+o(title)+'</h1>'+
    '<label class="search big">'+m.search+'<span class="vh">'+o(placeholder)+'</span>'+
    '<input id="cq" type="search" placeholder="'+o(placeholder)+'" value="'+o(query)+'" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label>'+
    '<p class="credit cards-hint">'+o(hint)+'</p></section>';
}
var fo={previews:"Card Previews",precons:"Commander Precons",sl:"Secret Lair"};
var magicSearch="";
var lastMagicRoute;

function magicSearchText(text){
  return String(text||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/['’]/g,"").replace(/[^\p{L}\p{N}]+/gu," ").trim();
}
var magicSearchIndex;
var magicSearchTab;
function getMagicSearchIndex(){
  const day=todayReleaseDay();
  if(magicSearchIndex?.day===day)return magicSearchIndex.groups;
  var groups=[
    ["previews",xa().map(function(card){
      return {id:card.feedId,title:card.n,subtitle:card.setName,terms:[card.set],artwork:feedThumbnail(card)};
    })],
    ["precons",visiblePrecons().map(function(item){
      return {id:item.id,title:item.deck||item.title,subtitle:item.set.name,
        terms:[item.title].concat(item.commanders||[],(item.list||[]).map(row=>row[1])),
        artwork:productArtworkRecord(item)?.path};
    })],
    ["sl",visibleSecretDrops().map(function(item){
      return {id:item.id,title:item.title,subtitle:item.superdrop,terms:(item.cards?.length?item.cards:item.listedCards||[]).map(card=>card.n),
        artwork:productArtworkRecord(item)?.path};
    })]
  ];
  const index=groups.map(function([category,entries]){
    return [category,entries.map(function(entry){
      entry.normalTitle=magicSearchText(entry.title);
      entry.normalHeading=magicSearchText(entry.title+" "+(entry.subtitle||""));
      entry.normalTerms=entry.terms.map(magicSearchText);
      return entry;
    })];
  });
  magicSearchIndex={day,groups:index};
  return index;
}
function magicSearchResults(query,routeTab,preferredTab){
  var words=magicSearchText(query).split(" ").filter(Boolean);
  if(!words.length)return {tab:routeTab,categories:[],html:'<p class="empty">Enter a card, deck, or drop name.</p>'};
  var phrase=words.join(" ");
  function matchesField(text){return words.every(word=>text.includes(word))}
  var groups=getMagicSearchIndex().map(function([category,entries]){
    var matches=entries.map(function(entry){
      var relatedIndex=entry.normalTerms.findIndex(matchesField);
      if(!matchesField(entry.normalHeading)&&relatedIndex<0)return null;
      var title=entry.normalTitle;
      return {entry:entry,related:entry.terms[relatedIndex],rank:title===phrase?0:title.startsWith(phrase)?1:title.includes(phrase)?2:3};
    }).filter(Boolean).sort((a,b)=>a.rank-b.rank||a.entry.title.localeCompare(b.entry.title));
    return {category:category,matches:matches};
  }).filter(group=>group.matches.length);
  if(!groups.length)return {tab:routeTab,categories:[],html:'<div class="empty">No recent releases match “'+o(query)+'”. <button type="button" class="btn sm" data-a="magic-clear-search">Clear search</button></div>'};
  groups.sort((a,b)=>a.matches[0].rank-b.matches[0].rank||Number(b.category===routeTab)-Number(a.category===routeTab));
  var category=groups.some(group=>group.category===preferredTab)?preferredTab:groups[0].category;
  groups.sort((a,b)=>Number(b.category===category)-Number(a.category===category));
  var html=groups.map(function(group){
    return '<h2 class="vh2">'+fo[group.category]+' · '+group.matches.length+'</h2><ul class="flist">'+group.matches.map(function(match,index){
      var entry=match.entry;
      var subtitle=[entry.subtitle,match.rank===3&&match.related].filter(Boolean).join(" · ");
      var art=entry.artwork?'<span class="magic-result-art"><img src="'+o(entry.artwork)+'" alt="" width="48" height="66" loading="'+(index<3?"eager":"lazy")+'" decoding="async"></span>':"";
      return '<li class="fitem-row magic-result"><a class="frow" href="#/new/'+group.category+'?release='+encodeURIComponent(entry.id)+'">'+
        art+'<span class="fr-t"><b>'+o(entry.title)+'</b><small>'+o(subtitle)+'</small></span>'+m.next+'</a></li>';
    }).join("")+'</ul>';
  }).join("");
  var top=groups[0].matches.slice(0,4).map(match=>match.entry.artwork);
  Zn(top,true);
  if(category==="previews"&&top[0])Zn([no(top[0])],true);
  return {tab:category,categories:groups.map(group=>group.category),html:html};
}
function renderMagicSearch(results,category,detail,match){
  if(!match&&G&&!G.error&&magicSearch.trim())match=magicSearchResults(magicSearch.trim(),category,magicSearchTab);
  var selected=match?match.tab:category;
  document.querySelectorAll(".magic-tabs a").forEach(function(link){
    var active=link.dataset.magicTab===selected;
    link.classList.toggle("on",active);
    link.setAttribute("aria-selected",String(active));
    link.tabIndex=active?0:-1;
  });
  results.setAttribute("aria-labelledby","magic-tab-"+selected);
  results.innerHTML=match?match.html:magicFeed(category,detail);
}
function refreshMagicFeed(){
  var results=Bt.querySelector(".magic-screen #cres");
  if(!results)return;
  var route=M.id;
  var category=Object.hasOwn(fo,route)?route:"previews";
  var detail=route==="releases"||route==="printings"?route:null;
  const top=re();
  const pending=results.querySelector("[aria-busy=true]");
  renderMagicSearch(results,category,detail);
  if(!M.q.release)ve(top||(pending?b.scroll["new"+(M.id||"")]||0:0));
  Me.new();
  Qa(results);
}
function magicFeed(tab,detail){
  if(!G){Xr();return catalogStatus('Loading…',true)}
  if(G.error)return catalogStatus('The release feed didn’t load.');
  feedEagerRemaining=4;
  if(tab==="precons")return nu()||'<p class="empty">No recent Commander precons are listed yet.</p>';
  if(tab==="sl")return au()||'<p class="empty">No recent Secret Lair drops are listed yet.</p>';
  var feed=(detail?"":magicFeaturedRelease())+eu(detail);
  var item=M.q.release&&G.previews.find(entry=>entry.id===M.q.release);
  var selected=item&&xa().find(card=>card.feedId===item.id);
  if(selected&&!feed.includes('data-release-id="'+o(item.id)+'"')){
    feed='<ul class="flist">'+es(selected)+'</ul>'+feed;
  }
  return feed;
}
function phoneNotificationTest(){
  const opened=M.q["notification-test"]==="opened";
  return '<details class="admin"'+(opened?" open":"")+'><summary>Phone notifications</summary>'+
    '<p class="credit">On iPhone, open Evercraft from its Home Screen icon.</p>'+
    '<button class="btn sm" type="button" data-a="test-phone-notification">Send test notification</button>'+
    '<p class="credit" id="phone-notification-status" role="status">'+
    (opened?"You opened Evercraft from the test alert.":"This checks alerts on this device. Automatic push delivery is pending.")+'</p></details>';
}
I["test-phone-notification"]=async function(action,button){
  const status=document.getElementById("phone-notification-status");
  const report=message=>{if(status?.isConnected)status.textContent=message};
  const appleMobile=/iPhone|iPad|iPod/.test(navigator.userAgent)||
    (navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  if(appleMobile&&!navigator.standalone&&!matchMedia("(display-mode: standalone)").matches){
    report("Open Evercraft from its Home Screen icon to test alerts on this iPhone or iPad.");
    return;
  }
  if(!window.isSecureContext||!("Notification" in window)||!navigator.serviceWorker){
    report("This browser does not support Evercraft’s device alert test.");
    return;
  }
  button.disabled=true;
  report("Checking notification permission…");
  try{
    const permission=Notification.permission==="default"?await Notification.requestPermission():Notification.permission;
    if(permission!=="granted"){
      report(permission==="denied"?"Notifications are blocked. Allow Evercraft in your device’s notification settings, then try again.":"Choose Allow to run the test.");
      return;
    }
    const registration=await navigator.serviceWorker.getRegistration();
    if(!registration?.active){
      report("The notification worker is not active. Open Evercraft once while online, then retry.");
      return;
    }
    const tag="evercraft-device-test";
    const attempt=crypto.randomUUID();
    report("Requesting a device alert…");
    await registration.showNotification("Evercraft test",{
      body:"Tap to confirm that this device received the test alert.",
      icon:new URL("icon-192.png",registration.scope).href,
      tag,
      renotify:true,
      data:{kind:tag,attempt}
    });
    const listed=await registration.getNotifications?.({tag}).catch(()=>null);
    report(listed?.some(notification=>notification.data?.attempt===attempt)
      ? "The browser lists this test alert. Open Notification Center and tap it to confirm. If there’s no banner, check Focus and Evercraft’s banner settings."
      : "The browser accepted the request but did not confirm a new alert. Check Notification Center. If there’s no alert, this test was unconfirmed.");
  }catch(error){
    report("The browser rejected the alert test ("+(error?.name||"unknown error")+"). Check Evercraft’s notification settings and try again.");
  }finally{
    button.disabled=false;
  }
};
Bt.addEventListener("keydown",event=>{
  const tab=event.target.closest?.(".disc [role=tab],.magic-tabs [role=tab]");
  if(!tab||event.altKey||event.ctrlKey||event.metaKey||event.isComposing)return;
  const tabs=[...tab.closest("[role=tablist]").querySelectorAll("[role=tab]")];
  const index=tabs.indexOf(tab);
  const key=event.key;
  const next=key==="Home"?tabs[0]:key==="End"?tabs.at(-1):key==="ArrowRight"?tabs[(index+1)%tabs.length]:
    key==="ArrowLeft"?tabs[(index+tabs.length-1)%tabs.length]:key===" "&&tab.tagName==="A"?tab:null;
  if(!next)return;
  event.preventDefault();
  const hash=location.hash;
  next.click();
  const focus=()=>document.getElementById(next.id)?.focus({preventScroll:true});
  if(hash!==location.hash)window.addEventListener("hashchange",focus,{once:true});
  else focus();
});
I["magic-clear-search"]=function(){
  const input=Bt.querySelector(".magic-screen #cq");
  if(!input)return;
  input.value="";
  input.dispatchEvent(new Event("input"));
  input.focus({preventScroll:true});
};
document.addEventListener("pointerdown",event=>{
  const manager=Bt.querySelector(".magic-reminder-manager[open]");
  if(manager&&!manager.contains(event.target))manager.open=false;
},{capture:true,passive:true});
Bt.addEventListener("keydown",event=>{
  if(event.key!=="Escape")return;
  const manager=event.target.closest?.(".magic-reminder-manager[open]");
  if(!manager)return;
  event.preventDefault();
  manager.open=false;
  manager.querySelector("summary").focus({preventScroll:true});
});
document.addEventListener("visibilitychange",refreshMagicCountdowns);
window.addEventListener("focus",refreshMagicCountdowns);
function Qd(route){
  // Keep discovery search when returning from a detail or another page. Explicit
  // product links still show their target, not a stale search-results screen.
  if(location.hash!==lastMagicRoute&&(M.q.release||["releases","printings"].includes(route))){
    magicSearch="";magicSearchTab=null;
  }
  lastMagicRoute=location.hash;
  var tab=Object.hasOwn(fo,route)?route:"previews";
  var detail=route==="releases"||route==="printings"?route:null;
  return ae({})+'<main class="screen cards-page magic-screen">'+primaryArtwork("new","magic-original-art")+'<div class="sec cards-surface">'+
    '<section class="cards-masthead magic-masthead" aria-labelledby="cards-title">'+
    '<div class="magic-title-row"><div><p class="magic-kicker">WHAT’S NEXT</p><h1 id="cards-title">New Releases</h1></div>'+
    magicReminderManager()+'</div>'+
    '<label class="search big">'+m.search+'<span class="vh">Search new releases</span>'+
    '<input id="cq" type="search" placeholder="Search new releases" value="'+o(magicSearch)+'" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label></section>'+
    '<div class="cxbar"><div class="seg magic-tabs" role="tablist" aria-label="New Releases">'+
      Object.keys(fo).map(function(key){
        return '<a role="tab" id="magic-tab-'+key+'" aria-controls="cres" tabindex="'+(tab===key?"0":"-1")+
          '" data-magic-tab="'+key+'" href="#/new/'+key+'" class="'+(tab===key?"on":"")+'" aria-selected="'+(tab===key)+'">'+fo[key]+'</a>';
      }).join("")+
    '</div></div><section class="feed cres" id="cres" role="tabpanel" aria-labelledby="magic-tab-'+tab+'" aria-live="polite">'+magicFeed(tab,detail)+'</section></div>'+
    '<section class="sec"><p class="legal">'+o(G&&G.notice||"")+" Card facts and images from Scryfall. Product imagery belongs to its respective rights holders. <a class=\"link\" href=\"./privacy.html#artwork-credits\">Legal &amp; artwork credits</a></p></section></main>";
}
function magicLowerFeedSection(key,title,rows,empty){
  if(!rows.length&&!empty)return "";
  return '<section class="magic-lower-feed"><h2 class="vh2">'+o(title)+'</h2>'+
    (rows.length?'<ul class="flist" data-release-group="'+key+'">'+rows.join("")+'</ul>':
      '<p class="empty">'+o(empty)+'</p>')+'</section>';
}
function eu(route){
  let output=!route?magicPreviewGroups(Ma()):"";
  if(route!=="printings")output+=magicLowerFeedSection("releases","New releases that fit your decks",
    oo().slice(0,30).map(card=>es(card,{showFits:true,compactFits:true})),
    route==="releases"?"No recent matches for your analyzed decks.":"");
  if(route!=="releases")output+=magicLowerFeedSection("printings","New printings for your decks",
    Qr().map(uo),route==="printings"?"No recent printings for cards in your decks.":"");
  if(route!=="releases")output+=magicLowerFeedSection("lair","New Secret Lair cards",Kd().slice(0,8).map(({k,drop})=>{
    const card=po(k,drop),matches=De(card);
    return '<li class="fitem-row">'+Ta(card)+'<button class="frow" data-slcard="'+o(k.s)+'"><span class="fr-t"><b>'+
      o(k.n)+'</b><small>'+o(drop.title)+' · '+Zs(card)+'</small>'+
      (matches.length?'<em class="fits1">Could fit '+o(io(matches))+'</em>':"")+'</span>'+m.next+'</button></li>';
  }));
  return output;
}function po(e,t){var n=Se[e.s];return n||(n={s:e.s,n:e.n,tl:e.tl||"",mc:"",mv:0,ot:e.ot||"",ci:e.ci||[],kw:[],gc:!1,uri:e.uri,oid:e.oid,set:(e.set||"").toUpperCase(),setName:t.title,cn:e.cn,legal:["legal","banned","restricted","not_legal","pending_release","unknown_until_release"].includes(e.legal)?e.legal:"unverified",faces:[{n:e.n,tl:e.tl||"",mc:"",ot:e.ot||""}],layout:"normal",produced:[],usd:null,fin:(e.finishes||["nonfoil"]).slice(0,1),preview:e.legal!=="legal",status:e.legal==="legal"?"released":"preview",statusLabel:"Secret Lair",source:{url:t.url,label:"Official drop"}},Se[e.s]=n,te[e.s]=n,n),n.remote=revealImage(n),n}var releaseArtwork={
  "precon:nac:merfolk-regiment": [
    "img/releases/precon-nac-merfolk-regiment.webp",
    "Deck packaging"
  ],
  "precon:nac:terrors-of-the-abyss": [
    "img/releases/precon-nac-terrors-of-the-abyss.webp",
    "Deck packaging"
  ],
  "precon:nac:blood-in-the-water": [
    "img/releases/precon-nac-blood-in-the-water.webp",
    "Deck packaging"
  ],
  "precon:nac:seal-the-deal": [
    "img/releases/precon-nac-seal-the-deal.webp",
    "Deck packaging"
  ],
  "precon:mdc:product-line": [
    "img/releases/precon-mdc-product-line.webp",
    "Set artwork"
  ],
  "precon:trc:federation-fleet": [
    "img/releases/precon-trc-federation-fleet.webp",
    "Deck packaging"
  ],
  "precon:trc:landing-party": [
    "img/releases/precon-trc-landing-party.webp",
    "Deck packaging"
  ],
  "precon:trc:klingon-fury": [
    "img/releases/precon-trc-klingon-fury.webp",
    "Deck packaging"
  ],
  "precon:trc:we-are-the-borg": [
    "img/releases/precon-trc-we-are-the-borg.webp",
    "Deck packaging"
  ],
  "secret_lair:my-arrakis-my-superdrop:balance-of-power": [
    "img/releases/sl-my-arrakis-my-superdrop-balance-of-power.webp",
    "Card from this drop"
  ],
  "secret_lair:my-arrakis-my-superdrop:deserts-of-arrakis": [
    "img/releases/sl-my-arrakis-my-superdrop-deserts-of-arrakis.webp",
    "Card from this drop"
  ],
  "secret_lair:my-arrakis-my-superdrop:spice": [
    "img/releases/sl-my-arrakis-my-superdrop-spice.webp",
    "Card from this drop"
  ],
  "secret_lair:set-phasers-to-superdrop:assimilation": [
    "img/releases/sl-set-phasers-to-superdrop-assimilation.webp",
    "Card from this drop"
  ],
  "secret_lair:set-phasers-to-superdrop:new-worlds": [
    "img/releases/sl-set-phasers-to-superdrop-new-worlds.webp",
    "Card from this drop"
  ],
  "secret_lair:set-phasers-to-superdrop:beam-me-up": [
    "img/releases/sl-set-phasers-to-superdrop-beam-me-up.webp",
    "Card from this drop"
  ],
  "secret_lair:set-phasers-to-superdrop:tlhingan-mah": [
    "img/releases/sl-set-phasers-to-superdrop-tlhingan-mah.webp",
    "Card from this drop"
  ],
  "secret_lair:set-phasers-to-superdrop:khaaaaaaaaan": [
    "img/releases/sl-set-phasers-to-superdrop-khaaaaaaaaan.webp",
    "Card from this drop"
  ],
  "secret_lair:set-phasers-to-superdrop:lower-decks": [
    "img/releases/sl-set-phasers-to-superdrop-lower-decks.webp",
    "Card from this drop"
  ],
  "secret_lair:chaos-vault:the-zeta-set-dec-9-window": [
    "img/releases/sl-chaos-vault-the-zeta-set-dec-9-window.webp",
    "Drop artwork"
  ],
  "secret_lair:countdown-kit:marvels-history-of-heroes": [
    "img/releases/sl-countdown-kit-marvels-history-of-heroes.webp",
    "Drop packaging"
  ]
};
const magicExpansionArtwork=Object.freeze({
  nau:{
    path:"img/releases/nau-salinae.webp",
    alt:"Salinae, the Ocean Mother above a diver in the Sunken Realm",
    credit:"Illustrated by MAKORON",
    source:"https://magic.wizards.com/en/news/feature/collecting-nauctis-the-sunken-realm"
  }
});
// Only accept artwork explicitly sourced by the existing official-product feed.
const wizardArtworkSpace="/s5n2t79q9icq/";
function officialArtworkURL(value){
  if(typeof value!=="string"||value.length>1000)return null;
  try{
    const url=new URL(value);
    if(url.protocol!=="https:"||url.username||url.password||url.port||
      !/\.(?:avif|webp|png|jpe?g)$/i.test(url.pathname))return null;
    if(url.hostname!=="media.wizards.com"&&
      !(url.hostname==="images.ctfassets.net"&&url.pathname.startsWith(wizardArtworkSpace)))return null;
    return url.href;
  }catch{return null}
}
function officialMarketingArt(value,kind){
  if(value?.kind!==kind||!/^https:\/\/(?:www\.)?magic\.wizards\.com\/en\/news\/(?:feature|announcements)\/[a-z0-9-]+$/.test(value.source||""))return null;
  const path=officialArtworkURL(value.path),width=Number(value.width),height=Number(value.height);
  if(!path||!Number.isInteger(width)||!Number.isInteger(height)||width<960||width>4800||height<480||height>3000||
     width/height<1.35||width/height>2.5)return null;
  return {kind,path,width,height,source:value.source,
    alt:typeof value.alt==="string"?value.alt.slice(0,180):"",
    credit:typeof value.credit==="string"?value.credit.slice(0,140):""};
}
const curatedDropArtwork=Object.freeze({
  "secret_lair:my-arrakis-my-superdrop:balance-of-power":["img/releases/secret-lair-dune-balance-of-power.webp", "Publisher promotional artwork: Secret Lair x Dune: Balance of Power", "https://secretlair.wizards.com/us/product/1255781/secret-lair-x-dune-balance-of-power", "Official drop artwork", 840, 840],
  "secret_lair:my-arrakis-my-superdrop:deserts-of-arrakis":["img/releases/secret-lair-dune-deserts-of-arrakis.webp", "Publisher promotional artwork: Secret Lair x Dune: Deserts of Arrakis", "https://secretlair.wizards.com/us/product/1255783/secret-lair-x-dune-deserts-of-arrakis", "Official drop artwork", 840, 840],
  "secret_lair:my-arrakis-my-superdrop:spice":["img/releases/secret-lair-dune-spice.webp", "Publisher promotional artwork: Secret Lair x Dune: Spice Halo Foil Edition", "https://secretlair.wizards.com/us/product/1255784/secret-lair-x-dune-spice-halo-foil-edition", "Official drop artwork", 840, 840],
  "secret_lair:set-phasers-to-superdrop:assimilation":["img/releases/secret-lair-star-trek-assimilation.webp", "Publisher promotional artwork: Secret Lair x Star Trek: Assimilation", "https://secretlair.wizards.com/us/product/1255841/secret-lair-x-star-trek-assimilation", "Official drop artwork", 840, 840],
  "secret_lair:set-phasers-to-superdrop:new-worlds":["img/releases/secret-lair-star-trek-new-worlds.webp", "Publisher promotional artwork: Secret Lair x Star Trek: New Worlds", "https://secretlair.wizards.com/us/product/1255843/secret-lair-x-star-trek-new-worlds", "Official drop artwork", 840, 840],
  "secret_lair:set-phasers-to-superdrop:beam-me-up":["img/releases/secret-lair-star-trek-beam-me-up.webp", "Publisher promotional artwork: Secret Lair x Star Trek: Beam Me Up", "https://secretlair.wizards.com/us/product/1255845/secret-lair-x-star-trek-beam-me-up", "Official drop artwork", 840, 840],
  "secret_lair:set-phasers-to-superdrop:tlhingan-mah":["img/releases/secret-lair-star-trek-tlhingan-mah.webp", "Publisher promotional artwork: Secret Lair x Star Trek: tlhIngan maH!", "https://secretlair.wizards.com/us/product/1255847/secret-lair-x-star-trek-tlhingan-mah", "Official drop artwork", 840, 840],
  "secret_lair:set-phasers-to-superdrop:khaaaaaaaaan":["img/releases/secret-lair-star-trek-khaaaaaaaan.webp", "Publisher promotional artwork: Secret Lair x Star Trek: KHAAAAAAAAN", "https://secretlair.wizards.com/us/product/1255849/secret-lair-x-star-trek-khaaaaaaaan", "Official drop artwork", 840, 840],
  "secret_lair:set-phasers-to-superdrop:lower-decks":["img/releases/secret-lair-star-trek-lower-decks.webp", "Publisher promotional artwork: Secret Lair x Star Trek: Lower Decks", "https://secretlair.wizards.com/us/product/1255851/secret-lair-x-star-trek-lower-decks", "Official drop artwork", 840, 840],
  "secret_lair:doomsdrop":["img/releases/secret-lair-doomsdrop-teaser.webp", "Publisher promotional artwork: Doomsdrop", "https://secretlair.wizards.com/us/#doomsdrop", "Official drop teaser", 767, 500]
});
function dropPromotionFor(item){
  const exact=curatedDropArtwork[item.id];
  if(exact)return {kind:"drop",path:exact[0],alt:exact[1],source:exact[2],label:exact[3],width:exact[4],height:exact[5]};
  return officialMarketingArt(item.promotionalArtwork,"drop");
}
function productArtworkRecord(item,includePromo=true){
  const isLair=item.id.startsWith("secret_lair:");
  const curated=releaseArtwork[item.id];
  const remote=officialArtworkURL(item.artwork);
  const fallback=curated&&{path:curated[0],alt:curated[1],kind:curated[1]==="Deck packaging"?"box":"product"};
  const published=remote&&{path:remote,alt:isLair?"Official artwork for "+item.title:"Official box for "+(item.deck||item.title),kind:isLair?"product":"box"};
  if(isLair&&includePromo){
    const promo=dropPromotionFor(item);
    if(promo)return {...promo,fallback:(fallback||published)?.path};
  }
  // A known exact bundled box is already optimized. Prefer a verified box to an
  // old series-wide placeholder if the publisher now supplies one.
  if(!isLair&&published&&fallback?.kind!=="box")return published;
  return fallback||published||null;
}
function expansionArtworkFor(item){
  const curated=magicExpansionArtwork[item.set.parent_set_code||item.set.code];
  // Keep the credited, reviewed Nauctis presentation intact.
  return curated||officialMarketingArt(item.expansionArtwork,"expansion");
}
function useReleaseArtworkSourceFallback(source){
  const link=source.querySelector(".release-source");
  if(!link)return;
  link.textContent="Official source ↗";
  source.replaceChildren(link);
  source.classList.add("release-drop-link-only");
}
function releaseArt(item,index,featured=false){
  const art=productArtworkRecord(item);
  if(!art)return "";
  return '<div class="release-art'+(art.kind==="drop"?" release-drop-promo":"")+'"><img src="'+o(art.path)+
    '" alt="'+o(art.alt)+'" loading="'+(featured||index===0?"eager":"lazy")+'"'+
    (featured?' fetchpriority="high"':"")+(art.fallback?' data-release-art-fallback="'+o(art.fallback)+'"':"")+
    (art.width?' width="'+art.width+'" height="'+art.height+'"':"")+' decoding="async"></div>';
}
Bt.addEventListener("error",event=>{
  const image=event.target;
  if(!image.matches?.(".magic-screen .release-art img,.magic-screen .magic-expansion-hero img"))return;
  const fallback=image.dataset.releaseArtFallback;
  if(fallback){
    delete image.dataset.releaseArtFallback;
    image.closest(".release-art")?.classList.remove("release-drop-promo");
    image.removeAttribute("width");
    image.removeAttribute("height");
    image.alt="Official product artwork";
    const source=image.closest(".release-top")?.querySelector(".release-drop-attribution");
    if(source)useReleaseArtworkSourceFallback(source);
    image.src=fallback;
    return;
  }
  const feature=image.closest(".magic-feature");
  if(image.closest(".magic-expansion-hero")){
    image.closest("figure").remove();
    feature?.classList.remove("has-expansion-art");
    return;
  }
  const top=image.closest(".release-top");
  top?.classList.remove("has-art");
  const source=top?.querySelector(".release-drop-attribution:not(.release-drop-link-only)");
  if(source)useReleaseArtworkSourceFallback(source);
  image.closest(".release-art").remove();
},true);
// Future same-origin or CORS-enabled official boxes automatically get a
// bounded color sample. Keep the neutral fallback for unavailable/tainted art.
const productBoxSwatches=new Map();
Bt.addEventListener("load",event=>{
  const image=event.target;
  if(!image.matches?.(".magic-screen .precon-release .release-art img"))return;
  const card=image.closest(".precon-release");
  if(getComputedStyle(card).getPropertyValue("--precon-swatch").trim())return;
  const source=image.currentSrc;
  const apply=swatch=>{if(card.isConnected&&image.currentSrc===source&&swatch)card.style.setProperty("--precon-swatch",swatch)};
  if(productBoxSwatches.has(source)){apply(productBoxSwatches.get(source));return;}
  const sample=()=>{
    if(!card.isConnected||image.currentSrc!==source)return;
    let swatch=null;
    try{
      const canvas=document.createElement("canvas");
      canvas.width=canvas.height=18;
      const context=canvas.getContext("2d",{willReadFrequently:true});
      context.drawImage(image,0,0,18,18);
      const pixels=context.getImageData(0,0,18,18).data,bins=new Map();
      for(let offset=0;offset<pixels.length;offset+=4){
        const [r,g,b,a]=pixels.slice(offset,offset+4);
        const hi=Math.max(r,g,b),lo=Math.min(r,g,b);
        if(a<200||hi<46||lo>192||hi-lo<24)continue;
        const key=[r,g,b].map(v=>Math.floor(v/56)).join("-");
        const bin=bins.get(key)||[0,0,0,0];bin[0]++;bin[1]+=r;bin[2]+=g;bin[3]+=b;bins.set(key,bin);
      }
      const [count,r,g,b]=[...bins.values()].sort((a,b)=>b[0]-a[0])[0]||[];
      if(count>3)swatch="rgb("+[r,g,b].map(v=>Math.round(v/count*.72)).join(" ")+")";
    }catch{}
    if(productBoxSwatches.size>=24)productBoxSwatches.delete(productBoxSwatches.keys().next().value);
    productBoxSwatches.set(source,swatch);
    apply(swatch);
  };
  if(window.requestIdleCallback)window.requestIdleCallback(sample,{timeout:750});
  else setTimeout(sample,200);
},true);
function releaseLink(item,tab,title){
  return '<h3><a href="#/new/'+tab+'?release='+encodeURIComponent(item.id)+'">'+o(title)+'</a></h3>';
}
function releaseDatePassed(date){
  if(!date)return false;
  if(/^\d{4}-\d{2}-\d{2}$/.test(date)){
    var now=new Date();
    var today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
    return date<=today;
  }
  return new Date(date).getTime()<=Date.now();
}
function secretLairExactTime(value){
  if(typeof value!=="string"||!Number.isFinite(releaseDay(value))||
     !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value))return NaN;
  return Date.parse(value);
}
function secretLairSchedule(item){
  if(!item?.id||!item.source||/^(?:cancell?ed(?:_sale)?|postponed|ended|sale_ended|sold_out)$/.test(item.status||""))return null;
  const start=item.start;
  if(!start&&/^(?:announced|upcoming_sale)$/.test(item.status||""))return {pending:true};
  if(typeof start!=="string"||!Number.isFinite(releaseDay(start)))return null;
  // A verified calendar date is not a sale time. Don't import an earlier drop’s time or default to midnight.
  if(/^\d{4}-\d{2}-\d{2}$/.test(start))return {day:start};
  const at=secretLairExactTime(start);
  return Number.isFinite(at)?{at}:null;
}
function secretLairReminderAt(item){
  return secretLairSchedule(item)?.at??NaN;
}
const secretLairStoreDate=new Intl.DateTimeFormat("en-US",{
  timeZone:"America/Los_Angeles",year:"numeric",month:"numeric",day:"numeric"
});
function secretLairStoreDay(now){
  const fields=Object.fromEntries(secretLairStoreDate.formatToParts(now).map(part=>[part.type,part.value]));
  return Date.UTC(+fields.year,+fields.month-1,+fields.day);
}
function secretLairCanRemind(item,now=Date.now()){
  const schedule=secretLairSchedule(item);
  if(!schedule)return false;
  if(schedule.pending)return true;
  if(!schedule.day)return schedule.at>now;
  return releaseDay(schedule.day)>=secretLairStoreDay(now);
}
function secretLairEndPassed(value,now){
  if(/^\d{4}-\d{2}-\d{2}$/.test(value||""))return releaseDay(value)<secretLairStoreDay(now);
  return secretLairExactTime(value)<=now;
}
function secretLairReleaseStatus(item,now=Date.now()){
  const schedule=secretLairSchedule(item);
  if(/^(?:cancell?ed(?:_sale)?)$/.test(item.status||""))return "Drop cancelled";
  if(item.status==="postponed")return "Drop postponed";
  if(item.status==="sold_out")return "Sold out";
  if(/^(?:ended|sale_ended)$/.test(item.status||"")||secretLairEndPassed(item.end,now))return "Sale ended";
  const linked=publicHttpsUrl(item.url||item.source);
  if(schedule?.pending)return linked?"See the official page for sale details":"Sale schedule unavailable";
  if(secretLairCanRemind(item,now))return schedule.day?"Sale time not listed":"Upcoming";
  return linked?"Check the official page for availability":"Availability unknown";
}
function releaseReminderStatus(checked,isLair=false,pending=false){
  return checked?"Reminder set":"Remind me";
}
function releaseReminder(item,date,isLair=false){
  if(isLair?!secretLairCanRemind(item):!date||!Number.isFinite(Date.parse(date))||releaseDatePassed(date))return "";
  const checked=!!h.feed.alerts[item.id];
  const pending=isLair&&!Number.isFinite(secretLairReminderAt(item));
  const title=item.deck||item.title||item.n||"this release";
  return '<label class="release-reminder"><input type="checkbox" data-alert="'+o(item.id)+'" data-alert-title="'+o(title)+
    '" aria-label="'+o(magicReminderLabel(title))+'"'+(isLair?' data-alert-kind="sl"':"")+
    (pending?' data-alert-pending':"")+(checked?" checked":"")+'><span class="magic-bell-face">'+notificationBell+
    '<small>'+releaseReminderStatus(checked,isLair,pending)+'</small></span>'+
    (isLair?'<span class="vh">'+(pending?"In-app inbox once the time is confirmed.":"In-app notification only.")+'</span>':"")+'</label>';
}
function magicReminderLabel(title){
  return "Remind me at release: "+title;
}
function updateMagicReminderLabels(id){
  for(const input of Bt.querySelectorAll(".magic-screen input[data-alert]")){
    if(input.dataset.alert!==id)continue;
    input.checked=!!h.feed.alerts[id];
    input.setAttribute("aria-label",magicReminderLabel(input.dataset.alertTitle));
    input.closest(".release-reminder").querySelector("small").textContent=releaseReminderStatus(
      input.checked,input.dataset.alertKind==="sl",input.hasAttribute("data-alert-pending"));
  }
}
const releaseCalendarClock='<svg class="magic-calendar-clock" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v4m8-4v4M4 10h15m.5.5V6A1.5 1.5 0 0 0 18 4.5H6A2 2 0 0 0 4 6.5v12A1.5 1.5 0 0 0 5.5 20H11"/><circle cx="17.5" cy="17.5" r="4.5"/><path d="M17.5 15v2.5l1.5 1"/></svg>';
function magicReminderManager(){
  return '<details class="magic-reminder-manager"'+(M.q["notification-test"]==="opened"?" open":"")+'><summary aria-label="Release reminders">'+releaseCalendarClock+'</summary>'+
    '<div class="magic-reminder-panel"><h2>Release reminders</h2>'+
    '<label class="magic-reminder-setting"><span><b>In-app reminders</b><small>Saved in this browser. Pausing keeps your reminders.</small></span>'+
    '<span class="magic-switch"><input type="checkbox" role="switch" aria-label="Magic release reminders" data-release-reminders-setting'+
      (h.feed.releaseRemindersPaused!==true?' checked':'')+'><span aria-hidden="true"></span></span></label>'+
    '<div data-magic-saved>'+magicSavedReminders()+'</div>'+phoneNotificationTest()+'</div></details>';
}
function refreshMagicReminderList(){
  const target=Bt.querySelector("[data-magic-saved]");
  if(!target)return;
  const markup=magicSavedReminders();
  if(target.magicReminderMarkup!==markup){
    target.innerHTML=markup;
    target.magicReminderMarkup=markup;
  }
}
function magicSavedReminders(){
  const saved=h.feed.alerts||{};
  if(!G||G.error)return '<p class="magic-empty">'+(G?.error?"Release reminders couldn’t load.":"Loading saved reminders…")+'</p>';
  const entries=[["previews",G.previews],["precons",G.precons],["sl",G.sl]].flatMap(([tab,items])=>
    items.filter(item=>saved[item.id]&&(tab==="sl"?secretLairCanRemind(item):Number.isFinite(releaseDay(item.released))&&!releaseDatePassed(item.released)))
    .map(item=>({tab,item,date:tab==="sl"?item.start:item.released,title:item.deck||item.title||item.card?.n||"Release"})));
  if(!entries.length)return '<p class="magic-empty">No upcoming reminders saved. Tap a release bell to add one.</p>';
  const dated=entries.filter(row=>Number.isFinite(releaseDay(row.date))).sort((a,b)=>
    releaseDay(a.date)-releaseDay(b.date)||((secretLairExactTime(a.date)||Infinity)-(secretLairExactTime(b.date)||Infinity))||
    a.title.localeCompare(b.title)||a.item.id.localeCompare(b.item.id));
  const undated=entries.filter(row=>!Number.isFinite(releaseDay(row.date))).sort((a,b)=>a.title.localeCompare(b.title));
  const group=(heading,rows)=>rows.length?'<h4>'+heading+'</h4><ul>'+rows.map(({tab,item,date,title})=>
    '<li><a href="#/new/'+tab+'?release='+encodeURIComponent(item.id)+'"><b>'+o(title)+'</b><small>'+
      (date?'<time datetime="'+o(date)+'">'+o(mo(date))+'</time>':"Date to be announced")+
      '</small>'+m.next+'</a><button type="button" class="magic-reminder-remove" data-a="magic-reminder-remove" data-v="'+o(item.id)+
      '" aria-label="Remove reminder for '+o(title)+'">'+m.x+'</button></li>').join("")+'</ul>':"";
  return '<h3>Saved reminders <span>'+entries.length+'</span></h3>'+group("Scheduled",dated)+group("Date to be announced",undated);
}
I["magic-reminder-remove"]=function({v},button){
  const manager=button.closest(".magic-reminder-manager");
  if(!manager?.open||!h.feed.alerts[v])return;
  const before=[...manager.querySelectorAll(".magic-reminder-remove")];
  const index=before.indexOf(button);
  if(index<0||!setMagicReleaseReminder(v,false,G?.sl?.some(item=>item.id===v)))return;
  const after=manager.querySelectorAll(".magic-reminder-remove");
  (after[index]||after[index-1]||manager.querySelector("summary"))?.focus({preventScroll:true});
};
function refreshMagicCountdowns(){
  if(M.base!=="new"||document.hidden)return;
  for(const element of Bt.querySelectorAll("[data-magic-countdown],[data-magic-lair-countdown]")){
    const dropId=element.dataset.magicLairCountdown;
    const next=dropId?magicSecretLairCountdown(secretLairSchedule(G?.sl?.find(item=>item.id===dropId))):
      magicReleaseCountdown(element.dataset.magicCountdown);
    if(next!==element.textContent)element.textContent=next;
    element.hidden=!next;
  }
}
function magicReleaseCountdown(day,now=todayReleaseDay()){
  const remaining=(releaseDay(day)-now)/releaseDayMs;
  return remaining>0?(remaining===1?"Tomorrow":remaining+" days away"):remaining===0?"Release day":"";
}
function magicFeaturedRelease(){
  const next=visiblePrecons().find(item=>releaseDay(item.released)>todayReleaseDay()&&(productArtworkRecord(item)||expansionArtworkFor(item)));
  if(!next)return "";
  const expansion=expansionArtworkFor(next);
  const title=next.deck||next.title;
  const banner=expansion?'<figure class="magic-expansion-hero"><img src="'+o(expansion.path)+'" alt="'+o(expansion.alt)+
    '" width="'+(expansion.width||960)+'" height="'+(expansion.height||540)+'" loading="eager" decoding="async" fetchpriority="high"><figcaption>'+
    (expansion.credit?o(expansion.credit)+' · ':"")+releaseSource(expansion.source,"Official set artwork")+'</figcaption></figure>':"";
  return '<article class="magic-feature'+(expansion?" has-expansion-art":"")+'">'+banner+
    '<div class="magic-feature-art">'+releaseArt(next,0,!expansion)+'</div>'+
    '<div class="magic-feature-copy"><p class="magic-kicker">'+(expansion?"Upcoming expansion":"Upcoming Commander release")+'</p>'+
    (expansion?'<h3>'+o(next.set.name.replace(/ Commander$/,""))+'</h3>'+
      '<a class="magic-feature-product" href="#/new/precons?release='+encodeURIComponent(next.id)+'">'+o(title)+' '+m.next+'</a>':
      releaseLink(next,"precons",title))+
    '<p class="magic-feature-date"><time datetime="'+o(next.released)+'">'+o(Ot(next.released))+
    '</time><span data-magic-countdown="'+o(next.released)+'">'+o(magicReleaseCountdown(next.released))+'</span></p>'+
    releaseReminder(next,next.released)+(expansion?"":releaseSource(next.source,"Official announcement"))+'</div></article>';
}
function magicPreconIdentity(colors){
  if(!colors)return "";
  const definitions={White:"W",Blue:"U",Black:"B",Red:"R",Green:"G"};
  const names=String(colors).split(/[-,\/]+/).map(color=>color.trim());
  if(names.some(name=>!Object.hasOwn(definitions,name)))return '<span class="magic-identity">'+o(colors)+'</span>';
  const label="Color identity: "+names.join(", ");
  return '<span class="magic-identity" role="img" aria-label="'+o(label)+'">'+
    names.map(name=>'<svg class="magic-color-pip" aria-hidden="true" viewBox="0 0 100 100">'+
      '<use href="#mana-pip-'+definitions[name]+'"></use></svg>').join("")+'</span>';
}
function magicReleaseDate(date,label){
  if(!Number.isFinite(releaseDay(date)))return "";
  return '<span class="magic-meta-date">'+(label?'<span>'+o(label)+'</span> ':"")+'<time datetime="'+o(date)+'">'+o(mo(date))+'</time></span>';
}
function magicSecretLairCountdown(schedule,now=Date.now()){
  if(!schedule||schedule.pending)return "";
  if(schedule.day){
    const fields=Object.fromEntries(secretLairStoreDate.formatToParts(now).map(part=>[part.type,part.value]));
    const days=(releaseDay(schedule.day)-Date.UTC(+fields.year,+fields.month-1,+fields.day))/releaseDayMs;
    return days>0?(days===1?"Tomorrow":days+" days away"):"";
  }
  const ms=schedule.at-now;
  if(!(ms>0))return "";
  const hr=Math.ceil(ms/3600000);
  return hr>=24?Math.ceil(ms/releaseDayMs)+" days away":hr===1?"Within an hour":"About "+hr+" hours";
}
function magicGroupBy(items,keyOf){
  const groups=new Map();
  for(const item of items){
    const key=keyOf(item);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(item);
  }
  return groups;
}
const magicPreviewExactCards=new Map();
function magicPreviewPresentationGroups(cards){
  const releaseMetadata=new Map((G?.previews||[]).map(entry=>[entry.id,entry.set]));
  // Combine related products only when the existing release catalog declares
  // the same parent and release date. Never infer a date or movement between sets.
  const groups=new Map();
  for(const card of cards){
    const set=releaseMetadata.get(card.feedId);
    const code=set?.parent_set_code||set?.code||card.set;
    const day=Number.isFinite(releaseDay(card.released))?card.released:"";
    const key=String(code||card.setName).toLowerCase()+"|"+day;
    if(!groups.has(key))groups.set(key,{id:key,title:card.setName||card.set,rows:[],release:day});
    const group=groups.get(key);
    if(set?.code===code&&card.setName)group.title=card.setName;
    else if(!group.rows.length&&set?.parent_set_code)group.title=String(group.title).replace(/ Commander$/,"");
    group.rows.push(card);
  }
  const byReveal=(a,b)=>String(b.pv?.previewed_at||"").localeCompare(String(a.pv?.previewed_at||""))||
    a.n.localeCompare(b.n)||String(a.sid||a.s).localeCompare(String(b.sid||b.s));
  return [...groups.values()].sort(releaseTimeline(group=>group.release)).map(group=>{
    group.rows.sort(byReveal);
    return group;
  });
}
function magicPreviewGroups(cards){
  magicPreviewExactCards.clear();
  const list=h.prefs.magicPreviewLayout==="list";
  const toggle='<div class="directory-layout" role="group" aria-label="Preview card layout">'+
    ["list","grid"].map(layout=>'<button type="button" data-a="magic-preview-layout" data-v="'+layout+
      '" aria-pressed="'+(layout===(list?"list":"grid"))+'" aria-label="Preview '+layout+' view">'+directoryIcon(layout)+'</button>').join("")+'</div>';
  const heading='<div class="magic-preview-heading"><h2 class="vh2 magic-section-title">Recently revealed <span class="n">'+cards.length+'</span></h2>'+toggle+'</div>';
  if(!cards.length)return heading+'<p class="empty">No recent card reveals. Check Commander Precons or Secret Lair for upcoming products.</p>';
  const decks=directoryFitDecks(discoveryDecks());
  let index=0;
  return heading+magicPreviewPresentationGroups(cards).map(({title,rows,release})=>
    '<section class="magic-group magic-preview-group"><div class="magic-preview-group-heading"><h3>'+o(title)+'</h3>'+
    magicReleaseDate(release,"Release")+'</div><ul class="directory-results magic-preview-results '+(list?"directory-list":"directory-grid")+'" data-release-group="previews">'+
    rows.map(card=>directoryCard(card,list,De(card,decks),index++,null,false,{magicPreview:true})).join("")+'</ul></section>').join("");
}
I["magic-preview-layout"]=function({v}){
  if(M.base!=="new"||!["list","grid"].includes(v))return;
  h.prefs.magicPreviewLayout=v;
  P();
  const screen=Bt.querySelector(".magic-screen");
  const old=screen?.querySelector(".magic-preview-heading");
  const position=old?.getBoundingClientRect().top;
  refreshMagicFeed();
  const next=screen?.querySelector(".magic-preview-heading");
  if(next&&Number.isFinite(position))ve(re()+next.getBoundingClientRect().top-position);
  next?.querySelector('[data-v="'+v+'"]')?.focus({preventScroll:true});
};
function magicProductGroups(items,keyOf,render){
  return [...magicGroupBy(items,keyOf)].map(([name,rows])=>'<section class="magic-product-group"><h2 class="vh2">'+
    o(name)+'</h2><div class="magic-product-grid">'+rows.map(render).join("")+'</div></section>').join("");
}
function releaseSource(value,label){
  const url=publicHttpsUrl(value);
  return url?'<a class="link release-source" href="'+o(url)+'" target="_blank" rel="noopener noreferrer">'+o(label)+' ↗</a>':"";
}
function releaseDetails(item,label,body,openOnLink=true){
  return '<details class="release-details"'+(openOnLink&&M.q.release===item.id?" open":"")+'><summary>'+o(label)+'</summary><div>'+body+'</div></details>';
}
function releaseMoney(amount){
  return typeof amount==="number"?"$"+amount.toFixed(2):"";
}
function releaseCard(item,index,tab,title,group,meta,status,body){
  var art=releaseArt(item,index);
  const promotion=tab==="sl"?dropPromotionFor(item):null;
  const credit=promotion?'<div class="release-drop-attribution">'+(promotion.credit?o(promotion.credit)+" · ":"")+
    releaseSource(promotion.source,promotion.label||"Official drop artwork")+'</div>':"";
  const individualPrecon=tab==="precons"&&!!item.deck;
  return '<article class="fitem box release-card'+(individualPrecon?" precon-release":tab==="sl"?" lair-release":"")+'" data-release-id="'+o(item.id)+'" tabindex="-1">'+
    '<div class="release-top'+(art?" has-art":"")+'">'+art+credit+'<div class="release-heading">'+
    '<p class="release-group">'+o(group||"")+'</p>'+releaseLink(item,tab,title)+
    (meta?'<div class="release-meta magic-product-meta">'+meta+'</div>':"")+
    '<p class="release-status">'+o(status)+'</p></div></div>'+body+'</article>';
}
function nu(){
   return magicProductGroups(visiblePrecons(),item=>item.set.name,function(item){
    var index=G.precons.indexOf(item);
    var confirmed=item.status==="list_confirmed"&&Array.isArray(item.list);
    var count=confirmed?item.list.reduce((sum,row)=>sum+row[0],0):0;
    var title=item.deck||item.title;
    var details=(item.commanders?.length?'<p><strong>Commanders</strong> '+o(item.commanders.join(" · "))+'</p>':"")+
      (item.colors?'<p><strong>Color identity</strong> '+o(item.colors)+'</p>':"")+
      (item.msrp?.premium_edition?'<p><strong>Premium edition</strong> '+releaseMoney(item.msrp.premium_edition)+'</p>':"")+
      (confirmed?'<div class="prow"><button class="btn sm pri" data-precon-f="'+index+'" data-go="import">'+m.imp+'Import as new deck</button>'+
        '<button class="btn sm" data-precon-f="'+index+'" data-go="analyze">'+m.chart+'Analyze</button>'+
        '<button class="btn sm" data-precon-f="'+index+'" data-go="upgrades">'+m.swap+'Find upgrades</button></div>':"")+
      releaseSource(item.list_src||item.source,confirmed?"Official decklist":"Official announcement");
    var countdown=magicReleaseCountdown(item.released);
    var price=releaseMoney(item.msrp?.standard);
    var meta=magicReleaseDate(item.released,"")+(countdown?'<span class="magic-countdown" data-magic-countdown="'+
      o(item.released)+'">'+o(countdown)+'</span>':"")+magicPreconIdentity(item.colors)+
      (price?'<span>'+o(price)+' MSRP</span>':"");
    const actions=releaseDetails(item,confirmed?count+"-card decklist":"Details",details||'<p>Details are pending.</p>',!item.deck)+releaseReminder(item,item.released);
    return releaseCard(item,index,"precons",title,item.set.name,meta,confirmed?"Decklist available":item.status==="list_pending"?"Decklist pending":"Announced",
      item.deck?'<div class="precon-actions">'+actions+'</div>':actions);
   });
}
function secretLairBrowseGroups(drops,now=Date.now()){
  const scheduled=[],announced=[],recent=[],other=[];
  for(const item of drops){
    const schedule=secretLairSchedule(item);
    if(schedule?.pending){announced.push(item);continue}
    if(secretLairCanRemind(item,now)){scheduled.push(item);continue}
    const day=releaseDay(item.start);
    if(Number.isFinite(day)&&day<=secretLairStoreDay(now))recent.push(item);
    else other.push(item);
  }
  scheduled.sort((a,b)=>releaseDay(a.start)-releaseDay(b.start)||
    (secretLairReminderAt(a)||Infinity)-(secretLairReminderAt(b)||Infinity)||a.title.localeCompare(b.title));
  announced.sort((a,b)=>a.title.localeCompare(b.title));
  recent.sort(releaseTimeline(item=>item.start));
  other.sort((a,b)=>a.title.localeCompare(b.title));
  return [["Scheduled drops",scheduled],["Drop announcements",announced],["Recent drops",recent],["Other drops",other]]
    .filter(([,items])=>items.length);
}
function secretLairBrowseDate(item,now=Date.now()){
  const schedule=secretLairSchedule(item);
  if(schedule?.at)return magicReleaseDate(item.start,schedule.at>now?"Starts":"Started");
  const dateOnly=/^\d{4}-\d{2}-\d{2}$/.test(item.start||"");
  if(dateOnly||Number.isFinite(secretLairExactTime(item.start)))return magicReleaseDate(item.start,"Sale date");
  return "";
}
function secretLairOfficialLink(item){
  const source=publicHttpsUrl(item.url||item.source);
  const promo=publicHttpsUrl(dropPromotionFor(item)?.source);
  // An exact product/teaser link already next to the art is a better destination
  // than another link to the same drop or its general store collection.
  if(promo&&promo===source)return "";
  if(source&&promo&&Object.hasOwn(curatedDropArtwork,item.id)){
    const dropPage=new URL(source), artPage=new URL(promo);
    if(dropPage.hostname==="secretlair.wizards.com"&&artPage.hostname===dropPage.hostname&&
      /^\/us\/product\//.test(artPage.pathname)&&!/^\/us\/product\//.test(dropPage.pathname))return "";
  }
  return releaseSource(source,"Official drop page");
}
function au(){
  const matches=Qr();
  const groups=secretLairBrowseGroups(visibleSecretDrops());
  function render(item,index){
    var list=item.cards?.length?item.cards:item.listedCards||[], match=matches.find(row=>row.sl===item);
    var status=secretLairReleaseStatus(item);
    var reminder=releaseReminder(item,item.start,true);
    var title=item.title.replace(/^Secret Lair x /,"");
    var prices=(item.price||[]).map(edition=>releaseMoney(edition.usd)).filter(Boolean);
    const schedule=secretLairSchedule(item);
    const countdown=magicSecretLairCountdown(schedule);
    var meta=secretLairBrowseDate(item)+
      (countdown?'<span class="magic-countdown" data-magic-lair-countdown="'+o(item.id)+'">'+o(countdown)+'</span>':"")+
      (prices[0]?'<span>'+o((prices.length>1?"From ":"")+prices[0])+'</span>':"");
    const endDay=/^\d{4}-\d{2}-\d{2}$/.test(item.end||"")&&Number.isFinite(releaseDay(item.end));
    const timedEnd=Number.isFinite(secretLairExactTime(item.end));
    var details=(item.price||[]).map(edition=>'<p><strong>'+o(edition.edition)+'</strong> '+releaseMoney(edition.usd)+'</p>').join("")+
      (endDay||timedEnd?'<p>'+magicReleaseDate(item.end,endDay?"End date":"Sale ends")+'</p>':"")+
      (item.packSummary?'<p>'+o(item.packSummary)+'</p>':"")+
      (item.saleNote?'<p>'+o(item.saleNote)+'</p>':"")+
      (/^https:\/\/(?:www\.)?magic\.wizards\.com\/en\/news\//.test(item.updateSource||"")?releaseSource(item.updateSource,"Official sale update"):"")+
      (list.length?'<ul class="release-cardlist">'+list.map(card=>'<li>'+o(card.listed||card.n)+(card.new?'<small>New to Magic</small>':"")+'</li>').join("")+'</ul>':"")+
      (match?'<p class="match">'+m.spark+"New printing of "+o(match.card.n)+' in your deck. <a class="link" href="#/list/'+o(match.deck.id)+"/c/"+o(match.card.s)+'?print=1">See printings</a></p>':"");
    return releaseCard(item,index,"sl",title,item.superdrop,meta,status,
      releaseDetails(item,item.packSummary?"Pack and sale details":list.length?list.length+" cards · Details":"Details",details)+
       (reminder||"")+secretLairOfficialLink(item));
  }
  let index=0;
  return groups.map(([label,items])=>'<section class="magic-lair-state"><h2 class="vh2">'+o(label)+'</h2>'+
    [...magicGroupBy(items,item=>item.superdrop||"")].map(([series,rows])=>'<div class="magic-lair-series">'+
      (series?'<h3>'+o(series)+'</h3>':"")+
      '<div class="magic-product-grid">'+rows.map(item=>render(item,index++)).join("")+'</div></div>').join("")+'</section>').join("");
}
function animateSectionTitle(){
  if(M.base==="decks"){
    revealLibraryTitle(Bt.querySelector("#deck-library-title"));
    revealText(Bt.querySelector(".deck-library-count"),{rise:true});
    return;
  }
  const title=Bt.querySelector(".cards-page .cards-masthead h1, .tools-hub .tools-hero h1, .bar:has(+ .tool-workspace) .bar-title");
  revealText(title,{rise:true});
}
function focusReleaseCard(id){
  if(!id)return;
  const card=Array.from(document.querySelectorAll("[data-release-id]")).find(tile=>tile.dataset.releaseId===id);
  if(card)requestAnimationFrame(()=>{
    if(!card.isConnected||M.base!=="new"||M.q.release!==id)return;
    card.focus({preventScroll:true});
    card.scrollIntoView({block:"start"});
  });
}
Me.new=function(){
   warmMagicThumbnails();
   refreshMagicReminderList();
   if(!G||G.error)return;
  getMagicSearchIndex();
  focusReleaseCard(M.q.release);
};
function mo(e){var t=new Date(e);return isNaN(t)?e:/T/.test(e)?Oe(t.getTime()).replace(/ /g,"\xA0"):Ot(e)}function ru(e){var t=(e.commanders||[]).slice(0,1),n=["Commander"];t.forEach(function(r){n.push("1 "+r)}),n.push("","Deck");var a=e.list.slice();return t.forEach(function(r){var s=a.findIndex(function(i){return i[1]===r});s>-1&&(a[s]=[a[s][0]-1,r],a[s][0]||a.splice(s,1))}),a.forEach(function(r){n.push(r[0]+" "+r[1])}),n.join(`
`)}function su(e,t){if(!G||G.error||e.id!=="gandalf")return[];var n=[];return G.fitsG.forEach(function(a){if(!(!a.verified||a.status!=="released"||a.legal!=="legal"||!a.cut)){var r=Se[nt(a.n)],s=nt(a.cut.name),i=ee(s);if(!(!r||!i||!(e.cards[s]>0)||e.cards[r.s])){var l=Object.assign({},e.cards);l[s]-=1,l[s]<=0&&delete l[s],l[r.s]=1;var c=$e(l,e);!c||!c.valid||n.push({out:i,inC:r,d:c.score-t.base.score,after:c,sec:"plan",lowers:c.bracket<t.base.bracket,alts:[],fw:so({s:r.s,n:a.n},{why:a.why,deck:e}),ft:a.cut.why,checked:G.verified_at,strength:a.strength,mscore:a.score,feed:1})}}}),n.sort(function(a,r){return r.mscore-a.mscore||r.d-a.d}),n}function ts(){if(M.base==="cards")Et.refresh?.(0)}
I.cxv=function(e){
  if(!Object.hasOwn(La,e.v))return;
  const input=document.getElementById("cq");
  if(input){input.value="";Et.q=""}
  h.prefs.cxFilters={};
  directorySyncFilterButton();
  warmDirectoryThumbnails(e.v,true);
  h.prefs.cxView=e.v;
  Et.lim=12;
  P();
  ts();
},I.cxfits=function(){h.prefs.cxFits=!h.prefs.cxFits,Et.lim=12,P(),ts()},I.cxmore=function(){Et.lim=(Et.lim||12)+24,ts()},I.fittest=function(e){var t=q.c;!t||!vt(e.d)||(K(),fa(e.o,t.n,(De(t).filter(function(n){return n.deck.id===e.d})[0]||{}).why||"","cards"))};var R={cards:[],q:"",ans:null,mode:"ask",open:{},busy:0},Q=null,Tt={},ho={};"a an the of to in on at is are be it its this that and or if i my me you your do does can could would will what when how who which with as by for from than then there their they them was were has have had any all not no into onto up out about after before while so just get gets got".split(" ").forEach(function(e){ho[e]=1});function iu(e){return e.length>4&&/ies$/.test(e)?e.slice(0,-3)+"y":e.length>4&&/ing$/.test(e)?e.slice(0,-3):e.length>3&&/ed$/.test(e)||e.length>3&&/es$/.test(e)&&!/ses$/.test(e)?e.slice(0,-2):e.length>3&&/s$/.test(e)&&!/ss$/.test(e)?e.slice(0,-1):e}function ns(e){return String(e).toLowerCase().replace(/[’']/g,"").replace(/\+1\/\+1/g," plusonecounter ").replace(/[^a-z0-9]+/g," ").split(" ").filter(function(t){return t&&!ho[t]}).map(iu)}
const loadRulesSnapshot=(()=>{
  function matchesRulesStatus(snapshot,status){
    return status?.sha256===snapshot.sha256&&status.effective===snapshot.effective&&Number.isFinite(Date.parse(status.checkedAt));
  }
  const rulesSnapshotRoot="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/rules-data/";
  const savedRulesCache="ec5-verified-rules-v1";
  function validRulesSnapshot(snapshot){
    return Number.isFinite(Date.parse(snapshot?.date||snapshot?.effective))&&
      /^https:\/\/media\.wizards\.com\//.test(snapshot.source)&&
      /^[a-f0-9]{64}$/.test(snapshot.sha256)&&Array.isArray(snapshot.rules)&&snapshot.rules.length>=3000&&
      snapshot.rules.every(rule=>Array.isArray(rule)&&typeof rule[0]==="string"&&typeof rule[1]==="string")&&
      snapshot.kw&&typeof snapshot.kw==="object"&&!Array.isArray(snapshot.kw)&&
      Object.values(snapshot.kw).every(value=>typeof value==="string")&&
      snapshot.sections&&typeof snapshot.sections==="object"&&!Array.isArray(snapshot.sections)&&
      Array.isArray(snapshot.glossary)&&snapshot.glossary.every(row=>Array.isArray(row)&&
        typeof row[0]==="string"&&typeof row[1]==="string");
  }
  async function storedRulesSnapshot(){
    try{
      const cache=await caches.open(savedRulesCache);
      const entry=await cache.match(rulesSnapshotRoot+"rules.json");
      return await entry?.json();
    }catch{return null}
  }
  return async function loadRulesSnapshot(previous){
    const bundled=previous||await fetchCurrentJson("rules5.json?v=1").catch(()=>null);
    const stored=await storedRulesSnapshot();
    const offline=[bundled,stored].filter(validRulesSnapshot).sort((a,b)=>
      Date.parse(b.date||b.effective)-Date.parse(a.date||a.effective))[0];
    try{
      const statusRequest=fetchCurrentJson(rulesSnapshotRoot+"status.json",AbortSignal.timeout(1500)).catch(()=>null);
      let status;
      if(offline){
        status=await statusRequest;
        if(matchesRulesStatus(offline,status))return {...offline,cached:false,checkedAt:status.checkedAt};
      }
      const snapshot=await fetchCurrentJson(rulesSnapshotRoot+"rules.json",AbortSignal.timeout(10000));
      if(!validRulesSnapshot(snapshot)||offline&&Date.parse(snapshot.date)<Date.parse(offline.date||offline.effective)){
        const error=new Error("Invalid rules refresh");
        error.name="RulesSnapshotError";
        throw error;
      }
      status??=await statusRequest;
      if(matchesRulesStatus(snapshot,status)){
        snapshot.checkedAt=status.checkedAt;
      }
      try{
        const cache=await caches.open(savedRulesCache);
        await cache.put(rulesSnapshotRoot+"rules.json",new Response(JSON.stringify(snapshot)));
      }catch{}
      return snapshot;
    }catch(error){
      if(!offline)throw new Error("Official rules snapshot unavailable",{cause:error});
      return {...offline,cached:true};
    }
  };
})();
function indexRules(snapshot){
  if(Q?.R.sha256===snapshot.sha256&&Q.R.date===snapshot.date)return {...Q,R:snapshot};
  const docs=snapshot.rules.map(([n,t])=>({n,t,tk:ns(t.split(/\nExample:/)[0])}));
  const by=Object.create(null),df=Object.create(null);
  let tokens=0;
  for(const doc of docs){
    by[doc.n]=doc;
    tokens+=doc.tk.length;
    for(const token of new Set(doc.tk))df[token]=(df[token]||0)+1;
  }
  return {R:snapshot,docs,by,df,N:docs.length,avg:tokens/docs.length};
}
const loadRulesIndex=(()=>{
  const refreshInterval=15*60*1000, offlineRetryInterval=60*1000;
  let pending, refreshAfter=0;
  return function(){
    if(pending)return pending;
    if(Q&&Date.now()<refreshAfter)return Promise.resolve(Q);
    pending=loadRulesSnapshot(Q?.R).then(snapshot=>{
      Q=indexRules(snapshot);
      refreshAfter=Date.now()+(snapshot.cached?offlineRetryInterval:refreshInterval);
      return Q;
    }).finally(()=>{pending=null});
    pending.catch(()=>{});
    return pending;
  };
})();
function vo(e){var t=Q.df[e]||0;return Math.log(1+(Q.N-t+.5)/(t+.5))}function ou(e,t){var n={},a=0,r=1.2,s=.75,i=t.length;return t.forEach(function(l){n[l]=(n[l]||0)+1}),e.forEach(function(l){n[l]&&(a+=vo(l)*n[l]*(r+1)/(n[l]+r*(1-s+s*i/Q.avg)))}),a}var lu=[
  [/\bmana abilit(?:y|ies)\b/,["605.1a","605.3b","605.1b","605.4a"]],
  [/\breplacement effects?\b.*\b(?:choos\w*|appl\w*|order|first)\b|\b(?:choos\w*|order)\b.*\breplacement effects?\b/,["616.1","616.1e","616.1f"]],
  [/\b(?:zero|0|no) toughness\b|\btoughness (?:is |of )?(?:zero|0)\b/,["704.5f","704.3","117.5"]],
  [/\bpriority\b.*\b(?:resolves?|resolution)\b|\b(?:resolves?|resolution)\b.*\bpriority\b/,["117.3b","117.5"]],
  [/\bdependenc(?:y|ies)\b.*\b(?:layers?|continuous effects?)\b|\blayers?\b.*\bdependenc(?:y|ies)\b/,["613.8","613.8a","613.8b"]],
[/deathtouch.*trample|trample.*deathtouch/,["702.2c","702.19b"]],[/deathtouch.*first strike|first strike.*deathtouch/,["702.7b","510.4","702.2b"]],[/trample.*protection|protection.*trample/,["702.19b"]],[/indestructible.*(-x\/-x|0 toughness|toughness 0|toughness of 0|-\d+\/-\d+)|(0 toughness|toughness 0|-x\/-x|-\d+\/-\d+).*indestructible|indestructible.*(destroy|lethal)/,["702.12b","704.5f"]],[/hexproof.*shroud|shroud.*hexproof|hexproof vs|shroud vs|difference.*(hexproof|shroud)/,["702.11b","702.18a"]],[/commander tax|cast .*from the command zone|command zone.*cast|additional \{2\}/,["903.8"]],[/commander damage|21 (combat )?damage/,["903.10a","704.6c"]],[/commander.*(graveyard|exile|dies|die|died)|put .*commander.*(graveyard|exile|command zone)|command zone replacement/,["903.9a","903.9b"]],[/\bward\b/,["702.21a","702.21b"]],[/\bhexproof\b/,["702.11b"]],[/\bshroud\b/,["702.18a"]],[/\blayers?\b/,["613.1","613.1a","613.1b","613.1c","613.1d","613.1e","613.1f","613.1g"]],[/priority|pass(es|ed)?\b|the stack|on the stack|in response|respond/,["405.1","117.1","117.3d","117.4","405.5"]],[/mulligan/,["103.5","103.5c"]],[/command zone/,["903.9a","903.9b","903.6"]],[/colou?r identity/,["903.4"]],[/(order|stack).*(trigger)|trigger.*(order|same time|simultaneous)|at the same time|simultaneous/,["603.3b"]],[/legend rule|two legendary|same name/,["704.5j"]],[/\btoken/,["111.1","704.5d"]],[/\bdies\b|\bdie\b|\bdied\b/,["700.4"]],[/\bcop(y|ies)\b/,["707.10","707.2"]],[/summoning sick|haste/,["302.6"]],[/state.based/,["704.3"]],[/replacement|instead/,["614.1"]],[/mdfc|modal double|double.faced|back face/,["712.1"]],[/counter(ed|s)? (a |the |that |this )?spell|counterspell/,["701.6a"]],[/\+1\/\+1 counter|-1\/-1 counter/,["122.1"]],[/sacrific/,["701.21a"]],[/\btarget/,["608.2b","115.1"]],[/\bx\b/,["107.3"]],[/first turn|draw step.*first|skip.*draw/,["103.8c","103.8a"]],[/zone change|new object|leaves? the battlefield/,["400.7"]],[/partner/,["702.124a"]]];function rs(e){return e=String(e||"").split(/\nExample:/)[0].replace(/\s+/g," ").trim(),e.length<90&&/\bis a (static|triggered) ability\.?$/i.test(e)}function cu(e){var t=Q.by[e];return t?String(t.t).split(/\nExample:/)[0].replace(/\s+/g," ").trim():""}function du(e){var t=[],n=e.replace(/\b\d+\.\d+[a-z]{0,2}\b/gi,function(r){return t.push(r),"\0"+(t.length-1)+"\0"}),a=n.match(/[^.!?]+[.!?]+(?:\s+|$)/g)||[n];return a.map(function(r){return r.replace(/\u0000(\d+)\u0000/g,function(s,i){return t[+i]}).trim()})}function uu(e){var t=cu(e);if(!t)return"";if(t.length<=720)return t;var n=du(t),a="",r;for(r=0;r<n.length;r++){var s=(a?a+" ":"")+n[r];if(r>0&&s.length>720)break;a=s}return a||t}function fu(e){var t=[],n={};return lu.forEach(function(a){a[0].test(e)&&a[1].forEach(function(r){Q.by[r]&&!n[r]&&(n[r]=1,t.push(r))})}),t}document.addEventListener("visibilitychange",()=>{
  if(document.hidden||!["rules","ask","stack"].includes(M.base))return;
  loadRulesIndex().then(()=>{
    refreshStackOrderOptions();
  }).catch(()=>{});
});
function rulesCardEndpoint(card){
  const base="https://api.scryfall.com/cards/";
  if(card.sid)return base+encodeURIComponent(card.sid);
  if(card.set&&card.cn)return base+encodeURIComponent(card.set.toLowerCase())+"/"+encodeURIComponent(card.cn);
  return null;
}
async function fetchRulesOracle(card){
  const endpoint=rulesCardEndpoint(card);
  if(!endpoint)return {...card,oracleCached:true};
  try{
    const current=await Ee(endpoint,{signal:AbortSignal.timeout(12000)});
    if(card.oid&&current.oracle_id!==card.oid||card.sid&&current.id!==card.sid||
       !current.oracle_text&&!current.card_faces?.some(face=>face.oracle_text))throw new Error("Card identity or Oracle text unavailable");
    return {...card,ot:current.oracle_text??card.ot,tl:current.type_line||card.tl,faces:current.card_faces?.map(face=>({n:face.name,ot:face.oracle_text,tl:face.type_line}))};
  }catch{
    return {...card,oracleCached:true};
  }
}
const cardRulingsRefreshInterval=15*60*1000;
function go(card){
  const endpoint=rulesCardEndpoint(card);
  if(!endpoint)return Promise.reject(new Error("Card rulings unavailable"));
  const existing=Tt[card.s];
  if(existing?.endpoint===endpoint&&Date.now()<existing.expires)return existing.promise;
  const entry={endpoint,expires:Date.now()+cardRulingsRefreshInterval};
  entry.promise=Ee(endpoint+"/rulings",{signal:AbortSignal.timeout(12000)}).then(data=>{
    if(data.status===404||!Array.isArray(data.data))throw new Error("Card rulings unavailable");
    return data.data.map(ruling=>({d:ruling.published_at,src:ruling.source==="wotc"?"Wizards of the Coast":"Scryfall",t:ruling.comment}));
  }).catch(error=>{
    if(Tt[card.s]===entry)delete Tt[card.s];
    throw error;
  });
  Tt[card.s]=entry;
  return entry.promise;
}
function bo(e){e=String(e).split(/\nExample:/)[0].replace(/\s+/g," ").trim();var t=e.match(/^(.+?[.!?])(\s|$)/),n=t?t[1]:e;if(n.length<80||rs(n)){var a=e.match(/^(.+?[.!?]\s.+?[.!?])(\s|$)/);a&&(n=a[1])}return n.length>420?n.slice(0,417).replace(/\s+\S*$/,"")+"\u2026":n}function yo(e){return"CR "+e+" \xB7 Comprehensive Rules, effective "+Q.R.effective}function ko(e,t){var n=e.toLowerCase(),a=t.map(function(r){return r.ot||""}).join(`
`).toLowerCase();return/order|first|same time|simultaneous|apnap/.test(n)&&(t.length>1||/trigger/.test(n))?{q:"Does the same player control all of these abilities? If not, whose turn is it?",why:"Triggered abilities go on the stack in APNAP order, and each player orders only their own (CR 603.3b), so the answer changes with who controls what."}:/commander/.test(n)&&/cost|tax|cast/.test(n)?{q:"How many times has this commander already been cast from the command zone this game?",why:"Each earlier cast from the command zone adds {2} to the cost (CR 903.8)."}:/\bcounter\b/.test(n)&&!/spell|\+1|-1|ability/.test(n)?{q:"Do you mean countering a spell or ability, or counters placed on a permanent?",why:"\u201CCounter\u201D means different things in CR 701.6 (countering) and CR 122 (counters on objects)."}:/\bcop(y|ies)\b/.test(n)&&!/spell|token|permanent|creature|ability/.test(n)?{q:"Is it a copy of a spell or ability on the stack, or a copy of a permanent?",why:"Copying a spell or ability (CR 707.10) and copying a permanent (CR 707.2) follow different rules."}:/target/.test(a)&&/resolve|fizzle|still|illegal|leave|gone/.test(n)?{q:"What was targeted, and where is that target now?",why:"On resolution, each target is checked again; an illegal target is unaffected (CR 608.2b)."}:/\{x\}/.test(a)&&/how much|how many|value|x\b/.test(n)?{q:"What value was chosen for X when it was cast or activated?",why:"X is chosen as the spell is cast or the ability is activated (CR 107.3, 601.2b)."}:null}function mu(e,t){
  // Match whole multiword card names only. A word such as “counter” is not a card identification.
  if(!t.length){
    const question=" "+e.toLowerCase().replace(/[^a-z0-9]+/g," ")+" ";
    t=Object.values(N.cards||{}).filter(card=>{
      const name=card.n?.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
      return name?.includes(" ")&&question.includes(" "+name+" ");
    }).slice(0,3);
  }
  return Promise.all([loadRulesIndex(),Promise.all(t.map(function(a){return go(a).catch(function(){return null})})),Promise.all(t.map(fetchRulesOracle))]).then(function(a){t=a[2];var r=a[1],s=e.toLowerCase(),i=ns(e),l=[];
const guides=globalThis.EvercraftRulesInteractions?.guidesFor(e,Q.R)||[];
const context={guides,snapshot:Q.R,cards:t,missing:t.filter((card,index)=>r[index]===null),fu:ko(e,t),manaQuestion:guides.some(guide=>guide.id==="mana")||/\bmana\b/i.test(e)&&/respond|counter|stack/i.test(e)};
const number=s.trim().match(/^(?:cr\s+|rule\s+)?(\d{3}(?:\.\d+[a-z]{0,2})?)\??$/)?.[1];
if(number&&!Q.by[number])return {...context,missingNumber:number};
if(number&&Q.by[number])return {...context,exact:{n:number,t:Q.by[number].t}};
const definition=s.trim().replace(/^(?:what is|define)\s+/, "").replace(/\?$/, "");
const term=Q.R.glossary.find(([name])=>name.toLowerCase()===definition);
if(term&&!t.length)return {...context,definition:{name:term[0],text:term[1]}};if(!i.length)return{...context,none:1};var c={},u=fu(s);u.forEach(function(k,C){c[k]=(c[k]||0)+(14-C)}),Object.keys(Q.R.kw).forEach(function(k){if(k.length>3&&new RegExp("\\b"+k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\b").test(s)){var C=Q.R.kw[k],x=Q.by[C+"a"]&&rs(Q.by[C+"a"].t);Q.by[C+"a"]&&!x?c[C+"a"]=(c[C+"a"]||0)+7:Q.by[C+"b"]?c[C+"b"]=(c[C+"b"]||0)+7:Q.by[C+"a"]&&(c[C+"a"]=(c[C+"a"]||0)+2),c[C]=(c[C]||0)+3}}),Q.docs.forEach(function(k){var C=ou(i,k.tk)+(c[k.n]||0);(C>2.5||c[k.n])&&!/^\d{3}$/.test(k.n)&&l.push({k:"cr",n:k.n,t:k.t,s:C})}),t.forEach(function(k,C){(r[C]||[]).forEach(function(x){var T=ns(x.t),z=0,J=0;i.forEach(function(fe){T.indexOf(fe)>-1&&(z+=vo(fe),J++)}),J&&l.push({k:"ruling",c:k,d:x.d,src:x.src,t:x.t,s:z*1.35+(J>=2?2:0)})})}),l.sort(function(k,C){return C.s-k.s});const cited=[...new Set(guides.flatMap(guide=>guide.citations.slice(0,2)))].filter(number=>Q.by[number]);
const sources=[...cited.map(n=>({k:"cr",n,t:Q.by[n].t})),...l.filter(item=>item.s>=4&&!cited.includes(item.n))].slice(0,8);
return {...context,sources};
})}
function hu(e,snapshot){return e.k==="cr"?"CR "+e.n+" · Comprehensive Rules, effective "+snapshot.effective:"Ruling "+e.d+" · "+e.src+" · "+e.c.n}
function rulesCheckedLabel(snapshot){
  if(!snapshot.checkedAt)return "";
  const timestamp=new Date(snapshot.checkedAt);
  return ' · Wizards checked '+o(timestamp.toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}));
}
function playsFromQuestion(answer){
  if(!globalThis.EvercraftRulesInteractions?.supports(answer.snapshot))return "";
  return answer.cards.map((card,index)=>'<details class="ans"><summary>Choose the play for '+o(card.n)+'</summary>'+
    (card.oracleCached?'<p class="credit">Using saved card text. Confirm the wording at the table.</p>':'')+
    playChoices(card).map((choice,i)=>choice.mana?'<p>'+o(choice.txt)+' — An activated mana ability resolves immediately (CR 605.3b).</p>':
      '<button class="btn sm" data-a="guide-from-ask" data-card-index="'+index+'" data-choice="'+i+'">'+o(choice.face+" · "+choice.txt)+'</button>').join("")+
    '<p class="credit">Selecting a play opens it for review in Build the Stack.</p></details>').join("");
}
I["guide-from-ask"]=({cardIndex,choice})=>{
  const card=R.ans?.cards?.[Number(cardIndex)],index=Number(choice);
  if(!card||!playChoices(card)[index]||playChoices(card)[index].mana)return;
  const stack=je();
  if(!stack.guided){stack.guided=true;resetStackPriority(stack)}
  queueGuidedCard(stack,card,index);
  P();location.hash="#/tools/stack";
};
function questionGuides(answer){
  return (answer.guides||[]).map(guide=>'<section class="ans"><h4>'+o(guide.question)+'</h4>'+
    guide.choices.map(([label,detail])=>'<details><summary>'+o(label)+'</summary><p>'+o(detail)+'</p>'+
      guide.citations.map(n=>'<details><summary>CR '+o(n)+'</summary><p>'+o(Q.by[n]?.t||"")+'</p></details>').join("")+
      (guide.id==="mana"&&label==="Activating an ability"?'<button class="btn sm" data-a="open-mana-check">Check activated mana criteria</button>':"")+
      (guide.id==="triggers"?'<button class="btn sm" data-a="open-order-check">Check trigger order</button>':"")+
      '</details>').join("")+'</section>').join("");
}
function ss(answer){
  if(!answer)return "";
  if(answer.err)return '<div class="ans"><p class="fixmsg">'+o(answer.err)+'</p><button class="btn sm" data-a="rask">Try again</button></div>';
  const snapshot=answer.snapshot;
  const rulesSource='<a class="link" ' + externalHref(snapshot.source) + ' target="_blank" rel="noopener noreferrer">Wizards Comprehensive Rules</a>';
  const freshness='<p class="credit">'+rulesSource+' · Effective '+o(snapshot.effective)+rulesCheckedLabel(snapshot)+
    (snapshot.cached?' · Saved copy used because a current snapshot could not be checked.':'')+'</p>';
  const missing=answer.missing.length?'<p class="fixmsg">Couldn’t check published rulings for '+o(answer.missing.map(card=>card.n).join(", "))+'.</p>':"";
  const cards=answer.cards.length?'<h4 class="h3">Card text</h4>'+answer.cards.map(card=>
    '<details><summary>'+o(card.n)+'</summary>'+(card.oracleCached?'<p class="credit">Saved card text · current Oracle text could not be checked.</p>':'')+'<p>'+o((card.faces||[]).some(face=>face.ot)?
      card.faces.map(face=>[face.n,face.ot].filter(Boolean).join(" — ")).join("\n\n"):
      card.ot||"Oracle text unavailable").replace(/\n/g,"<br>")+'</p></details>').join(""):"";
  if(answer.missingNumber)return '<div class="ans"><p class="ans-k">Rule '+o(answer.missingNumber)+' was not found in this edition.</p>'+freshness+'</div>';
  if(answer.exact)return '<div class="ans"><p class="ans-k">Official rule '+o(answer.exact.n)+'</p><p class="ans-s">'+
    o(answer.exact.t).replace(/\n/g,"<br>")+'</p>'+missing+freshness+'</div>';
  if(answer.definition)return '<div class="ans"><p class="ans-k">Official glossary · '+o(answer.definition.name)+
    '</p><p class="ans-s">'+o(answer.definition.text)+'</p>'+freshness+'</div>';
  const sources=answer.sources||[];
  return '<div class="ans"><p class="ans-k">Interaction not resolved</p>'+
    '<p>'+ (sources.length?"These references may help. They do not establish the outcome on their own.":"No close reference was found. Try attaching the cards or entering an exact rule number.")+
    '</p>'+(answer.manaQuestion?'<button class="btn sm" data-a="open-mana-check">Check an activated mana ability</button>':"")+questionGuides(answer)+playsFromQuestion(answer)+missing+(answer.guides?.length?"":wo(answer.fu))+cards+(sources.length?'<h4 class="h3">Related references</h4><ol class="srcs">'+sources.map(source=>
      '<li><details><summary>'+o(hu(source,snapshot))+'</summary><p>'+o(source.t).replace(/\n/g,"<br>")+'</p></details></li>').join("")+'</ol>':"")+freshness+'</div>';
}
function wo(e){return e?'<div class="fu"><p><b>One detail could change this:</b> '+o(e.q)+"</p><small>"+o(e.why)+'</small><div class="prow"><input id="fuin" class="fin1" placeholder="Your answer" autocomplete="off"><button class="btn sm pri" data-a="rfu">Add and re-check</button></div></div>':""}function nn(e){return $(e)||Se[e]||null}function Co(){return'<section class="sec tool-form"><div class="racts"><button class="btn" data-a="scan" data-m="'+(M.base==="stack"?"stack":"attach")+'">'+m.cam+'Scan Card</button><label class="btn upl">'+m.image+'Upload Photo<input type="file" accept="image/*" id="rup" class="vh"></label></div><label class="search" style="margin-top:10px">'+m.search+'<span class="vh">Find a card</span><input id="rq" type="search" placeholder="Search a card name" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label><div id="rres" class="rres"></div><div id="rcards">'+_n()+"</div></section>"}function Ia(){var e=M.q&&M.q.card;return e&&R.cards.indexOf(e)<0&&nn(e)&&(R.cards=[e],R.ans=null),R.mode="ask",loadRulesIndex(),ae({back:"#/tools",backLabel:"Tools",title:"Ask a Rules Question",sub:"Wizards Comprehensive Rules"})+'<main class="screen rules tool-workspace tool-workspace-ask">'+Co()+'<section class="sec" id="rbody">'+vu()+"</section>"+rulesInteractionPanel()+toolsCredits()+"</main>"}function Eo(){return R.mode="stack",loadRulesIndex().then(()=>{
  if(h.stack?.guided&&M.base==="stack")Qe();else refreshStackOrderOptions();
}).catch(()=>{}),ae({back:"#/tools",backLabel:"Tools",title:"Build the Stack",sub:"Last in, first out \xB7 CR 405.5, 608"})+'<main class="screen rules stack-page tool-workspace tool-workspace-stack">'+Co()+'<section class="sec" id="rbody">'+Da()+"</section>"+stackTargetPanel()+toolsCredits()+"</main>"}function sf(){return Ia()}st.rules=Ia,st.ask=Ia,st.stack=Eo,st.scan=hi,st.tools=mi;function _n(){return R.cards.length?'<div class="rchips">'+R.cards.map(function(e){var t=nn(e);return t?'<span class="rchip"><button type="button" class="rchip-n" data-a="rrul" data-s="'+o(e)+'">'+o(t.n)+'</button><button type="button" class="rchip-x" data-a="rdel" data-s="'+o(e)+'" aria-label="Remove '+o(t.n)+'">'+m.x+"</button></span>":""}).join("")+"</div>"+R.cards.map(function(e){return R.open[e]?'<div class="rulings" id="rul-'+o(e)+'"><p class="pstat">Loading rulings from Scryfall\u2026</p></div>':""}).join(""):'<p class="hint">Attach one or more cards as chips, by scan, photo, or name search.</p>'}function So(e){var t=nn(e),n=document.getElementById("rul-"+e);!t||!n||go(t).then(function(a){document.getElementById("rul-"+e)&&(n.innerHTML=(a.length?"<ol>"+a.map(function(r){return"<li><p>"+o(r.t)+"</p><small>"+o(r.d)+" \xB7 "+o(r.src)+"</small></li>"}).join("")+"</ol>":'<p class="mut">Scryfall lists no published rulings for this card.</p>')+'<p class="credit">Oracle text: '+o(t.ot||"")+"</p>")}).catch(function(a){n.innerHTML='<p class="fixmsg">Rulings didn\u2019t load ('+o(a.message)+').</p><button class="btn sm" data-a="rrul" data-s="'+o(e)+'" data-retry="1">Retry</button>'})}function vu(){return'<label class="vh" for="rqq">Your question</label><textarea id="rqq" class="ptext rq" rows="3" placeholder="Ask about a rule or the attached cards">'+o(R.q)+'</textarea><div class="prow"><button class="btn pri grow" data-a="rask" id="raskb">Ask</button></div><div id="rans" aria-live="polite">'+ss(R.ans)+"</div>"}let rulesAnswerSequence=0;
function interactionSelect(id,label,options){
  return '<label class="pstat" for="'+id+'">'+label+'</label><select class="fin1 grow" id="'+id+'"><option value="">Choose</option>'+
    options.map(([value,name])=>'<option value="'+value+'">'+name+'</option>').join("")+'</select>';
}
function rulesInteractionPanel(){
  const seats=Array.from({length:8},(_,index)=>[index,index===0?"Active player":index+" after the active player"]);
  const groups=[["ordinary","Another game event"],["triggering","Another ability triggering"]];
  const yesNo=[["yes","Yes"],["no","No"]];
  return '<details class="sec tool-form" id="rule-interactions"><summary>Check a game situation</summary>'+
    '<details class="ans"><summary>Which trigger resolves first?</summary><p class="credit">Compare two legal triggers waiting for the same priority check in a game with individual turns. Count controllers in turn order starting with the active player.</p>'+
    interactionSelect("ri-seat-a","Trigger A controller",seats)+interactionSelect("ri-group-a","What caused trigger A?",groups)+
    interactionSelect("ri-seat-b","Trigger B controller",seats)+interactionSelect("ri-group-b","What caused trigger B?",groups)+
    '<button class="btn pri" data-a="rules-trigger-order">Check trigger order</button><div id="ri-order-answer" aria-live="polite"></div></details>'+
    '<details class="ans"><summary>Does Gandalf double this trigger?</summary><p class="credit">Use this check when Gandalf the White stays on your battlefield with his ability, exactly one other permanent enters or leaves, and one ability of a permanent triggers once before Gandalf applies. Other effects that change the trigger count are outside this check.</p>'+
    interactionSelect("ri-event","What happened?",[["enter","A permanent entered the battlefield"],["leave","A permanent left the battlefield"]])+
    interactionSelect("ri-qualifying","Was it legendary or an artifact as it entered, or immediately before it left?",yesNo)+
    interactionSelect("ri-controls","Do you control the permanent with the triggered ability at the relevant time?",yesNo)+
    '<button class="btn pri" data-a="rules-gandalf-trigger">Check Gandalf trigger</button><div id="ri-gandalf-answer" aria-live="polite"></div></details>'+targetCheckPanel()+interveningIfPanel()+manaAbilityPanel()+'</details>';
}
function manaAbilityPanel(){
  const choices=[["yes","Yes"],["no","No"]];
  return '<details class="ans"><summary>Does my activated ability use the stack?</summary>'+
    '<p class="credit">For an activated ability (cost: effect). Use its cost and effect, including its own self-replacement effects. Ignore other replacement effects.</p>'+
    interactionSelect("ri-mana-add","Could it add mana to any player’s mana pool?",choices)+
    interactionSelect("ri-mana-target","Does it require a target?",choices)+
    interactionSelect("ri-mana-loyalty","Is it a loyalty ability?",choices)+
    interactionSelect("ri-mana-library","Does its cost or effect move any card to or from a library?",choices)+
    '<button class="btn pri" data-a="rules-mana-check">Check activated ability</button><div id="ri-mana-answer" aria-live="polite"></div></details>';
}
function targetCheckPanel(){
  return '<details class="ans rules-target-check"><summary>Will it pass the target check?</summary>'+
    '<p class="credit">For a targeted instant, sorcery, or ability whose other resolution conditions are met. Check each target against the current game state, then enter the counts. This check leaves the stack untouched.</p>'+
    interactionSelect("ri-target-kind","Stack object",[["instant-sorcery-ability","Instant, sorcery, or ability"],["permanent","Permanent spell"]])+
    '<label for="ri-target-total">Total targets</label><input class="fin1" id="ri-target-total" type="number" min="1" step="1" inputmode="numeric">'+
    '<label for="ri-target-legal">Targets still legal</label><input class="fin1" id="ri-target-legal" type="number" min="0" step="1" inputmode="numeric">'+
    '<button class="btn pri" data-a="rules-target-check">Check targets</button><div id="ri-target-answer" aria-live="polite"></div></details>';
}
function interveningIfPanel(){
  const states=[["true","True"],["false","False"]];
  return '<details class="ans rules-target-check"><summary>Does an intervening “if” stop the trigger?</summary>'+
    '<p class="credit">For abilities written “When / Whenever / At [event], if [condition], [effect].” Check that specific condition at both points.</p>'+
    interactionSelect("ri-if-event","Condition when the event happened",states)+
    interactionSelect("ri-if-resolution","Condition as the ability would resolve",states)+
    '<button class="btn pri" data-a="rules-if-check">Check intervening if</button><div id="ri-if-answer" aria-live="polite"></div></details>';
}
function stackTargetPanel(){return '<section class="sec tool-form" id="rule-interactions">'+targetCheckPanel()+interveningIfPanel()+manaAbilityPanel()+'</section>'}
function interactionAnswer(answer,snapshot){
  if(answer.error)return '<p class="fixmsg">'+o(answer.error)+'</p>';
  const rules=new Map(snapshot.rules);
  if(answer.citations.some(number=>!rules.get(number)))return '<p class="fixmsg">The rules snapshot is missing a required citation.</p>';
  return '<div class="ans"><p class="ans-k">'+o(answer.title)+'</p><p>'+o(answer.detail)+'</p>'+
    (answer.reason?'<p>'+o(answer.reason)+'</p>':"")+answer.citations.map(number=>
      '<details><summary>CR '+o(number)+'</summary><p>'+o(rules.get(number)).replace(/\n/g,"<br>")+'</p></details>').join("")+
    '<p class="credit"><a ' + externalHref(snapshot.source) + ' target="_blank" rel="noopener noreferrer">Wizards Comprehensive Rules</a> · '+o(snapshot.effective)+rulesCheckedLabel(snapshot)+
    (snapshot.cached?' · Saved edition':'')+'</p>'+
    (answer.cardSource?'<p class="credit"><a ' + externalHref(answer.cardSource) + ' target="_blank" rel="noopener noreferrer">Wizards release notes for Gandalf the White</a></p>':"")+'</div>';
}
async function runRulesInteraction(kind){
  const field=id=>document.getElementById("ri-"+id)?.value;
  const order=kind==="order";
  const target=kind==="target";
  const condition=kind==="if";
  const output=document.getElementById(kind==="mana"?"ri-mana-answer":order?"ri-order-answer":target?"ri-target-answer":condition?"ri-if-answer":"ri-gandalf-answer");
  if(!output)return;
  const seat=id=>field(id)===""?NaN:Number(field(id));
  const facts=kind==="mana"?{mana:field("mana-add"),target:field("mana-target"),loyalty:field("mana-loyalty"),library:field("mana-library")}:order?{seatA:seat("seat-a"),seatB:seat("seat-b"),groupA:field("group-a"),groupB:field("group-b")}:
    target?{kind:field("target-kind"),total:seat("target-total"),legal:seat("target-legal")}:
    condition?{atEvent:field("if-event"),atResolution:field("if-resolution")}:
    {event:field("event"),qualifying:field("qualifying"),controls:field("controls")};
  const token={};
  output.rulesRequest=token;
  output.innerHTML='<p class="pstat">Checking the rules…</p>';
  try{
    const {R:snapshot}=await loadRulesIndex();
    const checks=globalThis.EvercraftRulesInteractions;
    const current=()=>output.isConnected&&output.rulesRequest===token;
    if(!current())return;
    if(!checks)throw new Error("Interaction checker unavailable");
    let answer;
    if(kind==="mana")answer=checks.activatedMana(snapshot,facts);
    else if(order)answer=checks.triggerOrder(snapshot,facts);
    else if(target)answer=checks.targetCheck(snapshot,facts);
    else if(condition)answer=checks.interveningIf(snapshot,facts);
    else{
      answer=checks.gandalfTriggers(snapshot,null,facts);
      if(answer.needsOracle){
        const exact=encodeURIComponent("Gandalf the White");
        const card=await Ee("https://api.scryfall.com/cards/named?exact="+exact,{signal:AbortSignal.timeout(12000)}).catch(()=>null);
        answer=checks.gandalfTriggers(snapshot,card?.name==="Gandalf the White"?card.oracle_text:null,facts);
      }
    }
    if(current())output.innerHTML=interactionAnswer(answer,snapshot);
  }catch{
    if(output.isConnected&&output.rulesRequest===token)output.innerHTML='<p class="fixmsg">The interaction checker couldn’t load its sources. Try again.</p>';
  }
}
Bt.addEventListener("input",event=>{
  if(event.target.id==="rqq"){R.q=event.target.value;clearRulesAnswer();return}
  invalidateInteractionAnswer(event);
});
Bt.addEventListener("change",invalidateInteractionAnswer);
function invalidateInteractionAnswer(event){
  const panel=event.target.closest("#rule-interactions");
  const output=panel&&event.target.closest("details.ans")?.querySelector("[aria-live]");
  if(output){output.rulesRequest=null;output.innerHTML=""}
}
function openRulesField(id){
  const select=document.getElementById(id);
  if(!select)return;
  for(let parent=select.parentElement;parent;parent=parent.parentElement)if(parent.tagName==="DETAILS")parent.open=true;
  select.focus();
};
I["open-mana-check"]=()=>openRulesField("ri-mana-add");
I["open-order-check"]=()=>openRulesField("ri-seat-a");
I["rules-mana-check"]=()=>runRulesInteraction("mana");
I["rules-if-check"]=()=>runRulesInteraction("if");
I["rules-target-check"]=()=>runRulesInteraction("target");
I["rules-trigger-order"]=()=>runRulesInteraction("order");
I["rules-gandalf-trigger"]=()=>runRulesInteraction("gandalf");

function clearRulesAnswer(){
  rulesAnswerSequence++;
  R.ans=null;
  const output=document.getElementById("rans");
  if(output)output.innerHTML="";
}
I.rmode=function(e){R.mode=e.v,H(!0)},I.rdel=function(e){R.cards=R.cards.filter(function(n){return n!==e.s}),clearRulesAnswer();var t=document.getElementById("rcards");t&&(t.innerHTML=_n())},I.rrul=function(e){e.retry?delete Tt[e.s]:R.open[e.s]=!R.open[e.s],document.getElementById("rcards").innerHTML=_n(),R.open[e.s]&&So(e.s)},I.rask=function(){
  const input=document.getElementById("rqq");
  const output=document.getElementById("rans");
  if(!input||!output)return;
  const question=input.value.trim();
  if(!question){clearRulesAnswer();input.focus();return}
  const cards=R.cards.map(nn).filter(Boolean);
  const request=++rulesAnswerSequence;
  const current=()=>request===rulesAnswerSequence&&output.isConnected&&input.value.trim()===question;
  R.q=question;
  R.ans=null;
  output.innerHTML='<p class="pstat">Checking the Comprehensive Rules'+(cards.length?" and attached card rulings":"")+'…</p>';
  mu(question,cards).then(answer=>{
    if(!current())return;
    R.ans=answer;
    output.innerHTML=ss(answer);
  }).catch(error=>{
    if(!current())return;
    recordDiagnostic("rules."+networkDiagnostic(error.cause||error));
    R.ans={err:"The rules didn’t load ("+error.message+"). Your question is kept."};
    output.innerHTML=ss(R.ans);
  });
},I.rfu=function(){var e=document.getElementById("fuin");if(!(!e||!e.value.trim())){R.q=R.q+" \u2014 "+e.value.trim();var t=document.getElementById("rqq");t&&(t.value=R.q),I.rask()}},I.askcard=function(e){K(),R.cards=[e.s],R.ans=null,R.mode="ask",location.hash="#/tools/ask?card="+encodeURIComponent(e.s)};function is(e){te[e.s]=te[e.s]||e,R.cards.indexOf(e.s)<0&&(R.cards.push(e.s),clearRulesAnswer());var t=document.getElementById("rcards");t&&(t.innerHTML=_n())}I.rpick=function(e){var t=te[e.s];if(t){if(M.base==="scan"||j&&(j.mode==="detail"||j.mode==="card")){ut(t.s);return}R.mode==="stack"||M.base==="stack"?fs(t):is(t);var n=document.getElementById("rq");if(n){n.value="";var a=document.getElementById("rres");a&&(a.innerHTML="")}}};function warmToolsScanner(){
  const connection=navigator.connection;
  if(document.hidden||connection?.saveData||/^(slow-)?2g$/.test(connection?.effectiveType||""))return;
  Promise.all([os(),cs()]).catch(()=>{});
}
function xo(){
  const input=document.getElementById("rq"),results=document.getElementById("rres");
  if(!input||!results)return;
  let timer,revision=0;
  input.addEventListener("input",()=>{
    clearTimeout(timer);
    const query=input.value.trim(),requested=++revision;
    const current=()=>results.isConnected&&requested===revision&&input.value.trim()===query;
    if(query.length<2){
      results.innerHTML="";
      return;
    }
    timer=setTimeout(()=>{
      if(!current())return;
      results.innerHTML='<p class="pstat">Searching Scryfall…</p>';
      vi(query).then(cards=>{
        if(!current())return;
        cards.forEach(card=>{te[card.s]=card});
        results.innerHTML=cards.length?'<ul class="flist compact">'+cards.slice(0,6).map(card=>
          '<li><button class="frow" data-a="rpick" data-s="'+o(card.s)+'"><span class="fr-t"><b>'+o(card.n)+
          "</b><small>"+o(card.tl)+"</small></span>"+m.plus+"</button></li>").join("")+"</ul>":
          '<p class="empty">No card matches “'+o(query)+'”.</p>';
      }).catch(error=>{
        if(current())results.innerHTML='<p class="fixmsg">'+o(error.message)+" Keep typing to retry.</p>";
      });
    },140);
  });
  const photo=document.getElementById("rup");
  photo?.addEventListener("change",()=>{
    if(photo.files?.[0]){
      clearTimeout(timer);
      revision++;
      ku(photo.files[0]);
    }
    photo.value="";
  });
  R.cards.forEach(card=>{if(R.open[card])So(card)});
  const question=document.getElementById("rqq");
  question?.addEventListener("input",clearRulesAnswer);
  question?.addEventListener("keydown",event=>{
    if(event.key==="Enter"&&(event.metaKey||event.ctrlKey))I.rask();
  });
}
var mt=null,an=null;function Ie(e){return String(e).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[’']/g,"").replace(/[^a-z0-9 ]+/g," ").replace(/\s+/g," ").trim()}function liveScanNames(){
  if(!sharedReleaseFeed)return [];
  return [...sharedReleaseFeed.previews.map(row=>row.card?.n),...sharedReleaseFeed.prints.map(row=>row[0])];
}
function appendScanNames(index,names){
  for(const name of names){
    if(typeof name!=="string"||index.seen.has(name))continue;
    index.seen.add(name);
    const faces=name.split(" // ");
    for(const face of faces){
      const normalized=Ie(face);
      if(normalized.length<2)continue;
      const row=index.keys.length;
      index.keys.push(normalized);
      index.full.push(name);
      if(!index.exact.has(normalized))index.exact.set(normalized,new Set());
      index.exact.get(normalized).add(faces.every(part=>Ie(part)===normalized)?face:name);
      const text="  "+normalized+" ";
      for(let i=0;i<text.length-2;i++){
        const trigram=text.slice(i,i+3);
        (index.tri[trigram]||=[]).push(row);
      }
    }
  }
}
function os(){
  if(an)return an;
  an=fetchCurrentJson("names5.json?v=2").then(({names,tokenNames=[]})=>{
    mt={keys:[],full:[],tri:Object.create(null),exact:new Map(),tokens:new Map(),seen:new Set()};
    appendScanNames(mt,names);
    appendScanNames(mt,liveScanNames());
    for(const name of tokenNames){
      const key=Ie(name);
      if(!mt.tokens.has(key))mt.tokens.set(key,new Set());
      mt.tokens.get(key).add(name);
    }
    return mt;
  }).catch(error=>{an=null;throw error});
  return an;
}
function scanTitleOptions(key,allowTokens){
  return mt.exact.get(key)||(allowTokens?mt.tokens.get(key):undefined);
}
function ls(e,t){if(e===t)return 0;var n=e.length,a=t.length,r=new Array(a+1),s,i;for(i=0;i<=a;i++)r[i]=i;for(s=1;s<=n;s++){var l=r[0];for(r[0]=s,i=1;i<=a;i++){var c=r[i];r[i]=Math.min(r[i]+1,r[i-1]+1,l+(e[s-1]===t[i-1]?0:1)),l=c}}return r[a]}function To(e,t){var n=Ie(e),a=n.replace(/ /g,"");if(!mt||n.length<3)return[];var exact=mt.exact.get(n);if(exact)return [...exact].slice(0,4).map(name=>({n:name,s:1,k:n}));for(var r={},s="  "+n+" ",i=0;i<s.length-2;i++){var l=mt.tri[s.substr(i,3)];if(l)for(var c=0;c<l.length;c++)r[l[c]]=(r[l[c]]||0)+1}var u=Object.keys(r).sort(function(y,v){return r[v]-r[y]}).slice(0,60),d={},f=[];u.forEach(function(y){var v=mt.keys[y],g=ls(n,v),w=1-g/Math.max(n.length,v.length);if(!t&&n.length>=6&&v.length>n.length&&n.length>=v.length*.6){var k=ls(n,v.slice(0,n.length));w=Math.max(w,(1-k/n.length)*(.8+.15*n.length/v.length))}if(t){var C=v.replace(/ /g,"");w=Math.max(w,1-ls(a,C)/Math.max(a.length,C.length))}/_/.test(mt.full[y])&&(w-=.2);var x=mt.full[y];(!d[x]||d[x].s<w)&&(d[x]={n:x,s:w,k:v})}),Object.keys(d).forEach(function(y){f.push(d[y])}),f.sort(function(y,v){return v.s-y.s||y.n.length-v.n.length});var p={};return f=f.filter(function(y){return p[y.k]?!1:(p[y.k]=1,!0)}),f.slice(0,4)}var Mt=null,rn=null;
let scanOcrScript,scanFooterWorker;
function loadScanOcr(){
  if(window.Tesseract)return Promise.resolve();
  return scanOcrScript??=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="vendor/tesseract/tesseract.min.js";
    const timer=setTimeout(()=>{
      script.remove();
      reject(new Error("OCR engine didn’t load"));
    },7500);
    script.onload=()=>{clearTimeout(timer);resolve()};
    script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error("OCR engine didn’t load"))};
    document.head.appendChild(script);
  }).catch(error=>{scanOcrScript=null;throw error});
}
async function createScanWorker(pageMode){
  await loadScanOcr();
  let timer,worker,expired=false;
  const loading=(async()=>{
    worker=await Tesseract.createWorker("eng",1,{
      workerPath:"vendor/tesseract/worker.min.js",workerBlobURL:false,
      corePath:"vendor/tesseract/",langPath:"vendor/tesseract/",gzip:true
    });
    if(expired){await worker.terminate?.();return null}
    await worker.setParameters({tessedit_pageseg_mode:pageMode,preserve_interword_spaces:"1"});
    return worker;
  })();
  const deadline=new Promise((_,reject)=>{
    timer=setTimeout(()=>{
      expired=true;
      void Promise.resolve().then(()=>worker?.terminate?.()).catch(()=>{});
      reject(new Error("OCR worker didn’t start"));
    },9000);
  });
  return Promise.race([loading,deadline]).finally(()=>clearTimeout(timer));
}
function cs(){
  return rn??=createScanWorker("7").then(worker=>Mt=worker).catch(error=>{rn=null;throw error});
}
function getScanFooterWorker(){
  return scanFooterWorker??=createScanWorker("6").catch(error=>{scanFooterWorker=null;throw error});
}
function recognizeScanFrame(worker,canvas,footer=false,fullText=false){
  let timer;
  const deadline=new Promise((_,reject)=>{
    timer=setTimeout(()=>{
      if(footer)scanFooterWorker=null;
      else if(Mt===worker)Mt=rn=null;
      void Promise.resolve().then(()=>worker.terminate?.()).catch(()=>{});
      reject(new DOMException("The card reader stopped responding.","TimeoutError"));
    },10000);
  });
  const recognize=Promise.resolve().then(()=>fullText?worker.recognize(canvas):
    worker.recognize(canvas,{}, {text:true,blocks:false,hocr:false,tsv:false}));
  return Promise.race([recognize,deadline]).finally(()=>clearTimeout(timer));
}
function Mo(source,x,y,width,height,size,canvas=document.createElement("canvas"),sharpen=false){
  const scaledWidth=Math.max(1,Math.round(width*size/height));
  if(canvas.width!==scaledWidth)canvas.width=scaledWidth;
  if(canvas.height!==size)canvas.height=size;
  const context=canvas.getContext("2d",{willReadFrequently:true});
  context.drawImage(source,x,y,width,height,0,0,canvas.width,canvas.height);
  const image=context.getImageData(0,0,canvas.width,canvas.height);
  const pixels=image.data,histogram=new Uint32Array(256);
  let sum=0;
  for(let i=0;i<pixels.length;i+=4){
    const luminance=Math.round(.299*pixels[i]+.587*pixels[i+1]+.114*pixels[i+2]);
    pixels[i]=luminance;
    histogram[luminance]++;
    sum+=luminance;
  }
  // Isolated glare and sensor noise should not set the contrast for the entire crop.
  const count=pixels.length/4,trim=Math.floor(count*.02);
  let low=0,high=255,lower=0,upper=0;
  while(low<255&&(lower+=histogram[low])<=trim)low++;
  while(high>low&&(upper+=histogram[high])<=trim)high--;
  const range=Math.max(16,high-low),invert=sum/count<(low+high)/2;
  for(let i=0;i<pixels.length;i+=4){
    const normalized=Math.min(255,Math.max(0,(pixels[i]-low)*255/range));
    pixels[i]=pixels[i+1]=pixels[i+2]=invert?255-normalized:normalized;
  }
  if(sharpen)sharpenScanTitle(image);
  context.putImageData(image,0,0);
  return canvas;
}
function sharpenScanTitle({data,width,height}){
  // Small lettering on older tokens benefits from local contrast after normalization.
  const stride=width+1,totals=new Uint32Array(stride*(height+1));
  for(let y=1;y<=height;y++){
    let line=0;
    for(let x=1;x<=width;x++){
      line+=data[((y-1)*width+x-1)*4];
      totals[y*stride+x]=totals[(y-1)*stride+x]+line;
    }
  }
  for(let y=3;y<height-3;y++){
    const bottom=(y+4)*stride,top=(y-3)*stride;
    for(let x=3;x<width-3;x++){
      const right=x+4,left=x-3;
      const blur=(totals[bottom+right]-totals[bottom+left]-totals[top+right]+totals[top+left])/49;
      const i=(y*width+x)*4;
      data[i]=data[i+1]=data[i+2]=data[i]+1.6*(data[i]-blur);
    }
  }
}
function Lo(e){return String(e||"").replace(/[|_~=<>{}\[\]]/g," ").replace(/[^\p{L}\p{M}\p{N} ,'’\-:!?&.]/gu," ").replace(/\s+/g," ").trim()}var j=null;I.scan=function(e){ds(e.m||"attach")};I["scan-commander"]=function(){if(document.getElementById("nd-scan-commander"))ds("commander")};
I["scan-deck"]=function(){
  if(M.base!=="list"||!E)return;
  if(Dt()){A("Save your deck edits before scanning more cards.",false);return}
  ds("deck");
};
function isMainRearCamera(label){
  return /^(?:main (?:back|rear)|(?:back|rear)(?: (?:main|wide(?: angle)?))?) camera$/i.test(label.trim());
}
// Keep the last verified lens for this document. The browser still owns camera permission.
let verifiedRearCameraId;
async function openCardCamera(camera,isCurrent){
  const video={width:{ideal:1280},frameRate:{ideal:30}};
  const active=()=>isCurrent()&&document.visibilityState!=="hidden";
  const inputs=async()=>(await Promise.race([
    camera.enumerateDevices?.().catch(()=>[])||[],
    new Promise(resolve=>setTimeout(resolve,250,[]))
  ])).filter(device=>device.kind==="videoinput");
  const main=devices=>devices.find(device=>device.deviceId&&isMainRearCamera(device.label));
  const unavailable=()=>new DOMException("Main back camera unavailable","NotFoundError");
  const openMain=async deviceId=>{
    try{
      const stream=await camera.getUserMedia({video:{...video,deviceId:{exact:deviceId}},audio:false});
      if(active())verifiedRearCameraId=deviceId;
      return stream;
    }
    catch(error){
      if(error.name==="NotFoundError"||error.name==="OverconstrainedError")throw unavailable();
      throw error;
    }
  };

  const devices=await inputs();
  if(!active())return null;
  const selected=main(devices);
  if(selected)return openMain(selected.deviceId);
  if(devices.length&&devices.every(device=>device.label))throw unavailable();
  if(verifiedRearCameraId){
    try{return await openMain(verifiedRearCameraId)}
    catch(error){
      if(error.name!=="NotFoundError")throw error;
      verifiedRearCameraId=undefined;
      if(!active())return null;
    }
  }

  // Some browsers hide hardware labels until camera permission is granted.
  // Keep the permission stream out of the preview unless it is the verified main lens.
  let permissionStream;
  try{
    permissionStream=await camera.getUserMedia({video:{...video,facingMode:{exact:"environment"}},audio:false});
  }catch(error){
    if(error.name!=="OverconstrainedError"&&error.name!=="NotFoundError")throw error;
    if(!active())return null;
    // Some browsers reject a strict facing-mode constraint before camera labels are exposed.
    permissionStream=await camera.getUserMedia({video:{...video,facingMode:{ideal:"environment"}},audio:false});
  }
  let verified=false,identified;
  try{
    if(!active())return null;
    const track=permissionStream.getVideoTracks()[0];
    identified=main(await inputs());
    if(!active())return null;
    const trackId=track?.getSettings?.().deviceId;
    verified=track?.readyState==="live"&&
      (identified&&trackId?trackId===identified.deviceId:isMainRearCamera(track?.label||""));
    if(verified){
      verifiedRearCameraId=identified?.deviceId||trackId||undefined;
      return permissionStream;
    }
  }finally{
    if(!verified)permissionStream.getTracks().forEach(track=>track.stop());
  }
  if(!identified)throw unavailable();
  return openMain(identified.deviceId);
}
let pendingCardCamera;
function claimCardCamera(camera,isCurrent){
  const existing=pendingCardCamera;
  const job=existing||{};
  job.current=isCurrent;
  if(!existing){
    pendingCardCamera=job;
    job.stream=openCardCamera(camera,()=>job.current()).finally(()=>{
      if(pendingCardCamera===job)pendingCardCamera=null;
    });
  }
  return job.stream.then(stream=>{
    // A reopened scanner owns the same pending permission request.
    if(job.current!==isCurrent)return null;
    if(stream&&!isCurrent()){
      stream.getTracks().forEach(track=>track.stop());
      return null;
    }
    return stream;
  });
}
function ds(mode,photo){
  const trigger=document.activeElement;
  Ba();
  if(mode==="adder")document.getElementById("aq")?.blur();
  const dialog=document.createElement("div");
  dialog.className="scanv";
  dialog.setAttribute("role","dialog");
  dialog.setAttribute("aria-modal","true");
  dialog.setAttribute("aria-label","Scan a card");
  dialog.innerHTML='<div class="sc-top"><button class="ib" data-a="scanclose" aria-label="Close scanner">'+m.x+"</button><b>"+(mode==="stack"?"Scan to the stack":mode==="deck"||mode==="adder"?"Scan cards":mode==="commander"?"Scan commander":"Scan a card")+'</b><button class="btn sm" data-a="scanclose">'+(mode==="deck"?"Review deck":"Done")+'</button></div><div class="sc-cam"><video id="scvid" playsinline webkit-playsinline muted autoplay disablepictureinpicture disableremoteplayback aria-hidden="true"></video><canvas class="sc-surface" aria-hidden="true"></canvas><div class="sc-guide" id="scguide"><span class="sc-band"></span></div></div><div class="sc-panel">'+(mode==="deck"?'<div class="deck-scan-progress"><p class="deck-scan-count" id="scan-deck-count">'+ke()+' / 100 cards saved</p><button class="btn sm" type="button" data-a="scan-undo" hidden>Undo last add</button></div>':"")+'<p class="sc-st" id="scst" aria-live="polite">Opening camera\u2026</p><div id="sccand"></div><p class="sc-hint">'+(mode==="stack"?"Scan the oldest object first; each new scan goes on top. The camera stays open.":"Fill the frame with the card and keep its name inside the bar.")+'</p><div class="racts"><button class="btn sm" data-a="scan-torch" aria-pressed="false" hidden>Turn light on</button>'+'<label class="btn sm scan-upload-label sc-native-photo" hidden>Take a photo<input type="file" accept="image/*" capture="environment" data-scan-upload aria-label="Take a card photo"></label><label class="btn sm scan-upload-label">Upload Photo<input type="file" accept="image/*" data-scan-upload aria-label="Upload a card photo"></label>'+'<button class="btn sm" data-a="scansearch">Search by name instead</button></div></div>';
  const session={mode,el:dialog,trigger,deck:mode==="deck"||mode==="adder"?E:null,route:location.hash,overflow:document.documentElement.style.overflow,cropIndex:0};
  document.body.appendChild(dialog);
  document.documentElement.style.overflow="hidden";
  j=session;
  activateCoreModal(dialog,trigger,dialog.querySelector(".sc-top button"));
  dialog.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&!event.isComposing){
      event.preventDefault();
      event.stopPropagation();
      Ba();
    }
  });
  for(const input of dialog.querySelectorAll("[data-scan-upload]"))input.addEventListener("change",event=>{
    const file=event.target.files[0];
    event.target.value="";
    if(file&&!session.lookup&&!session.photoBusy)scanDeckPhoto(session,file);
  });
  if(photo){scanDeckPhoto(session,photo);return}
  startCardScanner(session);
}
function scanRecoveryMessage(){
  const appleMobile=/iPhone|iPod|iPad/.test(navigator.userAgent)||
    navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1;
  if(appleMobile&&(navigator.standalone||matchMedia("(display-mode: standalone)").matches))
    return "iPhone manages camera permission for this Home Screen app. Tap Retry camera, then Allow if asked. You can also take a photo or search by name.";
  return appleMobile
    ?"In Safari, open the page menu → Website Settings → Camera → Allow, then tap Retry camera."
    :"Open your browser’s site settings, allow Camera for EverCraft, then tap Retry camera.";
}
function startCardScanner(session){
  if(session.cameraAttempt||session.photoBusy||session.lookup)return;
  const dialog=session.el;
  const status=dialog.querySelector("#scst"),video=dialog.querySelector("video");
  const camera=navigator.mediaDevices;
  const attempt={};
  session.cameraAttempt=attempt;
  session.photoMode=false;
  session.photoReady=false;
  session.scanReady=false;
  session.scanChoices=null;
  session.lastScanChoices=null;
  session.scanFrame=null;
  session.scanReference=null;
  session.lastReadFrame=null;
  session.readStarted=null;
  session.showedGuide=false;
  session.priceResult=null;
  session.priceLooking=false;
  session.pricePicker=null;
  session.priceRead=null;
  session.extraTitle=null;
  session.replacementRead=null;
  session.pendingPrinting=null;
  session.matchedPrinting=null;
  session.cropIndex=0;
  dialog.querySelector("#sccand").replaceChildren();
  status.textContent="Opening camera…";
  const current=()=>j===session&&session.cameraAttempt===attempt&&!session.photoMode;
  if(!camera?.getUserMedia){
    showCameraRetry(session,"Camera access is unavailable in this browser.","api-unavailable");
    return;
  }
  const reader=Promise.all([os(),cs()]).then(()=>true,()=>false);
  session.startup=setTimeout(()=>{
    if(current())showCameraRetry(session,"The camera hasn’t responded. Retry or take a photo.","camera-timeout");
  },12000);
  claimCardCamera(camera,current).then(stream=>{
    if(current())clearTimeout(session.startup);
    if(!stream){
      if(current())showCameraRetry(session,"The camera was interrupted. Tap Retry camera when you’re back.","camera-interrupted");
      return;
    }
    if(!current()){stream.getTracks().forEach(track=>track.stop());return}
    session.stream=stream;
    const track=stream.getVideoTracks()[0];
    if(!track||track.readyState==="ended"){
      showCameraRetry(session,"The camera disconnected. Retry or take a photo.","track-ended");
      return;
    }
    track.addEventListener("ended",()=>{
      if(current())showCameraRetry(session,"The camera disconnected. Retry or take a photo.","track-ended");
    },{once:true});
    const torch=dialog.querySelector('[data-a="scan-torch"]');
    torch.disabled=false;
    torch.setAttribute("aria-pressed","false");
    torch.textContent="Turn light on";
    torch.hidden=!track.getCapabilities?.().torch;
    session.live=true;
    let readerReady=false;
    const beginReading=()=>{
      if(!readerReady||!dialog.classList.contains("scan-preview-ready")||!current()||!session.live)return;
      status.textContent="Looking for a card name…";
      Oa();
    };
    if(!prepareScanPreview(session,video,track,()=>{
      dialog.classList.remove("scan-camera-unavailable");
      dialog.querySelector(".sc-native-photo").hidden=true;
      if(!readerReady)status.textContent="Loading the on-device reader…";
      beginReading();
    },()=>showCameraRetry(session,"The camera preview stopped. Retry or take a photo.","preview-stopped"))){
      showCameraRetry(session,"The camera preview couldn’t start. Retry or take a photo.","preview-unavailable");
      return;
    }
    video.srcObject=stream;
    video.play().catch(()=>{
      if(current()&&session.live)showCameraRetry(session,"The camera couldn’t play. Retry or take a photo.","preview-playback-failed");
    });
    session.watchStartup=()=>{
      clearTimeout(session.startup);
      if(session.scanPaused||session.readyToRead)return;
      session.startup=setTimeout(()=>{
        if(current()&&!session.scanPaused&&!session.readyToRead)showCameraRetry(session,"The scanner is taking too long. Retry or take a photo.","startup-timeout");
      },8000);
    };
    session.watchStartup();
    reader.then(ready=>{
      if(!current()||!session.live)return;
      if(!ready){
        showCameraRetry(session,"The card reader couldn’t load. Retry or search by name.","reader-load-failed");
        return;
      }
      readerReady=true;
      beginReading();
    });
  }).catch(error=>{
    if(!current())return;
    if(error?.name==="NotAllowedError"||error?.name==="SecurityError"){
      showCameraRetry(session,"Camera access was blocked.","permission-blocked",true);
    }else if(error?.name==="NotFoundError"||error?.name==="OverconstrainedError"){
      showCameraRetry(session,"The main back camera isn’t available. Retry or take a photo.","camera-unavailable");
    }else{
      showCameraRetry(session,"The camera didn’t start. Retry or take a photo.","camera-start-failed");
    }
  });
}
function scanPreviewCrop(video,width,height){
  const scale=Math.max(width/video.videoWidth,height/video.videoHeight);
  if(!Number.isFinite(scale)||scale<=0)return null;
  const w=width/scale,h=height/scale;
  return {scale,w,h,x:(video.videoWidth-w)/2,y:(video.videoHeight-h)/2};
}
function prepareScanPreview(session,video,track,onReady,onStall){
  const surface=video.parentElement.querySelector(".sc-surface");
  const context=surface.getContext("2d",{alpha:false});
  if(!context)return false;

  let frame,animation,watchdog,shown=false,active=true,started=false;
  let lastTime=-1,lastPaint=performance.now();
  let sourceWidth=0,sourceHeight=0,pendingSize="";
  function paint(){
    if(!active||j!==session||!session.live||session.scanPaused||video.readyState<2)return;
    if(video.currentTime===lastTime)return;
    lastTime=video.currentTime;
    const {clientWidth:width,clientHeight:height}=surface;
    if(!width||!height)return;
    const {videoWidth,videoHeight}=video;
    if(shown&&(videoWidth!==sourceWidth||videoHeight!==sourceHeight)){
      const size=videoWidth+"x"+videoHeight;
      // Keep the last frame through a transient camera format switch.
      if(size!==pendingSize){pendingSize=size;return}
    }
    pendingSize="";
    const crop=scanPreviewCrop(video,width,height);
    if(!crop)return;
    const density=Math.min(window.devicePixelRatio||1,1.25,Math.sqrt(500000/(width*height)));
    const drawWidth=Math.max(1,Math.round(width*density));
    const drawHeight=Math.max(1,Math.round(height*density));
    if(surface.width!==drawWidth)surface.width=drawWidth;
    if(surface.height!==drawHeight)surface.height=drawHeight;
    try{
      context.drawImage(video,crop.x,crop.y,crop.w,crop.h,0,0,drawWidth,drawHeight);
    }catch{return}
    lastPaint=performance.now();
    sourceWidth=videoWidth;
    sourceHeight=videoHeight;
    session.scanSourceWidth=sourceWidth;
    session.scanSourceHeight=sourceHeight;
    if(!shown){
      shown=true;
      session.el.classList.add("scan-preview-ready");
      onReady();
    }
  }
  function requestPreviewFrame(){
    const request=video.requestVideoFrameCallback(()=>{
      if(frame!==request||!active||session.scanPaused)return;
      if(animation!=null){
        cancelAnimationFrame(animation);
        animation=null;
      }
      paint();
      requestPreviewFrame();
    });
    frame=request;
  }
  function stopPainting(){
    clearInterval(watchdog);
    if(frame!=null)video.cancelVideoFrameCallback?.(frame);
    if(animation!=null)cancelAnimationFrame(animation);
    watchdog=frame=animation=null;
  }
  function updateActivity(){
    const paused=document.hidden||track.muted;
    if(session.scanPaused===paused)return;
    session.scanPaused=paused;
    if(paused){
      session.readEpoch={};
      session.extraTitle=session.priceRead=session.replacementRead=null;
      if(session.priceResult)session.priceResult.otherFooter=null;
      stopPainting();
      clearTimeout(session.tm);
      clearTimeout(session.startup);
      session.cancelReadFrame?.();
      return;
    }
    lastPaint=performance.now();
    session.lastReadFrame=video.currentTime;
    if(video.paused)void video.play().catch(()=>{});
    if(started)startPainting();
    session.watchStartup?.();
    if(shown)scheduleLiveScan(session);
  }
  function animate(){
    if(!active||session.scanPaused)return;
    paint();
    animation=requestAnimationFrame(animate);
  }
  function startPainting(){
    if(session.scanPaused)return;
    if(video.requestVideoFrameCallback)requestPreviewFrame();
    else animation=requestAnimationFrame(animate);
    // Keep painting when frame callbacks fail to arrive, including after backgrounding.
    watchdog=setInterval(()=>{
      const elapsed=performance.now()-lastPaint;
      if(animation==null&&!session.scanPaused&&elapsed>=160&&video.currentTime!==lastTime){
        animation=requestAnimationFrame(animate);
      }
      if(shown&&elapsed>5000)onStall();
    },180);
  }
  const playing=()=>{
    started=true;
    startPainting();
  };
  session.scanPaused=document.hidden||track.muted;
  document.addEventListener("visibilitychange",updateActivity);
  track.addEventListener("mute",updateActivity);
  track.addEventListener("unmute",updateActivity);
  video.addEventListener("playing",playing,{once:true});
  session.cancelPreview=()=>{
    active=false;
    stopPainting();
    document.removeEventListener("visibilitychange",updateActivity);
    track.removeEventListener("mute",updateActivity);
    track.removeEventListener("unmute",updateActivity);
    video.removeEventListener("playing",playing);
    context.clearRect(0,0,surface.width,surface.height);
  };
  return true;
}
function stopScanStream(session){
  session.live=false;
  session.cameraAttempt=null;
  session.readEpoch={};
  session.watchStartup=null;
  session.busy=false;
  clearTimeout(session.tm);
  session.cancelReadFrame?.();
  clearTimeout(session.startup);
  const video=session.el.querySelector("video");
  session.cancelPreview?.();
  session.cancelPreview=null;
  session.el.classList.remove("scan-preview-ready");
  session.stream?.getTracks().forEach(track=>track.stop());
  session.stream=null;
  session.readyToRead=false;
  video.srcObject=null;
}
function showCameraRetry(session,message,reason,permissionBlocked=false){
  recordDiagnostic("scanner."+reason);
  stopScanStream(session);
  session.priceResult=null;
  session.priceLooking=false;
  session.pricePicker=null;
  session.pendingPrinting=null;
  session.scanReady=false;
  session.el.querySelector('[data-a="scan-torch"]').hidden=true;
  session.el.classList.add("scan-camera-unavailable");
  session.el.querySelector(".sc-native-photo").hidden=false;
  session.el.querySelector("#scst").textContent=message;
  session.el.querySelector("#sccand").innerHTML='<button class="btn sm pri" data-a="scan-retry">Retry camera</button>'+
    (permissionBlocked?'<details class="scan-permission-help"><summary>How to allow camera access</summary><p>'+o(scanRecoveryMessage())+'</p></details>':"");
}
I["scan-retry"]=function(){if(j)startCardScanner(j)};
I["scan-torch"]=async function(_,button){
  const session=j, track=session?.stream?.getVideoTracks()[0];
  if(!session?.live||!track||button.disabled)return;
  const on=button.getAttribute("aria-pressed")!=="true";
  button.disabled=true;
  try{
    await track.applyConstraints({advanced:[{torch:on}]});
    if(j!==session||!session.live||!session.stream.getVideoTracks().includes(track))return;
    button.setAttribute("aria-pressed",String(on));
    button.textContent=on?"Turn light off":"Turn light on";
  }catch{
    if(session.stream?.getVideoTracks().includes(track))button.hidden=true;
  }finally{
    if(session.stream?.getVideoTracks().includes(track))button.disabled=false;
  }
};
function Ba(refresh=true){
  if(!j)return;
  const session=j;
  j=null;
  stopScanStream(session);
  session.el.remove();
  releaseCoreModal(session.el,false);
  document.documentElement.style.overflow=session.overflow;
  if(refresh&&session.trigger?.isConnected)session.trigger.focus({preventScroll:true});
  if(refresh&&session.deck===E&&session.changed&&M.base==="list"){H(true);return}
  if(!refresh||!["rules","ask","stack"].includes(M.base))return;
  const cards=document.getElementById("rcards");
  if(cards)cards.innerHTML=_n();
  if(R.mode==="stack"||M.base==="stack")Qe();
}
window.addEventListener("hashchange",()=>{if(j&&j.route!==location.hash)Ba(false)});
window.addEventListener("pagehide",()=>Ba(false));
I.scanclose=function(){Ba()};

function leaveScannerForSearch(text){
  const mode=j?.mode;
  Ba();
  if(mode==="deck"||mode==="adder"){
    if(mode==="deck")document.querySelector('[data-a="adder"]')?.click();
    const input=document.querySelector(".adder #aq");
    if(input){
      input.focus();
      if(text){
        input.value=text;
        input.dispatchEvent(new Event("input",{bubbles:true}));
      }
    }
    return;
  }
  const input=document.getElementById(mode==="commander"?"ndq":"rq")||document.getElementById("cq");
  if(!input)return;
  input.focus();
  if(text){
    input.value=text;
    input.dispatchEvent(new Event("input",{bubbles:true}));
  }
}
I.scansearch=function(){leaveScannerForSearch()};
function scansIntoDeck(session){
  return ["deck","commander","adder"].includes(session.mode);
}
const deckTokenMessage="Tokens can only be scanned in Price Scanner.";
function isTokenOnlyScanTitle(name){
  const key=Ie(name);
  return mt.tokens.has(key)&&!mt.exact.has(key);
}
function isScannedToken(card){
  return ["token","double_faced_token"].includes(card?.layout);
}
function rejectDeckScan(session,message,heldName){
  if(session.live){
    if(heldName){
      session.heldScanName=Ie(heldName);
      session.clearScanReads=0;
    }
    resumeScan(session,message);
    session.showedGuide=true;
  }else{
    session.photoReady=false;
    session.scanReady=false;
    session.scanChoices=null;
    session.el.querySelector("#scst").textContent=message;
    session.el.querySelector("#sccand").innerHTML='<button class="link scan-resume" data-a="scan-retry">Use camera</button>';
  }
}
function scanCardLookup(name,session){
  if(scansIntoDeck(session)){
    const card=ee(nt(name));
    if(card&&Ie(card.n)===Ie(name)&&card.legal)return Promise.resolve(card);
  }
  return Io(name);
}
function persistScannedCard(session,card,delta,printing){
  const deck=session.deck;
  if(deck!==E||b.id!==deck.id)return "The deck changed. Reopen the scanner.";
  const previous=deck.cards[card.s]||0,quantity=previous+delta;
  if(delta>0&&previous>=Fe(card))return card.n+" is already in this deck.";
  if(delta>0&&ke()>=100)return "100 cards saved. Review your deck.";
  if(quantity<0)return "This card is no longer in the deck.";
  const edited=deck.edited,status=deck.status,savedCard=h.cardDB[card.s],oldPrinting=deck.pr[card.s];
  const oldTimes=deck.newAt,before={...deck.cards};
  if(printing&&!previous)deck.pr[card.s]=printing;
  if(!quantity)delete deck.pr[card.s];
  if(quantity)deck.cards[card.s]=quantity;
  else delete deck.cards[card.s];
  qt(card);
  deck.edited=X();
  deck.newAt=deckNewCardTimes(before,deck.cards,oldTimes,deck.edited);
  deck.status=ke()+delta===100&&de(deck.cards,deck).ok?"complete":"draft";
  if(!P()){
    if(previous)deck.cards[card.s]=previous;
    else delete deck.cards[card.s];
    if(savedCard)h.cardDB[card.s]=savedCard;
    else delete h.cardDB[card.s];
    if(oldPrinting)deck.pr[card.s]=oldPrinting;
    else delete deck.pr[card.s];
    deck.edited=edited;
    if(oldTimes===undefined)delete deck.newAt;
    else deck.newAt=oldTimes;
    deck.status=status;
    return "Couldn’t save this card. Check browser storage and try again.";
  }
  Ga(card);
  b.qty[card.s]=quantity;
  b.base[card.s]=quantity;
  // The printing is already saved on the deck. b.pr holds only manual draft overrides.
  delete b.pr[card.s];
  if(printing&&!previous)b.basePr[card.s]=printing;
  if(!quantity)delete b.basePr[card.s];
  session.changed=true;
  session.el.querySelector("#scan-deck-count").textContent=ke()+" / 100 cards saved";
}
I["scan-undo"]=function(){
  const session=j,card=session?.lastAdded;
  if(!card||session.lookup)return;
  const wasFull=ke()>=100;
  const error=persistScannedCard(session,card,-1);
  if(!error){
    session.lastAdded=null;
    session.el.querySelector('[data-a="scan-undo"]').hidden=true;
  }
  const message=error||"Removed "+card.n+".";
  if(wasFull&&!error&&session.live)resumeScan(session,message+" Show the next card.");
  else session.el.querySelector("#scst").textContent=message;
};
function gu(video,session){
  var guide=document.getElementById("scguide");
  if(!guide||!video.videoWidth||!video.videoHeight)return null;
  const box=video.parentElement.getBoundingClientRect(),frame=guide.getBoundingClientRect();
  const crop=scanPreviewCrop(video,box.width,box.height);
  if(!crop||!frame.width||!frame.height)return null;
  const width=frame.width/crop.scale,height=frame.height/crop.scale;
  const regions=session.mode==="detail"?priceScanRegions:cardScanRegions;
  const region=regions[session.cropIndex++%regions.length];
  const guideX=crop.x+(frame.left-box.left)/crop.scale;
  const guideY=crop.y+(frame.top-box.top)/crop.scale;
  const left=guideX+width*region[0];
  const top=guideY+height*region[1];
  var x=Math.max(0,left),y=Math.max(0,top);
  var w=Math.min(video.videoWidth,left+width*region[2])-x;
  var h=Math.min(video.videoHeight,top+height*region[3])-y;
  return w>=40&&h>=8?{x,y,w,h,sharpen:region[4],guide:{x:guideX,y:guideY,width,height}}:null;
}
var Ao=[[.05,.035,.74,.085],[.05,.06,.74,.085],[.04,.03,.76,.12],[.075,.052,.45,.043]];
// Retry the title strip at likely offsets before asking the player to reposition.
const cardScanRegions=[[.07,.035,.66,.069],[.07,.045,.66,.057],Ao[0],Ao[3],
  [.01,-.08,.85,.14],[.02,.10,.85,.15],...Ao.slice(1,3),
  [.18,.052,.55,.045],[.075,.115,.55,.052],[.075,.006,.55,.047],[.15,.14,.55,.052]];
// Try wide, centered token, and lower title positions early while cards are moving.
const priceScanRegions=[[.07,.035,.84,.069],[.360,.075,.429,.041],[.09,.221,.535,.051],
  [.470,.049,.198,.041,true],[.484,.049,.136,.041,true],[.10,.106,.74,.071],[.10,.226,.535,.051],
  ...cardScanRegions.slice(1)];
function rawScanFrame(source,x,y,width,height,canvas=document.createElement("canvas"),outputHeight=280){
  const w=Math.max(1,Math.round(width/height*outputHeight));
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==outputHeight)canvas.height=outputHeight;
  canvas.getContext("2d").drawImage(source,x,y,width,height,0,0,canvas.width,canvas.height);
  return canvas;
}
function scanFrameThumbnail(frame){
  return frame?.toDataURL?.("image/jpeg",.74)||"";
}
function scanCollectorIdentity(text){
  const normalized=String(text).toUpperCase().replace(/[•·]/g," ");
  const match=normalized.match(/\b(\d{1,5}[A-Z]?)\s*(?:\/\s*\d{1,5})?\s+([A-Z0-9]{3,5})\s+(?:EN|JP|DE|ES|FR|IT|PT)\b/);
  // Some Secret Lair promos print the collector number and set on separate lines.
  const promo=normalized.match(/\b(\d{1,5}[A-Z]?)\s+SECRET\s+LAIR\s+PLAY[^\n]*\n\s*(SLP)\s+EN\b/);
  const identity=match||promo;
  return identity?{number:identity[1].replace(/^0+(?=\d)/,""),set:identity[2].toLowerCase()}:null;
}
const scanArtSamples=new Map();
function scanArtSignature(source,x,y,w,h,context){
  const size=12;
  context.drawImage(source,x,y,w,h,0,0,size,size);
  const pixels=context.getImageData(0,0,size,size).data;
  const light=[],chroma=[];
  for(let i=0;i<pixels.length;i+=4){
    const [r,g,b]=[pixels[i],pixels[i+1],pixels[i+2]];
    light.push(.299*r+.587*g+.114*b);
    chroma.push(r-g,b-g);
  }
  const mean=light.reduce((sum,value)=>sum+value,0)/light.length;
  const contrast=Math.sqrt(light.reduce((sum,value)=>sum+(value-mean)**2,0)/light.length);
  if(contrast<12)return null;
  return {light:light.map(value=>(value-mean)/contrast),chroma};
}
function scanPrintingArtSample(url){
  if(scanArtSamples.has(url))return scanArtSamples.get(url);
  const pending=new Promise(resolve=>{
    const image=new Image();
    image.crossOrigin="anonymous";
    function finish(value){
      clearTimeout(timeout);
      image.onload=image.onerror=null;
      resolve(value);
    }
    const timeout=setTimeout(()=>finish(null),2400);
    image.onerror=()=>finish(null);
    image.onload=()=>{
      try{
        const canvas=document.createElement("canvas");
        canvas.width=canvas.height=12;
        finish(scanArtSignature(image,image.width*.16,image.height*.16,image.width*.68,image.height*.41,
          canvas.getContext("2d",{willReadFrequently:true})));
      }catch{finish(null)}
    };
    image.src=url;
  });
  if(scanArtSamples.size>=144)scanArtSamples.delete(scanArtSamples.keys().next().value);
  scanArtSamples.set(url,pending);
  pending.then(value=>{if(!value&&scanArtSamples.get(url)===pending)scanArtSamples.delete(url)});
  return pending;
}
function scanArtworkScore(captured,reference){
  let correlation=0,colorError=0;
  for(let i=0;i<reference.light.length;i++)correlation+=captured.light[i]*reference.light[i];
  for(let i=0;i<reference.chroma.length;i++)colorError+=Math.abs(captured.chroma[i]-reference.chroma[i]);
  return correlation/reference.light.length-colorError/reference.chroma.length/200;
}
function scanPrintingImage(printing,name){
  return printing.card_faces?.find(face=>Ie(face.name)===Ie(name))?.image_uris||Ke(printing);
}
async function scanArtworkPrinting(frame,name,loadPrintings,isCurrent){
  const rows=await (loadPrintings?loadPrintings():Io(name).then(card=>Ur(card)));
  if(!isCurrent()||!rows.length||rows.length>36)return null;
  const entries=rows.map(printing=>{
    const image=scanPrintingImage(printing,name);
    return {printing,url:image.small||image.normal};
  });
  const samples=await Promise.all(entries.map(({url})=>url?scanPrintingArtSample(url):null));
  // A missing reference could be the correct art. Avoid picking among an incomplete catalog.
  if(samples.some(sample=>!sample))return null;
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=12;
  const context=canvas.getContext("2d",{willReadFrequently:true});
  const scores=samples.map(()=>-Infinity);
  // The card can sit slightly inside or off center in the guide.
  for(const width of [.62,.72,.82,.91,1]){
    if(!isCurrent())return null;
    for(const height of [.62,.72,.82,.91,1]){
      for(const horizontal of [.16,.5,.84]){
        for(const vertical of [.16,.5,.84]){
          const x=(1-width)*horizontal+width*.16,y=(1-height)*vertical+height*.16;
          const sample=scanArtSignature(frame,frame.width*x,frame.height*y,frame.width*width*.68,frame.height*height*.41,context);
          if(sample)samples.forEach((reference,i)=>{scores[i]=Math.max(scores[i],scanArtworkScore(sample,reference))});
        }
      }
    }
    // Give the live preview a chance to present a frame between matching passes.
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  const ranked=entries.map(({printing},i)=>({printing,score:scores[i]})).sort((a,b)=>b.score-a.score);
  const [best,second]=ranked;
  return best.score>=.72&&(!second||best.score-second.score>=.18)?best.printing:null;
}
function readScanFooter(frame,isCurrent,detectToken=false){
  // Printing OCR can take longer than title OCR and must never hold up a new title.
  const read=pendingFooterRead.then(async()=>{
    if(!isCurrent())return null;
    const worker=await getScanFooterWorker();
    if(!isCurrent())return null;
    const footer=Mo(frame,0,frame.height*.78,frame.width*.78,frame.height*.22,122);
    const {data}=await recognizeScanFrame(worker,footer,true);
    if(data.confidence<75)return null;
    if(detectToken&&/(?:^|\n)\s*T\s+\d|\b\d{1,5}(?:\s*\/\s*\d{1,5})?\s+T(?:\s|$)/i.test(data.text)){
      return {token:true};
    }
    return scanCollectorIdentity(data.text);
  }).catch(()=>null);
  pendingFooterRead=read;
  return read;
}
async function resolveScanCollector(identity,name){
  const printing=await Ee(printingApi(identity.set,identity.number),{cache:"no-cache"}).catch(()=>null);
  return exactPaperScanTitle(printing,name)&&printing.set===identity.set&&
    String(printing.collector_number).toLowerCase()===identity.number.toLowerCase()&&
    scanPrintingImage(printing,name).normal?printing:null;
}
async function scanPrintingMatch(frame,name,loadPrintings,isCurrent=()=>true,requireCollector=false,detectToken=false){
  if(!frame)return null;
  const identity=await readScanFooter(frame,isCurrent,detectToken);
  if(!isCurrent())return null;
  if(identity?.token)return {printing:{name,layout:"token"},collector:true};
  if(identity){
    const printing=await resolveScanCollector(identity,name);
    if(!isCurrent())return null;
    if(printing)return {printing,collector:true};
  }
  if(requireCollector)return null;
  const printing=await scanArtworkPrinting(frame,name,loadPrintings,isCurrent).catch(()=>null);
  return printing?{printing,collector:false}:null;
}
let pendingFooterRead=Promise.resolve();
async function scanPrintingFromFrame(session,frame,name){
  const frameCurrent=scanRecognitionCurrent(session);
  const current=()=>frameCurrent()&&session.scanFrame===frame;
  const deckMode=scansIntoDeck(session);
  const requireCollector=deckMode&&mt.tokens.has(Ie(name));
  const match=await scanPrintingMatch(frame,name,null,current,requireCollector,deckMode);
  return match?.printing??null;
}
function scanRecognitionCurrent(session){
  const epoch=session.readEpoch,live=session.live;
  return ()=>j===session&&session.readEpoch===epoch&&(!live||session.live&&!session.scanPaused);
}
function scanReferenceMarkup(source){
  return source?'<img class="scan-confirm-art" width="34" height="47" src="'+o(source)+'" alt="Captured card">':"";
}
function scanPriceLabel(printing,finish){
  return finish?quoteText(scanQuote(printing,finish),false,priceSubject(null,printing,finish)):"Price unavailable";
}
function scanQuote(printing,finish){
  if(!printing)return null;
  rememberPriceRow(printing,priceReceivedAt.get(printing)||Date.now());
  return resolvePrice(priceSubject(null,printing,finish));
}
function scanPricedFinish(printing){
  return printing?.finishes?.find(finish=>scanQuote(printing,finish)!=null);
}
function scanResultLabel(result,printing,finish){
  const base=scanPriceLabel(printing,finish);
  if(!finish||!scanQuote(printing,finish)||result.source==="selected"||result.source==="matched"&&result.finish)return base;
  return base+" · Unconfirmed "+(result.source==="matched"?"finish":"printing");
}
const readPriceAgain='<button class="link scan-resume" data-a="scanresume">Read again</button>';
function renderScanPrice(session){
  const {name,printing,finish,source,reference,referencePrinting,loading}=session.priceResult;
  const displayPrinting=printing||referencePrinting;
  const displayFinish=finish||scanPricedFinish(displayPrinting)||displayPrinting?.finishes?.find(f=>Object.hasOwn(Ne,f));
  const status=session.el.querySelector("#scst");
  const output=session.el.querySelector("#sccand");
  const label=source==="matched"?(finish?"Matched printing":"Estimated price · finish may vary"):
    source==="selected"?"Selected printing":source==="artwork"?"Likely printing · estimated price":"";
  const estimate=session.priceResult.possibleTitle?"Possible card match · estimated price":"Estimated price · edition may vary";
  status.textContent=session.priceLooking?"Last scan · looking for the next card":
    label||(referencePrinting?estimate:loading?"Checking price…":"Price unavailable");
  const images=printing?scanPrintingImage(printing,name):null;
  const art=source!=="artwork"&&(images?.small||images?.normal);
  const shownPrice=scanResultLabel(session.priceResult,displayPrinting,displayFinish);
  const split=shownPrice.indexOf(" · ");
  const value=split<0?shownPrice:shownPrice.slice(0,split);
  const detail=split<0?"":shownPrice.slice(split);
  const numeric=/\d/.test(value);
  const size=!numeric?"status":value.length>9?"long":value.length>7?"wide":"standard";
  const amount='<span class="scan-price-value" data-size="'+size+'">'+o(value)+'</span>'+
    (detail?'<small>'+o(detail)+'</small>':"");
  const before='<div class="scan-price-result">'+
    (art?'<img class="scan-confirm-art" width="38" height="53" src="'+o(art)+'" alt="">':scanReferenceMarkup(reference))+
    '<div class="scan-match-label"><b>'+o(name)+'</b>'+
    (displayPrinting?'<small>'+o(displayPrinting.set.toUpperCase()+" #"+displayPrinting.collector_number+(displayFinish?" · "+Ne[displayFinish]:""))+'</small>'+
      (displayPrinting.set_name?'<small class="scan-edition-name">'+o(displayPrinting.set_name)+'</small>':""):"")+'</div>';
  const after='</div><div class="scan-price-buttons">'+
    '<button class="btn sm" data-a="scan-price-printings">'+(source==="matched"&&!finish?"View finishes":!finish?"View printings":"Change printing")+'</button>'+
    (session.live?readPriceAgain:'<button class="btn sm" data-a="scan-retry">Use camera</button>')+
    '</div>'+
    (printing&&finish&&scanQuote(printing,finish)!=null?'<button class="link scan-resume" data-a="scan-price-save">Save price check</button>':"");
  const show=displayPrinting||!loading;
  const previous=output.querySelector("[data-live-scan-amount]");
  // An in-place price refresh must not remount the artwork or the action row.
  if(show&&previous&&session.priceResultView?.before===before&&session.priceResultView?.after===after){
    if(previous.textContent!==shownPrice)previous.innerHTML=amount;
  }else{
    output.innerHTML=before+(show?'<strong data-live-scan-amount>'+amount+'</strong>':"")+after;
    session.priceResultView={before,after};
  }
}
const recentScanPrintings=new Map();
function exactPaperScanTitle(card,name){
  const key=Ie(name);
  return card?.id&&card.games?.includes("paper")&&card.finishes?.length&&
    [card.name,...(card.card_faces||[]).map(face=>face.name)].some(value=>value&&Ie(value)===key);
}
async function scanPaperPrintings(name,firstOnly=false){
  const query=new URLSearchParams({q:"!"+JSON.stringify(name)+" game:paper",include_extras:"true",
    unique:firstOnly?"cards":"prints"});
  let url="https://api.scryfall.com/cards/search?"+query;
  const seen=new Set(),printings=new Map();
  while(url&&!seen.has(url)){
    seen.add(url);
    const page=await Ee(url);
    for(const row of page.data||[]){
      if(exactPaperScanTitle(row,name)&&!printings.has(row.id))printings.set(row.id,row);
    }
    if(firstOnly&&printings.size)break;
    url=page.has_more&&page.next_page?.startsWith("https://api.scryfall.com/cards/search?")?page.next_page:null;
  }
  return [...printings.values()];
}
function checkUnindexedScanTitle(session,text,confidence,frame){
  const title=Ie(text);
  if(confidence<72||title.length<3||title.length>75||!/[a-z]/.test(title))return;
  if(session.extraTitle?.title!==title){
    session.extraTitle={title,checked:false};
    return;
  }
  const candidate=session.extraTitle;
  if(candidate.checked||Ie(session.priceResult?.name||"")===title)return;
  if(performance.now()<(session.nextExtraLookup||0))return;
  session.nextExtraLookup=performance.now()+1000;
  candidate.checked=true;
  const currentResult=session.priceResult;
  const recognitionCurrent=scanRecognitionCurrent(session);
  const saved=frame&&rawScanFrame(frame,0,0,frame.width,frame.height,undefined,frame.height);
  void findScanReference(text,true).then(printing=>{
    if(recognitionCurrent()&&session.live&&!session.pricePicker&&session.extraTitle===candidate&&session.priceResult===currentResult)
      startScanPrice(session,printing.card_faces?.find(face=>Ie(face.name)===title)?.name||printing.name,saved);
  }).catch(()=>{});
}

function findScanReference(name,extrasFirst=false){
  const key=Ie(name),cached=recentScanPrintings.get(key);
  if(cached&&Date.now()-cached.at<300000)return cached.request;
  const named=()=>Ee("https://api.scryfall.com/cards/named?exact="+encodeURIComponent(name)).then(printing=>{
    if(!printing?.set||!exactPaperScanTitle(printing,name))
      throw new Error("Printing unavailable");
    return printing;
  });
  const extras=async()=>{
    const [printing]=await scanPaperPrintings(name,true);
    if(!printing)throw new Error("Printing unavailable");
    return printing;
  };
  const request=extrasFirst?extras():named().catch(extras);
  if(recentScanPrintings.size>=32)recentScanPrintings.delete(recentScanPrintings.keys().next().value);
  recentScanPrintings.set(key,{at:Date.now(),request});
  request.catch(()=>{if(recentScanPrintings.get(key)?.request===request)recentScanPrintings.delete(key)});
  return request;
}
function checkSameTitlePrinting(session,frame){
  const result=session.priceResult;
  if(!frame||result.footerBusy||performance.now()<result.nextFooterCheck)return;
  const recognitionCurrent=scanRecognitionCurrent(session);
  const current=()=>recognitionCurrent()&&session.live&&!session.pricePicker&&session.priceResult===result;
  result.footerBusy=true;
  result.nextFooterCheck=performance.now()+850;
  const saved=rawScanFrame(frame,0,0,frame.width,frame.height,undefined,frame.height);
  void readScanFooter(saved,current).then(async identity=>{
    if(!current()||!identity)return;
    const key=identity.set+":"+identity.number.toLowerCase();
    if(result.observedFooter===key){
      result.otherFooter=null;
      return;
    }
    // A same-title swap needs two independent reads of the changed footer.
    const now=performance.now();
    if(result.otherFooter?.key!==key||now-result.otherFooter.at>3000){
      result.otherFooter={key,at:now};
      result.nextFooterCheck=now+125;
      return;
    }
    result.otherFooter=null;
    const previousPrinting=result.printing,previousFinish=result.finish;
    const printing=await resolveScanCollector(identity,result.name);
    if(!current()||!printing||result.printing!==previousPrinting||result.finish!==previousFinish)return;
    const finishes=printing.finishes.filter(finish=>Ne[finish]);
    const source=scanFrameThumbnail(saved);
    Object.assign(result,{printing,source:"matched",reference:source,observedFooter:key,
      artSample:scanPriceArtSample(session,saved),finish:finishes.length===1?finishes[0]:null});
    renderScanPrice(session);
  }).catch(()=>{}).finally(()=>{result.footerBusy=false});
}
function startScanPrice(session,name,frame,possibleTitle=false){
  clearTimeout(session.tm);
  // Subsequent reads reuse the capture canvas. Keep this card's evidence stable.
  if(frame&&session.live)frame=rawScanFrame(frame,0,0,frame.width,frame.height,undefined,frame.height);
  session.scanReady=!session.live;
  const result={name,reference:scanFrameThumbnail(frame),loading:true,possibleTitle,nextFooterCheck:performance.now()+650};
  if(frame&&session.live)result.artSample=scanPriceArtSample(session,frame);
  session.priceResult=result;
  session.priceLooking=false;
  session.priceRead=null;
  session.extraTitle=null;
  if(!possibleTitle)session.nextExtraLookup=0;
  session.priceGapReads=0;
  session.cropIndex=0;
  const current=()=>j===session&&session.priceResult===result;
  const recognitionCurrent=scanRecognitionCurrent(session);
  const matchCurrent=()=>current()&&recognitionCurrent();
  const named=findScanReference(name).catch(()=>null);
  let printings;
  result.loadPrintings=()=>printings??=(async()=>{
    const printing=await named;
    if(!printing)return [];
    if(!printing.oracle_id||["token","double_faced_token","emblem","art_series"].includes(printing.layout)){
      return scanPaperPrintings(name).then(rows=>rows.length?rows:[printing],()=>[printing]);
    }
    const rows=await Ur(Wt(printing),null,{fresh:true}).catch(()=>[]);
    return rows.filter(row=>row.oracle_id===printing.oracle_id&&row.games?.includes("paper")&&row.finishes?.length);
  })();
  void named.then(async printing=>{
    if(!current()||result.source==="selected")return;
    const referencePrinting=printing?.games?.includes("paper")&&scanPricedFinish(printing)
      ?printing:(await result.loadPrintings()).find(scanPricedFinish);
    if(!current()||result.source==="selected")return;
    result.referencePrinting=referencePrinting;
    result.loading=false;
    if(!session.pricePicker)renderScanPrice(session);
  });
  renderScanPrice(session);
  if(session.live&&!session.busy)scheduleLiveScan(session);
  return scanPrintingMatch(frame,name,result.loadPrintings,matchCurrent).catch(()=>null).then(match=>{
    if(!matchCurrent()||result.source==="selected"||result.observedFooter)return;
    if(match){
      const {printing,collector}=match;
      const finishes=printing.finishes?.filter(finish=>Ne[finish])||[];
      result.printing=printing;
      result.finish=collector&&finishes.length===1?finishes[0]:null;
      result.source=collector?"matched":"artwork";
      if(collector)result.observedFooter=printing.set+":"+String(printing.collector_number).toLowerCase();
    }
    if(!session.pricePicker)renderScanPrice(session);
  });
}
function renderScanPricePrintings(session){
  const result=session.priceResult,picker=session.pricePicker;
  const rows=picker.rows;
  const status=session.el.querySelector("#scst");
  status.textContent=picker.loading?"Loading printings…":rows.length?"Printings and prices":"Printings unavailable";
  session.el.querySelector("#sccand").innerHTML=
    '<button class="link scan-resume" data-a="scan-price-back">Back to price</button>'+
    (rows.length?'<div class="scan-print-grid">'+rows.slice(0,picker.limit).map(printing=>{
      const images=scanPrintingImage(printing,result.name);
      return '<div class="scan-priced-printing"><img src="'+o(images.small||images.normal||"")+'" width="54" height="75" loading="lazy" alt="">'+
      '<b>'+o(printing.set.toUpperCase()+" #"+printing.collector_number)+'</b>'+
      printing.finishes.filter(finish=>Ne[finish]).map(finish=>
        '<button class="btn sm" data-a="scan-price-edition" data-id="'+o(printing.id)+'" data-finish="'+o(finish)+'" aria-pressed="'+
        (result.printing?.id===printing.id&&result.finish===finish)+'">'+o(Ne[finish]+" · ")+livePriceMarkup(null,printing,finish)+'</button>'
      ).join("")+'</div>';
    }).join("")+'</div>':"")+
    (rows.length>picker.limit?'<button class="btn sm" data-a="scan-price-more">Show more printings</button>':"");
}
I["scan-price-printings"]=async function(){
  const session=j,result=session?.priceResult;
  if(!result||session.pricePicker)return;
  clearTimeout(session.tm);
  session.scanReady=true;
  const picker={rows:[],limit:18,loading:true};
  session.pricePicker=picker;
  renderScanPricePrintings(session);
  const rows=await result.loadPrintings();
  if(j!==session||session.pricePicker!==picker)return;
  const matched=rows.find(printing=>printing.id===result.printing?.id);
  picker.rows=matched?[matched,...rows.filter(printing=>printing!==matched)]:rows;
  picker.loading=false;
  renderScanPricePrintings(session);
};
I["scan-price-more"]=function(){
  if(!j?.pricePicker)return;
  j.pricePicker.limit+=18;
  renderScanPricePrintings(j);
};
I["scan-price-back"]=function(){
  if(!j?.pricePicker)return;
  const session=j;
  session.pricePicker=null;
  renderScanPrice(session);
  if(session.live){
    session.scanReady=false;
    scheduleLiveScan(session);
  }
};
I["scan-price-edition"]=function({id,finish}){
  const printing=j?.pricePicker?.rows.find(row=>row.id===id);
  if(!printing?.finishes.includes(finish)||!Ne[finish])return;
  Object.assign(j.priceResult,{printing,finish,source:"selected"});
  I["scan-price-back"]();
};
I["scan-price-save"]=function(){
  const result=j?.priceResult;
  if(!result?.printing||!result.finish||scanQuote(result.printing,result.finish)==null)return;
  j.el.querySelector("#scst").textContent=savePriceCheck(Wt(result.printing),result.printing,result.finish)
    ?"Saved to recent price checks.":"Price check couldn’t be saved.";
};
function canReadLiveScan(session){
  return session?.live&&!session.scanPaused&&(!session.scanReady||
    session.mode!=="detail"&&session.scanChoices?.length);
}
function scheduleLiveScan(session){
  if(j!==session||!canReadLiveScan(session))return;
  const video=session.el.querySelector("video");
  clearTimeout(session.tm);
  session.cancelReadFrame?.();
  if(video.requestVideoFrameCallback&&video.currentTime===session.lastReadFrame){
    const cancel=()=>{
      video.cancelVideoFrameCallback?.(frame);
      session.cancelReadFrame=null;
    };
    const read=()=>{
      if(session.cancelReadFrame!==cancel)return;
      cancel();
      clearTimeout(session.tm);
      if(j===session)Oa();
    };
    const frame=video.requestVideoFrameCallback(read);
    session.cancelReadFrame=cancel;
    session.tm=setTimeout(read,80);
  }else{
    session.tm=setTimeout(()=>{if(j===session)Oa()},video.currentTime===session.lastReadFrame?16:0);
  }
}
function Oa(){
  const session=j;
  if(!canReadLiveScan(session)||session.busy)return;
  clearTimeout(session.tm);
  session.cancelReadFrame?.();
  const video=document.getElementById("scvid");
  if(!Mt||!mt||session.lookup||session.choosingPrinting||!video||video.readyState<2){
    if(!rn)void cs().catch(()=>{});
    session.tm=setTimeout(Oa,90);
    return;
  }
  // A repeated title must come from a new camera frame.
  if(video.currentTime===session.lastReadFrame){scheduleLiveScan(session);return}
  if(video.videoWidth!==session.scanSourceWidth||video.videoHeight!==session.scanSourceHeight){
    session.tm=setTimeout(Oa,30);
    return;
  }
  session.busy=true;
  const attempt=session.cameraAttempt;
  const readEpoch=session.readEpoch;
  const current=()=>j===session&&session.cameraAttempt===attempt;
  const canUseRead=()=>current()&&session.readEpoch===readEpoch&&
    canReadLiveScan(session)&&!session.lookup&&!session.choosingPrinting;
  let frame;
  queueScanRead(()=>{
    if(!canUseRead())return null;
    if(video.readyState<2||video.videoWidth!==session.scanSourceWidth||video.videoHeight!==session.scanSourceHeight)return null;
    session.lastReadFrame=video.currentTime;
    const crop=gu(video,session);
    if(!crop)return null;
    session.readyToRead=true;
    clearTimeout(session.startup);
    session.readStarted??=performance.now();
    session.readCanvas??=document.createElement("canvas");
    session.frameCanvas??=document.createElement("canvas");
    const canvas=Mo(video,crop.x,crop.y,crop.w,crop.h,64,session.readCanvas,crop.sharpen);
    const guide=crop.guide;
    frame=rawScanFrame(video,guide.x,guide.y,guide.width,guide.height,session.frameCanvas,session.mode==="detail"?440:280);
    if(tt)window.__crop=canvas.toDataURL();
    return recognizeScanFrame(Mt,canvas);
  }).then(result=>{
    if(!canUseRead()||!result)return;
    const text=Lo(result.data.text);
    const options=scanTitleOptions(Ie(text),session.mode==="detail");
    const matches=options?[...options].slice(0,4).map(name=>({n:name,s:1})):To(text);
    showScanMatches(session,text,matches,result.data.confidence,frame,options?.size===1);
    if(!session.scanReady&&!session.priceResult&&!session.showedGuide&&performance.now()-session.readStarted>=3200){
      session.showedGuide=true;
      session.el.querySelector("#scst").textContent="Keep the name inside the bar. Move closer or tilt to reduce glare.";
      if(session.mode==="detail")session.el.querySelector("#sccand").innerHTML=readPriceAgain;
    }
  }).catch(error=>{
    if(canUseRead()&&error?.name==="TimeoutError")showCameraRetry(session,"The card reader stopped responding. Retry or take a photo.","reader-timeout");
  }).finally(()=>{
    if(!current())return;
    session.busy=false;
    scheduleLiveScan(session);
  });
}
function scanPriceArtSample(session,frame){
  session.priceSampleContext??=document.createElement("canvas").getContext("2d",{willReadFrequently:true});
  return scanArtSignature(frame,frame.width*.20,frame.height*.22,frame.width*.60,frame.height*.44,session.priceSampleContext);
}
function showScanMatches(session,text,matches,confidence,frame,exact){
  const best=matches[0],status=document.getElementById("scst"),result=document.getElementById("sccand");
  if(session.mode==="detail"){
    const active=Ie(session.priceResult?.name||"");
    const title=Ie(text);
    // A clipped three-letter title can also be the start of a longer card name.
    const strong=exact&&confidence>=92&&title.length>3;
    if(exact)session.extraTitle=null;
    else checkUnindexedScanTitle(session,text,confidence,frame);
    const distinct=best&&confidence>=65&&
      (exact||best.s>=.86&&best.s-(matches[1]?.s??0)>=.07);
    const name=distinct?Ie(best.n):null;
    const previous=session.priceRead;
    const repeated=name&&previous?.name===name;
    const nearExact=!exact&&distinct&&confidence>=80&&title.length>=15&&
      best.s-(matches[1]?.s??0)>=.12&&ls(title,Ie(best.n))===1;
    const crop=(session.cropIndex-1)%priceScanRegions.length;
    const anotherCrop=previous?.crop!==crop;
    const verified=repeated&&(name.length<=3
      ?exact&&previous.exact&&anotherCrop
      :exact||previous.exact||nearExact&&previous.nearExact&&anotherCrop);
    const refreshSame=name===active&&session.priceGapReads>=priceScanRegions.length;
    if(name&&(name!==active&&(strong||verified)||refreshSame&&verified)){
      startScanPrice(session,best.n,frame,!exact&&!previous?.exact&&!strong);
      return;
    }
    if(!name){
      if(previous&&++previous.misses>1)session.priceRead=null;
      if(session.priceResult&&(!best||best.s<.72))session.priceGapReads++;
      if(session.priceGapReads===2&&!session.priceLooking&&frame&&session.priceResult?.artSample){
        const sample=scanPriceArtSample(session,frame);
        if(!sample||scanArtworkScore(sample,session.priceResult.artSample)<.55){
          session.priceLooking=true;
          status.textContent="Last scan · looking for the next card";
        }
      }
    }else if(name===active&&session.priceGapReads<priceScanRegions.length){
      session.priceGapReads=0;
      if(session.priceLooking||exact&&session.priceResult.possibleTitle){
        session.priceLooking=false;
        if(exact)session.priceResult.possibleTitle=false;
        renderScanPrice(session);
      }
      session.priceRead=null;
      if(strong||exact&&name.length<=3)checkSameTitlePrinting(session,frame);
    }else if(!repeated){
      session.priceRead={name,exact,nearExact,crop,misses:0};
      // Start fetching the price while a distinct crop corroborates a short token name.
      if(exact&&title.length<=3&&mt.tokens.has(title)){
        if(crop<3||crop>4)session.cropIndex=3;
        if(confidence>=80&&performance.now()>=(session.nextTokenPrefetch||0)){
          session.nextTokenPrefetch=performance.now()+1000;
          void findScanReference(best.n).catch(()=>{});
        }
      }else if(title.length>3&&!nearExact)session.cropIndex--;
    }
    // Live price scanning never pauses for a title confirmation.
    return;
  }
  if(scansIntoDeck(session)&&confidence>=65&&isTokenOnlyScanTitle(text)){
    if(session.scanChoices||status.textContent!==deckTokenMessage)rejectDeckScan(session,deckTokenMessage);
    return;
  }
  if(session.heldScanName){
    if(best&&Ie(best.n)===session.heldScanName){
      session.clearScanReads=0;
      return;
    }
    if(!best||best.s<.72){
      // Wait through a complete title-crop cycle before accepting the same name again.
      if(++session.clearScanReads<cardScanRegions.length)return;
      session.heldScanName=null;
      return;
    }
  }
  const replacing=session.scanReady&&session.scanChoices?.length;
  if(replacing){
    // A stable, different title can replace a match without dismissing it first.
    const name=best&&confidence>=65&&(exact||best.s>=.85&&best.s-(matches[1]?.s??0)>=.07)
      &&!session.scanChoices.some(choice=>Ie(choice.n)===Ie(best.n))?Ie(best.n):null;
    const repeated=name&&session.replacementRead===name;
    session.replacementRead=name;
    if(!name)return;
    if(!repeated&&!(exact&&confidence>=90)){
      session.cropIndex--;
      return;
    }
  }
  if(!best||best.s<.72){
    const readable=confidence>=65&&text.length>=4&&text.length<=75&&/\p{L}/u.test(text);
    if(readable&&session.lastUnreadName===text){
      // Keep looking in deck mode so replacing a bad frame can recover in place.
      session.scanReady=!["deck","commander","detail"].includes(session.mode);
      status.textContent="Search the name we read";
      result.innerHTML='<div class="scan-confirm-list"><button class="btn scan-confirm" data-a="scan-name-search" data-n="'+o(text)+'"><b>'+o(text)+'</b>'+m.search+'</button></div><button class="link scan-resume" data-a="scanresume">Scan again</button>';
    }
    session.lastUnreadName=readable?text:null;
    session.lastScanChoices=null;
    return;
  }
  session.lastUnreadName=null;
  const strong=exact&&confidence>=65;
  // OCR suggestions require a tap before changing the current tool.
  const choices=strong?[best]:matches.filter(card=>card.s>=.72).slice(0,3);
  const key=choices.map(card=>card.n).join("|");
  if(!strong&&!replacing&&session.lastScanChoices!==key){session.lastScanChoices=key;return}
  session.scanReady=session.mode!=="detail";
  session.heldScanName=null;
  session.lastScanChoices=key;
  if(session.mode==="detail"&&session.scanChoices?.every((choice,index)=>choice.n===choices[index]?.n)&&
    session.scanChoices.length===choices.length)return;
  // Freeze the accepted frame. Live OCR reuses its canvas even while this match is displayed.
  session.scanFrame=frame?rawScanFrame(frame,0,0,frame.width,frame.height):null;
  session.suggestedFrame=session.mode==="detail"?session.scanFrame:null;
  session.replacementRead=null;
  session.matchedPrinting=null;
  session.pendingPrinting=null;
  session.scanReference=scanFrameThumbnail(session.scanFrame);
  presentScanChoices(session,choices,strong?"Confirm the card":"Check these matches");
  if(session.mode!=="detail"&&(exact||choices.length===1&&["deck","adder","commander"].includes(session.mode))){
    const frame=session.scanFrame;
    const match=scanPrintingFromFrame(session,frame,best.n);
    session.pendingPrinting={name:best.n,match};
    match.then(printing=>{
      if(j!==session||!session.scanReady||session.scanFrame!==frame||session.lastScanChoices!==key||session.lookup||session.choosingPrinting||!printing)return;
      if(scansIntoDeck(session)&&isScannedToken(printing)){
        rejectDeckScan(session,deckTokenMessage,printing.name);
        return;
      }
      session.matchedPrinting=printing;
      presentScanChoices(session,choices,"Matched printing");
    }).catch(()=>{});
  }
}
function presentScanChoices(session,choices,label){
  session.scanChoices=choices;
  const full=session.mode==="deck"&&ke()>=100;
  session.el.querySelector("#scst").textContent=full
    ?(label==="Check these matches"?label+". ":"")+"Deck full. Remove a card in Decklist to add this one."
    :label;
  session.el.querySelector("#sccand").innerHTML=scanChoiceButtons(choices,session,full)+
    (!full&&choices.length===1&&scansIntoDeck(session)&&!mt.tokens.has(Ie(choices[0].n))
      ?'<button class="link scan-resume" data-a="scan-change-printing" data-n="'+o(choices[0].n)+'">Change printing</button>':"")+
    (session.photoMode?'<button class="link scan-resume" data-a="scan-retry">Use camera</button>':'<button class="link scan-resume" data-a="scanresume">'+(full?"Scan another card":session.mode==="deck"?"Skip card":"Scan again")+'</button>');
}
function scanChoiceButtons(choices,session,full){
  const reference=scanReferenceMarkup(session.scanReference),printing=session.matchedPrinting;
  return '<div class="scan-confirm-list">'+choices.map(card=>{
    const action=full?"":session.mode==="commander"?"Use as commander":["deck","adder"].includes(session.mode)?"Add card":"";
    const detail=[printing?printing.set.toUpperCase()+" #"+printing.collector_number:"",action].filter(Boolean).join(" · ");
    return '<button class="btn scan-confirm"'+(full?' disabled':'')+' data-a="scanpick" data-n="'+o(card.n)+'" aria-label="'+o(card.n)+'">'+
      (printing?'<img class="scan-confirm-art" width="34" height="47" src="'+o(Ke(printing).normal)+'" alt="Matched printing">':reference)+
      '<span class="scan-match-label"><b>'+o(card.n)+'</b>'+(detail?'<small>'+o(detail)+'</small>':'')+'</span>'+m.next+'</button>';
  }).join("")+'</div>';
}
function scanPrintingChoices(session,card,rows){
  const render=()=>{
    if(j!==session)return;
    const limit=session.printingLimit;
    session.el.querySelector("#sccand").innerHTML=
      '<div class="scan-print-reference">'+scanReferenceMarkup(session.scanReference)+'<b>'+o(card.n)+'</b></div>'+
      '<div class="scan-print-grid">'+rows.slice(0,limit).map(printing=>
        '<button class="btn scan-print-choice" data-a="scan-edition" data-id="'+o(printing.id)+'">'+
        '<img src="'+o(Ke(printing).small||Ke(printing).normal)+'" width="54" height="75" loading="lazy" alt="">'+
        '<span>'+o(printing.set.toUpperCase())+' #'+o(printing.collector_number)+'</span></button>').join("")+'</div>'+
      (rows.length>limit?'<button class="btn sm" data-a="scan-more-editions">Show more printings</button>':"")+
      '<button class="btn sm" data-a="scan-use-name">Use card name only</button>'+
      '<button class="link scan-resume" data-a="scan-edition-back">Back to scan match</button>';
  };
  session.renderPrintings=render;
  render();
}
I["scan-more-editions"]=function(){
  if(j?.renderPrintings){j.printingLimit+=18;j.renderPrintings()}
};
I["scan-edition-back"]=function(){
  if(!j?.choosingPrinting)return;
  j.choosingPrinting=null;
  j.renderPrintings=null;
  presentScanChoices(j,j.scanChoices,"Confirm the card");
};
I["scan-use-name"]=function(){
  if(j?.choosingPrinting)Bo(j.choosingPrinting.n);
};
I["scan-edition"]=function({id}){
  const printing=j?.printingRows?.find(row=>row.id===id);
  if(printing&&j.choosingPrinting)Bo(j.choosingPrinting.n,printing);
};
async function scanDeckPhoto(session,file){
  const status=session.el.querySelector("#scst");
  const results=session.el.querySelector("#sccand");
  session.photoMode=true;
  session.photoBusy=true;
  session.photoReady=false;
  session.scanReady=false;
  session.priceResult=null;
  session.priceLooking=false;
  session.pricePicker=null;
  session.suggestedFrame=null;
  stopScanStream(session);
  session.el.querySelector('[data-a="scan-torch"]').hidden=true;
  status.textContent="Reading the photo…";
  results.replaceChildren();
  try{
    const source=await decodeScanPhoto(file);
    try{
      session.matchedPrinting=null;
      const single=source.width/source.height>=.57&&source.width/source.height<=.84;
      session.scanFrame=single?rawScanFrame(source,0,0,source.width,source.height):null;
      session.scanReference=scanFrameThumbnail(session.scanFrame);
      const cards=await queueScanRead(async()=>{
        if(j!==session)return [];
        await Promise.all([os(),cs()]);
        return j===session?readCardPhoto(source,true,session.mode==="detail",scansIntoDeck(session)):[];
      });
      if(j!==session)return;
      if(scansIntoDeck(session)&&cards.some(card=>isTokenOnlyScanTitle(card.n))){
        rejectDeckScan(session,deckTokenMessage);
        return;
      }
      if(cards[0]?.unindexed){
        const row=await findScanReference(cards[0].raw).catch(()=>null);
        if(j!==session||!session.photoMode)return;
        if(row)cards[0]={n:row.card_faces?.find(face=>Ie(face.name)===Ie(cards[0].raw))?.name||row.name,s:1};
        else cards.shift();
      }
      session.photoReady=cards.length>0;
      session.scanReady=session.photoReady;
      status.textContent=cards.length?"Confirm the card from your photo":"No readable card name. Try a closer photo or search by name.";
      if(cards.length){
        if(session.mode==="detail"&&cards.length===1&&cards[0].s===1&&!cards[0].reviewOnly){
          await startScanPrice(session,cards[0].n,session.scanFrame);
          return;
        }
        presentScanChoices(session,cards,"Confirm the card from your photo");
        if(single&&cards.length===1&&cards[0].s===1){
          const match=scanPrintingFromFrame(session,session.scanFrame,cards[0].n).catch(()=>null);
          session.pendingPrinting={name:cards[0].n,match};
          const printing=await match;
          if(j===session&&!session.lookup&&!session.choosingPrinting&&printing){
            if(scansIntoDeck(session)&&isScannedToken(printing))rejectDeckScan(session,deckTokenMessage);
            else{
              session.matchedPrinting=printing;
              presentScanChoices(session,cards,"Matched printing");
            }
          }
        }
      }else results.innerHTML='<button class="link scan-resume" data-a="scan-retry">Use camera</button>';
    }finally{source.close?.()}
  }catch{
    if(j===session){
      status.textContent="Couldn’t read this photo. Try another one or search by name.";
      results.innerHTML='<button class="link scan-resume" data-a="scan-retry">Use camera</button>';
    }
  }finally{session.photoBusy=false}
}
function resumeScan(session,message="Looking for a card name…"){
  if(j!==session||!session?.live||session.lookup)return;
  session.readEpoch={};
  session.replacementRead=null;
  session.readStarted=performance.now();
  session.showedGuide=false;
  session.cropIndex=0;
  session.scanReady=false;
  session.lastScanChoices=null;
  session.lastUnreadName=null;
  session.priceResult=null;
  session.priceLooking=false;
  session.pricePicker=null;
  session.priceRead=null;
  session.extraTitle=null;
  session.priceGapReads=0;
  session.nextExtraLookup=0;
  session.scanChoices=null;
  session.suggestedFrame=null;
  session.matchedPrinting=null;
  session.pendingPrinting=null;
  session.choosingPrinting=null;
  session.renderPrintings=null;
  document.getElementById("scst").textContent=message;
  document.getElementById("sccand").replaceChildren();
  if(!session.busy)scheduleLiveScan(session);
}
I.scanresume=function(){
  if(j?.mode==="deck"&&j.scanChoices?.length===1){
    j.heldScanName=Ie(j.scanChoices[0].n);
    j.clearScanReads=0;
  }
  if(j?.mode==="stack"||j?.mode==="attach"||j&&scansIntoDeck(j)&&!j.scanChoices?.length)j.heldScanName=null;
  resumeScan(j);
};
I["scan-name-search"]=function(data){leaveScannerForSearch(data.n)};
I["scan-change-printing"]=function(data){pickScannedCard(data,true)};
I.scanpick=function(data){pickScannedCard(data)};
function pickScannedCard(data,changePrinting=false){
  const session=j;
  if(!session||session.lookup||session.choosingPrinting||session.mode==="deck"&&ke()>=100)return;
  if(session.mode==="detail"){
    if(session.priceResult||!session.scanChoices?.some(choice=>choice.n===data.n))return;
    startScanPrice(session,data.n,session.suggestedFrame||session.scanFrame);
    return;
  }
  if(!session.scanReady||!session.scanChoices?.some(choice=>choice.n===data.n))return;
  if(scansIntoDeck(session)&&mt.tokens.has(Ie(data.n)))changePrinting=false;
  session.readEpoch={};
  session.replacementRead=null;
  if(!changePrinting&&(session.matchedPrinting||["deck","adder","commander","card"].includes(session.mode))){
    const candidate=session.pendingPrinting;
    if(!session.matchedPrinting&&candidate?.name===data.n){
      session.lookup=true;
      session.el.querySelector("#scst").textContent="Checking printing…";
      const waitMs=scansIntoDeck(session)&&mt.tokens.has(Ie(data.n))?4000:850;
      Promise.race([candidate.match.catch(()=>null),new Promise(resolve=>setTimeout(resolve,waitMs,null))]).then(printing=>{
        if(j!==session)return;
        session.lookup=false;
        Bo(data.n,printing);
      });
    }else Bo(data.n,session.matchedPrinting);
    return;
  }
  session.lookup=true;
  const status=session.el.querySelector("#scst");
  status.textContent="Finding available printings…";
  scanCardLookup(data.n,session).then(async card=>{
    if(j!==session)return;
    if(scansIntoDeck(session)&&isScannedToken(card)){
      session.lookup=false;
      rejectDeckScan(session,deckTokenMessage);
      return;
    }
    const rows=await Ur(card).catch(()=>[]);
    if(j!==session)return;
    session.choosingPrinting=card;
    session.printingRows=rows.filter(row=>row.id&&row.set&&row.name&&Ie(row.name)===Ie(card.n)&&Ke(row).normal&&
      (!scansIntoDeck(session)||!isScannedToken(row)));
    session.printingLimit=18;
    status.textContent=session.printingRows.length?"Choose the artwork on your card":"Printings unavailable";
    scanPrintingChoices(session,card,session.printingRows);
  }).catch(()=>{
    if(j===session)status.textContent="Couldn’t look up that card. Try again.";
  }).finally(()=>{session.lookup=false});
}
function paperCardIdentity(card){
  return exactArtworkPrinting(card?.id)&&typeof card.name==="string"&&!!card.name.trim()&&
    typeof card.type_line==="string"&&!!card.type_line.trim()&&Array.isArray(card.games)&&card.games.includes("paper")&&
    Array.isArray(card.finishes)&&card.finishes.some(finish=>Object.hasOwn(Ne,finish))&&
    (card.card_faces==null||Array.isArray(card.card_faces)&&card.card_faces.every(face=>face&&typeof face.name==="string"));
}
const sn=Object.create(null);
function Io(name){
  if(sn[name])return sn[name];
  const request=Ee("https://api.scryfall.com/cards/named?exact="+encodeURIComponent(name)).then(row=>{
    if(!paperCardIdentity(row)||!importCardKeys(row).includes(importNameKey(name))){
      throw new Error("Exact paper card unavailable");
    }
    const card=Wt(row);
    te[card.s]=card;
    return card;
  });
  sn[name]=request;
  request.catch(()=>{if(sn[name]===request)delete sn[name]});
  return request;
}
function Bo(name,printing){
  const session=j;
  if(!session||!(session.live||session.photoReady)||session.lookup)return;
  const addsToDeck=scansIntoDeck(session);
  if(addsToDeck){
    if(isTokenOnlyScanTitle(name)||isScannedToken(printing)){
      rejectDeckScan(session,deckTokenMessage,name);
      return;
    }
    if(mt.tokens.has(Ie(name))&&!printing){
      rejectDeckScan(session,"A token shares this name. Show the set code and collector number, or search by name.",name);
      if(session.live)session.el.querySelector("#sccand").innerHTML='<button class="link scan-resume" data-a="scanresume">Scan again</button>';
      return;
    }
  }
  let nextScanStatus;
  let tokenRejected=false;
  const deckPrinting=printing?.finishes?.length?Wr(printing,printing.finishes.includes("nonfoil")?"nonfoil":printing.finishes[0]):null;
  session.lookup=true;
  scanCardLookup(name,session).then(card=>{
    if(j!==session||!(session.live||session.photoReady))return;
    if(addsToDeck&&isScannedToken(card)){
      tokenRejected=true;
      return;
    }
    if(session.mode==="commander"){
      const first=Z.cmd[0];
      if(card.legal==="banned"||!(first?card.s!==first.s&&nr(first,card).ok:yt(card))){
        document.getElementById("scst").textContent=card.n+" can’t fill this commander slot. Scan again or search by name.";
        return;
      }
      te[card.s]=card;
      if(deckPrinting)(Z.printings??={})[card.s]=deckPrinting;
      Ba();
      _c(card.s);
      return;
    }
    if(session.mode==="adder"){
      if(session.deck!==E||!document.querySelector(".adder"))return;
      if(ke()>=100||((b.qty[card.s]||0)>=Fe(card))){
        session.el.querySelector("#scst").textContent=ke()>=100?"This deck already has 100 cards.":card.n+" is already in this deck.";
        return;
      }
      te[card.s]=card;
      Oc(card.s,null,deckPrinting);
      Ba();
      const search=document.getElementById("aq");
      if(search&&search.value.trim().length<2)search.dispatchEvent(new Event("input"));
      confirmSuccess(card.n+" added");
      return;
    }
    if(session.mode==="deck"){
      const error=persistScannedCard(session,card,1,deckPrinting);
      if(!error){
        session.lastAdded=card;
        session.el.querySelector('[data-a="scan-undo"]').hidden=false;
      }
      session.heldScanName=Ie(card.n);
      session.clearScanReads=0;
      const message=error||card.n+" saved.";
      if(session.live){
        nextScanStatus=message+" Show the next card.";
      }else{
        session.photoReady=false;
        session.scanReady=false;
        session.el.querySelector("#scst").textContent=message+" Upload another photo or use the camera.";
        session.el.querySelector("#sccand").innerHTML='<button class="link scan-resume" data-a="scan-retry">Use camera</button>';
      }
      return;
    }
    session.lastS=card.s;
    session.lastN=card.n;
    if(session.mode==="detail"||session.mode==="card"){
      Ba();
      ut(card.s,{cameraMatch:true,scanPrinting:printing,scanReference:session.scanReference});
      return;
    }
    if(session.mode==="stack")fs(printing?Wt(printing):card,{quiet:1});
    else is(printing?Wt(printing):card);
    if(!session.live){
      const remaining=session.scanChoices.filter(choice=>Ie(choice.n)!==Ie(name));
      session.choosingPrinting=null;
      session.matchedPrinting=null;
      if(remaining.length){presentScanChoices(session,remaining,"Confirm another card");return}
      Ba();
      return;
    }
    session.heldScanName=Ie(card.n);
    session.clearScanReads=0;
    nextScanStatus=card.n+(session.mode==="stack"?(je().guided?" ready to choose a stack object.":" added to the stack."):" attached to the question.")+" Show the next card.";
  }).catch(()=>{
    if(j!==session||!(session.live||session.photoReady))return;
    document.getElementById("scst").textContent="Couldn’t load "+name+". You can retry or search by name.";
    document.getElementById("sccand").innerHTML='<button class="btn sm" data-a="scanpick" data-n="'+o(name)+'">Retry '+o(name)+'</button>'+(session.scanReady?'<button class="link scan-resume" data-a="scanresume">Scan again</button>':"");
  }).finally(()=>{
    session.lookup=false;
    if(tokenRejected&&j===session){
      rejectDeckScan(session,deckTokenMessage,name);
    }else if(nextScanStatus){
      resumeScan(session,nextScanStatus);
      if(j===session&&session.live&&session.mode!=="deck")
        session.el.querySelector("#sccand").innerHTML='<button class="btn sm scan-resume" data-a="scanresume">Scan another card</button>';
    }
  });
}
let pendingScanRead=Promise.resolve();
function queueScanRead(read){
  const result=pendingScanRead.then(read);
  pendingScanRead=result.catch(()=>{});
  return result;
}
async function readCardPhoto(source,single,allowExtras=false,blockTokens=false){
  const ratio=source.width/source.height;
  if(single&&ratio>=.57&&ratio<=.84){
    let unindexed;
    for(const width of [.74,.48]){
      const canvas=Mo(source,source.width*.072,source.height*.052,source.width*width,source.height*.051,64);
      const {data}=await recognizeScanFrame(Mt,canvas);
      const text=Lo(data.text);
      const options=scanTitleOptions(Ie(text),allowExtras||blockTokens);
      if(data.confidence>=85&&options?.size===1)return [{n:[...options][0],s:1,raw:text}];
      if(allowExtras&&data.confidence>=85&&!options&&Ie(text).length>=3&&text.length<=75&&/[a-z]/.test(Ie(text))){
        if(unindexed&&Ie(text)===Ie(unindexed))return [{raw:text,unindexed:true}];
        unindexed=text;
      }
    }
  }
  const cards=await wu(source);
  if(cards.length||ratio>=.56)return cards;
  // A portrait screenshot may surround the card with controls and unrelated text.
  // Retry isolated title-sized bands and require the player to confirm the match.
  const canvas=document.createElement("canvas");
  for(const top of [.224,.18,.27,.13,.32,.08]){
    for(const width of [.33,.57]){
      const crop=Mo(source,source.width*.19,source.height*top,source.width*width,source.height*.024,64,canvas);
      const {data}=await recognizeScanFrame(Mt,crop);
      const text=Lo(data.text);
      const options=scanTitleOptions(Ie(text),allowExtras||blockTokens);
      if(data.confidence>=65&&options?.size===1)return [{n:[...options][0],s:1,raw:text,reviewOnly:true}];
    }
  }
  return cards;
}
async function decodeScanPhoto(file){
  if(typeof createImageBitmap==="function"){
    try{return await createImageBitmap(file)}catch{}
  }
  const url=URL.createObjectURL(file);
  try{
    return await new Promise((resolve,reject)=>{
      const image=new Image();
      image.onload=()=>resolve(image);
      image.onerror=()=>reject(new Error("Unsupported image format"));
      image.src=url;
    });
  }finally{URL.revokeObjectURL(url)}
}
function ku(file){
  ds(M.base==="scan"?"detail":M.base==="stack"?"stack":"attach",file);
}
var Oo=null;function qo(e,t){var n=Math.min(t,Math.max(t*.7,e.width*1.5)),a=Math.min(n/e.width,2800/e.height),r=Math.max(1,Math.round(e.height*a)),s=Mo(e,0,0,e.width,e.height,r);var worker=Mt;return worker.setParameters({tessedit_pageseg_mode:"11"}).then(function(){return recognizeScanFrame(worker,s,false,true)}).finally(function(){if(Mt===worker)return worker.setParameters({tessedit_pageseg_mode:"7"})}).then(function(i){var l=(i.data.lines||[]).map(function(g){return{t:Lo(g.text),b:g.bbox}}).filter(function(g){return g.t.length>=2&&!/wizards of the coast|illus|\btm\b/i.test(g.t)}),c={},u=l.filter(function(g){return g.t.length<48&&/(creature|artifact|enchantment|instant|sorcery|\bland\b|planeswalker|battle|ature\b)/i.test(g.t)});function d(g){return u.length?u.some(function(w){var k=Math.max(160,w.b.x1-w.b.x0),C=Math.max(k,s.width*.22);return w.b.y0>g.b.y0+4&&g.b.x1>w.b.x0-C*.7&&g.b.x0<w.b.x1+C*.2&&w.b.y0-g.b.y0<C*2}):!0}var f=l.filter(function(g){return u.indexOf(g)<0&&d(g)}),p=f.filter(function(g){return g.t.length>=4}).map(function(g){return g.t});f.forEach(function(g){f.forEach(function(w){if(g!==w){var k=Math.abs(g.b.y0-w.b.y0),C=w.b.x0-g.b.x1;k<=26&&C>=-90&&C<=160&&p.push(g.t+" "+w.t)}})});function y(g,w){var k=To(g,1)[0];k&&k.s>=w&&(!c[k.n]||c[k.n].s<k.s)&&(c[k.n]={n:k.n,s:k.s,raw:g})}p.forEach(function(g){y(g,u.length?.8:.86);var w=g.split(" ");if(w.length>2&&w.length<=10)for(var k=2;k<=Math.min(5,w.length-1);k++)for(var C=0;C+k<=w.length;C++){var x=w.slice(C,C+k).join(" ");x.length>=6&&y(x,.9)}}),Oo=p;var v=Object.keys(c).map(function(g){return c[g]});return v=v.filter(function(g){var w=Ie(g.raw);return!v.some(function(k){var C=Ie(k.raw);return k!==g&&(k.s>=g.s-.02&&Ie(k.n).length>w.length&&Ie(k.n).indexOf(w)>-1||C.length>w.length&&C.indexOf(w)>-1&&Ie(k.n).indexOf(w)>-1)})}),{types:u.length,found:v}})}function wu(e){return qo(e,1400).then(function(t){return t.found.length>=Math.max(1,t.types)?t.found:qo(e,2200).then(function(n){var a={};t.found.concat(n.found).forEach(function(s){(!a[s.n]||a[s.n].s<s.s)&&(a[s.n]=s)});var r=Object.keys(a).map(function(s){return a[s]});return r.filter(function(s){var i=Ie(s.raw);return!r.some(function(l){var c=Ie(l.raw);return l!==s&&(l.s>=s.s-.02&&Ie(l.n).length>i.length&&Ie(l.n).indexOf(i)>-1||c.length>i.length&&c.indexOf(i)>-1&&Ie(l.n).indexOf(i)>-1)})})})}).then(function(t){return t.sort(function(n,a){return a.s-n.s}).slice(0,8)})}function je(){return h.stack||(h.stack={items:[],log:[],ap:"You",players:["You","Opponent 1","Opponent 2","Opponent 3"],pend:null}),h.stack}function us(e){var t=[];return (e?.faces?.some(face=>face.ot)?e.faces.map(face=>face.ot||"").join("\n"):String(e?.ot||"")).split(`
`).forEach(function(n){var a=n.replace(/\([^)]*\)/g,"").trim();!a||a==="//"||(/^(When|Whenever|At)\b/.test(a)?t.push({k:"trig",t:a}):/^([+−\-]?\d+|[+−\-]X|0)\s*:|^[^".]{1,80}:\s/.test(a)&&/\{|Sacrifice|Tap|Pay|Discard|Exile|Remove|Return|^[+−\-]?\d|^[+−\-]X|^0/.test(a.split(":")[0])&&t.push({k:"act",t:a}))}),t}var qa={copy:"Copy",spell:"Spell",trig:"Triggered ability",act:"Activated ability",other:"Other"};function stackAbilities(item){
  const available=item.abilities||us(nn(item.s));
  if((item.kind==="trig"||item.kind==="act")&&!available.some(ability=>ability.k===item.kind&&ability.t===item.txt)){
    return [...available,{k:item.kind,t:item.txt}];
  }
  return available;
}
function simpleStackMana(ability){
  // Recognize complete Oracle templates; never infer mana status from the word “Add” alone.
  return ability.k==="act"&&/^(?:\{T\}|Sacrifice (?:a creature|an artifact)): Add (?:(?:\{[WUBRGC]\})+|one mana of any color(?: in your commander['’]s color identity)?)\.$/i.test(ability.t.trim());
}
function singleFaceLand(card){
  return !!card&&(!card.faces||card.faces.length<=1)&&/\bLand\b/.test((card.tl||"").split(" — ")[0]);
}
function stackEntryCorrection(item){
  if(item.kind==="spell"){
    const card=nn(item.s);
    if(item.landSource||singleFaceLand(card)){
      return "Playing a land is a special action (CR 305.1). Choose an ability from this source or remove this entry.";
    }
  }
  if(simpleStackMana({k:item.kind,t:item.txt}))return "This activated mana ability resolves immediately. Remove the entry from this stack record (CR 605.3b).";
  return "";
}
function stackSpellText(card){
  if(card.faces?.length>1)return "";
  const face=card.faces?.[0];
  return /\b(?:Instant|Sorcery)\b/.test((face?.tl||card.tl||"").split(" — ")[0])?face?.ot||card.ot||"":"";
}
function updateStackOracle(stack,item,card){
  fetchRulesOracle(card).then(current=>{
    if(current.oracleCached||!stack.items.includes(item))return;
    item.abilities=us(current);
    item.spellText=stackSpellText(current);
    item.oracleCheckedAt=Date.now();
    P();
    const select=document.querySelector('select[data-stkab="'+item.id+'"]');
    if(select){
      const other=select.lastElementChild;
      while(select.children.length>2)select.children[1].remove();
      for(const [index,ability] of stackAbilities(item).entries()){
        const mana=simpleStackMana(ability);
        const option=new Option((mana?"Mana ability (resolves immediately)":qa[ability.k])+": "+ability.t.slice(0,80),String(index));
        option.disabled=mana;
        option.selected=item.kind===ability.k&&item.txt===ability.t;
        select.insertBefore(option,other);
      }
    }
    const checks=document.querySelector("#stack-oracle-checks");
    if(checks&&stack.items.at(-1)===item)checks.innerHTML=stackOracleChecks(item);
  });
}
function resetStackPriority(stack,holder=stack.ap){
  stack.priority=stack.players.includes(holder)?holder:stack.ap;
  stack.passes=0;
}
function saveStackView(){P();Qe()}
function guideOptions(values,selected){
  return values.map(value=>'<option'+(value===selected?' selected':'')+'>'+o(value)+'</option>').join("");
}
function playChoices(card){
  const faces=card.faces?.length?card.faces:[card];
  return faces.flatMap((face,index)=>{
    const name=face.n||card.n,choices=[];
    const land=/\bLand\b/.test((face.tl||card.tl||"").split(" — ")[0]);
    if(!land)choices.push({kind:"spell",face:name,txt:"Cast "+name,oracle:face.ot||card.ot||"",back:index>0});
    for(const ability of us({ot:face.ot||card.ot||""})){
      choices.push({kind:ability.k,face:name,txt:ability.t,mana:simpleStackMana(ability)});
    }
    choices.push({kind:"copy",face:name,txt:"Copy on the stack: "+name},
      {kind:"act",face:name,txt:"Other activated ability",custom:true},
      {kind:"trig",face:name,txt:"Other triggered ability",custom:true});
    return choices;
  });
}
function queueGuidedCard(stack,card,choice=null){
  const draft={id:crypto.randomUUID(),s:card.s,name:card.n,choices:playChoices(card),choice,
    ctrl:stack.priority||stack.ap,det:"",targets:"",tg:""};
  (stack.drafts||=[]).push(draft);
}
function guidedDraft(stack,draft){
  const choice=draft.choices[draft.choice];
  return '<section class="box" data-guide-draft="'+o(draft.id)+'"><h3>'+o(draft.name)+'</h3>'+
    '<label>Face and stack object<select class="fin1" data-guide-field="choice"><option value="">Choose the play</option>'+
    draft.choices.map((c,i)=>'<option value="'+i+'"'+(draft.choice===i?' selected':'')+(c.mana?' disabled':'')+'>'+o(c.face+" — "+c.txt+(c.mana?" (resolves immediately)":""))+'</option>').join("")+'</select></label>'+
    (choice?.back?'<p class="credit">Confirm the game permits casting this face.</p>':'')+
    '<label>Controller<select class="fin1" data-guide-field="ctrl">'+guideOptions(stack.players,draft.ctrl)+'</select></label>'+
    '<label>Modes, X or exact custom ability<input class="fin1" data-guide-field="det" value="'+o(draft.det)+'"></label>'+
    '<label>Chosen targets, one per line<textarea class="fin1" data-guide-field="targets" placeholder="Use a distinct name for each target">'+o(draft.targets)+'</textarea></label>'+
    (choice?.kind==="trig"?'<label>Trigger batch<select class="fin1" data-guide-field="tg"><option value="">Individual trigger</option><option value="ordinary"'+(draft.tg==="ordinary"?" selected":"")+'>Same batch: ordinary trigger</option><option value="triggering"'+(draft.tg==="triggering"?" selected":"")+'>Same batch: triggered by another ability triggering</option></select></label>':'')+
    (choice?.kind==="act"||choice?.kind==="trig"?'<label><input type="checkbox" data-guide-field="stackAbility"'+(draft.stackAbility?' checked':'')+'> I checked that this ability uses the stack (CR 605.1a–b).</label>':'')+
    (choice?.back?'<label><input type="checkbox" data-guide-field="castFace"'+(draft.castFace?' checked':'')+'> This face can be cast in this situation.</label>':'')+
    '<button class="btn pri" data-a="guide-place" data-id="'+o(draft.id)+'">Put on stack</button> <button class="btn" data-a="guide-discard" data-id="'+o(draft.id)+'">Discard entry</button></section>';
}
function guidedOutcomeAllowed(stack,resolved){
  const top=stack.items.at(-1);
  if(!top||stack.pend||stack.passes!==stack.players.length||stackEntryCorrection(top))return false;
  const state=EvercraftRulesInteractions.targetState(top.targets);
  return !resolved||(state!=="unchecked"&&state!=="all-illegal");
}
function guidedStack(stack){
  if(!globalThis.EvercraftRulesInteractions?.supports(Q?.R)){
    return '<section class="stk"><h2>Guided stack</h2><p role="status">Guided play needs the reviewed rules edition. Your recorded stack is saved.</p><button class="btn sm" data-a="guide-toggle">Manual mode</button></section>';
  }
  const top=stack.items.at(-1),ready=stack.passes===stack.players.length;
  const targetRows=(top?.targets||[]).map((target,index)=>'<label>'+o(target.label)+'<select class="fin1" data-guide-target="'+index+'">'+
    [["unchecked","Check legality"],["legal","Still legal"],["illegal","Illegal now"],["returned","Left and returned"]].map(([value,label])=>
      '<option value="'+value+'"'+(target.state===value?" selected":"")+'>'+label+'</option>').join("")+'</select></label>').join("");
  const status=stack.pend?stack.pend:ready?(top?"Everyone passed. Check the top object.":"Everyone passed with an empty stack. Advance the step or phase."):"Priority: "+stack.priority+" · "+stack.passes+" of "+stack.players.length+" passed";
  return '<section class="stk guided-stack"><div class="stk-h"><h2>Guided stack</h2><button class="btn sm" data-a="guide-toggle">Manual mode</button></div>'+
    '<label>Active player<select class="fin1" id="stkap">'+guideOptions(stack.players,stack.ap)+'</select></label>'+
    (!stack.items.length&&!stack.drafts?.length&&!stack.passes&&!stack.pend?'<label>Players in turn order<select class="fin1" id="guide-seats">'+[2,3,4,5,6,7,8].map(n=>'<option'+(n===stack.players.length?' selected':'')+'>'+n+'</option>').join("")+'</select></label>':'')+
    '<p role="status">'+o(status)+'</p><div class="racts"><button class="btn" data-a="stkfocus">Add by name</button><button class="btn" data-a="scan" data-m="stack">Scan a source</button></div>'+
    (stack.drafts||[]).map(d=>guidedDraft(stack,d)).join("")+
    (stack.pend?'<button class="btn pri" data-a="stkgo">Checks complete · return priority</button>':
      !ready?'<button class="btn pri" data-a="guide-pass">Pass priority · '+o(stack.priority)+'</button>':
      !top?'<button class="btn pri" data-a="guide-next">Begin next priority window</button>':'')+
    (stack.passes?'<button class="btn sm" data-a="guide-restart">Correct pass sequence</button>':'')+
    (top?'<h3>Top of stack</h3><p>'+o(top.txt)+' · '+o(top.ctrl)+'</p>'+stackOracleChecks(top)+targetRows+
      (top.targets?.length?'<p class="credit">Recheck each original target now. An object that left and returned is ordinarily a new object (CR 400.7, 608.2b).</p>':'')+
      '<button class="btn pri" data-a="stkres"'+(guidedOutcomeAllowed(stack,true)?'':' disabled')+'>Record resolution</button> <button class="btn" data-a="stknonresolve"'+(guidedOutcomeAllowed(stack,false)?'':' disabled')+'>Record without resolving</button>':'')+
    '<ol class="stkl">'+stack.items.slice().reverse().map(item=>'<li><b>'+o(item.face||item.n)+'</b> · '+o(qa[item.kind]||item.kind)+' · '+o(item.ctrl)+'<p>'+o(item.txt)+'</p>'+(item.det?'<p>'+o(item.det)+'</p>':'')+'</li>').join("")+'</ol>'+
    '<div id="stk-order-options">'+stackOrderOptions(stack)+'</div><details><summary>History</summary><ol>'+stack.log.map(entry=>'<li>'+o(entry.t)+'</li>').join("")+'</ol></details></section>';
}
I["guide-toggle"]=()=>{
  const stack=je();
  if(!stack.guided&&!globalThis.EvercraftRulesInteractions?.supports(Q?.R)){A("Guided mode requires the reviewed rules edition. Try again after the rules load.",false);return}
  if(stack.guided&&stack.drafts?.length&&globalThis.EvercraftRulesInteractions?.supports(Q?.R)){A("Place or discard the pending entries first.",false);return}
  stack.guided=!stack.guided;
  resetStackPriority(stack);
  saveStackView();
};
I["guide-pass"]=()=>{
  const stack=je();
  const holder=stack.priority;
  if(!EvercraftRulesInteractions.passPriority(stack))return;
  stack.log.push({at:Date.now(),t:holder+" passed priority."});
  saveStackView();
};
I["guide-next"]=()=>{const stack=je();if(stack.items.length||stack.passes!==stack.players.length)return;
  stack.log.push({at:Date.now(),t:"All players passed with an empty stack; advanced the step or phase."});
  resetStackPriority(stack);saveStackView()};
I["guide-restart"]=()=>{const stack=je();resetStackPriority(stack);saveStackView()};
I["guide-discard"]=({id})=>{const stack=je();stack.drafts=stack.drafts.filter(d=>d.id!==id);saveStackView()};
I["guide-place"]=({id})=>{
  const stack=je(),draft=stack.drafts?.find(d=>d.id===id),choice=draft?.choices[draft.choice];
  if(!choice||choice.mana){A("Choose a spell, copy or nonmana ability first.",false);return}
  if((choice.kind==="act"||choice.kind==="trig")&&!draft.stackAbility){A("Check whether this is a mana ability before placing it.",false);return}
  if(choice.back&&!draft.castFace){A("Confirm permission to cast this face first.",false);return}
  if(choice.custom&&!draft.det.trim()){A("Enter the exact ability first.",false);return}
  if(stack.pend&&choice.kind!=="trig"){A("Finish state-based actions and waiting triggers before taking another action.",false);return}
  if(stack.passes===stack.players.length){A("Finish the priority window or correct the pass sequence first.",false);return}
  if(["spell","act"].includes(choice.kind)&&draft.ctrl!==stack.priority){A("Pass priority to the player taking this action first.",false);return}
  const txt=choice.custom?draft.det.trim():choice.txt;
  if(simpleStackMana({k:choice.kind,t:txt})){A("This mana ability resolves immediately (CR 605.3b).",false);return}
  const targets=draft.targets.split(/\r?\n/).map(label=>label.trim()).filter(Boolean).map(label=>({label,state:"unchecked"}));
  for(const entry of stack.items)for(const target of entry.targets||[])if(target.state!=="returned")target.state="unchecked";
  stack.items.push({id,s:draft.s,n:draft.name,face:choice.face,kind:choice.kind,txt,ctrl:draft.ctrl,det:draft.det,
    targets,spellText:choice.oracle||"",tg:choice.kind==="trig"?draft.tg:null,at:Date.now()});
  stack.drafts=stack.drafts.filter(d=>d.id!==id);
  stack.log.push({at:Date.now(),t:draft.ctrl+" placed "+txt+" on the stack"+(targets.length?" targeting "+targets.map(t=>t.label).join(", "):"")+"."});
  resetStackPriority(stack,stack.priority);
  saveStackView();
};
document.addEventListener("input",event=>{
  const field=event.target.dataset.guideField;
  if(!["targets","det"].includes(field))return;
  const draft=je().drafts?.find(d=>d.id===event.target.closest("[data-guide-draft]")?.dataset.guideDraft);
  if(draft){draft[field]=event.target.value;P()}
});
document.addEventListener("change",event=>{
  const field=event.target.dataset.guideField,stack=h.stack;
  if(!stack?.guided)return;
  if(event.target.id==="guide-seats"&&!stack.items.length&&!stack.drafts?.length){
    const count=Number(event.target.value);
    if(!Number.isInteger(count)||count<2||count>8)return;
    stack.players=Array.from({length:count},(_,i)=>i?"Opponent "+i:"You");
    if(!stack.players.includes(stack.ap))stack.ap=stack.players[0];
    resetStackPriority(stack);saveStackView();return;
  }
  if(event.target.hasAttribute("data-guide-target")){
    const target=stack.items.at(-1)?.targets?.[Number(event.target.dataset.guideTarget)];
    if(target){target.state=event.target.value;saveStackView()}return;
  }
  if(!["choice","ctrl","tg","stackAbility","castFace"].includes(field))return;
  const draft=stack.drafts?.find(d=>d.id===event.target.closest("[data-guide-draft]")?.dataset.guideDraft);
  if(!draft)return;
  if(field==="choice"){
    draft.choice=event.target.value===""?null:Number(event.target.value);
    draft.stackAbility=false;draft.castFace=false;draft.tg="";draft.targets="";draft.det="";
  }else if(field==="stackAbility"||field==="castFace")draft[field]=event.target.checked;
  else draft[field]=event.target.value;
  saveStackView();
});
function fs(card,options={}){
  te[card.s]=te[card.s]||card;
  const stack=je();
  if(stack.guided){
    queueGuidedCard(stack,card);saveStackView();return;
  }
  const item={id:"e"+Date.now().toString(36)+Math.random().toString(36).slice(2,5),
    s:card.s,n:card.n,kind:"spell",txt:"Cast "+card.n,abilities:us(card),
    landSource:singleFaceLand(card),spellText:stackSpellText(card),ctrl:stack.ap,det:"",tg:null,at:Date.now()};
  stack.items.push(item);
  stack.log.push({at:Date.now(),t:"Put on the stack: "+item.n+" (spell, "+item.ctrl+")"});
  P();
  Qe();
  updateStackOracle(stack,item,card);
  if(!options.quiet)A("Added "+o(card.n)+" to the top of the stack. Change it to a specific ability below if needed.",false);
}
function stackOracleChecks(item){
  return Cu(item).map(text=>'<p class="warn sm2">Pause: '+o(text)+"</p>").join("");
}
function Cu(item){
  const text=item.kind==="spell"?item.spellText||"":item.txt||"";
  const checks=[];
  const correction=stackEntryCorrection(item);
  if(correction)checks.push(correction);
  if(/\btargets?\b/i.test(text))checks.push(item.det?"Recheck the recorded targets now (CR 608.2b).":"Record the chosen targets and check which are still legal (CR 608.2b).");
  if(/\{x\}/i.test(text))checks.push("Check how X was defined when this went on the stack (CR 107.3, 601.2b).");
  if(/^(?:when|whenever|at)\b[^,]*,\s*if\b/i.test(text)){
    checks.push("Check the intervening condition again as the ability would resolve (CR 603.4, 608.2a).");
  }
  return checks;
}
function Da(){var e=je();if(e.guided)return guidedStack(e);var t=e.items.slice().reverse(),n=t[0];return'<div class="stk"><button class="btn sm" data-a="guide-toggle">Guided mode</button><div class="stk-h"><h2 class="vh2">The stack <span class="n">'+e.items.length+'</span></h2><label class="sortsel"><span>Active player</span><select id="stkap">'+e.players.map(function(r){return"<option"+(r===e.ap?" selected":"")+">"+o(r)+"</option>"}).join("")+'</select></label></div><div class="racts"><button class="btn" data-a="scan" data-m="stack">'+m.cam+'Scan to the stack</button><button class="btn" data-a="stkfocus">'+m.search+"Add by name</button></div>"+(e.pend?'<div class="fu"><p><b>Paused:</b> '+o(e.pend)+'</p><div class="prow"><button class="btn sm" data-a="stkfocus">Add a trigger or response</button><button class="btn sm pri" data-a="stkgo">Continue to priority</button></div></div>':"")+(n?'<div class="next"><p class="ans-k">Top of stack</p><p><b>'+o(n.n)+"</b> is next to check: "+o(qa[n.kind].toLowerCase())+" controlled by "+o(n.ctrl)+" (CR 405.5, 608.1).</p>"+'<div id="stack-oracle-checks">'+stackOracleChecks(n)+"</div>"+'<p class="credit">When every player passes in succession, resolve only the top object (CR 117.4). Record what happened after checking legality and choices. Before priority returns, put newly triggered abilities on the stack (CR 117.5, 603.3).</p><div class="prow"><button class="btn pri grow" data-a="stkres"'+(e.pend||stackEntryCorrection(n)?" disabled":"")+'>Record resolution of '+o(n.n)+'</button><button class="btn sm" data-a="stknonresolve"'+(e.pend||stackEntryCorrection(n)?" disabled":"")+'>Record without resolving</button></div></div>':'<p class="hint">The stack is empty. Scan or add the oldest spell or ability first; each new entry goes on top (CR 405.2).</p>')+'<ol class="stkl">'+t.map(function(r,s){var l=stackAbilities(r);return'<li class="'+(s===0?"top":"")+'" data-sid="'+r.id+'"><div class="stk-r"><button type="button" class="stk-grip ib sm" data-stkdrag="'+r.id+'" aria-label="Drag to reorder '+o(r.n)+'">'+m.grip+'</button><span class="pos n">'+(t.length-s)+'</span><span class="fr-t"><b>'+o(r.n)+"</b><small>"+o(qa[r.kind])+" \xB7 "+o(r.ctrl)+(s===0?" \xB7 top":"")+'</small></span><button class="ib sm" data-a="stkmv" data-id="'+r.id+'" data-d="1" aria-label="Move up"'+(s===0?" disabled":"")+">"+m.down.replace("<svg",'<svg style="transform:rotate(180deg)"')+'</button><button class="ib sm" data-a="stkmv" data-id="'+r.id+'" data-d="-1" aria-label="Move down"'+(s===t.length-1?" disabled":"")+">"+m.down+'</button><button class="ib sm" data-a="stkdel" data-id="'+r.id+'" aria-label="Remove">'+m.x+'</button></div><label class="sortsel"><span class="vh">What is on the stack</span><select data-stkab="'+r.id+'"><option value="spell"'+(r.kind==="spell"?" selected":"")+">Cast "+o(r.n)+" (spell)</option>"+l.map(function(c,u){return'<option value="'+u+'"'+(r.txt===c.t?" selected":"")+(simpleStackMana(c)?" disabled":"")+">"+o(simpleStackMana(c)?"Mana ability (resolves immediately)":qa[c.k])+": "+o(c.t.length>80?c.t.slice(0,77)+"\u2026":c.t)+"</option>"}).join("")+'<option value="other"'+(["other","copy"].includes(r.kind)?" selected":"")+'>Other ability or copy (describe below)</option></select></label><p class="stk-t">'+o(r.txt)+'</p><div class="prow"><label class="sortsel"><span class="vh">Controller</span><select data-stkctrl="'+r.id+'">'+e.players.map(function(c){return"<option"+(c===r.ctrl?" selected":"")+">"+o(c)+"</option>"}).join("")+'</select></label><input class="fin1" data-stkdet="'+r.id+'" value="'+o(r.det)+'" placeholder="Targets, X, modes, choices"></div><label class="tgl"><input type="checkbox" data-stktg="'+r.id+'"'+(r.kind==="trig"?(r.tg?" checked":""):" disabled")+"> Triggered before the same priority check</label>"+ (r.kind==="trig"&&r.tg?
  '<label class="sortsel"><span>Trigger condition</span><select data-stkgroup="'+r.id+'"><option value="">Choose</option><option value="ordinary"'+(r.tg==="ordinary"?" selected":"")+'>Another game event</option><option value="triggering"'+(r.tg==="triggering"?" selected":"")+'>Another ability triggering</option></select></label>':"")+"</li>"}).join("")+"</ol>"+'<div id="stk-order-options">'+stackOrderOptions(e)+'</div><details class="hist"><summary><b>Reconstruct what happened</b> <small>'+e.log.length+" steps</small></summary><ol>"+e.log.map(function(r){return"<li><small>"+o(new Date(r.at).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",second:"2-digit",timeZone:"America/Chicago"}))+" CT</small> "+o(r.t)+"</li>"}).join("")+"</ol>"+(e.items.length?'<p class="credit">Read the stack from the bottom up for the order things were put on it: '+o(e.items.map(function(r,s){return s+1+". "+r.n}).join(", "))+".</p>":"")+"</details>"+(e.items.length||e.log.length?'<button class="btn sm" data-a="stkclear">Clear the stack and history</button>':"")+"</div>"}const stackOrderLimit=12;
function stackOrderPreview(items){
  const orders=[];
  const remaining=items.slice();
  const order=[];
  function visit(){
    if(!remaining.length){orders.push(order.slice());return;}
    for(let i=0;i<remaining.length&&orders.length<stackOrderLimit;i++){
      const [item]=remaining.splice(i,1);
      order.push(item);
      visit();
      order.pop();
      remaining.splice(i,0,item);
    }
  }
  visit();
  return orders;
}
function jo(items,stack){
  const checks=globalThis.EvercraftRulesInteractions;
  if(!checks?.supports(Q?.R))return {error:"Legal orders need the reviewed rules edition."};
  const groups=checks.triggerGroups(items,stack.players,stack.ap);
  if(!groups)return {error:"Choose the trigger condition for every marked ability."};
  const indexes=items.map(item=>stack.items.indexOf(item));
  if(indexes.some((index,position)=>index!==indexes[0]+position)){
    return {error:"Marked triggers must form one uninterrupted batch. Keep spells and responses outside the batch."};
  }
  let count=1n;
  let orders=[[]];
  for(const group of groups){
    for(let i=2;i<=group.length;i++)count*=BigInt(i);
    const previews=stackOrderPreview(group);
    const combined=[];
    for(const prefix of orders){
      for(const suffix of previews){
        combined.push(prefix.concat(suffix));
        if(combined.length===stackOrderLimit)break;
      }
      if(combined.length===stackOrderLimit)break;
    }
    orders=combined;
  }
  return{groups,orders,count,start:indexes[0]};
}
function refreshStackOrderOptions(){
  const output=document.getElementById("stk-order-options");
  if(!output||M.base!=="stack")return;
  const options=stackOrderOptions(je());
  if(output.innerHTML!==options)output.innerHTML=options;
}
function stackOrderOptions(stack){
  const marked=stack.items.filter(item=>item.kind==="trig"&&item.tg);
  return marked.length>1?Eu(marked):"";
}
function Eu(e){var t=je(),n=jo(e,t),a=n.count;if(n.error)return '<p class="fixmsg">'+o(n.error)+"</p>";return'<div class="ords"><h3 class="h3">Legal orders for the '+e.length+" simultaneous triggers</h3><p>"+o(n.groups.map(function(r){return r[0].ctrl+" puts "+r.length+" on the stack"}).join(", then "))+'. Within each pass, controllers place abilities in turn order from the active player. Abilities triggered by another ability triggering use the second pass (CR 603.3b, 101.4). <b class="n">'+a+"</b> legal order"+(a===1n?"":"s")+'.</p><ol class="ordl">'+n.orders.map(function(r,s){return'<li><button class="btn sm" data-a="stkord" data-i="'+s+'">Use</button> Top first: '+o(r.slice().reverse().map(function(i){return i.n}).join(" \u2192 "))+"</li>"}).join("")+"</ol>"+(a>BigInt(stackOrderLimit)?'<p class="credit">Showing '+stackOrderLimit+' of '+a+".</p>":"")+"</div>"}function Qe(){var e=document.getElementById("rbody");e&&(R.mode==="stack"||M.base==="stack")&&(e.innerHTML=Da(),ps())}I.stkfocus=function(){var e=document.getElementById("rq");e&&(e.focus(),e.scrollIntoView({block:"center"}))};
function recordStackOutcome(resolved){
  const stack=je();
  if(stack.pend||!stack.items.length||stack.guided&&!guidedOutcomeAllowed(stack,resolved))return;
  if(stackEntryCorrection(stack.items.at(-1)))return;
  const item=stack.items.pop();
  stack.log.push({at:Date.now(),t:(resolved?"Recorded resolution of ":"Recorded removal without resolving: ")+item.n+
    (item.det?" ("+item.det+")":"")});
  if(stack.guided){resetStackPriority(stack);for(const target of stack.items.at(-1)?.targets||[])if(target.state!=="returned")target.state="unchecked"}
  stack.pend="Check state-based actions and put any waiting triggers on the stack before the active player gets priority (CR 117.5, 603.3).";
  P();
  Qe();
}
I.stkres=()=>recordStackOutcome(true);
I.stknonresolve=()=>recordStackOutcome(false);
I.stkgo=function(){var e=je();e.pend=null;if(e.guided)resetStackPriority(e);P();Qe()},I.stkdel=function(e){var t=je(),n=t.items.findIndex(function(r){return r.id===e.id});if(!(n<0)){var a=t.items.splice(n,1)[0];t.log.push({at:Date.now(),t:"Removed "+a.n}),P(),Qe()}},I.stkmv=function(e){var t=je(),n=t.items.findIndex(function(s){return s.id===e.id}),a=n+ +e.d;if(!(n<0||a<0||a>=t.items.length)){var r=t.items[n];t.items[n]=t.items[a],t.items[a]=r,t.log.push({at:Date.now(),t:"Moved "+r.n+(e.d>0?" up":" down")}),P(),Qe()}},I.stkclear=function(){h.stack=null,je(),P(),Qe()},I.stkord=async function(action){
  const stack=je();
  const batch=()=>stack.items.filter(item=>item.kind==="trig"&&item.tg);
  const preview=jo(batch(),stack).orders?.[+action.i];
  if(!preview)return;
  try{await loadRulesIndex()}catch{return}
  if(M.base!=="stack"||je()!==stack)return;
  const current=jo(batch(),stack);
  const order=current.orders?.[+action.i];
  if(!order||order.some((item,index)=>item!==preview[index])||order.length!==preview.length){
    Qe();
    return;
  }
  stack.items.splice(current.start,order.length,...order);
  order.forEach(item=>{item.tg=null});
  stack.log.push({at:Date.now(),t:"Ordered simultaneous triggers (bottom to top): "+order.map(item=>item.n).join(", ")});
  P();
  Qe();
};
document.addEventListener("change",function(e){var t=e.target;if(t.dataset){var n=h.stack;if(n){if(t.id==="stkap"){n.ap=t.value;if(n.guided)resetStackPriority(n);P();Qe();return}var a=t.dataset.stkab||t.dataset.stkctrl||t.dataset.stktg||t.dataset.stkgroup;if(!(!a&&!t.dataset.stkdet)){var r=n.items.filter(function(l){return l.id===(a||t.dataset.stkdet)})[0];if(r){if(t.dataset.stkab){var priorText=r.txt,priorKind=r.kind,abilities=stackAbilities(r);r.abilities=abilities;if(t.value==="spell")r.kind="spell",r.txt="Cast "+r.n;else if(t.value==="other")r.kind="other",r.txt="Other ability or copy of "+r.n;else{var i=abilities[+t.value];if(!i||simpleStackMana(i))return;r.kind=i.k,r.txt=i.t}if(r.kind!=="trig"||priorKind!==r.kind||priorText!==r.txt)r.tg=null;n.log.push({at:Date.now(),t:r.n+" is now: "+r.txt.slice(0,80)})}t.dataset.stkctrl&&(r.ctrl=t.value),t.dataset.stktg&&(r.tg=t.checked&&r.kind==="trig"?1:null),t.dataset.stkgroup&&r.tg&&(r.tg=t.value||1),t.dataset.stkdet!=null&&t.dataset.stkdet&&(r.det=t.value,n.log.push({at:Date.now(),t:"Details for "+r.n+": "+r.det})),P(),Qe()}}}}});function ps(){
  const list=document.querySelector("ol.stkl");
  if(!list||list.dataset.boundDrag)return;
  list.dataset.boundDrag="1";
  list.addEventListener("pointerdown",event=>{
    const handle=event.target.closest("[data-stkdrag]");
    const row=handle?.closest("li");
    if(!row||event.button||list.querySelector(".dragging"))return;
    event.preventDefault();
    const pointerId=event.pointerId;
    // Capture on the list because moving the grip’s row can drop its capture.
    list.setPointerCapture(pointerId);
    row.classList.add("dragging");
    function move(event){
      if(event.pointerId!==pointerId)return;
      const target=document.elementFromPoint(event.clientX,event.clientY)?.closest("ol.stkl > li");
      if(!target||target===row||target.parentNode!==list)return;
      const bounds=target.getBoundingClientRect();
      list.insertBefore(row,event.clientY<bounds.top+bounds.height/2?target:target.nextSibling);
    }
    function finish(event){
      if(event.pointerId!==pointerId)return;
      row.classList.remove("dragging");
      list.removeEventListener("pointermove",move);
      list.removeEventListener("pointerup",finish);
      list.removeEventListener("lostpointercapture",finish);
      if(event.type==="pointerup"){
        const stack=je();
        const items=new Map(stack.items.map(item=>[item.id,item]));
        const order=Array.from(list.children).map(item=>item.dataset.sid).reverse();
        if(order.some((id,index)=>id!==stack.items[index]?.id)){
          stack.items=order.map(id=>items.get(id)).filter(Boolean);
          stack.log.push({at:Date.now(),t:"Reordered the stack (drag)"});
          P();
        }
      }
      Qe();
    }
    list.addEventListener("pointermove",move);
    list.addEventListener("pointerup",finish);
    list.addEventListener("lostpointercapture",finish);
  });
}function ja(){
  if(M.base==="scan")R.mode="scan";
  xo();
  warmToolsScanner();
  if(M.base==="stack")ps();
}Me.rules=ja,Me.ask=ja,Me.stack=ja,Me.scan=ja,I.dupopen=function(e){var t=e.s;F[t]&&(b.scroll.list=re(),Ji("list",t))},I.keepone=function(e){var t=e.s,n=F[t];if(n){var a=Fe(n),r=b.qty[t]||0;r<=a||pr(t,a,"Kept "+(a===1?"one copy":a+" copies")+" of "+o(n.n)+" \xB7 "+Ut(ke()-(r-a)))}};var _={st:"idle",err:"",byCard:{},info:{},seq:0,searchedArtwork:new Set()};(function(){try{var e=JSON.parse(localStorage.getItem("ec5tok")||"{}");_.byCard=e.b||{},_.info=e.i||{}}catch(t){}})();function Po(){try{localStorage.setItem("ec5tok",JSON.stringify({b:_.byCard,i:_.info}))}catch(e){}}function Pa(e){return e.oid||"n:"+e.n}function ms(){return Pt().filter(function(e){return(b.qty[e.s]||0)>0})}function cacheTokenParts(card,raw){
  _.byCard[Pa(card)]=(raw.all_parts||[])
    .filter(part=>part.component==="token"&&part.id!==raw.id)
    .map(part=>({id:part.id,n:part.name,tl:part.type_line}));
}
function warmTokenArtwork(){
  if(navigator.connection?.saveData)return;
  const tokens=on().slice(0,12);
  Zn(tokens.map(({info})=>info.normal||info.small),true);
  Zn(tokens.map(({info})=>info.reverse?.art));
}
async function Ro(force){
  const cards=ms();
  const unknown=cards.filter(card=>force||!_.byCard[Pa(card)]);
  const missingTokens=()=>[...new Set(cards.flatMap(card=>(_.byCard[Pa(card)]||[])
    .map(part=>part.id).filter(id=>!_.info[id])))];
  const collection=identifiers=>Ee("https://api.scryfall.com/cards/collection",{
    method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},
    body:JSON.stringify({identifiers})
  });
  const sequence=++_.seq;
  const missingArtwork=()=>on().map(({info})=>info).filter(token=>
    !token.normal&&!token.small&&!token.copy&&!token.selfCopy&&(force||!_.searchedArtwork.has(kt(token))));
  if(!unknown.length&&!missingTokens().length&&!missingArtwork().length){_.st="ready";return}
  _.st="loading";
  _.err="";
  const requested=new Set();
  async function fetchTokenRecords(){
    const ids=missingTokens().filter(id=>!requested.has(id));
    for(let i=0;i<ids.length;i+=75){
      if(sequence!==_.seq)return;
      const batch=ids.slice(i,i+75);
      batch.forEach(id=>requested.add(id));
      const response=await collection(batch.map(id=>({id})));
      (response.data||[]).forEach(card=>No(card));
      if(sequence===_.seq&&M.base==="list"){warmTokenArtwork();zn()}
    }
  }
  try{
    await fetchTokenRecords();
    for(let i=0;i<unknown.length;i+=75){
      if(sequence!==_.seq)return;
      const batch=unknown.slice(i,i+75);
      const response=await collection(batch.map(card=>card.oid?{oracle_id:card.oid}:{name:card.n}));
      const matches=new Map((response.data||[]).flatMap(raw=>[[raw.oracle_id,raw],["n:"+raw.name,raw]]));
      for(const card of batch){
        const raw=matches.get(Pa(card));
        if(raw)cacheTokenParts(card,raw);
      }
    }
    await fetchTokenRecords();
    // A producer can have incomplete links. Only borrow art for an exact rules match.
    const unresolved=missingArtwork();
    const names=[...new Set(unresolved.map(token=>token.n))];
    for(let i=0;i<names.length;i+=6){
      if(sequence!==_.seq)return;
      const batch=names.slice(i,i+6);
      const keys=new Set(unresolved.filter(token=>batch.includes(token.n)).map(kt));
      const exactNames=batch.map(name=>'!"'+name.replace(/["\\]/g,"")+'"').join(" or ");
      const query=encodeURIComponent("t:token ("+exactNames+")");
      const response=await Ee("https://api.scryfall.com/cards/search?unique=cards&q="+query);
      for(const card of response.data||[])No(card,keys);
      for(const key of keys)_.searchedArtwork.add(key);
    }
    if(sequence===_.seq){_.st="ready";Po();warmTokenArtwork();zn()}
  }catch(error){
    if(sequence===_.seq){_.st="error";_.err=error?.message||"Scryfall didn’t answer";zn()}
  }
}
function No(card,wanted){
  const front=card.card_faces&&!card.image_uris?card.card_faces[0]:card;
  const images=Ke(card);
  const fallback=card.id&&card.image_status!=="missing"?{small:We(card.id,"small"),normal:We(card.id,"normal")}:{};
  const info={id:card.id,n:card.name,tl:card.type_line,ot:front.oracle_text||"",
    pt:front.power!=null&&front.power!==""?front.power+"/"+front.toughness:"",
    colors:(card.colors||front.colors||[]).slice(),small:images.small||fallback.small||"",
    normal:images.normal||fallback.normal||"",uri:card.scryfall_uri,artist:card.artist||""};
  const reverse=card.card_faces?.[1];
  if(reverse?.image_uris&&(reverse.image_uris.normal||reverse.image_uris.small)){
    info.frontName=front.name;
    info.reverse={name:reverse.name,art:reverse.image_uris.normal||reverse.image_uris.small,small:reverse.image_uris.small};
  }
  if(card.card_faces?.length>1&&card.card_faces.every(face=>/Aura Role/.test(face.type_line))){
    info.roles=card.card_faces.map(face=>({...info,id:card.id+"-"+nt(face.name),n:face.name,
      tl:face.type_line,ot:face.oracle_text||"",small:face.image_uris?.small||info.small,
      normal:face.image_uris?.normal||info.normal,artist:face.artist||info.artist,role:true}));
  }
  if(!wanted||wanted.has(kt(info))||info.roles?.some(role=>wanted.has(kt(role))))_.info[card.id]=info;
}
function Su(token){
  const records=Object.values(_.info);
  if(token.role){
    const matchingFace=records.flatMap(candidate=>candidate.roles||[]).find(face=>face.n===token.n&&(face.normal||face.small));
    if(matchingFace)return matchingFace;
  }
  const key=kt(token);
  return records.find(candidate=>(candidate.normal||candidate.small)&&kt(candidate)===key)||null;
}
function tokenCopyForCatalog(token){
  return token.n==="Copy"&&_t(token.tl)===_t("Token")?{...token,...dynamicTokenCopy()}:token;
}
function on(){
  const entries=new Map();
  function add(token,producer){
    // A variable copy has no specific token for the player to bring.
    if(token.copy)return;
    const key=kt(token);
    if(!entries.has(key))entries.set(key,{id:token.id||"ot:"+key,info:token,by:[]});
    else if((token.normal||token.small)&&!entries.get(key).info.normal&&!entries.get(key).info.small){
      entries.get(key).info=token;
      entries.get(key).id=token.id||"ot:"+key;
    }
    const sources=entries.get(key).by;
    if(!sources.includes(producer))sources.push(producer);
  }
  for(const card of ms()){
    const fallback=ir(Ws(card));
    const roles=fallback.filter(token=>token.role);
    const resolvedRoles=new Set();
    let hasPrintedSelfCopy=false;
    for(const part of _.byCard[Pa(card)]||[]){
      const catalogToken=_.info[part.id];
      if(!catalogToken&&fallback.some(token=>token.n===part.n&&_t(token.tl)===_t(part.tl)))continue;
      const info=tokenCopyForCatalog(catalogToken||{id:part.id,n:part.n,tl:part.tl,pt:"",colors:[],ot:""});
      if(info.n===card.n&&fallback.some(token=>token.selfCopy))hasPrintedSelfCopy=true;
      if(roles.length&&/Aura Role/.test(info.tl)&&info.n.includes(" // ")){
        for(const face of info.roles||[]){
          if(roles.some(role=>role.n===face.n)){
            add(face,card.n);
            resolvedRoles.add(face.n);
          }
        }
      }else add(info,card.n);
    }
    for(const token of fallback){
      if(token.selfCopy&&hasPrintedSelfCopy)continue;
      if(!token.role||!resolvedRoles.has(token.n))add(Su(token)||token,card.n);
    }
  }
  return [...entries.values()].sort((a,b)=>String(a.info.n).localeCompare(b.info.n)||
    String(a.info.pt).localeCompare(b.info.pt)||_t(a.info.tl).localeCompare(_t(b.info.tl)));
}
function Fo(e){var t={W:"White",U:"Blue",B:"Black",R:"Red",G:"Green"};return(e||[]).map(function(n){return t[n]||n}).join(", ")}function _o(token){
  return '<div class="tk-ph" role="img" aria-label="'+o(token.n)+' token, image unavailable"><span class="tk-ph-n">'+
    o(token.n)+'</span>'+(token.pt?'<span class="n">'+o(token.pt)+'</span>':"")+'</div>';
}
function tokenArtworkMarkup(url,name,fallback){
  return '<img src="'+o(url)+'" alt="'+o(name)+' token" width="488" height="680" loading="'+(readyArtwork.has(url)?"eager":"lazy")+
    '" decoding="async"'+(fallback&&fallback!==url?' data-token-fallback="'+o(fallback)+'"':"")+'>';
}
function xu(entry){
  const token=entry.info, url=token.normal||token.small;
  const name=o(token.n), stats=token.pt?' <span class="n">'+o(token.pt)+'</span>':"";
  const reverse=token.reverse&&url?'<button class="btn sm" data-a="flip-token" data-face="front" data-front="'+o(url)+
    '" data-front-name="'+o(token.frontName||token.n)+'" data-front-small="'+o(token.small||"")+
    '" data-reverse="'+o(token.reverse.art)+'" data-reverse-small="'+o(token.reverse.small||"")+
    '" data-reverse-name="'+o(token.reverse.name)+'" aria-pressed="false">Other face</button>':"";
  return '<li class="tk" data-token-name="'+name+'" data-token-stats="'+o(token.pt||"")+'"><span class="tk-img"'+
    (url?' data-lb role="button" tabindex="0" aria-label="Enlarge '+name+' token"':"")+'>'+
    (url?tokenArtworkMarkup(url,token.frontName||token.n,token.small):_o(token))+
    '</span><div class="tk-t"><b>'+(token.uri?'<a ' + externalHref(token.uri,scryfallHosts) + ' target="_blank" rel="noopener noreferrer" aria-label="'+
    name+' token on Scryfall">'+name+'</a>':name)+stats+'</b>'+reverse+'</div></li>';
}
function zo(section=document.getElementById("sec-Tokens")){
  section?.querySelectorAll(".tk-img img,.tokc img").forEach(image=>{
    if(image.dataset.tke)return;
    image.dataset.tke="1";
    function unavailable(){
      if(image.dataset.tokenFallback){
        const fallback=image.dataset.tokenFallback;
        delete image.dataset.tokenFallback;
        image.loading="eager";
        image.src=fallback;
        return;
      }
      const holder=image.parentElement,row=image.closest(".tk");
      if(!holder)return;
      const placeholder=_o({n:image.alt.replace(/ token$/,"")||row?.dataset.tokenName||"Token",pt:row?.dataset.tokenStats});
      if(!row){image.insertAdjacentHTML("beforebegin",placeholder);image.remove();return}
      holder.innerHTML=placeholder;
      for(const key of ["data-lb","role","tabindex","aria-label"])holder.removeAttribute(key);
    }
    image.addEventListener("error",unavailable);
    if(image.complete&&!image.naturalWidth)unavailable();
  });
}
I["flip-token"]=async function(data,button){
  const row=button.closest(".tk"),holder=row.querySelector(".tk-img");
  const back=data.face==="front",name=back?data.reverseName:data.frontName;
  if(button.disabled)return;
  button.disabled=true;
  try{
    const fallback=back?data.reverseSmall:data.frontSmall;
    const url=await decodedFaceArtwork(back?data.reverse:data.front,fallback);
    await animateCardTurn(holder,()=>button.isConnected,()=>{
      holder.innerHTML=tokenArtworkMarkup(url,name,fallback);
      holder.setAttribute("data-lb","");
      holder.setAttribute("role","button");
      holder.setAttribute("tabindex","0");
      holder.setAttribute("aria-label","Enlarge "+name+" token");
      button.dataset.face=back?"reverse":"front";
      button.setAttribute("aria-pressed",String(back));
      button.textContent=back?"Front face":"Other face";
      zo(row);
    });
  }catch{
    if(button.isConnected)A("Couldn’t load the other token face. Tap again to retry.",false);
  }finally{button.disabled=false}
};
function Ho(){if(!E)return"";var e=on(),t=_.st==="loading"&&!e.length?'<p class="tk-wait" role="status"><span class="spin" aria-hidden="true"></span>Finding the tokens your cards make, from Scryfall and Oracle text\u2026</p>':_.st==="error"&&!e.length?'<p class="tk-wait err" role="alert">'+o(_.err)+'. Your list is safe. Tokens from rules text are shown when we can read them. <button class="btn sm" data-a="tkretry">Retry</button></p>':e.length?'<ul class="tk-grid">'+e.map(xu).join("")+"</ul>"+(_.st==="error"?'<p class="tk-wait err">'+o(_.err)+' Some images may be missing. <button class="btn sm" data-a="tkretry">Retry</button></p>':""):"";return'<section class="dsec tok" id="sec-Tokens"><div class="dsec-hr"><div class="dsec-h static"><h2>Tokens</h2><span class="c n">'+e.length+'</span></div></div>'+t+"</section>"}function zn(){var e=document.getElementById("sec-Tokens");if(e&&M.base==="list"){var t=document.createElement("div");t.innerHTML=Ho(),e.replaceWith(t.firstChild),zo(t.firstChild||document.getElementById("sec-Tokens"));var n=document.querySelector('[data-cnt="Tokens"]');n&&(n.textContent=on().length)}M.base==="play"&&refreshPlaytestTokens()}
let cancelPlaytestTokenSearch;
function Uo(){
  const input=document.getElementById("tkq");
  const results=document.getElementById("tkres");
  if(!input||!results||input._b)return;
  input._b=true;
  let timer,request;
  function cancel(){
    clearTimeout(timer);
    request?.abort();
    request=null;
  }
  cancelPlaytestTokenSearch=cancel;
  input.addEventListener("input",()=>{
    cancel();
    results.replaceChildren();
    const query=input.value.trim();
    if(query.length<2)return;
    timer=setTimeout(async()=>{
      if(!input.isConnected)return;
      const controller=new AbortController();
      request=controller;
      const isCurrent=()=>request===controller&&input.isConnected;
      results.innerHTML='<li class="mut" role="status"><span class="spin" aria-hidden="true"></span>Searching tokens…</li>';
      try{
        const url="https://api.scryfall.com/cards/search?unique=cards&order=name&q="+encodeURIComponent("t:token "+query);
        const response=await Ee(url,{signal:controller.signal});
        if(!isCurrent())return;
        const matches=(response.data||[]).slice(0,8);
        matches.forEach(No);
        results.innerHTML=matches.length?matches.map(card=>{
          const entry=_.info[card.id];
          return '<li><button class="frow" data-a="tkadd" data-id="'+o(card.id)+'"><span class="fr-t"><b>'+o(entry.n)+
            (entry.pt?' <span class="n">'+o(entry.pt)+"</span>":"")+"</b><small>"+o(entry.tl)+" · "+o(String(card.set).toUpperCase())+
            "</small></span>"+m.plus+"</button></li>";
        }).join(""):'<li class="mut">No token matches “'+o(query)+'”.</li>';
      }catch(error){
        if(isCurrent())results.innerHTML='<li class="err">'+o(error.message||"Scryfall didn’t answer")+
          ' <button class="btn sm" data-a="tkqretry">Retry</button></li>';
      }finally{
        if(request===controller)request=null;
      }
    },250);
  });
}
I.tkretry=function(){Ro(!0),zn()},I.tkqretry=function(){var e=document.getElementById("tkq");e&&e.dispatchEvent(new Event("input"))},I.tkadd=function(e){var t=_.info[e.id];if(t&&M.base==="play"){S.toks.push(t.id),Po(),typeof Ct=="function"&&Ct("Created "+t.n+" token.");var n=document.getElementById("tkq");if(n){n.value="";var a=document.getElementById("tkres");a&&(a.innerHTML="")}me();return}};var of=[];I.tkdel=function(){};function Tu(){var e=0;Object.keys(h.decks||{}).forEach(function(t){var n=h.decks[t];n&&n.tokens&&(delete n.tokens,e=1)}),e&&P()}function Ra(){
  Tu();
  if(M.base==="list")warmTokenArtwork();
  if(_.st!=="loading"||_.deck!==E){
    _.deck=E;
    Ro(false);
    if(M.base==="list")zn();
  }
}function Go(){Ra(),M.base==="list"&&zn()}var S={id:null};function Mu(e){var t=new Uint32Array(1);return crypto.getRandomValues(t),t[0]%e}function Wo(e){for(var t=e.length-1;t>0;t--){var n=Mu(t+1),a=e[t];e[t]=e[n],e[n]=a}return e}function Yo(){var e=[],t=S.trial;for(var n in b.qty){var a=b.qty[n];if(!(!a||E.cmd.indexOf(n)>-1)){var r=F[n];if(r){t&&t.out===n&&a--;for(var s=0;s<a;s++)e.push(r.s)}}}return t&&$(t.inn)&&e.push(t.inn),e}function cachedPlaytestArtwork(state,card){
  const url=state.artwork.get(card.s);
  return url&&(url===Te(card)||url===Te(card,true))?url:null;
}
function warmPlaytestLibrary(cards=S.lib.slice(0,S.phase==="start"?7:3)){
  Zn([...new Set(cards.map(slug=>$(slug)).filter(Boolean).map(card=>cachedPlaytestArtwork(S,card)||Te(card)))],true);
}
function playtestDeckContents(){
  const quantities=Object.keys(b.qty).filter(slug=>F[slug]&&b.qty[slug]>0).sort();
  return JSON.stringify([E.cmd,quantities.map(slug=>[slug,b.qty[slug]])]);
}
function syncPlaytestDeck(){
  if(S.id!==E.id){Na();return}
  if(S.contents===playtestDeckContents())return;
  const wasPlaying=S.phase!=="start";
  Na();
  S.deckChanged=wasPlaying;
}
function Na(keepTrial,prepared){
  const trial=keepTrial?S.trial:null;
  const sameDeck=S.id===E.id;
  S={id:E.id,contents:playtestDeckContents(),trial,lib:[],hand:[],bf:[],gy:[],mull:0,phase:"start",turn:0,life:40,
    mdfc:S.mdfc??true,toks:[],log:[],pick:{},tapped:new Set(),dealt:new Set(),commandCasts:{},
    artwork:sameDeck?S.artwork:new Map(),expanded:sameDeck?S.expanded:new Set(),draft:sameDeck?S.draft:""};
  S.lib=prepared||Wo(Yo());
  warmPlaytestLibrary();
}
function Vo(){
  if(S.phase!=="start")S.lib=S.nextOpening||Wo(S.lib.concat(S.hand));
  S.hand=S.lib.splice(0,7);
  S.phase="deciding";
  S.pick={};
  S.dealt=new Set(S.hand.map((_,index)=>index));
  S.nextOpening=Wo(S.lib.concat(S.hand));
}function ln(){return Math.max(0,S.mull-1)}function $o(e,t){return bt(e)||t&&/\bLand\b/.test(er(e))}function hs(e,t){if(t<0||t>e)return 0;t=Math.min(t,e-t);for(var n=1,a=1;a<=t;a++)n=n*(e-t+a)/a;return n}function Lu(e,t,n,a){return hs(t,a)*hs(e-t,n-a)/hs(e,n)}function cn(e,t,n,a){for(var r=0,s=a;s<=Math.min(n,t);s++)r+=Lu(e,t,n,s);return Math.min(1,r)}function Ko(e){return(e*100).toFixed(e>.995||e<.005?1:0)+"%"}function Jo(){
  const cards=Yo().map($),size=cards.length;
  const lands=cards.filter(card=>$o(card,S.mdfc)).length;
  const modal=cards.filter(card=>!bt(card)&&/\bLand\b/.test(er(card))).length;
  const ramp=cards.filter(card=>!bt(card)&&Ce(card).includes("ramp")).length;
  const draw=cards.filter(card=>Ce(card).includes("draw")).length;
  const opening=Math.min(size,7);
  const rows=[
    ["2–4 land options in the opening hand",cn(size,lands,opening,2)-cn(size,lands,opening,5)],
    ["3+ land options by turn 3",cn(size,lands,Math.min(size,10),3)],
    ["4+ land options by turn 4",cn(size,lands,Math.min(size,11),4)],
    ["See a ramp card by turn 2",cn(size,ramp,Math.min(size,9),1)],
    ["See a draw source by turn 3",cn(size,draw,Math.min(size,10),1)]
  ];
  const unknownCount=Math.max(0,S.lib.length-(S.bottomed||0));
  const nextPool=unknownCount?S.lib.slice(0,unknownCount):S.lib.slice(0,1);
  const nextLands=nextPool.filter(slug=>$o($(slug),S.mdfc)).length;
  const next=S.phase!=="start"&&nextPool.length
    ?'<span class="pt-odds-next">'+Ko(nextLands/nextPool.length)+' next land</span>':"";
  return '<details class="sec pt-extra pt-mana-odds" id="ptodds" data-playtest-detail="odds"'+
    (S.expanded.has("odds")?" open":"")+'><summary>Mana draw odds '+next+'</summary>'+
    '<label class="tog"><span><b>Count land-face MDFCs</b><small>'+modal+' in the deck</small></span>'+
    '<input type="checkbox" data-a="ptmdfc"'+(S.mdfc?" checked":"")+' role="switch" aria-label="Count land-face MDFCs as land options"></label>'+
    '<table class="otab"><tbody>'+rows.map(([label,chance])=>'<tr><th scope="row">'+label+'</th><td class="n">'+Ko(chance)+'</td></tr>').join("")+
    '</tbody></table><p class="credit">Fresh-hand odds assume no mulligans or extra draws. Land options count cards, independent of color or whether they enter tapped.'+
    (next?' Next land uses the current library and accounts for cards you put on the bottom.':"")+'</p></details>';
}
function Xo(slug,zone,index){
  const card=$(slug);
  if(!card)return "";
  const selected=!!S.pick[zone+index],dealing=zone==="h"&&S.dealt.has(index);
  const tapped=zone==="b"&&S.tapped.has(index);
  return '<button class="pt-c'+(selected?' on':"")+(dealing?' pt-dealing':"")+(tapped?' pt-tapped':"")+
    '" data-a="ptpick" data-z="'+zone+'" data-i="'+index+'" aria-pressed="'+selected+'" aria-label="'+
    o(card.n)+(tapped?', tapped':"")+'">'+
    (dealing?"":be(card,{eager:zone==="h",source:cachedPlaytestArtwork(S,card)}))+
    (tapped?'<span class="pt-tap-label">Tapped</span>':"")+'</button>';
}
function playtestControls(){
  const phase=S.phase;
  const stats='<dl class="pt-stats"><div><dt>Library</dt><dd>'+S.lib.length+'</dd></div>'+
    '<div><dt>Turn</dt><dd>'+(S.turn||"—")+'</dd></div><div><dt>Life</dt><dd>'+S.life+'</dd></div></dl>';
  const heading=phase==="play"?"Goldfish table":"Opening hand";
  let hint,actions;
  if(phase==="start"){
    hint=S.deckChanged?"Your deck changed. Draw a new opening hand.":"Draw seven, then keep the hand or try another.";
    actions='<button class="btn pri" data-a="ptdraw7">'+m.dice+'Draw seven</button>';
  }else if(phase==="deciding"){
    const keep=Math.max(0,S.hand.length-ln());
    hint=ln()?"Choose from "+S.hand.length+" cards. Put "+ln()+" on the bottom to keep "+keep+"."
      :S.mull?"Free mulligan used. Keep "+keep+" or mulligan to "+Math.max(0,keep-1)+"."
      :"Keep this hand or take your free multiplayer mulligan.";
    actions='<button class="btn pri" data-a="ptkeep">Keep '+keep+'</button>'+
      (ln()<S.hand.length?'<button class="btn" data-a="ptmull">'+(S.mull?"Mulligan to "+(keep-1):"Free mulligan")+'</button>':"")+
      '<button class="btn" data-a="ptnewhand">Draw new hand</button>';
  }else if(phase==="bottom"){
    const selected=playtestPicks("h").length,required=Math.min(ln(),S.hand.length);
    hint="Select "+required+" "+(required===1?"card":"cards")+" in the order you want to put them on the bottom.";
    actions='<button class="btn pri" data-a="ptbottom"'+(selected!==required?' disabled':"")+'>Bottom '+selected+' of '+required+'</button>'+
      '<button class="btn" data-a="ptback">Go back</button>';
  }else{
    hint=S.openingDraw?"Opening hand kept. Draw when you reach your first draw step.":"Play out your turns at your own pace.";
    actions=(S.openingDraw?'<button class="btn pri" data-a="ptdraw1">Draw for turn 1</button>':'<button class="btn pri" data-a="ptnext">Next turn · draw</button><button class="btn" data-a="ptdraw1"'+(!S.lib.length?' disabled':"")+'>Draw a card</button>')+
      '<div class="pt-life" role="group" aria-label="Adjust life"><button class="btn" data-a="ptlife" data-d="-1" aria-label="Lose 1 life">−</button><button class="btn" data-a="ptlife" data-d="1" aria-label="Gain 1 life">+</button></div>';
  }
  return '<section class="sec pt-top"><div class="pt-console"><div class="pt-console-title"><h2>'+heading+'</h2>'+
    (phase!=="start"?'<button class="btn pt-restart" data-a="ptreset">'+m.refresh+'Restart</button>':"")+'</div>'+
    stats+'<p class="pt-instruction">'+hint+'</p><div class="pt-actions">'+actions+'</div></div></section>';
}

function playtestZone(zone,title,cards,controls="",extras=""){
  const count=cards.length+(zone==="b"?S.toks.length:0);
  return '<section class="sec pt-zone'+(zone==="h"?' pt-hand':"")+'"><div class="pt-zone-title"><h2>'+title+'</h2><span class="n">'+count+'</span></div>'+
    (count?'<div class="pt-row">'+cards.map((card,index)=>Xo(card,zone,index)).join("")+extras+'</div>':
      '<p class="pt-zone-empty">'+(zone==="h"?(S.phase==="start"?"Your opening hand appears here.":"No cards in hand."):"Select a card in hand to play it here.")+'</p>')+
    controls+'</section>';
}

function playtestCommandZone(){
  const commanders=E.cmd.map(slug=>F[slug]).filter(Boolean);
  if(!commanders.length)return "";
  return '<section class="sec pt-zone pt-command"><div class="pt-zone-title"><h2>Command zone</h2></div>'+
    commanders.map(card=>{
      const onBoard=S.bf.includes(card.s),inGraveyard=S.gy.includes(card.s);
      const tax=2*(S.commandCasts[card.s]||0);
      return '<div class="pt-commander"><button class="pt-c cz" data-card="'+o(card.s)+'" aria-label="View '+o(card.n)+'">'+be(card,{eager:true})+'</button>'+
        '<div class="pt-commander-meta"><b>'+o(card.n)+'</b><small>'+(onBoard?"On the battlefield":inGraveyard?"In the graveyard":"Commander tax +"+tax)+'</small>'+
        (S.phase==="play"?'<button class="btn sm" data-a="ptcommander" data-s="'+o(card.s)+'">'+(onBoard||inGraveyard?"Return to command zone":"Cast commander")+'</button>':"")+'</div></div>';
    }).join("")+'</section>';
}

function playtestDeckTokenButtons(available){
  return available.length?'<div class="chips wrap">'+available.map(({id,info})=>
    '<button class="chip" data-a="pttok" data-id="'+o(id)+'">'+m.plus+o(info.n)+
    (info.pt?" "+o(info.pt):"")+'</button>').join("")+'</div>':
    _.st==="loading"?'<p class="mut" role="status">Finding this deck’s tokens…</p>':"";
}
function refreshPlaytestTokens(){
  const buttons=document.getElementById("pt-deck-tokens");
  if(buttons)buttons.innerHTML=playtestDeckTokenButtons(on())+
    (_.st==="error"?'<button class="btn sm" data-a="tkretry">Retry deck tokens</button>':"");
}
function playtestTokens(available){
  return '<details class="sec pt-extra" data-playtest-detail="tokens"'+(S.expanded.has("tokens")?" open":"")+'><summary>Tokens</summary>'+
    '<div id="pt-deck-tokens">'+playtestDeckTokenButtons(available)+
    (_.st==="error"?'<button class="btn sm" data-a="tkretry">Retry deck tokens</button>':"")+'</div>'+
    '<div class="tk-add pt-tkadd"><label class="search">'+m.search+
    '<span class="vh">Add Token</span><input id="tkq" type="search" placeholder="Search for a token" autocomplete="off" enterkeyhint="search"></label><ul class="tk-res" id="tkres"></ul></div></details>';
}

function playtestLab(){
  const tested=Iu(),trial=S.trial;
  const swaps=trial?'<p class="callout">Testing <b>'+o($(trial.inn).n)+'</b> in place of <b>'+o($(trial.out).n)+
    '</b>. <button class="link" data-a="pttrialoff">End trial</button></p>':tested.length?
    '<div class="pt-tr">'+tested.slice(0,4).map(swap=>'<button class="frow" data-a="pttrial" data-o="'+o(swap.out)+'" data-n="'+o(swap.inn)+
      '"><span class="fr-t"><b>'+o($(swap.inn).n)+'</b><small>In for '+o($(swap.out).n)+' · '+o(swap.src)+'</small></span>'+m.next+'</button>').join("")+'</div>':
    '<p class="mut">Save a swap to Test Next to try it here.</p>';
  const notes=(E.ptnotes||[]).slice(-6).reverse();
  return '<details class="sec pt-extra" data-playtest-detail="lab"'+(S.expanded.has("lab")?" open":"")+'><summary>Trial swaps &amp; notes</summary>'+
    '<section class="sec"><h2 class="h3">Try a swap</h2>'+swaps+'</section>'+
    '<section class="sec"><h2 class="h3">Playtest notes</h2><label class="vh" for="ptnote">Observation</label>'+
    '<textarea id="ptnote" rows="3" placeholder="What happened in this test?">'+o(S.draft||"")+'</textarea>'+
    '<div class="acts"><button class="btn sm pri" data-a="ptsave">Save note</button></div>'+
    (notes.length?'<ul class="ptn">'+notes.map(note=>'<li><small>'+Oe(note.at)+' · Turn '+note.turn+
      (note.mull?' · '+note.mull+' mulligan'+(note.mull===1?"":"s"):"")+(note.trial?' · Trial '+o(note.trial):"")+
      '</small><p>'+o(note.text)+'</p></li>').join("")+'</ul>':"")+'</section></details>';
}

function Au(){
  if(S.id!==E.id)Na();
  const active=S.phase==="play";
  const handActions=active&&playtestPicks("h").length?'<div class="pt-actions"><button class="btn pri" data-a="ptplay">Play to battlefield</button>'+
    '<button class="btn" data-a="ptgy" data-z="h">Discard</button><button class="btn" data-a="enlarge" data-t=".pt-c[data-z=h].on">Enlarge</button></div>':"";
  const boardPicks=playtestPicks("b");
  const boardActions=boardPicks.length?'<div class="pt-actions"><button class="btn" data-a="pttap">'+
    (boardPicks.every(index=>S.tapped.has(index))?"Untap selected":"Tap selected")+'</button>'+
    '<button class="btn" data-a="ptgy" data-z="b">To graveyard</button></div>':"";
  const available=active?on():[];
  const tokens=S.toks.map(id=>{
    const token=_.info[id]||available.find(entry=>entry.id===id)?.info||{n:"Token"};
    const url=token.normal||token.small;
    return '<span class="pt-c tokc" aria-label="'+o(token.n)+' token">'+
      (url?tokenArtworkMarkup(url,token.n,token.small):_o(token))+'<em>Token</em></span>';
  }).join("");
  const graveyard=active&&S.gy.length?'<details class="sec pt-extra" data-playtest-detail="graveyard"'+
    (S.expanded.has("graveyard")?" open":"")+'><summary>Graveyard · '+S.gy.length+'</summary><div class="pt-row">'+
    S.gy.map(slug=>$(slug)).filter(Boolean).map(card=>'<button class="pt-c" data-card="'+o(card.s)+'" aria-label="View '+o(card.n)+'">'+be(card)+'</button>').join("")+'</div></details>':"";
  return ae({back:"#/deck/"+E.id,backLabel:"Overview",title:"Playtest",sub:o(E.name),
    right:'<a class="ib" href="#/list/'+E.id+'" aria-label="Decklist">'+m.grid+'</a>'})+
    '<main class="screen play pt-workspace">'+playtestControls()+playtestZone("h","Hand",S.hand,handActions)+Jo()+
    (active?playtestZone("b","Battlefield",S.bf,boardActions,tokens):"")+playtestCommandZone()+graveyard+
    (active?playtestTokens(available):"")+playtestLab()+se+'</main>';
}
function Iu(){var e=[];(E.tests||[]).forEach(function(n){if(!(n.status==="testing"&&F[n.out]===void 0&&!$(n.out))){var a=F[n.out]?n.out:nt(n.out);n.status==="testing"&&$(n.inn)&&b.qty[a]&&e.push({out:a,inn:n.inn,src:"Test Next"})}});try{var t=pt();t&&t.valid&&t.list.slice(0,3).forEach(function(n){e.some(function(a){return a.inn===n.inC.s})||e.push({out:n.out.s,inn:n.inC.s,src:"Upgrades"})})}catch(n){}return e}function me(smooth=false){
  const y=re();
  const panels=[".pt-console",".pt-hand"];
  const animate=smooth&&!matchMedia("(prefers-reduced-motion: reduce)").matches;
  const heights=animate?panels.map(selector=>document.querySelector(selector)?.getBoundingClientRect().height):[];
  H(true);
  if(animate)panels.forEach((selector,index)=>{
    const panel=document.querySelector(selector),previous=heights[index];
    if(!panel||!previous||!panel.animate)return;
    const height=panel.getBoundingClientRect().height;
    if(Math.abs(height-previous)<1)return;
    panel.classList.add("pt-resizing");
    const resize=panel.animate([{height:previous+"px"},{height:height+"px"}],
      {duration:310,easing:"cubic-bezier(.23,.73,.32,1)"});
    const finish=()=>panel.classList.remove("pt-resizing");
    resize.finished.then(finish,finish);
  });
  ve(y);
}
function Un(text){S.log.push({at:X(),t:text})}
function playtestPicks(zone){
  return Object.keys(S.pick).filter(key=>key[0]===zone&&S.pick[key])
    .map(key=>Number(key.slice(1))).sort((a,b)=>b-a);
}
async function preparePlaytestCard(state,node){
  const card=$(state.hand[Number(node.dataset.i)]);
  if(!card)return null;
  const sources=new Set([cachedPlaytestArtwork(state,card),Te(card),Te(card,true)]);
  for(const source of sources){
    if(!node.isConnected)return null;
    if(!source)continue;
    try{
      await bn(source,true);
      if(!node.isConnected)return null;
      const template=document.createElement("template");
      template.innerHTML=be(card,{eager:true,source});
      const image=template.content.firstElementChild;
      // Move the image from the inert template before decoding.
      node.appendChild(image);
      await image.decode();
      if(!node.isConnected)return null;
      if(!image.naturalWidth){image.remove();continue}
      state.artwork.set(card.s,source);
      return image;
    }catch{
      node.querySelector("img")?.remove();
    }
  }
  return null;
}
function revealPlaytestHand(){
  const state=S;
  const dealt=[...document.querySelectorAll(".pt-dealing")];
  if(!dealt.length)return;
  const motion=!matchMedia("(prefers-reduced-motion: reduce)").matches;
  const artwork=dealt.map(node=>preparePlaytestCard(state,node));
  if(state.phase==="deciding"){
    warmPlaytestLibrary();
    warmPlaytestLibrary(state.nextOpening.slice(0,7));
  }
  Promise.all(artwork).then(images=>{
    if(S!==state)return;
    for(const [index,node] of dealt.entries()){
      if(!node.isConnected)continue;
      const image=images[index];
      if(image&&motion){
        image.animate?.([
          {opacity:0,transform:"translate3d(-19px,-12px,0) rotate(-5deg) scale(.94)"},
          {opacity:1,transform:"translate3d(0,0,0) rotate(0deg) scale(1)"}
        ],{duration:245,delay:72+index*48,easing:"cubic-bezier(.21,.68,.32,1)",fill:"backwards"});
      }
      state.dealt.delete(Number(node.dataset.i));
      node.classList.remove("pt-dealing");
      if(!image)Qn(node,node.getAttribute("aria-label"));
    }
  });
}
function drawOpeningHand(){
  Vo();
  Un("Drew seven");
  me(true);
}
I.ptdraw7=function(){if(S.phase==="start")drawOpeningHand()};
I.ptnewhand=function(){
  if(S.phase!=="deciding")return;
  Na(true,S.nextOpening);
  drawOpeningHand();
};
I.ptback=function(){
  if(S.phase!=="bottom")return;
  S.phase="deciding";
  S.pick={};
  me(true);
};
I.ptmull=function(){
  if(S.phase!=="deciding"||ln()>=S.hand.length)return;
  S.mull++;
  Vo();
  Un("Mulligan "+S.mull);
  me(true);
};
function beginGoldfish(){
  S.phase="play";
  S.turn=1;
  S.openingDraw=S.lib.length>0;
  Un("Kept "+S.hand.length+" cards");
  me(true);
}
I.ptkeep=function(){
  if(S.phase!=="deciding")return;
  if(ln()&&S.hand.length){
    S.phase="bottom";
    S.pick={};
    me(true);
  }else beginGoldfish();
};
I.ptbottom=function(){
  if(S.phase!=="bottom")return;
  const selected=Object.keys(S.pick).map(key=>Number(key.slice(1)));
  if(selected.length!==Math.min(ln(),S.hand.length))return;
  S.bottomed=selected.length;
  S.lib.push(...selected.map(index=>S.hand[index]));
  for(const index of selected.sort((a,b)=>b-a))removePlaytestCard("h",index);
  S.pick={};
  beginGoldfish();
};
function drawPlaytestCard(){
  if(!S.lib.length){
    A("Your library is empty",false);
    return;
  }
  if(S.lib.length===S.bottomed)S.bottomed--;
  const slug=S.lib.shift();
  S.dealt.add(S.hand.length);
  S.hand.push(slug);
  Ct("Turn "+S.turn+". Drew "+$(slug).n+".");
  warmPlaytestLibrary();
}
I.ptnext=function(){
  S.turn++;
  S.pick={};
  S.tapped.clear();
  drawPlaytestCard();
  Un("Turn "+S.turn);
  me(true);
};
I.ptdraw1=function(){S.openingDraw=false;drawPlaytestCard();me(true)};
I.ptpick=function(data,button){
  if(button.classList.contains("pt-dealing"))return;
  if(S.phase==="deciding"){
    const image=button.querySelector("img");
    if(image?.complete&&image.naturalWidth&&!button.classList.contains("pt-dealing"))Sa(image);
    return;
  }
  const key=data.z+data.i;
  if(S.pick[key])delete S.pick[key];
  else if(S.phase!=="bottom"||playtestPicks("h").length<Math.min(ln(),S.hand.length))S.pick[key]=true;
  me();
};
function removePlaytestCard(zone,index){
  const [card]=(zone==="b"?S.bf:S.hand).splice(index,1);
  const indexed=zone==="b"?"tapped":"dealt";
  S[indexed]=new Set([...S[indexed]].filter(i=>i!==index).map(i=>i>index?i-1:i));
  return card;
}
function movePlaytestCards(zone,target){
  const cards=playtestPicks(zone).map(index=>removePlaytestCard(zone,index)).reverse();
  target.push(...cards);
  S.pick={};
  me();
}
I.ptplay=function(){movePlaytestCards("h",S.bf)};
I.ptgy=function(data){movePlaytestCards(data.z,S.gy)};
I.pttap=function(){
  const selected=playtestPicks("b"),untap=selected.every(index=>S.tapped.has(index));
  for(const index of selected){
    if(untap)S.tapped.delete(index);
    else S.tapped.add(index);
  }
  S.pick={};
  me();
};
I.ptlife=function(data){
  S.life+=data.d==="1"?1:-1;
  Ct(S.life+" life");
  me();
};
I.ptcommander=function(data){
  const board=S.bf.indexOf(data.s),graveyard=S.gy.indexOf(data.s);
  if(board>=0)removePlaytestCard("b",board);
  else if(graveyard>=0)S.gy.splice(graveyard,1);
  else{
    S.bf.push(data.s);
    S.commandCasts[data.s]=(S.commandCasts[data.s]||0)+1;
  }
  S.pick={};
  me();
};
I.pttok=function(e){S.toks.push(e.id);var t=_.info[e.id];Ct("Created "+(t?t.n:"a")+" token."),me()},I.ptmdfc=function(){S.mdfc=!S.mdfc;const odds=document.getElementById("ptodds");S.expanded.add("odds");odds.outerHTML=Jo();document.querySelector("#ptodds input").focus({preventScroll:true})},I.pttrial=function(e){S.trial={out:e.o,inn:e.n};var t=$(e.n);Na(!0),A("Trial: "+o(t.n)+" shuffled in for "+o($(e.o).n)+". Not saved to your deck.",!1),me()},I.pttrialoff=function(){S.trial=null,Na(!1),me()},I.ptreset=function(){Na(true);me(true)},I.ptsave=function(){
  const input=document.getElementById("ptnote");
  const text=input?.value.trim();
  if(!text){A("Type an observation first",false);return}
  const previous=E.ptnotes;
  const trial=S.trial?$(S.trial.inn).n+" for "+$(S.trial.out).n:"";
  E.ptnotes=[...(previous||[]),{at:X(),text,turn:S.turn,mull:S.mull,trial}];
  if(!P()){
    if(previous===undefined)delete E.ptnotes;
    else E.ptnotes=previous;
    S.draft=input.value;
    A({title:"Couldn’t save the note",detail:"Your text is kept. Try again.",persistent:true,topic:"playnote"},false);
    return;
  }
  S.draft="";
  resolveFloatingNotice("playnote");
  confirmSuccess("Playtest note saved");
  me();
};
function Bu(){
  const note=document.getElementById("ptnote");
  note?.addEventListener("input",()=>{S.draft=note.value});
  document.querySelectorAll("[data-playtest-detail]").forEach(details=>{
    details.addEventListener("toggle",()=>{
      if(!details.isConnected)return;
      if(details.open)S.expanded.add(details.dataset.playtestDetail);
      else S.expanded.delete(details.dataset.playtestDetail);
    });
  });
  revealPlaytestHand();
  zo(document.querySelector(".pt-workspace"));
  Ra();
  Uo();
}st.play=Au,Me.play=Bu;function Ou(){function e(){setTimeout(function(){M.base==="list"&&Ra()},0)}document.readyState==="complete"?e():addEventListener("load",e,{once:!0})}var Zo=Me.list;Me.list=function(){Zo&&Zo(),Ou(),Uo(),refreshDeckNewCardBadges(),setTimeout(function(){zo()},0)};var gs={home:vc,decks:bc,tools:mi,ask:Ia,stack:Eo,scan:hi,cards:qc,deck:td,list:ud,analysis:yd,upgrades:Td,signin:uc,s:xc,paste:function(){return Ti("import")},import:function(){return Ti("import")},guide:function(){return Yc(M.id)},profile:Vc,profileedit:$c,settings:Kc,help:Jc,new:function(){return Qd(M.id)}};Object.keys(st).forEach(function(e){gs[e]=st[e]});var et={deck:1,list:1,analysis:1,upgrades:1,play:1},qu={home:1,decks:1,tools:1,ask:1,stack:1,scan:1,cards:1},M={base:null,id:null,q:{}};function Du(){
  const query=Object.create(null);
  const start=location.hash.indexOf("?");
  if(start<0)return query;
  for(const field of location.hash.slice(start+1).split("&")){
    if(!field)continue;
    const separator=field.indexOf("=");
    const key=decodeRoutePart(separator<0?field:field.slice(0,separator));
    const value=decodeRoutePart(separator<0?"":field.slice(separator+1));
    if(key!==null&&value!==null)query[key]=value;
  }
  return query;
}
function ju(){var e=location.hash.replace(/\?.*$/,"").replace(/^#\/?/,"").split("/"),t=e[0]||"home",n=null,a=null,r=null;return t==="analyze"&&e[1]==="paste"?(t="import",e.splice(1,1)):t==="analyze"?t="tools":t==="paste"?t="import":t==="rules"?t="ask":t==="tools"&&(e[1]==="ask"||e[1]==="stack"||e[1]==="scan")&&(t=e[1]),t==="profile"&&(e[1]==="edit"||e[1]==="account")&&(t="profileedit",e.splice(1,1)),t==="s"&&(n=e[1]||null),(!Object.hasOwn(gs,t)||t==="signin"&&window.EvercraftAccount?.snapshot?.().state==="signed-in")&&(t="home"),et[t]?(n=e[1]&&e[1]!=="c"?e[1]:Mn(),e[1]==="c"&&e.splice(1,0,n),(!Object.hasOwn(h.decks,n)||!h.decks[n]||h.decks[n].kind==="showcase")&&(n=Object.keys(h.decks).filter(function(s){return h.decks[s].kind!=="showcase"})[0]),e[2]==="c"?a=e[3]:e[2]&&(r=e[2])):(t==="guide"||t==="new"||t==="s")&&(n=e[1]||null),!la()&&t!=="s"&&(t="signin",a=null,r=null,n=null),{base:t,id:n,card:a,anchor:r,q:Du()}}
function releaseScreenEffects(){
  cancelPlaytestTokenSearch?.();
  cancelPlaytestTokenSearch=null;
  disposeScoreDial?.();
  disposeScoreDial=null;
  disconnectSynergyArt?.();
  disconnectSynergyArt=null;
  if(M.base!=="home")clearTimeout(scheduleHomeGreeting.timer);
}
function H(e){var t=re(),titleEntry=(M.base==="new"&&!Bt.querySelector(".magic-screen"))||
  (M.base==="cards"&&!Bt.querySelector(".cards-page:not(.magic-screen)"))||
  (M.base==="tools"&&!Bt.querySelector(".tools-hub"))||
  (M.base==="decks"&&!Bt.querySelector("#deck-library-title"))||
  (["scan","ask","stack"].includes(M.base)&&!Bt.querySelector(".tool-workspace-"+M.base));Ya=0,M.base==="signin"&&document.documentElement.classList.remove("si-skip"),document.body.classList.toggle("tint",!!et[M.base]),document.body.classList.toggle("si",M.base==="signin"),document.body.style.cssText=et[M.base]?Ja(Ka()):"",document.body.classList.toggle("chrome",M.base!=="signin"&&!!la()),M.base==="signin"&&document.getElementById("si0")||(releaseScreenEffects(),Bt.innerHTML=gs[M.base]()),e&&ve(t),syncPrimaryHeaderFrost(),titleEntry&&animateSectionTitle(),Xn(Bt),Fu(),_u(),Me[M.base]&&Me[M.base](),typeof Qa=="function"&&Qa(),Tn(!0),M.base==="list"&&(qn.active=null,ha())}function Gn(){warmSavedProfileMedia();var e=ju(),t=!1;if(e.base!==M.base||e.id!==M.id)caesarChat?.close();if(analysisReveal&&(e.base!=="analysis"||e.id!==analysisReveal.id))analysisReveal=null;if(et[e.base]&&e.id&&b.id!==e.id){vt(e.id);t=!0}var releaseChanged=e.base==="new"&&e.q.release!==M.q?.release;if(M.q=e.q,e.base!==M.base||e.id!==M.id||t||releaseChanged){if(e.base!==M.base||e.id!==M.id){if(j)Ba();deckSearchOpen={};wt.q="";wt.limit=deckLibraryBatchSize;b.q=""}M.base&&(b.scroll[M.base+(M.id||"")]=re()),M.base=e.base,M.id=e.id,K(false),ct();if(floatingNotice&&floatingNotice.spec.scope!==noticeScope())closeFloatingNotice({restore:false});var r=document.querySelector(".viewer");r&&(Jt(),r.remove(),releaseCoreModal(r,false),L.tileArt=null,document.body.classList.remove("viewing"),document.documentElement.style.overflow=""),Ir(),et[e.base]&&h.decks[e.id]&&(h.decks[e.id].opened=X(),P()),e.base==="upgrades"&&(Y.batch=[],Y.focus=e.q.focus||null);
  if(e.base==="play"&&E)syncPlaytestDeck();
  H(!1);
  if(et[e.base]){
    if(!(e.base==="analysis"&&ot.entryDeck===e.id)){
      if(e.base!=="upgrades")warmDeckRecommendations(E,true);
      Zn([deckCoverSource(E)],true);
      warmDeckArt(E,e.base==="list"?100:24);
    }
  }
  else if(e.base==="home"||e.base==="decks")warmLibraryArtwork(e.base);
  Aa();
  var s=e.base==="list"&&b.scroll["list"+e.id]||e.base==="new"&&!e.q.release&&b.scroll["new"+(e.id||"")]||0;if(ve(s),e.anchor){var i=document.getElementById(e.anchor);i&&ve(i.getBoundingClientRect().top+re()-70)}e.base==="upgrades"&&Y.focus&&Pu(Y.focus)  }settleViewerRoute();if(retiringViewer&&location.hash===retiringViewer.from)return;
  e.card&&($(e.card)||e.base==="upgrades"&&L.ctx?.synergy?.some(name=>synergyCard(name).s===e.card))&&et[e.base]?(document.querySelector(".viewer")||(b.scroll[M.base]=re()),Ji(M.base,e.card),e.q.print&&!document.querySelector(".sheet")&&setTimeout(function(){if(M.base===e.base&&b.id===e.id&&L.list[L.i]?.s===e.card)Qi(e.card,e.q.set&&e.q.cn?{set:e.q.set,cn:e.q.cn,finish:e.q.finish}:null)},60)):document.querySelector(".viewer")&&Rd()}window.addEventListener("hashchange",function(){pendingCardOpen=null;decklistRemovalClosing=false;Gn();refreshInboxBell()});function Pu(e){var t=pt();if(!(!t||!t.valid)){var n=(t.feed||[]).concat(t.list).filter(function(r){return r.inC.s===e})[0];if(!n){A("That swap isn\u2019t in this deck\u2019s current upgrades.",!1);return}Y.batch=[n.out.s+">"+n.inC.s],H(!0);var a=document.getElementById("batch");a&&setTimeout(function(){ve(a.getBoundingClientRect().top+re()-80)},30)}}var Lt=null;window.addEventListener("beforeinstallprompt",function(e){e.preventDefault(),Lt=e}),window.addEventListener("appinstalled",function(){Lt=null,confirmSuccess("EverCraft installed")});function Qo(){return window.matchMedia&&matchMedia("(display-mode: standalone)").matches||navigator.standalone===!0}function Ru(){var e=navigator.userAgent;return/iPhone|iPad|iPod/.test(e)||/Macintosh/.test(e)&&navigator.maxTouchPoints>1?"ios":/Android/.test(e)?"android":"desktop"}function Nu(){ct();var e=Ru(),t=e==="ios"&&!/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent),n=e==="ios"?t?["Tap the <b>\u22EF</b> button in Safari\u2019s toolbar, then <b>Share</b>. (On iOS 18 and earlier, tap <b>Share</b> directly.)","Scroll down and tap <b>Add to Home Screen</b>.","Make sure <b>Open as Web App</b> is on.","Tap <b>Add</b>. Evercraft opens full screen from your Home Screen."]:["Open this page in <b>Safari</b>: other iPhone browsers can\u2019t always add a full-screen web app.","In Safari tap <b>\u22EF</b>, then <b>Share</b> \u2192 <b>Add to Home Screen</b>.","Turn on <b>Open as Web App</b>, then tap <b>Add</b>."]:e==="android"?["Tap <b>Install EverCraft</b> below if it appears.","Otherwise open Chrome\u2019s <b>\u22EE</b> menu and tap <b>Add to Home screen</b>, then <b>Install</b>. (Recent Chrome labels it <b>Install and create shortcut</b>.)","Evercraft opens from its own icon, without the browser bar."]:["In Chrome or Edge, use <b>Install EverCraft</b> below or the install icon in the address bar.","In Safari on a Mac, choose <b>File \u2192 Add to Dock</b>.","Firefox on desktop doesn\u2019t install web apps."];le('<div class="pk-head"><div><h3>Install EverCraft</h3><small>'+(e==="ios"?"iPhone":e==="android"?"Android":"Desktop")+' \xB7 free, no app store needed</small></div><button class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div><ol class="isteps">'+n.map(function(a){return"<li>"+a+"</li>"}).join("")+"</ol>"+(Lt?'<button class="btn pri" data-a="bip" style="width:100%;margin-top:12px">'+m.install+"Install EverCraft</button>":"")+'<p class="credit" style="margin-top:10px">Your decks stay in this browser. A Home Screen installation may have separate storage. Keep the original app and back up your decks before switching.</p>',"picker")}if("serviceWorker" in navigator&&location.protocol!=="file:"){
  const registerShell=()=>navigator.serviceWorker.register("sw.js").catch(()=>recordDiagnostic("update.registration-failed"));
  let reconnectCheck;
  window.addEventListener("online",()=>{
    if(reconnectCheck)return;
    reconnectCheck=navigator.serviceWorker.getRegistration().then(registration=>registration?.update())
      .catch(()=>{}).finally(()=>{reconnectCheck=null});
  });
  if(document.readyState==="complete")registerShell();
  else window.addEventListener("load",registerShell,{once:true});
}function bs(){
  var header=document.querySelector(".bar");
  if(header)header.classList.toggle("scrolled",re()>4);
}
var headerScrollFrame=0;
function scheduleHeaderScroll(){
  if(headerScrollFrame)return;
  headerScrollFrame=requestAnimationFrame(function(){headerScrollFrame=0;bs()});
}
function Fu(){
  bs();
  bindDeckCoverPrices();
  var screen=document.querySelector("#app > main.screen");
  screen?.addEventListener("scroll",scheduleHeaderScroll,{passive:true});
  if(M.base==="list"&&screen){
    var frame=0;
    screen.addEventListener("scroll",function(){
      if(!frame)frame=requestAnimationFrame(function(){frame=0;if(screen.isConnected)ha()});
    },{passive:true});
    Kt();
  }
}
window.addEventListener("scroll",scheduleHeaderScroll,{passive:true});var dn;
function showProfileMedia(draft){
  draft.preview.innerHTML=profileMedia(draft.profile,true);
  setProfileCropMode(draft,false,false);
}
function openProfileMediaMenu(key){
  var banner=key==="banner", label=banner?"banner":"profile photo";
  var exists=dn.profile[key]||dn.profile[key+"GiphyId"];
  var sheet=le('<div class="profile-menu-head"><h3 id="pf-media-title">'+(banner?"Banner":"Profile photo")+
    '</h3><button class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div>'+

    '<div class="profile-menu-actions"><button class="btn" data-a="pfmediachoose" data-key="'+key+'">'+m.image+
    (banner?"Upload image":(exists?"Change ":"Choose ")+label)+'</button>'+
    '<button class="btn" data-a="pfgiphy" data-key="'+key+'">Add from GIPHY</button>'+
    (exists&&banner?'<button class="btn" data-a="pfcropstart">Reposition banner</button>':"")+
    (exists?'<button class="btn neg" data-a="pfmediaremove" data-key="'+key+'">Remove '+label+'</button>':"")+'</div>',"profile-menu");
  sheet.setAttribute("aria-labelledby","pf-media-title");
  sheet.querySelector('[data-a="pfmediachoose"]').focus();
}

var giphyWebKeys=window.EC5ProfileStartup?.keys||{};
var activeGiphyMedia={banner:new Map(),avatar:new Map()};
var pendingProfileGiphy={banner:new Map(),avatar:new Map()};
const giphyPosterKeys={avatar:"evercraft.avatar-first-frame.v1",banner:"evercraft.banner-first-frame.v1"};
const giphyPosters={};
const pendingGiphyPosters={};
for(const key of ["avatar","banner"]){
  try{giphyPosters[key]=JSON.parse(localStorage.getItem(giphyPosterKeys[key])||"null")}catch{}
}
function giphyPoster(key,id){
  const poster=giphyPosters[key];
  return poster?.id===id&&/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(poster.data)?poster.data:"";
}
function giphyPosterMarkup(data){
  return '<img src="'+o(data)+'" alt="" decoding="sync">';
}
function cacheGiphyPoster(key,id,media){
  if(h.profile[key+"GiphyId"]!==id||giphyPoster(key,id)||pendingGiphyPosters[key]===id)return;
  pendingGiphyPosters[key]=id;
  const image=new Image();
  image.crossOrigin="anonymous";
  image.fetchPriority="high";
  function done(){
    if(pendingGiphyPosters[key]===id)delete pendingGiphyPosters[key];
  }
  image.onerror=done;
  image.onload=()=>{
    if(h.profile[key+"GiphyId"]===id){
      try{
        const data=profileStill(image,key==="banner");
        giphyPosters[key]={id,data};
        for(const slot of document.querySelectorAll("[data-profile-giphy]")){
          if(slot.dataset.profileGiphy===key+":"+id)slot.innerHTML=giphyPosterMarkup(data);
        }
        localStorage.setItem(giphyPosterKeys[key],JSON.stringify(giphyPosters[key]));
      }catch{}
    }
    done();
  };
  image.src=media.still||media.url;
}
function giphyRequest(path,key,params,signal){
  if(!giphyWebKeys[key])return Promise.reject(new Error("Missing GIPHY configuration"));
  var query=new URLSearchParams({...params,api_key:giphyWebKeys[key]});
  return fetch("https://api.giphy.com/v1/gifs"+path+"?"+query,{signal}).then(function(response){
    if(!response.ok)throw new Error("GIPHY request failed ("+response.status+")");
    return response.json();
  });
}
function giphyRendition(item,key){
  var images=item?.images;
  if(!images)return null;
  var full=key==="banner"?images.original:images.fixed_width||images.original;
  if(!full?.url)return null;
  var original=images.original;
  return {
    url:full.webp||full.url,
    still:(key==="avatar"&&images.fixed_width_still?.url)||images.original_still?.url||images.fixed_width_still?.url||"",
    original:original?.url||original?.webp||""
  };
}
function rememberProfileGiphy(key,id,media){
  var active=activeGiphyMedia[key];
  active.set(id,media);
  if(active.size>2)active.delete(active.keys().next().value);
}
// Trending is public and termless. Start only on deliberate GIF-picker intent.
const profileGifTrending=new Map();
const profileGifWarmTileCount=6;
function profileGifTile(item,key){
  const images=item?.images,small=images?.fixed_width_small||images?.fixed_width;
  if(!item?.id||!small?.url||!giphyRendition(item,key))return null;
  return {url:small.webp||small.url,still:images.fixed_width_small_still?.url||images.fixed_width_still?.url};
}
function warmProfileGifTiles(key,entry){
  if(!Array.isArray(entry.response?.data))return;
  const mode=profileMotionPreference.matches?"still":"animated";
  if(entry.mode===mode)return;
  entry.mode=mode;
  entry.images=[];
  for(const item of entry.response.data){
    const tile=profileGifTile(item,key);
    if(!tile)continue;
    if(entry.images.length>=profileGifWarmTileCount)break;
    const image=new Image();
    image.decoding="async";
    image.src=mode==="still"&&tile.still?tile.still:tile.url;
    image.decode?.().catch(()=>{});
    entry.images.push(image);
  }
}
function warmProfileGifTrending(key){
  const live=profileGifTrending.get(key);
  if(live&&(!live.response||Date.now()<live.expires)){
    if(live.response)warmProfileGifTiles(key,live);
    return live.promise;
  }
  const entry={};
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  entry.promise=giphyRequest("/trending",key,{limit:18,offset:0,rating:"pg"},controller.signal).then(response=>{
    entry.response=response;
    entry.expires=Date.now()+60000;
    warmProfileGifTiles(key,entry);
    return response;
  }).catch(error=>{
    if(profileGifTrending.get(key)===entry)profileGifTrending.delete(key);
    throw error;
  }).finally(()=>clearTimeout(timer));
  profileGifTrending.set(key,entry);
  return entry.promise;
}
function giphyPicture(media,poster=""){
  const backdrop=poster?' style="background-image:url('+poster+')"':"";
  return '<picture'+backdrop+'>'+(media.still?'<source media="(prefers-reduced-motion: reduce)" srcset="'+o(poster||media.still)+'">':"")+
    '<img src="'+o(media.url)+'" alt="" fetchpriority="high"></picture>';
}
var profileImageWarmups=new Map();
var profileMotionPreference=matchMedia("(prefers-reduced-motion: reduce)");
function warmProfileImage(url){
  if(!url)return Promise.resolve();
  if(profileImageWarmups.has(url))return profileImageWarmups.get(url).ready;
  const startupImage=Object.values(window.EC5ProfileStartup?.entries||{}).find(entry=>entry.image?.src===url)?.image;
  const image=startupImage||new Image();
  image.fetchPriority="high";
  const ready=new Promise(resolve=>{
    image.onload=()=>{if(image.decode)image.decode().then(()=>resolve(true),()=>resolve(false));else resolve(true)};
    image.onerror=()=>{profileImageWarmups.delete(url);resolve(false)};
    if(image===startupImage){
      if(image.complete)queueMicrotask(()=>image.naturalWidth?image.onload():image.onerror());
    }else image.src=url;
  });
  profileImageWarmups.set(url,{image,ready});
  if(profileImageWarmups.size>8)profileImageWarmups.delete(profileImageWarmups.keys().next().value);
  return ready;
}
function warmProfileRendition(key,media){
  if(profileMotionPreference.matches&&media.still)return warmProfileImage(media.still);
  return warmProfileImage(media.url);
}
function persistProfileGiphy(key,id,media){
  if(h.profile[key+"GiphyId"]!==id)return;
  try{localStorage.setItem("evercraft.giphy-rendition."+key,JSON.stringify({id,url:media.url,still:media.still}))}catch{}
  cacheGiphyPoster(key,id,media);
  navigator.serviceWorker?.controller?.postMessage({type:"warm-launch-art",urls:[media.url,...(media.still?[media.still]:[])]});
}
function hydrateProfileGiphy(key,id){
  const active=activeGiphyMedia[key].get(id);
  if(active)return warmProfileRendition(key,active);
  const pending=pendingProfileGiphy[key];
  if(!giphyWebKeys[key]||pending.has(id))return pending.get(id);
  const startup=window.EC5ProfileStartup?.entries?.[key];
  async function load(){
    let media=startup?.id===id?startup.media:null;
    if(!media||!await warmProfileRendition(key,media)){
      const request=startup?.id===id&&startup.response;
      if(request)startup.response=null;
      const response=await (request||giphyRequest("/"+encodeURIComponent(id),key));
      media=giphyRendition(response?.data,key);
      if(!media)return;
      cacheGiphyPoster(key,id,media);
      if(!await warmProfileRendition(key,media))return;
    }
    rememberProfileGiphy(key,id,media);
    persistProfileGiphy(key,id,media);
    for(const slot of document.querySelectorAll("[data-profile-giphy]")){
      if(slot.dataset.profileGiphy===key+":"+id)slot.outerHTML=giphyPicture(media,giphyPoster(key,id));
    }
  }
  const request=load().catch(()=>{}).finally(()=>pending.delete(id));
  pending.set(id,request);
  return request;
}
function warmSavedProfileMedia(){
  if(!la())return;
  for(const key of ["avatar","banner"]){
    const id=h.profile[key+"GiphyId"];
    if(id)hydrateProfileGiphy(key,id);
    else warmProfileImage(profileMotionPreference.matches&&h.profile[key+"Poster"]||h.profile[key]);
  }
}
profileMotionPreference.addEventListener("change",warmSavedProfileMedia);
function profileGiphyPicture(key,id){
  if(!id)return "";
  var media=activeGiphyMedia[key].get(id);
  if(media)return giphyPicture(media,giphyPoster(key,id));
  hydrateProfileGiphy(key,id);
  const poster=giphyPoster(key,id);
  return '<span data-profile-giphy="'+o(key+":"+id)+'">'+
    (poster?giphyPosterMarkup(poster):key==="avatar"?o(lt().charAt(0).toUpperCase()):"")+'</span>';
}
function openProfileGiphy(key){
  var draft=dn,banner=key==="banner";
  var sheet=le('<div class="profile-menu-head"><h3 id="pf-media-title">'+(banner?"GIPHY banner":"GIPHY profile photo")+
    '</h3><button class="ib" data-a="closesheet" aria-label="Close">'+m.x+'</button></div>'+
    '<form class="profile-giphy-search"><label class="fld"><span>Search GIPHY</span><input type="search" name="query" maxlength="100" placeholder="Search GIFs" autocomplete="off"></label>'+
    '<button class="btn" type="submit">Search</button></form>'+
    '<img class="profile-giphy-brand" src="brand/powered-by-giphy.png" alt="Powered by GIPHY">'+
    '<p class="credit" role="status" hidden></p><div class="profile-giphy-grid"></div>'+
    '<button class="btn profile-giphy-more" type="button" hidden>Load more</button>',"profile-menu");
  sheet.setAttribute("aria-labelledby","pf-media-title");
  var form=sheet.querySelector("form"),input=form.elements.query,grid=sheet.querySelector(".profile-giphy-grid");
  var status=sheet.querySelector('[role="status"]'),more=sheet.querySelector(".profile-giphy-more");
  var timer,request,selecting=false,offset=0;
  function message(text){status.textContent=text;status.hidden=!text}
  function current(){return sheet.isConnected&&draft===dn&&draft.preview.isConnected}
  function select(item){
    if(selecting||!current())return;
    var media=giphyRendition(item,key);
    if(!media)return;
    selecting=true;
    message("Preparing GIF…");
    var image=new Image();
    var deadline=setTimeout(fail,10000);
    function fail(){
      clearTimeout(deadline);
      image.onload=image.onerror=null;
      selecting=false;
      if(current())message("That GIF couldn’t load. Try another.");
    }
    image.onerror=fail;
    image.onload=function(){
      clearTimeout(deadline);
      if(!current())return;
      rememberProfileGiphy(key,item.id,media);
      draft.pending.delete(key);
      draft.profile[key]=null;
      draft.profile[key+"Poster"]=null;
      draft.profile[key+"GiphyId"]=item.id;
      if(banner)delete draft.profile.bannerCrop;
      request?.abort();
      K();
      showProfileMedia(draft);
      if(banner)setProfileCropMode(draft,true);
      else draft.preview.querySelector(".portrait-mark").focus({preventScroll:true});
    };
    image.src=media.url;
  }
  function search(append){
    clearTimeout(timer);
    request?.abort();
    var controller=request=new AbortController();
    var q=input.value.trim(),start=append?offset:0;
    if(!append)grid.replaceChildren();
    more.hidden=true;
    var params={limit:18,offset:start,rating:"pg"};
    if(q)params.q=q;
    const firstTrending=!q&&!start;
    function render(response){
      if(controller.signal.aborted||request!==controller||!current())return;
      var rows=Array.isArray(response.data)?response.data:[];
      var fragment=document.createDocumentFragment();
      let visible=0;
      rows.forEach(function(item){
        const tile=profileGifTile(item,key);
        if(!tile)return;
        var button=document.createElement("button");
        button.type="button";
        button.className="profile-giphy-result";
        button.setAttribute("aria-label","Use "+(item.title||"this GIF"));
        const loading=!append&&visible++<profileGifWarmTileCount?"eager":"lazy";
        button.innerHTML='<picture>'+(tile.still?'<source media="(prefers-reduced-motion: reduce)" srcset="'+o(tile.still)+'">':"")+
          '<img src="'+o(tile.url)+'" alt="" loading="'+loading+'" decoding="async"></picture>'+
          (item.username?'<small>'+o(item.username)+'</small>':"");
        button.addEventListener("click",()=>select(item));
        fragment.appendChild(button);
      });
      grid.appendChild(fragment);
      offset=start+rows.length;
      more.hidden=!rows.length||offset>=Number(response.pagination?.total_count||0);
      message(grid.childElementCount?"":"No GIFs found. Try a different search.");
    }
    const warm=firstTrending&&profileGifTrending.get(key);
    if(warm?.response&&Date.now()<warm.expires){
      warmProfileGifTiles(key,warm);
      render(warm.response);
      return;
    }
    message("Loading GIFs…");
    const pending=firstTrending?warmProfileGifTrending(key):giphyRequest(q?"/search":"/trending",key,params,controller.signal);
    pending.then(render).catch(function(){
      if(!controller.signal.aborted&&request===controller&&current())message("GIPHY is unavailable. Try searching again.");
    });
  }
  if(!giphyWebKeys[key]){message("GIPHY search is awaiting setup.");input.disabled=true;form.querySelector("button").disabled=true;return}
  input.addEventListener("input",function(){
    clearTimeout(timer);
    request?.abort();
    more.hidden=true;
    timer=setTimeout(()=>search(false),350);
  });
  form.addEventListener("submit",function(event){event.preventDefault();search(false)});
  more.addEventListener("click",()=>search(true));
  search(false);
}
function updateProfileCrop(draft,crop){
  draft.profile.bannerCrop=profileCrop({bannerCrop:crop});
  draft.preview.querySelector(".profile-banner").style.cssText=profileCropStyle(draft.profile.bannerCrop);
  var slider=document.getElementById("pf-crop-zoom");
  if(slider.valueAsNumber!==draft.profile.bannerCrop.zoom)slider.value=draft.profile.bannerCrop.zoom;
}
function setProfileCropMode(draft,active,focus){
  var frame=draft.preview.querySelector(".profile-banner");
  active=active&&!!frame.querySelector("img");
  frame.classList.toggle("positioning",active);
  document.getElementById("pf-crop-controls").hidden=!active;
  if(active){
    frame.tabIndex=0;
    frame.setAttribute("role","group");
    frame.setAttribute("aria-label","Position banner");
    frame.setAttribute("aria-describedby","pf-crop-help");
    document.getElementById("pf-crop-zoom").value=profileCrop(draft.profile).zoom;
    if(focus!==false)frame.focus({preventScroll:true});
  }else{
    ["tabindex","role","aria-label","aria-describedby"].forEach(name=>frame.removeAttribute(name));
    if(focus!==false)frame.querySelector(".banner-mark").focus({preventScroll:true});
  }
}
function bindProfileCrop(draft){
  var drag=null;
  draft.preview.addEventListener("pointerdown",function(event){
    var frame=event.target.closest(".profile-banner.positioning");
    if(!frame||!event.isPrimary||event.button!==0)return;
    var image=frame.querySelector("img");
    if(!image?.naturalWidth||!frame.clientWidth||!frame.clientHeight)return;
    var crop=profileCrop(draft.profile);
    var scale=Math.max(frame.clientWidth/image.naturalWidth,frame.clientHeight/image.naturalHeight)*crop.zoom;
    drag={
      id:event.pointerId,x:event.clientX,y:event.clientY,crop:crop,
      horizontal:Math.max(0,image.naturalWidth*scale-frame.clientWidth),
      vertical:Math.max(0,image.naturalHeight*scale-frame.clientHeight)
    };
    frame.setPointerCapture(event.pointerId);
  });
  draft.preview.addEventListener("pointermove",function(event){
    if(drag?.id!==event.pointerId)return;
    updateProfileCrop(draft,{
      x:drag.horizontal>.5?drag.crop.x-(event.clientX-drag.x)*100/drag.horizontal:drag.crop.x,
      y:drag.vertical>.5?drag.crop.y-(event.clientY-drag.y)*100/drag.vertical:drag.crop.y,
      zoom:drag.crop.zoom
    });
  });
  ["pointerup","pointercancel","lostpointercapture"].forEach(function(type){
    draft.preview.addEventListener(type,function(event){if(drag?.id===event.pointerId)drag=null});
  });
  draft.preview.addEventListener("keydown",function(event){
    if(!event.target.matches(".profile-banner.positioning"))return;
    var offset={ArrowLeft:[-5,0],ArrowRight:[5,0],ArrowUp:[0,-5],ArrowDown:[0,5]}[event.key];
    if(!offset)return;
    event.preventDefault();
    var crop=profileCrop(draft.profile);
    updateProfileCrop(draft,{x:crop.x+offset[0],y:crop.y+offset[1],zoom:crop.zoom});
  });
  document.getElementById("pf-crop-zoom").addEventListener("input",function(event){
    updateProfileCrop(draft,{...profileCrop(draft.profile),zoom:event.target.valueAsNumber});
  });
}
function profileStill(image,banner){
  var canvas=document.createElement("canvas");
  var width=image.naturalWidth,height=image.naturalHeight;
  if(banner){
    var ratio=Math.min(1,1440/Math.max(width,height));
    canvas.width=Math.max(1,Math.round(width*ratio));
    canvas.height=Math.max(1,Math.round(height*ratio));
    canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
  }else{
    var side=Math.min(width,height);
    canvas.width=canvas.height=256;
    canvas.getContext("2d").drawImage(image,(width-side)/2,(height-side)/2,side,side,0,0,256,256);
  }
  return canvas.toDataURL("image/jpeg",.86);
}
function bindProfileMedia(preview){
  var draft=dn={preview:preview,profile:{...h.profile},pending:new Map()};
  bindProfileCrop(draft);
  [["avup","avatar"],["bannerup","banner"]].forEach(function([id,key]){
    var input=document.getElementById(id),banner=key==="banner";
    input.onchange=async function(){
      var file=input.files[0];
      input.value="";
      if(!file)return;
      var reader=new FileReader();
      draft.pending.set(key,reader);
      function current(){return preview.isConnected&&draft===dn&&draft.pending.get(key)===reader}
      function fail(message){
        if(!current())return;
        draft.pending.delete(key);
        A(message||"Couldn’t open that image.",false);
      }
      try{
        var signature=await file.slice(0,6).text();
        if(!current())return;
        var gif=signature==="GIF87a"||signature==="GIF89a";
        if(gif){fail("Use Add from GIPHY for animated GIFs.");return}
        if(file.size>12000000){fail("Choose an image up to 12 MB.");return}
        reader.onerror=()=>fail();
        reader.onload=function(){
          if(!current())return;
          var image=new Image();
          image.onerror=()=>fail();
          image.onload=function(){
            if(!current())return;
            try{
              var still=profileStill(image,banner);
              draft.profile[key]=still;
              delete draft.profile[key+"GiphyId"];
              if(banner){
                draft.profile.bannerPoster=null;
                delete draft.profile.bannerCrop;
              }else draft.profile.avatarPoster=null;
              draft.pending.delete(key);
              showProfileMedia(draft);
              if(banner)setProfileCropMode(draft,true,false);
              else preview.querySelector(".portrait-mark").focus({preventScroll:true});
            }catch(error){fail()}
          };
          image.src=reader.result;
        };
        reader.readAsDataURL(file);
      }catch(error){fail()}
    };
  });
}
function _u(){bindDeckSearch("dq","Search decks");bindDeckSearch("q","Find a card in this deck");var e=document.getElementById("q");e&&e.addEventListener("input",function(){updateDecklistSearch(e)});var t=document.getElementById("dq");t&&t.addEventListener("input",function(){wt.q=t.value,renderDeckLibraryResults()});var n=document.getElementById("dsort");n&&n.addEventListener("change",function(){wt.sort=n.value,renderDeckLibraryResults()});var a=document.getElementById("cq");if(a){
  var results=document.getElementById("cres");
  if(M.base==="new"){
    var route=M.id;
    var category=Object.hasOwn(fo,route)?route:"previews";
    var detail=route==="releases"||route==="printings"?route:null;
    results.addEventListener("error",function(event){
      if(event.target.matches(".magic-result-art img"))event.target.closest(".magic-result-art").remove();
    },true);
    a.addEventListener("input",function(){
      magicSearch=a.value;
      magicSearchTab=null;
      renderMagicSearch(results,category,detail);
    });
    document.querySelector(".magic-tabs").addEventListener("click",function(event){
      var tab=event.target.closest("[data-magic-tab]");
      if(!tab||!magicSearch.trim()||!G||G.error||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      var selected=magicSearchResults(magicSearch.trim(),category,tab.dataset.magicTab);
      if(!selected.categories.includes(tab.dataset.magicTab)){magicSearch="";magicSearchTab=null;return;}
      event.preventDefault();
      magicSearchTab=tab.dataset.magicTab;
      renderMagicSearch(results,category,detail,selected);
    });
    if(magicSearch.trim())renderMagicSearch(results,category,detail);
  }else{
    a.addEventListener("input",function(){Et.q=a.value});
    bindDirectorySearch(a,results);
  }
}var r=document.getElementById("ptext");r&&r.addEventListener("input",function(){resetImportReview(r.value);renderImportReview(false)});var goal=document.getElementById("upgoal"),i=document.getElementById("upbudget");
  function updateUpgradeFilters(control){
    const run=ue(E);
    expandedSynergyDeck=document.querySelector(".synergy-candidates")?.open?E.id:null;
    if(run)visibleSynergyRows.delete(run);
    if(Y.batch.length){
      const valid=new Set((pt()?.list||[]).filter(swap=>matchesUpgradeFilters(swap)).map(swap=>swap.out.s+">"+swap.inC.s));
      Y.batch=Y.batch.filter(key=>valid.has(key));
    }
    Y.all=false;
    Y.page=0;
    H(true);
    document.getElementById(control.id)?.focus({preventScroll:true});
  }
  function warmFilterChoices(control,choices){
    if(!control)return;
    function warm(){
      if(navigator.connection?.saveData)return;
      const result=pt();
      const swaps=choices().flatMap(settings=>featuredUpgradeSwaps(result,settings).slice(0,1));
      const unique=[...new Map(swaps.map(swap=>[swap.inC.s,swap])).values()];
      warmUpgradeArt(unique,E,false);
    }
    control.addEventListener("pointerdown",warm,{passive:true});
  }
  warmFilterChoices(goal,()=>["all",...Object.keys(rr)].filter(value=>value!==Y.goal).map(value=>({goal:value,budget:Y.budget})));
  warmFilterChoices(i,()=>[null,5,20,50].filter(value=>value!==Y.budget).map(value=>({goal:Y.goal,budget:value})));
  goal?.addEventListener("change",()=>{Y.goal=goal.value;updateUpgradeFilters(goal)});
  i?.addEventListener("change",()=>{
    Y.budget=i.value?Number(i.value):null;
    h.prefs.budget=Y.budget;
    if(!P())A("The budget filter applies now but could not be saved.",false);
    updateUpgradeFilters(i);
  });var c=document.getElementById("pfbio");c&&c.addEventListener("input",function(){var d=document.getElementById("biocnt");d&&(d.textContent=c.value.length+"/280")});var media=document.getElementById("profile-media");if(media)bindProfileMedia(media);document.querySelectorAll("[data-pref]").forEach(function(d){d.addEventListener("change",function(){var f=d.dataset.pref;h.prefs[f]=d.type==="checkbox"?d.checked:f==="budget"?d.value?parseFloat(d.value):null:parseInt(d.value,10);if(f==="budget")Y.budget=h.prefs.budget;jn={};P()?confirmSuccess("Preference saved on this device"):A("Couldn’t save this preference.",false)})})}function zu(e){B.after=e,Bn();var t=0,n=setInterval(function(){if(t++,!(B.busy&&t<200)&&(clearInterval(n),!!B.items)){var a=Yt();if(!a||!a.ok){A("The list didn\u2019t validate: "+o(a?a.fix:"lookup failed")+". Review it on this screen.",!1);return}if(e==="analyze"||e==="upgrades"){Mi();var r=document.getElementById("pprev");r&&(r.innerHTML=ft()),Xn(r||Bt),A(e==="upgrades"?"Analyze this list, then Save to Decks to look for upgrades.":"Score and bracket are ready. Save to Decks to keep this list, or Discard to leave no trace.",!1);return}var s=document.getElementById("pprev");s&&(s.innerHTML=ft())}},100)}function Hu(e){var t=e.dataset.ctx;
  if(t==="synergy"){
    const synergy=filteredSynergyCandidates(E).map(candidate=>candidate.name);
    return {synergy,synergyIndex:new Map(synergy.map((name,index)=>[nt(name),index]))};
  }
  var n=e.closest("section,.sheet,.pair")||document;if(t==="up"){var a=e.closest(".pair");return a?[].map.call(a.querySelectorAll("[data-card]"),function(r){return r.dataset.card}):[e.dataset.card]}return[].map.call(n.querySelectorAll('[data-card][data-ctx="'+t+'"]'),function(r){return r.dataset.card})}function Uu(){var e=window.SpeechRecognition||window.webkitSpeechRecognition,t=document.getElementById("ntext"),n=document.querySelector("[data-a=dictate]");if(!(!e||!t)){var a=new e;a.lang="en-US",a.interimResults=!0;var r=t.value?t.value.trim()+" ":"";n&&n.classList.add("on"),a.onresult=function(s){for(var i="",l=0;l<s.results.length;l++)i+=s.results[l][0].transcript;t.value=r+i},a.onend=a.onerror=function(){n&&n.classList.remove("on")};try{a.start(),Ct("Listening")}catch(s){}}}document.addEventListener("click",function(e){var t=e.target.closest("[data-card],[data-inc],[data-dec],[data-more],[data-dmore],[data-print],[data-sec],[data-jump],[data-pid],[data-pf],[data-fin],[data-addpick],[data-cxpick],[data-cmdpick],[data-slcard],[data-cov],[data-cdp],[data-cdf],[data-goal],[data-pcmd],[data-precon],[data-precon-f],[data-a]");if(t&&!(t.tagName==="A"&&t.getAttribute("target")==="_blank")){var n=t.dataset;if(n.card){if(e.preventDefault(),K(),document.querySelector(".viewer")){var a=L.list.findIndex(function(U){return U.s===n.card});if(a>-1){Jt(),L.i=a,zr(),Xt(),ka(L.list[a]);return}}if(!et[M.base]){ut(n.card,{tileArt:displayedCardArt(t)});return}if(decklistRemovalClosing)return;if(retiringViewer){retiringViewer.queued=t;return}rememberViewerTiles(t),L.ctx=n.ctx?Hu(t):null,n.ctx&&M.base==="deck"&&(L.ctx=null),L.fromApp=!0,location.hash="#/"+M.base+"/"+b.id+"/c/"+n.card;return}if(n.inc){e.preventDefault(),Qs(n.inc,1);return}if(n.dec){e.preventDefault(),Qs(n.dec,-1);return}if(n.more){e.preventDefault(),Nd(n.more);return}if(n.dmore){e.preventDefault(),pc(n.dmore);return}if(t.hasAttribute("data-print")){e.preventDefault();var r=n.cur?L.list[L.i].s:n.print;if(!n.cur&&M.base==="list"){var s=document.getElementById("g-"+r)||t;Ca={s:r,y:re(),top:s.getBoundingClientRect().top}}else Ca=null;Qi(r);return}if(n.sec){e.preventDefault(),Ri(n.sec);return}if(n.jump){e.preventDefault(),pd(n.jump);return}if(n.pid){var i=O.list.filter(function(U){return U.id===n.pid})[0];O.sel=i,O.fin=i.finishes.indexOf(O.fin)>-1?O.fin:i.finishes[0],document.querySelectorAll("#pkgrid button").forEach(function(U){var Re=U.dataset.pid===i.id;U.classList.toggle("on",Re),U.setAttribute("aria-pressed",Re)}),wa($(O.s),i);return}if(n.pf){O.f=n.pf,eo(),to();return}if(n.fin){O.fin=n.fin,wa($(O.s),O.sel);return}if(n.addpick){e.preventDefault(),Oc(n.addpick,t);return}if(n.cxpick){e.preventDefault(),ut(n.cxpick,{tileArt:displayedCardArt(t),directoryCard:M.base==="cards"?Et.exactCards?.get(t.dataset.directoryExact):M.base==="new"?magicPreviewExactCards.get(t.dataset.magicPreviewExact):null});return}if(n.cmdpick){e.preventDefault(),_c(n.cmdpick);return}if(n.slcard){e.preventDefault();var l=null;G.sl.forEach(function(U){U.cards.forEach(function(Re){Re.s===n.slcard&&!l&&(l=po(Re,U))})}),l&&ut(l.s);return}if(n.cov){sd(n.cov);return}if(n.cdp){var c=(q.list||[]).filter(function(U){return U.id===n.cdp})[0];if(c){if(q.p?.id!==c.id)q.confirmedPrinting=null;q.cameraPrintingChosen=true;q.p=c;qr()}return}if(n.cdf){if(q.fin!==n.cdf)q.confirmedPrinting=null;q.fin=n.cdf;qr();return}if(n.goal){Y.goal=n.goal,Y.all=!1,H(!0);return}if(n.pcmd){B.cmd=n.pcmd;B.run=null;if(B.openAfterCheck&&canOpenImportedDeck()&&openImportedDeck())return;renderImportReview(false);return}if(n.precon){var d=N.precons[+n.precon];B.text=d.text;var f=document.getElementById("ptext");f&&(f.value=d.text),Bn();return}if(n.preconF!==void 0){var p=G.precons[+n.preconF];if(!visiblePrecons().includes(p))return;B.text=ru(p),B.saved=null;var y=n.go;location.hash="#/import",setTimeout(function(){var U=document.getElementById("ptext");U&&(U.value=B.text),y==="import"?Bn():zu(y)},40);return}var v=n.a;if(v&&I[v]){e.preventDefault(),I[v](n,t,e);return}if(v==="google"||v==="signout")return;if(v==="drawer"){openDrawerFromInput();return}if(v==="closedrawer"){t.matches("a[href]")?ct():closeDrawerFromInput();return}if(v==="newdeck"){ct(),Nc();return}if(v==="ndscratch"){Fc();return}if(v==="ndscan"){Fc(true);return}if(v==="ndcreate"){zc();return}if(v==="ndrm"){Z.cmd.splice(+n.i,1),Z.cmd.length<2&&(Z.pair=null),Si();return}if(v==="import"){ct(),K(),B.saved=null,location.hash="#/import";return}if(v==="install"){Nu();return}if(v==="bip"){Lt&&(Lt.prompt(),Lt.userChoice.then(function(){Lt=null,K()}));return}if(v==="soon"){A("Friends and Pods are coming soon, after the core deck flow.",!1);return}if(v==="other"){A("This showcase tile is here to judge the design with other art. Its list isn\u2019t loaded, so it can\u2019t open.",!1);return}if(v==="analyze"){if(Kl(n.go==="1"||M.base==="deck"||M.base==="upgrades")&&!ot.entryDeck)H(!0);return}if(v==="adder"){Bc();return}if(v==="closeadder"){dismissAdder();return}if(v==="undo"){Zl();return}if(v==="save"){Ql();return}if(v==="tfill"){Hi(+n.n);return}if(v==="prev"){Nn(-1);return}if(v==="next"){Nn(1);return}if(v==="close"){const viewer=t.closest(".viewer");if(viewer?.closePresentation)viewer.closePresentation();else navigateCardViewerClose();return}if(v==="flip"){flipViewerFace();return}if(v==="remove"){if(M.base==="list"){removeDecklistCard(n.s);return}K();var g=n.s;if(F[g]&&b.qty[g]>0&&!E.cmd.includes(g))pr(g,0,o(F[g].n)+" removed from the deck");return}if(v==="useprint"){Fd();return}if(v==="infinite-combos"){showInfiniteCombos(E);return}if(v==="cover"){rd();return}if(v==="cover-framing"){openCoverFraming();return}if(v==="covreset"){E.cover?(E.cover=null,P(),K(),H(!0),confirmSuccess("Commander artwork restored")):K();return}if(v==="planok"){var w=ia();E.plan=w?w.detected.id:E.plan,E.planOk=!0,P(),H(!0),confirmSuccess("Plan confirmed");return}if(v==="plan"){var k=ia();le('<h3>What does this deck do?</h3><p class="mut" style="margin-top:4px;font-size:14px">EverCraft Scores the Game Plan section against the plan you pick. Changing it asks for a recalculation.</p><div style="display:grid;gap:8px;margin-top:12px">'+Object.keys(ce).map(function(U){var Re=(E.plan||k&&k.detected.id)===U;return'<button class="printbtn" data-a="setplan" data-v="'+U+'" style="margin:0"><span><b>'+o(ce[U].label)+"</b><small>"+(k&&k.detected.id===U?"Detected":"")+"</small></span>"+(Re?m.check:"")+"</button>"}).join("")+"</div>");return}if(v==="setplan"){E.plan=n.v,E.planOk=!0,jn={},P(),K(),H(!0),A("Plan set to "+o((ce[n.v]?.label||n.v))+". Reanalyze to score it against this plan.",!1);return}if(v==="caesar-open"){openCaesar(t);return}if(v==="caesar-close"){caesarChat?.close();return}if(v==="caesar-reset"){const chat=caesarChat;chat.turns=[];chat.pending=false;chat.dialog.querySelector(".caesar-thread").replaceChildren();chat.dialog.querySelector(".caesar-form textarea").value="";chat.dialog.querySelector(".caesar-status").replaceChildren();refreshCaesar();chat.dialog.querySelector(".caesar-header button").focus();return}if(v==="nretry"){Bi(Number(n.i));return}if(v==="dictate"){Uu();return}if(v==="ntest"){testGameNightSwap(Number(n.i),Number(n.r));return}if(v==="nreplyopen"){openNoteReply(t);return}if(v==="nreplysend"){postNoteReply(Number(n.i));return}if(v==="trec"){var T=E.tests[+n.i];T&&(T.status=n.v,P(),H(!0));return}if(v==="upall"){Y.all=!Y.all,H(!0);return}if(v==="upbatch"){var z=Y.batch.indexOf(n.p);z>-1?Y.batch.splice(z,1):Y.batch.push(n.p),H(!0);return}if(v==="upclear"){Y.batch=[],H(!0);return}if(v==="uppreview"){K(),Y.batch=[n.p],H(!0);var J=document.getElementById("batch");J&&ve(J.getBoundingClientRect().top+re()-80,{behavior:"smooth"});return}if(v==="updetail"){Id(n.p);return}if(v==="uptest"){var fe=ga(n.p);K(),fe&&fa(fe.out.n,fe.inC.n,Ge(fe).why,"upgrades");return}if(v==="upapply"){var pe=Y.batch.map(ga).filter(Boolean);if(!pe.length||pe.length!==Y.batch.length||upgradeDraftIssues(pe).length||!$e(Ld(pe)).valid)return;var Pe=[];pe.forEach(function(U){[U.out.s,U.inC.s].forEach(function(Re){Pe.some(function(Ju){return Ju.s===Re})||Pe.push({s:Re,q:b.qty[Re]||0})})}),pe.forEach(function(U){Ga(U.inC),b.qty[U.out.s]=Math.max(0,(b.qty[U.out.s]||0)-1),b.qty[U.inC.s]=1,b.base[U.inC.s]===void 0&&(b.base[U.inC.s]=0)}),b.hist.push({t:"swap",s:pe[0].inC.s,prev:Pe}),Y.batch=[],H(!0),A("Applied "+pe.length+" swap"+(pe.length>1?"s":"")+" to your draft. Save to keep "+(pe.length>1?"them":"it")+".",!0);return}if(v==="cdadd"){Rc(n.d);return}if(v==="cdtest"){var ht=n.d;if(!h.decks[ht]||!vt(ht))return;var oe=De(q.c).filter(function(U){return U.deck.id===ht})[0];K(),fa(oe&&oe.out?oe.out.n:"",q.c.n,oe?oe.why:"Preview card saved to try once it\u2019s released.","preview");return}if(v==="pin"){var Be=n.id,It=h.pins.indexOf(Be);It>-1?h.pins.splice(It,1):h.pins.unshift(Be),P(),K(),H(!0),confirmSuccess(It>-1?"Deck unpinned":"Deck pinned");return}if(v==="deldeck"){var _a=h.decks[n.id];le("<h3>Delete "+o(_a.name)+'?</h3><p class="mut" style="margin-top:6px;font-size:14px">It is removed from this browser, with its notes and analysis history. This can\u2019t be undone.</p><div class="acts"><button class="btn" data-a="closesheet">Cancel</button><button class="btn pri danger" data-a="deldeckgo" data-id="'+o(n.id)+'">Delete</button></div>');return}if(v==="deldeckgo"){delete h.decks[n.id],h.pins=h.pins.filter(function(U){return U!==n.id}),b.id===n.id&&(b.id=null),P(),K(),location.hash="#/decks",H(!0),A("Deck deleted.",!1);return}if(v==="export"){K(),Zc(n.id);return}if(v==="excopy"){var Wn=document.getElementById("extext");Wn&&(navigator.clipboard?navigator.clipboard.writeText(Wn.value):Promise.reject()).then(function(){confirmSuccess("Decklist copied")}).catch(function(){Wn.select();try{document.execCommand("copy"),confirmSuccess("Decklist copied")}catch(U){A("Select the text and copy it.",!1)}});return}if(v==="exshare"){var tl=document.getElementById("extext");tl&&navigator.share&&navigator.share({title:"Decklist",text:tl.value}).catch(function(){});return}if(v==="psample"){B.text=xi;var nl=document.getElementById("ptext");nl&&(nl.value=xi),Bn();return}if(v==="ppreview"){Bn();return}if(v==="panalyze"){var al=Yt();if(!al||!al.ok)return;var rl=Mi(),u=document.getElementById("pprev");u&&(u.innerHTML=ft()),Xn(u||Bt),(!rl||!rl.valid)&&A("Analysis didn\u2019t finish. Check the list and try again.",!1);return}if(v==="psave"){openImportedDeck();return}if(v==="pdiscard"){var Gu=B.saved;B={text:"",rows:null,items:null,missing:[],busy:!1,saved:null,cmd:null,run:null,draft:null},location.hash="#/decks";return}if(v==="pfmedia"){openProfileMediaMenu(n.key);return}
if(v==="pfmediachoose"){
  K();
  document.getElementById(n.key==="banner"?"bannerup":"avup")?.click();
  return;
}
if(v==="pfgiphy"){openProfileGiphy(n.key);return}
if(v==="pfcropstart"){K();setProfileCropMode(dn,true);return}
if(v==="pfcropdone"){setProfileCropMode(dn,false);return}
if(v==="pfcropreset"){updateProfileCrop(dn,{x:50,y:50,zoom:1});return}
if(v==="pfmediaremove"){
  var key=n.key;
  K();
  dn.pending.delete(key);
  dn.profile[key]=null;
  delete dn.profile[key+"GiphyId"];
  if(key==="banner"){
    dn.profile.bannerPoster=null;
    delete dn.profile.bannerCrop;
  }else dn.profile.avatarPoster=null;
  showProfileMedia(dn);
  dn.preview.querySelector('[data-key="'+key+'"]').focus();
  return;
}
if(v==="pfsave"){void saveEditedProfile(t);return}
if(v==="acc"){var Vu=t.parentNode,$u=Vu.classList.toggle("open");t.setAttribute("aria-expanded",$u);return}if(v==="scoreinfo"){Yl();return}}}),document.addEventListener("keydown",function(e){if(e.key==="Escape"){if(document.querySelector(".drawer")&&!document.querySelector("#staging-friends[open]"))return closeDrawerFromInput();if(document.querySelector(".sheet"))return dismissSheet();if(document.querySelector(".adder"))return dismissAdder();document.querySelector(".viewer")&&document.querySelector(".v-top [data-a=close]").click();return}!document.querySelector(".viewer")||document.querySelector(".sheet")||(e.key==="ArrowRight"&&Nn(1),e.key==="ArrowLeft"&&Nn(-1))}),window.addEventListener("resize",function(){document.querySelector(".viewer")&&ba(!1)}),tt&&(window.__ec={ring:Jn,loadEngine:lr,runEngineOn:cr,ENGINE_COMMIT:zt,ENG:V,parseOracleTokens:ir,tkList:on,tkSig:kt,tkEnsure:Ra,loadImg:bn,imgCached:Ps,scryCdn:We,prefetchImgs:Zn,persistSafe:P,canView:di,activeShares:dt,createShare:ui,makePrivate:fi,revokeShares:Er,isPrivate:An,visEnsure:qe,shareUrl:Cr,viewerOf:li,LB:function(){return W},OCR:function(){return Oo},scanNames:os,scanMatch:To,PT:function(){return S},SCN:function(){return j},src:Te,getCard:$,openDeck:vt,PS:B,AD:He,V:L,st:b,SV:h,anState:Ht,lastRun:ue,PK:function(){return O},CD:function(){return q},UP:Y,FEED:function(){return G},fitsFor:De,upFor:pt,deckArt:Rt,total:ke,changes:Dt,validateDeck:ta,by:function(){return F},DK:function(){return E},FAULT:at,cur:M,analyze:$e}),location.hash||history.replaceState(null,"",location.pathname+location.search+"#/home");function lf(){Object.keys(h.decks).forEach(function(e){var t=h.decks[e];if(!(t.kind!=="sample"||t.runs&&t.runs.length)){var n=de(t.cards,t);if(n.ok){var a=$e(t.cards,t);!a||a.valid===!1||(t.runs=t.runs||[],t.runs.push({at:X(),key:it(t),from:"sample",score:a.score,bracket:a.bracket,plan:a.plan,count:n.count,list:Object.assign({},t.cards),incomplete:a.incomplete,swing:null}))}}}),P()}Gn(),markLocalShell(),refreshInboxBell()})();
