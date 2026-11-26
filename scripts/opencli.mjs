import '../dist/atomic-protocol.js';
import {createReadCache,readLifetime} from './read-cache.mjs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const exec = promisify(execFile);
const root = process.env.OPENCLI_PACKAGE_DIR || join(process.env.LOCALAPPDATA || '', 'OpenCLIApp/node_modules/@jackwener/opencli');
const publicTools=new Map(globalThis.AtomicProtocol.publicTools().map(c=>[c.id,c]));
const adapters = {
  ...Object.fromEntries([...publicTools].map(([id,c])=>[id,c.args.map(a=>a.name).join(' ')])),
  'npm.search':'query','npm.package':'name','npm.downloads':'name period',
  'crates.search':'query','crates.crate':'name',
  'wikipedia.search':'query lang','wikipedia.summary':'title lang',
  'eastmoney.quote':'symbols', 'eastmoney.index-board':'group', 'eastmoney.kline':'symbol',
  'yahoo-finance.quote':'symbol', 'google.news':'keyword', 'bbc.news':'', 'bbc.topic':'topic',
  'arxiv.search':'query','arxiv.paper':'id','arxiv.recent':'category','arxiv.author':'author',
  '12306.trains':'from to date','12306.price':'train-no from to date','12306.stations':'query:keyword','12306.train':'train-no from to date',
  'wttr.current':'location','wttr.forecast':'location','hackernews.top':'','hackernews.search':'query',
  'github-trending.repos':'language','bilibili.search':'keyword:query','bilibili.video':'id:bvid',
  'xiaohongshu.search':'keyword:query','xiaohongshu.note':'id:note-id','douban.search':'query:keyword',
  'douban.subject':'id','imdb.search':'query','imdb.title':'id'
};
let registry;
export async function runtime(){
  if(registry)return registry;
  const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
  if(pkg.name!=='@jackwener/opencli'||pkg.version!=='1.8.6')throw Error('需要 OpenCLI 1.8.6。请检查 OPENCLI_PACKAGE_DIR。');
  const manifest=JSON.parse(await readFile(join(root,'cli-manifest.json'),'utf8'));
  const commands=manifest.filter(x=>Object.hasOwn(adapters,x.site+'.'+x.name)&&x.access==='read'&&(!publicTools.has(x.site+'.'+x.name)||x.strategy==='public'));
  registry={entry:join(root,pkg.bin.opencli),commands:new Map(commands.map(x=>[x.site+'.'+x.name,x]))};
  return registry;
}
const noteUrls=new Map();
const factLabels={version:'版本',latestVersion:'最新版本',licenseExpression:'许可证',license:'许可证',
  price:'价格',currency:'币种',rating:'评分',rating_current:'当前等级分',marketCap:'市值',totalMarketCap:'总市值',change24hPct:'24h 涨跌 %',
  downloads:'下载量',installs:'安装量',stars:'星标',duration:'时长',date:'日期',year:'年份',
  score:'得分',author:'作者',published:'发布日期',termCount:'项数',replies:'回复'};
