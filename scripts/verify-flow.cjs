// Real browser, live gateway and live OpenCLI. Expected behavior is never sent to the planner.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const {mkdirSync,writeFileSync}=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const cases=[
  {id:'rail-date',q:'从北京南去天津，点一趟车看二等座多少钱。',stop:'clarify',reason:/日期|哪一?天|几[月号]/},
  {id:'rail-fare',q:'从北京南去天津，点一趟车看二等座多少钱。乘车日期是明天。',root:'12306.trains',child:'12306.price',field:'train_no',param:'train-no',fare:true},
  {id:'fan',extra:true,q:'npm 上处理时区的包有点多，搜 timezone 吧。我想一边翻候选，一边看当前包的许可证和它最近一个月每天的下载走势。',root:'npm.search',child:'npm.downloads',field:'name',param:'name',fan:true},
  {id:'dual',extra:true,q:'JS 和 Rust 两边做二维码的库我都想翻翻，统一搜 qrcode，两个列表各看各的就好。',root:'npm.search',child:'crates.search',independent:true},
  {id:'week',q:'帮我逛下 npm 里的 csv 包。点哪个，就让我一眼看出来它过去七天的下载量怎么走。',root:'npm.search',child:'npm.downloads',field:'name',param:'name',trend:true},
  {id:'wiki',q:'miso 这个词有好几个意思吧？英文维基列给我，点一下就在卡面读一小段解释。',root:'wikipedia.search',child:'wikipedia.summary',field:'title',param:'title',excerpt:true},
  {id:'cover',q:'下雨天想云逛街，帮我在 B 站搜「雨夜散步」，换一个视频的时候也换成它的封面。',root:'bilibili.search',child:'bilibili.video',field:'id',param:'id',cover:true},
  {id:'missing',q:'下周二想到杭州东，帮我看看哪趟车合适？从哪儿走我还没定。',stop:'clarify',reason:/出发|起点/},
  {id:'crate',hold:true,q:'Rust 里想找做 slug 的轮子，在 crates.io 翻几个，换一个就想知道它的许可证。',root:'crates.search',child:'crates.crate',field:'name',param:'name',license:true},
  {id:'train',hold:true,q:'明天北京南去天津，给我列几趟，我点中的那趟二等座多少钱？',root:'12306.trains',child:'12306.price',field:'train_no',param:'train-no',fare:true},
  {id:'paper',hold:true,q:'我做机器人研究，给我个 cs.RO 新论文小卡。挑中哪篇就让我读那一篇的摘要。',root:'arxiv.recent',child:'arxiv.paper',field:'id',param:'id',excerpt:true},
  {id:'hard',hold:true,q:'在 B 站我只要按画面里真实的转场次数排好的滑板视频，算不出次数就别给我列表。',stop:'unsupported',reason:/转场|次数/}
];
const batch=process.argv[2]||'dev';
const chosen=batch==='all'?cases:batch==='holdout'?cases.filter(c=>c.hold):batch==='dev'?cases.filter(c=>!c.hold&&!c.extra):cases.filter(c=>c.id===batch);
if(!chosen.length)throw Error('unknown case or batch');
const dest=path.resolve(process.env.FLOW_REPORT_DIR||'docs/flow-validation',process.argv[3]||batch);
mkdirSync(dest,{recursive:true});
const settle=p=>p.waitForFunction(()=>!Object.values(status).some(s=>['loading','queued'].includes(s)),null,{timeout:95000});
const geom=p=>p.locator('#boards [data-tile]').evaluateAll(xs=>xs.map(x=>[x.dataset.tile,x.style.gridColumn,x.style.gridRow,x.offsetWidth,x.offsetHeight]));
async function snapshot(p,c){
  return p.evaluate(({root,child,field,param})=>{
    const rows=results[child]||[],row=rows[0]||{},node=S.nodes.find(n=>n.id===root);
    const tile=document.querySelector('#boards [data-tile="'+child+'"]');
    return {state:{...status},counts:Object.fromEntries(Object.entries(results).map(([id,rs])=>[id,rs.length])),
      segment:root==='12306.trains'?Object.fromEntries(['train_no','from','to','date'].map(k=>[k,results[root]?.[node?.selected]?.[k]])):undefined,
      selected:results[root]?.[node?.selected]?.[field],bound:effective[child]?.[param],
      literal:effective[root],childArgs:effective[child],visible:tile?.innerText||'',excerpt:(row.extract||row.abstract||'').slice(0,80),
      license:row.license,dates:rows.map(r=>r.day).filter(Boolean),values:rows.map(r=>r.downloads).filter(n=>n!=null),
      fare:rows.find(r=>r.seat?.includes('二等'))?.price,
      readingHeight:tile?.querySelector('.live-excerpt')?.clientHeight||0,cover:tile?.querySelector('img')?.naturalWidth||0,coverSrc:tile?.querySelector('img')?.currentSrc,chart:!!tile?.querySelector('svg'),
      errors:Object.fromEntries([...liveEntries].filter(([,e])=>e.error).map(([id,e])=>[id,e.error.slice(0,200)]))};
  },c);
}
async function capture(locator,file){
  await locator.evaluate(el=>el.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));
  // A progressive JPEG may report naturalWidth before its pixels have been painted.
  await locator.locator('img:not([hidden])').evaluateAll(async images=>{
    await Promise.all(images.map(img=>img.decode()));
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  });
  await locator.screenshot({path:file});
}
async function exercise(p,c,r){
  await p.goto(process.env.COMPOSER_URL||'http://127.0.0.1:8083/');
  await p.waitForFunction(()=>liveMode);await p.locator('#surfaceMode').selectOption('raw');await p.locator('#clearBtn').click();
  await p.locator('#plannerMode').selectOption(process.env.PLANNER_MODE||'flow');
  await p.locator('#plannerText').fill(c.q);
  const calls=[];p.on('request',req=>{if(req.url().endsWith('/api/opencli/run'))calls.push(req.postDataJSON().id)});
  const pending=p.waitForResponse(res=>res.url().endsWith('/api/planner/plan'),{timeout:160000});
  await p.locator('#plannerSubmit').click();
  const result=await (await pending).json();
  await p.waitForFunction(()=>!document.querySelector('#plannerSubmit').disabled);
  Object.assign(r,{status:result.status,coverage:result.coverage,reason:result.reason||result.error,model:result.model,
    flow:result.source,repairs:result.repairs,planMs:result.timings?.totalMs,calls,
    recalled:result.discovery?.hits.map(h=>h.id),disclosed:result.discovery?.contracts.map(c=>c.id),routing:result.routing});
  if(c.stop||result.status!=='approved'){
    await p.locator('#plannerForm').screenshot({path:path.join(dest,c.id+'.png')});
    assert.equal(result.status,c.stop??'approved');assert.match(result.reason,c.reason);
    assert.equal(await p.locator('#boards [data-tile]').count(),0);assert.equal(calls.length,0);return;
  }
  await settle(p);
  const board=p.locator('#boards .host').first();
  await capture(board,path.join(dest,c.id+'-first.png'));
  r.first=await snapshot(p,c);
  assert.equal(r.first.state[c.root],'ready');assert.equal(r.first.state[c.child],'ready');
  assert.ok(r.first.counts[c.root]>1);
  if(c.independent){
    assert.ok(r.first.counts[c.child]>1);
    const view=()=>p.evaluate(({root,child})=>({
      links:S.links.length,first:S.nodes.find(n=>n.id===root).selected,
      second:S.nodes.find(n=>n.id===child).selected,queries:[effective[root].query,effective[child].query]
    }),{root:c.root,child:c.child});
    const initial=await view(),before=await geom(p),count=calls.length;
    assert.equal(initial.links,0);assert.deepEqual(initial.queries,['qrcode','qrcode']);
    await p.locator('[data-focus="'+c.root+'"]').click();await p.locator('[data-detail="'+c.root+'"]').click();
    await p.locator('[data-detail-select="'+c.root+'"][data-index="1"]').click();
    await p.keyboard.press('Escape');await settle(p);
    r.afterSelection=await view();assert.equal(r.afterSelection.first,1);assert.equal(r.afterSelection.second,initial.second);
    assert.equal(calls.length,count);assert.deepEqual(await geom(p),before);
    await capture(board,path.join(dest,c.id+'.png'));return;
  }
  assert.equal(r.first.selected,r.first.bound);
  const metadata=()=>p.evaluate(()=>({
    name:effective['npm.package']?.name,license:results['npm.package']?.[0]?.license,
    face:document.querySelector('#boards [data-tile="npm.package"]')?.innerText
  }));
  if(c.fan)r.metaBefore=await metadata();
  const before=await geom(p);
  await p.locator('[data-focus="'+c.root+'"]').click();
  await p.locator('[data-detail="'+c.root+'"]').click();await p.locator('[data-detail-select="'+c.root+'"][data-index="1"]').click();
  await p.keyboard.press('Escape');await settle(p);
  if(c.cover)await p.waitForFunction(()=>document.querySelector('#boards [data-tile="bilibili.video"] img')?.naturalWidth,null,{timeout:20000});
  await capture(board,path.join(dest,c.id+'.png'));
  r.second=await snapshot(p,c);
  assert.equal(r.second.state[c.child],'ready');if(c.fare){
    assert.notDeepEqual(r.first.segment,r.second.segment);
    for(const k of ['from','to','date'])assert.equal(r.second.segment[k],r.second.childArgs[k]);
  }else assert.notEqual(r.first.selected,r.second.selected);
  assert.equal(r.second.selected,r.second.bound);assert.deepEqual(await geom(p),before);
  if(c.cover){
    assert.equal(r.coverage,'full');assert.ok(r.second.cover&&r.first.coverSrc);
    assert.notEqual(r.first.coverSrc,r.second.coverSrc);
  }
  if(c.fan){
    r.metaAfter=await metadata();
    assert.equal(r.metaBefore.name,r.first.selected);assert.equal(r.metaAfter.name,r.second.selected);
    assert.ok(r.metaAfter.license&&r.metaAfter.face.includes(r.metaAfter.license),'缺少所选包许可证');
    assert.equal(r.second.childArgs.period,'last-month');assert.ok(r.second.dates.length>=28&&r.second.chart);
  }
  if(c.trend){assert.equal(r.second.dates.length,7);assert.equal(r.second.childArgs.period,'last-week');assert.ok(r.second.chart,'卡面缺少趋势图')}
  if(c.excerpt)assert.ok(r.second.readingHeight>=25&&r.second.excerpt&&r.second.visible.includes(r.second.excerpt.slice(0,16)),'卡面缺少摘要');
  if(c.license)assert.ok(r.second.license&&r.second.visible.includes(r.second.license),'卡面缺少许可证');
  if(c.fare)assert.ok(r.second.fare&&r.second.visible.includes(String(r.second.fare))&&r.second.visible.includes('二等'),'卡面缺少二等座价格');
  if(c.id==='rail-fare'){
    const other=await p.evaluate(id=>results[id].findIndex(row=>row.train_no!==results[id][0].train_no),c.root);
    assert.ok(other>=1,'需要不同内部编号的车次来验证切换');
    await p.locator('[data-focus="'+c.root+'"]').click();await p.locator('[data-detail="'+c.root+'"]').click();
    await p.locator('[data-detail-select="'+c.root+'"][data-index="'+other+'"]').click();
    await p.keyboard.press('Escape');await settle(p);
    r.otherTrain=await snapshot(p,c);
    assert.notEqual(r.first.selected,r.otherTrain.selected);
    assert.equal(r.otherTrain.state[c.child],'ready');
    assert.equal(r.otherTrain.bound,r.otherTrain.selected);
    for(const key of ['from','to','date'])assert.equal(r.otherTrain.childArgs[key],r.otherTrain.segment[key]);
    assert.ok(r.otherTrain.fare&&r.otherTrain.visible.includes(String(r.otherTrain.fare)));
    assert.deepEqual(await geom(p),before);
    await capture(board,path.join(dest,c.id+'-other.png'));
  }
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    for(const c of chosen){
      const p=await browser.newPage({viewport:{width:1440,height:960},deviceScaleFactor:2});
      const r={id:c.id,input:c.q};const start=Date.now();
      try{await exercise(p,c,r);r.pass=true}catch(e){r.pass=false;r.error=e.message}
      finally{r.totalMs=Date.now()-start;writeFileSync(path.join(dest,c.id+'.json'),JSON.stringify(r,null,2)+'\n');await p.close()}
      if(!r.pass)process.exitCode=1;
      console.log(c.id,r.pass,r.status,r.error||'',r.totalMs);
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
