const test=require('node:test');
const assert=require('node:assert/strict');

test('every site journey compiles its native selected-record edges and template slots',async()=>{
  const {journeys,followsJourney}=await import('../scripts/site-journeys.mjs');
  const {instantiate}=await import('../scripts/planner.mjs');
  const p=globalThis.AtomicProtocol,catalog=p.manifest();
  for(const j of Object.values(journeys)){
    const root=catalog.find(c=>c.id===j.tools[0]);
    const args=Object.fromEntries(root.args.map(a=>[a.name,a.def||({city:'上海',checkin:'2026-12-01',checkout:'2026-12-02'}[a.name])]));
    const graph=p.decode(await instantiate(j.id,args),catalog);
    assert.deepEqual(graph.nodes.map(n=>n.id),j.tools,j.id);
    assert.ok(followsJourney(graph,j.id),j.id);
    if(j.tools.length>1){graph.links.pop();assert.ok(!followsJourney(graph,j.id),j.id)}
  }
});

test('a discussion journey recognizes comments through its own detail, including repeated tool instances',async()=>{
  const {followsJourney}=await import('../scripts/site-journeys.mjs');
  const source=['a = xiaohongshu.search("徒步")','b = xiaohongshu.search("露营")','c = xiaohongshu.note(b)','d = xiaohongshu.comments(c)'].join('\n');
  const {graph}=AtomicFlow.readFlow(source,['xiaohongshu.search','xiaohongshu.note','xiaohongshu.comments']);
  assert.ok(followsJourney(graph,'xhs_discuss'));
  graph.links.find(e=>e.to==='xiaohongshu.comments').from='xiaohongshu.search';
  assert.equal(followsJourney(graph,'xhs_discuss'),false);
});

test('trial recall skips inference on agreement, calls it exactly once on ambiguity and reuses the resulting retrieval',async()=>{
  const {prepareRecall,recallForAnalysis}=await import('../scripts/recall-intent.mjs');
  const signal=new AbortController().signal;
  const make=(score,toolScore)=>({namedSites:[],cujs:[],journeyRanks:[[{id:'npm_inspect',site:'npm',score},{id:'crate_inspect',site:'crates',score:0.24}]],
    results:[{ranked:[{id:'npm.search',score:toolScore},{id:'crates.search',score:.28}]}]});
  for(const expected of ['direct','reason']){
    const calls=[],trial=expected==='direct'?make(.76,.68):make(.30,.31),refined=make(.75,.62);
    const retrieve=async(texts,needs)=>{calls.push(['read',texts,needs]);return calls.length===1?trial:refined};
    const infer=async()=>{calls.push(['infer']);return {queries:['查包'],questions:[],needs:[]}};
    const a=await prepareRecall('查找数据',signal,{retrieve,infer});
    assert.equal(a.preflight.route,expected);
    assert.deepEqual(calls.map(c=>c[0]),expected==='direct'?['read']:['read','infer','read']);
    if(expected==='reason')assert.deepEqual(calls[2][1],['查找数据','查包']);
    assert.equal(await recallForAnalysis('查找数据',a),expected==='direct'?trial:refined);
  }
});
