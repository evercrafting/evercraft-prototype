const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib'),vm=require('node:vm');
const catalog=Array.from({length:6},(_,i)=>JSON.parse(zlib.gunzipSync(fs.readFileSync('upgrade-catalog-'+i+'.bin')))).flat();
const cards=new Map(catalog.map(card=>[card.name,card]));
const reviewed={};vm.runInNewContext(fs.readFileSync('combo-snapshot.js','utf8'),reviewed);
const {snapshot,guides}=reviewed.EvercraftComboCheck;
const entry=(name,commander=false)=>{const card=cards.get(name);assert(card,'Missing exact current Oracle card: '+name);return {card,qty:1,board:'main',commander}};
const input=entries=>({entries,catalog,snapshot,guides,colors:[...new Set(entries.flatMap(e=>e.card.color_identity))]});
const rank=async(entries,options={})=>(await import('../synergy-intelligence.mjs')).rankDeckCombos({...input(entries),...options});
// Independent concrete roster cases for each newly admitted exact recipe.
const recipes=
[
  {
    "id": "exquisite-vito",
    "parts": [
      "Exquisite Blood",
      "Vito, Thorn of the Dusk Rose"
    ],
    "kind": "win"
  },
  {
    "id": "exquisite-tenacity",
    "parts": [
      "Exquisite Blood",
      "Enduring Tenacity"
    ],
    "kind": "win"
  },
  {
    "id": "exquisite-priest",
    "parts": [
      "Exquisite Blood",
      "Marauding Blight-Priest"
    ],
    "kind": "win"
  },
  {
    "id": "exquisite-cliffhaven",
    "parts": [
      "Exquisite Blood",
      "Cliffhaven Vampire"
    ],
    "kind": "win"
  },
  {
    "id": "conqueror-vito",
    "parts": [
      "Bloodthirsty Conqueror",
      "Vito, Thorn of the Dusk Rose"
    ],
    "kind": "win"
  },
  {
    "id": "conqueror-tenacity",
    "parts": [
      "Bloodthirsty Conqueror",
      "Enduring Tenacity"
    ],
    "kind": "win"
  },
  {
    "id": "conqueror-priest",
    "parts": [
      "Bloodthirsty Conqueror",
      "Marauding Blight-Priest"
    ],
    "kind": "win"
  },
  {
    "id": "conqueror-cliffhaven",
    "parts": [
      "Bloodthirsty Conqueror",
      "Cliffhaven Vampire"
    ],
    "kind": "win"
  },
  {
    "id": "conqueror-bond",
    "parts": [
      "Bloodthirsty Conqueror",
      "Sanguine Bond"
    ],
    "kind": "win"
  },
  {
    "id": "parun-curiosity",
    "parts": [
      "Niv-Mizzet, Parun",
      "Curiosity"
    ],
    "kind": "engine"
  },
  {
    "id": "parun-eye",
    "parts": [
      "Niv-Mizzet, Parun",
      "Ophidian Eye"
    ],
    "kind": "engine"
  },
  {
    "id": "parun-lookout",
    "parts": [
      "Niv-Mizzet, Parun",
      "Tandem Lookout"
    ],
    "kind": "engine"
  },
  {
    "id": "firemind-curiosity",
    "parts": [
      "Niv-Mizzet, the Firemind",
      "Curiosity"
    ],
    "kind": "engine"
  },
  {
    "id": "firemind-eye",
    "parts": [
      "Niv-Mizzet, the Firemind",
      "Ophidian Eye"
    ],
    "kind": "engine"
  },
  {
    "id": "firemind-lookout",
    "parts": [
      "Niv-Mizzet, the Firemind",
      "Tandem Lookout"
    ],
    "kind": "engine"
  },
  {
    "id": "dualcaster-twinflame",
    "parts": [
      "Dualcaster Mage",
      "Twinflame"
    ],
    "kind": "infinite"
  },
  {
    "id": "dualcaster-shimmer",
    "parts": [
      "Dualcaster Mage",
      "Heat Shimmer"
    ],
    "kind": "infinite"
  },
  {
    "id": "kiki-conscripts",
    "parts": [
      "Kiki-Jiki, Mirror Breaker",
      "Zealous Conscripts"
    ],
    "kind": "infinite"
  },
  {
    "id": "kiki-pestermite",
    "parts": [
      "Kiki-Jiki, Mirror Breaker",
      "Pestermite"
    ],
    "kind": "infinite"
  },
  {
    "id": "kiki-exarch",
    "parts": [
      "Kiki-Jiki, Mirror Breaker",
      "Deceiver Exarch"
    ],
    "kind": "infinite"
  },
  {
    "id": "kiki-bell",
    "parts": [
      "Kiki-Jiki, Mirror Breaker",
      "Village Bell-Ringer"
    ],
    "kind": "infinite"
  },
  {
    "id": "kiki-angel",
    "parts": [
      "Kiki-Jiki, Mirror Breaker",
      "Restoration Angel"
    ],
    "kind": "infinite"
  },
  {
    "id": "splinter-conscripts",
    "parts": [
      "Splinter Twin",
      "Zealous Conscripts"
    ],
    "kind": "infinite"
  },
  {
    "id": "splinter-pestermite",
    "parts": [
      "Splinter Twin",
      "Pestermite"
    ],
    "kind": "infinite"
  },
  {
    "id": "splinter-exarch",
    "parts": [
      "Splinter Twin",
      "Deceiver Exarch"
    ],
    "kind": "infinite"
  },
  {
    "id": "splinter-bell",
    "parts": [
      "Splinter Twin",
      "Village Bell-Ringer"
    ],
    "kind": "infinite"
  },
  {
    "id": "saheeli-felidar",
    "parts": [
      "Saheeli Rai",
      "Felidar Guardian"
    ],
    "kind": "infinite"
  },
  {
    "id": "felidar-angel-brood",
    "parts": [
      "Felidar Guardian",
      "Restoration Angel",
      "Altar of the Brood"
    ],
    "kind": "infinite"
  },
  {
    "id": "drake-deadeye",
    "parts": [
      "Peregrine Drake",
      "Deadeye Navigator"
    ],
    "kind": "infinite"
  },
  {
    "id": "drake-flicker",
    "parts": [
      "Peregrine Drake",
      "Ghostly Flicker",
      "Archaeomancer"
    ],
    "kind": "infinite"
  },
  {
    "id": "oracle-tainted-pact",
    "parts": [
      "Thassa's Oracle",
      "Tainted Pact"
    ],
    "kind": "win"
  },
  {
    "id": "mikaeus-ballista-seer",
    "parts": [
      "Mikaeus, the Unhallowed",
      "Walking Ballista",
      "Viscera Seer"
    ],
    "kind": "win"
  },
  {
    "id": "mikaeus-ballista-feeder",
    "parts": [
      "Mikaeus, the Unhallowed",
      "Walking Ballista",
      "Carrion Feeder"
    ],
    "kind": "win"
  },
  {
    "id": "gravecrawler-soultrader-zulaport",
    "parts": [
      "Gravecrawler",
      "Warren Soultrader",
      "Zulaport Cutthroat"
    ],
    "kind": "win"
  },
  {
    "id": "gravecrawler-soultrader-bastion",
    "parts": [
      "Gravecrawler",
      "Warren Soultrader",
      "Bastion of Remembrance"
    ],
    "kind": "win"
  },
  {
    "id": "saffi-titan-dementia",
    "parts": [
      "Saffi Eriksdotter",
      "Sun Titan",
      "Altar of Dementia"
    ],
    "kind": "infinite"
  },
  {
    "id": "lark-guide-dementia",
    "parts": [
      "Reveillark",
      "Karmic Guide",
      "Altar of Dementia"
    ],
    "kind": "infinite"
  },
  {
    "id": "deathmantle-myr-ashnod",
    "parts": [
      "Nim Deathmantle",
      "Myr Battlesphere",
      "Ashnod's Altar"
    ],
    "kind": "infinite"
  },
  {
    "id": "chatterfang-plunderer-ashnod",
    "parts": [
      "Chatterfang, Squirrel General",
      "Pitiless Plunderer",
      "Ashnod's Altar"
    ],
    "kind": "infinite"
  },
  {
    "id": "chatterfang-plunderer-feeder",
    "parts": [
      "Chatterfang, Squirrel General",
      "Pitiless Plunderer",
      "Carrion Feeder"
    ],
    "kind": "infinite"
  },
  {
    "id": "mindcrank-ascension",
    "parts": [
      "Mindcrank",
      "Bloodchief Ascension"
    ],
    "kind": "win"
  },
  {
    "id": "top-forge-inspector",
    "parts": [
      "Sensei's Divining Top",
      "Mystic Forge",
      "Foundry Inspector"
    ],
    "kind": "engine"
  },
  {
    "id": "citadel-top-reservoir",
    "parts": [
      "Bolas's Citadel",
      "Sensei's Divining Top",
      "Aetherflux Reservoir"
    ],
    "kind": "win"
  },
  {
    "id": "narset-puzzle-box",
    "parts": [
      "Narset, Parter of Veils",
      "Teferi's Puzzle Box"
    ],
    "kind": "lock"
  },
  {
    "id": "possibility-drannith",
    "parts": [
      "Possibility Storm",
      "Drannith Magistrate"
    ],
    "kind": "lock"
  },
  {
    "id": "knowledge-mage",
    "parts": [
      "Knowledge Pool",
      "Teferi, Mage of Zhalfir"
    ],
    "kind": "lock"
  },
  {
    "id": "knowledge-raveler",
    "parts": [
      "Knowledge Pool",
      "Teferi, Time Raveler"
    ],
    "kind": "lock"
  },
  {
    "id": "tivit-time-sieve",
    "parts": [
      "Tivit, Seller of Secrets",
      "Time Sieve"
    ],
    "kind": "engine"
  },
  {
    "id": "thopter-sword-kci",
    "parts": [
      "Thopter Foundry",
      "Sword of the Meek",
      "Krark-Clan Ironworks"
    ],
    "kind": "infinite"
  },
  {
    "id": "thopter-sword-ashnod",
    "parts": [
      "Thopter Foundry",
      "Sword of the Meek",
      "Ashnod's Altar"
    ],
    "kind": "infinite"
  }
];
test('all 50 expanded recipes require their entire real legal Oracle recipe, not generic resemblance',async()=>{
 assert.equal(recipes.length,50);
 for(const recipe of recipes){
  const entries=recipe.parts.map(n=>entry(n));
  const found=(await rank(entries)).find(row=>row.id===recipe.id);
  assert(found,recipe.id+' missing');assert.equal(found.kind,recipe.kind,recipe.id);
  assert.equal(found.missing,0,recipe.id);assert.equal(found.verified,false);
  assert(found.setup&&found.steps.length>=2);assert.deepEqual(found.parts.map(p=>p.name),recipe.parts);
  for(let i=0;i<entries.length;i++){
   const removed=entries.filter((_,j)=>j!==i);
   assert(!(await rank(removed,{colors:input(entries).colors})).some(r=>r.id===recipe.id),recipe.id+' accepts absent piece');
   const wrongZone=entries.map((e,j)=>j===i?{...e,board:'sideboard'}:e);
   assert(!(await rank(wrongZone)).some(r=>r.id===recipe.id),recipe.id+' accepts sideboard');
   const stale=entries.map((e,j)=>j===i?{...e,card:{...e.card,oracle_text:'Changed rules text.'}}:e);
   assert(!(await rank(stale)).some(r=>r.id===recipe.id),recipe.id+' accepts changed Oracle');
  }
 }
});
test('actual complete win lines and loops remain visible with no-infinite preference, missing loops do not',async()=>{
 const entries=[entry('Kiki-Jiki, Mirror Breaker',true),entry('Zealous Conscripts')];
 const legal=()=> 'legal';
 const full=await rank(entries,{legal,allowMissingInfinite:false});
 assert(full.some(r=>r.id==='kiki-conscripts'&&r.kind==='infinite'&&r.verified&&r.missing===0));
 assert(!(await rank(entries.slice(0,1),{legal,allowMissingInfinite:false})).some(r=>r.id==='kiki-conscripts'));
 assert((await rank(entries.slice(0,1),{legal,allowMissingInfinite:true})).some(r=>r.id==='kiki-conscripts'&&r.missing===1));
 assert(!(await rank(entries,{legal:card=>card.name==='Zealous Conscripts'?'banned':'legal'})).some(r=>r.id==='kiki-conscripts'));
});
test('high-risk conditional win lines, locks, finite chains and extra turns are only surfaced in existing complete decks',async()=>{
 const legal=()=> 'legal';
 for(const id of ['oracle-tainted-pact','narset-puzzle-box','possibility-drannith','knowledge-mage','knowledge-raveler','tivit-time-sieve','parun-curiosity','firemind-lookout','mindcrank-ascension','citadel-top-reservoir']){
  const recipe=recipes.find(r=>r.id===id),entries=recipe.parts.map((n,i)=>entry(n,i===0));
  const present=await rank(entries,{legal,allowMissingInfinite:true});assert(present.some(r=>r.id===id&&r.missing===0),id);
  const missing=await rank(entries.slice(0,-1),{colors:input(entries).colors,legal,allowMissingInfinite:true});
  assert(!missing.some(r=>r.id===id),id+' inappropriately suggested');
 }
});
test('Tainted Pact win requires a singleton library; repeated basics or same-name printings conservatively withhold it',async()=>{
 const e=[entry("Thassa's Oracle"),entry('Tainted Pact')],island=entry('Island');
 assert((await rank([...e,island])).some(r=>r.id==='oracle-tainted-pact'));
 for(const extra of [[{...island,qty:2}],[island,{...island,card:{...island.card,oracle_id:'other-printing'}}]]){
  assert(!(await rank([...e,...extra])).some(r=>r.id==='oracle-tainted-pact'));
 }
});
test('color identity, legality and current Oracle guards narrow new recipes; real unrelated cards are never a combo',async()=>{
 const combo=[entry('Chatterfang, Squirrel General',true),entry('Pitiless Plunderer'),entry("Ashnod's Altar")];
 assert((await rank(combo)).some(r=>r.id==='chatterfang-plunderer-ashnod'));
 assert(!(await rank(combo,{colors:['G']})).some(r=>r.id==='chatterfang-plunderer-ashnod'));
 assert(!(await rank(combo,{catalog:catalog.map(c=>c.name==='Pitiless Plunderer'?{...c,oracle_text:'New rules text.'}:c)})).some(r=>r.id==='chatterfang-plunderer-ashnod'));
 assert.deepEqual(await rank([entry('Sol Ring'),entry('Swamp'),entry('Arcane Signet')]),[]);
});
