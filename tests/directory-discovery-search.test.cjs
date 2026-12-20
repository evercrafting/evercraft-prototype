const assert=require("node:assert/strict"),test=require("node:test"),vm=require("node:vm"),fs=require("node:fs");
const source=fs.readFileSync("app.js","utf8");
const code=source.slice(source.indexOf("function directoryMergeSearchPages"),source.indexOf("function directorySearchResults"));
const env=vm.createContext({});vm.runInContext(code,env);
test("catalog pagination preserves the first exact printing and order across overlapping provider pages",()=>{
 const first={oid:"a",sid:"first-print",s:"first",n:"First"};
 const other={oid:"b",sid:"second-print",s:"other",n:"Other"};
 const alternate={oid:"a",sid:"alternate-print",s:"first",n:"First alternate art"};
 const third={oid:"c",sid:"third-print",s:"third",n:"Third"};
 const merged=env.directoryMergeSearchPages([first,other],[alternate,other,third]);
 assert.deepEqual(Array.from(merged,card=>card.sid),["first-print","second-print","third-print"]);
 assert.strictEqual(merged[0],first);
});
