// Run from project root with node --env-file=.env.
import {mkdir, readFile, appendFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {ask} from '../../scripts/gateway.mjs';
import {discover,labels} from '../../scripts/discovery.mjs';
import {compileGraph} from '../../scripts/compose.mjs';
import {readFlow,flowSignatures} from '../../scripts/flow.mjs';
import {entityBindings} from '../../scripts/card-expressions.mjs';

const dir='benchmarks/student-flow/local';
await mkdir(dir,{recursive:true});
const catalog=AtomicProtocol.manifest(), byId=new Map(catalog.map(c=>[c.id,c]));
// Match the same descriptions that MiniLM uses for tool recall.
const hash=createHash('sha256').update(JSON.stringify(catalog)).digest('hex');
const contracts=catalog.map(c=>({...c,label:labels[c.id]||c.id,bindings:Object.fromEntries(catalog.filter(s=>s!==c).map(s=>[s.id,entityBindings(s,c)]).filter(([,links])=>links.length))}));
await writeFile(dir+'/contracts.json',JSON.stringify({hash,contracts}));
const target=Number(process.argv[2]||600);
if(!Number.isInteger(target)||target<1||target>18000)throw Error('Expected 1–18000 attempts');
if(target>600){
  const audit=JSON.parse(await readFile(dir+'/audit.json','utf8'));
  if(audit.hash!==hash||audit.checked<120||audit.correct/audit.checked<0.95)throw Error('Pilot audit gate not met');
}
const rows=async name=>(await readFile(dir+'/'+name,'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e})).trim().split('\n').filter(Boolean).map(JSON.parse);
const saved=await rows('labels.jsonl');
if(saved.some(r=>r.hash!==hash))throw Error('Contract snapshot changed');
const latest=[...new Map(saved.map(r=>[r.index,r])).values()];
const done=new Set(latest.filter(r=>!process.argv.includes('--repair')||r.graph||r.status).map(r=>r.index)),seen=new Set(latest.filter(r=>r.accepted).map(r=>r.text));
const tasks=await rows('requests.jsonl'),requests=new Map(tasks.map(r=>[r.index,r]));
const put=(file,data)=>appendFile(dir+'/'+file,JSON.stringify(data)+'\n');
const pairs=[['bilibili.search','bilibili.video'],['12306.trains','wttr.forecast'],['npm.search','npm.downloads'],['douban.search','douban.subject'],['arxiv.search','arxiv.paper'],['wikidata.search','wikidata.entity'],['tvmaze.search','tvmaze.show'],['dockerhub.search','dockerhub.image'],['nuget.search','nuget.package'],['apple-podcasts.search','apple-podcasts.episodes']];
function seed(i){
  const k=Math.floor(i/2),ids=k%3===0?pairs[Math.floor(k/3)%pairs.length]:[catalog[(k*37+Math.floor(k/136))%catalog.length].id];
  return {index:i,ids,kind:i%2?'phone-first':'graph-first',style:['语音短句','口语省略','手机打字','并列需求','要求点选联动','信息缺失或超出能力'][Math.floor(i/10)%6]};
}
const str={type:'string'},num={type:'integer'};
function batchTool(properties){
 const row={type:'object',properties,required:Object.keys(properties),additionalProperties:false};
 return [{type:'function',function:{name:'submit',description:'按 index 提交',strict:true,parameters:{type:'object',properties:{rows:{type:'array',items:row}},required:['rows'],additionalProperties:false}}}];
}
async function batch(system,input,fields){
 const res=await ask(system,input,batchTool({index:num,...fields}),new AbortController().signal,3000);
 if(!Array.isArray(res.args.rows))throw Error('Bad teacher response');
 return res.args.rows;
}
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
async function run(start){
 const entries=Array.from({length:Math.min(8,target-start)},(_,j)=>seed(start+j)).filter(r=>!done.has(r.index));
 if(!entries.length)return;
 const fresh=entries.filter(r=>!requests.has(r.index));
 if(fresh.length){
  const prompts=await batch('写真实中文手机用户的一句话，各行独立，变化题材与实体。指定工具时反向构想可执行需求，自由主题时独立提出需求。不要提命令名。',fresh.map(r=>({index:r.index,style:r.style,topic:r.kind==='graph-first'?flowSignatures(r.ids):'自由构想一个与 '+r.ids[0].split('.')[0]+' 领域相关的手机需求，可以是当前工具做不到的事'})),{text:str});
  for(const {index,text} of prompts)if(fresh.some(r=>r.index===index)&&typeof text==='string'&&text.trim()&&!requests.has(index)){
    const task={...seed(index),text,today};await put('requests.jsonl',task);requests.set(index,task);
  }
 }
 const inputs=[];
 for(const {index} of entries){
  const task=requests.get(index);if(!task)continue;
  const hits=(await discover(task.text)).ranked.slice(0,14).map(r=>r.id);
  inputs.push({...task,hits});
 }
 const drafts=await batch('你是 Composer Flow 教师。逐行使用签名中真实命令名。例如 a = bilibili.search("神秘园") 换行 b = bilibili.video(a)。无参示例 a = bbc.news()。选中车次的天气可用 origin(a) / destination(a)。缺必要信息时写 clarify("query") 等，无法读取写 unsupported("capability")。不要复制签名整串、占位符或示例工具。',inputs.map(r=>({index:r.index,text:r.text,today:r.today,signatures:flowSignatures(r.hits)})),{source:str});
 const valid=[];
 for(const row of inputs){
  const source=drafts.find(d=>d.index===row.index)?.source;
  try{
   const parsed=readFlow(source,row.hits);if(parsed.graph)compileGraph(parsed.graph,new Set(row.hits));
   valid.push({...row,source,...parsed});
  }catch(e){await save({...row,source,accepted:false,reason:e.message})}
 }
 if(!valid.length)return;
 const reviews=await batch('独立盲审。逐条判断计划是否覆盖核心意图、参数有依据、点选联动正确、澄清或拒绝是否必要。硬性来源不可替换，缺附加条件可 partial。',valid.map(({index,text,source,today})=>({index,text,source,today})),{verdict:{type:'string',enum:['full','partial','reject']},reason:str});
 for(const r of valid){
  const review=reviews.find(x=>x.index===r.index);if(!review)continue;
  const inputs=r.graph?.nodes.flatMap(n=>n.inputs.map(v=>({...v,id:n.id,start:r.text.indexOf(v.value)})))||[];
  const invented=inputs.some(v=>v.start<0&&/(?:id|train-no)$/i.test(v.param));
  await save({...r,inputs,review,accepted:['full','partial'].includes(review.verdict)&&!invented&&!seen.has(r.text)});
 }
}
async function save(r){seen.add(r.text);await put('labels.jsonl',{...r,hash,timezone:'Asia/Shanghai'});done.add(r.index)}
let next=0;
async function worker(){
 while(next<target){const i=next;next+=8;
  for(let attempt=0;attempt<3;attempt++)try{await run(i);break}catch(e){console.error('batch',i,e.message);if(attempt===2)throw e}
 }
}
await Promise.all(Array.from({length:3},worker));
console.log('Reviewed',done.size,'requests');
