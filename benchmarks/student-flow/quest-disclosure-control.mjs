// After quest-probe.mjs: node --experimental-test-module-mocks --env-file=.env benchmarks/student-flow/quest-disclosure-control.mjs
import {mock} from 'node:test';
import {readFile,writeFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import * as gateway from '../../scripts/gateway.mjs';
import * as discovery from '../../scripts/discovery.mjs';
const sample=JSON.parse(await readFile(new URL('./manual/manual-0002.json',import.meta.url)));
const ids=AtomicProtocol.decode(sample.reference.compactPlan,AtomicProtocol.manifest()).nodes.map(n=>n.id);
// Vary only the disclosed set. All Flow generation instructions, validation and review remain the production path.
mock.module('../../scripts/discovery.mjs',{namedExports:{...discovery,planRetrievalQueries:async()=>[],
  fuseRankings:([rows])=>rows.filter(r=>ids.includes(r.id)),shortlist:rows=>rows.filter(r=>ids.includes(r.id))}});
mock.module('../../scripts/gateway.mjs',{namedExports:{...gateway,ask:(...args)=>
  args[2].some(t=>t.function.name==='describe')?{name:'describe',args:{ids},model:'fixed-disclosure'}:gateway.ask(...args)}});
const {composeRequest}=await import('../../scripts/compose.mjs');
const path=new URL('../../docs/manual-0002-evaluation/results.json',import.meta.url);
const report=JSON.parse(await readFile(path));
report.directTitleControl??={text:report.conditions.find(c=>c.id==='explicit').text+' 小红书直接读取 B 站搜索列表中选中行的标题，与取视频详情并行；即使详情没加载出来，也能查笔记。'};
for(const c of [...report.conditions, report.directTitleControl]){
  if(c.fixedDisclosure)continue;
  const p=await composeRequest(c.text,AbortSignal.timeout(120000),'flow');
  c.fixedDisclosure={status:p.status,coverage:p.coverage,contracts:p.discovery.contracts.map(x=>x.id),source:p.source,
    reason:p.reason,graph:p.graph,ms:p.timings.totalMs,exact:isDeepStrictEqual(p.plan,sample.reference.compactPlan)};
}
await writeFile(path,JSON.stringify(report,null,2)+'\n');
