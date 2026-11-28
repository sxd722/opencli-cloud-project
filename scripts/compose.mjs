import '../dist/atomic-protocol.js';
import {outputCandidates,missingOutputs} from './tool-outputs.mjs';
import {prepareRecall,recallForAnalysis} from './recall-intent.mjs';
import {journeys,journeyPlan,followsJourney} from './site-journeys.mjs';
import {ask,tool} from './gateway.mjs';
import {bestEffort,reviewInstruction,reviewTool,reviewDecision} from './coverage.mjs';
import {readFlow,flowSignatures} from './flow.mjs';
import {discoverBySite,shortlist,fuseRankings,rankIntent} from './discovery.mjs';
import {expandComponents} from './site-components.mjs';
import {teacherSlots} from './slot-candidates.mjs';
import {expressionMenu,expandExpression,includeRailSources,checkRailInputs} from './card-expressions.mjs';

const protocol=globalThis.AtomicProtocol;
const {toolId}=protocol;
const catalog=protocol.manifest();
const byId=new Map(catalog.map(c=>[c.id,c]));
const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const list=items=>({type:'array',items});
const fn=(name,description,parameters)=>({type:'function',function:{name,description,strict:true,parameters}});
const stops=[tool('clarify','缺少必要信息',{reason:'需要用户补充什么'}),tool('unsupported','核心需求无法读取或请求写入',{reason:'说明原因'})];

