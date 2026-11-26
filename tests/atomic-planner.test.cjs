const {test}=require('node:test');
const assert=require('node:assert/strict');

test('planner instantiates only known recipes and literal slots, preserving trusted bindings',async()=>{
  const {instantiate}=await import('../scripts/planner.mjs');
  const plan=await instantiate('wiki',{query:'@wiki.summary.title',lang:'en'});
  assert.equal(plan.n['wiki.search'].query,'@@wiki.summary.title');
  assert.equal(plan.n['wiki.summary'].title,'@wiki.search.title');
  assert.equal(plan.n['wiki.summary'].lang,'en');
  for(const [recipe,args] of [['unknown',{}],['film',{query:'Dune',id:'unexpected'}],['train',{from:'北京',to:'杭州',date:'2027-02-29'}],['wiki',{query:'Moon',lang:'EN/test'}]]){
    await assert.rejects(instantiate(recipe,args));
  }
});
test('train results preserve a named station, a telecode, or a whole city',async()=>{
  const {matchRailEndpoints}=await import('../scripts/opencli.mjs');
  const stations=[{name:'杭州东',city:'杭州',code:'HGH'},{name:'杭州南',city:'杭州'},{name:'上海',city:'上海'},{name:'上海虹桥',city:'上海'}];
  const rows=[{from_station:'杭州南',to_station:'上海'},{from_station:'杭州东',to_station:'上海'},{from_station:'杭州东',to_station:'上海虹桥'}];
  const resolve=(stations,s)=>stations.find(x=>x.name===s||x.code===s);
  assert.deepEqual(matchRailEndpoints(rows,{from:'杭州东',to:'上海虹桥'},stations,resolve),[rows[2]]);
  assert.deepEqual(matchRailEndpoints(rows,{from:'HGH',to:'上海'},stations,resolve),rows.slice(1));
});
test('planner rejects cross-origin and malformed requests before model invocation',async()=>{
  const {createPreviewServer}=await import('../scripts/serve.mjs');
  const server=await createPreviewServer();
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+server.address().port,url=origin+'/api/planner/plan';
  try {
    for(const [source,body,code] of [['https://example.org','{}',403],[origin,'{"text":""}',400],[origin,'null',400],[origin,'{"text":"test","mode":"invalid"}',400],[origin,'x'.repeat(9000),413]]){
      const response=await fetch(url,{method:'POST',headers:{Origin:source,'Content-Type':'application/json'},body});
      assert.equal(response.status,code);
    }
  } finally { await new Promise(r=>server.close(r)); }
});
