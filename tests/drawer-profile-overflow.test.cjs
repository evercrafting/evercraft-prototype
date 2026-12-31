"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const {readFileSync}=require("node:fs"),{join}=require("node:path");
const css=readFileSync(join(__dirname,"../styles.css"),"utf8").replace(/\/\*[\s\S]*?\*\//g,"");
const rules=selector=>[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(m=>m[1].trim()===selector).map(m=>m[2]).join(";");

test("drawer profile reserves the existing avatar size independently of display-name width",()=>{
  assert.match(rules(".drawer .dr-acct>.avatar"),/\bflex\s*:\s*none\b/);
});

test("drawer profile copy can shrink below an unbroken display name without truncating it",()=>{
  const copy=rules(".drawer .dr-acct>div");
  assert.match(copy,/\bmin-inline-size\s*:\s*0\s*(?:;|$)/);
  assert.match(copy,/\boverflow-wrap\s*:\s*anywhere\s*(?:;|$)/);
  assert.doesNotMatch(copy,/\b(?:overflow\s*:\s*hidden|white-space\s*:\s*nowrap|text-overflow\s*:\s*ellipsis)\b/);
});
