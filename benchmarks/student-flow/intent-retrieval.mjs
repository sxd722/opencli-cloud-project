// node --env-file=.env benchmarks/student-flow/intent-retrieval.mjs
import {readFile,writeFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {discover,shortlist} from '../../scripts/discovery.mjs';
const read=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const quest=await read('manual/manual-0002.json'),rail=await read('manual/manual-0001.json');
const old=await read('../../docs/manual-0002-evaluation/results.json');
const rows=[];
for(const [tag,s,text] of [['quest-1',quest,quest.text],['explicit',quest,old.conditions[1].text],['rail',rail,rail.text],['quest-2',quest,quest.text],['quest-3',quest,quest.text]]){
  const res=await fetch((process.env.COMPOSER_URL||'http://127.0.0.1:8086').replace(/\/$/,'')+'/api/planner/plan',{
    method:'POST',headers:{Origin:new URL(process.env.COMPOSER_URL||'http://127.0.0.1:8086').origin,'Content-Type':'application/json'},
    body:JSON.stringify({mode:'flow',text}),signal:AbortSignal.timeout(120000)
  });
  const p=await res.json();
  if(!res.ok||!p.discovery?.firstHits)throw Error(p.error||'服务未返回意图召回记录');
  const reference=(s.reference||s.expected).compactPlan;
  const ids=AtomicProtocol.decode(reference,AtomicProtocol.manifest()).nodes.map(n=>n.id);
  const d=p.discovery,sameBudget=shortlist((await discover(text)).ranked,d.firstHits.length).map(h=>h.id);
  const matches=hits=>ids.filter(id=>hits.includes(id)).length;
  const row={tag,text,expected:ids,facets:d.facets,warning:d.analysisWarning,queries:d.queries,
    raw:d.rawHits,rawRecall:matches(d.rawHits),sameBudget,rawSameBudgetRecall:matches(sameBudget),
    first:d.firstHits,firstRecall:matches(d.firstHits),final:d.hits.map(h=>h.id),disclosed:d.contracts.map(c=>c.id),
    status:p.status,coverage:p.coverage,source:p.source,reason:p.reason,
    exact:isDeepStrictEqual(reference.n,p.plan?.n),timings:p.timings};
  rows.push(row);
  console.log(tag,row.rawRecall,row.rawSameBudgetRecall,row.firstRecall,row.exact,d.firstHits.length,d.facets);
}
await writeFile(new URL('../../docs/manual-0002-evaluation/intent-retrieval.json',import.meta.url),JSON.stringify(rows,null,2)+'\n');
