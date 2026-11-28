// Run from the project root: node --env-file=.env benchmarks/student-flow/rail-probe.mjs
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual as same} from 'node:util';
import {discover,shortlist} from '../../scripts/discovery.mjs';
import {composeRequest,compileGraph} from '../../scripts/compose.mjs';
import {canonicalFlow} from '../../scripts/student-planner.mjs';
import {candidateMenus} from '../../scripts/slot-candidates.mjs';
import {readFlow} from '../../scripts/flow.mjs';

const texts=[
  '12月1日从北京南去上海。列一下余票，点到哪趟就看那趟二等座多少钱、沿途停哪些站。',
  '2026-12-01，北京南出发到上海。给我个能切换车次的列表，票价和经停站随我选的车一起变。',
  '我要比较北京南去上海的几班高铁，日期12月1号。挑中一班，旁边能看到各席别价格和停站表吗？',
  '先别帮我定哪班。十二月一日北京南到上海，给我候选，我自己点开看要花多少钱、中途在哪儿停。',
  '查 2026年12月1日 北京南→上海。班次、所选班次沿途各站和票价，放在一张卡里。',
  '我 12 月 1 日从北京南去上海，想逐趟看看。切到另一趟时，把沿路停的站和各档车票多少钱也换过去。',
  '到上海出差，12月1日走，从北京南上车。哪些车还有票？我选好一班后想看看停靠路线和座位价格。',
  '做个选车小卡：北京南 / 上海 / 2026-12-01。上面翻车次，下面跟着显示所选车的价目表与停站顺序。',
  '不是只看最快一班。12月1号北京南到上海，把能坐的车列出来，点一班同时查它经过哪些站、二等座卖多少。',
  '想查沿途停站和各席别的价格，跟着我选的那趟车走。查车范围是12月1日从北京南到上海。',
  '十二月一号北京南出发去上海，先看看有票的车。每换一班，都帮我换成这班的经停清单和车票价格。',
  '京沪行程，出发站北京南，目的地上海，日期2026-12-01。让我按班次点选，同时读票价和经停。'
];
const root='12306.trains',children=['12306.price','12306.train'],ids=[root,...children];
const targetInputs={from:'北京南',to:'上海',date:'2026-12-01'};
const source='t = 12306.trains("北京南","上海","2026-12-01")\np = 12306.price(t)\ns = 12306.train(t)';
const expected=readFlow(source,ids).graph;
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
const report={today,source,warmup:{},rows:[],checkpoints:{}};
const folder=new URL('../../docs/rail-mlp-comparison/',import.meta.url);
await mkdir(folder,{recursive:true});
const save=()=>writeFile(new URL('results.json',folder),JSON.stringify(report,null,2)+'\n');
const ms=start=>Math.round((performance.now()-start)*10)/10;
function assess(p){
  const nodes=p.graph?.nodes||[],links=p.graph?.links||[];
  const tools=nodes.map(n=>n.id);
  const toolsOK=same(tools.slice().sort(),ids.slice().sort());
  const inputs=Object.fromEntries((nodes.find(n=>n.id===root)?.inputs||[]).map(i=>[i.param,i.value]));
  const edgesOK=links.length===8&&expected.links.every(b=>links.some(e=>same(e,b)));
  const literalsOK=same(inputs,targetInputs);
  return {tools,inputs,toolsOK,edgesOK,literalsOK,correct:p.status==='approved'&&!!p.plan&&toolsOK&&edgesOK&&literalsOK};
}
const start=performance.now();await discover('查询天气');report.warmup.retrieverMs=ms(start);
for(const text of texts){
  const start=performance.now(),{ranked}=await discover(text);
  const hits=shortlist(ranked,14).map(r=>r.id);
  report.rows.push({text,hits,ranks:ids.map(id=>ranked.findIndex(r=>r.id===id)+1),recallMs:ms(start),allRecalled:ids.every(id=>hits.includes(id))});
}
function menus(text,hits){return Object.fromEntries(hits.map(id=>[id,candidateMenus(text,{nodes:[{id}],links:[]})[id]]))}
for(const [name,file] of [['scale','scale/student-18000.pt'],['live','student.pt']]){
  const started=performance.now();
  const proc=spawn(process.env.STUDENT_PYTHON||'python',[fileURLToPath(new URL('rail-probe.py',import.meta.url)),file],{windowsHide:true,stdio:['pipe','pipe','inherit']});
  const lines=createInterface({input:proc.stdout})[Symbol.asyncIterator]();
  async function read(){const line=await lines.next();if(line.done)throw Error('Checkpoint worker exited');return JSON.parse(line.value)}
  try{
    report.checkpoints[name]=await read();
    async function run(text,hits,probeBindings=false){
      const start=performance.now();
      proc.stdin.write(JSON.stringify({text,hits,today,menus:menus(text,hits),probeBindings})+'\n');
      const out=await read();
      let source,plan,error;
      if(out.status==='approved')try{
        source=canonicalFlow(out.graph);
        const parsed=readFlow(source,hits);
        plan=compileGraph(parsed.graph,new Set(hits),text);
        assert.deepEqual(plan,compileGraph(out.graph,new Set(hits),text));
      }catch(e){error=e.message;plan=undefined}
      return {ms:ms(start),decision:out.decision,source,error,links:out.graph.links,givenTools:out.givenTools,...assess({...out,plan})};
    }
    await run('查天气',['wttr.current']);report.warmup[name+'Ms']=ms(started);
    for(const row of report.rows){
      row[name]=await run(row.text,row.hits);
      row[name].totalMs=+(row.recallMs+row[name].ms).toFixed(1);
    }
    for(const row of report.rows)row[name].oracle=await run(row.text,ids,true);
  }finally{proc.stdin.end()}
  await save();
}
for(const [i,row] of report.rows.entries()){
  const start=performance.now();
  try{
    const p=await composeRequest(row.text,AbortSignal.timeout(120000),'flow');
    row.teacher={totalMs:ms(start),...assess(p),status:p.status,source:p.source,model:p.model,reason:p.reason,timings:p.timings,
      queries:p.discovery.queries,finalHits:p.discovery.hits.map(r=>r.id),contracts:p.discovery.contracts.map(r=>r.id)};
  }catch(e){row.teacher={totalMs:ms(start),correct:false,error:e.message}}
  await save();console.log(i+1,row.scale.correct,row.live.correct,row.teacher.correct,row.teacher.totalMs);
}
