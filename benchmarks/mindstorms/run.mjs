import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';
import {instructions,templates} from '../../scripts/mindstorms-contracts.mjs';
import {compileTable,detailMenu,requestContract,tablePrompt,tableTool} from '../../scripts/mindstorms-table.mjs';
import {askLocal} from '../../scripts/mindstorms-local.mjs';
import {tool} from '../../scripts/gateway.mjs';
const cases=JSON.parse(await readFile(new URL(process.env.MIND_CASES||'cases.json',import.meta.url),'utf8'));
function fixture(id,args,seed){
  const names=['alpha','beta','gamma','delta','epsilon','eta','theta'],offset=seed===1?2:0;
  if(seed===2)return [];
  switch(id){
    case 'npm.search':return names.map(n=>({name:args.query+'-'+n,version:'1.0'}));
    case 'npm.package':{
      const i=names.findIndex(n=>args.name.endsWith(n));
      if(seed===3&&i===1)throw Error('测试来源读取失败');
      return [{name:args.name,license:['Apache-2.0','MIT',null,'MIT','BSD-3-Clause','ISC','MIT'][(i+offset)%7]}];
    }
    case 'npm.downloads':return [20,80,null,250,250,10,10].map((v,i,a)=>({day:'2026-11-'+(10+i),package:args.name,downloads:a[(i+offset)%7]}));
    case '12306.trains':return names.map((n,i)=>({train_no:'N'+i,code:'G'+i,date:args.date,from:args.from,to:args.to}));
    case '12306.price':{const i=(Number(args['train-no'].slice(1))+offset)%7;if(seed===3&&i===1)throw Error('测试来源读取失败');
      return ['一等座','二等座'].map((seat,j)=>({seat,currency:'CNY',price:[[348,480,180,null,180,850,20],[300,140,600,120,120,180,1]][j][i]}))}
    case '12306.train':return [{station:args.from,time:'08:00'},{station:args.to,time:'13:00'}];
    case 'yahoo-finance.quote':return [{symbol:args.symbol,price:seed===1?.22:.21}];
    default:throw Error('夹具没有 '+id);
  }
}
const stable=x=>JSON.stringify(x,Object.keys(x).sort());
async function fingerprint(source,seed){
  const steps=Mindstorms.compile(source),calls=[],inputs={},selection={};
  if(seed===1)for(const s of steps)if(s.op==='input.number')inputs[s.alias]=42;
  const read=async(id,args)=>{calls.push(id+' '+stable(args));return fixture(id,args,seed)};
  let result=await Mindstorms.evaluate(steps,{read,inputs});
  if(seed===1){
    for(const s of steps){const rows=result.env.get(s.alias);if(Array.isArray(rows)&&rows.length>1)selection[s.alias]=rows[1].key}
    calls.length=0;result=await Mindstorms.evaluate(steps,{read,inputs,selection});
  }
  const last=result.env.get(steps.at(-1).alias);
  return {inputs:steps.filter(s=>s.op==='input.number').map(s=>s.initial),calls:[...new Set(calls)].sort(),data:Array.isArray(last)?last.map(r=>r.data):last};
}
export async function score(c,result){
  if(c.decision)return c.decision===result.status;
  if(!result.source||result.status!=='approved')return false;
  for(const seed of [0,1,2,3])if(!isDeepStrictEqual(await fingerprint(c.source,seed),await fingerprint(result.source,seed)))return false;
  return true;
}
const signatures=Mindstorms.tools.map(id=>{const c=AtomicProtocol.manifest().find(c=>c.id===id);return id+'('+c.args.map(a=>a.name).join(',')+') -> '+c.fields.map(f=>f.name+':'+f.type).join(',')});
async function local(c,arm){
  const menus=Object.entries(templates).map(([k,t])=>tool(k,t.label,t.slots));
  const options=[...(arm==='table'?[tableTool]:arm==='cards'?menus:[tool('program','生成 Flow',{source:'程序'})]),tool('clarify','缺参',{reason:'说明'}),tool('unsupported','必要能力未提供',{reason:'说明'})];
  let diagnostic,first=false;const drafts=[];
  for(let i=0;i<2;i++){
    try{
      const draft=await askLocal((arm==='table'?tablePrompt+' ':'')+instructions+(arm==='lambda'?'行表达式写 row => row.field，map 的新增列写在闭包之前，例如 map(q, total = row => row.price * n)。':''),{text:c.text,signatures,diagnostic,...(arm==='table'?{contract:requestContract(c.text),detailExtraSlots:detailMenu(Mindstorms.tools)}:{})},options,AbortSignal.timeout(90000));
      drafts.push(draft);
      if(['clarify','unsupported'].includes(draft.name))return {status:draft.name,first:i===0,drafts};
      let source=draft.name==='table'?compileTable(draft.args,requestContract(c.text),Mindstorms.tools).source:draft.name==='program'?draft.args.source:templates[draft.name].flow(draft.args);
      if(arm==='lambda'){
        for(const line of source.split('\n'))if(/=\s*(?:filter|map|sort|argmin|argmax|reduce)\(/.test(line)&&!/,\s*count\)\s*$/.test(line)&&!line.includes('row =>'))throw Error('该实验臂需要显式 row => 行表达式');
        // Normalize only the row-expression argument, outside JSON strings.
        source=source.split('\n').map(line=>line.replace(/^(\s*\w+\s*=\s*(?:map|filter|sort|reduce|argmin|argmax)\([^,]+,\s*(?:(?:\w+\s*=\s*|\w+,\s*))?)row\s*=>\s*(.*)$/,(_,head,expr)=>head+expr.replace(/"(?:\\.|[^"\\])*"|\brow\.(\w+)/g,(token,field)=>field?'.'+field:token))).join('\n');
      }
      Mindstorms.compile(source);first=i===0;return {status:'approved',source,first,drafts};
    }catch(e){diagnostic=e.message}
  }
  return {status:'invalid',diagnostic,drafts};
}
async function production(c){
  const origin=process.env.COMPOSER_URL||'http://127.0.0.1:8086';
  const r=await fetch(origin+'/api/planner/plan',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({mode:'mindstorms',text:c.text}),signal:AbortSignal.timeout(180000)});
  const d=await r.json();return {status:d.status||'error',source:d.source,model:d.model,attempts:d.attempts,reason:d.reason||d.error,contract:d.contract,repairs:d.repairs,disclosed:d.discovery?.contracts?.map(c=>c.id)};
}
async function main(){
  const mode=process.argv[2]||'selftest';
  if(!['selftest','production','flow','lambda','cards','table'].includes(mode))throw Error('mode: selftest | production | flow | lambda | cards | table');
  const base=new URL('runs/',import.meta.url);await mkdir(base,{recursive:true});let index=0;
  const all=[];
  async function worker(){
    while(index<cases.length){
      const c=cases[index++],start=Date.now();let r;
      try{
        r=mode==='selftest'?{source:c.source,status:c.decision||'approved'}:mode==='production'?await production(c):await local(c,mode);
        r.pass=await score(c,r);
      }catch(e){r={...r,pass:false,error:e.message}}
      all.push({id:c.id,ms:Date.now()-start,...r});
    }
  }
  await Promise.all(Array.from({length:mode==='production'?2:1},worker));
  all.sort((a,b)=>a.id.localeCompare(b.id));const file=new URL(process.env.MIND_OUT||mode+'.json',base);
  await writeFile(file,JSON.stringify(all,null,2));const times=all.map(r=>r.ms).sort((a,b)=>a-b);
  console.log(mode,all.filter(r=>r.pass).length+'/'+all.length,'P50',times[Math.ceil(times.length*.5)-1],'ms · P90',times[Math.ceil(times.length*.9)-1],'ms',file.pathname);
  if(mode==='selftest'&&all.some(r=>!r.pass))process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
