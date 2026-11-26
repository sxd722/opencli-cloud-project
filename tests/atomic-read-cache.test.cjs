const test=require('node:test');
const assert=require('node:assert/strict');
test('local CLI cache joins identical work, expires results and never retains a failed refresh',async()=>{
  const {createReadCache}=await import('../scripts/read-cache.mjs');
  let now=0,count=0;
  const read=createReadCache(()=>now);
  const execute=async()=>({rows:[{value:++count}],fetchedAt:now});
  const jobs=await Promise.all([read('a',10,false,execute),read('a',10,false,execute)]);
  assert.deepEqual(jobs.map(v=>v.cache),['miss','joined']);assert.equal(count,1);
  now=9;assert.equal((await read('a',10,false,execute)).cache,'hit');
  now=10;assert.equal((await read('a',10,false,execute)).rows[0].value,2);
  await assert.rejects(read('a',10,true,()=>Promise.reject(Error('source unavailable'))));
  assert.equal((await read('a',10,false,execute)).rows[0].value,3);
  await read('empty',500,false,async()=>({rows:[]}));
  assert.equal((await read('empty',500,false,execute)).cache,'miss');
});
