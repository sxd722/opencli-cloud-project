const test=require('node:test');
const assert=require('node:assert/strict');

test('every lifestyle command round-trips in v5 and matches the installed manifest when available',async t=>{
  const {runtime}=await import('../scripts/opencli.mjs');
  const protocol=globalThis.AtomicProtocol,catalog=protocol.manifest(),tools=protocol.lifestyleTools();
  assert.equal(tools.length,58);
  for(const c of tools){
    const plan={v:5,n:{[c.id]:{}}};
    assert.deepEqual(protocol.encode(protocol.decode(plan,catalog),catalog),plan);
    assert.throws(()=>protocol.decode({...plan,v:4},catalog),/v:5/);
  }
  let commands;
  try{({commands}=await runtime())}catch(e){if(e.code==='ENOENT'){t.diagnostic('OpenCLI not installed');return}throw e}
  for(const c of tools){
    const cmd=commands.get(c.id);
    assert.equal(cmd?.access,'read',c.id);
    for(const arg of c.args)assert.ok(cmd.args.some(a=>a.name===arg.name),c.id+' '+arg.name);
    for(const arg of cmd.args.filter(a=>a.required))assert.ok(c.args.some(a=>a.name===arg.name),c.id+' '+arg.name);
  }
});

test('watch links, city IDs, shop IDs and note IDs bind to their respective downstream inputs',async()=>{
  const {readFlow}=await import('../scripts/flow.mjs');
  for(const [source,reader,field] of [
    ['youtube.search("street food")','youtube.video(a)','watchUrl'],
    ['ctrip.hotel-suggest("上海")','ctrip.hotel-search(a, "2026-12-08", "2026-12-09")','cityId'],
    ['dianping.search("咖啡", "上海")','dianping.shop(a)','shop_id'],
    ['xiaohongshu.search("咖啡")','xiaohongshu.comments(a)','id'],
    ['bilibili.hot()','bilibili.comments(a)','bvid'],
    ['douban.search("Dune")','douban.photos(a)','doubanId']
  ]){
    const ids=[source.split('(')[0],reader.split('(')[0]];
    const result=readFlow('a = '+source+'\nb = '+reader,ids);
    assert.equal(result.graph.links[0].field,field);
  }
});

test('only recognized watch links become video players and note signatures stay server-side',async()=>{
  const {normalize}=await import('../scripts/opencli.mjs');
  const project=url=>normalize('youtube.search',[{title:'Clip',url}],{})[0];
  assert.equal(project('https://youtu.be/jNQXAC9IVRw').youtubeId,'jNQXAC9IVRw');
  assert.equal(project('https://other.example/watch?v=jNQXAC9IVRw').youtubeId,undefined);
  const note=normalize('xiaohongshu.feed',[{url:'https://www.xiaohongshu.com/explore/abcdef?xsec_token=sample',author_url:'https://www.xiaohongshu.com/user/profile/123?xsec_token=sample'}],{})[0];
  assert.equal(note.id,'abcdef');assert.doesNotMatch(JSON.stringify(note),/xsec_token/);
  const [dynamic]=normalize('bilibili.feed-detail',[{field:'video_url',value:'https://www.bilibili.com/video/BV15AHUzwEQn'},{field:'images',value:'https://example.com/photo.jpg'}],{});
  assert.equal(dynamic.video_url,undefined);assert.equal(dynamic.bvid,'BV15AHUzwEQn');assert.equal(dynamic.thumbnail,'https://example.com/photo.jpg');
});
