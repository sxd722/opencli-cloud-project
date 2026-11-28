/* Shared Composer Flow grammar for the model planner and the local editor. */
(function(){
'use strict';
// A field can be type-compatible in the offline manifest yet absent in real source rows.
function outputFor(source,target,arg){
  // A generic text field is insufficient evidence for a search by location or event name.
  if(target.id==='huodongxing.events'&&['qs','city'].includes(arg.name)&&source.id.split('.')[0]!=='huodongxing')return;
  if(arg.name==='lang'||arg.name==='language')return;
  if(arg.type==='doubanId'&&!source.id.startsWith('douban.'))return;
  if(arg.type==='imdbId'&&!source.id.startsWith('imdb.'))return;
  if(target.id==='wikipedia.summary'&&arg.name==='title'&&source.id!=='wikipedia.search')return;
  const fields=source.fields.filter(f=>globalThis.AtomicProtocol.compatible(f.type,arg.type));
  const exact=fields.find(f=>f.name===arg.name);
  if(exact)return exact;
  if(arg.type==='station')return; // An unqualified station cannot stand for both endpoints.
  if(arg.type==='query'){
    for(const name of ['company','title','name','station','location','symbol']){
      const field=fields.find(f=>f.name===name);
      if(field)return field;
    }
    return;
  }
  return fields.length===1?fields[0]:undefined;
}

function entityBindings(source,target){
  const links=[];
  for(const arg of target.args){
    const field=outputFor(source,target,arg);
    if(field)links.push({from:source.id,field:field.name,to:target.id,param:arg.name});
  }
  return links;
}

const toolId=globalThis.AtomicProtocol.toolId;
const catalog=new Map(globalThis.AtomicProtocol.manifest().map(c=>[c.id,c]));
const identifier=/^[A-Za-z_]\w*/;
const header=/^([A-Za-z_]\w*)\s*=\s*([a-z0-9][a-z0-9-]*\.[a-z][a-z0-9-]*)\s*\(/;
const projection=/^(origin|destination)\s*\(\s*([A-Za-z_]\w*)\s*\)/;
const quoted=/^"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/;
const stops={clarify:{date:'请补充乘车日期。',from:'请补充出发地。',to:'请补充目的地。',query:'请补充查询对象。'},
  unsupported:{write:'此工作台只支持读取。',capability:'已披露的能力无法满足这项必要条件。'}};

function parseArgs(text){
  const args=[];
  let rest=text.trim();
  while(rest){
    let match;
    if((match=quoted.exec(rest)))args.push({value:JSON.parse(match[0])});
    else if((match=projection.exec(rest)))args.push({alias:match[2],project:match[1]});
    else if((match=identifier.exec(rest)))args.push({alias:match[0]});
    else throw Error('需要带双引号的字符串或已声明别名');
    rest=rest.slice(match[0].length).trim();
    if(rest){
      if(!rest.startsWith(',')||!rest.slice(1).trim())throw Error('参数分隔符无效');
      rest=rest.slice(1).trim();
    }
  }
  return args;
}

function slotHint(arg){
  if(arg.name==='period')return '时间窗 "last-week" 或 "last-month"';
  if(arg.type==='date')return '日期 "YYYY-MM-DD"';
  return arg.name;
}

function validateLiteral(slot,value){
  if(slot.name==='period'&&!['last-week','last-month'].includes(value))throw Error('下载时间窗无效');
  if(slot.type==='date'){
    const day=new Date(value+'T00:00:00Z');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(+day)||day.toISOString().slice(0,10)!==value)throw Error('日期无效');
  }
}

function flowSignatures(instances){
  const ids=[...new Set(instances.map(toolId))],signatures=[];
  for(const id of ids){
    const target=catalog.get(id);
    if(!['xiaohongshu.note','huodongxing.local-events'].includes(id))signatures.push(id+'('+target.args.map(slotHint).join(', ')+')');
    for(const sourceId of ids.filter(s=>s!==id)){
      const links=entityBindings(catalog.get(sourceId),target);
      if(links.length)signatures.push(id+'('+['所选的 '+sourceId+' 记录（一个别名）',
        ...target.args.filter(a=>!links.some(e=>e.param===a.name)).map(slotHint)].join(', ')+')');
    }
    if(id.startsWith('wttr.')&&ids.includes('12306.trains'))signatures.push(id+'(origin(t) 或 destination(t)，t 是选中车次)');
  }
  return signatures;
}

function readFlow(raw,ids){
  if(typeof raw!=='string'||!raw.trim()||raw.length>5000)throw Error('Flow 文本为空或过长');
  const repairs=[];
  let src=raw.trim();
  const fenced=/^\x60{3}(?:flow)?[ \t]*\r?\n([\s\S]+?)\r?\n\x60{3}$/.exec(src);
  if(fenced&&!/^\s*\x60{3}/m.test(fenced[1])){src=fenced[1].trim();repairs.push('移除完整 Flow 围栏')}
  const decision=/^(clarify|unsupported)\("([a-z]+)"\)$/.exec(src);
  if(decision&&Object.hasOwn(stops[decision[1]],decision[2]))return {status:decision[1],reason:stops[decision[1]][decision[2]],repairs};
  const lines=src.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(!lines.length||lines.length>4)throw Error('Flow 要求一到四条声明');
  const aliases=new Map(),nodes=[],links=[];
  for(const [i,line] of lines.entries()){
    try{
      const m=header.exec(line);
      if(!m||!line.endsWith(')'))throw Error('需要逐行赋值，例如 a = bbc.news()');
      const [,alias,id]=m,target=catalog.get(id);
      if(!target||!ids.includes(id)||aliases.has(alias))throw Error('工具未披露或别名重复');
      const ordinal=nodes.filter(n=>toolId(n.id)===id).length+1;
      const key=ordinal===1?id:id+'#'+ordinal;
      let args=parseArgs(line.slice(m[0].length,-1));
      let bound=[];
      if(args[0]?.alias&&!args[0].project){
        const source=aliases.get(args[0].alias);
        if(!source)throw Error('上游别名尚未声明');
        bound=entityBindings(source.contract,target).map(e=>({...e,from:source.key,to:key}));
        if(!bound.length)throw Error('这两个工具没有可继承的实体');
        if(args.length>1&&bound.length===target.args.length&&args.length===bound.length&&
          args.every(a=>a.alias===args[0].alias&&!a.project)){
          args=args.slice(0,1);repairs.push('第 '+(i+1)+' 行合并重复整实体参数');
        }
        args=args.slice(1);
      }
      if(id==='huodongxing.local-events'&&!bound.some(e=>e.param==='place'))throw Error('周边活动需要绑定已选地点');
      if(id==='xiaohongshu.note'&&!bound.some(e=>toolId(e.from)==='xiaohongshu.search'))throw Error('笔记详情需要绑定真实搜索结果');
      const slots=target.args.filter(a=>!bound.some(e=>e.param===a.name));
      if(slots.length!==args.length)throw Error('剩余参数应为 '+(slots.map(a=>a.name).join(', ')||'零项'));
      links.push(...bound);
      const inputs=[];
      for(const [j,a] of args.entries()){
        const param=slots[j].name;
        if(Object.hasOwn(a,'value')){validateLiteral(slots[j],a.value);inputs.push({param,value:a.value})}
        else if(a.project&&aliases.get(a.alias)?.contract.id==='12306.trains'&&id.startsWith('wttr.')&&param==='location')
          links.push({from:aliases.get(a.alias).key,field:a.project==='origin'?'from':'to',to:key,param});
        else throw Error('无效的字段投影或别名位置');
      }
      nodes.push({id:key,inputs});aliases.set(alias,{contract:target,key});
    }catch(error){throw Error('第 '+(i+1)+' 行：'+error.message)}
  }
  return {graph:{nodes,links},repairs};
}

// Flow describes data dependencies. Presentation stays with the host during local replay.
function writePlan(plan){
  if(!plan.nodes.length)return '';
  if(plan.nodes.length>4)throw Error('Flow 最多表达四个节点');
  const pending=plan.nodes.slice(),aliases=new Map(),lines=[];
  while(pending.length){
    const index=pending.findIndex(n=>plan.links.every(e=>e.to!==n.id||aliases.has(e.from)));
    if(index<0)throw Error('无法排序上游节点');
    const [node]=pending.splice(index,1),target=catalog.get(toolId(node.id));
    const edges=plan.links.filter(e=>e.to===node.id);
    if(edges.some(e=>e.prefix||e.suffix))throw Error('带文本前后缀的连接需要 JSON');
    const args=[];
    if(edges.length){
      const edge=edges[0],ref=aliases.get(edge.from);
      if(node.id.startsWith('wttr.')&&toolId(edge.from)==='12306.trains'&&edges.length===1&&['from','to'].includes(edge.field)&&edge.param==='location'){
        args.push((edge.field==='from'?'origin':'destination')+'('+ref+')');
      }else{
        const expected=entityBindings(catalog.get(toolId(edge.from)),target);
        if(expected.length!==edges.length||!expected.every(b=>edges.some(e=>e.from===edge.from&&e.field===b.field&&e.param===b.param)))
          throw Error('此自定义字段连接需要 JSON');
        args.push(ref);
      }
    }
    for(const slot of target.args){
      if(!edges.some(e=>e.param===slot.name))args.push(JSON.stringify(node.args?.[slot.name]??slot.def));
    }
    const alias='abcd'[lines.length];
    lines.push(alias+' = '+toolId(node.id)+'('+args.join(', ')+')');aliases.set(node.id,alias);
  }
  const source=lines.join('\n');
  readFlow(source,[...aliases.keys()].map(toolId));
  return source;
}

function replayPlan(source,host){
  const parsed=readFlow(source,[...catalog.keys()]);
  if(!parsed.graph)throw Error(parsed.reason);
  const {nodes,links}=parsed.graph;
  const previous=new Map(host.nodes.map(n=>[n.id,n]));
  return {group:host.group,links,nodes:nodes.map(({id,inputs})=>({
    id,size:previous.get(id)?.size??catalog.get(toolId(id)).size,card:previous.get(id)?.card??'A',
    args:Object.fromEntries(inputs.map(i=>[i.param,i.value]))
  }))};
}

globalThis.AtomicFlow = {entityBindings, readFlow, flowSignatures, writePlan, replayPlan};
})();
