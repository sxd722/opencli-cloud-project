// Exercise the same natural-language submit, result selection and media controls as a user.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const fs=require('node:fs');
const path=require('node:path');
const base=process.env.COMPOSER_URL||'http://127.0.0.1:8086/';
const out=path.resolve(process.env.FLOW_REPORT_DIR||'docs/lifestyle-flow-validation');
fs.mkdirSync(out,{recursive:true});
const cases=[
 ['coffee','这个周末想在上海找个咖啡馆坐坐，看看小红书上店里的实拍，再找找选中那家店附近有什么周末活动。'],
 ['photos','想挑一家上海的面包店，在小红书翻翻探店笔记，选中哪篇就给我看那篇的实拍照片。'],
 ['video','想在家学做日式蛋包饭，在 YouTube 帮我找几个教学视频，换一条就看它的封面和视频详情。'],
 ['outing','我打算去上海逛周末市集。先看看上海最近的市集活动有哪些、在哪里办；再让我翻小红书上的上海市集现场照片，点哪篇看哪篇。'],
 ['poster','周五在家办宫崎骏电影夜，去豆瓣帮我挑片。选哪部就翻哪部的海报。']
];
const control=['events-control','想在上海听音乐，帮我找最近办的音乐活动，给我看活动名字、时间和举办地点，方便我自己挑。'];
if(process.argv[2]===control[0])cases.push(control);
const suite=process.env.FLOW_CASES_FILE?JSON.parse(fs.readFileSync(process.env.FLOW_CASES_FILE,'utf8')):cases;
const selected=suite.filter(([id])=>!process.argv[2]||id===process.argv[2]);
const settle=p=>p.waitForFunction(()=>!Object.values(status).some(s=>['loading','queued'].includes(s)),null,{timeout:150000});
async function state(p){
 return p.evaluate(()=>({links:S.links,nodes:S.nodes.map(n=>{
  const rows=results[n.id]||[],row=rows[n.selected]||{},e=liveEntries.get(n.id);
  return {id:n.id,state:status[n.id],count:rows.length,selected:n.selected,args:effective[n.id],title:String(row.title||row.displayTitle||row.name||'').slice(0,150),
   entity:row.youtubeId||row.id||row.shop_id||row.doubanId||row.url?.split('?')[0],address:row.address||row.location||row.district,time:row.time,
   match:row.matchLevel,matchLabel:row.matchLabel,scopeLabel:e?.scopeLabel,scope:row.scope,events:row.scope?rows.map(r=>({title:r.title,time:r.time,location:r.location})):undefined,error:e?.error?.slice(0,260),media:!!(artworkURL(row)||row.video_url||row.audio_url)};
 })}));
}
async function snapshot(p,name,loc){
 await loc.scrollIntoViewIfNeeded();
 const images=await loc.locator('img').evaluateAll(async imgs=>Promise.all(imgs.filter(el=>el.getBoundingClientRect().height>0).map(async el=>{
  await Promise.race([el.decode().catch(()=>{}),new Promise(r=>setTimeout(r,5000))]);return el.naturalWidth;
 })));
 await loc.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});return {file:name+'.png',widths:images};
}
async function openDetails(p,id){
 const b=p.locator('#boards [data-detail="'+id+'"]').first();
 if(await b.count())await b.click();else{
  await p.locator('[data-focus="'+id+'"]').first().click();
  await p.locator('#inspector [data-detail]').click();
 }
}
async function exercise(p,r){
 await p.goto(base);await p.waitForFunction(()=>liveMode);await p.click('#clearBtn');
 await p.selectOption('#plannerMode','flow');await p.fill('#plannerText',r.text);
 const pending=p.waitForResponse(res=>res.url().endsWith('/api/planner/plan')||(res.url().endsWith('/api/planner/intent')&&!res.ok()),{timeout:160000});
 const start=Date.now();r.calls=[];
 p.on('response',async res=>{
  if(!res.url().endsWith('/api/opencli/run'))return;
  const body=res.request().postDataJSON(),d=await res.json().catch(()=>({}));
  r.calls.push({id:body.id,args:body.args,atMs:Date.now()-start,http:res.status(),cache:d.cache,count:d.rows?.length,verification:d.verification});
 });
 await p.click('#plannerSubmit');
 const intentCapture=p.locator('#plannerIntent').waitFor({state:'visible',timeout:35000}).then(async()=>{
   r.visibleAnalysisMs=Date.now()-start;r.intentText=await p.locator('#plannerIntent').innerText();
   await p.locator('#plannerIntent').screenshot({path:path.join(out,r.id+'-intent.png')});
 }).catch(()=>{});
 const plan=await (await pending).json();
 Object.assign(r,{status:plan.status,coverage:plan.coverage,flow:plan.source,plan:plan.plan,model:plan.model,reason:plan.reason||plan.error,
 analysis:plan.discovery?.analysis,sites:plan.discovery?.sites,components:plan.discovery?.components,disclosed:plan.discovery?.contracts?.map(c=>c.id),timings:plan.timings,plannerMs:Date.now()-start,recalled:plan.discovery?.hits?.map(h=>h.id)});
 if(plan.status!=='approved')return;
 await intentCapture;
 await p.waitForFunction(ids=>ids.every(id=>S.nodes.some(n=>n.id===id)),plan.graph.nodes.map(n=>n.id));
 async function materialize(){
  await settle(p);
  const waiting=await p.evaluate(()=>S.nodes.filter(n=>downloadCommands.has(n.id)&&liveEntries.get(n.id)?.error?.includes('下载并预览')).map(n=>n.id));
  for(const id of waiting){await openDetails(p,id);await p.click('[data-refresh-live="'+id+'"]');await settle(p);await p.click('.live-dialog [data-close]')}
 }
 await materialize();r.firstMs=Date.now()-start;r.first=await state(p);r.firstBoard=await snapshot(p,r.id+'-card',p.locator('#boards'));
 const root=r.first.nodes.find(n=>n.count>1&&r.first.links.some(l=>l.from===n.id))||r.first.nodes.find(n=>n.count>1);
 if(!root)return;
 // Film and note plans can put the gallery two hops below the selected record.
 const descendants=[root.id];
 for(const id of descendants){
  for(const link of r.first.links)if(link.from===id&&!descendants.includes(link.to))descendants.push(link.to);
 }
 descendants.reverse();
 const events=r.first.nodes.find(n=>n.id==='huodongxing.local-events');
 async function captureEvents(phase){
  if(!events)return;
  await openDetails(p,events.id);r[phase+'Events']=await snapshot(p,r.id+'-'+phase+'-events',p.locator('.live-dialog'));
  await p.click('.live-dialog [data-close]');
 }
 async function captureMedia(phase){
  const nodes=descendants.map(id=>r[phase].nodes.find(n=>n.id===id));
  const mediaNode=nodes.find(n=>n.id==='xiaohongshu.search'&&n.state==='empty')||nodes.find(n=>n.media);
  if(!mediaNode)return;
  await openDetails(p,mediaNode.id);
  r[phase+'Media']=await snapshot(p,r.id+'-'+phase,p.locator('.live-dialog'));
  await p.click('.live-dialog [data-close]');
 }
 await captureMedia('first');await captureEvents('first');await openDetails(p,root.id);
 const timer=Date.now();await p.click('[data-detail-select="'+root.id+'"][data-index="1"]');
 const close=p.locator('.live-dialog [data-close]');if(await close.count())await close.click();
 await materialize();r.switchMs=Date.now()-timer;r.other=await state(p);
 await captureMedia('other');await captureEvents('other');r.otherBoard=await snapshot(p,r.id+'-switched',p.locator('#boards'));
}
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME_PATH,channel:process.env.CHROME_PATH?undefined:'chrome',headless:true});
 try{for(const [id,text] of selected){
  const p=await b.newPage({viewport:{width:1440,height:1000}}),r={id,text};p.setDefaultTimeout(10000);
  try{await exercise(p,r)}catch(e){r.testError=e.message}finally{await p.close()}
  fs.writeFileSync(path.join(out,id+'.json'),JSON.stringify(r,null,2)+'\n');
  console.log(JSON.stringify({id,status:r.status,flow:r.flow,ms:r.firstMs||r.plannerMs,switchMs:r.switchMs,testError:r.testError,states:r.first?.nodes.map(n=>[n.id,n.state])}));
 }}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
