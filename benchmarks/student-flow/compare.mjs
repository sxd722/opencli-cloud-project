import {readFile,writeFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {ask,tool} from '../../scripts/gateway.mjs';
import {compileGraph} from '../../scripts/compose.mjs';
import {discover} from '../../scripts/discovery.mjs';
import {flowSignatures,readFlow} from '../../scripts/flow.mjs';
import {predict} from '../../scripts/student-planner.mjs';

const base=new URL('../composer-flow/',import.meta.url),cases=[];
for(const name of ['cases.json','round2_cases.json'])cases.push(...JSON.parse(await readFile(new URL(name,base),'utf8')));
const today='2026-11-26',results=[],signal=new AbortController().signal;
function flatten(graph){
 const out={};
 for(const n of graph.nodes)out[n.id]=Object.fromEntries(n.inputs.map(i=>[i.param,i.value]));
 for(const e of graph.links)out[e.to][e.param]={from:e.from+'.'+e.field};
 return out;
}
function digest(p){
 if(p.status==='approved'||p.graph&&p.status==null)return flatten(p.graph);
 if(p.decision?.includes('.')){const [k,v]=p.decision.split('.');return {[k]:v}}
 const m=/^(clarify|unsupported)\("([a-z]+)"\)$/.exec(p.source||'');
 return m?{[m[1]]:m[2]}:{status:p.status};
}
async function measured(fn,expected){
 const start=performance.now();let predicted;
 try{predicted=digest(await fn())}catch(e){predicted={error:e.message}}
 return {predicted,correct:isDeepStrictEqual(predicted,expected),ms:Math.round(performance.now()-start)};
}
function rules(c,ids){
 const spec=AtomicProtocol.manifest().find(t=>t.id===ids[0]);
 const literal=c.input.match(/["“「]([^"”」]+)["”」]/)?.[1]||c.input.match(/[A-Za-z@][A-Za-z@\d_/.:-]*/)?.[0];
 if(spec.args.length&&(!literal||spec.args.length>1))return {source:'clarify("query")'};
 const source='a = '+spec.id+'('+(spec.args.length?JSON.stringify(literal):'')+')';
 const p=readFlow(source,ids);compileGraph(p.graph,new Set(ids));return p;
}
let cursor=0;
async function work(){
 while(cursor<cases.length){
  const c=cases[cursor++],ids=(await discover(c.input)).ranked.filter(r=>c.tools.includes(r.id)).map(r=>r.id);
  const rule=await measured(()=>rules(c,ids),c.expected);
  const student=await measured(()=>predict(c.input,ids,signal,today),c.expected);
  const teacher=await measured(async()=>{
   const r=await ask('输出逐行 Composer Flow，使用真实签名。例 a = bilibili.search("海浪") 换行 b = bilibili.video(a)。按用户所述绑定上游和下游，车次投影可用 origin(a) 或 destination(a)。缺参可用 clarify("from"/"to"/"date"/"query")，不能满足硬条件或写操作用 unsupported("capability"/"write")。',
    {request:c.input,today,signatures:flowSignatures(ids)},[tool('flow','提交程序',{source:'Flow 原文'})],signal,600);
   const p=readFlow(r.args.source,ids);if(p.graph)compileGraph(p.graph,new Set(ids));return {...p,source:r.args.source};
  },c.expected);
  results.push({id:c.id,expected:c.expected,candidates:ids,rule,student,teacher});
 }
}
try{
 await Promise.all([work(),work()]);
 const summary={};
 for(const k of ['rule','student','teacher']){
  const times=results.map(r=>r[k].ms).sort((a,b)=>a-b);
  const counters={tools:[0,0,0],literals:[0,0,0],links:[0,0,0]};
  function parts(obj){
   const sets={tools:new Set(),literals:new Set(),links:new Set()};
   for(const [id,args] of Object.entries(obj).filter(([id])=>id.includes('.'))){
    sets.tools.add(id);
    for(const [param,value] of Object.entries(args)){
     const kind=typeof value==='object'?'links':'literals';
     sets[kind].add(JSON.stringify([id,param,value]));
    }
   }
   return sets;
  }
  for(const row of results){
   const actual=parts(row[k].predicted),gold=parts(row.expected);
   for(const [name,c] of Object.entries(counters)){
    c[0]+=[...actual[name]].filter(v=>gold[name].has(v)).length;c[1]+=actual[name].size;c[2]+=gold[name].size;
   }
  }
  const microF1=Object.fromEntries(Object.entries(counters).map(([name,[tp,p,g]])=>[name,2*tp/(p+g||1)]));
  summary[k]={correct:results.filter(r=>r[k].correct).length,total:times.length,p50:times[Math.ceil(times.length*.5)-1],p95:times[Math.ceil(times.length*.95)-1],microF1};
 }
 await writeFile(new URL('./local/comparison.json',import.meta.url),JSON.stringify({summary,results},null,2));
 console.log(summary);
}catch(e){console.error(e);process.exitCode=1}finally{process.exit(process.exitCode||0)}
