// Controlled source failures exercise the same browser fetch and DAG update path.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  for(const scenario of ['second-backup','exhausted','empty','busy','edit','late']){
   const page=await browser.newPage();
   try{
    await page.goto(process.env.COMPOSER_URL);await page.waitForFunction(()=>liveMode);
    await page.locator('#clearBtn').click();
    const ids=['hackernews.best','lobsters.hot','devto.top'],calls=[];
    let release,entered;
    const inFlight=new Promise(ok=>{entered=ok}),proceed=new Promise(ok=>{release=ok});
    await page.route('**/api/opencli/run',async r=>{
     const id=r.request().postDataJSON().id;calls.push(id);entered();
     if(scenario==='late'||scenario==='edit')await proceed;
     const pass=scenario==='second-backup'&&id===ids[2]||scenario==='exhausted'&&calls.length===4;
     const status=scenario==='busy'?429:scenario==='empty'||pass?200:502;
     await r.fulfill({status,json:status===200?{rows:pass?[{displayTitle:'record',title:'record'}]:[],fetchedAt:new Date().toISOString()}:{error:'source unavailable'}});
    });
    await page.evaluate(ids=>loadPlan({nodes:[{id:ids[0]}],links:[]},'热门讨论',{[ids[0]]:ids}),ids);
    if(scenario==='late'||scenario==='edit'){
     await inFlight;
     await page.evaluate(([scenario,id])=>{
      if(scenario==='late')loadPlan({nodes:[],links:[]});
      else S.nodes[0].args={modified:'new'};
     },[scenario,ids[0]]);
     release();
    }
    await page.waitForFunction(()=>pendingLive===0&&(!S.nodes.length||!['loading','queued'].includes(status[S.nodes[0].id])));
    const state=await page.evaluate(()=>S.nodes.map(n=>[n.id,status[n.id]]));
    if(scenario==='late')assert.deepEqual(state,[]);
    else if(scenario==='second-backup'||scenario==='exhausted'){
     assert.deepEqual(calls,ids);assert.equal(state[0][1],scenario==='exhausted'?'error':'ready');
     if(scenario==='exhausted'){
      await page.evaluate(id=>renderLiveDetail(id),ids[2]);
      await page.locator('[data-refresh-live]').click();await page.waitForFunction(()=>status['devto.top']==='ready');
      assert.equal(calls.length,4);
     }
    }else{assert.equal(state[0][0],ids[0]);assert.ok(calls.every(x=>x===ids[0]))}
    console.log(scenario,'passed');
   }finally{await page.close()}
  }
 }finally{await browser.close()}
})()
