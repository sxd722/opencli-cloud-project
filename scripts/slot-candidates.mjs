import '../dist/atomic-protocol.js';
import {ask} from './gateway.mjs';
const manifest=new Map(AtomicProtocol.manifest().map(c=>[c.id,c]));
// Equivalent reading tasks. An identifier or typed argument must survive substitution unchanged.
const pools=[
 ['hackernews.top','hackernews.best','lobsters.hot','devto.top','juejin.hot','v2ex.hot'],
 ['hackernews.new','lobsters.newest','devto.latest','v2ex.latest'],
 ['36kr.news','bloomberg.main','bbc.news'],
 ['google.news','36kr.search'],
 ['imdb.search','douban.search','tvmaze.search'],
];
const pins={hackernews:/hacker\s*news|\bhn\b/i,lobsters:/lobsters/i,devto:/dev\.?to/i,juejin:/掘金|juejin/i,v2ex:/v2ex/i,'36kr':/36氪|36\s*kr/i,bloomberg:/彭博|bloomberg/i,bbc:/bbc|英国广播/i,google:/谷歌|google/i,imdb:/imdb/i,douban:/豆瓣|douban/i,tvmaze:/tvmaze/i};
export function candidateMenus(text,graph){
 const used=new Set(graph.nodes.map(n=>AtomicProtocol.toolId(n.id)));
 return Object.fromEntries(graph.nodes.map(({id})=>{
  const native=AtomicProtocol.toolId(id),primary=manifest.get(native),source=native.split('.')[0];
  const options=(pools.find(g=>g.includes(native))||[]).filter(other=>{
   if(used.has(other))return false;
   if(other.split('.')[0]!==source&&pins[source]?.test(text))return false;
   const c=manifest.get(other);
   return c.args.length===primary.args.length&&primary.args.every(a=>c.args.some(b=>a.name===b.name&&a.type===b.type))&&
    graph.links.filter(e=>e.from===id).every(e=>c.fields.some(f=>f.name===e.field&&f.type===primary.fields.find(a=>a.name===e.field)?.type));
  });
  return [id,options];
 }));
}
export async function teacherSlots(text,graph,signal){
 const menus=candidateMenus(text,graph),ids=Object.keys(menus).filter(id=>menus[id].length);
 const result=Object.fromEntries(graph.nodes.map(n=>[n.id,[n.id]]));
 if(!ids.length)return result;
 const properties=Object.fromEntries(ids.map(id=>[id,{type:'array',items:{type:'string',enum:menus[id]}}]));
 const schema={type:'function',function:{name:'backups',description:'按同一意图可替换的顺序排列，每槽最多两个备选。',strict:true,parameters:{type:'object',properties,required:ids,additionalProperties:false}}};
 const reply=await ask('主工具已确定。每槽选零到两个满足原句的候补来源。指定来源、排序、内容种类等要求不能放宽；没有等价项返回空数组。', {text,graph,menus},[schema],signal,400);
 for(const id of ids)if(Array.isArray(reply.args[id]))result[id].push(...[...new Set(reply.args[id])].filter(c=>menus[id].includes(c)).slice(0,2));
 return result;
}
