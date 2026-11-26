const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const {mkdirSync,writeFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const directory='docs/public-catalog-validation';
const cases=[
  {name:'drama',text:'在 TVmaze 搜 Sherlock，我想翻不同版本，每点一部就读那部剧的剧情简介。',root:'tvmaze.search',child:'tvmaze.show'},
  {name:'nuget',text:'我在做 .NET 项目。在 NuGet 找 JSON 相关包，选中不同候选时看它的版本和许可证。',root:'nuget.search',child:'nuget.package'},
  {name:'podcasts',text:'从苹果播客里找 design，点选不同的节目时把它的单集列出来。',root:'apple-podcasts.search',child:'apple-podcasts.episodes'}
];
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  mkdirSync(directory,{recursive:true});
  const logs=[];
  try{
    for(const c of cases){
      const page=await browser.newPage({viewport:{width:1440,height:960}});
      const log={...c},errors=[];logs.push(log);page.on('pageerror',e=>errors.push(e.message));
      try{
        await page.goto(process.env.COMPOSER_URL||'http://127.0.0.1:8083/');
        await page.waitForFunction(()=>liveMode);
        await page.locator('#clearBtn').click();
        assert.equal(await page.locator('#plannerMode').inputValue(),'flow');
        await page.locator('#plannerText').fill(c.text);
        const pending=page.waitForResponse(r=>r.url().endsWith('/api/planner/plan'),{timeout:150000});
        await page.locator('#plannerSubmit').click();
        const result=await (await pending).json();
        Object.assign(log,{model:result.model,status:result.status,reason:result.reason||result.error,flow:result.source,
          candidates:result.discovery?.hits.map(x=>x.id),selected:result.discovery?.contracts.map(x=>x.id),timings:result.timings});
        assert.equal(log.status,'approved',log.reason);
        assert(result.discovery.hits.length<=24&&result.discovery.contracts.length<=4);
        const settle=()=>page.waitForFunction(()=>S.nodes.length&&S.nodes.every(n=>!['loading','queued'].includes(status[n.id])),null,{timeout:90000});
        await settle();
        const snap=()=>page.evaluate(({root,child})=>{
          const edge=S.links.find(e=>e.from===root&&e.to===child),i=S.nodes.find(n=>n.id===root)?.selected;
          return {states:{...status},edge,i,entity:results[root]?.[i]?.[edge?.field],bound:effective[child]?.[edge?.param],
            detail:results[child]?.[0]?.displayTitle,count:results[child]?.length};
        },c);
        log.first=await snap();
        assert.equal(log.first.states[c.child],'ready');
        await page.locator('#boards [data-select="'+c.root+'"][data-index="1"]').first().click({timeout:4000});
        await settle();log.next=await snap();
        assert.equal(log.next.i,1);assert.equal(log.next.states[c.child],'ready');
        assert.notEqual(log.first.entity,log.next.entity);
        assert.equal(String(log.next.entity),log.next.bound);
        assert.ok(log.next.count>0&&log.next.detail);
        await page.locator('#boards .fu-frame').first().screenshot({path:directory+'/'+c.name+'.png'});
        assert.deepEqual(errors,[]);log.pass=true;
      }catch(e){log.error=e.message;process.exitCode=1}
      finally{await page.close();console.log(c.name,log.pass||log.error);writeFileSync(directory+'/flows.json',JSON.stringify(logs,null,2)+'\n')}
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
