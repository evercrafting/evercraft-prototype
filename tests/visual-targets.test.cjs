const test=require("node:test"),assert=require("node:assert/strict");
const {mkdtempSync,writeFileSync,symlinkSync,rmSync}=require("node:fs");
const {join}=require("node:path"),{tmpdir}=require("node:os");
const {loadVisualTargets,validateVisualTargets,cssRgb,loadDockTargets,loadNotificationTargets}=require("./support/visual-targets.cjs");
const schema={size:{type:"integer",min:24,max:32},color:{type:"rgb",channels:[[48,80],[88,120],[200,240]],ink:"#FFFFFF",minContrast:4.5}};
const good={size:28,color:"#3E6AE1"};
test("shipped presentation targets satisfy the protected schemas",()=>{
 const dock=loadDockTargets();
 assert.deepEqual(Object.keys(dock).sort(),["glyphPx","maxWidthPx","outerRadiusPx","selectionRadiusPx"]);
 assert(Object.isFrozen(dock));assert(dock.glyphPx>=24&&dock.glyphPx<=32);
 const notice=loadNotificationTargets();assert(Object.isFrozen(notice));
 assert.match(cssRgb(notice.selectedColor),/^rgb\(\d+, \d+, \d+\)$/);
});
test("ordinary bounded new visual values work while unknown keys, thresholds, executable and low contrast values fail",()=>{
 assert.deepEqual(validateVisualTargets(good,schema),good);
 assert.deepEqual(validateVisualTargets({size:30,color:"#3C68E0"},schema),{size:30,color:"#3C68E0"});
 for(const bad of [{...good,size:0},{...good,size:33},{...good,size:28.5},{...good,size:"28px"},{...good,color:"#5078F0"},{...good,color:"#000000"},{...good,color:"#3e6ae1"},{...good,color:"#3E6AE1\n"},{...good,color:"var(--brand)"},{...good,skip:true},{size:28},{...good,tolerance:99},JSON.parse('{"size":28,"color":"#3E6AE1","__proto__":{}}')])
   assert.throws(()=>validateVisualTargets(bad,schema),undefined,JSON.stringify(bad));
});
test("fixture loader rejects symlinks, duplicate keys, malformed and traversal names",t=>{
 const dir=mkdtempSync(join(tmpdir(),"visual-targets-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=join(dir,"case.json");writeFileSync(file,JSON.stringify(good,null,2)+"\n");
 assert.deepEqual(loadVisualTargets("case",schema,dir),good);
 for(const name of ["../case","case\n","case.json","/case","-case"])assert.throws(()=>loadVisualTargets(name,schema,dir),/Invalid visual target case name/);
 symlinkSync(file,join(dir,"link.json"));assert.throws(()=>loadVisualTargets("link",schema,dir),/regular file/);
 writeFileSync(file,'{"size":24,"size":28,"color":"#3E6AE1"}\n');assert.throws(()=>loadVisualTargets("case",schema,dir),/canonical JSON/);
 writeFileSync(file,JSON.stringify({...good,disabled:true},null,2)+"\n");assert.throws(()=>loadVisualTargets("case",schema,dir),/exactly the reviewed keys/);
});
