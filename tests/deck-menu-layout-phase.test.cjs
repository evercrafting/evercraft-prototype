const assert=require('node:assert/strict'),{test}=require('node:test'),vm=require('node:vm'),fs=require('node:fs');
const app=fs.readFileSync('app.js','utf8');
const extract=(from,to)=>app.slice(app.indexOf('function '+from+'('),app.indexOf('function '+to+'('));
const source=extract('decklistCardMenuPose','decklistCardMenuTriggerTransform')+
  extract('compactPopupTiming','decklistCardMenuTrigger')+
  extract('cardQuickActionMenu','syncDecklistCardMenuAnchor');
function fixture({reduced=false,vw=390,vh=844,vx=0,vy=0,dockTop=760,dockHeight=60,safeTop=47,safeBottom=34,height=112,box={left:300,top:120,width:44,height:44}}={}){
  const events=[],animations=[];let mounted=false,locked=false;
  const read=name=>{assert.equal(locked,false,'Geometry/style read after focus: '+name);events.push(name);};
  const list={style:{},animate(k,o){animations.push({target:'list',k,o});}}, action={};
  const make=type=>({style:{},dataset:{},setAttribute(){},addEventListener(){},animate(k,o){animations.push({target:type,k,o});return {finished:new Promise(()=>{})};},
    querySelector(s){return s==='.deck-card-actions-list'?list:action;},
    get offsetHeight(){assert(mounted);read('menu-height');return height;},
    get offsetWidth(){assert(mounted);read('menu-width');return Number.parseFloat(this.style.inlineSize);}});
  const menu=make('div'),backdrop=make('button'),root={},dock={getClientRects(){read('dock-rects');return [1]},getBoundingClientRect(){read('dock-box');return {height:dockHeight,top:dockTop}}};
  const trigger={getClientRects(){read('trigger-rects');return box?[1]:[]},getBoundingClientRect(){read('trigger-box');return box}};
  const context={document:{documentElement:root,getElementById:id=>id==='dock'?dock:null,createElement:type=>type==='div'?menu:backdrop},
    window:{visualViewport:{width:vw,height:vh,offsetLeft:vx,offsetTop:vy}},innerWidth:vw,innerHeight:vh,
    getComputedStyle(el){read(el===root?'root-style':'menu-style');return {getPropertyValue:key=>({'--sat':safeTop+'px','--sab':safeBottom+'px','--ec-popup-enter':'220ms','--ec-popup-curve':'cubic-bezier(.22,.8,.25,1)','--ec-popup-scale':'.92'})[key]||''}},
    matchMedia:()=>({matches:reduced}),floatingNotice:null,mountShellOverlay(b,m){
      assert.equal(b,backdrop);assert.equal(m,menu);assert.match(menu.style.inlineSize,/px$/);
      mounted=true;events.push('mount');
    },activateCoreModal(m,t,initial){assert.equal(m,menu);assert.equal(t,trigger);assert.equal(initial,action);assert(mounted);events.push('focus');locked=true;},
    syncFloatingNotice(){events.push('notice');},settleDecklistCardMenuMotion(){},dismissSheet(){}};
  const api=vm.runInNewContext(source+';({cardQuickActionMenu,readDecklistCardMenuAnchor,sizeDecklistCardMenu,positionDecklistCardMenu,placeDecklistCardMenu,decklistCardMenuPose})',context);
  return {api,menu,trigger,events,animations,list,open:()=>api.cardQuickActionMenu({card:{n:'Commander'},trigger},['<button>Change commander</button>'],null)};
}
test('compact menu pre-sizes before mount and captures geometry before the accessibility lock, preserving the exact anchored entrance',()=>{
  const f=fixture();assert.equal(f.open(),f.menu);
  assert.deepEqual(f.events,['root-style','dock-rects','dock-box','trigger-rects','trigger-box','mount','menu-style','menu-height','menu-width','focus','notice']);
  assert.equal(f.menu.style.left,'71px');assert.equal(f.menu.style.top,'640px');
  assert.equal(f.menu.style.maxBlockSize,'705px');assert.equal(f.menu.style.transform,'translate3d(229px,-520px,0) scale('+(44/248)+','+(44/112)+')');
  assert.equal(f.menu.style.transformOrigin,'0 0');assert.equal(f.animations.length,3);
  assert.equal(f.animations.find(m=>m.target==='div').o.duration,220);
  assert.equal(f.animations.find(m=>m.target==='div').k.at(-1).transform,'translate3d(0px,0px,0) scale(1,1)');
});
test('tiny viewport/safe-area clamp and reduced motion keep layout and synchronous focus without entrance animations',()=>{
  const f=fixture({reduced:true,vw:230,vh:390,vx:10,vy:20,dockTop:330,safeTop:20,safeBottom:15,height:140});
  f.open();
  assert.equal(f.menu.style.inlineSize,'214px');assert.equal(f.menu.style.left,'18px');assert.equal(f.menu.style.top,'182px');
  assert.equal(f.menu.style.maxBlockSize,'282px');assert.equal(f.animations.length,0);
  assert(!f.events.includes('trigger-box'));assert(!f.events.includes('menu-style'));assert(f.events.includes('focus'));
});
test('missing trigger geometry uses the existing fallback scale and preserves the menu anchor',()=>{
  const f=fixture({box:null});f.open();assert.equal(f.menu.style.transform,'scale(.92)');assert.equal(f.menu.style.top,'640px');
});
