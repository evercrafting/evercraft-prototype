const assert=require("node:assert/strict");
const {test}=require("node:test");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const app=readFileSync("app.js","utf8");
function extract(start,end){
  const a=app.indexOf(start),b=app.indexOf(end,a);
  assert(a>=0&&b>a);return app.slice(a,b);
}
function node(parent=null){
  const classes=new Set();
  return {parent,nodeType:1,isConnected:true,scrollTop:0,mutations:0,
    contains(n){for(let p=n;p;p=p.parent)if(p===this)return true;return false},
    classList:{contains:k=>classes.has(k),toggle(k,v){v?classes.add(k):classes.delete(k)}},
    addEventListener(_name,fn){this.scroll=()=>fn({currentTarget:this})}};
}
test("only a mounted motion surface, its visibility ancestors or its replacement trigger geometry sync",()=>{
  const f=runInNewContext(extract("function motionSurfaceChanged(","/* Bottom dock:")+"\nmotionSurfaceChanged");
  const html=node(),body=node(html),dock=node(body),rail=node(dock),screen=node(body),row=node(screen),jump=node(screen),button=node(jump);
  const attr=target=>({type:"attributes",target}),child=target=>({type:"childList",target});
  for(const surface of [dock,jump]){
    // Asynchronous art, price chips, browse pages and arbitrary child-list changes.
    assert.equal(f([attr(row),child(row),child(screen)],surface,surface),false);
    assert.equal(f([attr(body)],surface,surface),true);
    assert.equal(f([child(surface)],surface,surface),true);
    assert.equal(f([],surface,node(body)),true);
    assert.equal(f([],surface,null),true);
    assert.equal(f([attr(row)],null,null),false);
  }
  assert.equal(f([attr(rail)],dock,dock),true);
  assert.equal(f([attr(button)],jump,jump),true);
  assert.equal(f([attr(dock)],jump,jump),false);
});
function headerHarness(){
  let main=node(),header=node(),id=0,reads=0;
  const window=node(),frames=new Map();
  const document={querySelector(selector){reads++;return selector===".bar"?header:main}};
  const context={window,document,bindDeckCoverPrices(){},M:{base:"home"},
    requestAnimationFrame(fn){frames.set(++id,fn);return id},
    cancelAnimationFrame(n){frames.delete(n)},re(){return main?.scrollTop||window.scrollY||0}};
  const code=extract("var headerScrollFrame=0,","window.addEventListener(\"scroll\",scheduleHeaderScroll");
  // Exercise the actual route binding and scroll callback, not a parallel implementation.
  const api=runInNewContext(code+"\n({Fu,scheduleHeaderScroll})",context);
  const flush=()=>{for(const [key,fn] of [...frames]){frames.delete(key);fn()}};
  return {api,window,get main(){return main},get header(){return header},get reads(){return reads},
    get pending(){return frames.size},flush,scroll(top){main.scrollTop=top;main.scroll()},
    replace(top){const old=main;old.isConnected=false;header.isConnected=false;main=node();main.scrollTop=top;header=node();api.Fu();return old}};
}
test("header schedules one frame only when its actual scroll threshold changes",()=>{
  const h=headerHarness();h.api.Fu();const reads=h.reads;
  for(let i=0;i<=4;i++)h.scroll(i);
  assert.equal(h.pending,0);
  h.scroll(5);h.scroll(20);assert.equal(h.pending,1);h.flush();
  assert(h.header.classList.contains("scrolled"));
  for(let i=21;i<500;i++)h.scroll(i);
  assert.equal(h.pending,0,"no frame work for continuous movement on the same side of the threshold");
  assert.equal(h.reads,reads,"no per-scroll document queries");
  h.scroll(0);h.scroll(40);h.flush();assert(h.header.classList.contains("scrolled"),"reversal does not paint stale state");
  h.scroll(0);h.flush();assert(!h.header.classList.contains("scrolled"));
});
test("replacing a route cancels stale threshold work and ignores detached scrollports",()=>{
  const h=headerHarness();h.api.Fu();h.scroll(10);assert.equal(h.pending,1);
  const old=h.replace(0);assert.equal(h.pending,0);
  old.scrollTop=200;old.scroll();assert.equal(h.pending,0);
  h.scroll(10);h.flush();assert(h.header.classList.contains("scrolled"));
});
test("decklist return button only writes its reflected hidden attribute on a threshold change",()=>{
  const code=extract("  function sync(){\n    const hidden=main.scrollTop<header.offsetHeight;","  main.addEventListener(\"scroll\",sync");
  let writes=0,hidden=true;
  const main={scrollTop:0},header={offsetHeight:100};
  const button={get hidden(){return hidden},set hidden(v){writes++;hidden=v}};
  const sync=runInNewContext(code+"\nsync",{main,header,button});
  for(let i=0;i<100;i++){main.scrollTop=i;sync()}
  assert.equal(writes,0);
  for(let i=100;i<300;i++){main.scrollTop=i;sync()}
  assert.equal(writes,1);assert.equal(hidden,false);
  main.scrollTop=5;sync();assert.equal(writes,2);assert.equal(hidden,true);
});

