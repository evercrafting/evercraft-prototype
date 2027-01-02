"use strict";
// EverCraft typography standard + no-outline rule guard (owner directives, Dec 28, 2026).
// Static and cheap: every text size comes from the --ec-type-* tokens, nothing readable is
// below 13px except documented exceptions, and pills/chips/buttons/cards/panels carry no
// visible light outline beyond a 6% white hairline. See docs/TYPOGRAPHY-MOTION.md.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readdirSync,readFileSync}=require("node:fs");
const path=require("node:path");
const root=process.env.EVERCRAFT_TYPE_GUARD_ROOT||path.join(__dirname,"..");

const skipRoot=new Set([".git",".github","node_modules","tests","vendor","v2","v3","v4","supabase","monitor"]);
function files(rel=""){
 const out=[];
 for(const ent of readdirSync(path.join(root,rel),{withFileTypes:true})){
  const name=ent.name; if(name.startsWith("."))continue;
  if(!rel&&skipRoot.has(name))continue;
  const f=rel?rel+"/"+name:name;
  if(ent.isDirectory()){ if(name==="node_modules"||name==="vendor")continue; out.push(...files(f)); }
  else if(/\.(css|html|[cm]?js)$/.test(name)&&f!=="fonts/inter.css"&&(!f.startsWith("scripts/")||f.startsWith("scripts/public-entry/"))) out.push(f);
 }
 return out;
}
const strip=s=>s.replace(/\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g," "));

