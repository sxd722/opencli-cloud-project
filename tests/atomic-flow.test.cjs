const test=require('node:test');
const assert=require('node:assert/strict');

test('intent retrieval merges distinct ranked sources within budget and keeps required providers',async()=>{
  const {fuseRankings,shortlist,rankIntent}=await import('../scripts/discovery.mjs');
  const rows=ids=>ids.map((id,i)=>({id,score:1-i/10}));
  const raw=rows(['wikipedia.search','bbc.news','36kr.search','bilibili.search','xiaohongshu.search']);
  assert.deepEqual(fuseRankings([raw],3),shortlist(raw,3));
  const lists=[raw,rows(['bilibili.search','wikipedia.search']),rows(['xiaohongshu.search','bilibili.search'])];
  assert.deepEqual(fuseRankings(lists,3).map(r=>r.id),['wikipedia.search','bbc.news','36kr.search','bilibili.search','xiaohongshu.search']);
  const rail=fuseRankings([rows(['bbc.news','12306.trains','12306.price']),rows(['12306.price','bbc.news','12306.trains'])],3);
  assert.deepEqual(rail.map(r=>r.id),['bbc.news','12306.trains','12306.price']);
  const neighbors=[{id:'douban.subject',score:0.65},{id:'xiaohongshu.search',score:0.60}];
  assert.equal(rankIntent('按关键词搜索图文笔记',neighbors)[0].id,'xiaohongshu.search');
  assert.equal(neighbors[0].id,'douban.subject');
});

test('output panel Flow round-trips a rail fan-out and preserves host presentation',async()=>{
  await import('../scripts/flow.mjs');
  const p=globalThis.AtomicProtocol,flow=globalThis.AtomicFlow,catalog=p.manifest();
  const binding={'train-no':'@rail.search.train_no',from:'@rail.search.from',to:'@rail.search.to',date:'@rail.search.date'};
  const json={v:1,n:{'rail.search':{from:'北京南',to:'上海'},'rail.price':binding,'rail.stops':{...binding,$s:'1x2'}},g:'links'};
  const host=p.decode(json,catalog),source=flow.writePlan(host);
  assert.equal(source,'a = 12306.trains("北京南", "上海", "2026-12-01")\nb = 12306.price(a)\nc = 12306.train(a)');
  assert.deepEqual(p.encode(flow.replayPlan(source,host),catalog),json);
  assert.throws(()=>flow.replayPlan(source.replace('price(a)','price(z)'),host));
  host.links.pop();
  assert.throws(()=>flow.writePlan(host),/JSON/);
});

test('rail retrieval and disclosure retain the row producer; model literals need a supplied internal ID',async()=>{
  const {shortlist}=await import('../scripts/discovery.mjs');
  const {compileGraph}=await import('../scripts/compose.mjs');
  const {readFlow}=await import('../scripts/flow.mjs');
  const {includeRailSources}=await import('../scripts/card-expressions.mjs');
  const source='12306.trains',price='12306.price',stops='12306.train';
  const ranked=['gov-policy.search','gov-policy.recent',price,'xiaohongshu.search','xiaohongshu.note',stops,
    'yahoo-finance.quote','weread.search','juejin.hot','bloomberg.markets','bloomberg.economics','36kr.hot','chess.stats','eastmoney.kline',source];
  const hits=shortlist(ranked.map((id,i)=>({id,score:1-i/20})),14).map(h=>h.id);
  assert.equal(hits.length,14);
  assert.equal(hits[hits.indexOf(price)-1],source);
  const ids=new Set(hits);
  for(const consumer of [price,stops])assert.deepEqual(includeRailSources([consumer],ids,4),[source,consumer]);
  const route='2026-12-11 北京南到天津',literal=id=>'p = 12306.price("'+id+'","北京南","天津","2026-12-11")';
  const compile=(flow,request)=>compileGraph(readFlow(flow,hits).graph,ids,request);
  assert.throws(()=>compile(literal('G1'),route+' G1'),/内部编号/);
  assert.throws(()=>compile(literal('240000G12345'),route),/内部编号/);
  assert.throws(()=>compile(literal('240000G12345'),route+' 240000G123456'),/内部编号/);
  assert.doesNotThrow(()=>compile(literal('240000G12345'),route+' 内部号 240000G12345'));
  const {graph}=readFlow('t = 12306.trains("北京南","天津","2026-12-11")\np = 12306.price(t)',hits);
  assert.doesNotThrow(()=>compileGraph(graph,ids,route));
  graph.links=graph.links.filter(e=>e.param!=='to');
  graph.nodes[1].inputs.push({param:'to',value:'天津'});
  assert.throws(()=>compileGraph(graph,ids,route),/所选记录/);
});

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

test('Calabi–Yau manual golden replays the Chinese search and selected exact-title full article',async()=>{
  await import('../scripts/flow.mjs');
  const sample=require('../benchmarks/student-flow/manual/manual-0003.json');
  const protocol=globalThis.AtomicProtocol,flow=globalThis.AtomicFlow,catalog=protocol.manifest();
  const initial=protocol.decode(sample.reference.compactPlan,catalog);
  const replay=flow.replayPlan(sample.expected.source,initial);
  assert.deepEqual(protocol.encode(replay,catalog),sample.expected.compactPlan);
});
