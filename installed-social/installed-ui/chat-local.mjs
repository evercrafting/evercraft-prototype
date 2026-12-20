// No preview request is sent to a recipient's network. Only trusted catalogue
// entries enrich a link. Other pages display their actual host and path.
const candidates=/https?:\/\/[^\s<>"'\\\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]+/gi;
// Only remove a closing delimiter when the author opened it outside
// the URL. Keep balanced path segments, query values and IPv6 brackets.
const wrappers=new Map([['(',')'],['[',']'],['{','}'],['“','”'],['‘','’'],['«','»']]);
function destination(raw,opening){
  const text=raw.replace(/[.,!?;]+$/,'');
  const end=wrappers.get(opening);
  if(!end||!text.endsWith(end))return text;
  let balance=0;
  for(const char of text){
    if(char===opening)balance++;
    if(char===end)balance--;
  }
  return balance<0?text.slice(0,-1):text;
}
export function chatLinks(value){
  const results=new Set();
  for(const m of (value||'').matchAll(candidates)){
    if(m.index&&/[a-z0-9@]/i.test(value[m.index-1]))continue;
    try{
      const url=new URL(destination(m[0],value[m.index-1]));
      if(!['https:','http:'].includes(url.protocol)||url.username||url.password||!url.hostname)continue;
      results.add(url.href);
    }catch{}
    if(results.size===16)break;
  }
  return [...results];
}
// Public destinations only. Never resolve a shared route against the
// recipient's account, saved decks, invitations or browsing history.
const directory='https://evercrafting.github.io/evercraft-prototype/#/cards';
const publicPages=new Map([
  [directory,{title:'Card Directory',detail:'Browse Magic cards and explore their printings.'}],
  [directory+'/commanders',{title:'Commander Discovery',detail:'Explore legendary creatures and find a commander for your next deck.'}]
]);
let catalog,index;
export function linkSummary(href,cards){
  const url=new URL(href);
  const page=publicPages.get(url.href);
  if(page)return {host:url.host,context:'EverCraft',...page};
  if(!url.username&&!url.password&&url.origin==='https://scryfall.com'&&url.pathname.startsWith('/card/')&&cards){
    if(catalog!==cards){
      catalog=cards;
      index=new Map(Object.values(cards).filter(c=>c?.uri&&c.n).map(c=>[c.uri,c]));
    }
    const card=index.get(url.origin+url.pathname);
    if(card){
      const print=card.set&&card.cn?[card.set,'#'+card.cn].join(' '):'';
      const cost=Number.isFinite(card.mv)?'Mana value '+card.mv:'';
      const context=[print,cost].filter(Boolean).join(' · ');
      const text=[card.tl,card.ot].filter(Boolean).join(' · ');
      const detail=text.length<=240?text:Array.from(text).slice(0,239).join('').replace(/\s+\S*$/u,'')+'…';
      const tile=typeof card.s==='string'&&/^[a-z0-9-]{1,100}$/.test(card.s)?card.s:undefined;
      return {host:url.host,title:card.n,context,detail,tile};
    }
  }
  return {host:url.host,title:url.pathname==='/'?url.origin:url.pathname,detail:''};
}
// Only read public artwork already held by this installation. A chat must
// never prefetch a shared destination or disclose which card was mentioned.
async function paintTile(canvas,tile){
  let bitmap;
  try{
    const path=new URL('img/'+tile+'.webp',document.baseURI);
    const hit=await caches.match(path.href,{cacheName:'ec5-tile-art-v1'})
      ||await caches.match(path.href,{cacheName:'ec5-launch-art-v1'});
    if(!canvas.isConnected||!hit?.ok||hit.redirected||hit.url&&hit.url!==path.href||
        hit.headers.get('content-type')?.split(';')[0]!=='image/webp')return;
    const bytes=await hit.blob();
    if(!canvas.isConnected||bytes.size>512*1024)return;
    bitmap=await createImageBitmap(bytes,{resizeWidth:120,resizeHeight:168});
    if(!canvas.isConnected)return;
    canvas.getContext('2d').drawImage(bitmap,0,0,120,168);
    canvas.parentNode.classList.add('has-art');
  }catch{/* Missing cache or unsupported decoder keeps the local title. */}
  finally{bitmap?.close();}
}
export function addLinkCard(parent,href){
  const summary=linkSummary(href,window.EC5?.cards);
  const a=document.createElement('a');
  a.className='chat-link-card';
  a.href=href;a.target='_blank';a.rel='noopener noreferrer nofollow';a.referrerPolicy='no-referrer';
  for(const [tag,value,cls] of [['small',summary.host],['span',summary.title,'chat-link-title'],['b',summary.context],['span',summary.detail,'chat-link-detail']]){
    if(!value)continue;
    // Grouped messages hide sender <strong> elements. Preview titles
    // have their own role and must remain visible on every message.
    const part=document.createElement(tag);
    if(cls)part.className=cls;
    part.dir='ltr';part.textContent=value;a.append(part);
  }
  parent.append(a);
  if(summary.tile){
    const tile=document.createElement('i');
    tile.className='chat-card-tile';
    tile.setAttribute('aria-hidden','true');
    tile.textContent=summary.title.split(/\s+/u).slice(0,2).map(word=>Array.from(word)[0]).join('').toUpperCase();
    const canvas=document.createElement('canvas');
    canvas.width=120;canvas.height=168;
    tile.append(canvas);a.append(tile);
    a.classList.add('chat-print');
    void paintTile(canvas,summary.tile);
  }
  return a;
}

// Persist only per-device presentation choices under the hashed chat namespace.
// Never mark a message read, change server delivery, or expose the preferences
// of another signed-in account.
export function alertSettings(key,storage,now=Date.now()){
  // Read-only badge callers may use defaults. A failed preference read
  // must never become the base of a write to an existing conversation.
  let raw;
  try{raw=storage.getItem(key);}catch{}
  return parseAlerts(raw,now);
}
function parseAlerts(raw,now=Date.now()){
  let saved;
  try{saved=JSON.parse(raw||'{}');}catch{}
  const until=saved?.until;
  return {until:until===-1||Number.isSafeInteger(until)&&until<=8.64e15&&until>now?until:0,
    sound:saved?.sound===true,notice:saved?.notice!==false};
}
export function localAlerts(host,signal){
  let key,timer,context,listener,disposed=false;
  const notice=document.createElement('div');
  notice.className='chat-arrival';notice.hidden=true;notice.setAttribute('role','status');
  host.append(notice);
  const current=()=>parseAlerts(localStorage.getItem(key));
  function releaseAudio(){
    const previous=context;
    context=null;
    if(previous)void previous.close().catch(()=>{});
  }
  function hide(){clearTimeout(timer);notice.hidden=true;notice.textContent='';}
  function audio(){
    if(!context)context=new AudioContext();
    if(context.state==='suspended')void context.resume().catch(()=>{});
    return context;
  }
  function ping(){
    const ctx=audio();
    if(ctx.state!=='running')return;
    const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime;
    osc.frequency.value=680;
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(.045,t+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.18);
    osc.connect(gain);gain.connect(ctx.destination);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
    osc.start(t);osc.stop(t+.19);
  }
  const unlock=()=>{
    if(!key||disposed||!window.AudioContext)return;
    try{
      const prefs=current();
      if(!prefs.until&&prefs.sound&&!document.hidden)audio();
      else releaseAudio();
    }catch{releaseAudio();}
  };
  host.addEventListener('pointerdown',unlock,{passive:true,signal});
  host.addEventListener('close',hide,{signal});
  function background(){
    hide();
    releaseAudio();
  }
  // A suspended Web Audio graph can play the tail of an old chime on
  // return. Drop it and let the next gesture unlock a fresh graph.
  const surface=host.parentElement||host;
  const rearm=()=>{
    surface.removeEventListener('pointerup',rearm);
    surface.removeEventListener('keydown',rearm);
    unlock();
  };
  function foreground(){
    if(disposed||document.hidden)return;
    refresh();
    surface.addEventListener('pointerup',rearm,{signal,passive:true});
    surface.addEventListener('keydown',rearm,{signal});
  }
  function refresh(){
    if(!key||disposed)return;
    try{
      const prefs=current();
      if(prefs.until||!prefs.notice)hide();
      if(prefs.until||!prefs.sound)releaseAudio();
      listener?.(prefs);
    }catch{hide();releaseAudio();}
  }
  document.addEventListener('visibilitychange',()=>document.hidden?background():foreground(),{signal});
  window.addEventListener('pagehide',background,{signal});
  window.addEventListener('pageshow',event=>{if(event.persisted)foreground();},{signal});
  window.addEventListener('storage',e=>{if(!e.key||e.key===key)refresh();},{signal});
  function dispose(){
    if(disposed)return;
    disposed=true;hide();notice.remove();listener=null;key=null;
    releaseAudio();
  }
  signal.addEventListener('abort',dispose,{once:true});
  return {
    dispose,refresh,
    activate(namespace,render){
      if(disposed)return;
      if(key!==namespace+':alerts'){hide();releaseAudio();}
      key=namespace+':alerts';listener=render;refresh();
    },
    save(patch){
      if(!key||disposed)return false;
      try{
        const value={...current(),...patch};
        localStorage.setItem(key,JSON.stringify(value));
        refresh();
        window.dispatchEvent(new Event('evercraft:chat-alert-change'));
        // Use the unmute gesture itself, without playing a sample.
        if(patch.until===0&&value.sound)unlock();
        if(patch.sound&&!value.until&&!document.hidden)try{ping();}catch{}
        return true;
      }catch{return false;}
    },
    incoming(covered){
      if(disposed||!key||document.hidden)return;
      try{
        const prefs=current();
        if(prefs.until)return;
        if(covered&&prefs.notice){
          hide();notice.textContent='New message';notice.hidden=false;
          timer=setTimeout(hide,3000);
        }
        if(prefs.sound)ping();
      }catch{}
    }
  };
}

// Search only authorized text supplied by the active conversation. Keep match
// offsets in the original case (some Unicode case folds change string length).
let graphemes;
export function messageMatcher(value){
  const clean=text=>text.normalize('NFC').replace(/\s+/gu,' ').trim();
  const term=clean(value);
  const literal=term&&new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'iu');
  if(!graphemes&&typeof Intl.Segmenter==='function')graphemes=new Intl.Segmenter(undefined,{granularity:'grapheme'});
  return (text,preview=true)=>{
    const message=clean(text);
    if(!message)return null;
    // Count matches beyond the visible page without allocating snippets.
    if(!preview)return !literal||literal.test(message);
    if(!literal)return {before:message,match:'',after:''};
    const found=literal.exec(message);
    if(!found)return null;
    // Keep the match near the start even on small screens. Don't split a
    // composed character or family emoji at the snippet boundary.
    // A mark boundary inside a ligature can produce a zero-width highlight.
    // Expand both ends, including a query inside a joined emoji or flag.
    const parts=/[^\x00-\x7f]/.test(message)?graphemes?.segment(message):null;
    // WebKit can include the preceding character when containing() is
    // called on a leading surrogate. Query the other half of that pair.
    const containing=i=>parts?.containing(message.codePointAt(i)>0xffff?i+1:i);
    const first=containing(found.index)?.index??found.index;
    const end=found.index+found[0].length;
    const tail=containing(end-1);
    const last=tail?tail.index+tail.segment.length:end;
    const offset=Math.max(0,first-12);
    const start=offset?(containing(offset)?.index??
      (/[\uDC00-\uDFFF]/.test(message[offset])?offset-1:offset)):0;
    return {before:(start?'…':'')+message.slice(start,first),
      match:message.slice(first,last),after:message.slice(last)};
  };
}
