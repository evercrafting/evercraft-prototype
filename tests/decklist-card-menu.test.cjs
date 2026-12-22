const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {test}=require("node:test");
const {runInNewContext}=require("node:vm");
const app=readFileSync("app.js","utf8"),css=readFileSync("styles.css","utf8");
test("Decklist restores the compact menu with a shared fixed anchor and matching motion",()=>{
  assert.match(app,/surface==="decklist"\?cardQuickActionMenu\(ctx,actions,riskyAction\):cardQuickActionSheet\(ctx,actions,riskyAction\)/);
  assert.match(app,/placeDecklistCardMenu\(menu\);/);
  assert.match(app,/function cardQuickActionMenu[\s\S]*?const backdrop=document.createElement\("button"\);[\s\S]*?backdrop.addEventListener\("click",event=>\{event.stopPropagation\(\);dismissSheet\(menu\);\}\)/);
  const anchor=app.slice(app.indexOf("function placeDecklistCardMenu("),app.indexOf("function syncDecklistCardMenuAnchor("));
  assert.doesNotMatch(anchor,/trigger|card\.getBoundingClientRect|roomAbove|roomBelow/);
  assert.match(css,/\.sheet\.deck-card-actions\.deck-card-menu\{[\s\S]*?border-radius:var\(--ec-popup-radius\);animation:none;transform-origin:center bottom/);
  assert.match(css,/\.sheet-bg\.deck-card-menu-scrim\{background:rgb\(7 7 7 \/ 34%\)/);
  assert.match(app,/if\(sheet\.classList\.contains\("deck-card-menu"\)\)\{[\s\S]*?compactPopupTiming\(sheet,true\)/);
  assert.match(css,/--ec-popup-radius:22px/);
  assert.match(css,/--ec-popup-enter:180ms/);
  assert.match(css,/--ec-popup-exit:140ms/);
  assert.match(app,/if\(menu\.animate&&!matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches\)/);
});
test("the viewport and dock alone set the bottom-center anchor including short and offset viewports",()=>{
  const code=app.slice(app.indexOf("function placeDecklistCardMenu("),app.indexOf("function syncDecklistCardMenuAnchor("));
  const position=(width,height,contentHeight,dockTop=height-64,x=0,y=0)=>{
    const menu={style:{},get offsetHeight(){return Math.min(contentHeight,parseFloat(this.style.maxBlockSize))}};
    runInNewContext(code+"\nplaceDecklistCardMenu(menu)",{menu,innerWidth:width,innerHeight:height,
      window:{visualViewport:{offsetLeft:x,offsetTop:y,width,height}},
      getComputedStyle:()=>({getPropertyValue:()=>0}),
      document:{documentElement:{},getElementById:()=>({getClientRects:()=>[1],getBoundingClientRect:()=>({top:dockTop,height:64})})}});
    return {left:parseFloat(menu.style.left),top:parseFloat(menu.style.top),width:parseFloat(menu.style.inlineSize),height:menu.offsetHeight};
  };
  for(const width of [320,390,430,820]){
    const a=position(width,740,157),b=position(width,740,100);
    assert.equal(a.left,b.left);assert.equal(a.width,b.width);assert.equal(a.top+a.height,b.top+b.height);
    assert.equal(a.top+a.height,668);assert.equal(a.left+a.width/2,width/2);
  }
  const short=position(320,240,230,180);
  assert(short.top>=8&&short.top+short.height<=172);
  const offset=position(320,400,157,412,15,80);
  assert.equal(offset.left+offset.width/2,175);assert.equal(offset.top+offset.height,404);
});
