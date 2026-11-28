// Blinded semantic spot check. The same model family also wrote the surface forms.
import {ask} from '../../scripts/gateway.mjs';
import {canonicalFlow} from '../../scripts/student-planner.mjs';
import {readFlow} from '../../scripts/flow.mjs';
import {compileGraph} from '../../scripts/compose.mjs';
import {readFile,writeFile} from 'node:fs/promises';
const dir=new URL('local/scale/',import.meta.url);
const size=Number(process.argv[2]||18000);
const samples=JSON.parse(await readFile(new URL('audit-input-'+size+'.json',dir),'utf8'));
const bool={type:'boolean'},str={type:'string'};
const form=[{type:'function',function:{name:'grade',description:'对两份计划分别判定完整满足用户语义',strict:true,parameters:{type:'object',properties:{rows:{type:'array',items:{type:'object',properties:{i:{type:'integer'},a:bool,b:bool,reason:str},required:['i','a','b','reason'],additionalProperties:false}}},required:['rows'],additionalProperties:false}}}];
const catalog=new Map(AtomicProtocol.manifest().map(c=>[c.id,c]));
const results=[];
let cursor=0;
async function work(){
 while(cursor<samples.length){
  const start=cursor;cursor+=4;
  const batch=samples.slice(start,cursor).map((r,j)=>{
   let proposed;
   try{
    if(r.decision==='STOP'){
     proposed=canonicalFlow(r.graph);
     const p=readFlow(proposed,r.hits);compileGraph(p.graph,new Set(r.hits));
    }else{const [status,reason]=r.decision.split('.');proposed=status+'('+JSON.stringify(reason)+')'}
   }catch{proposed='INVALID'}
   const goldFirst=(start+j)%2===0;
   return {i:start+j,text:r.text,choices:goldFirst?[r.gold,proposed]:[proposed,r.gold],goldFirst,proposed};
  });
  const {args}=await ask('对两个匿名的只读 OpenCLI 计划分别判断：都能完整满足需求时可同时通过。只依据用户明确约束、输入实体、实际命令用途与联动。若未指定来源，可接受等价的不同来源。不能用单个错误业务编号代替搜索后跟随用户的点选。不可把无条件的独立调用当成联动，不能编造缺少的数据。允许不同别名与拓扑序。部分覆盖及 INVALID 记为 false。不要推断未要求的约束。',batch.map(({i,text,choices})=>({i,text,choices,commands:[...new Set(choices.join('\n').match(/[a-z0-9-]+\.[a-z][a-z0-9-]*/g))].filter(k=>catalog.has(k)).map(k=>[k,catalog.get(k).args.map(a=>a.name)])})),form,new AbortController().signal,1800);
  for(const row of batch){
   const verdict=args.rows.find(x=>x.i===row.i);if(!verdict)throw Error('Missing audit row');
   const student=row.proposed!=='INVALID'&&(row.goldFirst?verdict.b:verdict.a),gold=row.goldFirst?verdict.a:verdict.b;
   results.push({...samples[row.i],proposed:row.proposed,student,gold,reason:verdict.reason});
  }
 }
}
await Promise.all(Array.from({length:3},work));
const summary={};
for(const split of ['test','novel']){
 const rs=results.filter(x=>x.split===split);
 summary[split]={n:rs.length,student:rs.filter(x=>x.student).length,gold:rs.filter(x=>x.gold).length,exact:rs.filter(x=>x.exact).length};
}
await writeFile(new URL('audit-'+size+'.json',dir),JSON.stringify({summary,results},null,2));
console.log(summary);
