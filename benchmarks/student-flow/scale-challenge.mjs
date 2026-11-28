// Fresh teacher requests for an independently worded, contract-checked challenge set.
import {readFile,writeFile} from 'node:fs/promises';
import {ask} from '../../scripts/gateway.mjs';
import {discover,labels} from '../../scripts/discovery.mjs';
import {compileGraph} from '../../scripts/compose.mjs';
const dir=new URL('local/scale/',import.meta.url);
const rows=(await readFile(new URL('ranked.jsonl',dir),'utf8')).trim().split('\n').map(JSON.parse);
const contracts=JSON.parse(await readFile(new URL('local/contracts.json',import.meta.url))).contracts;
const names=new Map(contracts.map(c=>[c.id,c.label]));
Object.assign(labels,Object.fromEntries(names));
const seen=new Set(rows.map(r=>r.text)),selected=[],counts=new Map(),families=new Map();
const category=r=>r.status?'stop':r.graph.links.length?'linked':r.ids.length===1?'single':'parallel';
for(const r of rows.filter(r=>r.split==='test')){
 const group=category(r),max={stop:15,single:55,linked:60,parallel:30}[group];
 if((counts.get(group)||0)>=max||(families.get(r.family)||0)>=(group==='parallel'?30:4))continue;
 selected.push(r);counts.set(group,(counts.get(group)||0)+1);families.set(r.family,(families.get(r.family)||0)+1);
}
const str={type:'string'},integer={type:'integer'};
function form(fields){return [{type:'function',function:{name:'submit',description:'逐条返回',strict:true,parameters:{type:'object',properties:{rows:{type:'array',items:{type:'object',properties:{i:integer,...fields},required:['i',...Object.keys(fields)],additionalProperties:false}}},required:['rows'],additionalProperties:false}}}]}
const signal=new AbortController().signal,generated=[];
let next=0;
async function work(){
 while(next<selected.length){
  const start=next;next+=5;const input=selected.slice(start,start+5).map((r,j)=>({i:start+j,flow:r.source,capabilities:r.ids.map(id=>names.get(id)),decision:r.status,today:r.today}));
  const draft=await ask('根据每项参考行为写一条像真实聊天中用户随手发出的中文需求，使用个人语境、省略、倒装、补充或纠正，别说“手机上”或使用 API/参数字眼。保留原始字面实体和明确来源。如果是联动，要说明点选对象后希望看到的结果；独立分支不引入联动。对澄清场景要自然缺失那项，对拒绝场景要提出明确不支持的真实请求。只输出用户语句。',input,form({text:str}),signal,1600);
  const drafts=(draft.args.rows||[]).filter(x=>input.some(r=>r.i===x.i)&&typeof x.text==='string');
  const audit=await ask('判断输入原句与参考计划的严格等价性。工具、字面值、联动/独立分支及硬性约束都要满足；含混或缺少必要参数请标 false。澄清类别必须确实缺少相应信息。',drafts.map(x=>({...x,plan:input.find(r=>r.i===x.i)})),form({ok:{type:'boolean'},reason:str}),signal,1600);
  for(const [j,inputRow] of input.entries()){
   const i=inputRow.i,r=selected[start+j],text=drafts.find(x=>x.i===i)?.text,a=audit.args.rows?.find(x=>x.i===i);
   if(!text||seen.has(text)||a?.ok!==true)continue;
   if(r.graph)compileGraph(r.graph,new Set(r.ids));
   seen.add(text);generated.push({...r,text,split:'free',audit:a.reason});
  }
 }
}
await Promise.all(Array.from({length:3},work));
const prior=(await readFile(new URL('local/dataset.jsonl',import.meta.url),'utf8')).trim().split('\n').map(JSON.parse);
const {createHash}=await import('node:crypto');
const natural=prior.filter(r=>r.accepted&&!seen.has(r.text)&&parseInt(createHash('sha256').update([...r.ids].sort().join('|')).digest('hex').slice(0,8),16)%100>=80).map(r=>({...r,split:'pilotNatural',ids:r.graph?.nodes.map(n=>n.id)||[]}));
const out=[];
for(const r of [...rows.filter(s=>['dev','test','novel','frozen'].includes(s.split)),...generated,...natural]){
 const {ranked}=await discover(r.text);
 out.push({...r,hits:ranked.slice(0,14).map(h=>h.id),wide:ranked.slice(0,32).map(h=>h.id)});
}
await writeFile(new URL('challenges.jsonl',dir),out.map(r=>JSON.stringify(r)).join('\n')+'\n');
console.log('independent wording',generated.length,'of',selected.length,'prior holdout',natural.length);
