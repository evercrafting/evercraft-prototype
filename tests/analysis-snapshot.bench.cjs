const fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict')
const [baseline, fixturePath] = process.argv.slice(2)
if (!baseline || !fixturePath) throw Error("Usage: node tests/analysis-snapshot.bench.cjs BASELINE_DIR FIXTURES_JSON_GZ")
const dirs=[baseline,process.cwd()]
const fixtures=JSON.parse(zlib.gunzipSync(fs.readFileSync(fixturePath)))
function createEngine(dir,index,prefs={}) {
 const vmctx=vm.createContext({EvercraftRankBytes:new Uint8Array(fs.readFileSync(dir+'/evercraft-ranks.bin')),EvercraftAnalyzePrefs:{expandSynergy:true,...prefs}})
 let js=fs.readFileSync(dir+'/evercraft-engine.js','utf8')
 js=js.replace('prefs:Oe,qualityPrior:!0','prefs:Object.assign({},Oe,globalThis.EvercraftAnalyzePrefs||{}),qualityPrior:!0')
 vm.runInContext(js,vmctx)
 return vmctx.Evercraft
}
for(const [name,fixture] of Object.entries(fixtures)) {
 const cards=fixture.rows.flatMap(([qty,c])=>Array(qty).fill(c))
 assert.equal(cards.length,100)
 const samples=dirs.map(()=>[])
 for(let trial=0;trial<3;trial++){
  for(const index of trial%2?[1,0]:[0,1]){
   const start=performance.now(),engine=createEngine(dirs[index],index)
   const first=engine.analyze(cards,fixture.cmd),cold=Math.round(performance.now()-start)
   const again=performance.now(),second=engine.analyze(cards,fixture.cmd),warm=Math.round(performance.now()-again)
   assert.equal(JSON.stringify(first),JSON.stringify(second))
   assert.equal(first.comboCheckComplete,false)
   samples[index].push({cold,warm,result:first})
  }
 }
 const median=values=>values.sort((a,b)=>a-b)[1]
 const rows=samples.map(runs=>({cold:median(runs.map(run=>run.cold)),warm:median(runs.map(run=>run.warm)),result:runs[0].result}))
 const [base,change]=rows
 for(const key of ['score','bracket','synergyCandidates','synergyFits','roleCounts']) assert.equal(JSON.stringify(base.result[key]),JSON.stringify(change.result[key]),name+' '+key)
 const pairs=result=>result.upgrades.map(({add,cut,reason})=>({add,cut,reason}));
 assert.deepEqual(JSON.parse(JSON.stringify(pairs(change.result))),JSON.parse(JSON.stringify(pairs(base.result))))
 assert(change.result.upgrades.every(swap=>Number.isFinite(swap.delta)&&Number.isFinite(swap.afterScore)&&Number.isFinite(swap.afterBracket)))
 console.log(JSON.stringify({name,baseline:[base.cold,base.warm],draft:[change.cold,change.warm],score:change.result.score,bracket:change.result.bracket,candidates:change.result.synergyCandidates.length,plan:change.result.plan.label}))
}
const fixture=fixtures.Gandalf, cards=fixture.rows.flatMap(([qty,c])=>Array(qty).fill(c));
const auto=createEngine(dirs[1],1).analyze(cards,fixture.cmd);
const protectedNames=auto.upgrades.map(swap=>swap.cut);
const checked=createEngine(dirs[1],1,{confirmedPlan:{id:'stax',source:'confirmed'},protected:protectedNames}).analyze(cards,fixture.cmd)
assert.equal(checked.plan.id,'stax')
assert(checked.synergyCandidates.every(s=>!protectedNames.includes(s.cut)))
console.log(JSON.stringify({confirmed:'stax',protected:protectedNames.length,checkedCandidates:checked.synergyCandidates.length}))
