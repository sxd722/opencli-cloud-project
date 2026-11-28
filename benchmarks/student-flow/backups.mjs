import {readFile,appendFile} from 'node:fs/promises';
import {candidateMenus,teacherSlots} from '../../scripts/slot-candidates.mjs';
const local=new URL('./local/',import.meta.url),out=new URL('backups.jsonl',local);
const rows=(await readFile(new URL('dataset.jsonl',local),'utf8')).trim().split('\n').map(JSON.parse);
const old=(await readFile(out,'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e})).trim().split('\n').filter(Boolean).map(JSON.parse);
const jobs=rows.filter(r=>r.accepted&&r.graph&&!old.some(x=>x.index===r.index&&x.source===r.source));
let i=0;
async function work(){
 while(i<jobs.length){
  const r=jobs[i++],menus=candidateMenus(r.text,r.graph);
  const slots=await teacherSlots(r.text,r.graph,new AbortController().signal);
  await appendFile(out,JSON.stringify({index:r.index,source:r.source,menus,slots})+'\n');
 }
}
await Promise.all([work(),work(),work()]);
