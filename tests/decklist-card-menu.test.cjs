const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {test}=require("node:test");

// Decklist card three-dot actions open a compact anchored context menu (not a bottom sheet),
// placed beside the button and kept on screen, scaling in and out, instant with Reduce Motion.
test("Decklist card actions use the anchored context menu",()=>{
  const app=readFileSync("app.js","utf8");
  const css=readFileSync("styles.css","utf8");
  assert.match(app,/surface==="decklist"\?cardQuickActionMenu\(ctx,actions,riskyAction\):cardQuickActionSheet\(ctx,actions,riskyAction\)/,"only Decklist uses the anchored menu");
  assert.match(app,/function placeDecklistCardMenu\(menu,trigger\)\{/);
  assert.match(app,/roomBelow>=h\|\|roomAbove<h&&roomBelow>=roomAbove/,"prefers below, flips above when needed");
  assert.match(app,/left=Math\.max\(minX,Math\.min\(left,maxX-w\)\)/,"shifts horizontally to stay on screen");
  assert.match(app,/menu\.style\.transformOrigin=/,"scales from the tapped button");
  assert.match(app,/if\(menu\.animate&&!matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches\)/,"Reduce Motion opens instantly");
  assert.match(app,/if\(sheet\.classList\.contains\("deck-card-menu"\)\)\{[\s\S]*?scale\(\.55\)/,"matching scale-out on close");
  assert.match(app,/\.deck-card-actions:not\(\.deck-card-menu\)/,"commander sheets still open from the menu");
  assert.match(css,/\.sheet-bg\.deck-card-menu-scrim\{background:rgb\(6 7 9 \/ 34%\)/,"slight dim behind the menu");
  assert.match(css,/\.sheet\.deck-card-actions\.deck-card-menu\{[\s\S]*?border-radius:16px/);
});

test("phone columns and action counts use one safe horizontal lane",()=>{
  const {runInNewContext}=require("node:vm");
  const app=readFileSync("app.js","utf8");
  const code=app.slice(app.indexOf("function placeDecklistCardMenu("),app.indexOf("function contextForCardActions("));
  const position=(width,height,x,y,contentHeight,dockTop=height)=>{
    const menu={style:{},dataset:{},
      get offsetWidth(){return Math.min(parseFloat(this.style.inlineSize)||248,parseFloat(this.style.maxInlineSize))},
      get offsetHeight(){return Math.min(contentHeight,parseFloat(this.style.maxBlockSize))}
    };
    const trigger={getBoundingClientRect:()=>({left:x,right:x+30,top:y,bottom:y+30})};
    runInNewContext(code+"\nplaceDecklistCardMenu(menu,trigger)",{menu,trigger,innerWidth:width,innerHeight:height,
      window:{visualViewport:{offsetLeft:0,offsetTop:0,width,height}},
      getComputedStyle:()=>({getPropertyValue:()=>"0"}),
      document:{documentElement:{},getElementById:()=>({getClientRects:()=>[1],getBoundingClientRect:()=>({top:dockTop,height:60})})}
    });
    return {x:parseFloat(menu.style.left),y:parseFloat(menu.style.top),w:menu.offsetWidth,h:menu.offsetHeight,
      side:menu.dataset.menuPlacement,origin:parseFloat(menu.style.transformOrigin)};
  };
  for(const width of [320,390,430]){
    const a=position(width,760,12,120,146,680),b=position(width,760,width-42,120,100,680);
    assert.equal(a.x,b.x);assert.equal(a.w,b.w);assert.equal(a.y,b.y);assert.equal(a.side,"below");
    assert(a.x>=8&&a.x+a.w<=width-8);
    assert(a.origin>=0&&b.origin<=b.w);
    const bottom=position(width,760,width-42,640,146,680);
    assert.equal(bottom.side,"above");assert(bottom.y+bottom.h<=634);
    const short=position(width,240,12,95,210,200);
    assert(short.y>=8&&short.y+short.h<=192);
  }
  assert.notEqual(position(820,760,300,120,146).x,position(820,760,700,120,146).x);
});
