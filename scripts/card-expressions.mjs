// Each constructor contains a fixed set of nodes. Only earlier selections can supply inputs.
import '../dist/atomic-protocol.js';
const catalog=new Map(globalThis.AtomicProtocol.manifest().map(c=>[c.id,c]));
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const letters='abcd';
const meanings={query:'搜索词',keyword:'关键词',id:'来源记录 ID',name:'包名',period:'下载统计时间窗',title:'百科词条名',
  lang:'百科语言代码',from:'出发站',to:'到达站',date:'乘车日期 YYYY-MM-DD','train-no':'车次内部编号',category:'arXiv 分类代码',
  language:'编程语言',symbols:'股票代码列表',symbol:'股票代码',group:'市场分组',topic:'新闻栏目',location:'地点',author:'作者'};

// A field can be type-compatible in the offline manifest yet absent in real source rows.
function outputFor(source,target,arg){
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

export function entityBindings(source,target){
  const links=[];
  for(const arg of target.args){
    const field=outputFor(source,target,arg);
    if(field)links.push({from:source.id,field:field.name,to:target.id,param:arg.name});
  }
  return links;
}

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
