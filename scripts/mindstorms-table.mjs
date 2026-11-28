import './mindstorms-contracts.mjs';

const string={type:'string'},strings={type:'array',items:string};
const manifest=new Map(AtomicProtocol.manifest().map(c=>[c.id,c]));
export function detailSlots(root,child){
  if(!Mindstorms.families[root]?.includes(child))throw Error('当前来源不能绑定 '+child);
  const target=manifest.get(child);
  const bound=new Set(AtomicFlow.entityBindings(manifest.get(root),target).map(e=>e.param));
  return target.args.filter(a=>!bound.has(a.name)).map(a=>a.name);
}
export function detailMenu(available){
  return Object.fromEntries(Object.entries(Mindstorms.families).filter(([root])=>available.includes(root)).map(([root,children])=>[root,
    Object.fromEntries(children.filter(id=>available.includes(id)).map(id=>[id,detailSlots(root,id)]))]));
}
const operations=['rows','count','sum','mean','min','max','argmin','argmax','asc','desc','map'];
const slots={
  roots:{type:'array',items:{type:'object',properties:{tool:string,args:strings},required:['tool','args'],additionalProperties:false},description:'Independent root reads in order, literal arguments in signature order. The last root drives detail.'},
  detail:{type:'string',description:'Bound child tool ID, or empty. The host supplies entity arguments.'},
  extra:{...strings,description:'Only unbound literal arguments of the child, e.g. ["last-week"].'},
  limit:{type:'integer',description:'0 = follow selection; 1–6 = fixed first N parents, unchanged on selection.'},
  initial:{type:'string',description:'Default of user-adjustable numeric input n, or empty.'},
  where:{type:'string',description:'Optional row predicate e.g. .seat == "二等座" and .price <= n. Use != for exclusions, or for alternatives.'},
  result:{type:'string',enum:operations,description:'rows preserves all matching rows in source order. argmin/argmax preserve all tied rows. min/max return one number.'},
  expr:{type:'string',description:'Numeric or sort field, or arithmetic for map, e.g. .downloads or n / .price. Empty for rows/count.'},
  column:{type:'string',description:'New column name for map only.'}
};
export const tableTool={type:'function',function:{name:'table',description:'读取独立来源、按需联动详情、筛选、返回指定形态。宿主负责实体引用、批量读取和保留并列。',strict:true,parameters:{type:'object',properties:slots,required:Object.keys(slots),additionalProperties:false}}};
export const tablePrompt='优先用 table 填槽。roots 只填实际需要的源，选中/批量详情填 detail，不知道所选记录 ID 时由宿主绑定。聚合只在用户要求时做，不额外投影、筛选或排序。列表或日期用 rows/argmin/argmax，极值数字用 min/max。where 使用 Flow 行谓词。初值/可调金额/阈值放 initial，表达式引用 n。一个 map 保留原列。示例：先搜候选、点选看详情 -> roots=[{tool:"npm.search",args:["css"]}], detail="npm.package", limit=0；同一来源取前三个固定候选 -> limit=3。模型只填槽，不写引用。对于 table 表达不了的多级联动或多步变换用 program。确实缺少根参数才 clarify，执行交易或强求全站穷举等必需能力超出限定只读采样时 unsupported 优先于问参。';

