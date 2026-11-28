const test=require('node:test'),assert=require('node:assert/strict');
const api=import('../scripts/mindstorms-table.mjs');
const draft=(overrides={})=>({roots:[{tool:'npm.search',args:['archive']}],detail:'npm.package',extra:[],limit:0,initial:'',where:'',result:'rows',expr:'',column:'',...overrides});
test('a wrong extrema slot is repaired before execution; tied records, scalar and full ordering differ',async()=>{
  const {compileTable,requestContract}=await api;
  const base=draft({roots:[{tool:'npm.downloads',args:['archive','last-week']}],detail:'',expr:'.downloads'});
  const cases=[['最高下载量的数值','argmax',9],['哪些日期有最高下载量','max',['b','c']],['按下载量排序','desc',['b','c','a','d']]];
  for(const [text,result,expected] of cases){
    const plan=compileTable({...base,result},requestContract(text),Mindstorms.tools);
    const rows=[1,9,9,null].map((downloads,i)=>({day:'abcd'[i],downloads}));
    const output=(await Mindstorms.evaluate(plan.steps,{read:async()=>rows})).env.get('r');
    assert.deepEqual(Array.isArray(output)?output.map(r=>r.data.day):output,expected);
    assert.equal(plan.repairs.length,result==='desc'?0:1);
  }
});
test('host scope wins over a model swap, with stable batch and reactive cursor across two evaluations',async()=>{
  const {compileTable,requestContract}=await api;
  for(const [text,wrong,expected] of [['我点哪项就显示哪项的包资料',3,['b']],['列表开头拿两项，各自补资料',0,['a','b']]]){
    const {steps,repairs}=compileTable(draft({limit:wrong}),requestContract(text),Mindstorms.tools);
    const calls=[],previous=new Map();
    const read=async(id,args)=>{if(id==='npm.search')return ['a','b','c'].map(name=>({name}));calls.push(args.name);return [{name:args.name}]};
    const initial=await Mindstorms.evaluate(steps,{read,previous});calls.length=0;
    const changed=await Mindstorms.evaluate(steps,{read,previous,selection:{s1:initial.env.get('s1')[1].key}});
    assert.deepEqual(changed.env.get('d').map(r=>r.data.name),expected);assert.deepEqual(calls,wrong?['b']:[]);assert.equal(repairs[0].slot,'limit');
  }
});
test('host preserves child literal parameters, typed inputs and explicit map column',async()=>{
  const {compileTable,requestContract}=await api;
  const plan=compileTable(draft({detail:'npm.downloads',extra:['last-month'],limit:1,expr:'.downloads - n',result:'map',column:'wrong'}),requestContract('前两个包分别取月记录，初始值20，新增 delta 列'),Mindstorms.tools);
  assert.equal(plan.steps[1].limit,2);assert.equal(plan.steps[1].params.period,'last-month');
  assert.equal(plan.steps[2].initial,20);assert.equal(plan.steps.at(-1).column,'delta');
});
test('fixed comparison thresholds stay literal while requested editable inputs remain reactive',async()=>{
  const {compileTable,requestContract}=await api;
  const source=draft({roots:[{tool:'npm.downloads',args:['archive','last-week']}],detail:'',result:'count',where:'.downloads < n and .package != "n"',initial:'35'});
  const fixed=compileTable(source,requestContract('下载量低于35的有几个'),Mindstorms.tools);
  const adjustable=compileTable(source,requestContract('用初值35的可调上限，下载量低于上限的有几个'),Mindstorms.tools);
  assert.equal(fixed.steps.some(s=>s.op==='input.number'),false);
  assert.match(fixed.source,/\.downloads < 35 and \.package != "n"/);
  assert.equal(adjustable.steps.some(s=>s.op==='input.number'&&s.initial===35),true);
  assert.equal(requestContract('给我最高值').result,'max');assert.equal(requestContract('最高值对应哪些日期').result,'argmax');
});
test('ambiguous extrema, calendar spans and explicit oversize fanout are not silently interpreted as small batches',async()=>{
  const {compileTable,requestContract}=await api;
  assert.equal(requestContract('前两天的数据').limit,undefined);
  assert.equal(requestContract('显示所选 compiler 仓库详情').limit,0);
  assert.equal(requestContract('把所选 compiler 仓库逐个读出来').limit,undefined);
  assert.equal(requestContract('列出最大和最小的记录').result,undefined);
  assert.throws(()=>compileTable(draft({limit:6}),requestContract('对前十二项逐条读详情'),Mindstorms.tools),/上限/);
  assert.throws(()=>compileTable(draft({detail:'arxiv.paper'}),{},Mindstorms.tools),/绑定/);
  assert.throws(()=>compileTable(draft({where:'.name == "x")\nz = npm.search("y"'}),{},Mindstorms.tools),/单行/);
  assert.throws(()=>compileTable(draft({initial:'2'}),{},Mindstorms.tools),/必须参与/);
});
