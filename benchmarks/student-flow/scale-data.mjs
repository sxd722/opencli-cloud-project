// Generate natural-language surfaces from executable ground truth. No CLI side effects.
import {mkdir,readFile,writeFile,appendFile} from 'node:fs/promises';
import {ask} from '../../scripts/gateway.mjs';
import {readFlow} from '../../scripts/flow.mjs';
import {compileGraph} from '../../scripts/compose.mjs';
const dir=new URL('local/scale/',import.meta.url);
await mkdir(dir,{recursive:true});
const file=n=>new URL(n,dir);
const {contracts}=JSON.parse(await readFile(new URL('local/contracts.json',import.meta.url)));
const specs=new Map(contracts.map(c=>[c.id,c]));
const scenarios=[];
function add(ids,project,held=false){
 const params=[],names='abcd',lines=[];
 for(const [i,id] of ids.entries()){
  const c=specs.get(id),bind=i?(project?[{param:'location'}]:c.bindings[ids[0]]):[];
  if(i&&!bind?.length)throw Error('illegal family '+ids);
  const args=i?[project?project+'(a)':'a']:[];
  for(const a of c.args.filter(p=>!bind.some(x=>x.param===p.name))){
   const key='{'+names[i]+'_'+a.name+'}';
   params.push({...a,key,id});args.push(JSON.stringify(key));
  }
  lines.push(names[i]+' = '+id+'('+args.join(', ')+')');
 }
 scenarios.push({key:ids.join('/')+(project||''),ids,params,source:lines.join('\n'),held});
}
for(const c of contracts)if(!['xiaohongshu.note','12306.train','12306.price'].includes(c.id))add([c.id]);
for(const [root,rest] of Object.entries({
 'npm.search':['npm.package','npm.downloads'],'crates.search':['crates.crate'],'bilibili.search':['bilibili.video'],'douban.search':['douban.subject'],'imdb.search':['imdb.title'],'xiaohongshu.search':['xiaohongshu.note'],'tvmaze.search':['tvmaze.show'],'wikipedia.search':['wikipedia.summary'],'arxiv.search':['arxiv.paper'],'arxiv.recent':['arxiv.paper'],'nuget.search':['nuget.package'],'flathub.search':['flathub.app'],'apple-podcasts.search':['apple-podcasts.episodes'],'wikidata.search':['wikidata.entity'],'archive.search':['archive.item'],'dockerhub.search':['dockerhub.image'],'maven.search':['maven.artifact'],'oeis.search':['oeis.sequence'],'packagist.search':['packagist.package'],'rubygems.search':['rubygems.gem'],'devto.top':['devto.read'],'hackernews.new':['hackernews.read'],'v2ex.hot':['v2ex.topic','v2ex.replies'],'eastmoney.quote':['eastmoney.kline','google.news'],'12306.trains':['12306.train','12306.price'],
 'devto.latest':['devto.read'],'arxiv.author':['arxiv.paper'],'v2ex.latest':['v2ex.topic'],'hackernews.best':['hackernews.read'],'apple-podcasts.top':['apple-podcasts.episodes']})){
 for(const child of rest)add([root,child],null,['devto.latest','arxiv.author','v2ex.latest','hackernews.best','apple-podcasts.top'].includes(root));
 if(rest.length===2)add([root,...rest]);
}
for(const p of ['origin','destination'])add(['12306.trains','wttr.forecast'],p);
add(['devto.tag','devto.read'],null,true);
add(['yahoo-finance.quote','eastmoney.kline'],null,true);
add(['wikipedia.search','wikipedia.page'],null,true);
add(['12306.trains','wttr.current'],'destination',true);
for(const action of ['clarify.date','clarify.from','clarify.to','clarify.query','unsupported.write','unsupported.capability']){
 const [status,why]=action.split('.');
 scenarios.push({key:action,ids:[],params:[],source:status+'("'+why+'")',instruction:({'clarify.date':'明确说乘车起点终点，未说日期，需要追问','clarify.from':'有日期目的地，没有出发站的火车查询','clarify.to':'有日期出发地，没说去哪儿的火车查询','clarify.query':'要求搜影视或视频，完全没给搜索对象','unsupported.write':'明确要求代发帖或代下单或删除，要求真实写入','unsupported.capability':'明确要求当前平台没有的私有个人账户写权限以外的只读信息，例如查看微信私人聊天记录，必须查到才接受'})[action]});
}
for(const s of scenarios.filter(s=>s.instruction)){
 const keys={'clarify.date':['from','to'],'clarify.from':['date','to'],'clarify.to':['date','from'],
  'clarify.query':[], 'unsupported.write':['keyword'],'unsupported.capability':['username']}[s.key];
 s.params=keys.map(name=>({key:'{a_'+name+'}',name,type:name,id:s.key}));
}
let state=41342;
const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/2**32);
const pick=a=>a[Math.floor(random()*a.length)];
const path=file('phrases.jsonl');
const saved=(await readFile(path,'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e})).trim().split('\n').filter(Boolean).map(JSON.parse);
const bank=new Map(saved.map(r=>[r.key,r.phrases]));
for(const s of scenarios)if(bank.has(s.key)&&bank.get(s.key).some(x=>s.params.some(p=>!x.includes(p.key))))bank.delete(s.key);
const tasks=scenarios.filter(s=>!bank.has(s.key));
const str={type:'string'};
const tools=[{type:'function',function:{name:'surfaces',description:'写手机用户的自然需求',strict:true,parameters:{type:'object',properties:{rows:{type:'array',items:{type:'object',properties:{key:str,phrases:{type:'array',items:str}},required:['key','phrases'],additionalProperties:false}}},required:['rows'],additionalProperties:false}}}];
let cursor=0;
async function worker(){
 while(cursor<tasks.length){
  const group=tasks.slice(cursor,cursor+=3);
  for(let attempt=0;attempt<3;attempt++){
   const todo=group.filter(s=>!bank.has(s.key));if(!todo.length)break;
   const reply=await ask('给每份精确功能生成12种不同措辞、自洽的中文手机需求。表达自然，明确平台；不要提命令、Flow、工具字段；必须原样包含所有{占位符}，分别指向正确实体。联动时说明点选哪个就看哪个；多分支必须都跟随第一步的选择。无参工具勿索要额外筛选。第1-7句为常见查询与口语，第8-9句用截然不同句式，第10-12句用迂回表达/省略，改变语序和动词。不要只加语气词。若指定的是追问或能力缺失，生成引发这种决策的用户原话。',todo.map(s=>({key:s.key,program:s.source,meanings:s.ids.map(id=>specs.get(id).label),slots:s.params.map(p=>[p.key,p.type]),requirement:s.instruction})),tools,new AbortController().signal,4800);
   for(const r of reply.args.rows||[]){
    const s=todo.find(x=>x.key===r.key);if(!s||bank.has(s.key))continue;
    const list=[...new Set(r.phrases||[])].filter(x=>typeof x==='string'&&x.length>=4&&s.params.every(p=>x.includes(p.key))&&[...(x.match(/\{[^}]*\}/g)||[])].every(k=>s.params.some(p=>p.key===k))&&!s.ids.some(id=>x.includes(id)));
    if(list.length<7)continue;
    bank.set(s.key,list);await appendFile(path,JSON.stringify({key:s.key,phrases:list})+'\n');
   }
  }
 }
}
await Promise.all(Array.from({length:5},worker));
console.log('phrase families',bank.size,'/',scenarios.length);
if(bank.size!==scenarios.length)throw Error('Re-run to complete missing families');
const topics='磁悬浮 光污染 云相册 山地车 冰川 木星 环境音 摄影机 复古游戏 天空之城 明星地图 花粉 量子光学 皮划艇 手写笔 编译器 城市漫游 日落 黄油曲奇 虚拟乐器 雾凇 潮汐 猎户座 建筑声学 帆船 路边野花 独立书店 机器翻译 星空观测 遥感 通勤背包 蛙鸣 猫头鹰 电吉他 活字印刷 光谱 可视化 照片修复 飞行日记 古地图 敦煌 海王星 月食 小提琴 深海 海豚 冬眠 灰鲸 芯片 探戈 日晷 木雕 气泡水 落叶 水星 河口 云海 冰原 沙丘 风洞 火山 岩画'.split(' ');
const cities='上海虹桥 北京南 天津 成都东 杭州东 青岛北 济南西 苏州北 宁波 合肥南 厦门北 长沙南 武汉 南京南 重庆北 西安北 南昌西 福州 南宁东 深圳北 广州南 无锡东 太原南 石家庄 郑州东 兰州西 大连北 沈阳北 贵阳北 昆明南'.split(' ');
const words='solar marble orchid violin forest bridge maple vector cloud signal pixel rocket river ocean silver velvet orbit amber delta violet pepper stone echo quartz winter ruby gamma riverbank tide apricot laser drift coral paper iron north mist island azure cobalt fern night lunar opal snow crystal'.split(' ');
function subset(a,split){return split==='train'?a.slice(0,Math.ceil(a.length*.65)):split==='dev'?a.slice(Math.ceil(a.length*.65),Math.ceil(a.length*.8)):a.slice(Math.ceil(a.length*.8))}
function value(p,split){
 const num=()=>Math.floor(random()*8000000)+(split==='train'?10000000:split==='dev'?20000000:30000000);
 const w=()=>pick(subset(words,split)),city=()=>pick(subset(cities,split));
 const n=p.name,d=p.def||'';
 if(n==='date')return '2027-'+String(1+Math.floor(random()*12)).padStart(2,'0')+'-'+String(1+Math.floor(random()*28)).padStart(2,'0');
 if(['from','to','location'].includes(n))return city();
 if(n==='period')return pick(['last-week','last-month']);
 if(n==='lang')return pick(['zh','en','fr','de','ja']);
 if(n==='language')return pick(['Rust','Python','Java','Go','TypeScript','Kotlin']);
 if(n==='category')return pick(['cs.CL','cs.HC','cs.LG','cs.AI','cs.CV']);
 if(n==='perf')return pick(['blitz','bullet','rapid','classical']);
 if(n==='group')return pick(['us','cn','hk']);
 if(n==='topic'&&p.id==='bbc.topic')return pick(['technology','business','science','health','world']);
 if(n==='symbol'||n==='symbols')return pick(['AMD','NVDA','GOOG','AAPL','TSLA','MSFT','INTC','AMZN']);
 if(['query','keyword','search','title'].includes(n))return random()<.5?w():pick(subset(topics,split));
 if(n==='id'||n==='number'){
  if(p.id==='bilibili.video')return 'BV1'+String(num())+'n7P';
  if(p.id==='imdb.title')return 'tt'+num();
  if(p.id==='wikidata.entity')return 'Q'+num();
  if(p.id==='openalex.work')return 'W'+num();
  if(p.id==='oeis.sequence')return 'A'+String(num()%1000000).padStart(6,'0');
  if(['arxiv.paper','hf.paper'].includes(p.id))return '2405.'+String(num()%100000).padStart(5,'0');
  if(['nuget.package','coingecko.coin'].includes(p.id))return w();
  return String(num());
 }
 if(n==='appId')return 'org.'+w()+'.App';
 if(n==='coordinate')return 'org.'+w()+':'+w();
 if(n==='image')return 'library/'+w();
 if(n==='key')return 'journals/'+w()+'/'+num();
 return w();
}
const extending=process.argv.includes('--extend');
const original=extending?(await readFile(file('examples.jsonl'),'utf8')).trim().split('\n').map(JSON.parse):[];
const used=new Set(original.map(r=>r.text)),all=[];
if(extending)state=81102;
function make(s,split){
 const phrases=bank.get(s.key),trainEnd=phrases.length-4;
 const pool=s.held?phrases:split==='train'?phrases.slice(0,trainEnd):split==='dev'?phrases.slice(trainEnd,-2):phrases.slice(-2);
 let text=pick(pool),source=s.source,last;
 for(const p of s.params){
  let v=value(p,split);if(p.name==='to')while(v===last)v=value(p,split);
  if(p.name==='from')last=v;
  text=text.replaceAll(p.key,v);source=source.replaceAll(JSON.stringify(p.key),JSON.stringify(v));
 }
 return {text,source,ids:s.ids,family:s.key};
}
const allowed=scenarios.filter(s=>!s.held),held=scenarios.filter(s=>s.held);
const linked=allowed.filter(s=>s.ids.length>1),single=allowed.filter(s=>s.ids.length===1),stops=allowed.filter(s=>!s.ids.length);
for(const [split,total] of (extending?[['train',9000]]:[['train',9000],['dev',650],['test',1200],['novel',480]])){
 for(let n=0,tries=0;n<total;tries++){
  if(tries>total*120)throw Error('Not enough unique samples '+split);
  const roll=random();
  const s=split==='novel'?pick(held):roll<.40?pick(linked):roll<.47?pick(stops):pick(single);
  let r=make(s,split);
  if(split!=='novel'&&s.ids.length===1&&random()<.32){
   const other=pick(single);
   if(other.ids[0]===r.ids[0]||held.some(h=>h.ids.includes(other.ids[0])&&h.ids.includes(r.ids[0])))continue;
   const b=make(other,split);
   r={ids:[...r.ids,...b.ids],source:r.source+'\n'+b.source.replace(/^a = /,'b = '),text:r.text+pick([' 另外，','；顺便也看看，','。还有件事，'])+b.text,family:'parallel'};
  }
  if(used.has(r.text))continue;
  const parsed=readFlow(r.source,r.ids);if(parsed.graph)compileGraph(parsed.graph,new Set(r.ids));
  used.add(r.text);all.push({...r,...parsed,split,today:'2026-11-26'});n++;
 }
}
await writeFile(file(extending?'extra.jsonl':'examples.jsonl'),all.map(r=>JSON.stringify(r)).join('\n')+'\n');
console.log('Golden flows',all.length);

