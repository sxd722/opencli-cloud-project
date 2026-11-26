const test=require('node:test');
const assert=require('node:assert/strict');
const api=import('../scripts/card-expressions.mjs');
const compiler=import('../scripts/compose.mjs');

test('Douban needs one literal and one selection, even if detail was disclosed first',async()=>{
  const {expressionMenu,expandExpression}=await api;
  const entry=expressionMenu(['douban.subject','douban.search']).get('cards_2_1');
  const args={a:{v1:'Dune'},b:{on:'a'}};
  const graph=expandExpression(entry,args);
  assert.deepEqual(graph.links,[{from:'douban.search',field:'doubanId',to:'douban.subject',param:'id'}]);
  assert.deepEqual(graph.nodes[1].inputs,[]);
  for(const malformed of [
    {...args,b:{on:'a',v1:'999'}},{...args,b:{on:'b'}},{...args,b:{on:'missing'}},
    {a:{},b:{on:'a'}},{...args,links:[]}
  ])assert.throws(()=>expandExpression(entry,malformed));
});

test('a search can feed two consumers, or run independently of unrelated cards',async()=>{
  const {expressionMenu,expandExpression}=await api;
  const ids=['npm.search','npm.package','npm.downloads','crates.search'];
  const menu=expressionMenu(ids);
  const graph=expandExpression(menu.get('cards_1_2_3_4'),{
    a:{v1:'@scope/test'},b:{on:'a'},c:{on:'a',v1:'last-week'},d:{v1:'yaml'}
  });
  const {compileGraph}=await compiler;
  assert.equal(compileGraph(graph,new Set(ids)).n['npm.search'].query,'@@scope/test');
  assert.deepEqual(graph.links.map(l=>[l.from,l.to]),[['npm.search','npm.package'],['npm.search','npm.downloads']]);
  const unrelated=expressionMenu(['hackernews.top','wikipedia.summary']).get('cards_1_2');
  assert.throws(()=>expandExpression(unrelated,{a:{},b:{on:'a',v1:'zh'}}));
  assert.equal(expandExpression(unrelated,{a:{},b:{v1:'人工智能',v2:'zh'}}).links.length,0);
});

test('offered constructors always compile with valid literals for all option combinations in these menus',async()=>{
  const {expressionMenu,expandExpression}=await api;
  const {compileGraph}=await compiler;
  const menus=[
    ['12306.stations','12306.trains','12306.price','12306.train'],
    ['wikipedia.search','wikipedia.summary','hackernews.search','google.news'],
    ['douban.search','imdb.title','xiaohongshu.note','xiaohongshu.search'],
    ['npm.search','npm.package','crates.search','crates.crate']
  ];
  for(const ids of menus){
    for(const entry of expressionMenu(ids).values()){
      function visit(index,values){
        if(index===entry.nodes.length){
          const graph=expandExpression(entry,values);
          assert.doesNotThrow(()=>compileGraph(graph,new Set(ids)));return;
        }
        for(const o of entry.options[index]){
          const v=o.on?{on:o.on}:{};
          o.slots.forEach((_,i)=>{v['v'+(i+1)]='test'});
          visit(index+1,{...values,['abcd'[index]]:v});
        }
      }
      visit(0,{});
    }
  }
  const rail=expressionMenu(['12306.trains','12306.train']).get('cards_1_2');
  assert.equal(expandExpression(rail,{a:{v1:'北京',v2:'天津',v3:'2026-12-03'},b:{on:'a'}}).links.length,4);
  const film=expressionMenu(['douban.search','imdb.title']).get('cards_1_2');
  assert.throws(()=>expandExpression(film,{a:{v1:'Dune'},b:{on:'a'}}));
});
