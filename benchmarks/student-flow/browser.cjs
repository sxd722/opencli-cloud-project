const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 const report=[];
 try{
  for(const [name,mode,text] of [
   ['linked','hybrid','TVmaze 里搜 Sherlock，让我选个版本，然后跟着看那一版的剧情。'],
   ['fallback','flow','来一张科技社区热帖卡，只要一个热门讨论列表，哪个技术社区都行，来源坏了就换一个。']]){
   const page=await browser.newPage(),log={name};report.push(log);
   try{
    const attempts=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(process.env.COMPOSER_URL);
    await page.waitForFunction(()=>liveMode);
    await page.locator('#clearBtn').click();
    let fault=false;
    await page.route('**/api/opencli/run',route=>{
     const id=route.request().postDataJSON().id;attempts.push(id);
     if(name==='fallback'&&!fault){fault=true;return route.fulfill({status:502,json:{error:'Injected source timeout'}})}
     return route.continue();
    });
    await page.locator('#plannerMode').selectOption(mode);
    await page.locator('#plannerText').fill(text);
    const response=page.waitForResponse(r=>r.url().endsWith('/api/planner/plan'),{timeout:180000});
    await page.locator('#plannerSubmit').click();
    const plan=await (await response).json();
    Object.assign(log,{status:plan.status,slots:plan.slots,routing:plan.routing,timings:plan.timings,reason:plan.reason||plan.error,attempts,errors});
    assert.equal(plan.status,'approved',log.reason);
    await page.waitForFunction(()=>S.nodes.length&&S.nodes.every(n=>status[n.id]==='ready'),null,{timeout:90000});
    if(name==='linked'){
     const snapshot=()=>page.evaluate(()=>({entity:results['tvmaze.search'][S.nodes.find(n=>n.id==='tvmaze.search').selected].id,bound:effective['tvmaze.show'].id,title:results['tvmaze.show'][0].displayTitle}));
     log.first=await snapshot();
     await page.locator('#boards [data-select="tvmaze.search"][data-index="1"]').first().click();
     await page.waitForFunction(()=>status['tvmaze.show']==='ready');
     log.second=await snapshot();
     assert.notEqual(log.first.entity,log.second.entity);
     assert.equal(String(log.second.entity),String(log.second.bound));
    }else{
     assert.ok(attempts.length>=2);
     assert.equal(attempts[1],plan.slots[attempts[0]][1]);
     log.active=await page.evaluate(()=>S.nodes.map(n=>n.id));
     assert.ok(log.active.includes(attempts.at(-1)));
     assert.deepEqual(attempts,plan.slots[attempts[0]].slice(0,attempts.length));
    }
    assert.deepEqual(errors,[]);log.pass=true;
    await page.locator('#boards').screenshot({path:'benchmarks/student-flow/local/'+name+'.png'});
   }catch(e){log.error=e.message;process.exitCode=1}
   finally{await page.close();writeFileSync('benchmarks/student-flow/local/browser.json',JSON.stringify(report,null,2));console.log(JSON.stringify(log))}
  }
 }finally{await browser.close()}
})()
