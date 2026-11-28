'use strict';

// Results and browser-session data are intentionally kept out of saved plans.
let liveMode=false, liveAvailable=false, liveDialog='', pendingLive=0;
const liveEntries=new Map();
const selections=new Map();
let slotQueues=new Map(),slotFingerprint='';
function graphFingerprint(){return JSON.stringify([S.nodes.map(n=>[n.id,n.args]),S.links])}
function installCandidates(slots){
  slotQueues=new Map(Object.entries(slots||{}).filter(([id,list])=>Array.isArray(list)&&list[0]===id)
    .map(([id,list])=>[id,list.slice(1,3).filter(x=>Object.hasOwn(C,x))]));
  slotFingerprint=graphFingerprint();
}
function activateCandidate(entry){
  if(entry.controller.signal.aborted||liveEntries.get(entry.id)!==entry||graphFingerprint()!==slotFingerprint)return false;
  const queue=slotQueues.get(entry.id)||[],next=queue.find(id=>!S.nodes.some(n=>n.id===id));
  if(!next)return false;
  const nodes=S.nodes.map(node=>node.id===entry.id?{...node,id:next,selected:0}:node);
  const links=S.links.map(e=>({...e,from:e.from===entry.id?next:e.from,to:e.to===entry.id?next:e.to}));
  const intent=fusionIntent.get(S);
  try{S=validatePlan({...S,nodes,links})}catch{return false}
  if(intent)fusionIntent.set(S,intent);
  if(focus===entry.id)focus=next;
  if(liveDialog===entry.id)liveDialog=next;
  invalidateLive(entry.id);selections.delete(entry.id);
  slotQueues.delete(entry.id);slotQueues.set(next,queue.slice(queue.indexOf(next)+1));slotFingerprint=graphFingerprint();
  $('#plannerStatus').textContent+=' · '+entry.id+' 读取失败，切换至 '+next;
  render();
  return true;
}
// Successful reads are scoped to this tab. Active cards keep their displayed snapshot.
const recentReads=new Map();
function retentionMs(id){
  if(/^(eastmoney|yahoo-finance)\.|^12306\.(trains|price)$/.test(id))return 10000;
  if(/\.(video|paper|summary|subject|title|note|package|crate)$/.test(id))return 300000;
  return 60000;
}
function recallRead(cacheKey){
  const value=recentReads.get(cacheKey);
  if(!value)return;
  if(performance.now()>=value.expires){recentReads.delete(cacheKey);return}
  return value;
}
function rememberRead(entry){
  if(!entry.rows.length||liveEntries.get(entry.id)!==entry||entry.controller.signal.aborted)return;
  recentReads.delete(entry.cacheKey);
  if(recentReads.size>=64)recentReads.delete(recentReads.keys().next().value);
  recentReads.set(entry.cacheKey,{rows:entry.rows,scopeLabel:entry.scopeLabel,totalRows:entry.totalRows,at:entry.at,expires:performance.now()+Math.max(0,retentionMs(cliToolId(entry.id))-Math.max(0,Date.now()-(Date.parse(entry.at)||Date.now())))});
}
function resetLive(){
  for(const entry of liveEntries.values())entry.controller.abort();
  liveEntries.clear();selections.clear();slotQueues.clear();liveDialog='';
}
const refreshReads=new Set();
function invalidateLive(id){
  liveEntries.get(id)?.controller.abort();liveEntries.delete(id);
}
function recordKey(r){
  if(r?.displayTitle)return JSON.stringify([r.url,r.id||r.qid||r.identifier,r.version,r.date,r.displayTitle]);
  if(r?.train_no)return JSON.stringify([r.train_no,r.from,r.to,r.date]);
  return r?.imdbId||r?.id||r?.symbol||r?.url||r?.code||r?.day||r?.date||r?.title||r?.displayTitle||r?.name||r?.seat}
