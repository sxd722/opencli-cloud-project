import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const local=new URL('local/scale/',import.meta.url),docs=new URL('../../docs/student-scale/',import.meta.url);
await mkdir(docs,{recursive:true});
const read=name=>readFile(new URL(name,local),'utf8');
const json=async name=>JSON.parse(await read(name));
const jsonl=async name=>(await read(name)).trim().split('\n').map(JSON.parse);
const scores=await json('results.json'),diag=await json('diagnostics-18000.json'),audit=await json('audit-18000.json');
const data=[...await jsonl('ranked.jsonl'),...await jsonl('extra-ranked.jsonl')],challenge=await jsonl('challenges.jsonl');
const training=data.filter(x=>x.split==='train'),tests=data.filter(x=>x.split!=='train');
const seen=new Set(training.map(r=>r.text));
if(training.length!==seen.size||[...tests,...challenge].some(r=>seen.has(r.text)))throw Error('split collision');
const pairs=new Set(training.flatMap(r=>r.ids.flatMap((v,i)=>r.ids.slice(i+1).map(w=>[v,w].sort().join('|')))));
if(data.some(r=>r.split==='novel'&&pairs.has([...r.ids].sort().join('|'))))throw Error('novel pair leakage');
const bank=new Map((await jsonl('phrases.jsonl')).map(r=>[r.key,r.phrases]));
const format=(yes,n)=>yes+'/'+n+' ('+(100*yes/n).toFixed(1)+'%)';
const cell=k=>r=>format(r[k].metric.correct,r[k].metric.n);
const curve=['pilot','1000','4000','9000','18000'].map(k=>{
 const run=scores.runs[k];return '| '+(k==='pilot'?'首轮权重':k)+' | '+['test','novel','fixed32'].map(x=>cell(x)(run)).join(' | ')+' |';
});
const details=Object.entries(diag).map(([k,d])=>{
 const label={test:'留出的表达',novel:'未见工具对',dev:'验证集',free:'独立撰写需求',frozen:'固定回归题',pilotNatural:'上一轮教师留出'}[k],p=d.plans;
 return '| '+label+' | '+[p.top14Correct,p.top32Correct,p.oracle14Correct].map(v=>format(v,p.n)).join(' | ')+' |';
});
const fg=diag.test.teacherForced,final=scores.runs['18000'].test.metric,select=diag.test.selective;
const mainCounts=['single','linked','parallel','stop'].map((k,i)=>['单工具','有数据依赖','并列独立','澄清或拒绝'][i]+' '+format(final[k+'Correct']||0,final[k+'N'])).join('，');
const archives={};
for(const [name,rows] of [['dataset',data],['challenge',challenge]]){
 const zip=gzipSync(rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
 archives[name]=createHash('sha256').update(zip).digest('hex');
 await writeFile(new URL(name+'.jsonl.gz',local),zip);
}
const lines=[
 '# 三个 MLP 的合成数据扩量实验','',
 'DeepSeek V4.1 Flash 对 '+bank.size+' 类任务生成 '+[...bank.values()].flat().length+' 条句式，宿主按冻结的真实工具契约生成逐条可编译的 Flow 标准答案。训练集包含 '+training.length+' 条唯一需求、'+new Set(training.flatMap(r=>r.ids)).size+' 个工具，其中 '+training.filter(r=>r.graph?.links.length).length+' 条含数据连接。有效训练记录 '+scores.usable+' 条，其余的参数跨度或连接无法由学生动作表示。',
 '', '## 学习曲线','',
 '| 提供的训练样本 | 新表述 / 1,200 | 未见工具对 / 480 | 相同题内候选 / 32 |','|---|---:|---:|---:|',...curve,'',
 '整图严格正确要求工具集合、每个参数、连接字段或停止理由完全匹配，允许等价的拓扑顺序。前两列使用实际 136 项目录的 Top-14 检索。32 题使用原来冻结的小候选集，便于与上一轮对照。18,000 条实验与前几档共用冻结的检索描述，包括当时的雅虎报价描述。',
 '', '## 误差来源','',mainCounts+'。',
 '', '当所需工具已经全部召回，严格正确 '+format(final.conditionalCorrect,final.allRecalled)+'。测试中强制给定每一步正确前缀、仅评有多个候选且能表达的决策，工具及停止选择 '+format(fg.toolsHits,fg.toolsChoices)+'，起止位置 '+format(fg.spanHits,fg.spanChoices)+'，连接 '+format(fg.bindingHits,fg.bindingChoices)+'。',
 '', '| 评估集 | Top-14 严格正确 | Top-32 严格正确 | 补齐标准工具后的 Top-14 |','|---|---:|---:|---:|',...details,'',
 '补齐实验仅替换候选列表尾部与任务无关的工具，参数和边仍由学生推理。未见工具对覆盖 9 种组合，每个工具在训练中出现过，组内两工具从未在同一训练请求共现。独立撰写集由教师从相应行为重新撰写，不参考原句模板，再经同系列模型核对。上一轮 77 条是教师标注的合成需求。所有结果来自桌面离线规划。',
 '', '在验证集选择覆盖率最高、至少接收 30 条且 Wilson 95% 正确率下限达到 90% 的阈值。本轮 '+(select.threshold==null?'没有满足条件的阈值。':'阈值为 '+select.threshold+'，盲测接受 '+select.accepted+' 条，其中 '+select.correct+' 条正确。'),
 '', '对两个盲测集各抽 60 条，打乱学生答案与标准答案的展示顺序，另开 DeepSeek 请求判断是否完整满足原句，允许未指定来源时的等价替代。结果是同一模型系列的辅助意见，独立人工金标仍待真实数据。',
 '', '| 语义抽查 | 学生通过 | 标准答案通过 |','|---|---:|---:|',...Object.entries(audit.summary).map(([k,r])=>'| '+(k==='test'?'新表述':'未见工具对')+' | '+format(r.student,r.n)+' | '+format(r.gold,r.n)+' |'),
 '', '## 复现与交付','',
 '冻结 MiniLM，保留原有三个 128 单元隐层的 MLP。训练时缓存合法动作的候选向量并批处理，固定缩放交互特征，导出时将缩放折入第一层权重。各档均从固定随机种子重新训练，用 300 条验证需求选择轮次。准确率未包括 OpenCLI 网络可用性、页面渲染或故障备选成功率。本次实验权重独立保存，服务仍使用先前配置。',
 '', '[训练数据](../../benchmarks/student-flow/local/scale/dataset.jsonl.gz) · [评估数据](../../benchmarks/student-flow/local/scale/challenge.jsonl.gz) · [18,000 条权重](../../benchmarks/student-flow/local/scale/student-18000.pt) · [逐档记录](../../benchmarks/student-flow/local/scale/results.json) · [语义抽查明细](../../benchmarks/student-flow/local/scale/audit-18000.json)',
 '', '压缩训练与评估数据包的 SHA-256 依次为 `'+archives.dataset+'` 与 `'+archives.challenge+'`。',''];
await writeFile(new URL('README.md',docs),lines.join('\n'));
console.log(curve.at(-1));
