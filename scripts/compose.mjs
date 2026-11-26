import '../dist/atomic-protocol.js';
import {ask,tool} from './gateway.mjs';
import {bestEffort,reviewInstruction,reviewTool,reviewDecision} from './coverage.mjs';
import {readFlow,flowSignatures} from './flow.mjs';
import {discover} from './discovery.mjs';
import {expressionMenu,expandExpression} from './card-expressions.mjs';

const protocol=globalThis.AtomicProtocol;
const catalog=protocol.manifest();
const byId=new Map(catalog.map(c=>[c.id,c]));
const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const list=items=>({type:'array',items});
const fn=(name,description,parameters)=>({type:'function',function:{name,description,strict:true,parameters}});
const stops=[tool('clarify','缺少必要信息',{reason:'需要用户补充什么'}),tool('unsupported','核心需求无法读取或请求写入',{reason:'说明原因'})];

export function compileGraph({nodes,links},disclosed){
  if(!Array.isArray(nodes)||nodes.length<1||nodes.length>4||!Array.isArray(links)||links.length>12)throw Error('组合规模无效');
  const seen=new Set(),filled=new Set();
  const hostNodes=nodes.map(({id,inputs})=>{
    if(!disclosed.has(id)||!byId.has(id)||seen.has(id))throw Error('工具未经披露或被重复使用');
    seen.add(id);
    const c=byId.get(id),args={};
    if(!Array.isArray(inputs))throw Error('参数格式错误');
    for(const {param,value} of inputs){
      if(!c.args.some(a=>a.name===param)||Object.hasOwn(args,param))throw Error(id+' 输入不存在或重复');
      if(typeof value!=='string'||!value.trim()||value.length>160||/^\s*-|[\x00-\x1f]/.test(value))throw Error(id+' 输入值无效');
      args[param]=value.trim();filled.add(id+':'+param);
    }
    return {id,args};
  });
  const hostLinks=links.map(({from,field,to,param})=>{
    if(!seen.has(from)||!seen.has(to)||filled.has(to+':'+param))throw Error('连接引用了缺失的节点或重复赋值');
    filled.add(to+':'+param);
    return {from,field,to,param};
  });
  for(const id of seen){
    for(const a of byId.get(id).args)if(!filled.has(id+':'+a.name))throw Error(id+' 缺少 '+a.name);
  }
  // The browser uses the same codec to check field types, ports and acyclicity.
  return protocol.encode({nodes:hostNodes,links:hostLinks,group:'all'},catalog);
}
const describeTool=ids=>fn('describe','选择完成用户目标需要展开的 1 到 4 个命令，先选上游再选下游，可包含备选',obj({ids:list({type:'string',enum:ids})}));
export async function composeRequest(request,signal,mode='compose'){
  const start=performance.now(),timings={retrievalMs:0,disclosureMs:0,modelMs:0,reviewMs:0};
  async function timed(key,fn){
    const t=performance.now();try{return await fn()}finally{timings[key]+=Math.round(performance.now()-t)}
  }
  const {ranked,describe}=await timed('retrievalMs',()=>discover(request));
  const hits=new Map();
  function include(rows,n){for(const {id,label,score} of rows.slice(0,n))if(!hits.has(id))hits.set(id,{id,label,score})}
  include(ranked,14);
  const discovery={queries:[request],hits:[...hits.values()],contracts:[]};
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  const context={today,request};
  let model;
  function finish(data){return {...data,mode,model,discovery,timings:{...timings,totalMs:Math.round(performance.now()-start)}}}
  const choose=()=>timed('disclosureMs',()=>ask(
    bestEffort+' 你负责按需披露真实只读工具。仅依据原句选需要的搜索、列表和下游详情或统计。初步候选缺能力时可重新语义检索一个具体子目标。不要把某一站的实体当成另一站的 ID。按数据流顺序披露，上游搜索在详情之前。用户问当前的比较或排名时，优先选择能按主题搜索近期评测报道或讨论的工具；这类比较请求的首批候选如果没有主题新闻搜索或技术讨论搜索，必须先用 discover_more 补检索这种能力；检索词描述工具用途，如“按关键词搜新闻报道”。参考报道不能当作榜单。',
    {...context,candidates:[...hits.values()].map(({id,label})=>({id,label}))},
    [describeTool([...hits.keys()]),...(discovery.queries.length===1?[tool('discover_more','用另一条描述补充检索缺失能力',{query:'具体子目标和来源'})]:[]),...stops],signal));
  let selection=await choose();model=selection.model;
  if(selection.name==='discover_more'){
    const q=selection.args.query;
    if(typeof q!=='string'||!q.trim()||q.length>200)throw Error('补充检索词无效');
    discovery.queries.push(q);include((await timed('retrievalMs',()=>discover(q))).ranked,10);
    discovery.hits=[...hits.values()];selection=await choose();
  }
  if(selection.name!=='describe')return finish({status:selection.name,reason:selection.args.reason});
  const ids=selection.args.ids;
  if(!Array.isArray(ids)||ids.length<1||ids.length>4||new Set(ids).size!==ids.length||ids.some(id=>!hits.has(id)))throw Error('披露选择无效');
  discovery.contracts=ids.map(id=>{
    const native=describe(id),c=byId.get(id);
    if(!native.readOnly||!c)throw Error('工具不可用');
    return {id,label:hits.get(id).label,nativeColumns:native.outputs,browser:native.browser,
      ...(id==='bilibili.video'?{cardDisplay:'OpenCLI 的 field/value 行经宿主展开。若返回 thumbnail，详情卡展示这张真实封面；换选视频时随 BV 号更新。'}:{}),
      inputs:c.args.map(({name,type,def})=>({name,type,example:def})),bindableOutputs:c.fields};
  });
  const planInput={...context,contracts:discovery.contracts,
    interaction:'上游列表默认选中第一条，选择变更后自动重读下游。IMDb 详情等待用户明确选片。'};
  const choices=discovery.contracts.map(c=>({id:c.id,purpose:c.label,availableData:c.nativeColumns,cardDisplay:c.cardDisplay}));
  let plan,graph,expression,source,repairs;
  if(mode==='flow'){
    const instruction=bestEffort+' 写 Composer Flow，每行 alias = 完整工具名(位置参数)。字符串用 JSON 双引号；裸别名表示跟随已声明节点的选中记录。实体一次传一个别名，其他参数按签名顺序填写。示例 a = bilibili.search("海浪")，下一行 b = bilibili.video(a)。不用布局代码、字段名、注释或围栏。独立分支直接引用共同上游。';
    const draft=await timed('modelMs',()=>ask(instruction,{...context,choices,signatures:flowSignatures(ids)},
      [tool('flow','提交完整 Flow 程序',{source:'逐行赋值原文'}),...stops],signal,650));
    if(draft.name!=='flow')return finish({status:draft.name,reason:draft.args.reason});
    source=draft.args.source;
    try{
      const parsed=readFlow(source,ids);
      if(parsed.status)return finish({...parsed,source});
      ({graph,repairs}=parsed);
      plan=compileGraph(graph,new Set(ids));
    }catch(error){return finish({status:'invalid',reason:error.message,source})}
  }else{
    const menu=expressionMenu(ids);
    const instruction=bestEffort+' 选择一个卡片构造器，只填用户需要的字面值。每个字母代表一个组件，on 选择跟随哪个上游；独立读取省略 on。以函数描述和各槽位说明为准。比如 a 搜电影、b 看选中影片，只需 a={v1:"片名"}、b={on:"a"}。禁止编造业务 ID。能关联就选对应的 on；用户只要并列资料时分别读取。没有权威排名时可提供相关评测线索，交复核指出局限。';
    const draft=await timed('modelMs',()=>ask(instruction,{...context,choices},[...Array.from(menu.values(),e=>e.tool),...stops],signal,650));
    if(!menu.has(draft.name))return finish({status:draft.name,reason:draft.args.reason});
    try{
      graph=expandExpression(menu.get(draft.name),draft.args);
      plan=compileGraph(graph,new Set(ids));
    }catch(e){return finish({status:'invalid',reason:e.message})}
    expression={name:draft.name,args:draft.args};
  }
  const review=await timed('reviewMs',()=>ask(reviewInstruction+' 检查需要随所选记录变化的输入是否绑定，逐日和汇总不可混称。',
    {...planInput,graph},[reviewTool],signal));
  return finish({...reviewDecision(review.args,plan),graph,expression,source,repairs});
}