test("decklist scan reads only adjacent live groups on stable scroll, preserving exact jumps and Tokens",()=>{
  const code=extract("function ha(){","var Nr=0;");
  const parent={children:[]};
  let top=0,reads=0,selected;
  const main={get scrollTop(){return top},scrollHeight:1200,clientHeight:300,
    getBoundingClientRect(){reads++;return {top:80}}};
  const ids=["Commander","Creature","Artifact","Enchantment","Instant","Sorcery","Land"];
  const positions=[100,200,300,400,500,600,700];
  const qn={jump:null,active:null},byId={"listmain":main,"decklist-results":parent};
  function create(id,position){
    const part={id:"sec-"+id,parentElement:parent,nextElementSibling:null,
      getBoundingClientRect(){reads++;return {top:80+position-top}}};
    byId[part.id]=part;return part;
  }
  for(let i=0;i<ids.length;i++)parent.children.push(create(ids[i],positions[i]));
  for(let i=0;i<parent.children.length-1;i++)parent.children[i].nextElementSibling=parent.children[i+1];
  byId["sec-Tokens"]=create("Tokens",880);
  const doc={getElementById:id=>byId[id]||null,querySelector:()=>({dataset:{jump:ids[0]}})};
  const scan=runInNewContext(code+"\nha",{document:doc,M:{base:"list"},qn,decklistSectionBatch:null,Ni(id){selected=id;qn.active=id},clearDecklistJump(){qn.jump=null}});
  const wanted=t=>t>=872||900-t<2&&t>0?"Tokens":ids.filter((_,i)=>positions[i]-t<=8).at(-1)||ids[0];
  for(const target of [0,100,140,180,205,650,900,430,150,870,873,0,900]){
    top=target;scan();assert.equal(selected,wanted(target),"selection matches original scan at "+target);
  }
  top=0;scan();
  for(const offset of [1,16,40,70,90]){
    reads=0;top=offset;scan();
    assert.equal(selected,"Commander","first group stays selected above the card list");
    assert(reads<=3,"preamble scroll reads only main, Tokens and the current first group");
  }
  top=105;scan();reads=0;top=115;scan();
  assert.equal(selected,"Commander");
  assert(reads<=4,"stable section needs main, Tokens and at most two adjacent group bounds");
  // Geometry is read live: group positions can change during accordion motion.
  const creature=byId["sec-Creature"];creature.getBoundingClientRect=()=>({top:80+110-top});
  scan();assert.equal(selected,"Creature");
  qn.jump={main,goal:500};top=250;scan();assert.equal(selected,"Creature","active jump suppresses intermediate highlight");
  top=500;scan();assert.equal(qn.jump,null);assert.equal(selected,wanted(500));
  delete byId["sec-Tokens"];top=900;scan();assert.equal(selected,"Land","last non-token group wins at end");
});
