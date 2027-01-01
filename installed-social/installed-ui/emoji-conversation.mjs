import {bindSocialSearchClear} from './search-clear.mjs';
// System glyphs only. Reuse the same catalog in both chats and reaction menus.
const segments=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
const emoji=/^(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|[\u{E0020}-\u{E007F}]|\u200D\p{Extended_Pictographic})*)$/u;
export function emojiSize(text){
  if(!segments||!text||text.length>150)return '';
  let n=0;
  for(const {segment} of segments.segment(text)){
    if(!segment.trim())continue;
    if(!emoji.test(segment)||++n>6)return '';
  }
  return n===1?'one':n?'few':'';
}
function add(parent,tag,cls,text=''){
  const el=document.createElement(tag);
  el.className=cls;el.textContent=text;parent.append(el);
  return el;
}
function button(parent,text,label,handler){
  const b=add(parent,'button','',text);
  b.type='button';b.setAttribute('aria-label',label);b.title=label;b.onclick=handler;
  return b;
}
const quick=['❤️','😂','🔥','😮','😢','👍'];
const tones=['','🏻','🏼','🏽','🏾','🏿'];
const categories=['◷','😀','👋','🐻','🍔','🚗','⚽','💡','🔣','🏁'];
// Browser Unicode support is a hint, not a catalog filter. Entries beyond
// the local tables remain selectable by name and insert the actual sequence.
let native;
try{native=new RegExp('^\\p{RGI_Emoji}$','v');}catch{}
const recognized=value=>native?native.test(value):!(/\p{Unassigned}/u.test(value));
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/\p{Mark}/gu,'').replace(/[-_:]/g,' ');
const aliases=new Map([['😂','lol laughing crying'],['❤️','love red heart'],['👍','yes like +1'],
  ['🙏','please thank you prayer'],['🔥','lit hot'],['😢','sad crying'],['🎉','party celebrate']]);
