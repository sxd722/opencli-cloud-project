const test=require('node:test');
const assert=require('node:assert/strict');
const node=(id,args={})=>({id,inputs:Object.entries(args).map(([param,value])=>({param,value}))});
const link=(from,field,to,param)=>({from,field,to,param});

test('free graph supports two registries and multiple consumers with stable protocol versions',async()=>{
  const {compileGraph}=await import('../scripts/compose.mjs');
  const nodes=[node('npm.search',{query:'@scope'}),node('npm.package'),node('npm.downloads',{period:'last-week'}),node('crates.search',{query:'yaml'})];
  const links=['npm.package','npm.downloads'].map(id=>link('npm.search','name',id,'name'));
  const plan=compileGraph({nodes,links},new Set(nodes.map(n=>n.id)));
  assert.equal(plan.v,3);
  assert.equal(plan.n['npm.search'].query,'@@scope');
  assert.equal(plan.n['npm.downloads'].name,'@npm.search.name');
  const codec=globalThis.AtomicProtocol;
  const full=codec.decode(plan,codec.manifest());
  assert.deepEqual(codec.encode(full,codec.manifest()),plan);
  for(const v of [1,2])assert.throws(()=>codec.decode({...plan,v},codec.manifest()),/v:3/);
});
test('free graph rejects undeclared tools, missing inputs, mixed package IDs, cycles and conflicting inputs',async()=>{
  const {compileGraph}=await import('../scripts/compose.mjs');
  const ids=new Set(['npm.search','npm.package','crates.crate']);
  for(const [nodes,links] of [
    [[node('npm.downloads',{name:'marked',period:'last-week'})],[]],
    [[node('npm.package')],[]],
    [[node('npm.package',{name:'x'}),node('npm.package',{name:'y'})],[]],
    [[node('npm.search',{query:'x'}),node('crates.crate')],[link('npm.search','name','crates.crate','name')]],
    [[node('npm.package')],[link('npm.package','name','npm.package','name')]],
    [[node('npm.package',{name:'x'}),node('npm.search',{query:'markdown'})],[link('npm.search','name','npm.package','name')]],
    [[node('npm.search',{query:'x'}),node('npm.package')],[link('npm.search','absent','npm.package','name')]]
  ])assert.throws(()=>compileGraph({nodes,links},ids));
});
