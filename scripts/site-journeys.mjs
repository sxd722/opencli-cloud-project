import '../dist/atomic-protocol.js';
import '../dist/atomic-flow.js';
import {siteComponents} from './site-components.mjs';

const catalog=AtomicProtocol.manifest(), contracts=new Map(catalog.map(c=>[c.id,c]));
// Each reader follows the selected record of the first command. Literals come from the request.
const definitions=[
  ['xhs_read','社区图文','小红书搜索笔记，选一篇读正文','在小红书翻攻略然后打开一篇看全文','Search RedNote posts and read a selected note','xiaohongshu.search xiaohongshu.note'],
  ['xhs_media','社区图文','小红书搜索笔记，查看实拍原图','找小红书打卡笔记看实拍照片和图集','Find RedNote photos and open the original images','xiaohongshu.search xiaohongshu.download'],
  ['xhs_discuss','社区图文','小红书读笔记正文和评论','看小红书作者怎么说以及评论区反馈','Read a RedNote post and its reader comments','xiaohongshu.search xiaohongshu.note xiaohongshu.comments'],
  ['bili_watch','视频','B站搜索并播放所选视频','在哔哩哔哩找教程点一个看视频','Find a Bilibili video and play the selected result','bilibili.search bilibili.video'],
  ['yt_watch','视频','YouTube 搜索并打开视频','油管找一个视频点进去看','Search YouTube and watch a video','youtube.search youtube.video'],
  ['yt_discuss','视频','YouTube 搜视频并看评论','看油管视频和观众留言反馈','Find YouTube videos and read viewer comments','youtube.search youtube.video youtube.comments'],
  ['rail_fares','交通','高铁查余票、票价和经停','查乘车日期的列车班次，点一趟看席别价格和沿途站','Find trains for a route and date then check ticket prices and stops','12306.trains 12306.price 12306.train'],
  ['local_shop','本地生活','大众点评搜门店并看详情','在点评找一家餐馆，选中门店看地址和店铺信息','Find restaurants or cafes on Dianping and view a branch','dianping.search dianping.shop'],
  ['hotel_dates','住宿','携程按日期和城市找酒店','查出行期间在目的地可以住哪些酒店','Find Ctrip hotels in a city between check-in and check-out dates','ctrip.hotel-search'],
  ['arxiv_read','学术','arXiv 搜论文并阅读摘要','按研究主题找几篇论文，点开一篇精读摘要','Find arXiv papers by research topic and read the abstract','arxiv.search arxiv.paper'],
  ['npm_inspect','开发工具','npm 找包并查看版本与许可证','在 npm 找 JavaScript 库，看所选包的授权和当前版本','Find npm packages and inspect a package version and license','npm.search npm.package'],
  ['crate_inspect','开发工具','crates.io 找 Rust 库并查看包详情','搜索 Rust crate 看版本许可证和仓库','Search Rust crates and inspect package metadata','crates.search crates.crate'],
  ['douban_film','影视','豆瓣搜电影并查看评分简介','在豆瓣搜电影，点选影片看介绍','Find a film on Douban and view its rating and synopsis','douban.search douban.subject'],
  ['bili_discuss','视频','B站搜视频、看详情和评论','查哔哩哔哩视频，看弹幕以外的评论区留言','Find a Bilibili video and read viewer replies','bilibili.search bilibili.video bilibili.comments'],
  ['podcast_episodes','播客','Apple Podcasts 搜节目并查看单集','苹果播客找一个节目，打开节目单集列表','Find a show on Apple Podcasts and browse episodes','apple-podcasts.search apple-podcasts.episodes'],
  ['quote_chart','财经','东方财富看股票报价和历史走势','查自选股，点一只看它的 K 线','Look up stock quotes and select a symbol to chart its price','eastmoney.quote eastmoney.kline'],
  ['topic_news','新闻','Google 新闻按主题找报道','搜索某个话题的最新新闻报道','Search Google News for recent reporting on a topic','google.news'],
  ['city_weather','天气','按城市查天气预报','查接下来几天当地的天气','Check the weather forecast for a city','wttr.forecast']
];
const slotLabels={keyword:'站内检索词',query:'站内检索词',from:'出发站',to:'目的站',date:'乘车日期 YYYY-MM-DD',city:'城市',location:'地点',symbols:'股票代码，多个用逗号分隔',checkin:'入住日期 YYYY-MM-DD',checkout:'离店日期 YYYY-MM-DD'};
export const journeys=Object.fromEntries(definitions.map(([id,type,label,example,en,commands])=>{
  const tools=commands.split(' '),site=tools[0].split('.')[0];
  const slots=Object.fromEntries(contracts.get(tools[0]).args.map(a=>[a.name,slotLabels[a.name]||a.name]));
  return [id,{id,type,site,label,example:[example],en,slots,tools,...siteComponents[id]}];
}));
export function journeyPlan(id,args){
  const j=journeys[id],slots=Object.keys(j.slots);
  if(!args||Object.keys(args).length!==slots.length||slots.some(k=>typeof args[k]!=='string'||!args[k].trim()))throw Error('固定流程参数不完整');
  if(id==='rail_fares'&&args.from.trim()===args.to.trim())throw Error('出发站与目的站相同');
  if(id==='hotel_dates'&&args.checkout<=args.checkin)throw Error('离店日期应晚于入住日期');
  const values=slots.map(k=>JSON.stringify(args[k].trim()));
  const source=j.tools.map((tool,i)=>'abcd'[i]+' = '+tool+'('+(i?'a':values.join(', '))+')').join('\n');
  return AtomicProtocol.encode(AtomicFlow.replayPlan(source,{nodes:[],group:'all'}),catalog);
}
export function followsJourney(graph,id){
  const [root,...children]=journeys[id].tools,base=AtomicProtocol.toolId;
  function linked(from,to){
    const required=AtomicFlow.entityBindings(contracts.get(base(from.id)),contracts.get(to));
    return required.length?graph.nodes.filter(n=>base(n.id)===to&&required.every(({field,param})=>
      graph.links.some(e=>e.from===from.id&&e.to===n.id&&e.field===field&&e.param===param))):[];
  }
  return graph.nodes.some(n=>base(n.id)===root&&children.every(child=>{
    if(linked(n,child).length)return true;
    // Comments may also read the same item's ID through its linked detail.
    return child.endsWith('.comments')&&children[0]!==child&&linked(n,children[0]).some(detail=>linked(detail,child).length);
  }));
}
