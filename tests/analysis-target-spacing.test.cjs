"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const source=f=>readFileSync(join(__dirname,"..",f),"utf8");
test("Analysis target confirmation has its own space without changing the shared field or button",()=>{
 const app=source("app.js"),css=source("styles.css");
 assert.ok(/<label class="fld"><span>Upgrade bracket target<\/span><select data-commander-target>/.test(app),"shared bracket field is rendered");
 assert.ok(/<\/select><\/label><button type="button" class="btn ec-action" data-a="confirm-commander-target"/.test(app),"confirm target follows field");
 assert.ok(/\.analysis-screen \[data-commander-target-panel\] > \.fld \+ \[data-a="confirm-commander-target"\]\s*\{\s*margin-block-start:8px;?\s*\}/.test(css),"the target pair has 8px logical clearance");
 assert.ok(/\.analysis-screen \[data-a="confirm-commander-target"\]\{border-color:transparent\}/.test(css),"existing border treatment retained");
});
