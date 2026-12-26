import assert from "node:assert/strict";
import test from "node:test";
import {isCommanderPublisherRun} from "../commander-policy/v1/commander-publication-source-v1.mjs";

const repository={full_name:"evercrafting/evercraft-prototype"};
const proof={producerRunId:"12345",producerRevision:"a".repeat(40)};
const run={id:12345,repository,head_repository:repository,head_branch:"main",head_sha:proof.producerRevision,
 path:".github/workflows/rules-sync.yml",status:"completed",conclusion:"success"};

for (const event of ["schedule","workflow_dispatch","push"]) {
 test("verify the exact protected rules producer for "+event,()=>{
  const valid={...run,event};
  assert.equal(isCommanderPublisherRun(valid,proof),true);
  for(const delta of [{head_branch:"other"},{head_sha:"b".repeat(40)},{id:999},{path:"other.yml"},
   {repository:null},{head_repository:null},{status:"in_progress"},{conclusion:"failure"},
   {event:"pull_request"},{event:"workflow_run"},{event:"repository_dispatch"},{event:null}]) {
   assert.equal(isCommanderPublisherRun({...valid,...delta},proof),false);
  }
 });
}
