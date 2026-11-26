const test=require('node:test');
const assert=require('node:assert/strict');

function failure(code,message,stream='stderr'){
  return Object.assign(new Error('OpenCLI exited'),{[stream]:'ok: false\nerror:\n  code: '+code+'\n  message: '+message+'\n  exitCode: 1'});
}
const search=failure('COMMAND_EXEC',"'Pre-navigation to https://www.bilibili.com failed: Navigation rejected.'");
const detail=failure('UNKNOWN','Navigation rejected.','stdout');

test('a rejected navigation in search or video detail gets one fresh read',async()=>{
  const {runBrowserRead}=await import('../scripts/opencli.mjs');
  for(const first of [search,detail]){
    let calls=0;
    const rows=await runBrowserRead(async()=>{if(++calls===1)throw first;return ['record']},new AbortController().signal);
    assert.equal(calls,2);assert.deepEqual(rows,['record']);
  }
});
test('the second failure surfaces for manual retry and unrelated errors are immediate',async()=>{
  const {runBrowserRead}=await import('../scripts/opencli.mjs');
  let calls=0;
  await assert.rejects(runBrowserRead(async()=>{throw ++calls===1?search:detail},new AbortController().signal),e=>e===detail);
  assert.equal(calls,2);
  const denied=failure('AUTH_REQUIRED','Login required');
  await assert.rejects(runBrowserRead(async()=>{calls++;throw denied},new AbortController().signal),e=>e===denied);
  assert.equal(calls,3);
});
test('a superseded video selection cancels its pending retry',async()=>{
  const {runBrowserRead}=await import('../scripts/opencli.mjs');
  const controller=new AbortController();let calls=0;
  const pending=runBrowserRead(async()=>{calls++;throw detail},controller.signal);
  setImmediate(()=>controller.abort());
  await assert.rejects(pending,{name:'AbortError'});assert.equal(calls,1);
});

test('search_result note URLs yield a bindable ID and omit the signed query from the client result',async()=>{
  const {normalize}=await import('../scripts/opencli.mjs');
  const id='abcdef1234567890abcdef12';
  const url='https://www.xiaohongshu.com/search_result/'+id;
  const [row]=normalize('xiaohongshu.search',[{url:url+'?xsec_token=fixture',title:'示例'}],{});
  assert.equal(row.id,id);
  assert.equal(row.url,url);
});
