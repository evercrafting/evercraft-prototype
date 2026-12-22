// Versioned canonical account deck codec. No access to localStorage, auth,
// browser profile, global preferences, raw backups or network. The caller
// supplies a verified exact-printing catalog resolver and a captured account
// snapshot. Unsupported content is an explicit failure, never silently lost.
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const revision=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const size=x=>new TextEncoder().encode(JSON.stringify(x)).length;
const maxBytes=2*1024*1024;
const slug=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{0,159}$/.test(x)&&!Object.hasOwn(Object.prototype,x);
const textOrNull=x=>x===null||typeof x==='string';
const arrayOrNull=x=>x===null||Array.isArray(x)&&x.every(v=>typeof v==='string');
const keyDenied=new Set(['__proto__','prototype','constructor','access_token','refresh_token','authorization','password','cookie','session','share_token','service_role']);
const nativeKeys=['kind','cover','restoredCoverMetadata','commanderArtNudge','commanderArtCrops','coverCrop','coverPosition',
  'notes','ptnotes','tests','restoredPlaytestHistory','runs','restoredAnalysisHistory','plan','planOk',
  'target','tag','created','edited','newAt','protect','commanderPlayProfile','commanderBracketTarget'];
// These fields are represented separately, derived from verified cards, or
// intentionally device-only. Guest copies never inherit old sharing grants.
// An unrecognized persisted field must NOT be silently discarded.
const nativeDeviceOrDerivedKeys=['id','name','cards','cmd','pr','status','opened','cmdName','ci','mc','label',
  'visibility','audiences','scanBuild','restoreFingerprint','unresolved'];
