import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {compileGraph} from '../../scripts/compose.mjs';
const dir=new URL('./local/',import.meta.url);
const read=name=>readFile(new URL(name,dir),'utf8');
const write=(name,value)=>writeFile(new URL(name,dir),JSON.stringify(value,null,2)+'\n');
const digest=s=>createHash('sha256').update(s).digest('hex');
const raw=(await read('labels.jsonl')).trim().split('\n').map(JSON.parse);
const byIndex=[...new Map(raw.map(r=>[r.index,r])).values()].sort((a,b)=>a.index-b.index);
const unique=new Set();
for(const r of byIndex){
 const errors=[];
 if(unique.has(r.text))errors.push('重复需求');
 if(r.accepted)unique.add(r.text);
 const gold=r.kind==='graph-first'&&r.ids.some(id=>!r.hits.includes(id));
 r.seedRecallMiss=gold;
 if(gold&&r.status==='unsupported')errors.push('候选缺失，无法作为不支持的金标');
 if(r.graph){
  for(const n of r.graph.nodes){
   for(const {param,value} of n.inputs){
    if(param==='train-no'&&/^[GDKZTCSY]\d+$/i.test(value))errors.push('车次展示代码不能替代内部编号');
    if(/(?:^id$|Id$|train-no)/.test(param)&&!r.text.includes(value))errors.push('标识符缺少依据');
   }
  }
  const decoded=AtomicProtocol.decode(compileGraph(r.graph,new Set(r.hits)),AtomicProtocol.manifest());
  r.replay=r.graph.links.every(e=>decoded.links.some(l=>Object.entries(e).every(([k,v])=>l[k]===v)));
  if(!r.replay)errors.push('绑定回放不一致');
 }
 if(errors.length){r.accepted=false;r.filterErrors=errors}
}
await writeFile(new URL('dataset.jsonl',dir),byIndex.map(r=>JSON.stringify(r)).join('\n')+'\n');
const accepted=byIndex.filter(r=>r.accepted);
const signature=digest(accepted.map(r=>JSON.stringify([r.index,r.text,r.source])).join('\n'));
const buckets=new Map();
for(const r of accepted){
 const group=r.status||((r.graph.links.length?'linked':'literal')+'-'+r.review.verdict);
 if(!buckets.has(group))buckets.set(group,[]);
 buckets.get(group).push(r);
}
for(const bucket of buckets.values())bucket.sort((a,b)=>digest(a.text).localeCompare(digest(b.text)));
const sample=[];
while(sample.length<Math.min(120,accepted.length)){
 for(const bucket of buckets.values())if(bucket.length&&sample.length<120)sample.push(bucket.pop());
}
if(process.argv.includes('--score')){
 const audit=JSON.parse(await read('human-review.json'));
 if(audit.signature!==signature||sample.length!==120||audit.rows.length!==sample.length||
    sample.some(r=>!audit.rows.some(a=>a.index===r.index&&typeof a.correct==='boolean')))throw Error('请逐条完成本批120项人工审核');
 const correct=audit.rows.filter(r=>r.correct).length;
 await write('audit.json',{hash:byIndex[0].hash,signature,checked:sample.length,correct});
 console.log('Human audit',correct,'/',sample.length);
}else{
 const out={signature,rows:sample.map(r=>({index:r.index,text:r.text,today:r.today,source:r.source,coverage:r.review.verdict,correct:null,note:''}))};
 // Keep completed human decisions intact on reruns.
 try{await writeFile(new URL('human-review.json',dir),JSON.stringify(out,null,2),{flag:'wx'})}catch(e){if(e.code!=='EEXIST')throw e}
}
console.log(JSON.stringify({attempted:byIndex.length,accepted:accepted.length,graphs:accepted.filter(r=>r.graph).length,linked:accepted.filter(r=>r.graph?.links.length).length,sample:sample.length}));
