// node benchmarks/student-flow/quest-minimum.mjs (uses the running Composer API)
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {readFlow} from '../../scripts/flow.mjs';
import {compileGraph} from '../../scripts/compose.mjs';

const sample=JSON.parse(await readFile(new URL('manual/manual-0002.json',import.meta.url)));
const required=AtomicProtocol.decode(sample.expected.compactPlan,AtomicProtocol.manifest()).nodes.map(n=>n.id);
assert.deepEqual(compileGraph(readFlow(sample.expected.source,required).graph,new Set(required),sample.text),sample.expected.compactPlan);
const conditions={
  original: sample.text,
  interaction: sample.text+'。我想翻攻略，挑中一条就看它的详情。',
  minimum: sample.text+'。主要想看 B 站攻略视频，点哪个就看哪个的详情。其他来源有相关内容再补充。'
};
const url=new URL('/api/planner/plan',process.env.COMPOSER_URL||'http://127.0.0.1:8086');
const rows=[];
for(let trial=1;trial<=3;trial++){
  for(const [condition,text] of Object.entries(conditions)){
    const res=await fetch(url,{method:'POST',headers:{Origin:url.origin,'Content-Type':'application/json'},
      body:JSON.stringify({mode:'flow',text}),signal:AbortSignal.timeout(120000)});
    const p=await res.json();
    if(!res.ok)throw Error(p.error||'规划器未响应');
    const spec=p.plan?.n||{},query=spec['bili.search']?.keyword||'';
    const topic=query.includes('挪德卡莱')&&query.includes('世界任务');
    const bound=spec['bili.video']?.id===sample.expected.compactPlan.n['bili.video'].id;
    const hits=p.discovery.hits.map(h=>h.id),disclosed=p.discovery.contracts.map(c=>c.id);
    const row={condition,trial,text,model:p.model,status:p.status,coverage:p.coverage,firstHits:p.discovery.firstHits,
      recalled:required.every(id=>hits.includes(id)),disclosed,source:p.source,reason:p.reason,plan:p.plan,
      topic,bound,pass:p.status==='approved'&&topic&&bound,ms:p.timings.totalMs};
    rows.push(row);console.log(condition,trial,row.recalled,row.pass,row.ms);
    await writeFile(new URL('../../docs/manual-0002-evaluation/minimum.json',import.meta.url),JSON.stringify(rows,null,2)+'\n');
  }
}
