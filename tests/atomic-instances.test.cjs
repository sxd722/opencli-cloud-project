const test=require('node:test');
const assert=require('node:assert/strict');

test('two search and detail branches keep independent typed references in Flow and compact JSON',async()=>{
  const {compileGraph}=await import('../scripts/compose.mjs');
  const {readFlow}=await import('../scripts/flow.mjs');
  const ids=['xiaohongshu.search','xiaohongshu.note'];
  const source=['a = xiaohongshu.search("陶艺")','b = xiaohongshu.search("徒步")','c = xiaohongshu.note(a)','d = xiaohongshu.note(b)'].join('\n');
  const {graph}=readFlow(source,ids);
  const compact=compileGraph(graph,new Set(ids),'两组笔记');
  assert.equal(compact.v,7);
  const protocol=globalThis.AtomicProtocol,host=protocol.decode(compact,protocol.manifest());
  assert.deepEqual(host.nodes.map(n=>n.id),[ids[0],ids[0]+'#2',ids[1],ids[1]+'#2']);
  for(const suffix of ['','#2']){
    const incoming=host.links.filter(l=>l.to===ids[1]+suffix);
    assert.ok(incoming.length);
    assert.ok(incoming.every(l=>l.from===ids[0]+suffix));
  }
  assert.deepEqual(globalThis.AtomicFlow.flowSignatures(host.nodes.map(n=>n.id)),globalThis.AtomicFlow.flowSignatures(ids));
  assert.equal(globalThis.AtomicFlow.writePlan(host),source);
  assert.deepEqual(protocol.encode(globalThis.AtomicFlow.replayPlan(source,host),protocol.manifest()),compact);
  assert.throws(()=>protocol.decode({...compact,v:6},protocol.manifest()),/v:7/);
  assert.throws(()=>readFlow(source.replace('b =','a ='),ids),/别名重复/);
  assert.throws(()=>compileGraph(graph,new Set(ids.slice(1))),/未经披露/);
});
