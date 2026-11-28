// node --experimental-test-module-mocks --env-file=.env benchmarks/student-flow/quest-primary-control.mjs
import {mock} from 'node:test';
import {readFile,writeFile} from 'node:fs/promises';
import * as gateway from '../../scripts/gateway.mjs';
import * as discovery from '../../scripts/discovery.mjs';
const folder=new URL('../../docs/manual-0002-evaluation/',import.meta.url);
const sample=JSON.parse(await readFile(new URL('manual/manual-0002.json',import.meta.url)));
const baseline=JSON.parse(await readFile(new URL('minimum.json',folder))).find(r=>r.condition==='original');
const policy='制作可浏览的攻略卡时，在满足原句硬性要求的前提下，优先保证一条完整的主交互：用合适来源搜索攻略，点选候选即可读取同来源详情。主交互完成后再按需添加其他参考来源。';
mock.module('../../scripts/discovery.mjs',{namedExports:{...discovery,planRetrievalQueries:async()=>[],
  fuseRankings:([rows])=>baseline.firstHits.map(id=>rows.find(r=>r.id===id))}});
let hint='';
mock.module('../../scripts/gateway.mjs',{namedExports:{...gateway,ask:(system,input,tools,...rest)=>{
  const planning=tools.some(t=>['describe','flow'].includes(t.function.name));
  // Same candidates and no second retrieval in either arm; the model chooses what to disclose.
  return gateway.ask(system+(planning?hint:''),input,tools.filter(t=>t.function.name!=='discover_more'),...rest);
}}});
const {composeRequest}=await import('../../scripts/compose.mjs');
const rows=[];
for(let trial=1;trial<=3;trial++)for(const active of [false,true]){
  hint=active?policy:'';
  const p=await composeRequest(sample.text,AbortSignal.timeout(120000),'flow');
  const n=p.plan?.n||{},query=n['bili.search']?.keyword||'';
  rows.push({trial,active,source:p.source,status:p.status,reason:p.reason,disclosed:p.discovery.contracts.map(c=>c.id),
    pass:p.status==='approved'&&query.includes('挪德卡莱')&&query.includes('世界任务')&&n['bili.video']?.id==='@bili.search.id'});
  console.log(trial,active,rows.at(-1).pass);
}
await writeFile(new URL('minimum-policy.json',folder),JSON.stringify({text:sample.text,candidates:baseline.firstHits,policy,rows},null,2)+'\n');