// Documented exceptions (docs/TYPOGRAPHY-MOTION.md "Typography exceptions").
const SIZE_EXCEPTIONS=[
 {why:"avatar initials scale with the avatar circle", sel:/avatar|social-stamp/i},
 {why:"emoji glyphs are pictures, not text", sel:/emoji|reaction/i},
 {why:"decorative glyph (+, chevron, arrow)", sel:/::?(after|before)\b|chevron/i},
 {why:"Google sign-in button follows Google branding", sel:/\.gbtn/},
 {why:"hidden text", value:/^0(px)?$/},
 {why:"public marketing/legal site display headlines (hero and document titles)", sel:/^(.*\s)?(h1|h2)$|^\.entry h1$|^\.hero h1$|^\.doc h[12]$/, file:/^scripts\/public-entry\//},
 {why:"public marketing site decorative arrow glyph", sel:/\.join::after/},
];
const allowedSize=(sel,value,file="")=>SIZE_EXCEPTIONS.some(e=>(!e.sel||e.sel.test(sel))&&(!e.value||e.value.test(value.trim()))&&(!e.file||e.file.test(file)));

function decls(src,cssLike=true){
 const out=[];
 const s=strip(src);
 if(!cssLike){
  // Scripts: only CSS embedded in <style> blocks and inline style attributes.
  for(const m of s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) for(const d of decls(m[1],true)) out.push(d);
  for(const m of s.matchAll(/style\s*=\s*(?:\\)?["']([^"']*)["']/g)){
   for(const d of m[1].split(";")){
    const i=d.indexOf(":"); if(i<0)continue;
    out.push({sel:"[inline]",prop:d.slice(0,i).trim().toLowerCase(),value:d.slice(i+1).trim().replace(/\\$/,"")});
   }
  }
  for(const m of s.matchAll(/cssText\s*=\s*["'`]([^"'`]*)["'`]/g)){
   for(const d of m[1].split(";")){
    const i=d.indexOf(":"); if(i<0)continue;
    out.push({sel:"[inline]",prop:d.slice(0,i).trim().toLowerCase(),value:d.slice(i+1).trim()});
   }
  }
  for(const m of s.matchAll(/(?:\.style\.fontSize|\.style\.font|fontSize)\s*=\s*["'`]([^"'`]+)["'`]/g)){
   out.push({sel:"[script]",prop:"font-size",value:m[1].trim()});
  }
  for(const m of s.matchAll(/setProperty\(\s*["']font-size["']\s*,\s*["'`]([^"'`]+)["'`]/g)){
   out.push({sel:"[script]",prop:"font-size",value:m[1].trim()});
  }
  for(const m of s.matchAll(/\.font\s*=\s*["'`]([^"'`]+)["'`]/g)){
   out.push({sel:"[script]",prop:"font",value:m[1].trim()});
  }
  return out;
 }
 for(const m of s.matchAll(/([^{}]+)\{([^{}]*)\}/g)){
  const sel=" ".concat(m[1]).trim().replace(/\s+/g," ");
  for(const d of m[2].split(";")){
   const i=d.indexOf(":"); if(i<0)continue;
   out.push({sel,prop:d.slice(0,i).trim().toLowerCase(),value:d.slice(i+1).trim()});
  }
 }
 // inline styles in HTML/JS strings
 for(const m of s.matchAll(/style\s*=\s*["']([^"']*)["']/g)){
  for(const d of m[1].split(";")){
   const i=d.indexOf(":"); if(i<0)continue;
   out.push({sel:"[inline]",prop:d.slice(0,i).trim().toLowerCase(),value:d.slice(i+1).trim()});
  }
 }
 return out;
}

const rawLength=v=>/(^|[\s(])-?[\d.]+(px|r?em|vw|vh|cqi|pt)\b/.test(v);

test("text sizes use the EverCraft type tokens",()=>{
 const bad=[];
 for(const f of files()){
  for(const {sel,prop,value} of decls(readFileSync(path.join(root,f),"utf8"),/\.(css|html)$/.test(f))){
   if(prop==="font-size"){
    if(/var\(--ec-type-[a-z0-9-]+\)/.test(value)||/^(inherit|initial|unset|revert)$/.test(value))continue;
    if(!rawLength(value))continue;
    bad.push(`${f}  ${sel}  font-size:${value}`);
   } else if(prop==="font" && rawLength(value) && !/var\(--ec-type-/.test(value)){
    bad.push(`${f}  ${sel}  font:${value}`);
   }
  }
 }
 assert.equal(bad.length,0,"Use a --ec-type-* token (docs/TYPOGRAPHY-MOTION.md). Raw font sizes:\n"+bad.join("\n"));
});

test("type tokens keep readable text at 13px or larger",()=>{
 const css=readFileSync(path.join(root,"styles.css"),"utf8");
 const tok=Object.fromEntries([...css.matchAll(/(--ec-type-[a-z0-9-]+)\s*:\s*([^;}]+)/g)].map(m=>[m[1],m[2].trim()]));
 for(const k of ["--ec-type-large-title","--ec-type-title1","--ec-type-title2","--ec-type-title3","--ec-type-headline","--ec-type-body","--ec-type-subhead","--ec-type-footnote","--ec-type-caption","--ec-type-tab","--ec-type-score","--ec-type-stat-lg"]) assert.ok(tok[k],"missing "+k);
 assert.equal(tok["--ec-type-body"],"17px");
 assert.equal(tok["--ec-type-headline"],"17px");
 for(const [k,v] of Object.entries(tok)){
  const m=/^([\d.]+)px$/.exec(v); if(!m)continue;
  if(k==="--ec-type-tab"){ assert.ok(+m[1]>=11,"dock tab labels stay iOS-like"); continue; }
  // Owner-approved exception (Jonathan, Jan 1, 2027): the Deck Edit tile Game Changer pill and matching New tag only.
  if(k==="--ec-type-deck-gc-badge"){ assert.equal(m[1],"9.5",`${k} is the approved 9.5px Deck Edit Game Changer badge size`); continue; }
  assert.ok(+m[1]>=13,`${k} is ${v}; readable text is never below 13px`);
 }
});

// ---- no-outline rule ----
function lightAlpha(value){
 let worst=0;
 for(const m of value.matchAll(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)|#([0-9a-f]{3,8})\b/gi)){
  let r,g,b,a=1;
  if(m[5]){ let h=m[5]; if(h.length===3||h.length===4)h=[...h].map(c=>c+c).join(""); r=parseInt(h.slice(0,2),16);g=parseInt(h.slice(2,4),16);b=parseInt(h.slice(4,6),16); if(h.length===8)a=parseInt(h.slice(6,8),16)/255; }
  else { r=+m[1];g=+m[2];b=+m[3]; if(m[4]!=null)a=m[4].endsWith("%")?parseFloat(m[4])/100:+m[4]; }
  const lum=(0.2126*r+0.7152*g+0.0722*b)/255;
  if(lum>=0.55)worst=Math.max(worst,a);
 }
 return worst;
}
const FRAME_SEL=/(pill|chip|btn|button|card|panel|tile|seg|tab|sheet|notice|badge|banner|composer|toast|dtile|glass)/i;
const BORDER_EXCEPT=[
 {why:"keyboard focus", sel:/focus/},
 {why:"selected / current state uses the Silver White edge", sel:/\.on\b|\[aria-(selected|pressed|current|checked)|:checked|\.selected|\.active/},
 {why:"semantic warning/error/success", sel:/draft|warn|error|danger|success|legal|flag|newtag|invalid|important/i},
 {why:"QR codes need a white quiet zone", sel:/qr/i},
 {why:"protected Deck Edit palette", sel:/#listmain|\.adder\b|deck-options-sheet|deck-export-sheet|deck-card-actions|ec-card-grid-gc/},
 {why:"Google sign-in button branding", sel:/\.gbtn/},
 {why:"primary Silver White action edge", sel:/ec-action--primary|\.pri\b|primary/},
 {why:"approved card-image rim that depicts the card edge", sel:/directory-card-art|ec-card-grid-frame|cardimg|\.lb-img/},
 {why:"approved 8% light glass rim on the layout switch", sel:/library-layout-switch|directory-layout|decklist-option-view/},
 {why:"Color identity wheel rings are part of the dial design", sel:/mana-ring|mana-pip|dial/},
];
// Additional intentional strokes covered by the resolved-variable guard.
BORDER_EXCEPT.push(
 {why:"Color identity wheel rings are part of the dial design",sel:/wheel|color-identity|colour-identity/i},
 {why:"approved card-image rims",sel:/\.viewer\s*(>\s*)?\.slot|\.viewer\s*>\s*\.decklist-shared-flight|#cdimg|discovery-shared-flight|\.swap-side\s+button\s+img/},
 {why:"primary Silver White quick-add action",sel:/\.ec-quick-add\b/},
 {why:"presence indicator separates from its avatar",sel:/\.ec-header-presence\b/},
 {why:"profile banner positioning mode indicator",sel:/\.profile-banner\.positioning\b/},
 {why:"Social button pressed state uses the Silver White edge",sel:/#staging-friends\s+button:active/},
 {why:"dividers between analysis history rows",sel:/\.analysis-history-list\s+li\s*\+\s*li|\.analysis-past-runs\b/},
);
const borderExcept=sel=>BORDER_EXCEPT.some(e=>e.sel.test(sel));

function collectBorders(list){
 const bad=[];
 for(const [f,src] of list){
  for(const {sel,prop,value} of decls(src,/\.(css|html)$/.test(f))){
   if(!/^(border(-color)?|outline(-color)?|box-shadow)$/.test(prop))continue;
   if(prop==="box-shadow" && !/(^|,)\s*(inset\s+)?0(px)?\s+0(px)?\s+0(px)?\s+[\d.]+px/.test(value))continue;
   if(/^(none|0|transparent)/.test(value))continue;
   if(!FRAME_SEL.test(sel)||borderExcept(sel))continue;
   if(lightAlpha(value)>0.065) bad.push(`${f}  ${sel}  ${prop}:${value}`);
  }
 }
 return bad;
}

function splitTop(value,separator){
 const out=[];let depth=0,cur="";
 for(const ch of value){
  if(ch==="(")depth++;
  else if(ch===")")depth=Math.max(0,depth-1);
  if(depth===0&&(separator===" "?/\s/.test(ch):ch===separator)){if(cur.trim())out.push(cur.trim());cur="";}
  else cur+=ch;
 }
 if(cur.trim())out.push(cur.trim());
 return out;
}
function collectVars(list){
 const vars=new Map();
 for(const [f,src] of list){
  const s=strip(src);
  for(const m of s.matchAll(/(?:^|[;{\s"'\x60])(--[\w-]+)\s*:\s*([^;}"'\x60]+)/g)){
   const value=m[2].trim().replace(/\s*!important\s*$/,"");
   if(!vars.has(m[1]))vars.set(m[1],new Set());
   if(value.length<180)vars.get(m[1]).add(value);
  }
 }
 return vars;
}
// Expand CSS variables, including nested variables, fallbacks and repeated definitions.
function resolveVars(value,vars,depth=0){
 value=value.replace(/\s*!important\s*$/,"");
 if(depth>12||!value.includes("var("))return [value];
 const i=value.indexOf("var(");
 let j=i+4,d=1;
 for(;j<value.length&&d;j++){if(value[j]==="(")d++;else if(value[j]===")")d--;}
 if(d)return [value];
 const inner=value.slice(i+4,j-1);
 let cut=-1,level=0;
 for(let k=0;k<inner.length;k++){if(inner[k]==="(")level++;else if(inner[k]===")")level--;else if(inner[k]===","&&level===0){cut=k;break;}}
 const name=(cut<0?inner:inner.slice(0,cut)).trim();
 const choices=vars.has(name)?[...vars.get(name)]:(cut<0?[]:[inner.slice(cut+1).trim()]);
 const out=new Set();
 if(!choices.length)choices.push("initial");
 for(const c of choices)for(const r of resolveVars(value.slice(0,i)+c+value.slice(j),vars,depth+1)){
  out.add(r);if(out.size>=64)return [...out];
 }
 return [...out];
}
function num(v,max=255){
 if(v==null)return NaN;
 v=v.trim();
 return v.endsWith("%")?parseFloat(v)/100*max:parseFloat(v);
}
function colorInfo(value){
 const v=value.trim().toLowerCase().replace(/(\d)\s*,\s*/g,"$1,").replace(/,\s+/g,",");
 const named={white:[255,255,255],gray:[128,128,128],grey:[128,128,128],silver:[192,192,192],lightgray:[211,211,211],lightgrey:[211,211,211],darkgray:[169,169,169],darkgrey:[169,169,169],dimgray:[105,105,105],dimgrey:[105,105,105],gainsboro:[220,220,220],whitesmoke:[245,245,245],black:[0,0,0],transparent:[0,0,0,0]};
 if(named[v]){const [r,g,b,a=1]=named[v];return {r,g,b,a};}
 let m=/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(v);
 if(m){let h=m[1];if(h.length<=4)h=[...h].map(c=>c+c).join("");return {r:parseInt(h.slice(0,2),16),g:parseInt(h.slice(2,4),16),b:parseInt(h.slice(4,6),16),a:h.length===8?parseInt(h.slice(6,8),16)/255:1};}
 m=/^rgba?\((.*)\)$/.exec(v);
 if(m){
  const p=m[1].replace(/\//g," , ").split(/[\s,]+/).filter(Boolean);
  if(p.length<3||p.length>4)return null;
  const c={r:num(p[0]),g:num(p[1]),b:num(p[2]),a:p.length===4?num(p[3],1):1};
  return Object.values(c).every(Number.isFinite)?c:null;
 }
 m=/^hsla?\((.*)\)$/.exec(v);
 if(m){
  const p=m[1].replace(/\//g," , ").split(/[\s,]+/).filter(Boolean);
  if(p.length<3)return null;
  const h=((parseFloat(p[0])%360)+360)%360/360,s=parseFloat(p[1])/100,l=parseFloat(p[2])/100;
  const q=l<.5?l*(1+s):l+s-l*s,pp=2*l-q;
  const ch=t=>{t=(t+1)%1;if(t<1/6)return pp+(q-pp)*6*t;if(t<1/2)return q;if(t<2/3)return pp+(q-pp)*(2/3-t)*6;return pp;};
  const c={r:ch(h+1/3)*255,g:ch(h)*255,b:ch(h-1/3)*255,a:p[3]?num(p[3],1):1};
  return Object.values(c).every(Number.isFinite)?c:null;
 }
 m=/^color-mix\((.*)\)$/.exec(v);
 if(m){
  const p=splitTop(m[1],",");
  if(p.length!==3)return null;
  const parts=p.slice(1).map(part=>{
   const t=splitTop(part," ");let pct=null;
   const rest=t.filter(x=>{if(/^[\d.]+%$/.test(x)){pct=parseFloat(x)/100;return false;}return true;});
   return {c:colorInfo(rest.join(" ")),pct};
  });
  const [a,b]=parts;if(!a.c||!b.c)return null;
  let aw=a.pct,bw=b.pct;
  if(aw==null&&bw==null){aw=.5;bw=.5;}else if(aw==null)aw=1-bw;else if(bw==null)bw=1-aw;
  const sum=aw+bw;if(!sum)return null;
  const alpha=a.c.a*aw/sum+b.c.a*bw/sum;
  if(!alpha)return {r:0,g:0,b:0,a:0};
  const mix=k=>(a.c[k]*a.c.a*aw/sum+b.c[k]*b.c.a*bw/sum)/alpha;
  return {r:mix("r"),g:mix("g"),b:mix("b"),a:alpha*Math.min(1,sum)};
 }
 return null;
}
function colorsIn(value){
 const out=[];
 for(const t of splitTop(value," ")){
  const c=colorInfo(t);if(c)out.push(c);
 }
 return out;
}
const lumen=c=>(.2126*c.r+.7152*c.g+.0722*c.b)/255;
const EXT_FRAME_SEL=/(pill|chip|btn|button|card|panel|tile|seg|tab|sheet|notice|badge|banner|composer|toast|dtile|glass|cap-in|anbox)/i;
const intentional=sel=>borderExcept(sel);
function isRing(shadow){
 const t=splitTop(shadow," ").filter(x=>x!=="inset");
 const lens=t.filter(x=>/^-?(\d*\.)?\d+(px)?$/.test(x)).map(parseFloat);
 return lens.length>=4&&lens[0]===0&&lens[1]===0&&lens[2]===0&&lens[3]>0;
}
function lightColor(c){return lumen(c)>=.55&&c.a>.10;}
function grayRing(c){
 const l=lumen(c),neutral=Math.max(c.r,c.g,c.b)-Math.min(c.r,c.g,c.b)<40;
 return neutral&&l>=.14&&c.a>=.9;
}
function extendedViolation({sel,prop,value},vars){
 if(!/^(border|border-color|outline|outline-color|box-shadow)$/.test(prop))return false;
 if(prop!=="box-shadow"&&!value.includes("var("))return false;
 const selectors=splitTop(sel,",").filter(s=>EXT_FRAME_SEL.test(s)&&!intentional(s));
 if(!selectors.length)return false;
 for(const resolved of resolveVars(value,vars)){
  if(prop==="box-shadow"){
   for(const sh of splitTop(resolved,","))if(isRing(sh)&&colorsIn(sh).some(c=>grayRing(c)||(value.includes("var(")&&lightColor(c))))return true;
  }else if(colorsIn(resolved).some(lightColor))return true;
 }
 return false;
}

function extendedBorders(list){
 const bad=[];
 const standalone=f=>f.startsWith("scripts/public-entry/");
 const shared=collectVars(list.filter(([f])=>!standalone(f)));
 const own=new Map(list.filter(([f])=>standalone(f)).map(([f,src])=>[f,collectVars([[f,src]])]));
 for(const [f,src] of list){
  const vars=own.get(f)||shared;
  for(const d of decls(src,/\.(css|html)$/.test(f))){
   for(const sel of splitTop(d.sel,",")){
    if(extendedViolation({...d,sel},vars)){
      bad.push({f,sel,prop:d.prop,value:d.value,line:f+"  "+sel+"  "+d.prop+":"+d.value});
    }
   }
  }
 }
 return bad;
}

test("pills, chips, buttons, cards and panels have no visible light outline",()=>{
 const list=files().filter(f=>/\.(css|html)$/.test(f)).map(f=>[f,readFileSync(path.join(root,f),"utf8")]);
 // Later rules in the no-outline block win the cascade; a selector overridden there to the hairline is fine.
 const overridden=new Set();
 const styles=readFileSync(path.join(root,"styles.css"),"utf8");
 const block=styles.slice(styles.indexOf("EverCraft no-outline rule"));
 for(const {sel,prop,value} of decls(block)){
  if(!/^border/.test(prop)&&prop!=="box-shadow")continue;
  if(/--ec-hairline|255,\s*255,\s*255,\s*\.06\)|transparent/.test(value)) for(const s of sel.split(",")) overridden.add(s.trim());
 }
 const extraOverrides=new Set();
 for(const {sel,prop,value} of decls(block)){
  if(!/^(border(-color)?|box-shadow|outline(-color)?)$/.test(prop))continue;
  const clean=value.replace(/\s*!important\s*$/,"").trim();
  if(/^(var\(--ec-hairline(?:,[^)]*)?\)|transparent|none|0)$/.test(clean)||
     /^(?:1px solid )?rgba\((?:255,\s*255,\s*255|var\(--deck-rgb\)),\s*\.0?[678]\)$/.test(clean)){
   for(const selPart of splitTop(sel,","))extraOverrides.add((prop.startsWith("box-shadow")?"shadow":prop.startsWith("outline")?"outline":"border")+" "+selPart);
  }
 }
 const extra=extendedBorders(list).filter(x=>{
  const kind=x.prop==="box-shadow"?"shadow":x.prop.startsWith("outline")?"outline":"border";
  return !extraOverrides.has(kind+" "+x.sel);
 });
 const bad=[...new Set([...collectBorders(list).filter(line=>{ const sel=line.split("  ")[1]; return !sel.split(",").every(s=>overridden.has(s.trim())); }),...extra.map(x=>x.line)])];
 assert.equal(bad.length,0,"No-outline rule: separate surfaces with fill/depth, at most a 6% white hairline (--ec-hairline). Light outlines:\n"+bad.join("\n"));
});

test("negative controls: the guard catches raw sizes and light outlines",()=>{
 const d=decls(".demo-row{font-size:12px}.demo-pill{border:1px solid rgba(255,255,255,.3)}");
 assert.ok(d.some(x=>x.prop==="font-size"&&rawLength(x.value)&&!allowedSize(x.sel,x.value)));
 assert.equal(collectBorders([["demo.css",".demo-pill{border:1px solid rgba(255,255,255,.3)}"]]).length,1);
 assert.equal(collectBorders([["demo.css",".demo-pill{border:1px solid rgba(255,255,255,.06)}"]]).length,0);
 assert.equal(collectBorders([["demo.css",".demo-pill:focus-visible{outline:2px solid #fff}"]]).length,0);
});

test("negative controls: resolve variable-based borders and gray shadow rings",()=>{
 const css=rules=>extendedBorders([["demo.css",":root{--edge:rgba(255,255,255,.13);--alias:var(--edge);--rgb:243,239,231;--gray:#3c3c3c;--ec-hairline:rgba(255,255,255,.06);--dark:#181818}"+rules]]);
 const bad=[
  ".demo-btn{border:1px solid var(--edge)}",
  ".demo-card{border-color:var(--alias)}",
  ".demo-panel{border:1px solid var(--missing,rgba(255,255,255,.2))}",
  ".demo-chip{border:1px solid rgba(var(--rgb),.14)}",
  ".demo-pill{border:1px solid color-mix(in srgb,var(--white,white) 20%,transparent)}",
  ".dtile.live{box-shadow:0 0 0 1px var(--gray)}",
  ".demo-card{box-shadow:0 12px 32px rgba(0,0,0,.55),inset 0 0 0 1px #444}",
  "#dock .cap-in{border-color:var(--edge)}",
 ];
 for(const rule of bad)assert.equal(css(rule).length,1,rule);
 const good=[
  ".demo-btn{border:1px solid var(--ec-hairline)}",
  ".demo-card{border:1px solid rgba(var(--rgb),.08)}",
  ".demo-card{box-shadow:0 12px 32px #444}",
  ".demo-card{box-shadow:0 0 0 1px var(--dark)}",
  ".demo-card{box-shadow:0 0 0 1px var(--ec-hairline)}",
  ".demo-panel{border-top:1px solid var(--edge)}",
  ".demo-btn:focus-visible{outline:2px solid var(--edge);box-shadow:0 0 0 2px #fff}",
  ".mana-ring.card{box-shadow:0 0 0 1px #fff}",
  ".color-identity-wheel .card{border:1px solid var(--edge)}",
  ".demo-card{border:1px solid var(--missing,transparent)}",
 ];
 for(const rule of good)assert.equal(css(rule).length,0,rule);
});

test("Overview and Settings headings use their title tokens",()=>{
 const styles=readFileSync(path.join(root,"styles.css"),"utf8");
 const all=decls(styles);
 const expected=[
  [".overview-snapshot h2","--ec-type-title3"],
  [".deck-overview .overview-snapshot h2","--ec-type-title3"],
  [".deck-overview .overview-panel-heading h2","--ec-type-title3"],
  [".settings-hub .settings-group-label","--ec-type-title2"],
  [".settings-subpage .settings-group-label","--ec-type-title2"],
 ];
 for(const [sel,token] of expected){
  const sizes=all.filter(d=>d.sel===sel&&d.prop==="font-size").map(d=>d.value);
  assert.ok(sizes.length,"missing heading rule "+sel);
  for(const size of sizes)assert.equal(size,"var("+token+")",sel);
 }
});

test("avatar and combo selectors retain their class prefixes",()=>{
 const styles=strip(readFileSync(path.join(root,"styles.css"),"utf8"));
 const selectors=[...styles.matchAll(/([^{}]+)\{/g)].map(m=>m[1].trim());
 for(const sel of [".avatar.lg",".avatar.xl",".infinite-combo-chip .combo-chevron"]){
  assert.ok(selectors.includes(sel),"missing class selector "+sel);
  assert.ok(!selectors.includes(sel.slice(1)),"class selector lost its leading dot "+sel);
 }
});


// These controls were missed by the general selectors or their broad exceptions.
// Check the declared final overrides directly, including dark gray and warning borders.
function finalControlOutlineFailures(list){
 const failures=[];
 const controls=[
  '#app .analysis-screen [data-a="confirm-commander-play"]',
  '.import-deck button.btn.import-primary',
  '#app .magic-screen .magic-preview-set-tab-all',
  '#app #listmain .gc>.qb',
  '#app .chip.draft',
  '.pk-head:has(#import-route-title)>.ec-sheet-close:not(:focus-visible)'
 ];
 const all=list.flatMap(([f,src])=>decls(src,/\.(css|html)$/.test(f)).map(d=>({f,...d})));
 for(const control of controls){
  let last=-1;
  all.forEach((d,i)=>{if(splitTop(d.sel,",").includes(control)&&/^border(-color)?$/.test(d.prop)&&/^(transparent|none|0)$/.test(d.value))last=i;});
  if(last<0)failures.push("missing borderless control: "+control);
 }
 // Direct declarations on these components must not restore a visible frame.
 for(const d of all){
  if(!/^(border(-color)?|outline(-color)?|box-shadow)$/.test(d.prop)||/focus-visible/.test(d.sel))continue;
  for(const sel of splitTop(d.sel,",")){
   if(!/(?:\[data-a=["']confirm-commander-play["']\]|\.import-primary|\.magic-preview-set-tab-all(?:\.on)?|\.qb|\.chip\.draft)$/.test(sel))continue;
   if(/^(transparent|none|0|inherit|initial|unset)$/.test(d.value.trim()))continue;
   if(d.prop==="box-shadow"){
    if(splitTop(d.value,",").some(sh=>isRing(sh.trim())&&!/transparent/.test(sh)))failures.push(d.f+"  "+sel+"  "+d.prop+":"+d.value);
    continue;
   }
   const cols=colorsIn(d.value);
   if(/var\(--ec-hairline/.test(d.value))continue;
   if(cols.length&&cols.every(c=>c.a<=.08))continue;
   // A width-only declaration does not itself paint a colored border.
   if(/^(?:\d+(?:px)?\s*)?(?:solid|dashed)?$/.test(d.value.trim()))continue;
   failures.push(d.f+"  "+sel+"  "+d.prop+":"+d.value);
  }
 }
 return failures;
}
test("Analysis intent, Import, release tabs, quantity badges and Draft chips have no stray outlines",()=>{
 const list=files().filter(f=>/\.(css|html)$/.test(f)).map(f=>[f,readFileSync(path.join(root,f),"utf8")]);
 assert.deepEqual(finalControlOutlineFailures(list),[]);
 const styles=readFileSync(path.join(root,"styles.css"),"utf8");
 for(const bad of [
  "#import-check{color:red}",
  ".import-primary{border:1px solid rgb(71,71,71)}",
  ".chip.draft{border-color:rgba(var(--warn-rgb),.5)}",
  ".magic-preview-set-tab-all.on{border-color:rgba(255,255,255,.28)}",
  "#listmain .gc>.qb{border:1px solid rgba(255,255,255,.18)}"
 ]){
  const found=finalControlOutlineFailures([["styles.css",styles+"\n"+bad]]);
  assert.equal(found.length,bad.startsWith("#import-check")?0:1,bad);
 }
});
