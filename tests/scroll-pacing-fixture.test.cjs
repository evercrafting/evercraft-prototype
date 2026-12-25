const test=require("node:test"),assert=require("node:assert/strict");
const {recentPrintingFeed}=require("./support/scroll-pacing-fixture.cjs");
test("only exact optional Home release search may use offline fixture classification",()=>{
  const url=new URL("https://api.scryfall.com/cards/search");
  url.search=new URLSearchParams({q:"game:paper f:commander is:firstprint date>=2026-11-24 date<=2026-12-24",order:"released",dir:"desc",unique:"cards"});
  assert.equal(recentPrintingFeed(url),true);
  for(const mutate of [
    u=>u.hostname="other.com",u=>u.pathname="/cards/random",u=>u.protocol="http:",
    u=>u.searchParams.set("q","oracleid:test"),u=>u.searchParams.set("dir","asc"),
    u=>u.searchParams.append("q","game:paper"),u=>u.searchParams.set("page","2"),
    u=>u.searchParams.set("q","game:paper f:commander is:firstprint date>=2026-11-23 date<=2026-12-24"),
  ]){const other=new URL(url);mutate(other);assert.equal(recentPrintingFeed(other),false,other.href)}
});
