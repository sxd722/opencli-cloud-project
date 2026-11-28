const test=require('node:test'),assert=require('node:assert/strict');
test('place links bind location and media separately and survive a compact-plan round trip',async()=>{
  await import('../scripts/flow.mjs');
  const p=globalThis.AtomicProtocol,f=globalThis.AtomicFlow,c=p.manifest();
  const plan=f.replayPlan('a = dianping.search("面包店", "天津")\nb = xiaohongshu.search(a)\nc = xiaohongshu.download(b)\nd = huodongxing.local-events(a, "2026-11-28", "2026-11-29")',{nodes:[],group:'all'});
  const compact=p.encode(plan,c);
  assert.equal(compact.v,6);
  assert.equal(compact.n['huodongxing.local-events'].place,'@dianping.search.place');
  assert.equal(compact.n['xhs.search'].keyword,'@dianping.search.name');
  assert.deepEqual(p.encode(p.decode(compact,c),c),compact);
  assert.throws(()=>f.replayPlan('a = xiaohongshu.search("书店")\nb = huodongxing.local-events(a, "2026-11-28", "2026-11-29")',{nodes:[],group:'all'}));
});
test('same city and dates can serve different places with different scope and no online rows',async()=>{
  const {localEvents,placeField,parsePlace,dateRange}=await import('../scripts/place-events.mjs');
  const rows=[{title:'A',city:'天津',location:'天津和平',lat:39.123,lon:117.21},{title:'B',city:'天津',location:'天津河西'},{title:'Online',location:'线上活动',city:'天津'},{title:'Other',city:'南京',location:'南京'}];
  const run=p=>localEvents(rows,parsePlace(placeField({name:'书店',...p},'天津')),'2026-11-28','2026-11-29');
  assert.equal(run({lat:39.124,lon:117.21}).scope,'nearby');
  assert.deepEqual(run({address:'天津市河西区某路'}).rows.map(r=>r.title),['B']);
  assert.equal(run({district:'和平区'}).scope,'district');
  assert.deepEqual(run({district:'和平广场商圈'}).rows.map(r=>r.title),['A','B']);
  assert.equal(run({}).scope,'city');
  assert.throws(()=>dateRange('2026-02-30','2026-11-29'));assert.throws(()=>dateRange('2026-11-29','2026-11-28'));
});
test('branch-specific photos outrank generic brand photos, and unrelated notes stay unverified',async()=>{
  const {noteQuery,rankPlaceNotes}=await import('../scripts/place-notes.mjs');
  const p={name:'Example Books(中山路店)',city:'南京'};
  assert.match(noteQuery(p),/南京.*中山路/);
  const rs=await rankPlaceNotes(p,[{id:'other',title:'分店推荐'},{id:'brand',title:'Example Books 旅行记'},{id:'store',title:'中山路探店'}],async id=>({content:id==='store'?'在中山路 Example Books 挑书':''}));
  assert.deepEqual(rs.map(r=>r.matchLevel),['name','brand','candidate']);
});
test('weak place photos retry once with the selected address and require a visit at that branch',async()=>{
  const {verifyPlacePhotos}=await import('../scripts/place-notes.mjs');
  const place={name:'方舟书店(中山路店)',city:'南京',district:'鼓楼区',shopId:'shop42'};
  const title='方舟书店打卡',content={other:'在鼓楼区的另一分店逛。',hiring:'南京中山路方舟书店总部招聘，投递简历。',visit:'今天到访方舟书店，地址是中山路68号。拍了店里的书墙。'};
  const queries=[],looked=[];
  const callbacks={readPlace:async id=>{assert.equal(id,'shop42');return {address:'鼓楼区中山路68号'}},
    readNote:async id=>{looked.push(id);return {title,content:content[id]}},
    search:async q=>{queries.push(q);return ['hiring','other','visit'].map(id=>({id,title}))}};
  const result=await verifyPlacePhotos(place,[{id:'other',title}],callbacks);
  assert.deepEqual(result.rows.map(r=>r.id),['visit']);
  assert.equal(queries.length,1);assert.match(queries[0],/鼓楼区.*中山路68号/);
  assert.equal(looked.filter(id=>id==='other').length,1);
  const empty=await verifyPlacePhotos(place,[],{...callbacks,search:async()=>[{id:'hiring',title}]});
  assert.deepEqual(empty.rows,[]);assert.match(empty.scopeLabel,/未找到可核实/);
  const good=await verifyPlacePhotos(place,[{id:'visit',title}],{...callbacks,search:()=>assert.fail('strong match needs no retry')});
  assert.equal(good.verification.queries.length,1);
  const cityOnly=await verifyPlacePhotos({name:'方舟书店',city:'南京',district:'鼓楼商圈'},
    [{id:'city',title:'南京方舟书店打卡'}],{...callbacks,readNote:async()=>({content:'在南京方舟书店拍了书墙。'}),search:async()=>[]});
  assert.equal(cityOnly.rows.length,0);
});
test('site components replay each selected result and expand shared searches only once',async()=>{
  const {siteComponents,expandComponents}=await import('../scripts/site-components.mjs');
  const {instantiate}=await import('../scripts/planner.mjs');
  for(const [key,def] of Object.entries(siteComponents)){
    const plan=await instantiate(key,{keyword:'独立陶艺'}),p=globalThis.AtomicProtocol;
    const graph=p.decode(plan,p.manifest());
    assert.deepEqual(graph.nodes.map(n=>n.id),def.tools);
    assert.equal(graph.nodes[0].args.keyword,'独立陶艺');
    assert.equal(graph.links[0].from,def.tools[0]);assert.equal(graph.links[0].to,def.tools[1]);
  }
  assert.deepEqual(expandComponents(['xhs_read','xhs_media'],Object.keys(siteComponents)),['xiaohongshu.search','xiaohongshu.note','xiaohongshu.download']);
});