const numeral={'零':0,'一':1,'二':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10};
function number(word){
  if(/^\d+$/.test(word))return Number(word);
  if(word.includes('十')){const [tens,units]=word.split('十');return (numeral[tens]??1)*10+(numeral[units]??0)}
  return numeral[word];
}
// Only explicit evidence overrides slots. Mixed or negated requests stay with the planner.
export function requestContract(text){
  const c={};
  const bounds=[...text.matchAll(/(?:前|排头|开头(?:拿|取)?|头|第(?=一(?:个|项|班|趟)))([一二两三四五六七八九十\d]+)\s*(?:个|项|班|趟|条|份|名|种)/g)];
  const sizes=new Set(bounds.map(m=>number(m[1])));
  const follow=/(?:我(?:点|选)(?:中|择)?哪|(?:点|选)哪(?:一|个|班|项|趟)|(?:选中|所选)(?:的|车次|包|记录|项|\s+[a-zA-Z0-9_@./-]+)|光标.{0,6}(?:移到|停在)|跟随.{0,5}(?:选择|选中))/u.test(text);
  if(sizes.size===1&&!follow&&!/(?:不(?:要|限|只)|不限于)\s*(?:只取|看|取)?(?:前|头)/.test(text))c.limit=[...sizes][0];
  else if(follow&&!sizes.size&&!/(?:不随|不跟随|别跟随|逐[个项条车班一]|依次|批量|分别|多选)/.test(text))c.limit=0;
  const low=/最(?:低|少|小|便宜)|谷底|谷值|低谷/.test(text);
  const high=/最(?:高|多|大|贵)|峰(?:顶|值)|高峰/.test(text);
  const scalar=/数值|一个数字|多少钱|次数是多少|值是多少|有多高|有多低/.test(text);
  const record=/哪(?:一|几|些|个|天|趟|班)|对应.{0,6}(?:记录|日期|车|包|行)|并列|同分|所有包和日期|(?:最高|最低)价车次/.test(text);
  const valueOnly=scalar||(!record&&/最[大小高低]值/.test(text));
  if(!/(?:不要|忽略|去掉)(?:最|峰|高峰)|(?:然后|再对).{0,12}(?:累计|平均|排序)/.test(text)&&low!==high&&valueOnly!==record&&!/(?:排序|从高|从低|升序|降序|前[二三四五六两\d]+名)/.test(text)){
    c.result=(record?'arg':'')+(low?'min':'max');
  }
  const column=/(?:新增|增加|添加|列名(?:为|叫)?)\s*[\x60“"]?([a-zA-Z_]\w*)[\x60”"]?\s*(?:列|$|[，。 ,])/.exec(text);
  if(column)c.column=column[1];
  const initial=/(?:初始(?:值|金额)?|初值)\s*(-?\d+(?:\.\d+)?)/.exec(text);
  if(initial)c.initial=initial[1];
  if(!initial&&!/调(?:整|节)|可调|可改|能改|修改|输入|滑块|默认|试算|不同(?:的)?(?:阈值|门槛|预算)/.test(text)){
    const cutoffs=[...text.matchAll(/(?:不(?:超过|低于|少于|高于)|至少(?:有)?|至多|低于|少于|高于|大于|超过|不到|[<>]=?)\s*(-?\d+(?:\.\d+)?)/g)];
    if(cutoffs.length===1)c.fixedThreshold=Number(cutoffs[0][1]);
  }
  if(!c.result&&/(?:多少(?:个|条|天)|有几个|候选数量|阈值的天数)/.test(text))c.result='count';
  if(!c.result&&!column&&!/(?:不要|不用|高于|低于|超过|大于|小于)(?:看|算)?(?:日均|平均|均价)/.test(text)&&/(?:日均下载量|(?:均价|均值)(?:多少|[？。?]?\s*$))/.test(text))c.result='mean';
  if(/哪些是|授权为|筛掉|不超过\s*\d|低于\s*\d|至少有\s*\d|不到\s*\d/.test(text))c.predicate=true;
  return c;
}
function assert(ok,msg){if(!ok)throw Error(msg)}
function fragment(s){assert(typeof s==='string'&&!/[\r\n]/.test(s),'行表达式必须为单行字符串');return s.trim()}
const literals=args=>{assert(Array.isArray(args)&&args.every(v=>typeof v==='string'),'读取参数需要字符串数组');return args.map(v=>JSON.stringify(v))};
export function compileTable(a,contract,available){
  assert(Array.isArray(a.roots)&&a.roots.length&&a.roots.length<=4,'需要 1–4 个独立来源');
  let parent;const lines=[],repairs=[];
  const readId=id=>{assert(available.includes(id),'未披露的读取 '+id);return id};
  for(const [i,root] of a.roots.entries()){
    parent='s'+(i+1);lines.push(parent+' = '+readId(root.tool)+'('+literals(root.args).join(', ')+')');
  }
  const repair=(slot,old,next)=>{if(next!==undefined&&next!==old){repairs.push({slot,from:old,to:next});return next}return old};
  const limit=repair('limit',a.limit,contract.limit);
  assert(Number.isInteger(limit)&&limit>=0&&limit<=6,'详情批量上限为 6 个来源，不能扩大或静默截短');
  if(a.detail){
    const child=readId(a.detail),root=a.roots.at(-1).tool;
    const slots=detailSlots(root,child),params=manifest.get(child).args;
    let extra=literals(a.extra);
    if(extra.length!==slots.length){
      if(!slots.length)extra=[];
      else if(extra.length===params.length)extra=extra.filter((_,i)=>slots.includes(params[i].name));
      else throw Error('extra 只需 '+slots.join(', '));
      repairs.push({slot:'extra',from:a.extra,to:extra.map(v=>JSON.parse(v))});
    }
    const args=limit?[parent,child,limit,...extra]:[parent,...extra];
    lines.push('d = '+(limit?'enrich':child)+'('+args.join(', ')+')');parent='d';
  }else{
    assert(!a.extra?.length&&!a.limit,'缺少详情工具');
    // A limit on independent root rows requires a different program. Do not silently ignore it.
    assert(contract.limit===undefined,'需要候选列表及其绑定的详情工具');
  }
  let where=fragment(a.where),expr=fragment(a.expr);
  let initial=repair('initial',fragment(a.initial),contract.initial);
  if(initial&&Number(initial)===contract.fixedThreshold){
    // Substitute only the scalar identifier, never a quoted value or a field called .n.
    const inline=s=>s.replace(/"(?:\\.|[^"\\])*"|\.\w+|\b[A-Za-z_]\w*\b/g,t=>t==='n'?String(contract.fixedThreshold):t);
    if(inline(where)!==where&&inline(expr)===expr){
      where=inline(where);initial=repair('initial',initial,'');
    }
  }
  if(initial){
    assert(/^-?\d+(?:\.\d+)?$/.test(initial)&&Number.isFinite(Number(initial)),'数字输入初值无效');
    lines.push('n = input.number("参数", '+Number(initial)+')');
  }
  if(contract.predicate&&!where)throw Error('原句指定筛选条件，where 需要填写相应字段谓词');
  if(where){lines.push('f = filter('+parent+', '+where+')');parent='f'}
  const result=repair('result',a.result,contract.result);
  assert(operations.includes(result),'未知结果形态');
  if(!expr&&['min','max','mean','sum','argmin','argmax'].includes(result)){
    const schema=new Map([...(a.detail&&limit?Mindstorms.fields(a.roots.at(-1).tool):[]),...Mindstorms.fields(a.detail||a.roots.at(-1).tool)]);
    const numeric=[...schema].filter(([,type])=>type==='number');
    if(numeric.length===1)expr=repair('expr',expr,'.'+numeric[0][0]);
  }
  if(result==='count')lines.push('r = reduce('+parent+', count)');
  else if(['min','max','sum','mean'].includes(result))lines.push('r = reduce('+parent+', '+result+', '+expr+')');
  else if(['argmin','argmax'].includes(result))lines.push('r = '+result+'('+parent+', '+expr+')');
  else if(['asc','desc'].includes(result))lines.push('r = sort('+parent+', '+expr+', '+result+')');
  else if(result==='map'){
    const column=repair('column',fragment(a.column),contract.column);
    assert(/^[a-zA-Z_]\w*$/.test(column),'需要新增列名');
    lines.push('r = map('+parent+', '+column+' = '+expr+')');
  }
  const source=lines.join('\n'),steps=Mindstorms.compile(source,available);
  if(initial){
    function usesInput(e){return e&&(e.ref==='n'||usesInput(e.left)||usesInput(e.right)||usesInput(e.arg))}
    assert(steps.some(s=>usesInput(s.expr)),'数值输入 n 必须参与筛选或计算');
  }
  return {source,steps,repairs};
}
