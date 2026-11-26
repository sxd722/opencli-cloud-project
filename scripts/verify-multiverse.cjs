// Pass the supplied self-contained Gemini HTML as argv[2] to capture its matrix.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const themes=['alabaster','vaporwave','persona','aurora','persian'];
const scenes=['crossover','travel','versus','research','market','media'];
const kinds=['hero','route','versus','reader','board','media'];
const ids=['week','train',null,'paper','dual','cover'];
const root='docs/multiverse-validation';
(async()=>{
  const reference=!!process.argv[2],url=process.env.COMPOSER_URL||'http://127.0.0.1:8083/';
  const name=reference?'reference':url.endsWith('.html')?'standalone':'host';
  const out=path.join(root,name),observed=[];fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const page=await browser.newPage({viewport:{width:1600,height:1050},deviceScaleFactor:1});
  const failures=[];page.on('pageerror',e=>failures.push(e.message));
  try{
    if(reference){
      const html=fs.readFileSync(process.argv[2],'utf8');
      await page.route('https://reference.invalid/',r=>r.fulfill({contentType:'text/html',body:html}));
      await page.goto('https://reference.invalid/',{waitUntil:'domcontentloaded'});
    }else await page.goto(url);
    const {readFlow}=await import('./flow.mjs'),{compileGraph}=await import('./compose.mjs');
    for(const [j,kind] of kinds.entries()){
      if(process.env.COMPOSER_SCENE&&process.env.COMPOSER_SCENE!==kind)continue;
      if(reference)await page.locator('[data-preset="'+scenes[j]+'"]').first().click();
      else{
        await page.waitForFunction(()=>liveMode);
        const item=ids[j]?JSON.parse(fs.readFileSync('docs/flow-validation/final/'+ids[j]+'.json')):{flow:'q = eastmoney.quote("NVDA,GOOG")',input:'对比 NVDA、GOOG'};
        const cmds=[...item.flow.matchAll(/=\s*([\w.-]+)\(/g)].map(m=>m[1]);
        const plan=compileGraph(readFlow(item.flow,cmds).graph,new Set(cmds));
        await page.evaluate(([p,input])=>{applyTheme('light');loadPlan(p,input)},[plan,item.input]);
        await page.waitForFunction(()=>Object.values(status).every(s=>!['loading','queued'].includes(s)),null,{timeout:95000});
        const states=await page.evaluate(()=>({...status}));
        console.log(kind,states);
        observed.push({kind,states});
      }
      let calls=0;const count=r=>{if(r.url().endsWith('/api/opencli/run'))calls++};page.on('request',count);
      for(const [i,theme] of themes.entries()){
        const card=page.locator(reference?'#boardsContainer article':'#boards .fu-frame').first();
        if(reference)await page.locator('[data-persona="'+theme+'"]').first().click();else await page.locator('#personaMode').selectOption(theme);
        await card.scrollIntoViewIfNeeded();
        if(reference)await page.evaluate(()=>{
          document.querySelector('#fxTransitionCanvas')?.style.setProperty('visibility','hidden');
          renderActivePersonaCanvases(1200);
        });
        await page.waitForTimeout(reference?500:180);
        if(!reference){await page.waitForFunction(()=>!document.querySelector('.mv-transition'));assert.equal(await page.evaluate(()=>fusionPage(0).m.kind),kind);await card.locator('img').evaluateAll(async imgs=>{await Promise.all(imgs.map(img=>img.decode().catch(()=>{})))})}
        await card.screenshot({path:path.join(out,'0'+i+'-S'+(j+1)+'.png'),timeout:20000,animations:'disabled'});
      }
      if(!reference){
        const board=page.locator('#boards .fu-frame').first();
        await page.evaluate(()=>applyTheme('dark'));
        await page.locator('[data-fu-open="0"]').click();
        await page.locator('#fusionPanel .mv-surface[data-persona="persian"]').waitFor();
        if(kind==='reader'){
          await page.setViewportSize({width:390,height:844});
          await page.locator('#fusionPanel').screenshot({path:path.join(out,'mobile-dark-reader.png'),animations:'disabled'});
          const fits=await page.locator('#fusionPanel').evaluate(el=>el.clientWidth+1>=el.scrollWidth&&el.getBoundingClientRect().right<=innerWidth);
          assert(fits,'expanded reader overflows phone viewport');
          await page.setViewportSize({width:1600,height:1050});
        }
        await page.locator('#fusionPanel [data-fu-close]').click();
        await page.waitForFunction(()=>!document.querySelector('#fusionPanel .fu-slot').childElementCount);
        if(kind==='media'){
          const sheet=board.locator('[data-sheet-tab]').first();
          await sheet.click();assert.equal(await sheet.getAttribute('aria-pressed'),'true');
        }
        await board.locator('[data-mv-detail]').first().focus();
        await page.keyboard.press('Enter');
        await page.locator('#dialogRoot .dialog').waitFor();
        await page.locator('#dialogRoot [data-close]').first().click();
        page.off('request',count);assert.equal(calls,0);
        Object.assign(observed.at(-1),{styleAndInspectionRuns:calls});
        if(kind==='media'){
          await board.locator('[data-select="bilibili.search"][data-index="1"]').click();
          await page.waitForFunction(()=>status['bilibili.video']==='ready'&&results['bilibili.video'][0].id===results['bilibili.search'][1].id,null,{timeout:95000});
          await page.waitForFunction(()=>{const img=document.querySelector('#boards .mv-poster');return img?.naturalWidth>0&&img.src===liveArtwork('bilibili.video',results['bilibili.video'][0])});
          observed.at(-1).linkedPoster=true;
        }
      }
    }
    if(reference){
      // Keep only the generated utility sheet; fonts and app-level resets are not imported.
      const sheet=await page.evaluate(()=>[...document.querySelectorAll('style')].map(el=>el.textContent).find(t=>t.includes('--tw-')&&t.includes('.grid-cols-12')));
      if(sheet)fs.writeFileSync(require('node:os').tmpdir()+'/composer-gemini-utilities.css',sheet);
    }
    if(reference)fs.writeFileSync(path.join(root,'reference-errors.json'),JSON.stringify(failures,null,2));else {
      fs.writeFileSync(path.join(root,name+(process.env.COMPOSER_SCENE?'-'+process.env.COMPOSER_SCENE:'')+'-checks.json'),JSON.stringify({scenes:observed,browserErrors:failures},null,2)+'\n');
      assert.deepEqual(failures,[]);
      assert(observed.every(scene=>Object.values(scene.states).every(state=>state==='ready')));
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
