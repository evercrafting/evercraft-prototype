import assert from "node:assert/strict"
import test from "node:test"
import { summarizeManualRun } from "../score-lab/manual-run-shadow.mjs"

test("only a complete manual engine result is eligible for the local diagnostic", () => {
  const run = Object.freeze({manual:true, from:"engine", score:73, bracket:3, list:{"test card":1}})
  assert.deepEqual(summarizeManualRun(run), {
    version:1, baselineScore:73, commanderBracket:3, candidateScore:null, promotion:"blocked",
  })
  for (const changes of [{manual:false},{from:"sample"},{incomplete:true},{score:NaN},{bracket:6}]) {
    assert.equal(summarizeManualRun({...run,...changes}), null)
  }
})
