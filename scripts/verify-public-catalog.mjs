import '../dist/atomic-protocol.js';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const base=process.env.COMPOSER_URL||'http://127.0.0.1:8083';
const directory='docs/public-catalog-validation';
const {commands,version}=await (await fetch(new URL('/api/opencli/status',base))).json();
const protocol=globalThis.AtomicProtocol;
const extended=protocol.publicTools(),added=new Set(extended.map(t=>t.id));
const lifestyle=new Set([...protocol.lifestyleTools(),...protocol.locationTools()].map(c=>c.id));
const legacy=protocol.manifest().filter(c=>!added.has(c.id)&&!lifestyle.has(c.id));
const cohort=process.argv[2]||'active';
if(!['active','legacy','recheck','legacy-recheck'].includes(cohort))throw Error('Choose active, legacy, recheck or legacy-recheck');
let tools=cohort==='legacy'?legacy:extended;
if(cohort==='recheck'){
  const previous=JSON.parse(await readFile(join(directory,'active.json'),'utf8'));
  const failed=new Set(previous.reads.filter(r=>r.status!==200||!r.rows).map(r=>r.id));
  tools=extended.filter(c=>failed.has(c.id));
}
// Resolve IDs from live parent records, including the XHS signed lookup held by this server.
const dependent={
  'arxiv.paper':['arxiv.recent','id','id'], 'douban.subject':['douban.search','doubanId','id'],
  'imdb.title':['imdb.search','imdbId','id'], 'bilibili.video':['bilibili.search','id','id'],
  'xiaohongshu.note':['xiaohongshu.search','id','id'],
  '12306.price':['12306.trains','train_no','train-no'], '12306.train':['12306.trains','train_no','train-no']
};
if(cohort==='legacy-recheck'){
  const previous=JSON.parse(await readFile(join(directory,'legacy.json'),'utf8'));
  const ids=new Set(previous.reads.filter(r=>r.status!==200||!r.rows).map(r=>r.id));
  for(const id of [...ids])if(dependent[id])ids.add(dependent[id][0]);
  tools=legacy.filter(c=>ids.has(c.id));
}
const sampled=new Map();
const queue=new Map();
for(const tool of tools){
  const native=commands.find(c=>c.id===tool.id);
  if(!native)throw Error('Missing runtime command '+tool.id);
  const site=tool.id.split('.')[0];
  if(!queue.has(site))queue.set(site,{browser:false,tools:[]});
  const group=queue.get(site);
  group.browser||=native.browser;
  group.tools.push(tool);
}
for(const group of queue.values())group.tools.sort((a,b)=>Number(!!dependent[a.id])-Number(!!dependent[b.id]));
const records=[];
async function read(tool){
  const args=Object.fromEntries(tool.args.map(a=>[a.name,a.def]));
  if(tool.id==='wikipedia.summary')args.title='Moon';
  const upstream=dependent[tool.id];
  if(upstream){
    const [source,field,param]=upstream,row=sampled.get(source);
    if(row?.[field]==null){records.push({id:tool.id,status:'blocked',source});return}
    args[param]=String(row[field]);
    if(source==='12306.trains')for(const name of ['from','to','date'])args[name]=row[name];
  }
  const start=Date.now();
  const r=await fetch(new URL('/api/opencli/run',base),{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({id:tool.id,args,refresh:true})});
  const data=await r.json();
  const row={id:tool.id,args,status:r.status,elapsedMs:Date.now()-start};
  if(r.ok){
    sampled.set(tool.id,data.rows[0]);
    Object.assign(row,{rows:data.rows.length,fetchedAt:data.fetchedAt,cache:data.cache,
      firstTitle:String(data.rows[0]?.displayTitle??data.rows[0]?.title??data.rows[0]?.name??'').slice(0,100)});
  }else row.error=data.error;
  records.push(row);
  console.log(tool.id,r.status,row.rows??row.error?.slice(0,90));
}
const groups=[...queue.values()];
async function worker(pending){
  while(pending.length)for(const tool of pending.shift().tools)await read(tool);
}
const publicQueue=groups.filter(g=>!g.browser);
await Promise.all([worker(groups.filter(g=>g.browser)),...Array.from({length:cohort==='recheck'?2:5},()=>worker(publicQueue))]);
await mkdir(directory,{recursive:true});
await writeFile(join(directory,cohort+'.json'),JSON.stringify({version,registered:commands.length,reads:records.sort((a,b)=>a.id.localeCompare(b.id))},null,2)+'\n');
