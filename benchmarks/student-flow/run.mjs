import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
try{process.loadEnvFile(fileURLToPath(new URL('../../.env',import.meta.url)))}catch(e){if(e.code!=='ENOENT')throw e}
const base=fileURLToPath(new URL('./',import.meta.url));
function run(program,args){
 const result=spawnSync(program,args,{cwd:root,env:process.env,stdio:'inherit',windowsHide:true});
 if(result.error)throw result.error;
 if(result.status!==0)throw Error('子进程未完成 '+args[0]);
}
const node=(name,...args)=>run(process.execPath,[base+name,...args]);
const command=process.argv[2]||'train';
if(command==='pilot')node('collect.mjs','600');
if(command==='expand'){
 const audit=JSON.parse(await readFile(new URL('./local/audit.json',import.meta.url),'utf8'));
 if(audit.checked!==120||audit.correct<114)throw Error('请先完成120项人工复核，至少114项正确');
 let count=0;
 while(count<6000){
  node('dataset.mjs');
  const rows=(await readFile(new URL('./local/dataset.jsonl',import.meta.url),'utf8')).trim().split('\n').map(JSON.parse);
  count=rows.filter(r=>r.accepted).length;
  if(count>=6000)break;
  const end=Math.min(18000,Math.max(...rows.map(r=>r.index))+1+Math.min(800,6000-count));
  if(end<=rows.length)throw Error('达到18000条教师请求上限，请检查样本保留率');
  node('collect.mjs',String(end));
 }
}
if(['pilot','train','expand'].includes(command)){
 node('dataset.mjs');
 node('backups.mjs');
 run(process.env.STUDENT_PYTHON||'python',[base+'student.py','train']);
}else throw Error('使用 pilot、train 或 expand');
