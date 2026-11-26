// Browser acceptance for both renderers, reusing recorded genuine model declarations.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');
const assert=require('node:assert/strict');
const root=process.env.FUSION_REPORT_DIR||'docs/fusion-validation';
const cases={hero:'week',route:'train',reader:'paper',media:'cover',board:'dual',versus:null};
(async()=>{
  const {readFlow}=await import('./flow.mjs'),{compileGraph}=await import('./compose.mjs');
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const entries=[];
  try{
    for(const [kind,id] of Object.entries(cases)){
      if(process.argv[2]&&kind!==process.argv[2])continue;
      const page=await browser.newPage({viewport:{width:1400,height:960},deviceScaleFactor:1.5});
      const log={kind,calls:[],errors:[]};entries.push(log);mkdirSync(root+'/'+kind,{recursive:true});
      page.on('pageerror',e=>log.errors.push(e.message));
      page.on('request',req=>{if(req.url().endsWith('/api/opencli/run'))log.calls.push(req.postDataJSON().id)});
      try{
        const item=id?JSON.parse(readFileSync('docs/flow-validation/final/'+id+'.json','utf8')):{input:'对比 NVDA 和 GOOG 的当前报价',flow:'q = eastmoney.quote("NVDA,GOOG")'};
        const ids=[...item.flow.matchAll(/=\s*([\w.-]+)\(/g)].map(m=>m[1]);
        const plan=compileGraph(readFlow(item.flow,ids).graph,new Set(ids));
        await page.goto((process.env.COMPOSER_URL||'http://127.0.0.1:8083/')+(['route','board','media'].includes(kind)?'OpenCLI-Atomic-Composer.html':''));
        await page.waitForFunction(()=>liveMode);
        await page.evaluate(([plan,input])=>loadPlan(plan,input),[plan,item.input]);
        const settle=()=>page.waitForFunction(()=>S.nodes.every(n=>!['loading','queued'].includes(status[n.id])),null,{timeout:95000});
        await settle();const card=page.locator('#boards .fusion').first(),panel=page.locator('#fusionPanel');
        assert.ok((await card.getAttribute('class')).includes('fu-'+kind));
        async function shot(loc,name){
          await loc.evaluate(async el=>{el.scrollIntoView({block:'center',behavior:'instant'});await Promise.all([...el.querySelectorAll('img')].map(i=>i.decode()))});
          await loc.screenshot({path:root+'/'+kind+'/'+name+'.png'});
        }
        const states=await page.evaluate(()=>({...status}));log.states=states;
        const size=await card.boundingBox();assert.ok(size.width>300&&size.width<=481&&size.height>200);
        await page.evaluate(()=>applyTheme('light'));await shot(card,'light');
        const count=log.calls.length;
        await page.locator('[data-fu-open]').first().click();await shot(panel,'light-expanded');
        await page.evaluate(()=>applyTheme('dark'));await shot(panel,'dark-expanded');
        await page.keyboard.press('Escape');await shot(card,'dark');
        await page.locator('#surfaceMode').selectOption('raw');await shot(page.locator('#boards .host').first(),'raw');
        await page.locator('#surfaceMode').selectOption('fusion');
        assert.equal(log.calls.length,count,'view switch issued a CLI request');
        await page.locator('[data-fu-open]').first().click();
        const next=panel.locator('[data-select][data-index="1"]').first();
        if(await next.count()&&kind!=='versus'){
          await next.click();await settle();
          log.selected=await page.evaluate(()=>S.nodes.map(n=>[n.id,n.selected,effective[n.id]]));assert.ok(log.selected.some(n=>n[1]===1));
          if(kind==='board')assert.equal(log.calls.length,count);
        }
        if(['media','reader'].includes(kind)){await page.setViewportSize({width:390,height:844});await shot(panel,'mobile');assert.ok((await panel.boundingBox()).width<=390)}
        assert.deepEqual(log.errors,[]);assert.ok(Object.values(states).every(s=>s==='ready'),JSON.stringify(states));
        log.pass=true;
      }catch(e){log.error=e.message;process.exitCode=1}
      finally{writeFileSync(root+'/'+kind+'/result.json',JSON.stringify(log,null,2)+'\n');console.log(kind,log.pass||log.error);await page.close()}
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
