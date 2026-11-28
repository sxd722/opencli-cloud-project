const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
require('../dist/atomic-protocol.js');

test('partial and full reviews both deliver the validated plan; clarification and rejection leave it out',async()=>{
  const {reviewDecision}=await import('../scripts/coverage.mjs');
  const plan={v:1,n:{}};
  assert.deepEqual(reviewDecision({status:'partial',reason:'可查词条，缺少易读评分'},plan),
    {status:'approved',coverage:'partial',reason:'可查词条，缺少易读评分',plan});
  assert.equal(reviewDecision({status:'approved',reason:'支持'},plan).coverage,'full');
  for(const status of ['clarify','unsupported'])assert.ok(!('plan' in reviewDecision({status,reason:'需要出发地'},plan)));
  assert.throws(()=>reviewDecision({status:'partial',reason:''},plan));
});

test('live snapshots respect source TTL, capacity, cancellation and replacement',()=>{
  let now=0;
  const context=vm.createContext({cliToolId:globalThis.AtomicProtocol.toolId,performance:{now:()=>now},AbortController,
    document:{addEventListener(){}},$:()=>({addEventListener(){}})});
  vm.runInContext(readFileSync(join(__dirname,'../dist/atomic-live.js'),'utf8'),context);
  const cache=vm.runInContext('({rememberRead,recallRead,retentionMs,liveEntries,recentReads})',context);
  function entry(id,key){
    const e={id,cacheKey:key,rows:[{}],at:'source time',controller:new AbortController()};
    cache.liveEntries.set(id,e);return e;
  }
  cache.rememberRead(entry('eastmoney.quote','stock'));cache.rememberRead(entry('bilibili.video','video'));
  assert.equal(cache.recallRead('stock').at,'source time');
  now=10000;assert.equal(cache.recallRead('stock'),undefined);
  assert.equal(cache.recallRead('video').at,'source time');
  now=300000;assert.equal(cache.recallRead('video'),undefined);
  const superseded=entry('bilibili.search','old'),active=entry('bilibili.search','new');
  cache.rememberRead(superseded);assert.equal(cache.recallRead('old'),undefined);
  active.controller.abort();cache.rememberRead(active);assert.equal(cache.recallRead('new'),undefined);
  const empty=entry('npm.search','empty');empty.rows=[];cache.rememberRead(empty);assert.equal(cache.recallRead('empty'),undefined);
  for(let i=0;i<65;i++)cache.rememberRead(entry('npm.package',String(i)));
  assert.equal(cache.recentReads.size,64);assert.equal(cache.recallRead('0'),undefined);
});
