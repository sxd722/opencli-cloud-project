const test=require('node:test');
const assert=require('node:assert/strict');

test('Flow expands a whole train entity, explicit weather projection and conservative repairs',async()=>{
  const {readFlow,flowSignatures}=await import('../scripts/flow.mjs');
  const {compileGraph}=await import('../scripts/compose.mjs');
  const ids=['12306.trains','12306.price','wttr.current'];
  const src='t = 12306.trains("北京南","天津","2026-12-07")\np = 12306.price(t)\nw = wttr.current(destination(t))';
  const valid=readFlow(src,ids);assert.equal(valid.graph.links.length,5);
  assert.ok(valid.graph.links.some(l=>l.to==='wttr.current'&&l.field==='to'));
  assert.ok(flowSignatures(ids).some(s=>s.includes('12306.price(所选的 12306.trains')));
  const changed='\x60\x60\x60flow\n'+src.replace('price(t)','price(t,t,t,t)')+'\n\x60\x60\x60';
  const fixed=readFlow(changed,ids);assert.equal(fixed.repairs.length,2);
  assert.deepEqual(compileGraph(fixed.graph,new Set(ids)),compileGraph(valid.graph,new Set(ids)));
  for(const bad of ['t,t','t,t,t,x','t,t,t,"t"','origin(t),t,t,t'])assert.throws(()=>readFlow(src.replace('price(t)','price('+bad+')'),ids));
  assert.throws(()=>readFlow(src.replace('12-07','02-30'),ids));
});

test('Flow preserves literal punctuation and rejects unknown tools, forward references and extra prose',async()=>{
  const {readFlow}=await import('../scripts/flow.mjs');
  const ids=['npm.search','npm.downloads','crates.crate'];
  const src='a = npm.search("@scope/\\"x,y\\"")\nb = npm.downloads(a, "last-month")';
  assert.equal(readFlow(src,ids).graph.nodes[0].inputs[0].value,'@scope/"x,y"');
  for(const bad of [src.replace('last-month','two-days'),src.replace('downloads(a','downloads(b'),
    src.replace('b =','a ='),src+'\nx = crates.crate(a)',src+'\n说明',src+'\nx = bilibili.video(a)']){
    assert.throws(()=>readFlow(bad,ids));
  }
  assert.equal(readFlow('clarify("from")',ids).status,'clarify');
  assert.equal(readFlow('unsupported("write")',ids).status,'unsupported');
  assert.throws(()=>readFlow('a = xiaohongshu.note("opaque")',['xiaohongshu.note']));
});