let catalog;
async function load(){
  if(catalog)return catalog;
  const data=(await import('./emoji-data.mjs')).default;
  const groups={};
  for(const [category,rows] of Object.entries(data)){
    const known=[],newer=[];
    for(const row of rows)(recognized(row[0])?known:newer).push(row);
    groups[category]=known.concat(newer);
  }
  const entries=Object.values(groups).flat(),index=new Map(),terms=new Map();
  for(const row of entries){
    terms.set(row,normalize(row[1]+' '+(aliases.get(row[0])||'')));
    for(const symbol of [row[0],...row[2]||[]]){
      // A pasted sequence can omit presentation selectors. Index it by
      // the fully qualified variant so the requested tone survives lookup.
      const choice=[symbol,row[1]];
      index.set(symbol,choice);
      index.set(symbol.replaceAll('️',''),choice);
    }
  }
  return catalog={groups,entries,index,terms};
}
export function emojiPicker(host,signal){
  const sheet=add(host,'dialog','emoji-sheet');
  sheet.setAttribute('aria-label','Emoji picker');
  const head=add(sheet,'div','emoji-head');
  const searchHost=add(head,'div','social-search-clear-field');
  const search=add(searchHost,'input','');
  search.type='search';search.placeholder='Search emojis';search.setAttribute('aria-label',search.placeholder);
  search.autocomplete='off';search.maxLength=48;
  const searchClear=bindSocialSearchClear(search,searchHost,{signal,active:()=>sheet.open});
  const tone=button(head,'👋','Skin tone',()=>showTones(toneList.hidden));
  button(head,'×','Close emoji picker',()=>sheet.close());
  const toneList=add(sheet,'div','emoji-tones');
  function showTones(open){
    toneList.hidden=!open;
    tone.setAttribute('aria-expanded',String(open));
  }
  showTones(false);
  sheet.oncancel=e=>{
    if(toneList.hidden)return;
    e.preventDefault();showTones(false);tone.focus({preventScroll:true});
  };
  const label=add(sheet,'strong','emoji-label');label.setAttribute('aria-live','polite');
  const grid=add(sheet,'div','emoji-grid');
  const tabs=add(sheet,'div','emoji-tabs');
  let key,tint=0,history=[],selected,choose,rev=0;
  function save(){
    if(key)try{localStorage.setItem(key,JSON.stringify({history,tint}));}catch{}
  }
  function account(namespace){
    key=namespace;
    try{
      const data=JSON.parse(localStorage.getItem(key));
      history=Array.isArray(data?.history)?data.history.filter(v=>typeof v==='string'&&v.length<=32).slice(0,24):[];
      tint=Number.isInteger(data?.tint)&&tones[data.tint]!==undefined?data.tint:0;
    }catch{history=[];tint=0;}
  }
  const toned=row=>tint&&row[2]?.[tint-1]||row[0];
  function remember(value){
    if(!value||!emoji.test(value))return;
    history=[value,...history.filter(v=>v!==value)].slice(0,24);save();
  }
  // Tone is a display preference, not a new search. Keep the mounted
  // pages, scroll position, exact pasted sequences and recents intact.
  const variants=new Map();
  function paint(choice,row){
    const symbol=toned(row),fallback=!recognized(symbol);
    choice.textContent=fallback?row[1]:symbol;
    choice.classList.toggle('emoji-name',fallback);
  }
  function syncTone(){
    tone.textContent='👋'+tones[tint];
    [...toneList.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===tint)));
  }
  tones.forEach((v,i)=>button(toneList,'👋'+v,['Default','Light','Medium light','Medium','Medium dark','Dark'][i]+' skin tone',()=>{
    showTones(false);tone.focus({preventScroll:true});
    if(tint===i)return;
    tint=i;save();syncTone();
    for(const [choice,row] of variants)paint(choice,row);
  }));
  // Keep the entire library one Tab stop away from the categories.
  // Native button activation still handles Enter, Space and touch.
  const arrow=e=>!e.isComposing&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey;
  search.onkeydown=e=>{
    if(e.key!=='ArrowDown'||!arrow(e)||!grid.firstElementChild)return;
    e.preventDefault();grid.firstElementChild.focus();
  };
  grid.addEventListener('focusin',e=>{
    const choice=e.target;
    if(choice.tagName!=='BUTTON'||choice.tabIndex===0)return;
    const previous=grid.querySelector('[tabindex="0"]');
    if(previous)previous.tabIndex=-1;
    choice.tabIndex=0;
  },{signal});
  function move(e,page){
    if(!arrow(e)||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
    const start=e.target;
    if(start.tagName!=='BUTTON')return;
    e.preventDefault();
    const forward=e.key==='ArrowRight'||e.key==='ArrowDown';
    const vertical=e.key==='ArrowDown'||e.key==='ArrowUp';
    const step=forward?'nextElementSibling':'previousElementSibling';
    const top=start.offsetTop;
    if(forward&&grid.lastElementChild.offsetTop<=top+start.offsetHeight)page();
    // The recent heading spans a row, and fallback names span two cells.
    // Walk only adjacent rows and use their rendered positions after rotation.
    const center=el=>el.offsetLeft+el.offsetWidth/2;
    const x=center(start);
    let target;
    for(let cell=start[step];cell;cell=cell[step]){
      if(cell.tagName!=='BUTTON')continue;
      if(!vertical){target=cell;break;}
      if(cell.offsetTop===top)continue;
      if(target&&cell.offsetTop!==target.offsetTop)break;
      if(!target||Math.abs(center(cell)-x)<Math.abs(center(target)-x))target=cell;
    }
    if(target)target.focus();
    else if(e.key==='ArrowUp')search.focus();
  }
  const choices=new WeakMap();
  let searching=false;
  function cell(parent,row){
    const choice=button(parent,'',row[1],()=>{
      const symbol=toned(row);
      if(!choose||choose(symbol)===false){label.textContent='Message is full';return;}
      remember(symbol);sheet.close();
    });
    choice.tabIndex=-1;
    choices.set(choice,row);
    paint(choice,row);
    if(row[2])variants.set(choice,row);
    return choice;
  }
  function draw(){
    const {groups,entries,index,terms}=catalog;
    const q=search.value.trim().toLowerCase();
    const names=['Recent',...Object.keys(groups)];
    const words=normalize(q).trim().split(/\s+/);
    const recent=history.map(v=>index.get(v)).filter(Boolean);
    const exact=index.get(q);
    const rows=exact?[exact]:
      q?entries.filter(row=>words.every(word=>terms.get(row).includes(word))):
      selected?groups[names[selected]]:entries;
    // Recents occupy the first few cells. Keep the complete library in the same scroll surface.
    const home=!selected&&!q;
    if(!searching||!q)syncTone();
    variants.clear();
    const title=q?(rows.length?'Search results':'No emojis found'):
      home&&!recent.length?'All emojis':names[selected];
    if(label.textContent!==title)label.textContent=title;
    if(!searching||!q)for(const [i,tab] of [...tabs.children].entries())tab.setAttribute('aria-pressed',String(!q&&i===selected));
    // Search results keep catalog order. Retain matching buttons when
    // refining or broadening a query, including the exact pasted tone.
    const pageSize=84;
    let offset=0;
    if(q&&searching){
      const first=rows.slice(0,pageSize);
      const keep=new Set(first);
      for(const choice of [...grid.children]){
        const row=choices.get(choice);
        if(!keep.has(row))choice.remove();
        else{
          if(row[2])variants.set(choice,row);
          if(choice.tabIndex===0)choice.tabIndex=-1;
        }
      }
      const fragment=document.createDocumentFragment();
      let next=grid.firstElementChild;
      for(const row of first){
        if(next&&choices.get(next)===row)next=next.nextElementSibling;
        else grid.insertBefore(cell(fragment,row),next);
      }
      offset=first.length;
    }else grid.replaceChildren();
    searching=!!q;
    if(home&&recent.length){
      for(const row of recent)cell(grid,row);
      add(grid,'strong','emoji-all','All emojis');
    }
    function page(){
      if(offset>=rows.length)return;
      const chunk=document.createDocumentFragment();
      for(const row of rows.slice(offset,offset+pageSize))cell(chunk,row);
      offset+=pageSize;grid.append(chunk);
    }
    if(!offset)page();
    grid.scrollTop=0;
    if(grid.firstElementChild)grid.firstElementChild.tabIndex=0;
    grid.onkeydown=e=>move(e,page);
    grid.onscroll=()=>{if(offset<rows.length&&grid.scrollHeight-grid.scrollTop-grid.clientHeight<180)page();};
  }
  search.oninput=()=>{if(catalog)draw();};
  search.enterKeyHint='search';
  search.spellcheck=false;
  async function open(fn){
    const token=++rev;
    searching=false;choose=fn;search.value='';searchClear.sync();showTones(false);
    selected=0;
    sheet.showModal();
    label.textContent='Loading emojis…';
    try{await load();}catch{label.textContent='Couldn’t load emojis. Reopen to retry.';return;}
    if(signal.aborted||!sheet.open||token!==rev)return;
    if(!tabs.children.length)['Recent',...Object.keys(catalog.groups)].forEach((name,i)=>{
      button(tabs,categories[i],name,()=>{
        selected=i;search.value='';searchClear.sync();showTones(false);draw();
        tabs.children[i].scrollIntoView({block:'nearest',inline:'nearest'});
      });
    });
    draw();
    tabs.scrollLeft=0;
  }
  // Do not raise the system keyboard until the user explicitly taps search.
  sheet.autofocus=true;
  sheet.onclick=e=>{if(e.target===sheet&&e.clientY<sheet.getBoundingClientRect().top)sheet.close();};
  sheet.onclose=()=>{if(!sheet.open){variants.clear();grid.replaceChildren();grid.onscroll=grid.onkeydown=null;search.value='';searchClear.sync();choose=null;}};
  function attach(input,send){
    input.addEventListener('input',e=>{
      if(e.isComposing||!e.data||e.data.length>32||emojiSize(e.data)!=='one')return;
      remember(e.data);
    },{signal});
    const smile=button(send.parentNode,'','Choose emoji',()=>{
      const start=input.selectionStart,end=input.selectionEnd;
      open(symbol=>{
        if(input.value.length-end+start+symbol.length>input.maxLength)return false;
        input.setRangeText(symbol,start,end,'end');
        input.dispatchEvent(new Event('input',{bubbles:true}));
        sheet.close();input.focus({preventScroll:true});
      });
    });
    smile.className='emoji-open';
    smile.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M8 14q4 5 8 0M9 9v.7M15 9v.7"/></svg>';
    send.before(smile);
  }
  return {attach,account,open,remember,quick:()=>quick.map(v=>v==='👍'?v+tones[tint]:v),dispose:()=>sheet.remove()};
}

