const test=require('node:test'),assert=require('node:assert/strict');
require('../dist/atomic-protocol.js');require('../dist/atomic-flow.js');require('../dist/atomic-mindstorms.js');
const {compile,evaluate}=Mindstorms;
const rail=['t = 12306.trains("北京南", "上海", "2026-12-01")','b = input.number("预算", 500)','p = enrich(t, 12306.price, 6)','f = filter(p, .seat == "二等座" and .price <= b)','r = argmin(f, .price)'].join('\n');
test('v8 rejects invented fields, invalid references, unbounded fanout and excess reads before executing',()=>{
  for(const src of [rail.replace('filter(p','filter(t'),rail.replace('6)','7)'),rail.replace('.price <= b','.price <= missing'),rail.replace('12306.price','npm.package'),rail.replace('2026-12-01','2026-02-30'),rail+'\nx = filter(f, .price > process.exit())',rail+'\nr = argmin(p, .price)'])assert.throws(()=>compile(src));
  assert.throws(()=>compile(rail,['12306.trains']));
  assert.throws(()=>compile(Array.from({length:5},(_,i)=>'n'+i+' = npm.search("one")').join('\n')));
});
test('bounded enrich retains segment identity and ties, ignores missing prices and reports partial coverage',async()=>{
  const rows=Array.from({length:8},(_,i)=>({train_no:'T',code:'G'+i,from:'北京南',to:'站'+i,date:'2026-12-01'}));
  let pending=0,peak=0,reads=0;
  const read=async(id,args)=>{
    if(id==='12306.trains')return rows;
    pending++;peak=Math.max(peak,pending);reads++;
    await new Promise(r=>setTimeout(r,1));pending--;
    assert.equal(args['train-no'],'T');assert.equal(args.date,rows[0].date);
    const i=Number(args.to.slice(1));if(i===2)throw Error('来源失败');
    return [{seat:'二等座',price:[300,180,90,null,180,510][i],currency:'CNY'},{seat:'一等座',price:1}];
  };
  const r=await evaluate(compile(rail),{read});assert.equal(peak,2);assert.equal(reads,6);
  assert.equal(r.coverage[1].available,8);assert.equal(r.coverage[1].done,5);
  assert.deepEqual(r.env.get('r').map(x=>x.data.code),['G1','G4']);
});
test('selected item read and full-table aggregation have separate semantics',async()=>{
  const src='s = npm.search("date")\np = npm.package(s)\nc = reduce(s, count)';
  const read=async(id,a)=>id==='npm.search'?[{name:'left'},{name:'right'}]:[{name:a.name,license:'MIT'}];
  const steps=compile(src),first=await evaluate(steps,{read});
  const other=await evaluate(steps,{read,selection:{s:first.env.get('s')[1].key}});
  assert.equal(other.env.get('p')[0].data.name,'right');assert.equal(other.env.get('c'),2);
});
test('changing a scalar reuses independent tables and recalculates descendants',async()=>{
  const steps=compile('d = npm.downloads("marked", "last-week")\nb = input.number("阈值", 2)\nf = filter(d, .downloads > b)\nr = reduce(f, count)');
  const previous=new Map();let calls=0;const read=async()=>{calls++;return [{day:'mon',downloads:1},{day:'tue',downloads:3}]};
  const a=await evaluate(steps,{read,previous}),b=await evaluate(steps,{read,previous,inputs:{b:4}});
  assert.equal(a.env.get('d'),b.env.get('d'));assert.equal(a.env.get('r'),1);assert.equal(b.env.get('r'),0);assert.equal(calls,1);
});
test('an unreadable source cannot produce a valid zero count',async()=>{
  const steps=compile('d = npm.downloads("marked", "last-week")\nr = reduce(d, count)');
  const result=await evaluate(steps,{read:async()=>{throw Error('离线')}});
  assert.equal(result.env.get('r'),null);assert.equal(result.coverage[0].done,0);
});
test('pure projections capture typed inputs, propagate null and handle empty aggregates',async()=>{
  const src='q = yahoo-finance.quote("EURCNY=X")\nb = input.number("数量", 3)\nm = map(q, total = .price * b)\ns = sort(m, .total, desc)\nr = reduce(s, mean, .total)';
  const run=(rows,inputs)=>evaluate(compile(src),{read:async()=>rows,inputs});
  assert.equal((await run([{price:2},{price:null},{price:4}],{b:2})).env.get('r'),6);
  assert.equal((await run([],{})).env.get('r'),null);
  await assert.rejects(run([{price:1,currency:'CNY'},{price:2,currency:'JPY'}]),/币种/);
});
