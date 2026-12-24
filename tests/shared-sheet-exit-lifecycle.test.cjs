const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {test}=require('node:test');
const {runInNewContext}=require('node:vm');
const app=readFileSync(process.env.EC_SHEET_EXIT_SOURCE||'app.js','utf8');
const source=app.slice(app.indexOf('function compactPopupTiming('),app.indexOf('I.closesheet=()=>dismissSheet();'));
function harness({popup=false,reduce=false,notification=false,dragging=false,roundExit=false}={}){
  let closeCount=0,nextId=0,blurCount=0,reduced=reduce;
  const timers=new Map(),listeners=new Set(),log=[];
  const preference={get matches(){return reduced},addEventListener(type,f){listeners.add(f)},removeEventListener(type,f){listeners.delete(f)}};
  const actor=(name,classes,style)=>{
    let pending,frames,timing;
    const entrance={cancel(){log.push(name+':cancel');style.opacity='1';style.transform='none'}};
    return {isConnected:true,dataset:{},inert:false,classList:{contains:c=>classes.includes(c)},style,
      getAnimations(){return [entrance]},animate(f,t){log.push(name+':animate');frames=f;timing=t;return {finished:{then(resolve,reject){pending={resolve,reject}}}}},
      get frames(){return frames},get timing(){return timing},get completion(){return pending}};
  };
  const backdrop=actor('backdrop',['sheet-bg'],{opacity:'.36'});
  const sheet=actor('sheet',['sheet',...(popup?['deck-card-menu']:[]),...(dragging?['sheet-dragging']:[])],{transform:'matrix(1, 0, 0, 1, 0, 18)',opacity:'.9',borderRadius:'12px 12px 0px 0px',getPropertyValue:n=>({'--ec-popup-exit':'140ms','--ec-popup-curve':'ease-out','--ec-popup-scale':'.96'}[n])});
  sheet.previousElementSibling=backdrop;
  const contour=actor('contour',[],{transform:'matrix(1, 0, 0, 1, 0, -12)'});
  if(roundExit){sheet.dataset.nonCardMotion="true";sheet.dataset.sheetMotion="notifications";sheet.querySelector=sel=>sel===".sheet-chrome"?{style:{paddingTop:"48px"}}:contour}
  const close=()=>{closeCount++;sheet.isConnected=false;};
  const dismiss=runInNewContext(source+'\ndismissSheet',{matchMedia:()=>preference,sheetDismissHandlers:new WeakMap(),K:close,xn(){blurCount++},
    getComputedStyle(el){return el.style},usesNotificationsSheetMotion:()=>notification,uiMotion:{sheetExit:{duration:210,easing:'ease-out',fill:'both'}},
    setTimeout(fn,delay){timers.set(++nextId,{fn,delay});return nextId},clearTimeout:id=>timers.delete(id)});
  return {sheet,contour,backdrop,log,timers,listeners,close,get closed(){return closeCount},get blurred(){return blurCount},dismiss(){dismiss(sheet,close)},
    watchdog(){for(const t of [...timers.values()])t.fn()},reduce(){reduced=true;for(const cb of [...listeners])cb()}};
}
test('interrupted general-sheet entrance gives the sampled scrim exclusively to exit',()=>{
  const h=harness();h.dismiss();
  assert.equal(h.sheet.frames[0].transform,'matrix(1, 0, 0, 1, 0, 18)');
  assert.equal(h.backdrop.frames[0].opacity,'.36');
  assert.deepEqual(h.log,['sheet:cancel','sheet:animate','backdrop:cancel','backdrop:animate']);
  assert(h.sheet.inert);assert.equal(h.sheet.timing.duration,210);assert.equal(h.blurred,1);
});
test('all shared exit variants settle once even if compositor completion is lost',()=>{
  for(const [options,duration] of [[{},210],[{popup:true},140],[{notification:true},270],[{notification:true,dragging:true},320]]){
    const h=harness(options);h.dismiss();h.dismiss();assert.equal(h.timers.size,1);assert.equal([...h.timers.values()][0].delay,duration+90);
    h.watchdog();assert.equal(h.closed,1);assert.equal(h.listeners.size,0);assert.equal(h.timers.size,0);
    h.sheet.completion.resolve();assert.equal(h.closed,1);
  }
});
test('normal and rejected completion clean up one exact sheet without leaving a timer',()=>{
  for(const result of ['resolve','reject']){const h=harness();h.dismiss();h.sheet.completion[result]();h.watchdog();assert.equal(h.closed,1);assert.equal(h.timers.size,0);assert.equal(h.listeners.size,0);}
  const h=harness();h.dismiss();h.sheet.isConnected=false;h.watchdog();assert.equal(h.closed,0);assert.equal(h.listeners.size,0);
});
test('system reduced motion closes immediately, including preference change mid-flight',()=>{
  const initial=harness({reduce:true});initial.dismiss();assert.equal(initial.closed,1);assert.equal(initial.log.length,0);
  const mid=harness();mid.dismiss();mid.reduce();assert.equal(mid.closed,1);mid.sheet.completion.reject();assert.equal(mid.closed,1);assert.equal(mid.timers.size,0);assert.equal(mid.listeners.size,0);
});

test('only opted-in full-height non-card exits animate the sampled corner contour',()=>{
  const h=harness({notification:true,roundExit:true,dragging:true});h.dismiss();
  assert.equal(h.contour.frames[0].transform,'matrix(1, 0, 0, 1, 0, -12)');
  assert.equal(h.contour.frames[1].transform,'translate3d(0,48px,0)');
  const legacy=harness({notification:true,dragging:true});legacy.dismiss();
  assert.equal(legacy.sheet.frames[0].borderRadius,undefined);assert.equal(legacy.sheet.frames[1].borderRadius,undefined);
});
