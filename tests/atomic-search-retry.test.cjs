const test=require('node:test');
const assert=require('node:assert/strict');

test('empty keyword search adapts once and keeps other parameters',async()=>{
  const {readSearch}=await import('../scripts/search-retry.mjs');
  const calls=[];
  const read=async args=>{calls.push(args);return {rows:[]}};
  const result=await readSearch('catalog.search',{query:'陶艺作品展',city:'天津'},'query',read,async()=>'陶艺展览');
  assert.deepEqual(calls,[{query:'陶艺作品展',city:'天津'},{query:'陶艺展览',city:'天津'}]);
  assert.deepEqual(result.searchAttempts.map(a=>a.count),[0,0]);
});
test('no-articles diagnostic retries, successful reads and non-empty errors do not',async()=>{
  const {readSearch}=await import('../scripts/search-retry.mjs');
  const err=Object.assign(Error('CLI'),{stderr:'error:\n  code: NOT_FOUND\n  message: No news articles found'});
  const args={keyword:'独立游戏 热度'};
  const result=await readSearch('google.news',args,'keyword',async p=>{
    if(p===args)throw err;return {rows:['one']};
  },async()=>'indie games demand');
  assert.equal(result.searchAttempts.length,2);
  assert.deepEqual(result.rows,['one']);
  await readSearch('google.news',args,'keyword',async()=>({rows:[1]}),()=>assert.fail());
  const auth=Object.assign(Error('login'),{stderr:'code: AUTH_REQUIRED'});
  await assert.rejects(readSearch('google.news',args,'keyword',async()=>{throw auth},()=>assert.fail()),auth);
});
