import {join, dirname, basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {runtime} from './opencli.mjs';
import {includeRailSources} from './card-expressions.mjs';
import {journeys} from './site-journeys.mjs';
import {ask} from './gateway.mjs';
import {outputCandidates,missingOutputs} from './tool-outputs.mjs';

// Short discovery cards. Native input schemas and columns are disclosed separately.
export const labels={
  ...Object.fromEntries([...AtomicProtocol.publicTools(),...AtomicProtocol.lifestyleTools(),...AtomicProtocol.locationTools()].map(c=>[c.id,c.label])),
  'eastmoney.quote':'股票 行情 自选股 价格 美股 证券', 'eastmoney.kline':'股票 K线 走势 历史价格 图表',
  'eastmoney.index-board':'市场指数 大盘', 'yahoo-finance.quote':'雅虎财经 股票报价 外汇 汇率 货币换算 人民币 加元 美元 currency exchange rate。外汇 symbol 用基础币与报价币的 ISO 代码加 =X，例如人民币换加元为 CNYCAD=X，price 表示一单位基础币的报价。',
  'coingecko.exchanges':'CoinGecko 加密货币交易平台排名、交易量，不提供法币兑换汇率',
  'google.news':'关键词搜索近期新闻报道 产品比较 评测 新闻进展 公司相关新闻 Google News', 'bbc.news':'国际新闻 头条', 'bbc.topic':'专题新闻栏目',
  'arxiv.search':'论文 文献 关键词检索','arxiv.recent':'研究 学术 arXiv 分类 最新论文 新发表文章',
  'arxiv.paper':'论文 详情 阅读摘要 作者 arXiv 编号','arxiv.author':'作者发表的论文',
  '12306.trains':'按出发站、到达站、日期列车次余票。点一趟火车或高铁，所选记录为票价和经停提供内部编号及实际乘车区间。',
  '12306.train':'已选车次沿途停靠及经停站时刻，需要 12306.trains 的所选车次。',
  '12306.stations':'查找火车站 站名','12306.price':'查询所选车次各席别票价、二等座多少钱，需要 12306.trains 的所选记录。',
  'wttr.current':'城市 天气 温度 当前','wttr.forecast':'未来天气 预报',
  'github-trending.repos':'开源 项目 仓库 编程语言 热榜 GitHub','hackernews.search':'技术产品 评测 对比 如何评价 关键词搜索相关帖子 技术社区讨论 Hacker News',
  'hackernews.top':'技术社区 热门话题','douban.search':'豆瓣电影 搜索','douban.subject':'豆瓣影片详情',
  'imdb.search':'电影名称 找片 同名候选 影片搜索 IMDb','imdb.title':'影片 电影评分 详情 IMDb',
  'bilibili.search':'哔哩哔哩 视频 查找','bilibili.video':'B站 视频详情',
  'xiaohongshu.search':'小红书 笔记检索','xiaohongshu.note':'小红书 笔记详情',
  'npm.search':'npm JavaScript Node.js 软件包 关键词 检索 候选 JavaScript packages',
  'npm.package':'npm JavaScript 包元数据 许可证 维护者 最新版本 发布日期 npm registry metadata',
  'npm.downloads':'npm 软件包 最近一周 一个月 每日 逐日下载次数 趋势 daily download statistics',
  'crates.search':'Rust crates.io 包注册表 关键词 搜索 crate 库 候选',
  'crates.crate':'Rust crates.io 指定 crate 包详情 许可证 版本 下载总量 文档 仓库',
  'wikipedia.search':'维基百科 百科知识 消歧义 查找词条 Wikipedia',
  'wikipedia.summary':'百科词条 简介 摘要 概述 解释 概念 Wikipedia'
};
let index;
export function shortlist(ranked,limit){
  const rows=new Map(ranked.map(row=>[row.id,row]));
  return includeRailSources(rows.keys(),rows,limit).map(id=>rows.get(id));
}

export async function planRetrievalQueries(request,signal){
  const parameters={type:'object',properties:{queries:{type:'array',items:{type:'string'}}},required:['queries'],additionalProperties:false};
  const fn={type:'function',function:{name:'retrieval_queries',description:'提交一到四条不同的工具能力检索词',strict:true,parameters}};
  const reply=await ask('为本地只读工具目录分析用户需求。把需求改写成一到四条互补的能力检索词，每条只描述一个可以查数据的动作和载体，优先动宾短语，避免专名淹没工具用途。简单需求只给一条；复合需求拆出列表和点选后的读取。宽泛的资料汇总或攻略需求可以探索几种不同的信息来源，如百科、视频教程、图文笔记；仅作为候选。尊重用户指定或排除的来源。不要给答案、工具 ID、字段名或 Flow。', {request},[fn],signal,220);
  if(!Array.isArray(reply.args.queries))throw Error('检索词格式无效');
  return [...new Set(reply.args.queries.filter(q=>typeof q==='string').map(q=>q.trim()).filter(q=>q&&q!==request&&q.length<=100))].slice(0,4);
}

export const uses={
  'dianping.search':'按城市与类别挑选真实门店、餐厅或场馆；选中记录提供店名和来自来源的商圈。店名可检索该店的社区内容，place 供活动查询使用。',
  'ctrip.search':'按城市和类别找目的地、地标与门店，返回名称、城市和可能的经纬度。place 可绑定位置查询。',
  'xiaohongshu.download':'展示所选笔记的实拍照片、店内图片、原图集或视频，点击下载后显示媒体。需要笔记检索提供的真实 noteId。',
  'huodongxing.events':'按城市与活动名称关键词查活动，不接收门店或笔记标题作为位置。',
  'huodongxing.local-events':'按选中实体的位置和起止日期读取线下活动。接受 place、date、dateTo，原生来源活动行。优先可核实距离，然后同区、同城，卡片标明范围。',
  'bilibili.search':'B站 哔哩哔哩 按关键词搜索视频教程 游戏攻略 视频列表',
  'bilibili.video':'哔哩哔哩 B站 读取选中视频详情 标题 封面',
  'xiaohongshu.search':'小红书 按关键词搜索图文笔记 攻略合集 经验分享',
  'xiaohongshu.note':'小红书所选笔记的文字、作者与统计。此命令不返回照片；需要实拍原图用下载命令',
  'wikipedia.search':'中文维基百科 搜索地区或主题词条列表',
  'wikipedia.page':'维基百科 根据词条标题读取页面全文'
};
const segmenter=new Intl.Segmenter('zh',{granularity:'word'});
const words=s=>new Set([...segmenter.segment(s.toLowerCase())].filter(p=>p.isWordLike).map(p=>p.segment));
const journeyWords=new Map(Object.values(journeys).map(j=>[j.id,words([j.type,j.label,j.example[0],j.en,j.site].join(' '))]));
const journeyIdf=new Map();
for(const terms of journeyWords.values())for(const term of terms)journeyIdf.set(term,(journeyIdf.get(term)||0)+1);
function lexicalJourney(query,id){
  const terms=journeyWords.get(id);
  let total=0,matched=0;
  for(const term of words(query)){
    if(term.length<2||!journeyIdf.has(term))continue;
    const weight=Math.log1p(journeyWords.size/journeyIdf.get(term));
    total+=weight;if(terms.has(term))matched+=weight;
  }
  return total?matched/total:0;
}
const vocabulary=new Map(Object.entries(labels).map(([id,label])=>[id,words([id,label,uses[id]].join(' '))]));
const frequency=new Map();
for(const terms of vocabulary.values())for(const term of terms)frequency.set(term,(frequency.get(term)||0)+1);

export function rankIntent(query,ranked){
  const weights=[...words(query)].filter(t=>frequency.has(t)).map(t=>[t,Math.log1p(vocabulary.size/frequency.get(t))]);
  const total=weights.reduce((sum,[,w])=>sum+w,0);
  if(!total)return ranked;
  return ranked.map(row=>{
    const terms=vocabulary.get(row.id);
    const matched=weights.reduce((sum,[t,w])=>sum+(terms?.has(t)?w:0),0);
    return {...row,score:row.score+0.45*matched/total};
  }).sort((a,b)=>b.score-a.score);
}

// Keep the entire baseline. Each additional intent can add at most two candidates.
export function fuseRankings([raw,...facets],limit){
  const hits=new Map(shortlist(raw,limit).map(row=>[row.id,row]));
  for(const ranked of facets)for(const row of shortlist(ranked,2))if(!hits.has(row.id))hits.set(row.id,row);
  return [...hits.values()];
}
async function buildIndex(){
  const {commands}=await runtime();
  const module=process.env.MINILM_RUNTIME_DIR
    ? await import(pathToFileURL(join(process.env.MINILM_RUNTIME_DIR,'src/transformers.js')))
    : await import('@xenova/transformers');
  module.env.allowRemoteModels=false;
  if(!process.env.MINILM_MODEL_DIR)throw Error('需要配置 MINILM_MODEL_DIR');
  module.env.localModelPath=dirname(process.env.MINILM_MODEL_DIR);
  const embed=await module.pipeline('feature-extraction',basename(process.env.MINILM_MODEL_DIR),{local_files_only:true,quantized:true});
  const ids=[...commands.keys()];
  const vectors=[];
  for(let i=0;i<ids.length;i+=24){
    const texts=ids.slice(i,i+24).map(id=>[labels[id],id,uses[id]].filter(Boolean).join(' '));
    vectors.push(...(await embed(texts,{pooling:'mean',normalize:true})).tolist());
  }
  const sites=[...new Set(ids.map(id=>id.split('.')[0]))];
  const siteText=sites.map(site=>{
    const members=ids.filter(id=>id.startsWith(site+'.'));
    const examples=members.map(id=>labels[id]||commands.get(id).description);
    return [site,siteNames[site],...new Set(examples)].filter(Boolean).join(' ').slice(0,450);
  });
  const siteVectors=(await embed(siteText,{pooling:'mean',normalize:true})).tolist();
  const activeJourneys=Object.values(journeys).filter(j=>j.tools.every(id=>commands.get(id)?.access==='read'));
  const descriptions=activeJourneys.flatMap(j=>[j.label+'。'+j.example[0],j.en]);
  const journeyVectors=descriptions.length?(await embed(descriptions,{pooling:'mean',normalize:true})).tolist():[];
  return {ids,embed,vectors,commands,sites,siteVectors,activeJourneys,journeyVectors};
}
const siteNames={xiaohongshu:'小红书 rednote 图文 探店 实拍 笔记',bilibili:'B站 哔哩哔哩 哔站 视频',dianping:'大众点评 挑选餐馆 城市门店 商家 咖啡厅',huodongxing:'活动行 城市周末线下活动 时间地点',ctrip:'携程 旅游 地点 酒店'};
// Detail and replies both consume the selected search record at these sources.
const discussionPaths=[
  ['xiaohongshu.search','xiaohongshu.note','xiaohongshu.comments'],
  ['bilibili.search','bilibili.video','bilibili.comments'],
  ['youtube.search','youtube.video','youtube.comments']
];
function dot(v,q){return v.reduce((sum,x,j)=>sum+x*q[j],0)}
function toolRanking({ids,commands,vectors},q,allowed){
  const ranked=[];
  ids.forEach((id,i)=>{if(!allowed||allowed.has(id.split('.')[0]))ranked.push({id,label:labels[id],score:dot(vectors[i],q)})});
  ranked.sort((a,b)=>b.score-a.score);
  return {ranked,describe(id){const c=commands.get(id);return {id,description:uses[id]||c.description,readOnly:c.access==='read',browser:c.browser,inputs:c.args.map(a=>a.name),outputs:c.columns}}};
}
export async function discoverBySite(texts,needs=[],questions=[]){
  index??=buildIndex().catch(e=>{index=undefined;throw e});
  const db=await index,qs=(await db.embed(texts,{pooling:'mean',normalize:true})).tolist();
  const scores=qs.map(q=>db.sites.map((site,i)=>({site,score:dot(db.siteVectors[i],q)})).sort((a,b)=>b.score-a.score));
  const allowed=new Set();
  for(const site of db.sites){
    const aliases=[site,...(siteNames[site]?.split(' ').slice(0,1)||[]),...({bilibili:['哔哩哔哩','哔站','b 站'],youtube:['油管'],xiaohongshu:['rednote'],arxiv:['arxiv'],crates:['crates.io']}[site]||[])];
    if(aliases.some(s=>texts[0].toLowerCase().includes(s.toLowerCase())))allowed.add(site);
  }
  const namedSites=[...allowed];
  scores.forEach((rank,i)=>rank.slice(0,i===0?5:2).forEach(r=>allowed.add(r.site)));
  // Preserve requested modalities even when their only provider has a low site score.
  for(const group of outputCandidates(needs,db.ids)){
    const providers=group.ids.map(id=>id.split('.')[0]);
    if(!providers.some(s=>allowed.has(s)))allowed.add(scores[0].find(r=>providers.includes(r.site)).site);
  }
  const branches=questions.map((item,i)=>{
    const preferred=item.sources.map(s=>s.site).filter(s=>db.sites.includes(s));
    const sites=[...new Set([...preferred,...scores[i+1].slice(0,2).map(r=>r.site)])];
    sites.forEach(site=>allowed.add(site));
    const ranked=rankIntent(item.capability,toolRanking(db,qs[i+1],new Set(sites)).ranked);
    const tools=[...new Set([...preferred.flatMap(site=>ranked.filter(r=>r.id.startsWith(site+'.')).slice(0,3).map(r=>r.id)),...ranked.slice(0,4).map(r=>r.id)])];
    const paths=item.evidence==='firsthand'?discussionPaths.filter(path=>preferred.includes(path[0].split('.')[0])&&path.every(id=>db.commands.has(id))):[];
    return {...item,sites,tools:[...new Set([...tools,...paths.flat()])],paths};
  });
  const groups=outputCandidates(needs,db.ids);
  const journeyRanks=qs.map((q,k)=>db.activeJourneys.map((j,i)=>({
    id:j.id,site:j.site,type:j.type,label:j.label,score:Math.min(1,(namedSites.includes(j.site)?0.10:0)+(k===0&&groups.length?(missingOutputs(groups,j.tools).length?-0.12:0.12):0)+0.85*Math.max(dot(q,db.journeyVectors[2*i]),dot(q,db.journeyVectors[2*i+1]))+0.15*lexicalJourney(texts[k],j.id))
  })).sort((a,b)=>b.score-a.score));
  const matched=new Map();
  for(const rank of journeyRanks){
    for(const hit of rank.slice(0,3)){
      if(hit.score<0.42||hit.score<rank[0].score-0.13)continue;
      if(!matched.has(hit.id)||matched.get(hit.id).score<hit.score)matched.set(hit.id,hit);
    }
  }
  const cujs=[...matched.values()].sort((a,b)=>b.score-a.score).slice(0,5);
  for(const j of cujs)allowed.add(j.site);
  return {sites:[...allowed],namedSites,branches,cujs,journeyRanks,results:qs.map((q,i)=>toolRanking(db,q,i&&branches[i-1]?new Set(branches[i-1].sites):allowed))};
}
export async function discover(text){
  index??=buildIndex().catch(e=>{index=undefined;throw e});
  const db=await index,q=(await db.embed(text,{pooling:'mean',normalize:true})).data;
  return toolRanking(db,q);
}
