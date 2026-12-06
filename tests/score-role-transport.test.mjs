import assert from "node:assert/strict";
import {test} from "node:test";
import {eligibleRoleTransport} from "../score-lab/role-stage-browser.mjs";
const hosted=new URL("https://evercrafting.github.io/evercraft-prototype/#/analysis/deck");
const local=new URL("http://127.0.0.1:8177/");
const pilot={mode:"hosted-pilot",key:"sb_publishable_fixture",url:"https://jagskdnaolgzeqqwstdq.supabase.co/functions/v1/score-role-pilot"};
const stage={...pilot,mode:"synthetic-local-qa",url:"https://example.supabase.co/functions/v1/score-role-stage"};
test("default off; stage and hosted destinations never mix",()=>{
  assert.equal(eligibleRoleTransport(hosted,{mode:"disabled"}),false);
  assert.equal(eligibleRoleTransport(local,pilot),false);
  assert.equal(eligibleRoleTransport(hosted,stage),false);
  assert.equal(eligibleRoleTransport(local,stage),true);
  assert.equal(eligibleRoleTransport(hosted,pilot),true);
});
test("reject changed origin, path, endpoint and key",()=>{
  assert.equal(eligibleRoleTransport(new URL("https://example.com/evercraft-prototype/"),pilot),false);
  assert.equal(eligibleRoleTransport(new URL("https://evercrafting.github.io/other/"),pilot),false);
  for(const c of [{...pilot,url:pilot.url+"/"},{...pilot,url:stage.url},{...pilot,key:"unrecognized"}]){
    assert.equal(eligibleRoleTransport(hosted,c),false);
  }
});
