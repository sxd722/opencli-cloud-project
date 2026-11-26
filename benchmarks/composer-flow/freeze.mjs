// Run from the Composer repository only when refreshing the frozen host contracts.
import {readFileSync,writeFileSync} from 'node:fs';
import {expressionMenu} from '../../scripts/card-expressions.mjs';
const file=name=>new URL(name,import.meta.url);
const cases=JSON.parse(readFileSync(file('cases.json'),'utf8'));
const sets=[...new Map(cases.map(c=>[c.tools.join('|'),c.tools])).values()];
const commands=Object.fromEntries(globalThis.AtomicProtocol.manifest().filter(c=>sets.some(ids=>ids.includes(c.id)))
  .map(c=>[c.id,{args:c.args.map(a=>a.name),fields:c.fields.map(f=>f.name)}]));
const menus={},bind={};
for(const ids of sets){
  const menu={};
  for(const [name,{nodes,options}] of expressionMenu(ids)){
    const entries=nodes.map((n,i)=>({id:n.id,options:options[i].map(o=>{
      const links=Object.fromEntries(o.links.map(e=>[e.param,e.from+'.'+e.field]));
      const parents=[...new Set(o.links.map(e=>e.from))];
      if(parents.length===1&&o.on.length===1){
        const key=parents[0]+'>'+n.id;
        if(bind[key]&&JSON.stringify(bind[key])!==JSON.stringify(links))throw Error('Ambiguous binding '+key);
        bind[key]=links;
      }
      return {on:o.on,slots:o.slots.map(a=>a.name),links};
    })}));
    menu[name]=entries;
  }
  menus[ids.join('|')]=menu;
}
writeFileSync(file('contracts.json'),JSON.stringify({commands,bind,menus})+'\n');
