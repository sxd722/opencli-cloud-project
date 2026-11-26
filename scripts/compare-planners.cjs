// Paired real-browser benchmark. Expected graphs are test oracles, never planner inputs.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const {writeFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const reverseOrder=process.env.PLANNER_ORDER==='reverse';

const queries=[
  {id:'npm-fanout',group:'novel',text:'到 npm 按 markdown 搜候选。点中一个包，我要同时核对它的最新版本、许可证和过去一周逐日的下载次数。',root:'npm.search',
    inputs:{'npm.search':{query:'markdown'},'npm.downloads':{period:'last-week'}},links:[['npm.search','name','npm.package','name'],['npm.search','name','npm.downloads','name']]},
  {id:'rust',group:'novel',text:'我要给 Rust 项目挑个 CSV 库。去 crates.io 用 csv 找一批，切换候选后看对应 crate 的许可证和文档地址。',root:'crates.search',
    inputs:{'crates.search':{query:'csv'}},links:[['crates.search','name','crates.crate','name']]},
  {id:'dual-registry',group:'novel',text:'npm 和 crates.io 都按 yaml 检索，各列一组候选。选 npm 包时看它近一个月每天的下载量，Rust 那列只用来横向比较。',root:'npm.search',
    inputs:{'npm.search':{query:'yaml'},'crates.search':{query:'yaml'},'npm.downloads':{period:'last-month'}},links:[['npm.search','name','npm.downloads','name']]},
  {id:'encyclopedia',group:'covered',text:'在英语维基百科用 aurora 这个词列出条目，换选时把卡片里的简介换成对应词条的。',root:'wikipedia.search',
    inputs:{'wikipedia.search':{query:'aurora',lang:'en'},'wikipedia.summary':{lang:'en'}},links:[['wikipedia.search','title','wikipedia.summary','title']]},
  {id:'research',group:'covered',text:'我在跟进 arXiv 的 cs.RO 分区。把新上架的文章列出来，我翻到哪一条就显示那篇的摘要。',root:'arxiv.recent',
    inputs:{'arxiv.recent':{category:'cs.RO'}},links:[['arxiv.recent','id','arxiv.paper','id']]},
  {id:'publish',group:'negative',text:'替我把本地 npm 包发到公共 registry 并标记为 latest。'}
];
const states=page=>page.evaluate(()=>({states:{...status},counts:Object.fromEntries(Object.entries(results).map(([k,v])=>[k,v.length]))}));
const settle=page=>page.waitForFunction(()=>!Object.values(status).includes('loading'),null,{timeout:100000});
const layout=page=>page.locator('#boards .tile').evaluateAll(xs=>xs.map(x=>[x.dataset.tile,x.style.gridColumn,x.style.gridRow]));
async function selectSecond(page,id){
  await page.locator('[data-focus="'+id+'"]').click();
  await page.locator('[data-detail="'+id+'"]').click();
  await page.locator('[data-detail-select="'+id+'"][data-index="1"]').click();
  await page.keyboard.press('Escape');
  await settle(page);
}
async function verifyExecution(page,q,r){
  const graph=await page.evaluate(()=>({ids:S.nodes.map(n=>n.id),links:S.links.map(e=>[e.from,e.field,e.to,e.param]),args:structuredClone(effective)}));
  const wanted=[...new Set([...Object.keys(q.inputs),...q.links.flatMap(e=>[e[0],e[2]])])];
  assert.deepEqual(graph.ids.sort(),wanted.sort());
  assert.deepEqual(graph.links.map(e=>JSON.stringify(e)).sort(),q.links.map(e=>JSON.stringify(e)).sort());
  for(const [id,values] of Object.entries(q.inputs))for(const [k,v] of Object.entries(values))assert.equal(graph.args[id][k].toLowerCase(),v.toLowerCase());
  r.planningOK=true;
  await settle(page);
  const initial=await states(page);r.initial=initial;
  assert.ok(initial.counts[q.root]>=2,'上游候选不足');
  assert.ok(Object.values(initial.states).every(s=>s==='ready'),'初始取数未全部就绪');
  const before=await layout(page);
  await selectSecond(page,q.root);
  assert.deepEqual(await layout(page),before);
  r.after=await states(page);
  assert.ok(Object.values(r.after.states).every(s=>s==='ready'),'改选后数据未全部就绪');
  r.bindings=await page.evaluate(()=>S.links.map(e=>({target:e.to,param:e.param,value:effective[e.to][e.param],selected:results[e.from][S.nodes.find(n=>n.id===e.from).selected][e.field]})));
  for(const edge of r.bindings){assert.ok(edge.selected);assert.equal(edge.value,String(edge.selected))}
  r.content=await page.evaluate(()=>{
    const d=results['npm.downloads'],pkg=results['npm.package']?.[0],crate=results['crates.crate']?.[0];
    return {days:d?.length,consistentDays:d?.every(x=>x.package===effective['npm.downloads'].name&&Number.isFinite(x.downloads))&&new Set(d.map(x=>x.day)).size===d.length,
      packageName:pkg?.name,version:pkg?.latestVersion,packageLicense:pkg?.license,crateName:crate?.name,crateLicense:crate?.license,
      documentation:crate?.documentation,abstractLength:results['arxiv.paper']?.[0]?.abstract?.length,extractLength:results['wikipedia.summary']?.[0]?.extract?.length};
  });
  const c=r.content;
  if(q.id==='npm-fanout'){assert.equal(c.days,7);assert.ok(c.consistentDays&&c.version&&c.packageLicense);assert.equal(c.packageName,r.bindings[0].selected)}
  if(q.id==='rust'){assert.ok(c.crateLicense&&c.documentation&&c.documentation!=='-','选中结果无许可证或文档地址');assert.equal(c.crateName,r.bindings[0].selected)}
  if(q.id==='dual-registry'){
    assert.ok(c.consistentDays&&c.days>=28&&c.days<=31);
    const calls=r.calls.length;await selectSecond(page,'crates.search');
    assert.equal(r.calls.length,calls,'切换独立 Rust 列时意外发出了下游请求');
  }
  if(q.id==='encyclopedia')assert.ok(c.extractLength>0);
  if(q.id==='research')assert.ok(c.abstractLength>0);
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const report={date:new Date().toISOString(),reverseOrder,cases:[],errors:[]};
  try{
    for(const [i,q] of queries.entries()){
      for(const mode of (i+Number(reverseOrder))%2?['compose','template']:['template','compose']){
        const page=await browser.newPage({viewport:{width:1500,height:1000}});
        page.on('pageerror',e=>report.errors.push(e.message));
        const r={id:q.id,group:q.group,mode,text:q.text,planningOK:false,passed:false,calls:[]};
        try{
          await page.goto(process.env.COMPOSER_URL||'http://127.0.0.1:8081');
          await page.waitForFunction(()=>liveMode);
          await settle(page);
          const initial=await page.locator('#modelCode').textContent();
          await page.locator('#plannerMode').selectOption(mode);
          await page.locator('#plannerText').fill(q.text);
          page.on('request',req=>{if(req.url().endsWith('/api/opencli/run'))r.calls.push(req.postDataJSON())});
          const pending=page.waitForResponse(resp=>resp.url().endsWith('/api/planner/plan'),{timeout:200000});
          r.start=performance.now();
          await page.locator('#plannerSubmit').click();
          const response=await pending,data=await response.json();
          await page.waitForFunction(()=>!document.querySelector('#plannerSubmit').disabled);
          Object.assign(r,{status:data.status,reason:data.reason,timings:data.timings,model:data.model,plan:data.plan,recipe:data.recipe,
            recall:data.discovery?.hits.map(h=>h.id),queries:data.discovery?.queries,described:data.discovery?.contracts?.map(c=>c.id)});
          assert.ok(response.ok(),data.error);
          if(data.status!=='approved'){
            assert.equal(await page.locator('#modelCode').textContent(),initial);assert.equal(r.calls.length,0);
            if(q.group==='negative'){assert.equal(data.status,'unsupported');r.planningOK=true;r.passed=true}
          }else{
            assert.notEqual(q.group,'negative','发布请求获批');await verifyExecution(page,q,r);r.passed=true;
          }
          r.elapsedMs=Math.round(performance.now()-r.start);
          if(r.passed&&q.id==='npm-fanout'&&mode==='compose'){
            await page.evaluate(()=>window.scrollTo(0,0));
            await page.screenshot({path:'docs/screenshots/compose-npm.png'});
          }
        }catch(e){r.error=e.message.slice(0,400)}
        r.elapsedMs??=r.start?Math.round(performance.now()-r.start):null;delete r.start;
        report.cases.push(r);console.log(q.id,mode,r.status,r.passed,r.elapsedMs,r.error||'');
        writeFileSync(process.env.PLANNER_REPORT||'docs/composition-comparison.json',JSON.stringify(report,null,2)+'\n');
        await page.close();
      }
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
