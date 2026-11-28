'use strict';

const fusionNames={hero:'指标走势',route:'行程票卡',versus:'双实体对比',reader:'主从阅读',board:'并列看板',media:'媒体浏览'};
const fusionChoices=new Map();
const fusionIntent=new WeakMap();
let openFusion=null;

// A tool's semantic role selects its presentation independently of its site.
const semanticGroups={
  selector:['实体选择'],metric:['指标与实况'],series:['时间序列'],route:['路线与经停'],
  fare:['席别票价'],document:['文档精读'],media:['媒体记录'],feed:['资讯与讨论']
};
function componentRole(n){
  if(C[n.id].role)return C[n.id].role;
  const overrides={'npm.downloads':'series','npm.package':'document','crates.crate':'document','wikipedia.summary':'document'};
  if(overrides[cliToolId(n.id)])return overrides[cliToolId(n.id)];
  const kinds={quote:'metric',index:'metric',weather:'metric',forecast:'metric',chart:'series',
    trains:'route',stops:'route',fare:'fare',paper:'document',film:'media',video:'media',note:'media',
    news:'feed',hn:'feed',repo:'feed'};
  return kinds[C[n.id].kind]||'selector';
}
function sourceBar(m){
  const stamps=m.nodes.map(n=>liveEntries.get(n.id)?.at).filter(Boolean).sort();
  const stamp=liveMode&&stamps.at(-1);
  const scope=m.nodes.map(n=>liveEntries.get(n.id)?.scopeLabel||fusionRow(n).matchLabel).filter(Boolean).join(' · ');
  return (scope?'<div class="fu-location-scope">'+esc(scope)+'</div>':'')+'<footer class="fu-provenance"><span>'+[...new Set(m.nodes.map(n=>n.id.split('.')[0]))].map(esc).join(' · ')+'</span><small>'+
    (stamp?'最近读取 '+esc(new Date(stamp).toLocaleTimeString('zh-CN',{hour12:false})):liveMode?'实时来源':'模拟数据')+'</small></footer>';
}
function stateComponent(n){
  const state=status[n.id];
  return '<div data-component="state" class="fu-state" role="status"><span>'+esc(fusionState(n))+'</span>'+
    (state==='error'?fusionBtn(n,'查看原因与重试'):state==='blocked'&&downloadCommands.has(cliToolId(n.id))&&liveEntries.get(n.id)?.error?fusionBtn(n,'下载并预览'):'')+'</div>';
}
function fusionModel(pack){
  const nodes=pack.items.map(item=>S.nodes.find(n=>n.id===item.id));
  const ids=new Set(nodes.map(n=>n.id)),edges=S.links.filter(l=>ids.has(l.from)&&ids.has(l.to));
  const roots=nodes.filter(n=>!edges.some(l=>l.to===n.id));
  const degree=n=>edges.filter(l=>l.from===n.id).length;
  const driver=[...roots].sort((a,b)=>degree(b)-degree(a)||S.nodes.indexOf(a)-S.nodes.indexOf(b))[0]||nodes[0];
  const has=id=>nodes.some(n=>cliToolId(n.id)===id), options=[];
  const quote=nodes.find(n=>cliToolId(n.id)==='eastmoney.quote');
  const pair=String(quote?.args?.symbols||'').split(/[,，]/).map(x=>x.trim().toUpperCase()).filter(Boolean);
  const intent=fusionIntent.get(S)||'';
  if(pair.length===2&&pair[0]!==pair[1])options.push('versus');
  if(has('12306.trains'))options.push('route');
  if(nodes.some(n=>componentRole(n)==='media'))options.push('media');
  if(nodes.some(n=>componentRole(n)==='document'))options.push('reader');
  if(has('eastmoney.kline')||has('npm.downloads')||quote)options.push('hero');
  options.push('board');
  let suggested=options[0];
  if(suggested==='versus'&&intent&&!/比较|对比|相比|谁|vs\b|compare/i.test(intent))suggested=options[1];
  if(options.includes('hero')&&has('npm.downloads'))suggested='hero';
  if(nodes.length>1&&!edges.length&&suggested!=='versus')suggested='board';
  const key=JSON.stringify([S.group,nodes.map(n=>[n.id,n.args]),edges]);
  const choice=fusionChoices.get(key);
  return {nodes,driver,options,pair,key,suggested,kind:options.includes(choice)?choice:suggested};
}
const fusionRows=n=>status[n.id]==='ready'?(results[n.id]||[]):[];
const fusionRow=n=>fusionRows(n)[n.selected]||fusionRows(n)[0]||{};
const fusionState=n=>({error:'读取失败',blocked:'等待上游选择',loading:'正在读取',empty:'暂无结果'}[status[n.id]]||'暂未返回');
const fusionTitle=(r,n)=>r.displayTitle||r.title||r.company||r.name||r.package||r.code||r.symbol||r.station||r.location||C[n.id].label;
const fusionText=r=>r.abstract||r.extract||r.summary||r.description||r.snippet||r.facts||'';
const fusionBtn=(n,label)=>'<button class="fu-source" data-detail="'+esc(n.id)+'">'+esc(label||C[n.id].label)+' ↗</button>';
function fusionList(n,limit){
  return fusionRows(n).slice(0,limit).map((r,i)=>{
    const cover=liveMode&&liveArtwork(n.id,r);
    const thumb=cover?'<img class="fu-list-thumb" data-pending-src="'+esc(cover)+'" alt="" decoding="async" referrerpolicy="no-referrer">':'';
    return '<button data-select="'+n.id+'" data-index="'+i+'" aria-pressed="'+(i===n.selected)+'">'+thumb+esc(r.code&&r.to?r.code+' · '+r.to:fusionTitle(r,n))+'</button>';
  }).join('');
}
function fusionSection(n,wide){
  const rows=fusionRows(n),r=fusionRow(n);
  if(!rows.length)return '<section class="fu-section">'+fusionBtn(n)+stateComponent(n)+'</section>';
  const converter=fxCalculator(n,r);
  if(converter)return '<section class="fu-section">'+fusionBtn(n,'汇率换算')+converter+'</section>';
  if(C[n.id].kind==='index'){
    return '<section class="fu-section fu-indices">'+fusionBtn(n)+rows.slice(0,wide?6:2).map(x=>'<span>'+esc(x.code||x.symbol||x.name)+' <b>'+esc(x.price)+'</b></span>').join('')+'</section>';
  }
  if(wide&&C[n.id].kind==='stops'){
    return '<section class="fu-section fu-stops">'+fusionBtn(n)+'<ol>'+rows.map(x=>'<li><b>'+esc(x.station||x.station_name)+'</b> '+esc(x.time||x.arrive_time)+'</li>').join('')+'</ol></section>';
  }
  if(componentRole(n)==='feed'){
    return '<section class="fu-section fu-feed" data-component="feed">'+fusionBtn(n)+
      rows.slice(0,wide?5:2).map((x,i)=>'<button class="fu-feed-row" data-select="'+n.id+'" data-index="'+i+'" aria-pressed="'+(i===n.selected)+'"><b>'+esc(fusionTitle(x,n))+'</b><small>'+esc(x.source||x.author||x.date||'')+'</small></button>').join('')+'</section>';
  }
  const values=liveSummary(n.id,r).slice(1).filter(v=>v!=null&&v!==''&&!String(v).includes('undefined'));
  return '<section class="fu-section" data-component="'+componentRole(n)+'">'+fusionBtn(n)+'<b>'+esc(rows.length?fusionTitle(r,n):fusionState(n))+'</b>'+
    (rows.length?'<p>'+esc(fusionText(r)||values.join(' · '))+'</p>':'')+
    (rows.length>1?'<div class="fu-tabs">'+fusionList(n,wide?rows.length:4)+'</div>':'')+'</section>';
}
function fusionStage(m,wide){
  const find=id=>m.nodes.find(n=>cliToolId(n.id)===id);
  const d=m.driver,r=fusionRow(d),used=new Set([d.id]);
  const take=n=>{if(n)used.add(n.id);return n?fusionRow(n):{}};
  let body='',title=fusionTitle(r,d),label=C[d.id].label;
  if(m.kind==='hero'){
    const chart=find('npm.downloads')||find('eastmoney.kline'),row=take(chart);
    const daily=cliToolId(chart?.id)==='npm.downloads'?fusionRows(chart).slice().sort((a,b)=>String(a.day).localeCompare(String(b.day))):[];
    const values=(daily.length?daily.map(x=>x.downloads):row.values||[]).filter(x=>x!=null&&x!=='').map(Number);
    const last=daily.at(-1),value=last?.downloads??r.price??row.close;
    label=last?daily.length+' 日下载量':(r.symbol||C[(chart||d).id].label);
    const valid=values.length>1&&values.every(Number.isFinite);
    const range=valid?'<div class="fu-range" data-component="range"><span>区间最低 <b>'+esc(Math.min(...values).toLocaleString())+'</b></span><span>区间最高 <b>'+esc(Math.max(...values).toLocaleString())+'</b></span></div>':'';
    body='<small class="fu-metric-label">'+(daily.length?'最新一天下载量':r.price!=null?'当前报价':'最近收盘')+'</small><div class="fu-number">'+esc(value==null?'—':Number(value).toLocaleString(undefined,{maximumFractionDigits:4}))+ (r.changePercent!=null?'<small class="fu-change">'+esc(String(r.changePercent).replace(/%$/,""))+'%</small>':'')+'</div>'+
      (valid?spark(values,label):'<small>'+esc(chart?fusionState(chart):r.symbol||'')+'</small>')+
      '<small class="fu-axis"><span>'+esc(daily[0]?.day||'')+'</span><span>'+esc(last?.day||row.date||'')+'</span></small>'+range;
  }else if(m.kind==='route'){
    const train=find('12306.trains'),t=take(train),fare=find('12306.price');take(fare);
    title=t.code||'列车行程';label='铁路行程';
    const seats=fare?fusionRows(fare).filter(x=>wide||['二等座','一等座','商务座'].includes(x.seat)):[];
    const station=(name,time)=>'<div><strong>'+esc(name||'—')+'</strong><b>'+esc(time||'—')+'</b></div>';
    body='<div class="fu-stations">'+station(t.from,t.departure)+'<i><span>'+esc(t.code||'→')+'</span><small>'+esc(t.duration||'')+'</small></i>'+station(t.to,t.arrival)+'</div>'+
      '<div class="fu-pass-meta">'+[t.seats,t.date].filter(Boolean).map(x=>'<span>'+esc(x)+'</span>').join('')+'</div><div class="fu-ticket"><small>席别票价</small>'+seats.map(x=>'<span>'+esc(x.seat)+' <b>'+esc(x.currency==='CNY'?'¥':x.currency||'')+esc(x.price)+'</b></span>').join('')+
      (fare&&!seats.length?esc(fusionRows(fare).length?'查看席别':fusionState(fare)):'')+'</div>';
  }else if(m.kind==='reader'){
    const n=m.nodes.find(n=>componentRole(n)==='document'),a=take(n);
    title=fusionTitle(a,n);label=C[n.id].label;
    const author=(Array.isArray(a.authors)?a.authors.slice(0,3).join(', '):a.author)||'';
    const byline=[a.primary_category||a.category,author,a.published?.slice?.(0,10)].filter(Boolean).join(' · ');
    body=('<small>'+esc(a.primary_category||a.category||a.license||n.id.split('.')[0])+'</small><h4>'+esc(title)+'</h4>')+(byline?'<small class="fu-byline">'+esc(byline)+'</small>':'')+'<div class="fu-prose">'+esc(fusionText(a)||[a.license,a.version].filter(Boolean).join(' · ')||fusionState(n))+'</div>';
  }else if(m.kind==='media'){
    const n=m.nodes.find(n=>componentRole(n)==='media'),a=take(n);
    const url=liveArtwork(n.id,a);
    title=a.title||title;label=C[n.id].label;
    body=(url?'<img class="fu-cover" data-pending-src="'+esc(url)+'" alt="" referrerpolicy="no-referrer">':'')+
      '<div class="fu-overlay"><small>'+esc(label)+'</small><strong>'+esc(title)+'</strong></div>';
  }else if(m.kind==='versus'){
    const n=find('eastmoney.quote');take(n);title=m.pair.join(' / ');label='行情对比';
    const pair=m.pair.map(symbol=>fusionRows(n).find(r=>String(r.symbol||r.code).toUpperCase()===symbol));
    body='<div class="fu-pair">'+m.pair.map((symbol,i)=>'<div><small>'+esc(symbol)+'</small><strong>'+esc(pair[i]?.price??'—')+'</strong><small>'+esc([pair[i]?.currency,pair[i]?.changePercent!=null?String(pair[i].changePercent).replace(/%$/,'')+'%':''].filter(Boolean).join(' · '))+'</small></div>').join('')+'</div>';
    const fields=[['changePercent','涨跌幅'],['open','开盘'],['prevClose','昨收'],['high','最高'],['low','最低']];
    const metrics=fields.filter(([field])=>pair.some(row=>row?.[field]!=null));
    if(metrics.length)body+='<dl class="fu-matrix">'+metrics.map(([field,label])=>'<div><dt>'+label+'</dt>'+
      pair.map(row=>'<dd>'+esc(row?.[field]??'—')+(field==='changePercent'&&row?.[field]!=null&&!String(row[field]).includes('%')?'%':'')+'</dd>').join('')+'</div>').join('')+'</dl>';
    if(pair.every(x=>x?.price!=null&&Number.isFinite(Number(x.price))&&x.currency&&x.date)&&pair[0].currency===pair[1].currency&&pair[0].date===pair[1].date)
      body+='<small>价差 '+esc((pair[0].price-pair[1].price).toFixed(2))+' '+esc(pair[0].currency)+'</small>';
  }else{
    title=m.nodes.length>1?'并列浏览':C[d.id].label;label=m.nodes.map(n=>n.id.split('.')[0]).filter((v,i,a)=>a.indexOf(v)===i).join(' / ');
    body='<div class="fu-columns">'+m.nodes.map(n=>{take(n);return fusionSection(n,wide)}).join('')+'</div>';
  }
  if(status[d.id]&&status[d.id]!=='ready')body=stateComponent(d);
  const extras=m.nodes.filter(n=>!used.has(n.id));
  if(m.kind==='hero')extras.sort((a,b)=>Number(C[b.id].kind==='index')-Number(C[a.id].kind==='index'));
  return {title,label,body,extras};
}
function secondarySheetText(r){return [r.author||r.creator||r.director,r.duration,r.year].filter(Boolean).join(' · ')}
function fusionFace(m,wide){
  const theme=$('#personaMode').value;
  if(theme!=='alabaster')return personaRender.face(theme,m,wide);
  const {title,label,body,extras}=fusionStage(m,wide), d=m.driver;
  const rows=fusionRows(d);
  const selector=m.kind!=='board'&&m.kind!=='versus'&&rows.length>1;
  const isTicket=m.kind==='route';
  const head='<header><small>'+esc(isTicket?'RAILWAY PASS':label)+'</small><h3>'+esc(isTicket?'铁路行程':m.kind==='reader'?[C[d.id].label,Object.values(effective[d.id]||{}).join(' · ')].filter(Boolean).join(' / '):title)+'</h3></header>';
  const tabs=selector?'<nav aria-label="选择记录" class="fu-tabs">'+fusionList(d,wide?rows.length:Math.max(5,d.selected+1))+'</nav>':'';
  const rest=extras.map(n=>fusionSection(n,wide)).join('');
  if(m.kind==='media'){
    const detail=m.nodes.find(n=>componentRole(n)==='media'),record=fusionRow(detail);
    const group=m.nodes.map(n=>n.id).join('|'),sheet=personaRender.mediaSheet(m,group);
    const sheetTabs=sheet.tabNodes.map(n=>'<button data-sheet-tab="'+esc(group)+'" data-node-id="'+esc(n.id)+'" aria-pressed="'+(n===sheet.activeNode)+'">'+esc(C[n.id].label)+'</button>').join('');
    const sheetText=fusionText(sheet.ar)||secondarySheetText(sheet.ar);
    return '<article class="fusion fu-media'+(wide?' fu-wide':'')+'"><main>'+body+
      '<div class="fu-filmbar"><small>'+esc(detail.id.split('.')[0])+'</small>'+tabs+'</div></main>'+
      '<div class="fu-drawer"><div class="fu-sheet-tabs">'+sheetTabs+'</div>'+
      (wide?playableAsset(record):'')+'<p>'+esc(status[sheet.activeNode.id]==='ready'?(sheetText||fusionTitle(sheet.ar,sheet.activeNode)):fusionState(sheet.activeNode))+'</p>'+fusionBtn(sheet.activeNode,'查看记录')+rest+'</div>'+sourceBar(m)+'</article>';
  }
  return '<article class="fusion fu-'+m.kind+(wide?' fu-wide':'')+'"><div class="fu-mast">'+head+(['hero','route'].includes(m.kind)?tabs:'')+'</div>'+
    (m.kind==='reader'?'<div class="fu-workspace">'+tabs+'<main>'+body+'</main></div>':(['hero','route'].includes(m.kind)?'':tabs)+'<main>'+body+'</main>')+
    (rest?'<aside class="fu-extras">'+rest+'</aside>':'')+
    (wide?'<footer>'+m.nodes.map(n=>fusionBtn(n)).join('')+'</footer>':'')+sourceBar(m)+'</article>';
}
function fusionPage(i){
  const pg=computeLayout()[i];if(!pg)return null;
  const index=Math.min(pages[i]||0,pg.length-1);
  return {m:fusionModel(pg[index]),pg,index,pack:pg[index]};
}
function fusionFocus(root){
  const a=document.activeElement;
  return root.contains(a)&&a.tagName==='BUTTON'?JSON.stringify(a.dataset):null;
}
function restoreFusion(root,key){
  if(key)Array.from(root.querySelectorAll('button')).find(b=>JSON.stringify(b.dataset)===key)?.focus({preventScroll:true});
}
function renderFusionBoards(){
  const root=$('#boards'),focusKey=fusionFocus(root);
  const all=computeLayout();
  $('#boardMeta').textContent=S.nodes.length+' CLI · 融合视图';
  $('#layoutStats').textContent=all.flat().length+' 页';
  $('#packInfo').textContent=($('#personaMode').value==='alabaster'?'480':'580')+'px 自适应卡 · 可展开阅读';$('#groupMode').value=S.group;$('#layoutPolicy').value=layoutPolicy;
  root.innerHTML=all.map((_,i)=>{
    const {m,pg,index}=fusionPage(i);
    return '<div class="boarditem"><div class="fu-frame">'+fusionFace(m,false)+'</div><div class="fu-controls">'+
      '<select aria-label="卡片布局" data-fu-mode="'+i+'"><option value="">自动 · '+fusionNames[m.suggested]+'</option>'+
      m.options.map(k=>'<option value="'+k+'" '+(fusionChoices.get(m.key)===k?'selected':'')+'>'+fusionNames[k]+'</option>').join('')+'</select><button data-fu-open="'+i+'">展开 ↗</button>'+
      (pg.length>1?'<button data-page="'+i+'" data-step="-1" '+(index===0?'disabled':'')+'>‹</button>'+(index+1)+'/'+pg.length+'<button data-page="'+i+'" data-step="1" '+(index+1===pg.length?'disabled':'')+'>›</button>':'')+'</div></div>';
  }).join('')||'<div class="empty-board">选择能力开始组合。</div>';
  personaEffects.wake();
  restoreFusion(root,focusKey);
  if(openFusion!==null)updateFusionPanel();
}
function updateFusionPanel(){
  const data=fusionPage(openFusion),panel=$('#fusionPanel');
  if(!data){panel.close();return}
  const slot=panel.querySelector('.fu-slot'),focusKey=fusionFocus(slot),y=panel.scrollTop;
  const scrolls=Array.from(slot.querySelectorAll('.fu-tabs')).map(el=>[el.scrollLeft,el.scrollTop]);
  slot.innerHTML=fusionFace(data.m,true);
  personaEffects.wake();
  slot.querySelectorAll('.fu-tabs').forEach((el,i)=>{if(scrolls[i])el.scrollTo(...scrolls[i])});
  panel.scrollTop=y;restoreFusion(slot,focusKey);
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.fuOpen!=null){
    openFusion=Number(b.dataset.fuOpen);updateFusionPanel();$('#fusionPanel').showModal();
  }
  if(b.hasAttribute('data-fu-close'))$('#fusionPanel').close();
  if(b.dataset.detail&&b.closest('#fusionPanel'))$('#fusionPanel').close();
});
$('#fusionPanel').addEventListener('close',()=>{const i=openFusion;openFusion=null;$('#fusionPanel .fu-slot').replaceChildren();$('#boards [data-fu-open="'+i+'"]')?.focus({preventScroll:true})});
$('#boards').addEventListener('change',e=>{
  if(e.target.dataset.fuMode==null)return;
  const {m}=fusionPage(Number(e.target.dataset.fuMode));fusionChoices.set(m.key,e.target.value);renderBoards();
});
$('#surfaceMode').addEventListener('change',()=>renderBoards());

const personaControl=$('#personaMode');
try{
  const saved=localStorage.getItem('composer-persona');
  if(Array.from(personaControl.options).some(opt=>opt.value===saved))personaControl.value=saved;
}catch{}
personaControl.addEventListener('change',()=>{
  try{localStorage.setItem('composer-persona',personaControl.value)}catch{}
  renderBoards();personaEffects.transition(personaControl.value);
});
function openPersonaRegion(el){
  if(el.closest('#fusionPanel'))$('#fusionPanel').close();
  showDetail(el.dataset.mvDetail);
}
document.addEventListener('click',e=>{
  const tab=e.target.closest('[data-sheet-tab]');
  if(tab){personaRender.sheet(tab.dataset.sheetTab,tab.dataset.nodeId);renderBoards();return}
  const region=e.target.closest('[data-mv-detail]');
  if(region&&!e.target.closest('button'))openPersonaRegion(region);
});
document.addEventListener('keydown',e=>{
  if(e.target.matches('[data-mv-detail]')&&['Enter',' '].includes(e.key)){e.preventDefault();openPersonaRegion(e.target)}
});