function selectLive(id,index){
  const r=results[id]?.[index];
  if(r)selections.set(id,{key:recordKey(r),query:liveEntries.get(id)?.key});
}
const downloadCommands=new Set(['bilibili.download','xiaohongshu.download','xiaoyuzhou.download']);
function evaluateLive(){
  const needed=new Set();
  results={};effective={};status={};
  for(const id of topological(S.nodes,S.links)){
    const node=S.nodes.find(n=>n.id===id), args={...node.args};
    let waiting=false;
    for(const edge of S.links.filter(e=>e.to===id)){
      const upstream=S.nodes.find(n=>n.id===edge.from);
      const row=results[edge.from]?.[upstream.selected];
      const value=row?.[edge.field];
      const unconfirmed=cliToolId(edge.from)==='imdb.search'&&cliToolId(edge.to)==='imdb.title'&&
        (!row||selections.get(edge.from)?.key!==recordKey(row)||selections.get(edge.from)?.query!==liveEntries.get(edge.from)?.key);
      if(value==null||value===''||unconfirmed){waiting=true;continue}
      // A Wikipedia title belongs to the language edition that returned it.
      if(cliToolId(id)==='wikipedia.page'&&edge.param==='title'&&cliToolId(edge.from)==='wikipedia.search'&&edge.field==='title'){
        args.lang=effective[edge.from].lang;
      }
      if(cliToolId(id)==='xiaohongshu.search'&&edge.param==='keyword'&&row.place&&!edge.prefix&&!edge.suffix){
        args.place=row.place;
        if(S.links.some(l=>l.from===id&&cliToolId(l.to)==='xiaohongshu.download'&&l.param==='note-id'))args.verifyPhotos=true;
      }
      args[edge.param]=edge.prefix||edge.suffix?edge.prefix+value+edge.suffix:String(value);
    }
    effective[id]=args;results[id]=[];
    if(waiting){status[id]='blocked';continue}
    const key=JSON.stringify(Object.keys(args).sort().map(name=>[name,args[name]]));needed.add(id);
    let entry=liveEntries.get(id);
    if(!entry||entry.key!==key){
      if(entry){invalidateLive(id);node.selected=0;selections.delete(id)}
      const cacheKey=cliToolId(id)+'|'+key,saved=recallRead(cacheKey);
      entry={key,cacheKey,args,id,controller:new AbortController(),state:saved?'ready':'queued',
        rows:saved?.rows||[],scopeLabel:saved?.scopeLabel,totalRows:saved?.totalRows,at:saved?.at,cached:!!saved,refresh:refreshReads.delete(id)};
      if(downloadCommands.has(cliToolId(id))&&!saved&&!entry.refresh){entry.state='blocked';entry.error='打开详情，点击「下载并预览」读取媒体。'}
      liveEntries.set(id,entry);
    }
    status[id]=entry.state==='queued'?'loading':entry.state;
    results[id]=entry.rows;
    if(entry.rows.length){
      const saved=selections.get(id);
      const index=saved?.query===key?entry.rows.findIndex(r=>recordKey(r)===saved.key):-1;
      node.selected=index>=0?index:Math.min(node.selected,entry.rows.length-1);
    }
  }
  for(const id of liveEntries.keys())if(!needed.has(id))invalidateLive(id);
  for(const entry of liveEntries.values()){
    if(pendingLive>=4)break;
    if(entry.state==='queued')void fetchLive(entry);
  }
}
async function fetchLive(entry){
  pendingLive++;entry.state='loading';
  try{
    const res=await fetch('/api/opencli/run',{method:'POST',headers:{'Content-Type':'application/json'},signal:entry.controller.signal,body:JSON.stringify({id:cliToolId(entry.id),args:entry.args,refresh:entry.refresh})});
    const data=await res.json();
    if(data.searchAttempts)entry.scopeLabel=data.searchAttempts.map(a=>a.query+'（'+(a.error?'失败':a.count+' 条')+'）').join(' → ')+(data.rewriteWarning?' · '+data.rewriteWarning:'');
    if(!res.ok){
      if(/code:\s*EMPTY_RESULT\b/.test(data.error)){
        entry.state='empty';
        return;
      }
      if(res.status===502&&!/auth|login|登录|permission|forbidden|captcha|验证码|rate.limit|429/i.test(data.error||'')&&activateCandidate(entry))return;
      if(/code:\s*BROWSER_CONNECT\b/.test(data.error))throw Error('OpenCLI 浏览器桥接未连接。请启用 Chrome 中的 OpenCLI 扩展后重新读取。');
      throw Error(data.error||'读取失败');
    }
    entry.scopeLabel=data.scopeLabel||entry.scopeLabel;entry.rows=data.rows;entry.totalRows=data.totalRows;entry.at=data.fetchedAt;entry.cached=data.cache==='hit'||data.cache==='joined';entry.state=data.rows.length?'ready':'empty';
    rememberRead(entry);
  }catch(e){entry.error=e.message;entry.state='error'}
  finally{
    pendingLive--;
    if(liveMode){
      evaluateLive();renderBoards();renderGallery();
      // Preserve uncommitted edits while sibling requests finish.
      if(!document.activeElement?.matches('#inspector input:not(:disabled),#inspector select'))renderInspector();
      if(liveDialog&&$('#dialogRoot .live-dialog'))renderLiveDetail(liveDialog,false);
    }
  }
}
function presetForMode(key){
  const preset=clone(presets[key]);
  if(liveMode&&key==='media'){
    preset.nodes.splice(1,0,n('imdb.search'));
    preset.links=preset.links.filter(e=>e.to!=='imdb.title');
    preset.links.push(l('douban.search','title','imdb.search','query'),l('imdb.search','imdbId','imdb.title','id'));
  }
  return preset;
}
const fieldValue=v=>v==null||v===''?'—':String(v);
const fxAmounts=new WeakMap();
function fxResult(amount,rate,currency){
  const value=Number(amount)*rate;
  return amount!==''&&Number(amount)>=0&&Number.isFinite(value)?'≈ '+value.toLocaleString('zh-CN',{maximumFractionDigits:2})+' '+currency:'—';
}
function fxCalculator(node,row){
  if(!liveMode||cliToolId(node.id)!=='yahoo-finance.quote'||!row)return '';
  const pair=/^([A-Z]{3})([A-Z]{3})=X$/.exec(row.symbol||'');
  if(!pair||row.currency&&row.currency!==pair[2])return '';
  const rate=Number(row.price);
  if(!Number.isFinite(rate)||rate<=0)return '<p>来源未返回可换算的正汇率。</p>';
  const aliases={CNY:'人民币|CNY',CAD:'加元|加拿大元|CAD',USD:'美元|美金|USD',EUR:'欧元|EUR',JPY:'日元|JPY',HKD:'港元|港币|HKD',GBP:'英镑|GBP'};
  const intent=fusionIntent.get(S)||'',currency='(?:'+(aliases[pair[1]]||pair[1])+')';
  const number='([0-9][0-9,]*(?:\\.[0-9]+)?)\\s*(万|千)?';
  const match=intent.match(new RegExp(number+'\\s*'+currency,'i'))||intent.match(new RegExp(currency+'\\s*'+number,'i'));
  const initial=match?String(Number(match[1].replaceAll(',',''))*({万:10000,千:1000}[match[2]]||1)):'1';
  const saved=fxAmounts.get(node),amount=saved?.symbol===row.symbol?saved.amount:initial;
  return '<div class="fx-calculator" data-instance="'+esc(node.id)+'" data-fx-symbol="'+esc(row.symbol)+'" data-rate="'+rate+'" data-currency="'+pair[2]+'"><small>1 '+pair[1]+' ≈ '+rate+' '+pair[2]+' · 按来源报价估算</small><label>'+pair[1]+' 金额 <input type="number" min="0" step="any" inputmode="decimal" data-fx-amount value="'+esc(amount)+'"></label><output>'+esc(fxResult(amount,rate,pair[2]))+'</output></div>';
}
document.addEventListener('input',e=>{
  if(!e.target.matches('[data-fx-amount]'))return;
  const box=e.target.closest('.fx-calculator'),node=S.nodes.find(n=>n.id===box.dataset.instance);
  if(!node)return;
  const amount=e.target.value;
  fxAmounts.set(node,{symbol:box.dataset.fxSymbol,amount});
  document.querySelectorAll('.fx-calculator').forEach(el=>{
    if(el.dataset.instance!==box.dataset.instance||el.dataset.fxSymbol!==box.dataset.fxSymbol)return;
    if(el!==box)el.querySelector('input').value=amount;
    el.querySelector('output').textContent=fxResult(amount,Number(el.dataset.rate),el.dataset.currency);
  });
});
function liveSummary(id,r){
  switch(C[id].kind){
    case 'public':return [r.displayTitle,r.facts||r.description||r.summary||r.author||r.date,r.url];
    case 'package':return cliToolId(id)==='npm.downloads'
      ? [r.day,r.downloads+' 次下载',r.package] : [r.name,r.latestVersion||r.version,r.license||r.description];
    case 'wiki':return [r.title,r.extract||r.snippet||r.description];
    case 'quote':case 'index':return [r.symbol||r.code,r.price,r.changePercent==null?'':String(r.changePercent).replace(/%$/,'')+'%',r.name];
    case 'chart':return [r.symbol,r.close,r.date];
    case 'trains':return [r.code,r.departure+' → '+r.arrival,r.from+' → '+r.to];
    case 'fare':return [r.seat,r.price,r.currency];
    case 'weather':case 'forecast':return [r.location,r.temperature==null?'—':r.temperature+'°C',r.condition,r.date];
    case 'stations':case 'stops':return [r.name||r.station,r.code||r.time,r.city];
    default:return [r.title||r.id,r.author||r.source||r.creator||r.language||r.year,r.rating!=null?'★ '+r.rating:r.stars!=null?'★ '+r.stars:r.published||r.date||r.description];
  }
}
function artworkURL(row){
  for(const value of [row?.thumbnail,row?.poster,row?.cover,row?.image,row?.image_url,row?.artworkUrl100,row?.coverUrl,row?.image?.original,row?.images?.[0]?.url]){
    if(typeof value!=='string')continue;
    const raw=value.trim();
    const url=raw.startsWith('/api/opencli/media/')?assetURL(raw):URL.parse(raw.startsWith('//')?'https:'+raw:raw);
    if(!url||!['https:','http:'].includes(url.protocol)||url.username||url.password)continue;
    if(url.protocol==='http:'&&/(^|\.)hdslb\.com$/i.test(url.hostname))url.protocol='https:';
    return url.href;
  }
}
function liveArtwork(id,row){
  const own=artworkURL(row);
  if(!own&&cliToolId(id)==='xiaohongshu.download'&&row.video_url){
    // Mixed-media posts supply stills in sibling rows of this same native read.
    const still=results[id]?.map(artworkURL).find(Boolean);
    if(still)return still;
  }
  const bv=row.id||row.bvid;
  if(own||!id.startsWith('bilibili.')||!bv)return own;
  for(const edge of S.links){
    if(edge.from!==id||!['id','bvid'].includes(edge.field)||cliToolId(edge.to)!=='bilibili.video'||edge.param!=='id'||status[edge.to]!=='ready')continue;
    const video=results[edge.to]?.[0];
    if(video?.id===bv)return artworkURL(video);
  }
}
function liveTile(node){
  const id=node.id,rows=results[id]||[],state=status[id],entry=liveEntries.get(id);
  const label=C[id].label;
  if(state!=='ready'||!rows.length){
    const msg={loading:'读取中…',blocked:cliToolId(id)==='imdb.title'?'请先选定影片':'等待上游字段',empty:'暂无结果',error:'读取失败'}[state]||'读取中…';
    return tileTop(label)+title(msg)+footer(entry?.error||'OpenCLI');
  }
  const r=rows[node.selected]||rows[0], [head,value,sub,more]=liveSummary(id,r);
  const numeric=['quote','index','weather','forecast','fare','trains','chart'].includes(C[id].kind);
  const lines=numeric?tileTop(head)+metric(fieldValue(value))+footer(sub||more):tileTop(label)+title(fieldValue(head))+footer(value||sub);
  if(cliToolId(id)==='12306.trains'){
    const route=r.from+' → '+r.to;
    const list=node.size==='2x2'?rows.slice(0,3).map((train,i)=>
      mini(id,i,train.code,train.to,node.selected)).join(''):'';
    return tileTop(r.code)+title(r.departure+' → '+r.arrival)+footer(route)+list;
  }
  if(cliToolId(id)==='12306.price'){
    const standard=rows.find(row=>row.seat==='二等座');
    const options=node.size==='2x2'?rows:[r,standard].filter((row,i,all)=>row&&all.indexOf(row)===i);
    return tileTop('席别票价')+options.map(row=>'<div class="live-fare"><span>'+esc(row.seat)+
      '</span><b>'+esc(row.currency==='CNY'?'¥':row.currency||'')+esc(row.price)+'</b></div>').join('');
  }
  if(cliToolId(id)==='npm.downloads'&&rows.length>1){
    const days=rows.slice().sort((a,b)=>String(a.day).localeCompare(String(b.day)));
    const values=days.map(d=>Number(d.downloads));
    if(values.every(Number.isFinite)){
      const latest=days.at(-1);
      return tileTop(days.length+'日下载量')+title(latest.package)+spark(values,'每日下载量走势')+
        footer(latest.day+' · '+Number(latest.downloads).toLocaleString());
    }
  }
  const excerpt=cliToolId(id)==='wikipedia.summary'?r.extract:cliToolId(id)==='arxiv.paper'?r.abstract:'';
  if(excerpt&&node.size==='2x2'){
    return tileTop(label)+title(head)+'<div class="live-excerpt">'+esc(excerpt)+'</div>';
  }
  const artwork=liveArtwork(id,r);
  if(artwork){
    const face='<div class="live-media-face"><img class="live-media-cover" data-pending-src="'+esc(artwork)+'" alt="" referrerpolicy="no-referrer" decoding="async"><div class="live-media-copy">'+lines+'</div></div>';
    return face+(node.size==='2x2'&&rows.length>1?rows.slice(0,3).map((row,i)=>mini(id,i,short(liveSummary(id,row)[0],14),'›',node.selected)).join(''):'');
  }
  if(node.size!=='2x2')return lines;
  if(cliToolId(id)==='eastmoney.kline'&&r.values?.length)return tileTop(r.symbol,'走势')+spark(r.values,'收盘价走势')+metric(r.close)+footer(r.date);
  return lines+(rows.length>1?rows.slice(0,3).map((row,i)=>mini(id,i,short(liveSummary(id,row)[0],14),'›',node.selected)).join(''):footer(more||sub));
}
document.addEventListener('error',event=>{
  if(event.target.matches?.('img.live-media-cover,img.fu-cover'))event.target.hidden=true;
},true);
function renderLiveDetail(id,setFocus=true){
  const node=S.nodes.find(n=>n.id===id);if(!node)return;
  liveDialog=id;const entry=liveEntries.get(id),rows=results[id]||[],selected=rows[node.selected];
  const url=selected?.url&&URL.parse(selected.url);
  const mediaEdge=downloadCommands.has(cliToolId(id))&&S.links.find(e=>e.to===id);
  const sourceNode=mediaEdge&&S.nodes.find(n=>n.id===mediaEdge.from);
  const sourceRow=sourceNode&&results[sourceNode.id]?.[sourceNode.selected];
  const mediaCaption=sourceRow?.matchLabel?[sourceRow.matchLabel,sourceRow.title].join(' · '):'';
  const artwork=selected&&liveArtwork(id,selected);
  const media=selected?(playableAsset(selected)||(artwork?'<img class="live-detail-cover" data-pending-src="'+esc(artwork)+'" alt="" referrerpolicy="no-referrer">':'')):'';
  const link=url&&['https:','http:'].includes(url.protocol)?'<a rel="noopener noreferrer" target="_blank" href="'+esc(url.href)+'">打开来源</a>':'';
  const gallery=rows.length>1&&rows.every(r=>artworkURL(r));
  const article=cliToolId(id)==='wikipedia.page'?selected?.extract:cliToolId(id)==='xiaohongshu.note'&&selected?(selected.content||'原笔记未提供正文。'):'';
  const choices=gallery?'<div class="live-filmstrip" aria-label="切换图片">'+rows.map((r,i)=>
    '<button data-detail-select="'+esc(id)+'" data-index="'+i+'" aria-label="选择第 '+(i+1)+' 张图片" aria-pressed="'+(node.selected===i)+'"><img alt="" referrerpolicy="no-referrer" data-pending-src="'+esc(artworkURL(r))+'"></button>'
  ).join('')+'</div>':rows.map((r,i)=>'<button class="row '+(node.selected===i?'selected':'')+'" style="width:100%;text-align:left" data-detail-select="'+esc(id)+'" data-index="'+i+'">'+esc(liveSummary(id,r).filter(v=>v!=null&&v!=='').join(' · '))+'</button>').join('');
  const info=entry?.error||({blocked:cliToolId(id)==='imdb.title'?'请先在 IMDb 搜索结果中选定影片，或绑定真实 IMDb ID。':'等待上游提供有效字段。',empty:'来源返回空结果。',loading:'正在调用 OpenCLI…'}[status[id]]||'');
  $('#dialogRoot').innerHTML='<div class="dialog-backdrop" data-dismiss="1"><div class="dialog live-dialog" role="dialog" aria-modal="true"><div class="dialog-head"><div>'+tileTop('OpenCLI',id)+'<h2>'+esc(C[id].label)+'</h2></div><button data-close="1">关闭</button></div><p>'+esc(entry?.at?(entry.cached?'缓存 · 采集于 ':'采集于 ')+new Date(entry.at).toLocaleString():info)+'</p>'+
    fxCalculator(node,selected)+(entry?.totalRows>rows.length?'<p>显示前 '+rows.length+' 条，共 '+entry.totalRows+' 条。</p>':'')+
    (entry?.scopeLabel||mediaCaption?'<p>'+esc(entry.scopeLabel||mediaCaption)+'</p>':'')+media+(article?'<h3>'+esc(selected.title)+'</h3><article class="wiki-fulltext">'+esc(article)+'</article>':choices)+
    (selected?link+'<details><summary>选中记录</summary><pre>'+esc(JSON.stringify(selected,null,2))+'</pre></details>':'')+'<button data-refresh-live="'+esc(id)+'">'+(downloadCommands.has(cliToolId(id))?'下载并预览':'重新读取')+'</button></div></div>';
  if(setFocus)$('#dialogRoot button')?.focus();
}
function updateModeButton(){
  $('#plannerForm').hidden=!liveMode;
  const btn=$('#dataMode');btn.textContent=liveMode?'真实 · OpenCLI':'模拟运行';btn.disabled=!liveAvailable;
  btn.title=liveAvailable?'切换真实与模拟数据':'此入口使用离线数据';
}
async function initDataMode(){
  if(location.protocol==='file:'){updateModeButton();return}
  try{const r=await fetch('/api/opencli/status');if(r.ok){const api=await r.json();if(api.commands?.length){liveAvailable=true;liveMode=true}
    const opt=$('#plannerMode option[value=flow]');if(opt&&api.flow){opt.hidden=false;opt.disabled=false;opt.selected=true}}}catch{}
  updateModeButton();if(liveMode)render();
}
$('#dataMode').addEventListener('click',()=>{
  recentReads.clear();resetLive();closeDetail();liveMode=!liveMode;effective={};if(!liveMode&&mindActive()){$('#plannerMode').value='flow';showMindMode()}
  if(S.preset==='media')$('#presets [data-preset="media"]').click();
  updateModeButton();render();
});
document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-refresh-live]');if(!btn)return;
  recentReads.delete(liveEntries.get(btn.dataset.refreshLive)?.cacheKey);
  refreshReads.add(btn.dataset.refreshLive);invalidateLive(btn.dataset.refreshLive);render();renderLiveDetail(btn.dataset.refreshLive);
});
