const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const {writeFileSync,mkdirSync}=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
  const dir='docs/fusion-validation';
  mkdirSync(dir,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const p=await browser.newPage({viewport:{width:1400,height:900}});
  const report={};
  try{
    await p.goto(process.env.COMPOSER_URL||'http://127.0.0.1:8083/');
    await p.waitForFunction(()=>liveMode);
    await p.locator('#plannerMode').selectOption('flow');
    await p.locator('#plannerText').fill('看一下英伟达 NVDA 的最新报价和历史收盘走势，图要跟随标的。');
    const planned=p.waitForResponse(r=>r.url().endsWith('/api/planner/plan'),{timeout:120000});
    await p.locator('#plannerSubmit').click();
    const plan=await(await planned).json();
    report.model=plan.model;report.flow=plan.source;report.status=plan.status;
    assert.equal(plan.status,'approved');
    await p.waitForFunction(()=>S.nodes.some(n=>n.id==='eastmoney.kline')&&Object.values(status).every(s=>!['loading','queued'].includes(s)),null,{timeout:95000});
    report.market=await p.evaluate(()=>({...status}));
    await p.evaluate(()=>applyTheme('light'));
    await p.locator('[data-fu-open]').first().click();
    await p.locator('#fusionPanel').screenshot({path:dir+'/live-market.png'});
    await p.keyboard.press('Escape');
    report.focusRestored=await p.locator('[data-fu-open]').first().evaluate(el=>el===document.activeElement);
    assert.ok(report.focusRestored);
    const modes=p.locator('[data-fu-mode]').first();
    await modes.selectOption('board');await p.locator('#boards .fu-board').waitFor();await modes.selectOption('');
    // Exercise export/import using the same UI a user uses.
    const download=p.waitForEvent('download');await p.locator('#exportBtn').click();
    const file=await(await download).path(),before=await p.evaluate(()=>expandedDeclaration());
    await p.locator('#clearBtn').click();await p.locator('#importFile').setInputFiles(file);
    await p.waitForFunction(()=>S.nodes.length>0);assert.deepEqual(await p.evaluate(()=>expandedDeclaration()),before);
    report.imported=true;
    // Inject one source failure, then a deterministic successful retry through the live UI.
    let attempts=0;
    await p.route('**/api/opencli/run',route=>{
      if(route.request().postDataJSON().id!=='npm.search')return route.continue();
      attempts++;
      return route.fulfill({status:attempts===1?503:200,contentType:'application/json',
        body:JSON.stringify(attempts===1?{error:'fixture: unavailable'}:{rows:[{name:'retry-ok',version:'1.0'}],fetchedAt:Date.now()})});
    });
    await p.evaluate(()=>loadPlan({nodes:[n('npm.search')],links:[],group:'all'}));
    await p.waitForFunction(()=>status['npm.search']==='error');
    await p.locator('#boards [data-detail="npm.search"]').first().click();
    await p.locator('[data-refresh-live="npm.search"]').click();
    await p.waitForFunction(()=>status['npm.search']==='ready');
    assert.equal(attempts,2);await p.locator('#dialogRoot [data-close]').first().click();
    assert.ok((await p.locator('#boards .fusion').innerText()).includes('retry-ok'));report.retry=true;
    // Offline fixtures isolate geometry and test missing/mismatched data reproducibly.
    await p.locator('#dataMode').click();
    const checked=await p.evaluate(()=>{
      const ids=['eastmoney.quote','eastmoney.kline','eastmoney.index-board','google.news','bbc.topic','bbc.news','arxiv.recent','arxiv.paper'];
      loadPlan({nodes:ids.map(id=>n(id,'2x2')),links:[l('arxiv.recent','id','arxiv.paper','id')],group:'all'});
      const pages=computeLayout()[0],seen=pages.flatMap(p=>fusionModel(p).nodes.map(n=>n.id));
      return {pages:pages.length,count:seen.length,unique:new Set(seen).size};
    });
    assert.ok(checked.pages>1&&checked.count===8&&checked.unique===8);report.pagination=checked;
    await p.locator('[data-page][data-step="1"]').first().click();await p.locator('[data-fu-open]').first().click();
    assert.ok(await p.locator('#fusionPanel footer [data-detail]').count()>0);await p.keyboard.press('Escape');
    const pair=await p.evaluate(()=>{
      const q=n('eastmoney.quote');q.args.symbols='AA,BB';
      loadPlan({nodes:[q],links:[],group:'all'});
      results[q.id]=[{symbol:'AA',currency:'USD',price:14,date:'2026-11-26'},{symbol:'BB',currency:'JPY',price:11,date:'2026-11-26'}];
      renderBoards();const read=()=>document.querySelector('#boards .fusion').innerText;
      const mixed=read();results[q.id][1].currency='USD';renderBoards();const same=read();
      results[q.id].pop();renderBoards();return {mixed,same,missing:read()};
    });
    assert.ok(!pair.mixed.includes('价差')&&pair.same.includes('3.00')&&pair.missing.includes('—'));report.pair=true;
    const fail=await p.evaluate(()=>{
      loadPlan({nodes:[n('npm.search'),n('crates.search')],links:[],group:'all'});
      status['npm.search']='error';status['crates.search']='ready';results['crates.search']=[{name:'working list'}];renderBoards();
      return document.querySelector('#boards .fusion').innerText;
    });assert.ok(fail.includes('读取失败')&&fail.includes('working list'));report.isolation=true;
    const media=await p.evaluate(()=>{
      loadPlan({nodes:[n('bilibili.video')],links:[],group:'all'});
      results['bilibili.video']=[{title:'仅有真实标题'}];status['bilibili.video']='ready';renderBoards();
      const card=document.querySelector('.fu-frame .fu-media');
      return {images:card.querySelectorAll('img').length,text:card.innerText};
    });
    assert.ok(media.images===0&&media.text.includes('仅有真实标题'));report.missingImage=true;
    report.ok=true;
  }finally{
    writeFileSync(dir+'/boundaries.json',JSON.stringify(report,null,2)+'\n');
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1});