function fail(message){throw Error(message+'; the device copy must be retained');}
function plain(value,depth=0){
  if(depth>48)fail('Deck details nested too deeply');
  if(value===null||typeof value==='string'||typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value))return value;
  if(Array.isArray(value))return value.map(x=>plain(x,depth+1));
  if(!record(value))fail('Unsupported deck data');
  return Object.fromEntries(Object.entries(value).map(([k,v])=>{
    if(keyDenied.has(k.toLowerCase()))fail('Unsupported private field in deck data');
    return [k,plain(v,depth+1)];
  }));
}
function checkSize(value){if(size(value)>maxBytes)fail('Deck exceeds complete transfer size');return value;}
function cover(value){
  if(value===null)return;
  if(!record(value))fail('Unsupported deck cover');
  if(Object.hasOwn(value,'art')&&value.art!==null&&value.art!==''){
    let u;try{u=new URL(value.art);}catch{fail('Unverified cover artwork');}
    if(u.origin!=='https://cards.scryfall.io'||u.username||u.password||u.search||u.hash||
      !/^\/(?:art_crop|art)\/(?:front|back)\/[a-f0-9]\/[a-f0-9]\/[a-f0-9-]{36}\.(?:jpg|png|webp)$/i.test(u.pathname))fail('Unverified cover artwork');
  }
  if(value.printingId!=null&&value.printingId!==''&&!uuid(value.printingId))fail('Unverified cover printing');
}
const policyId=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,159}$/.test(x);
function commanderMetadata(native){
  const target=native.commanderBracketTarget;
  if(Object.hasOwn(native,'commanderBracketTarget')&&target!==null&&
    (!exact(target,['versionId','bracketId'])||!policyId(target.versionId)||target.bracketId!==null&&!policyId(target.bracketId)))
    fail('Invalid Commander bracket target');
  const profile=native.commanderPlayProfile;
  if(Object.hasOwn(native,'commanderPlayProfile')&&profile!==null&&
    (!exact(profile,['versionId','rosterKey','intendedBracketId','declared'])||
    !policyId(profile.versionId)||typeof profile.rosterKey!=='string'||profile.rosterKey.length<1||profile.rosterKey.length>65536||
    profile.intendedBracketId!==null&&!policyId(profile.intendedBracketId)||!record(profile.declared)||
    Object.entries(profile.declared).some(([key,value])=>!['massLandDenial','plannedTwoCardCombo','plannedMultipleExtraTurns'].includes(key)||typeof value!=='boolean')))
    fail('Invalid Commander play profile');
}
function detailsOf(value){
  if(!record(value))fail('Invalid account deck details');
  if(Object.keys(value).length===0)return {};
  if(!exact(value,['version','native'])||value.version!==1||!record(value.native)||
    Object.keys(value.native).some(k=>![...nativeKeys,'commanderOrder','pinned'].includes(k)))fail('Unknown account deck details version');
  const native=plain(value.native);
  commanderMetadata(native);
  for(const key of ['cover','restoredCoverMetadata'])if(Object.hasOwn(native,key))cover(native[key]);
  if(Object.hasOwn(native,'commanderOrder')&&(!Array.isArray(native.commanderOrder)||native.commanderOrder.length>2||new Set(native.commanderOrder).size!==native.commanderOrder.length||!native.commanderOrder.every(slug)))fail('Invalid commander order');
  if(Object.hasOwn(native,'pinned')&&typeof native.pinned!=='boolean')fail('Invalid pin state');
  if(Object.hasOwn(native,'protect')&&(!Array.isArray(native.protect)||!native.protect.every(slug)))fail('Invalid protected cards');
  for(const key of ['notes','ptnotes','tests','restoredPlaytestHistory','runs','restoredAnalysisHistory'])
    if(Object.hasOwn(native,key)&&!Array.isArray(native[key]))fail('Invalid native history');
  if(Object.hasOwn(native,'planOk')&&typeof native.planOk!=='boolean')fail('Invalid confirmed plan');
  if(Object.hasOwn(native,'plan')&&!textOrNull(native.plan))fail('Invalid confirmed plan');
  return checkSize({version:1,native});
}
const cardKeys=['deck_id','board','name','qty','commander','printing_id','finish','set_code','collector_number','tags','role_add','role_remove','marks'];
function canonicalCard(row,deckId){
  if(!exact(row,cardKeys)||row.deck_id!==deckId||!['main','side','maybe'].includes(row.board)||
    typeof row.name!=='string'||!row.name.trim()||row.name.length>300||
    !Number.isSafeInteger(row.qty)||row.qty<=0||row.qty>999999999||typeof row.commander!=='boolean'||
    ![row.printing_id,row.finish,row.set_code,row.collector_number].every(textOrNull)||
    !arrayOrNull(row.tags)||!arrayOrNull(row.role_add)||!arrayOrNull(row.role_remove)||
    !Array.isArray(row.marks)||!row.marks.every(x=>typeof x==='string'))fail('Invalid canonical card');
  return plain(row);
}
const versionKeys=['id','deck_id','version','created_at','payload','bracket','score','tier','tier_label','craft_score','craft_label'];
function canonicalVersion(v,deckId){
  if(!exact(v,versionKeys)||!uuid(v.id)||v.deck_id!==deckId||!Number.isSafeInteger(v.version)||v.version<1||
    typeof v.created_at!=='string'||!Number.isFinite(Date.parse(v.created_at))||v.payload===null||
    ![v.bracket,v.score,v.tier,v.craft_score].every(x=>x===null||typeof x==='number'&&Number.isFinite(x))||
    ![v.tier_label,v.craft_label].every(textOrNull))fail('Invalid canonical history');
  return plain(v);
}
export function validateCanonicalContent(content,deckId){
  if(!uuid(deckId)||!exact(content,['name','notes','prefs','organization','details','cards','versions'])||
    typeof content.name!=='string'||!content.name.trim()||content.name.length>300||!textOrNull(content.notes)||
    !record(content.prefs)||!record(content.organization)||!Array.isArray(content.cards)||content.cards.length>500||
    !Array.isArray(content.versions)||content.versions.length>200)fail('Invalid or oversized account deck');
  const cards=content.cards.map(c=>canonicalCard(c,deckId)),versions=content.versions.map(v=>canonicalVersion(v,deckId));
  if(new Set(cards.map(c=>JSON.stringify([c.board,c.name]))).size!==cards.length||
    new Set(versions.map(v=>v.id)).size!==versions.length||
    new Set(versions.map(v=>v.version)).size!==versions.length)fail('Duplicate canonical deck record');
  return checkSize({name:content.name,notes:content.notes,prefs:plain(content.prefs),organization:plain(content.organization),
    details:detailsOf(content.details),cards,versions});
}
export function contentFromAccountSnapshot(snapshot,deckId){
  const keys=['id','name','updated_at','created_at','notes','prefs','organization','account_sync_details','visibility','discover','friends'];
  if(!uuid(deckId)||!exact(snapshot,['deck','cards','versions','revision'])||!revision(snapshot.revision)||
    !exact(snapshot.deck,keys)||snapshot.deck.id!==deckId)fail('Invalid account snapshot scope');
  const {name,notes,prefs,organization,account_sync_details}=snapshot.deck;
  return validateCanonicalContent({name,notes,prefs,organization,details:account_sync_details,cards:snapshot.cards,versions:snapshot.versions},deckId);
}
// Project only main-board cards into the native editor. Keep a separate exact
// canonical snapshot for save: side/maybe boards and hosted-only fields must
// survive even if this particular editor cannot display them yet.
export function projectAccountDeck(snapshot,deckId,resolveSlug){
  return projectCanonicalContent(contentFromAccountSnapshot(snapshot,deckId),deckId,resolveSlug,{revision:snapshot.revision});
}
export function projectCanonicalContent(value,deckId,resolveSlug,{revision:baseRevision=null}={}){
  const content=validateCanonicalContent(value,deckId);
  const cards=[],printings=[],commanders=[],protectedSlugs=[];
  for(const row of content.cards.filter(c=>c.board==='main')){
    const key=resolveSlug(row);
    if(!slug(key)||cards.some(([s])=>s===key))fail('Card identity cannot be represented on device');
    cards.push([key,row.qty]);
    if(row.printing_id||row.set_code||row.collector_number){
      printings.push([key,{id:row.printing_id,set:row.set_code,cn:row.collector_number,finish:row.finish}]);
    }
    if(row.commander)commanders.push(key);
    if(Array.isArray(content.prefs.protected)&&content.prefs.protected.includes(row.name)||row.marks.includes('core'))protectedSlugs.push(key);
  }
  const native=content.details.native??{};
  const order=native.commanderOrder;
  if(commanders.length>2)fail('Unsupported commander count');
  const cmd=Array.isArray(order)&&order.length===commanders.length&&new Set(order).size===order.length&&order.every(v=>commanders.includes(v))?order:commanders;
  // Histories are archived rather than passed off as current analysis or
  // treated as an active playtest. The full original data stays in content.
  const {runs,tests,restoredAnalysisHistory,restoredPlaytestHistory,commanderOrder,pinned,...metadata}=native;
  return {deck:{kind:'built',...plain(metadata),id:deckId,name:content.name,cards:Object.fromEntries(cards),pr:Object.fromEntries(printings),cmd:[...cmd],protect:[...new Set([...(!Array.isArray(content.prefs.protected)&&Array.isArray(metadata.protect)?metadata.protect.filter(s=>cards.some(([key])=>key===s)):[]),...protectedSlugs])]},
    content,revision:baseRevision,pinned:pinned??false,
    archived:{runs:runs??[],tests:tests??[],restoredAnalysisHistory:restoredAnalysisHistory??[],restoredPlaytestHistory:restoredPlaytestHistory??[]},
    hiddenBoardCount:content.cards.filter(c=>c.board!=='main').length};
}
// resolveCard must resolve the exact printing selected by the user, not
// guess by slug or use a different available printing. Catalog misses block
// only this upload; the original native deck is never mutated.
export function contentFromNativeDeck({deckId,deck,priorSnapshot=null,priorContent=null,resolveCard,pinned,appendVersions=[]}){
  if(!uuid(deckId)||!record(deck)||!record(deck.cards)||!Array.isArray(deck.cmd)||
    deck.cmd.length>2||new Set(deck.cmd).size!==deck.cmd.length||!deck.cmd.every(s=>slug(s)&&Object.hasOwn(deck.cards,s)&&deck.cards[s]>0)||
    (deck.pr!=null&&!record(deck.pr))||typeof resolveCard!=='function')fail('Invalid local deck');
  if(Object.keys(deck).some(k=>!nativeKeys.includes(k)&&!nativeDeviceOrDerivedKeys.includes(k)))
    fail('Unknown device deck field');
  if(deck.unresolved!=null&&(!Array.isArray(deck.unresolved)||deck.unresolved.length))
    fail('Resolve imported card entries before transferring this deck');
  if(priorSnapshot!==null&&priorContent!==null)fail('Ambiguous canonical edit base');
  const prior=priorContent!==null?validateCanonicalContent(priorContent,deckId):priorSnapshot?contentFromAccountSnapshot(priorSnapshot,deckId):
    {notes:'',prefs:{},organization:{},details:{},cards:[],versions:[]};
  const existing=new Map(prior.cards.filter(c=>c.board==='main').map(c=>[c.name,c]));
  const rows=prior.cards.filter(c=>c.board!=='main');
  const seen=new Set(),nameBySlug=new Map();
  for(const [s,qty] of Object.entries(deck.cards)){
    if(!slug(s)||!Number.isSafeInteger(qty)||qty<0||qty>999999999)fail('Invalid native card quantity');
    if(qty===0)continue;
    const chosen=deck.pr?.[s]??null;
    if(chosen!==null&&!record(chosen))fail('Invalid selected printing');
    const verified=resolveCard(s,chosen);
    if(!record(verified)||typeof verified.name!=='string'||!verified.name.trim()||seen.has(verified.name))fail('Unverified or ambiguous card identity');
    seen.add(verified.name);nameBySlug.set(s,verified.name);
    const old=existing.get(verified.name);
    // No explicit printing selection means retain canonical exact printing.
    // The projection may expose a legacy partial selection. Verify it,
    // but a quantity/commander edit must not synthesize a printing UUID or
    // fill null coordinates that the hosted canonical row never selected.
    const unchangedSelection=old&&chosen!==null&&
      (chosen.id??null)===old.printing_id&&(chosen.set??null)===old.set_code&&
      (chosen.cn??chosen.collector_number??null)===old.collector_number&&chosen.finish===old.finish;
    const printing=!old||chosen!==null&&!unchangedSelection?verified:{
      printingId:old.printing_id,setCode:old.set_code,collectorNumber:old.collector_number,finish:old.finish
    };
    if(chosen!==null){
      const number=chosen.cn??chosen.collector_number;
      if((chosen.id!=null&&chosen.id!==''&&chosen.id!==verified.printingId)||
        (chosen.set!=null&&chosen.set!==verified.setCode)||(number!=null&&String(number)!==verified.collectorNumber)||
        chosen.finish!==verified.finish||(!verified.printingId&&!(verified.setCode&&verified.collectorNumber)))
        fail('Selected printing could not be verified');
    }
    for(const key of ['printingId','setCode','collectorNumber','finish'])if(!textOrNull(printing[key]))fail('Invalid exact-printing response');
    rows.push({deck_id:deckId,board:'main',name:verified.name,qty,commander:deck.cmd.includes(s),
      printing_id:printing.printingId,finish:printing.finish,set_code:printing.setCode,collector_number:printing.collectorNumber,
      tags:old?old.tags:[],role_add:old?old.role_add:[],role_remove:old?old.role_remove:[],marks:old?old.marks:[]});
  }
  const native={...(prior.details.native??{})};
  const historyFields=new Set(['runs','tests','restoredAnalysisHistory','restoredPlaytestHistory']);
  const stable=x=>Array.isArray(x)?'['+x.map(stable).join(',')+']':record(x)?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':JSON.stringify(x);
  for(const key of nativeKeys)if(Object.hasOwn(deck,key)){
    // Do not erase accepted server archive just because the projected editor
    // initializes empty active runs/tests. Explicit archival merge follows.
    if(historyFields.has(key)){
      if(!Array.isArray(deck[key])||(native[key]!==undefined&&!Array.isArray(native[key])))fail('Invalid native history');
      const all=[...(native[key]??[]),...plain(deck[key])];
      native[key]=[...new Map(all.map(item=>[stable(item),item])).values()];
    }else native[key]=plain(deck[key]);
  }
  native.commanderOrder=[...deck.cmd];
  if(pinned!==undefined){if(typeof pinned!=='boolean')fail('Invalid pin state');native.pinned=pinned;}
  const prefs=plain(prior.prefs);
  if(Object.hasOwn(deck,'protect')){
    if(!Array.isArray(deck.protect)||deck.protect.some(s=>!slug(s)||!nameBySlug.has(s)))fail('Invalid protected card reference');
    if(prefs.protected!==undefined&&(!Array.isArray(prefs.protected)||prefs.protected.some(n=>typeof n!=='string')))fail('Invalid canonical protected cards');
    const previousMain=new Set(existing.keys());
    prefs.protected=[...new Set([...(prefs.protected??[]).filter(name=>!previousMain.has(name)&&![...nameBySlug.values()].includes(name)),
      ...deck.protect.map(s=>nameBySlug.get(s))])];
  }
  return validateCanonicalContent({name:deck.name,notes:prior.notes,prefs,organization:prior.organization,
    details:{version:1,native},cards:rows,versions:[...prior.versions,...appendVersions]},deckId);
}

// Compare the complete validated canonical edit base, not just its remote revision.
export function canonicalContentEqual(a,b){
  const stable=x=>Array.isArray(x)?'['+x.map(stable).join(',')+']':record(x)?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':JSON.stringify(x);
  return stable(a)===stable(b);
}
