import {join, dirname, basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {runtime} from './opencli.mjs';

// Short discovery cards. Native input schemas and columns are disclosed separately.
const labels={
  ...Object.fromEntries(globalThis.AtomicProtocol.publicTools().map(c=>[c.id,c.label])),
  'eastmoney.quote':'股票 行情 自选股 价格 美股 证券', 'eastmoney.kline':'股票 K线 走势 历史价格 图表',
  'eastmoney.index-board':'市场指数 大盘', 'yahoo-finance.quote':'雅虎股票报价',
  'google.news':'关键词搜索近期新闻报道 产品比较 评测 新闻进展 公司相关新闻 Google News', 'bbc.news':'国际新闻 头条', 'bbc.topic':'专题新闻栏目',
  'arxiv.search':'论文 文献 关键词检索','arxiv.recent':'研究 学术 arXiv 分类 最新论文 新发表文章',
  'arxiv.paper':'论文 详情 阅读摘要 作者 arXiv 编号','arxiv.author':'作者发表的论文',
  '12306.trains':'铁路 出发 到达 高铁 火车 班次 列车 时间','12306.train':'沿途停靠 经停 中途车站 列车时刻',
  '12306.stations':'查找火车站 站名','12306.price':'火车票价 席别',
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
    const texts=ids.slice(i,i+24).map(id=>labels[id]+' '+id);
    vectors.push(...(await embed(texts,{pooling:'mean',normalize:true})).tolist());
  }
  return {ids,embed,vectors,commands};
}
export async function discover(text){
  index??=buildIndex().catch(e=>{index=undefined;throw e});
  const {ids,embed,vectors,commands}=await index;
  const q=(await embed(text,{pooling:'mean',normalize:true})).data;
  const ranked=ids.map((id,i)=>({id,label:labels[id],score:vectors[i].reduce((sum,x,j)=>sum+x*q[j],0)})).sort((a,b)=>b.score-a.score);
  return {ranked,describe(id){const c=commands.get(id);return {id,readOnly:c.access==='read',browser:c.browser,inputs:c.args.map(a=>a.name),outputs:c.columns}}};
}
