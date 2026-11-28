const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const assert=require('node:assert/strict');
const {mkdirSync,writeFileSync}=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  const errors=[],reads=[];page.on('pageerror',e=>{errors.push(e.message);console.error('page',e.message)});
  await page.goto(process.env.COMPOSER_URL||'http://127.0.0.1:8086/');
  await page.waitForFunction(()=>liveMode);
  await page.locator('#clearBtn').click();
  page.on('request',r=>{if(r.url().endsWith('/api/opencli/run'))reads.push(r.postDataJSON())});
  await page.locator('#plannerMode').selectOption('hybrid');
  const text='我要计算人民币换多少加元';
  await page.locator('#plannerText').fill(text);
  const response=page.waitForResponse(r=>r.url().endsWith('/api/planner/plan'),{timeout:100000});
  await page.locator('#plannerSubmit').click();
  console.log('submitted',await page.locator('#plannerStatus').textContent(),await page.locator('#plannerMode').inputValue());
  const plan=await (await response).json();
  console.log('decision',plan.status,plan.reason,plan.source);
  assert.equal(plan.status,'approved');assert.ok(plan.graph.nodes.some(n=>n.id==='yahoo-finance.quote'&&n.inputs.some(i=>i.value==='CNYCAD=X')));
  const box=page.locator('#boards .fx-calculator');
  await box.waitFor({timeout:95000});
  const before=await box.locator('output').innerText(),rate=Number(await box.getAttribute('data-rate'));
  const count=reads.length;
  await box.locator('input').fill('1000');
  const after=await box.locator('output').innerText();
  assert.equal(after,'≈ '+(rate*1000).toLocaleString('zh-CN',{maximumFractionDigits:2})+' CAD');assert.equal(count,reads.length);assert.deepEqual(errors,[]);
  const dir='docs/fx-validation';mkdirSync(dir,{recursive:true});
  await box.screenshot({path:dir+'/conversion.png'});
  const report={text,reason:plan.reason,hits:plan.discovery.hits.map(h=>h.id),contracts:plan.discovery.contracts.map(c=>c.id),source:plan.source,reads,before,after,errors};
  writeFileSync(dir+'/replay.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
 }finally{await browser.close()}
})()
