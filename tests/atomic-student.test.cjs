const {test}=require('node:test');
const assert=require('node:assert/strict');
test('slot candidates respect named sites, occupied slots, and downstream typed IDs',async()=>{
 const {candidateMenus}=await import('../scripts/slot-candidates.mjs');
 const graph=(ids,links=[])=>({nodes:ids.map(id=>({id,inputs:[]})),links});
 const id='hackernews.best',node=graph([id]);
 assert.ok(candidateMenus('热门技术讨论',node)[id].includes('lobsters.hot'));
 assert.ok(candidateMenus('Hacker News 热门讨论',node)[id].every(x=>x.startsWith('hackernews.')));
 assert.ok(!candidateMenus('热门',graph([id,'lobsters.hot']))[id].includes('lobsters.hot'));
 const linked=graph([id,'hackernews.read'],[{from:id,field:'id',to:'hackernews.read',param:'id'}]);
 assert.deepEqual(candidateMenus('热门',linked)[id],[]);
 const tv=graph(['tvmaze.search','tvmaze.show'],[{from:'tvmaze.search',field:'id',to:'tvmaze.show',param:'id'}]);
 assert.deepEqual(candidateMenus('找剧',tv)['tvmaze.search'],[]);
});
test('student serialization preserves selected train endpoint and escaped literals',async()=>{
 const {canonicalFlow}=await import('../scripts/student-planner.mjs');
 const {readFlow}=await import('../scripts/flow.mjs');
 const ids=['12306.trains','wttr.forecast'];
 const src='t = 12306.trains("北京","上海","2026-12-03")\nw = wttr.forecast(destination(t))';
 const g=readFlow(src,ids).graph;
 assert.deepEqual(readFlow(canonicalFlow(g),ids).graph,g);
 const search=readFlow('t = tvmaze.search("A\\\"B")',['tvmaze.search']).graph;
 assert.deepEqual(readFlow(canonicalFlow(search),['tvmaze.search']).graph,search);
});
