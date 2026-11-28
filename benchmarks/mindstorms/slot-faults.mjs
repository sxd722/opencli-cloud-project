import {readFile,writeFile} from 'node:fs/promises';
import {compileTable,requestContract} from '../../scripts/mindstorms-table.mjs';
import {score} from './run.mjs';

const read=async file=>JSON.parse(await readFile(new URL(file,import.meta.url),'utf8'));
const flip={min:'argmin',max:'argmax',argmin:'min',argmax:'max'};
const samples=[];
async function strict(c,args,contract,available){
  try{return await score(c,{status:'approved',source:compileTable(args,contract,available).source})}
  catch{return false}
}
for(const [suite,file] of [['cases','production-final'],['paraphrases','paraphrases-final']]){
  const cases=await read(suite+'.json'),run=await read('runs/'+file+'.json');
  for(const c of cases){
    const delivered=run.find(r=>r.id===c.id);
    const last=delivered?.attempts?.at(-1);
    if(!delivered?.pass||last?.name!=='table')continue;
    const contract=requestContract(c.text),available=delivered.disclosed,args=last.args;
    const steps=Mindstorms.compile(delivered.source),terminal=steps.at(-1);
    const method=terminal.op==='reduce'?terminal.method:terminal.op;
    const faults=[];
    if(Object.hasOwn(flip,method))faults.push(['result',flip[method]]);
    const detail=steps.find(s=>s.id&&s.parent);
    if(detail)faults.push(['limit',detail.limit?0:3]);
    for(const [slot,wrong] of faults){
      const fault={...args,[slot]:wrong},unprotected={...contract};delete unprotected[slot];
      samples.push({id:c.id,slot,wrong,without:await strict(c,fault,unprotected,available),with:await strict(c,fault,contract,available)});
    }
  }
}
await writeFile(new URL('runs/slot-faults.json',import.meta.url),JSON.stringify(samples,null,2));
for(const slot of ['result','limit']){
  const group=samples.filter(s=>s.slot===slot);
  console.log(slot,group.length,'faults; passed without / with targeted host rule:',group.filter(s=>s.without).length,group.filter(s=>s.with).length);
}
