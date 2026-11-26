const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  const context=await browser.newContext({viewport:{width:1440,height:960}});
  const page=await context.newPage();
  let calls=0,images=0;
  page.on('request',r=>{if(r.url().endsWith('/api/opencli/run'))calls++;if(r.resourceType()==='image')images++});
  const report={};
  try{
    await page.goto(process.env.COMPOSER_URL||'http://127.0.0.1:8083/');
    await page.waitForFunction(()=>liveMode);
    const request=async(refresh,target=page)=>target.evaluate(async refresh=>{
      const start=performance.now();
      const res=await fetch('/api/opencli/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:'npm.package',args:{name:'typescript'},refresh})});
      const data=await res.json();if(!res.ok)throw Error(data.error);
      return {ms:Math.round(performance.now()-start),cache:data.cache,at:data.fetchedAt};
    },refresh);
    report.cold=await request(true);
    const secondTab=await page.context().newPage();
    await secondTab.goto(new URL('/healthz',page.url()).href);
    report.shared=await request(false,secondTab);await secondTab.close();
    assert.equal(report.cold.cache,'miss');assert.equal(report.shared.cache,'hit');assert.equal(report.shared.at,report.cold.at);
    const start=Date.now();
    await page.evaluate(()=>{
      const root=n('bilibili.search');root.args.keyword='神秘园';
      loadPlan({nodes:[root,n('bilibili.video')],links:[l(root.id,'id','bilibili.video','id')],group:'all'});
    });
    const ready=async()=>{await page.waitForFunction(()=>status['bilibili.video']==='ready'&&document.querySelector('#boards img.fu-cover')?.complete&&document.querySelector('#boards img.fu-cover')?.naturalWidth>0,null,{timeout:95000});await page.locator('#boards img.fu-cover').evaluate(img=>img.decode())};
    await ready();report.initialMediaMs=Date.now()-start;
    await page.evaluate(()=>{window.firstCover=document.querySelector('#boards img.fu-cover')});
    async function select(i){
      const stamp=Date.now(),prev=calls,prevImages=images;
      await page.locator('#boards button[data-select="bilibili.search"][data-index="'+i+'"]').first().click();
      await ready();
      return {ms:Date.now()-stamp,cliRequests:calls-prev,imageRequests:images-prevImages};
    }
    report.firstSwitch=await select(1);report.returnSwitch=await select(0);
    assert.equal(report.returnSwitch.cliRequests,0);assert.equal(report.returnSwitch.imageRequests,0);
    assert.ok(await page.evaluate(()=>firstCover===document.querySelector('#boards img.fu-cover')));
    report.revisits=[];
    for(const i of [1,0,1,0,1,0])report.revisits.push(await select(i));
    assert.ok(report.revisits.every(v=>!v.cliRequests&&!v.imageRequests));
    await page.setViewportSize({width:390,height:844});
    const bounds=await page.locator('.fu-frame').first().boundingBox();
    assert.ok(bounds.width<=390&&bounds.x>=0&&bounds.x+bounds.width<=391);
    await page.locator('.fu-frame').first().screenshot({path:'docs/component-validation/mobile-card.png'});
    // A repeatable local clip exercises the same player path as an adapter-provided media URL.
    const clip=Buffer.from(await page.evaluate(()=>DEMO_VIDEO.split(',')[1]),'base64');
    let clipRequests=0;
    await page.route('**/cache-proof.webm',route=>{
      clipRequests++;return route.fulfill({contentType:'video/webm',body:clip});
    });
    await page.evaluate(()=>{
      results['bilibili.video'][0].video_url=location.origin+'/cache-proof.webm';
      renderBoards();
    });
    const open=page.locator('#boards [data-fu-open]').first();
    await open.click();
    const player=page.locator('#fusionPanel video');
    await player.evaluate(async el=>{
      el.preload='auto';
      if(el.readyState<2){el.load();await new Promise((resolve,reject)=>{el.onloadeddata=resolve;el.onerror=reject})}
      el.muted=true;await el.play();
      await new Promise((resolve,reject)=>{
        const limit=performance.now()+5000;
        function tick(){
          if(el.currentTime>.04){el.pause();resolve()}
          else if(performance.now()>limit)reject(Error('clip did not advance'));
          else requestAnimationFrame(tick);
        }
        tick();
      });
      window.testPlayer=el;
    });
    const position=await player.evaluate(el=>el.currentTime),beforeRequests=clipRequests;
    await page.keyboard.press('Escape');await open.click();
    report.player=await player.evaluate(el=>({same:el===window.testPlayer,restored:el.currentTime,buffered:el.buffered.length}));
    Object.assign(report.player,{position,revisitRequests:clipRequests-beforeRequests});
    assert.ok(report.player.same&&report.player.buffered>0&&report.player.position>0);assert.equal(report.player.position,report.player.restored);
    assert.equal(report.player.revisitRequests,0);
    const catalog=await page.evaluate(()=>{
      const semantic=document.querySelectorAll('#catalog [data-cmd]').length;
      const select=document.querySelector('#catalogGroup');select.value='domain';select.dispatchEvent(new Event('change'));
      return [semantic,document.querySelectorAll('#catalog [data-cmd]').length];
    });
    const total=await page.evaluate(()=>AtomicProtocol.manifest().length);
    assert.deepEqual(catalog,[total,total]);
    report.pass=true;
  }finally{writeFileSync('docs/component-validation/cache.json',JSON.stringify(report,null,2)+'\n');await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
