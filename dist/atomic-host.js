'use strict';

// Host-only choices never appear in the on-device model's plan.
const APPEARANCE_KEY = 'opencli-atomic-appearance';
let layoutPolicy = 'balanced', layoutSignature = '', layoutPages = [], layoutPrevious = [];
let compactPlanText = '', outputFormat = 'json', materialFrame = 0;
try {
  const saved = JSON.parse(localStorage.getItem(APPEARANCE_KEY) || '{}');
  if (['balanced','stable','compact'].includes(saved.layoutPolicy)) layoutPolicy = saved.layoutPolicy;
  if ([1,2].includes(saved.zoom)) zoom = saved.zoom;
  if (['auto','json','flow'].includes(saved.modelFormat)) $('#modelFormat').value=saved.modelFormat;
} catch (e) {}

function saveAppearance() {
  try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify({ theme: document.documentElement.dataset.theme, layoutPolicy, zoom,modelFormat:$('#modelFormat').value })); } catch (e) {}
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark';
  const dark = document.documentElement.dataset.theme === 'dark';
  $('#themeBtn').innerHTML = dark
    ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M20.5 13.2A8.5 8.5 0 0 1 10.8 3.5 8.6 8.6 0 1 0 20.5 13.2Z"/></svg><span>深色</span>'
    : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg><span>浅色</span>';
  $('#themeBtn').setAttribute('aria-label', dark ? '切换浅色模式' : '切换深色模式');
  $('#themeBtn').setAttribute('aria-pressed', String(dark));
  saveAppearance();
}
function resetLayoutMemory() {
  layoutSignature = ''; layoutPages = []; layoutPrevious = []; pages = {};
}
function computeLayout() {
  const gs = groups();
  const signature = JSON.stringify({
    group:S.group, policy:layoutPolicy,
    nodes:gs.map(g => g.map(x => [x.id,x.size,x.card])),
    links:S.links.map(e => [e.from,e.to,e.field,e.param])
  });
  if (signature !== layoutSignature) {
    layoutPages = gs.map(g => AtomicLayout.paginate(g, {
      links:S.links, previous:layoutPrevious, policy:layoutPolicy
    }));
    layoutPrevious = layoutPages.flat();
    layoutSignature = signature;
  }
  return layoutPages;
}
function renderAtomicBoards() {
  const gs = groups(), all = computeLayout(), flat = all.flat();
  const occupied = S.nodes.reduce((v,n) => v+dimensions[n.size][0]*dimensions[n.size][1],0);
  const envelope = flat.reduce((v,p) => v+p.w*p.h,0);
  const pageById = new Map();
  flat.forEach((p,i)=>p.items.forEach(n=>pageById.set(n.id,i)));
  const crossings = S.links.filter(e=>pageById.get(e.from)!==pageById.get(e.to)).length;
  $('#boardMeta').textContent = S.nodes.length ? '50px GRID · '+S.nodes.length+' CLI' : '50px GRID · 选择能力开始';
  $('#groupMode').value=S.group; $('#layoutPolicy').value=layoutPolicy;
  $('#gridToggle').checked=showGrid;
  $('#zoomBtn').textContent=zoom===1?'放大 2×':'实际尺寸 1×';
  $('#packInfo').textContent = S.nodes.length ? '上限 300 × 200px · '+(zoom===1?'实际尺寸':'2× 观察') : '1×1 = 50px · 1×2 = 100 × 50px';
  $('#layoutStats').innerHTML = '<span>填充 <b>'+(envelope?Math.round(occupied/envelope*100):0)+'%</b></span><span><b>'+flat.length+'</b> 页</span><span><b>'+crossings+'</b> 条跨页连接</span>';
  $('#boards').innerHTML = gs.length ? all.map((pg,i) => {
    const page=Math.min(pages[i]||0,pg.length-1); pages[i]=page;
    const p=pg[page], w=p.w*50, h=p.h*50;
    const first=C[p.items[0]?.id], semantic=first?'semantic-'+first.cat:'';
    return '<div class="boarditem"><div class="scale-wrap" style="width:'+(w*zoom)+'px;height:'+(h*zoom)+'px"><div class="host '+semantic+' '+(showGrid?'gridlines':'')+'" style="width:'+w+'px;height:'+h+'px;grid-template-columns:repeat('+p.w+',50px);grid-template-rows:repeat('+p.h+',50px);transform:scale('+zoom+')" data-host="'+i+'" data-envelope="'+p.w+'x'+p.h+'" aria-label="组合卡，'+w+'乘'+h+'像素">'+p.items.map(x => {
      const current = S.nodes.find(n=>n.id===x.id);
      return tile(current,x);
    }).join('')+'</div></div><div class="board-caption">'+w+' × '+h+'px · '+p.area+'/'+(p.w*p.h)+' 格'+
      (pg.length>1?' <button data-page="'+i+'" data-step="-1" aria-label="上一页" '+(page===0?'disabled':'')+'>‹</button> '+(page+1)+'/'+pg.length+' <button data-page="'+i+'" data-step="1" aria-label="下一页" '+(page===pg.length-1?'disabled':'')+'>›</button>':'')+'</div></div>';
  }).join('') : '<div class="empty-board"><div style="font-size:30px;margin-bottom:9px">▦</div>从左侧选择 CLI，宿主会自动形成紧凑的组合卡。</div>';
  saveAppearance();
}
function expandedDeclaration() {
  return {nodes:S.nodes.map(n=>({id:n.id,size:n.size,args:n.args,...(S.group==='manual'?{card:n.card}:{} )})), links:S.links, group:S.group};
}
function countCharacters(text) { return Array.from(text).length; }
function sceneDescription() {
  const scenes = {
    market:'场景：观察行情；选中公司后，同步查看走势与相关新闻。',
    research:'场景：发现论文；选中条目后，展示详情与相关技术讨论。',
    travel:'场景：查看沪杭车次；选中车次后，联动票价和目的地天气。',
    media:'场景：发现电影；选中影片后，联动评分、视频与生活笔记。'
  };
  if (S.preset && scenes[S.preset]) return scenes[S.preset];
  return S.nodes.length ? '当前场景：'+S.nodes.map(n=>C[n.id].label).join('、')+'。' : '选择 CLI 或载入一个场景，即可得到相应的模型输出。';
}
function renderModelPlan() {
  if(mindActive()){
    outputFormat=$('#modelFormat').value==='json'?'json':'flow';compactPlanText=mindDocument?(outputFormat==='flow'?mindDocument.source:JSON.stringify(mindPlanFile())):'';
    $('#modelCode').textContent=compactPlanText;$('#modelMeta').textContent='Flow v2 · v8';$('#modelScenario').textContent='Mindstorms';$('#copyModelBtn').disabled=!compactPlanText;$('#modelNote').textContent='可编辑集合计算或切回普通 Flow。';$('#protocolHelp').textContent='enrich 批量读取，filter、map、reduce 在已读记录上计算。';return;
  }
  const choice=$('#modelFormat').value;
  outputFormat=choice==='auto'?(['flow','hybrid'].includes($('#plannerMode').value)?'flow':'json'):choice;
  let reason='';
  if(outputFormat==='flow'){
    try{compactPlanText=AtomicFlow.writePlan(S)}
    catch(err){outputFormat='json';reason=err.message+'，当前显示完整 JSON。'}
  }
  if(outputFormat==='json')compactPlanText=JSON.stringify(AtomicProtocol.encode(S,catalog));
  $('#copyModelBtn').disabled=!compactPlanText;
  $('#modelNote').textContent=reason||(outputFormat==='flow'?'Flow 按依赖顺序调用工具。别名代表选中的整条记录；重放沿用当前分组和已有组件尺寸。':'JSON 使用共享词表，省略默认参数与尺寸。@节点.字段 读取选中记录。');
  $('#modelCode').textContent=compactPlanText;
  $('#modelScenario').textContent=sceneDescription();
  const chars=countCharacters(compactPlanText), bytes=new TextEncoder().encode(compactPlanText).length;
  const baseline=countCharacters(JSON.stringify(expandedDeclaration()));
  const reduction=baseline?Math.max(0,Math.round((1-chars/baseline)*100)):0;
  $('#modelMeta').innerHTML='<span>'+(outputFormat==='flow'?'Flow':'JSON')+'</span><span>'+chars+' 字符</span><span>'+bytes+' UTF-8 字节</span><span>比展开计划少 '+reduction+'% 字符</span>';
  if(outputFormat==='flow'){
    const signatures=AtomicFlow.flowSignatures(S.nodes.map(n=>n.id));
    $('#protocolHelp').innerHTML='<p>每行用别名保存一次调用，后续调用可以引用它。字符串使用双引号。这里展示宿主从当前画布生成的 Flow。</p><pre class="model-code">'+esc(signatures.join('\n'))+'</pre>';
    return;
  }
  const aliases=Object.fromEntries(AtomicProtocol.dictionary(catalog).map(c=>[c.id,c.alias]));
  const rows=S.nodes.map(node=>'<tr><td><code>'+esc(aliases[node.id])+'</code></td><td><code>'+esc(C[node.id].command)+'</code></td><td>'+C[node.id].size.replace('x','×')+'</td></tr>').join('');
  $('#protocolHelp').innerHTML='<p>固定词表 <code>v:1</code> 与百科扩展 <code>v:2</code>、包仓库扩展 <code>v:3</code>、只读工具扩展 <code>v:4</code>、生活影音 <code>v:5</code>、地点活动扩展 <code>v:6</code> 和多实例扩展 <code>v:7</code>（如 <code>xhs.search#2</code>） 约定命令别名、类型和默认值。<code>n</code> 选择能力；普通键覆盖输入参数；<code>$s</code> 覆盖默认尺寸；<code>@别名.字段</code> 建立类型化联动。以 @ 开头的字面文本用 @@ 转义。</p><table class="protocol-table"><thead><tr><th>别名</th><th>OpenCLI 能力</th><th>默认尺寸</th></tr></thead><tbody>'+rows+'</tbody></table><p><code>1x2</code> 始终表示高 1 格、宽 2 格，即 100 × 50px。token 数需要使用目标模型的 tokenizer 实测；本页展示实际字符与字节数。</p><p>这里展示宿主根据当前画布生成的可重放 JSON。<code>v:1</code> 的默认值固定；更换能力契约或默认值时需要升级协议版本。</p>';
}
function readAnyPlan(raw) {
  const parsed=typeof raw==='string'?JSON.parse(raw):raw;
  return validatePlan(parsed && Object.prototype.hasOwnProperty.call(parsed,'v') && Object.prototype.hasOwnProperty.call(parsed,'n') ? AtomicProtocol.decode(raw,catalog) : parsed);
}
function loadPlan(raw,intent="",slots) {
  const header=typeof raw==='string'?JSON.parse(raw):raw;
  if(header?.v===8){loadMind(header);return}
  const classic=readAnyPlan(raw);
  if(mindActive()){$('#plannerMode').value='flow';showMindMode()}
  S = classic;
  if(intent)fusionIntent.set(S,intent);
  resetLive();
  installCandidates(slots);
  // Previous query arguments belong to the old composition.
  effective = {};
  focus = S.nodes[0]?.id;
  resetLayoutMemory();
  closeDetail();
  render();
}
$('#everydayScene').addEventListener('change', e => {
  const option = e.target.selectedOptions[0];
  if (!option.value) return;
  loadPlan(everydayPlans[option.value]);
  inform('已载入'+option.textContent+'。');
  e.target.value = '';
});
function editorText(){
  return outputFormat==='flow'||!compactPlanText?compactPlanText:JSON.stringify(JSON.parse(compactPlanText),null,2);
}
function showModelEditor() {
  $('#dialogRoot').innerHTML='<div class="dialog-backdrop" data-dismiss="1"><div class="dialog plan-editor-dialog" role="dialog" aria-modal="true" aria-label="编辑模型计划"><div class="dialog-head"><div><div class="eyebrow">Declarative plan</div><h2>编辑并重放</h2></div><button data-close="1" aria-label="关闭编辑">×</button></div><p class="muted">只改能力、输入和联动。宿主会校验计划，再计算二维布局。</p><textarea class="model-code" id="modelEditor" spellcheck="false" rows="12" aria-label="模型计划 JSON"></textarea><div class="model-error notice error" id="modelError" role="alert"></div><div class="model-actions"><button class="primary" id="applyModelBtn">应用到画布</button><button id="resetModelBtn">恢复当前计划</button></div></div></div>';
  $('#modelEditor').setAttribute('aria-label','模型计划（Flow 或 JSON）');
  $('#dialogRoot .plan-editor-dialog .muted').textContent='可直接粘贴 Flow 或 JSON。应用前会校验工具、参数与联动。';
  $('#modelEditor').value=editorText();
  $('#modelEditor').focus();
}
async function copyPlan() {
  try { await navigator.clipboard.writeText(compactPlanText); }
  catch (e) {
    const field=document.createElement('textarea');
    field.value=compactPlanText; field.style.cssText='position:fixed;left:-9999px;top:0';
    document.body.append(field); field.select();
    const copied=document.execCommand('copy'); field.remove();
    if (!copied) { const selection=window.getSelection(),range=document.createRange();range.selectNodeContents($('#modelCode'));selection.removeAllRanges();selection.addRange(range);inform('已选中计划文本，请使用系统复制快捷键。');return; }
  }
  const button=$('#copyModelBtn'); button.textContent='已复制';
  setTimeout(()=>{button.textContent='复制'},1600);
}
$('#themeBtn').addEventListener('click',()=>applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark'));
$('#layoutPolicy').addEventListener('change',e=>{layoutPolicy=e.target.value;layoutSignature='';renderBoards();saveAppearance()});
$('#reflowBtn').addEventListener('click',()=>{resetLayoutMemory();renderBoards();inform('已按当前策略重新计算二维布局。')});
$('#copyModelBtn').addEventListener('click',copyPlan);
$('#editModelBtn').addEventListener('click',showModelEditor);
$('#modelFormat').addEventListener('change',()=>{renderModelPlan();saveAppearance()});
$('#plannerMode').addEventListener('change',renderModelPlan);
document.addEventListener('click',e=>{
  const button=e.target.closest('button'); if(!button)return;
  if(button.id==='resetModelBtn'){$('#modelEditor').value=editorText();$('#modelError').textContent='';}
  if(button.id==='applyModelBtn'){
    try {
      const source=$('#modelEditor').value.trim();
      if(!source)throw Error('请输入 Flow 或 JSON 计划。');
      if(mindActive()&&!source.startsWith('{'))loadMind({v:8,source});else loadPlan(source.startsWith('{')?source:AtomicProtocol.encode(AtomicFlow.replayPlan(source,S),catalog));
      inform('模型计划已校验并重放；宿主完成尺寸、布局和数据联动。');
    } catch(err) { $('#modelError').textContent=err.message; }
  }
});
$('#boards').addEventListener('pointermove',e=>{
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const host=e.target.closest('.host'); if(!host)return;
  const x=e.clientX,y=e.clientY;
  cancelAnimationFrame(materialFrame);
  materialFrame=requestAnimationFrame(()=>{
    if(!host.isConnected)return;
    const rect=host.getBoundingClientRect();
    host.style.setProperty('--light-x',((x-rect.left)/rect.width*100).toFixed(1)+'%');
    host.style.setProperty('--light-y',((y-rect.top)/rect.height*100).toFixed(1)+'%');
  });
});
document.addEventListener('keydown',e=>{
  if(e.key!=='Tab')return;
  const dialog=$('#dialogRoot [role="dialog"]');if(!dialog)return;
  const all=[...dialog.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')].filter(el=>el.getClientRects().length);
  const first=all[0], last=all.at(-1);if(!first)return;
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
});
function showIntent(a){
  const panel=$('#plannerIntent');
  panel.hidden=false;panel.textContent=[a.preflight&&(a.preflight.route==='direct'?'本地试召回直接命中':'试召回后经 DeepSeek 分析再召回')+' · '+a.preflight.reason,'意图 · '+a.intent,a.objects&&'对象 · '+a.objects,a.uses&&'来源与用途 · '+a.uses,...(a.questions||[]).map(q=>q.question+'　'+q.sources.map(s=>s.site+'「'+s.query+'」').join('、')),a.searchWarning].filter(Boolean).join('\n');
}
let activePlannerController;
$('#plannerMode').addEventListener('change',()=>{
  activePlannerController?.abort();activePlannerController=null;$('#plannerSubmit').disabled=false;
});
$('#plannerForm').addEventListener('submit',async event=>{
  event.preventDefault();
  const button=$('#plannerSubmit'),input=$('#plannerText'),output=$('#plannerStatus');
  const text=input.value.trim(),mode=$('#plannerMode').value;
  if(!liveMode||button.disabled||!text)return;
  const controller=new AbortController();activePlannerController=controller;
  const epoch=mindEpoch,initial=S, snapshot=JSON.stringify(expandedDeclaration());
  $('#plannerIntent').hidden=true;
  const trace=$('#plannerTrace');trace.hidden=true;trace.open=false;
  button.disabled=true;output.textContent='正在本地试召回站点、工具和常用流程…';
  try{
    const preflight=await fetch('/api/planner/intent',{signal:controller.signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,mode})});
    const intent=await preflight.json();
    if(!preflight.ok)throw Error(intent.error||'需求分析失败');
    if(input.value.trim()!==text||$('#plannerMode').value!==mode){output.textContent='需求已更改，请重新生成。';return}
    showIntent(intent.analysis);output.textContent='正在根据分析召回和组合工具…';
    const response=await fetch('/api/planner/plan',{signal:controller.signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,mode,intentId:intent.id})});
    const result=await response.json();
    if(!response.ok)throw Error(result.error||'规划请求失败');
    if(result.status==='approved'){
      if(!liveMode||epoch!==mindEpoch||initial!==S||snapshot!==JSON.stringify(expandedDeclaration())||input.value.trim()!==text||$('#plannerMode').value!==mode){
        output.textContent='工作台或需求已改变，请重新生成。';return;
      }
      loadPlan(result.plan,text,result.slots);
    }
    const label={approved:result.coverage==='partial'?'已生成可用部分，正在运行':'已复核，正在运行',clarify:'需要补充',unsupported:'超出当前场景',invalid:'组合校验失败'}[result.status];
    if(result.discovery){
      const d=result.discovery,t=result.timings;
      const lines=['召回 '+d.hits.length+' 个候选：'+d.hits.map(hit=>hit.id).join('、'),'本轮展开 '+(d.contracts?.length||0)+' 个工具签名'];
      if(d.sites?.length)lines.unshift('第一步 · 来源站点 '+d.sites.join('、'),'第二步 · 站内命令');
      for(const q of d.branches||[])lines.push(q.question+' → '+q.sites.join('、')+' → '+q.tools.join('、'));
      if(d.components?.length)lines.push('候选 CUJ '+d.components.join('、'));
      if(d.selectedComponents?.length)lines.push('模型选用 CUJ '+d.selectedComponents.join('、'));
      if(d.cujs?.length)lines.push('流程匹配 '+d.cujs.map(j=>j.type+' · '+j.label+' '+j.score.toFixed(2)).join('、'));
      if(d.fixedJourney)lines.push('宿主按固定 CUJ 填槽装配 '+d.fixedJourney);
      if(d.journeyFallback)lines.push('固定 CUJ 转为自由组合 · '+d.journeyFallback);
      if(d.appliedJourneys?.length)lines.push('已验证流程 '+d.appliedJourneys.join('、'));
      if(d.analysis){
        const a=d.analysis;showIntent(a);
        if(a.preflight)lines.unshift('试召回 · '+a.preflight.trialMs+' ms · 工具 '+a.preflight.tool+' '+a.preflight.toolScore+' · CUJ '+(a.preflight.cuj||'无')+' '+a.preflight.cujScore+' · '+a.preflight.reason);
        if(a.preflight?.route!=='direct')lines.unshift('web_search · '+a.query,...a.sources.map(s=>s.title+' '+s.url),a.searchWarning||'已使用网页摘要分析');
      }
      if(d.facets?.length){
        lines.push('意图检索词：'+d.facets.join('；'));
        const added=d.firstHits.filter(id=>!d.rawHits.includes(id));
        lines.push('原句候选 '+d.rawHits.length+' 个；意图检索新增：'+(added.join('、')||'无'));
      }
      if(d.analysisWarning)lines.push(d.analysisWarning);
      if(d.queries?.length>1)lines.push('补充检索：'+d.queries.slice(1).join('；'));
      if(d.candidates)lines.push('候选模板：'+d.candidates.join('、'));
      for(const c of d.contracts||[]){
        const inputs=c.inputs.map(arg=>typeof arg==='string'?arg:arg.name).join('、');
        const outputs=(c.bindableOutputs||c.outputs).map(arg=>typeof arg==='string'?arg:arg.name).join('、');
        lines.push(c.id+'（输入：'+(inputs||'无')+'；输出：'+outputs+'）');
      }
      for(const [slot,ids] of Object.entries(result.slots||{}))lines.push(slot+' 候选顺序：'+ids.join(' → '));
      if(result.slotWarning)lines.push('备选生成未完成：'+result.slotWarning);
      if(result.routing)lines.push('规划路由：'+result.routing);
      if(result.attempts)for(const [i,a] of result.attempts.entries())lines.push('第 '+(i+1)+' 次 · '+(a.model||a.provider)+' · '+(a.name||'读取失败')+(a.diagnostic?' · '+a.diagnostic:''));
      if(result.source)lines.push('Flow 原文',result.source,...(result.repairs||[]));
      if(result.expression){
        lines.push('模型选择：'+result.expression.name+' '+JSON.stringify(result.expression.args),'宿主展开：');
        for(const n of result.graph.nodes)lines.push(n.id);
        for(const n of result.graph.nodes)for(const input of n.inputs)lines.push(JSON.stringify(input.value)+' → '+n.id+'.'+input.param);
      }
      for(const e of result.graph?.links||[])lines.push(e.from+'.'+e.field+' → '+e.to+'.'+e.param);
      const phases=[['意图分析',t.analysisMs],['召回',t.retrievalMs],['选工具',t.disclosureMs],['规划',t.modelMs],['复核',t.reviewMs]];
      lines.push(phases.filter(([,ms])=>ms!=null).map(([label,ms])=>label+' '+ms+' ms').join(' · '));
      trace.querySelector('pre').textContent=lines.join('\n');trace.hidden=false;
    }
    const params=result.graph?result.graph.nodes.map(n=>n.id).join('、'):Object.entries(result.args||{}).map(([k,v])=>k+'='+v).join('，');
    const counts=result.discovery?'召回 '+result.discovery.hits.length+' · 展开 '+(result.discovery.contracts?.length||0):'';
    output.textContent=[label,counts,params,result.reason].filter(Boolean).join(' · ')+' · '+(result.timings.totalMs/1000).toFixed(1)+' 秒';
  }catch(error){if(!controller.signal.aborted)output.textContent=error.message}
  finally{if(activePlannerController===controller){activePlannerController=null;button.disabled=false}}
});
applyTheme(document.documentElement.dataset.theme);
render();
initDataMode();

