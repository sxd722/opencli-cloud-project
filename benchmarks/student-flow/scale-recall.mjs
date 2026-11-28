import {readFile,writeFile} from 'node:fs/promises';
import {discover,labels} from '../../scripts/discovery.mjs';
import '../../dist/atomic-protocol.js';
const dir=new URL('local/scale/',import.meta.url);
const extra=process.argv.includes('--extend');
// Freeze retrieval descriptions from before the currency capability update for the learning curve.
const {contracts}=JSON.parse(await readFile(new URL('local/contracts.json',import.meta.url),'utf8'));
Object.assign(labels,Object.fromEntries(contracts.map(c=>[c.id,c.label])));
const examples=(await readFile(new URL(extra?'extra.jsonl':'examples.jsonl',dir),'utf8')).trim().split('\n').map(JSON.parse);
for(const name of (extra?[]:['cases.json','round2_cases.json'])){
 const cases=JSON.parse(await readFile(new URL('../composer-flow/'+name,import.meta.url)));
 for(const c of cases){
  const graph={nodes:[],links:[]};let status,source;
  for(const [id,args] of Object.entries(c.expected)){
   if(!id.includes('.')){status=id;source=id+'('+JSON.stringify(args)+')';continue}
   const inputs=[];
   for(const [param,value] of Object.entries(args)){
    if(typeof value==='string')inputs.push({param,value});
    else{const at=value.from.lastIndexOf('.');graph.links.push({from:value.from.slice(0,at),field:value.from.slice(at+1),to:id,param})}
   }
   graph.nodes.push({id,inputs});
  }
  examples.push({split:'frozen',family:c.id,text:c.input,graph,status,source,ids:graph.nodes.map(n=>n.id),fixed:c.tools,today:'2026-11-26'});
 }
}
const lines=[];
for(const [i,r] of examples.entries()){
 const {ranked}=await discover(r.text);
 const hits=ranked.slice(0,14).map(h=>h.id);
 lines.push(JSON.stringify({...r,hits,...(r.fixed?{fixed:ranked.filter(h=>r.fixed.includes(h.id)).map(h=>h.id)}:{})}));
 if(i%2000===0)console.log('recall',i);
}
await writeFile(new URL(extra?'extra-ranked.jsonl':'ranked.jsonl',dir),lines.join('\n')+'\n');
