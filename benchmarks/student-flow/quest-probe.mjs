// node --env-file=.env benchmarks/student-flow/quest-probe.mjs
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual as same} from 'node:util';
import {composeRequest,compileGraph} from '../../scripts/compose.mjs';
import {discover,shortlist} from '../../scripts/discovery.mjs';
import {flowSignatures,readFlow} from '../../scripts/flow.mjs';
import {ask,tool} from '../../scripts/gateway.mjs';
import {canonicalFlow} from '../../scripts/student-planner.mjs';
import {candidateMenus} from '../../scripts/slot-candidates.mjs';

const sample=JSON.parse(await readFile(new URL('./manual/manual-0002.json',import.meta.url)));
const expected=sample.reference.compactPlan;
const gold=AtomicProtocol.decode(expected,AtomicProtocol.manifest());
const ids=gold.nodes.map(n=>n.id);
assert.deepEqual(compileGraph(readFlow(sample.reference.source,ids).graph,new Set(ids),sample.text),expected);
const conditions=[
  {id:'original',text:sample.text},
  {id:'explicit',text:'我想看挪德卡莱世界任务一览。用中文维基百科查“挪德卡莱”，在 B 站搜“挪德卡莱世界任务”。我切换视频时，打开这条视频的详情，同时用它的标题去小红书搜图文笔记。'}
];
const folder=new URL('../../docs/manual-0002-evaluation/',import.meta.url);
await mkdir(folder,{recursive:true});
const result={case:sample.id,conditions,checkpoints:{}};
const save=()=>writeFile(new URL('results.json',folder),JSON.stringify(result,null,2)+'\n');
const ms=start=>Math.round((performance.now()-start)*10)/10;
function score(graph,plan){
  const nodes=graph?.nodes||[],links=graph?.links||[];
  const recalled=nodes.map(n=>n.id);
  return {tools:recalled,toolHits:ids.filter(id=>recalled.includes(id)).length,
    edgeHits:gold.links.filter(g=>links.some(e=>e.from===g.from&&e.to===g.to&&e.field===g.field&&e.param===g.param)).length,
    exact:same(plan,expected)};
}
await discover('查询天气');
for(const c of conditions){
  const start=performance.now(),{ranked}=await discover(c.text);
  c.hits=shortlist(ranked,14).map(r=>r.id);
  c.retrievalMs=ms(start);
  c.rawRanks=Object.fromEntries(ids.map(id=>[id,ranked.findIndex(r=>r.id===id)+1]));
}
for(const [key,file] of [['deployed','student.pt'],['scale18k','scale/student-18000.pt']]){
  const worker=spawn(process.env.STUDENT_PYTHON||'python',[fileURLToPath(new URL('rail-probe.py',import.meta.url)),file],{stdio:['pipe','pipe','inherit'],windowsHide:true});
  const lines=createInterface({input:worker.stdout})[Symbol.asyncIterator]();
  async function read(){const line=await lines.next();if(line.done)throw Error('学生进程退出');return JSON.parse(line.value)}
  async function run(text,hits){
    const start=performance.now();
    const menus=Object.fromEntries(hits.map(id=>[id,candidateMenus(text,{nodes:[{id}],links:[]})[id]]));
    worker.stdin.write(JSON.stringify({text,hits,menus,today:sample.today})+'\n');
    const out=await read();let source,plan,error;
    if(out.status==='approved')try{
      source=canonicalFlow(out.graph);plan=compileGraph(readFlow(source,hits).graph,new Set(hits),text);
      assert.deepEqual(plan,compileGraph(out.graph,new Set(hits),text));
    }catch(e){error=e.message;plan=undefined}
    return {inferenceMs:ms(start),decision:out.decision,graph:out.graph,source,error,...score(out.graph,plan)};
  }
  try{
    result.checkpoints[key]=await read();await run('查询天气',['wttr.current']);
    for(const c of conditions)c[key]={natural:await run(c.text,c.hits),givenTools:await run(c.text,ids)};
  }finally{worker.stdin.end()}
}
await save();
for(const c of conditions){
  c.deepseek=[];
  for(let i=0;i<(c.id==='original'?3:1);i++){
    const start=performance.now();
    const p=await composeRequest(c.text,AbortSignal.timeout(120000),'flow');
    c.deepseek.push({ms:ms(start),model:p.model,status:p.status,coverage:p.coverage,reason:p.reason,
      queries:p.discovery.queries,finalHits:p.discovery.hits.map(x=>x.id),contracts:p.discovery.contracts.map(x=>x.id),
      source:p.source,graph:p.graph,...score(p.graph,p.plan)});
    await save();
  }
  // Diagnostic only: disclose the four signatures. Do not supply a solution or exemplar from this case.
  const start=performance.now();
  const draft=await ask('根据用户请求生成 Composer Flow。每行 alias = 工具名(位置参数)。使用双引号字符串或前面声明的别名。仅选择需要的工具。', {request:c.text,signatures:flowSignatures(ids)},
    [tool('flow','返回 Flow 程序',{source:'完整的逐行赋值'})],AbortSignal.timeout(55000),650);
  let graph,plan,error;
  try{({graph}=readFlow(draft.args.source,ids));plan=compileGraph(graph,new Set(ids),c.text)}catch(e){error=e.message}
  c.deepseekGivenTools={ms:ms(start),source:draft.args.source,graph,error,...score(graph,plan)};
  await save();
}
