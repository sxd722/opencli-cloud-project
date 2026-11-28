// Each constructor contains a fixed set of nodes. Only earlier selections can supply inputs.
import '../dist/atomic-protocol.js';
import '../dist/atomic-flow.js';
export const {entityBindings}=globalThis.AtomicFlow;
const catalog=new Map(globalThis.AtomicProtocol.manifest().map(c=>[c.id,c]));
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const letters='abcd';
const meanings={query:'搜索词',keyword:'关键词',id:'来源记录 ID',name:'包名',period:'下载统计时间窗',title:'百科词条名',
  lang:'百科语言代码',from:'出发站',to:'到达站',date:'乘车日期 YYYY-MM-DD','train-no':'车次内部编号',category:'arXiv 分类代码',
  language:'编程语言',symbols:'股票代码列表',symbol:'股票代码',group:'市场分组',topic:'新闻栏目',location:'地点',author:'作者'};

function nodeOptions(nodes,index){
  const target=nodes[index];
  let options=[{on:'',links:[]}];
  for(let i=0;i<index;i++){
    const source=nodes[i],links=entityBindings(source,target);
    const modes=links.length?[{tag:letters[i],links}]:[];
    if(source.id==='12306.stations'){
      for(const arg of target.args.filter(a=>a.type==='station')){
        modes.push({tag:letters[i]+'_'+arg.name,links:[{from:source.id,field:'name',to:target.id,param:arg.name}]});
      }
    }
    const additions=[];
    for(const mode of modes){
      for(const o of options){
        if(o.links.some(l=>mode.links.some(e=>l.param===e.param)))continue;
        additions.push({on:o.on+mode.tag,links:[...o.links,...mode.links]});
      }
    }
    options=options.concat(additions);
  }
  // This adapter needs the URL/token retained from a real search result.
  if(target.id==='xiaohongshu.note')options=options.filter(o=>o.links.some(l=>l.from==='xiaohongshu.search'&&l.param==='id'));
  return options.map(o=>{
    const slots=target.args.filter(a=>!o.links.some(l=>l.param===a.name));
    const properties={};
    if(o.on)properties.on={type:'string',enum:[o.on],description:'跟随所选上游记录'+(o.on.includes('_from')?'作为出发站':o.on.includes('_to')?'作为到达站':'')};
    slots.forEach((arg,i)=>{properties['v'+(i+1)]={type:'string',description:meanings[arg.name]||arg.name}});
    return {...o,slots,schema:object(properties)};
  });
}

const upstreamLists={
  'douban.subject':['douban.search'],'imdb.title':['imdb.search'],'bilibili.video':['bilibili.search'],
  'xiaohongshu.note':['xiaohongshu.search'],'wikipedia.summary':['wikipedia.search'],
  'arxiv.paper':['arxiv.recent','arxiv.search','arxiv.author'],'crates.crate':['crates.search'],
  'npm.package':['npm.search'],'npm.downloads':['npm.search'],'12306.train':['12306.trains'],'12306.price':['12306.trains']
};

// A rail detail consumes an opaque identifier and the segment from the same result row.
export function railSource(id){
  if(catalog.get(id)?.args.some(a=>a.type==='trainId'))return upstreamLists[id]?.[0];
}

export function includeRailSources(ids,available,limit){
  const selected=new Set();
  for(const id of ids){
    const source=railSource(id);
    const group=source&&available.has(source)?[source,id]:[id];
    if(group.filter(key=>!selected.has(key)).length+selected.size<=limit)
      for(const key of group)selected.add(key);
    if(selected.size===limit)break;
  }
  return [...selected];
}

export function checkRailInputs(graph,request){
  for(const node of graph.nodes){
    const native=AtomicProtocol.toolId(node.id),source=railSource(native);
    if(!source)continue;
    const expected=entityBindings(catalog.get(source),catalog.get(native));
    const incoming=graph.links.filter(e=>e.to===node.id);
    if(incoming.some(({from})=>AtomicProtocol.toolId(from)===source&&expected.every(edge=>incoming.some(e=>e.from===from&&e.field===edge.field&&e.param===edge.param))))continue;
    const literal=node.inputs.find(i=>i.param==='train-no')?.value;
    if(!incoming.length&&typeof literal==='string'&&/^\d[A-Z0-9]{11}$/i.test(literal)&&request?.match(/[A-Z0-9]+/gi)?.includes(literal))continue;
    throw Error(node.id+' 需要绑定车次余票的所选记录（内部编号、出发站、到达站、日期），或使用用户提供的完整内部编号和区间。');
  }
}

function sourceFirst(ids){
  const pending=ids.slice(),ordered=[];
  while(pending.length){
    const index=pending.findIndex(id=>!upstreamLists[id]?.some(source=>pending.includes(source)));
    ordered.push(pending.splice(index,1)[0]);
  }
  return ordered.map(id=>catalog.get(id));
}

export function expressionMenu(ids){
  if(!ids.length||ids.length>4||new Set(ids).size!==ids.length||ids.some(id=>!catalog.has(id)))throw Error('无效的工具目录');
  const menu=new Map();
  for(let mask=1;mask<(1<<ids.length);mask++){
    const nodes=sourceFirst(ids.filter((_,i)=>mask&(1<<i)));
    const options=nodes.map((_,i)=>nodeOptions(nodes,i));
    if(options.some(group=>!group.length))continue;
    const name='cards_'+nodes.map(c=>ids.indexOf(c.id)+1).join('_'),properties={};
    options.forEach((group,i)=>{
      const alternatives=group.map(o=>o.schema);
      properties[letters[i]]={description:nodes[i].id,...(group.length===1?alternatives[0]:{anyOf:alternatives})};
    });
    const description=nodes.map((c,i)=>letters[i]+' = '+c.id).join('，');
    const tool={type:'function',function:{name,description,strict:true,parameters:object(properties)}};
    menu.set(name,{tool,nodes,options});
  }
  return menu;
}

function exactKeys(value,keys){
  return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
}

export function expandExpression(entry,values){
  if(!entry||!exactKeys(values,entry.nodes.map((_,i)=>letters[i])))throw Error('卡片表达式的节点无效');
  const links=[];
  const nodes=entry.nodes.map((c,i)=>{
    const value=values[letters[i]];
    const option=entry.options[i].find(o=>exactKeys(value,o.schema.required)&&(!o.on||value.on===o.on));
    if(!option)throw Error(c.id+' 的表达式不在本次可用选项内');
    links.push(...option.links);
    const inputs=option.slots.map((arg,j)=>({param:arg.name,value:value['v'+(j+1)]}));
    return {id:c.id,inputs};
  });
  return {nodes,links};
}
