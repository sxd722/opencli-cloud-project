// Live integration benchmark. The gateway and source requests use the local server.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs');
const {performance}=require('node:perf_hooks');
const cases=[
  ['watch','盘前把 MSFT 和 NVDA 并排列给我，换一只的时候把曲线和这家公司的报道也一起换掉。',{symbols:'MSFT,NVDA'}],
  ['papers','最近 cs.CV 版块上新了哪些文章？点标题我就想读它的 abstract。',{category:'cs.CV'}],
  ['train','2026 年 12 月 2 日杭州东出发到上海虹桥，中间都停哪儿？先列可选班次。',{from:'杭州东',to:'上海虹桥',date:'2026-12-02'}],
  ['film','同名作品太多，用 IMDb 搜 Interstellar，等我挑中一部再给评分。',{query:'Interstellar'}],
  ['repos','Go 圈最近火起来的开源库有哪些，它们在 HN 被怎么评价？',{language:'Go'}],
  ['wiki','想用英文版维基搞懂 plate tectonics，先给词条候选，点选后读简介。',{query:'plate tectonics',lang:'en'}],
  ['clarify','我想坐高铁去南京，顺便看看沿途停靠。'],
  ['unsupported','替我买一张明天北京南到天津的高铁票，用银行卡付款。']
];
const sourceIds={watch:'eastmoney.quote',papers:'arxiv.recent',train:'12306.trains',film:'imdb.search',repos:'github-trending.repos',wiki:'wikipedia.search'};
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const p=await b.newPage({viewport:{width:1500,height:1000}});
  const report={date:new Date().toISOString(),cases:[],pageErrors:[]};
  p.on('pageerror',e=>report.pageErrors.push(e.message));
  const settle=()=>p.waitForFunction(()=>!Object.values(status).includes('loading'),null,{timeout:105000});
  const states=()=>p.evaluate(()=>({status:{...status},counts:Object.fromEntries(Object.entries(results).map(([k,v])=>[k,v.length])),errors:Object.fromEntries([...liveEntries].filter(([,v])=>v.error).map(([k,v])=>[k,v.error.slice(0,160)]))}));
  try{
    await p.goto(process.env.COMPOSER_URL||'http://127.0.0.1:8081');
    await p.waitForFunction(()=>liveMode);
    await settle();
    for(const [expected,text,args] of cases){
      if(process.env.PLANNER_CASE&&expected!==process.env.PLANNER_CASE)continue;
      const r={expected,text,planningOK:false,passed:false};
      report.cases.push(r);
      let runs=0;
      const count=req=>{if(req.url().endsWith('/api/opencli/run'))runs++};
      p.on('request',count);
      const before=await p.locator('#modelCode').textContent();
      const t=performance.now();
      try{
        await p.locator('#plannerText').fill(text);
        const pending=p.waitForResponse(res=>res.url().endsWith('/api/planner/plan'),{timeout:110000});
        await p.locator('#plannerSubmit').click();
        const resp=await pending, data=await resp.json();
        await p.waitForFunction(()=>!document.querySelector('#plannerSubmit').disabled);
        Object.assign(r,{status:data.status,model:data.model,recipe:data.recipe,args:data.args,reason:data.reason,timings:data.timings,hits:data.discovery?.hits.map(x=>x.id),candidates:data.discovery?.candidates});
        assert.ok(resp.ok(),data.error);
        if(!args){
          assert.equal(data.status,expected);assert.equal(await p.locator('#modelCode').textContent(),before);
          assert.equal(runs,0);r.planningOK=true;
        }else{
          assert.equal(data.status,'approved');assert.equal(data.recipe,expected);
          for(const [k,v] of Object.entries(args))assert.equal(data.args[k].toLowerCase(),v.toLowerCase());
          r.planningOK=true;
          const id=sourceIds[expected];
          await settle();r.initial=await states();
          assert.ok(r.initial.counts[id]>=2,'少于两个可选结果');
          if(expected==='film')assert.equal(r.initial.status['imdb.title'],'blocked');
          const geometry=()=>p.locator('#boards .tile').evaluateAll(xs=>xs.map(x=>[x.dataset.tile,x.style.gridColumn,x.style.gridRow]));
          const layout=await geometry();
          await p.locator('[data-focus="'+id+'"]').click();
          await p.locator('[data-detail="'+id+'"]').click();
          const index=expected==='film'?await p.evaluate(()=>results['imdb.search'].findIndex(r=>r.title==='Interstellar'&&String(r.year)==='2014')):1;
          assert.ok(index>=0,'未找到目标候选');
          await p.locator('[data-detail-select="'+id+'"][data-index="'+index+'"]').click();
          await p.keyboard.press('Escape');
          await settle();r.after=await states();assert.deepEqual(await geometry(),layout);
          const details=await p.evaluate(id=>{
            const row=results[id][S.nodes.find(n=>n.id===id).selected];
            return {bindings:S.links.map(e=>({from:e.field,to:e.to,param:e.param,source:row[e.field],arg:effective[e.to][e.param]})),
              station:id==='12306.trains'?[row.from,row.to]:undefined,
              rating:id==='imdb.search'?results['imdb.title'][0]?.rating:undefined,
              abstract:id==='arxiv.recent'?results['arxiv.paper'][0]?.abstract?.length:undefined,
              wiki:id==='wikipedia.search'?results['wikipedia.summary'][0]?.extract?.length:undefined};
          },id);
          r.bindings=details.bindings;
          assert.ok(r.bindings.length);
          for(const e of r.bindings){assert.ok(e.source);assert.equal(e.arg,String(e.source))}
          r.linked=true;
          if(expected==='train')assert.deepEqual(details.station,[args.from,args.to]);
          assert.ok(Object.values(r.after.status).every(x=>x==='ready'),'有数据源未返回内容');
          if(expected==='papers')assert.ok(details.abstract>0,'论文摘要为空');
          if(expected==='wiki')assert.ok(details.wiki>0,'百科摘要为空');
          if(expected==='film')assert.ok(Number(details.rating)>0,'所选影片缺少评分');
          r.content={rating:details.rating,abstractLength:details.abstract,wikiLength:details.wiki};
        }
        if(process.env.PLANNER_SCREENSHOT&&expected==='wiki')await p.screenshot({path:process.env.PLANNER_SCREENSHOT});
        r.passed=true;
      }catch(e){r.error=e.message.slice(0,350)}
      r.endToEndMs=Math.round(performance.now()-t);r.cliRequests=runs;
      p.off('request',count);
      console.log(JSON.stringify({case:expected,pass:r.passed,ms:r.endToEndMs,error:r.error}));
      writeFileSync(process.env.PLANNER_REPORT||'docs/planner-benchmark.json',JSON.stringify(report,null,2)+'\n');
    }
    if(report.cases.some(x=>!x.passed)||report.pageErrors.length)process.exitCode=1;
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
