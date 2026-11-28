import {askLocal} from './mindstorms-local.mjs';
import {ask,tool} from './gateway.mjs';
import {prepareRecall,recallForAnalysis} from './recall-intent.mjs';

import {instructions} from './mindstorms-contracts.mjs';
import {tableTool,tablePrompt,requestContract,compileTable,detailMenu} from './mindstorms-table.mjs';
import {runtime} from './opencli.mjs';
export async function mindPlan(text,signal,prepared){
  const start=performance.now(),analysis=prepared||await prepareRecall(text,signal);
  const {results,cujs}=await recallForAnalysis(text,analysis);
  const ranked=results.flatMap(r=>r.ranked.filter(h=>Mindstorms.tools.includes(h.id)).slice(0,6));
  const ids=new Set(ranked.map(r=>r.id));
  for(const j of cujs)for(const id of Mindstorms.tools)if(id.startsWith(j.site+'.'))ids.add(id);
  for(const [root,children] of Object.entries(Mindstorms.families))if(ids.has(root)||children.some(id=>ids.has(id))){
    ids.add(root);children.forEach(id=>ids.add(id));
  }
  const {commands}=await runtime();
  const available=[...new Set([...ids,...Mindstorms.tools])].filter(id=>commands.get(id)?.access==='read');
  const manifest=AtomicProtocol.manifest(),signatures=available.map(id=>{
    const c=manifest.find(c=>c.id===id);return id+'('+c.args.map(a=>a.name).join(', ')+') -> '+c.fields.map(f=>f.name+':'+f.type).join(', ');
  });
  const decisions=[tool('clarify','缺少根查询参数',{reason:'需要什么'}),tool('unsupported','必要能力不可用',{reason:'缺少什么'})];
  const discovery={analysis,cujs,hits:ranked.filter((h,i)=>ranked.findIndex(r=>r.id===h.id)===i),contracts:available.map(id=>{const c=manifest.find(c=>c.id===id);return {id,inputs:c.args,outputs:c.fields}})};
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  let diagnostic,model;const attempts=[];
  const contract=requestContract(text);
  const baseMenu=[tableTool,...decisions];
  const compose=tool('compose','需要多级读取或多个局部操作，进入自由 Flow',{reason:'table 无法表达的步骤'});
  const program=tool('program','自由组合',{source:'完整 Flow v2'});
  const boundArguments=detailMenu(available);
  const finish=data=>({...data,contract,model,discovery,attempts,timings:{totalMs:Math.round(performance.now()-start)}});
  const local=Boolean(process.env.LOCAL_MODEL_BASE);
  for(let i=0;i<(local?4:3);i++){
    const useLocal=local&&i<2;
    let draft;
    try{
      const input={request:text,today,availableCLI:signatures,detailExtraSlots:boundArguments,contract,diagnostic,previous:diagnostic?attempts.at(-1)?.args:undefined};
      draft=await (useLocal?askLocal:ask)(tablePrompt+' '+instructions,input,[...baseMenu,i===0?compose:program],signal,1000);
    }catch(e){signal.throwIfAborted();if(!useLocal)throw e;diagnostic=e.message;attempts.push({model:'local',diagnostic});continue}
    model=draft.model;attempts.push({name:draft.name,args:draft.args,model,provider:useLocal?'local':'DeepSeek'});
    if(draft.name==='compose'){diagnostic=draft.args.reason;continue}
    if(i===0&&draft.name==='clarify'&&contract.limit!==undefined){diagnostic='选中项的实体参数由实体绑定获得；只核对根查询所需参数。';attempts.at(-1).diagnostic=diagnostic;continue}
    if(i===0&&draft.name==='clarify'&&/能力|工具|接口|披露/.test(draft.args.reason)){diagnostic='再次核查已提供的构造器和输出列。只有用户漏填实体、日期等参数时才追问。';continue}
    if(['clarify','unsupported'].includes(draft.name))return finish({status:draft.name,reason:draft.args.reason});
    try{
      const table=draft.name==='table'?compileTable(draft.args,contract,available):null;
      const source=table?.source??draft.args.source;
      const steps=table?.steps??Mindstorms.compile(source,available);
      if(!table&&contract.result){
        const last=steps.at(-1);
        if((last.op==='reduce'?last.method:last.op)!==contract.result)throw Error('要求的最终结果形态为 '+contract.result);
      }
      if(!table&&contract.limit!==undefined){
        const bound=steps.filter(s=>s.id&&s.parent);
        if(bound.length===1&&(bound[0].limit??0)!==contract.limit)throw Error('详情需要按用户指定范围读取');
      }
      if(steps.some(s=>s.id==='12306.price')){
        const seats=['二等座','一等座','商务座','硬卧','软卧'].filter(s=>text.includes(s));
        if(seats.length===1&&steps.some(s=>['argmin','argmax','reduce'].includes(s.op))){
          const chain=new Set();let cursor=steps.at(-1);
          while(cursor){chain.add(cursor);cursor=steps.find(s=>s.alias===cursor.parent)}
          function restricts(expr){
            if(!expr)return false;
            if(expr.op==='and')return restricts(expr.left)||restricts(expr.right);
            return expr.op==='=='&&[[expr.left,expr.right],[expr.right,expr.left]].some(([a,b])=>a.field==='seat'&&b.literal===seats[0]);
          }
          if(![...chain].some(s=>s.op==='filter'&&restricts(s.expr)))throw Error('极值计算前必须过滤指定席别 '+seats[0]);
        }
      }
      if(!table){
        const review=await ask(instructions+' 检查实体、日期、单位、筛选和运算方向。argmax/argmin 已保留全部并列行。enrich 的上限只针对父行，每个详情返回的全部行都会保留。',{request:text,today,source},[tool('accept','语义匹配',{}),tool('repair','修正语义错误',{reason:'具体遗漏'})],signal);
        if(review.name==='repair')throw Error(review.args.reason);
      }

      return finish({status:'approved',coverage:'partial',repairs:table?.repairs??[],reason:'按本次已读取记录计算',source,plan:{v:8,source}});
    }catch(e){diagnostic=e.message;attempts.at(-1).diagnostic=diagnostic}
  }
  return finish({status:'invalid',reason:diagnostic});
}