export function reactions({host,signal,picker,group,scroll,request,menu}){
  const list=add(host,'dialog','chat-sheet reaction-list');
  list.setAttribute('aria-label','Reactions');
  const status=add(host,'div','reaction-status');
  status.setAttribute('role','status');
  let viewer,thread,names,records=new Map(),active=false,disabled=false,serial=0,notice,inspected;
  const rows=new Map(),pending=new Map();
  const kind=group?'group':'direct';
  const votes=id=>rows.get(id)||new Map();
  const people=new Map();
  const header=add(list,'header','');
  const heading=add(header,'strong','');
  const done=button(header,'Done','Done',()=>list.close());
  function clearPeople(){
    inspected=undefined;
    for(const row of people.values())row.remove();
    people.clear();
    heading.textContent='';
  }
  list.onclose=()=>{if(!list.open)clearPeople();};
  function details(id){
    if(inspected!==id){clearPeople();inspected=id;list.scrollTop=0;}
    const current=votes(id);
    const title='Reactions · '+current.size;
    if(heading.textContent!==title)heading.textContent=title;
    // Polling can change the order of actors. Keep existing controls and
    // their reading position stable, including the focused Remove button.
    for(const [actor,row] of people){
      if(current.has(actor))continue;
      if(row.contains(document.activeElement))done.focus({preventScroll:true});
      row.remove();people.delete(actor);
    }
    for(const [actor,symbol] of current){
      let row=people.get(actor);
      if(!row){
        row=add(list,'div','reaction-person');
        people.set(actor,row);
        add(row,'span','');add(row,'span','');
        if(actor===viewer)button(row,'Remove','Remove reaction',()=>{
          const latest=votes(id).get(actor);
          list.close();
          if(latest)void change(id,latest);
        });
      }
      const name=actor===viewer?'You':names?.get(actor)||'Participant';
      if(row.children[0].textContent!==name)row.children[0].textContent=name;
      if(row.children[1].textContent!==symbol)row.children[1].textContent=symbol;
    }
    if(!list.open)list.showModal();
  }
  function paint(id){
    const item=records.get(id);
    if(!item)return;
    const old=item.row.querySelector('.reaction-counts');
    if(!old&&!votes(id).size)return;
    const counts=new Map();
    for(const v of votes(id).values())counts.set(v,(counts.get(v)||0)+1);
    const mine=votes(id).get(viewer);
    const signature=JSON.stringify([[...counts],mine]);
    if(old?.dataset.counts===signature)return;
    const follow=scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<30;
    const before=item.row.getBoundingClientRect(),above=before.bottom<=scroll.getBoundingClientRect().top;
    old?.remove();
    if(counts.size){
      const bar=document.createElement('div');bar.className='reaction-counts';bar.dataset.counts=signature;
      for(const [v,n] of counts){
        const b=button(bar,v+' '+n,(v===mine?'Remove ':'React with ')+v+', '+n,()=>change(id,v));
        b.setAttribute('aria-pressed',String(v===mine));
      }
      button(bar,'•••','View reactions',()=>details(id));
      item.trigger.after(bar);
    }
    if(follow)scroll.scrollTop=scroll.scrollHeight;
    else if(above)scroll.scrollTop+=item.row.getBoundingClientRect().height-before.height;
  }
  async function change(id,symbol){
    if(!active||!records.has(id)||pending.has(id)||signal.aborted||!emoji.test(symbol))return;
    const map=votes(id),prior=map.get(viewer),next=prior===symbol?'':symbol;
    rows.set(id,map);pending.set(id,true);serial++;
    if(next){map.set(viewer,next);picker.remember(next);}else map.delete(viewer);
    paint(id);
    try{
      await request('reactions.set',{kind,thread,target:id,symbol:next});
    }catch{
      if(!signal.aborted){
        if(prior)map.set(viewer,prior);else map.delete(viewer);
        paint(id);status.textContent='Couldn’t save reaction. Try again.';
        clearTimeout(notice);notice=setTimeout(()=>status.textContent='',3000);
      }
    }finally{pending.delete(id);void refresh();}
  }
  async function refresh(){
    const rev=++serial;
    if(!viewer||!request||disabled||signal.aborted||!records.size)return;
    const targets=[...records.keys()].reverse();
    try{
      for(let i=0;i<targets.length;i+=40){
        const batch=targets.slice(i,i+40);
        const data=await request('reactions.read',{kind,thread,targets:batch});
        if(rev!==serial||signal.aborted)return;
        if(!Array.isArray(data)||data.length>640)throw Error();
        const result=new Map(batch.map(id=>[id,new Map()]));
        for(const row of data){
          if(!result.has(row.target)||typeof row.actor!=='string'||typeof row.symbol!=='string'||row.symbol.length>32||!emoji.test(row.symbol))throw Error();
          result.get(row.target).set(row.actor,row.symbol);
        }
        active=true;
        for(const [id,map] of result)if(!pending.has(id)){
          rows.set(id,map);paint(id);
        }
        if(list.open&&result.has(inspected)){
          if(votes(inspected).size)details(inspected);else list.close();
        }
      }
    }catch(error){
      if(signal.aborted||rev!==serial)return;
      if(!active&&[400,403,404].includes(error.status))disabled=true;
      active=false;rows.clear();list.close();menu.querySelector('.reaction-quick')?.remove();
      for(const id of records.keys())paint(id);
    }
  }
  function update(items){
    records=items;
    for(const id of rows.keys())if(!records.has(id))rows.delete(id);
    if(list.open&&!records.has(inspected))list.close();
    for(const id of rows.keys())paint(id);
    void refresh();
  }
  function options(id){
    if(!active||!records.has(id))return;
    const line=add(menu,'div','reaction-quick');
    for(const v of picker.quick()){
      const b=button(line,v,'React '+v,()=>{menu.close();change(id,v);});
      b.setAttribute('aria-pressed',String(votes(id).get(viewer)===v));
    }
    button(line,'+','More reactions',()=>{menu.close();picker.open(v=>change(id,v));});

  }
  return {update,refresh,options,identify:(me,key,people)=>{viewer=me;thread=key;names=people;void refresh();},
    dispose:()=>{serial++;clearTimeout(notice);clearPeople();list.remove();status.remove();rows.clear();}};
}