export function normalize(id,rows,args){
  if(!Array.isArray(rows))throw Error('OpenCLI 未返回记录数组');
  const tool=publicTools.get(id);
  if(tool)return rows.slice(0,60).map(r=>{
    const displayTitle=r[tool.heading]||r.enwikiTitle||r.title||r.name||r.id||r.qid;
    const detail=r.description||r.summary||r.abstract||r.extract||r.definition||r.body||r.content||r.text||r.brief||r.info||r.shortDescription||r.preview;
    const facts=Object.entries(factLabels).filter(([key])=>r[key]!=null&&r[key]!=='')
      .slice(0,5).map(([key,label])=>label+' '+r[key]).join(' · ');
    return {...r,displayTitle,facts,description:typeof detail==='string'?detail:r.description};

  });
  if(id==='eastmoney.kline'){
    const ordered=rows.filter(r=>r.close!=null&&String(r.close).trim()!==''&&Number.isFinite(Number(r.close))).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
    return ordered.length?[{symbol:args.symbol,close:Number(ordered.at(-1).close),values:ordered.map(r=>Number(r.close)),date:ordered.at(-1).date}]:[];
  }
  if(['imdb.title','bilibili.video','xiaohongshu.note'].includes(id)){
    if(!rows.length)return [];
    const fields=Object.fromEntries(rows.filter(r=>r.field!=null).map(r=>[r.field,r.value]));
    return [{...fields,id:args.id,title:fields.title||fields.Title||fields['标题']||fields['片名'],...(id==='imdb.title'?{imdbId:args.id}:{})}];
  }
  return rows.map(r=>{
    switch(id){
      case 'eastmoney.quote':case 'yahoo-finance.quote':return {...r,symbol:r.symbol||r.code,company:r.name};
      case 'arxiv.search':case 'arxiv.paper':case 'arxiv.recent':case 'arxiv.author':return {...r,author:Array.isArray(r.authors)?r.authors.join(', '):r.authors,category:r.primary_category};
      case '12306.trains':return {...r,from:r.from_station,to:r.to_station,date:r.departure_date||args.date,departure:r.start_time,arrival:r.arrive_time};
      case '12306.train':return {...r,station:r.station_name,time:r.start_time||r.arrive_time};
      case '12306.price':return {...r,seat:r.seat_name};
      case 'wttr.current':case 'wttr.forecast':return {...r,location:r.location||args.location,temperature:r.tempC??r.avgTempC,condition:r.description};
      case 'wikipedia.search':return {...r,description:r.snippet};
      case 'github-trending.repos':return {...r,title:r.repo};
      case 'bbc.topic':case 'bbc.news':return {...r,source:'BBC'};
      case 'hackernews.top':case 'hackernews.search':return {...r,source:'Hacker News'};
      case 'douban.search':case 'douban.subject':{const key=r.id||r.url?.match(/\/subject\/(\d+)/)?.[1];return {...r,id:key,doubanId:key}}
      case 'imdb.search':return {...r,imdbId:r.id};
      case 'bilibili.search':return {...r,id:r.url?.match(/\/video\/(BV[\da-z]+)/i)?.[1]};
      case 'xiaohongshu.search':{
        const url=URL.parse(r.url);
        const match=url?.pathname.match(/^\/(?:explore|note|search_result|discovery\/item|user\/profile\/[^/]+)\/([a-f\d]+)(?:\/|$)/i);
        const key=match?.[1];
        if(key&&url.protocol==='https:'&&/(^|\.)xiaohongshu\.com$/.test(url.hostname)&&url.searchParams.has('xsec_token')){
          if(noteUrls.size>=256)noteUrls.delete(noteUrls.keys().next().value);
          noteUrls.set(key,url.href);
        }
        return {...r,id:key,url:url?url.origin+url.pathname:undefined};
      }
      default:return r;
    }
  });
}
// 12306 sometimes expands a station query to other stations in the same city.
let stationDirectory;
export function matchRailEndpoints(rows,args,stations,resolveStation){
  function matches(input,field){
    const station=resolveStation(stations,input);
    const names=new Set(input===station.city
      ? stations.filter(s=>s.city===input).map(s=>s.name)
      : [station.name]);
    return row=>names.has(row[field]);
  }
  const from=matches(args.from,'from_station'),to=matches(args.to,'to_station');
  return rows.filter(row=>from(row)&&to(row)).slice(0,6);
}
async function filterRail(rows,args){
  const rail=await import(pathToFileURL(join(root,'clis/12306/utils.js')));
  stationDirectory??=rail.fetchStationBundle((url,options)=>fetch(url,{...options,signal:AbortSignal.timeout(10000)}))
    .catch(error=>{stationDirectory=undefined;throw error});
  return matchRailEndpoints(rows,args,await stationDirectory,rail.resolveStation);
}
function argvFor(id,args,cmd){
  if(!args||typeof args!=='object'||Array.isArray(args))throw Error('参数应为对象');
  const values=new Map();
  const allowed=new Set();
  for(const spec of adapters[id].split(' ').filter(Boolean)){
    const [key,native=key]=spec.split(':');allowed.add(key);
    const value=args[key];
    if(typeof value!=='string'||!value.trim()||value.length>500||/^\s*-|[\u0000-\u001f]/.test(value))throw Error('请输入有效参数 '+key);
    if((key==='id'||key==='train-no')&&/^demo/i.test(value))throw Error('请选择真实记录或输入来源业务 ID');
    values.set(native,value);
  }
  if(Object.keys(args).some(k=>!allowed.has(k)))throw Error('未知参数');
  if(['wikipedia.search','wikipedia.summary'].includes(id)&&!/^[a-z]{2,3}(-[a-z]{2,8})?$/.test(args.lang))throw Error('百科语言代码格式错误');
  if(id==='xiaohongshu.note'){
    const url=noteUrls.get(args.id);if(!url)throw Error('请先从小红书真实搜索结果选择笔记');
    values.set('note-id',url);
  }
  if(id.startsWith('douban.'))values.set('type','movie');
  if(cmd.args.some(a=>a.name==='limit'))values.set('limit',id==='12306.trains'?'100':id==='eastmoney.kline'?'30':'6');
  const argv=[cmd.site,cmd.name];
  for(const arg of cmd.args){if(!values.has(arg.name))continue;if(!arg.positional)argv.push('--'+arg.name);argv.push(values.get(arg.name))}
  return [...argv,'-f','json'];
}
export async function runBrowserRead(run,signal){
  try{return await run()}
  catch(error){
    const diagnostic=[error.stderr,error.stdout].filter(Boolean).join('\n').replace(/\x1b\[[0-9;]*m/g,'');
    if(signal.aborted||error.killed||!/^\s*message:\s*['"]?(?:Pre-navigation to [^\n]+? failed:\s*)?Navigation rejected\.?['"]?\s*$/im.test(diagnostic))throw error;
  }
  await delay(300,undefined,{signal});
  signal.throwIfAborted();
  return run();
}
const cachedRead=createReadCache();
let active=0;
export async function handleOpencli(req,res){
  const send=(code,value)=>{if(!res.destroyed)res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(value))};
  const host=req.headers.host;
  if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||! /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)||req.headers.origin&&req.headers.origin!=='http://'+host)return send(403,{error:'仅支持本机同源访问'});
  try{
    const {commands,entry}=await runtime();
    if(req.method==='GET'&&req.url==='/api/opencli/status')return send(200,{version:'1.8.6',flow:true,commands:[...commands].map(([id,c])=>({id,browser:c.browser}))});
    if(req.method!=='POST'||req.url!=='/api/opencli/run')return send(405,{error:'不支持此操作'});
    if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{error:'需要 JSON'});
    let body='';for await(const chunk of req){body+=chunk.toString('binary');if(body.length>8192)return send(413,{error:'请求过大'})}
    let id,args,argv,refresh;
    try{({id,args,refresh}=JSON.parse(Buffer.from(body,'binary').toString()));if(!commands.has(id))throw Error('未知只读能力');argv=argvFor(id,args,commands.get(id))}
    catch(e){return send(400,{error:e.message})}
    let attempts=0;
    try{
      const value=await cachedRead(JSON.stringify(argv),readLifetime(id),refresh===true,async()=>{
        if(active>=8)throw Object.assign(Error('正在运行其他请求，请稍后重试'),{busy:true});
        active++;
        const controller=new AbortController();
        try{
          const run=()=>{
            attempts++;
            return exec(process.execPath,[entry,...argv],{signal:controller.signal,windowsHide:true,timeout:45000,maxBuffer:4*1024*1024,env:{...process.env,OPENCLI_BROWSER_CONNECT_TIMEOUT:'6'}});
          };
          const {stdout}=commands.get(id).browser?await runBrowserRead(run,controller.signal):await run();
          const records=JSON.parse(stdout);
          const rows=normalize(id,id==='12306.trains'?await filterRail(records,args):records,args);
          return {source:id,fetchedAt:new Date().toISOString(),attempts,rows,...(publicTools.has(id)?{totalRows:records.length}:{})};
        }finally{active--}
      });
      send(200,value);
    }catch(e){
      if(e.busy)return send(429,{error:e.message});
      const msg=String(e.stderr||e.stdout||'').replace(/\x1b\[[0-9;]*m/g,'').replace(/https?:\/\/\S+|xsec_token\s*[:=]\s*\S+/gi,'[来源链接]').split(/Update available:/)[0].trim().slice(0,420);
      const reason=e.killed?'来源请求超时':msg||'OpenCLI 未完成读取，请检查来源或浏览器连接';
      send(502,{attempts,error:attempts===2?'已自动重试一次，仍读取失败。可点击「重新读取」。\n'+reason:reason});
    }
  }catch{send(503,{error:'无法加载本机 OpenCLI 1.8.6，请检查 OPENCLI_PACKAGE_DIR'})}
}
