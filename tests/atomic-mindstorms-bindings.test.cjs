const test=require('node:test'),assert=require('node:assert/strict');
const table=import('../scripts/mindstorms-table.mjs');
test('bound slots are computed from the entity contract even when a weak model repeats literal IDs',async()=>{
  const {compileTable,detailMenu}=await table;
  const common={where:'',expr:'',initial:'',column:'',limit:0,result:'rows'};
  const rail=compileTable({...common,roots:[{tool:'12306.trains',args:['杭州东','南京南','2026-12-03']}],detail:'12306.train',extra:['wrong-train','杭州东','南京南','2026-12-03']},{},Mindstorms.tools);
  assert.deepEqual(rail.repairs[0].to,[]);
  let actual;await Mindstorms.evaluate(rail.steps,{read:async(id,args)=>{
    if(id==='12306.trains')return [{train_no:'actual',from:'杭州东',to:'南京南',date:'2026-12-03'}];
    actual=args;return [];
  }});
  assert.equal(actual['train-no'],'actual'); assert.equal(actual.date,'2026-12-03');
  assert.deepEqual(detailMenu(['npm.search','npm.downloads']),{'npm.search':{'npm.downloads':['period']}});
  const base={...common,roots:[{tool:'npm.search',args:['compiler']}],detail:'npm.downloads',extra:['wrong-package','last-month']};
  const npm=compileTable(base,{result:'mean'},Mindstorms.tools);
  assert.equal(npm.steps[1].params.period,'last-month');assert.equal(npm.steps.at(-1).expr.field,'downloads');
  assert.throws(()=>compileTable({...base,extra:['wrong','invalid-period']},{},Mindstorms.tools),/时间窗/);
});
