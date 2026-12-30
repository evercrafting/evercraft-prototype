const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const src=fs.readFileSync('app.js','utf8');
test('catalog UTC day does not reject freshly published releases west of the date boundary',()=>{
  for(const [zone,instant] of [['America/Chicago','2026-12-30T00:05:00Z'],['Pacific/Honolulu','2026-12-30T00:05:00Z'],['Asia/Tokyo','2026-12-29T23:55:00Z']]){
    const Original=Date;
    const date=new Original(instant);
    class Clock extends Date {
      constructor(...args){super(...(args.length?args:[instant]))}
      getFullYear(){return Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:zone}).format(this))}
      getMonth(){return Number(new Intl.DateTimeFormat('en',{month:'numeric',timeZone:zone}).format(this))-1}
      getDate(){return Number(new Intl.DateTimeFormat('en',{day:'numeric',timeZone:zone}).format(this))}
    }
    const ctx=vm.createContext({Date:Clock});
    vm.runInContext(src.slice(src.indexOf('const releaseDayMs='),src.indexOf('function releaseTimeline(')),ctx);
    const utc=date.toISOString().slice(0,10);
    assert.equal(vm.runInContext('todayReleaseDay()',ctx),Date.parse(utc),zone);
    assert.equal(vm.runInContext('recentlyReleased('+JSON.stringify(utc)+',2)',ctx),true,zone);
  }
});