export function compileGraph({nodes,links},disclosed,request){
  if(!Array.isArray(nodes)||nodes.length<1||nodes.length>4||!Array.isArray(links)||links.length>12)throw Error('组合规模无效');
  const seen=new Set(),filled=new Set();
  const hostNodes=nodes.map(({id,inputs})=>{
    if(!disclosed.has(toolId(id))||!byId.has(toolId(id))||seen.has(id))throw Error('工具未经披露或节点实例标识重复');
    seen.add(id);
    const c=byId.get(toolId(id)),args={};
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
    for(const a of byId.get(toolId(id)).args)if(!filled.has(id+':'+a.name))throw Error(id+' 缺少 '+a.name);
  }
  // The browser uses the same codec to check field types, ports and acyclicity.
  if(request!==undefined)checkRailInputs({nodes,links},request);
  return protocol.encode({nodes:hostNodes,links:hostLinks,group:'all'},catalog);
}
const describeTool=ids=>fn('describe','选择完成用户目标需要展开的 1 到 4 个命令，先选上游再选下游，可包含备选',obj({ids:{...list({type:'string',enum:ids}),minItems:1,maxItems:4}}));
export async function composeRequest(request,signal,mode='compose',prepared){
  const start=performance.now(),timings={analysisMs:0,retrievalMs:0,disclosureMs:0,modelMs:0,reviewMs:0};
  async function timed(key,fn){
    const t=performance.now();try{return await fn()}finally{timings[key]+=Math.round(performance.now()-t)}
  }
  const analysis=prepared||await timed('analysisMs',()=>prepareRecall(request,signal));
  const facets=analysis.queries,analysisWarning=analysis.searchWarning;
  const needs=analysis.photoSubject==='selected-place'?[...(analysis.needs||[]),{kind:'place',site:'any'}]:analysis.needs;
  const {sites,branches,cujs,results:[raw,...expanded]}=await timed('retrievalMs',()=>recallForAnalysis(request,analysis));
  const {ranked,describe}=raw;
  const merged=fuseRankings([ranked,...expanded.map((r,i)=>rankIntent(facets[i],r.ranked))],14);
  const hits=new Map(merged.map(row=>[row.id,row]));
  const questionTools=new Set(branches.flatMap(q=>q.tools));
  for(const row of ranked)if(questionTools.has(row.id))hits.set(row.id,row);
  const groups=outputCandidates(needs,ranked.map(r=>r.id));
  const discussionOptions=branches.filter(q=>q.paths.length&&branches.length<=2).flatMap(q=>q.paths);
  const lacksDiscussion=ids=>discussionOptions.length&&!discussionOptions.some(path=>path.every(id=>ids.includes(id)));
  for(const group of groups)for(const id of group.ids)if(!hits.has(id))hits.set(id,ranked.find(r=>r.id===id));
  function include(rows,n){for(const row of shortlist(rows,n))if(!hits.has(row.id))hits.set(row.id,row)}
  const components=[];
  function addComponents(matches,rows){
    const byTool=new Map(rows.map(r=>[r.id,r]));
    for(const {id} of matches){
      const c=journeys[id];
      if(components.includes(id)||!c.tools.every(tool=>byTool.has(tool)))continue;
      components.push(id);
      for(const tool of c.tools)if(!hits.has(tool))hits.set(tool,byTool.get(tool));
    }
  }
  addComponents(cujs,ranked);
  const discovery={analysis,sites,branches,cujs:[...cujs],components,queries:[request],facets,analysisWarning,rawHits:shortlist(ranked,14).map(h=>h.id),
    firstHits:merged.map(h=>h.id),hits:[...hits.values()],contracts:[]};
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  const weekday=new Date(today+'T12:00:00Z').getUTCDay();
  const saturdayOffset=weekday===0?-1:(6-weekday);
  const shifted=offset=>new Date(Date.parse(today+'T12:00:00Z')+offset*86400000).toISOString().slice(0,10);
  const context={today,thisWeekend:[shifted(saturdayOffset),shifted(saturdayOffset+1)],request,subquestions:branches,
    evidence:'在四节点预算内覆盖各子问题。报道和当事人意见分别取证。要看群体反馈，选可按主题搜到原帖并读正文、评论的组合。搜索词参考对应子问题的 sources.query，按目标站点语言填写，不同站点分别措辞；按所选记录取详情或评论用同一上游别名。',
    analysis:{intent:analysis.intent,objects:analysis.objects,uses:analysis.uses},availableOutputs:groups,
    ...(analysis.photoSubject==='selected-place'?{interactionOrder:'用户选择地点。先用城市和地点类别查门店，笔记搜索引用所选门店；如有活动也引用同一门店。'}:{}),
    disclosure:'召回表示候选，展开表示本轮查看详细契约，两者都不代表全部可用命令。请按真实用途判断。',
    ...(hits.has('12306.trains')?{rail:'铁路查询未指定乘车日期时请追问日期，today 仅用于换算明天等相对日期。点一趟看票价须先用 12306.trains 查余票，再用 12306.price(车次别名)；宿主从同一行绑定四项。12306.train 只读经停站。G1 等展示车次不能作为内部编号。'}:{})};
  let model;
  function finish(data){return {...data,mode,model,discovery,timings:{...timings,totalMs:Math.round(performance.now()-start)}}}
  const choose=(correction='')=>timed('disclosureMs',()=>ask(
    bestEffort+' 你负责按需披露真实只读工具。根据用户目标和分析，按产出选择最短链：选定实体、检索该实体的内容、读取所需模态、按位置和日期查活动，可以是四个不同动作。看实拍要有可显示的媒体输出，正文详情不含原图。地点查询用提供结构化位置的实体列表。活动按位置与日期查询时优先选有对应输入的工具；事件名称关键词不能代表用户所选地点。不要为不需要的文字详情额外占位。初步候选缺能力时可重新语义检索一个具体子目标。不要把某一站的实体当成另一站的 ID。按数据流顺序披露，上游搜索在详情之前。用户问当前的比较或排名时，优先选择能按主题搜索近期评测报道或讨论的工具；这类比较请求的首批候选如果没有主题新闻搜索或技术讨论搜索，必须先用 discover_more 补检索这种能力；检索词描述工具用途，如“按关键词搜新闻报道”。参考报道不能当作榜单。优先选择与原句用途和所需输出一致的固定 CUJ 编号。允许追加原子工具，或在来源、动作或所需字段不匹配时自由组合。',
    {...context,...(correction?{correction}:{}),components:components.map(id=>({id,type:journeys[id].type,label:journeys[id].label,tools:journeys[id].tools})),candidates:[...hits.values()].map(({id,label})=>({id,label,description:describe(id).description}))},
    [describeTool([...hits.keys(),...components]),...(!correction&&discovery.queries.length===1?[tool('discover_more','用另一条描述补充检索缺失能力',{query:'具体子目标和来源'})]:[]),...stops],signal));
  let fixed,selection;
  const preferred=journeys[analysis.preflight?.preferredJourney];
  if(mode==='flow'&&preferred&&components.includes(preferred.id)){
    const fit=await timed('disclosureMs',()=>ask('你负责选择一个固定的只读用户流程。若它覆盖原句的来源、动作及所需结果，请直接填槽使用；需要不同步骤、两次搜索不同对象或额外来源时选自由组合。必要日期或实体缺失时追问。英文新闻检索使用简短英文关键词。只执行只读请求。',{request,today,thisWeekend:context.thisWeekend,journey:{label:preferred.label,tools:preferred.tools}},
      [tool('use_journey',preferred.label,preferred.slots),tool('compose_freely','改用自由组合',{reason:'当前流程缺少什么'}),...stops],signal));
    model=fit.model;
    if(stops.some(s=>s.function.name===fit.name))return finish({status:fit.name,reason:fit.args.reason});
    if(fit.name==='compose_freely')discovery.journeyFallback=fit.args.reason;
    if(fit.name==='use_journey'){
      try{
        const source=AtomicFlow.writePlan(protocol.decode(journeyPlan(preferred.id,fit.args),catalog));
        const {graph}=readFlow(source,preferred.tools);
        fixed={source,graph,plan:compileGraph(graph,new Set(preferred.tools),request)};
        selection={name:'describe',model,args:{ids:[preferred.id]}};
        discovery.fixedJourney=preferred.id;
      }catch(e){discovery.journeyFallback=e.message}
    }
  }
  selection??=await choose();model=selection.model;
  if(selection.name==='discover_more'){
    const q=selection.args.query;
    if(typeof q!=='string'||!q.trim()||q.length>200)throw Error('补充检索词无效');
    const extra=await timed('retrievalMs',()=>discoverBySite([q]));
    discovery.queries.push(q);discovery.sites=[...new Set([...sites,...extra.sites])];include(extra.results[0].ranked,10);addComponents(extra.cujs,extra.results[0].ranked);for(const j of extra.cujs)if(!discovery.cujs.some(c=>c.id===j.id))discovery.cujs.push(j);
    discovery.hits=[...hits.values()];selection=await choose();
  }
  const valid=ids=>Array.isArray(ids)&&ids.length>=1&&ids.length<=4&&new Set(ids).size===ids.length&&ids.every(id=>hits.has(id));
  if(selection.name==='describe'){
    const ids=expandComponents(selection.args.ids,components,journeys);
    const gaps=valid(ids)?missingOutputs(groups,ids):[];
    if(!valid(ids)||gaps.length||lacksDiscussion(ids))selection=await choose('重新选择 1 至 4 个命令。每个不同问题要有证据。可在同一问题的重复来源中取舍。要核实实际使用反馈时请选择一条完整 paths（搜帖子、看所选正文或视频、看对应评论），余下一个位置留给其他问题。'+JSON.stringify({gaps,discussionOptions}));
  }
  if(selection.name!=='describe')return finish({status:selection.name,reason:selection.args.reason});
  discovery.selectedComponents=selection.args.ids?.filter(id=>components.includes(id));
  const selected=expandComponents(selection.args.ids,components,journeys);
  if(!valid(selected))return finish({status:'invalid',reason:'披露需要 1 至 4 个不同的候选工具。'});
  const ids=includeRailSources(selected,hits,4);
  // If the model selected a community search but omitted its readers on both
  // attempts, complete that path when one tool can still serve the other question.
  if(lacksDiscussion(ids)){
    const path=discussionOptions.find(p=>ids.includes(p[0]));
    const other=branches.find(q=>!q.paths.length);
    const provider=other&&ids.find(id=>other.tools.includes(id)&&!path?.includes(id));
    if(path&&(!other||provider)){
      ids.splice(0,ids.length,...(provider?[provider]:[]),...path);
      discovery.completedPath=path;
    }
  }
  discovery.contracts=ids.map(id=>{
    const native=describe(id),c=byId.get(id);
    if(!native.readOnly||!c)throw Error('工具不可用');
    return {id,label:hits.get(id).label,nativeColumns:native.outputs,browser:native.browser,
      ...(id==='bilibili.video'?{cardDisplay:'宿主用所选 BV 号装载 B 站官方嵌入播放器，点击播放，也可打开原站；若返回 thumbnail 则展示封面。换选视频时三者一起更新，播放可用性由来源决定。'}:{}),
      ...(id==='yahoo-finance.quote'?{cardDisplay:'也支持外汇，例如 CNYCAD=X。宿主对合法货币对显示单位汇率和可输入金额的参考换算器，未给金额也可以先出卡。报价可能已取整到小数两位。'}:{}),
      purpose:native.description,inputs:c.args.map(({name,type,def})=>({name,type,example:def})),bindableOutputs:c.fields};
  });
  const selectedJourneys=(discovery.selectedComponents||[]).map(id=>({id,tools:journeys[id].tools,usage:'后续工具跟随第一步选中的记录'}));
  const planInput={...context,contracts:discovery.contracts,
    interaction:'上游列表默认选中第一条，选择变更后自动重读下游。IMDb 详情等待用户明确选片。'};
  const chosenOutputs=outputCandidates(needs,ids);
  function wiringError(graph){
    const path=discussionOptions.find(p=>p.every(id=>ids.includes(id)));
    if(path){
      const [root,detail,replies]=path;
      if(!graph.links.some(edge=>toolId(edge.from)===root&&toolId(edge.to)===detail&&graph.links.some(l=>[edge.from,edge.to].includes(l.from)&&toolId(l.to)===replies)))
        return '为实际体验的同一选中记录连接正文和评论：'+path.join('、');
    }
    for(const key of discovery.selectedComponents||[]){
      if(!followsJourney(graph,key))return journeys[key].label+'需要保留这些步骤及其联动：'+journeys[key].tools.join('、');
    }
    if(analysis.photoSubject==='selected-place'&&ids.includes('xiaohongshu.search')&&
      !graph.links.some(l=>toolId(l.to)==='xiaohongshu.search'&&l.param==='keyword'&&byId.get(toolId(l.from))?.fields.some(f=>f.type==='placeContext')))
      return '搜门店必须先于搜笔记。让笔记搜索引用所选地点的别名。';
  }
  const choices=discovery.contracts.map(c=>({id:c.id,purpose:c.purpose,availableData:c.nativeColumns,cardDisplay:c.cardDisplay}));
  let plan,graph,expression,source,repairs;
  if(fixed){({plan,graph,source}=fixed)}else if(mode==='flow'){
    const instruction=bestEffort+' 写 Composer Flow，每行 alias = 完整工具名(位置参数)。字符串用 JSON 双引号；裸别名表示跟随已声明节点的选中记录。实体一次传一个别名，其他参数按签名顺序填写。示例 a = bilibili.search("海浪")，下一行 b = bilibili.video(a)。不用布局代码、字段名、注释或围栏。同一工具可用不同别名多次调用，分别填各自的检索词；下游引用对应别名。独立分支直接引用共同上游。地点实体名称供内容搜索，位置供带日期范围的活动查询；媒体读取绑定内容搜索结果。使用 thisWeekend 换算本周末。';
    const generate=(correction='')=>timed('modelMs',()=>ask(instruction+correction+' 原句明确要求“选一个再看详情/简介/版本”时，为此披露的详情工具必须实际进入 Flow 并引用搜索别名。搜索本身不能代替点击联动。',{...context,choices,selectedJourneys,signatures:flowSignatures(ids)},
      [tool('flow','提交完整 Flow 程序',{source:'逐行赋值原文'}),...stops],signal,650));
    let draft=await generate();
    if(draft.name==='flow'){
      try{
        const parsed=readFlow(draft.args.source,ids);
        if(parsed.graph){
          const gaps=missingOutputs(chosenOutputs,parsed.graph.nodes.map(n=>toolId(n.id)));
          const issue=wiringError(parsed.graph);
          if(gaps.length||issue)draft=await generate('修正上次 Flow：'+[issue,...gaps.map(g=>g.ids.join(' 或 '))].filter(Boolean).join('；'));
        }
      }catch(error){draft=await generate('按已披露签名修复这次编译错误：'+error.message)}
    }
    if(draft.name!=='flow')return finish({status:draft.name,reason:draft.args.reason});
    source=draft.args.source;
    try{
      const parsed=readFlow(source,ids);
      if(parsed.status)return finish({...parsed,source});
      ({graph,repairs}=parsed);
      const issue=wiringError(graph);if(issue)throw Error(issue);
      plan=compileGraph(graph,new Set(ids),request);
    }catch(error){return finish({status:'invalid',reason:error.message,source})}
  }else{
    const menu=expressionMenu(ids);
    const instruction=bestEffort+' 选择一个卡片构造器，只填用户需要的字面值。每个字母代表一个组件，on 选择跟随哪个上游；独立读取省略 on。以函数描述和各槽位说明为准。比如 a 搜电影、b 看选中影片，只需 a={v1:"片名"}、b={on:"a"}。禁止编造业务 ID。能关联就选对应的 on；用户只要并列资料时分别读取。没有权威排名时可提供相关评测线索，交复核指出局限。';
    const draft=await timed('modelMs',()=>ask(instruction,{...context,choices,selectedJourneys},[...Array.from(menu.values(),e=>e.tool),...stops],signal,650));
    if(!menu.has(draft.name))return finish({status:draft.name,reason:draft.args.reason});
    try{
      graph=expandExpression(menu.get(draft.name),draft.args);
      const issue=wiringError(graph);if(issue)throw Error(issue);
      plan=compileGraph(graph,new Set(ids),request);
    }catch(e){return finish({status:'invalid',reason:e.message})}
    expression={name:draft.name,args:draft.args};
  }
  discovery.appliedJourneys=components.filter(id=>followsJourney(graph,id));
  const review=await timed('reviewMs',()=>ask(reviewInstruction+' 检查需要随所选记录变化的输入是否绑定，逐日和汇总不可混称。',
    {...planInput,graph},[reviewTool],signal));
  const decision=reviewDecision(review.args,plan);
  let slots,slotWarning;
  if(mode==='flow'&&decision.plan){
    try{slots=await timed('modelMs',()=>teacherSlots(request,graph,signal))}
    catch(e){signal.throwIfAborted();slotWarning=e.message;slots=Object.fromEntries(graph.nodes.map(n=>[n.id,[n.id]]))}
  }
  return finish({...decision,graph,expression,source,repairs,slots,slotWarning});
}
