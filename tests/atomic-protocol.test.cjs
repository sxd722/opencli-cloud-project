const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const code = fs.readFileSync(path.join(root, 'dist/atomic-protocol.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'dist/atomic-app.js'), 'utf8');
const start = app.indexOf('const dimensions='), end = app.indexOf('let S=');
assert.ok(start >= 0 && end > start, 'fixture catalog boundaries');
const fixture = {JSON};
vm.runInNewContext(code,fixture);
vm.runInNewContext('const clone=x=>JSON.parse(JSON.stringify(x));' + app.slice(start, end)
  + ';globalThis.fixtureCatalog=catalog;globalThis.fixturePresets=presets;', fixture);
const host = {};
vm.runInNewContext(code, host);
const protocol = host.AtomicProtocol;
const allCatalog = JSON.parse(JSON.stringify(fixture.fixtureCatalog));
const catalog = allCatalog.filter(c=>c.kind!=='public'&&!/^wikipedia\.|^npm\.|^crates\./.test(c.id));
const presets = JSON.parse(JSON.stringify(fixture.fixturePresets));
const json = x => JSON.parse(JSON.stringify(x));
const byId = Object.fromEntries(catalog.map(c => [c.id, c]));
const makeNode = (id, overrides = {}) => {
  const c = byId[id];
  return {id, size: c.size, args: Object.fromEntries(c.args.map(a => [a.name, a.def])),
    card: 'A', state: 'ready', selected: 0, ...overrides};
};

test('all four presets compile, round-trip, and retain field bindings', () => {
  const report = [];
  for (const [key, preset] of Object.entries(presets)) {
    const p = {...preset, group: 'all'};
    const small = protocol.encode(p, catalog);
    const replay = protocol.decode(JSON.stringify(small), catalog);
    assert.deepEqual(json(protocol.encode(replay, catalog)), json(small));
    assert.equal(replay.nodes.length, p.nodes.length);
    assert.deepEqual(json(replay.links).sort((a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
      json(p.links).sort((a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
    const text = JSON.stringify(small), full = JSON.stringify({nodes:p.nodes,links:p.links,group:p.group,preset:key});
    report.push({preset:key,chars:[...text].length,utf8:Buffer.byteLength(text),fullUtf8:Buffer.byteLength(full),
      reduction:Math.round((1-Buffer.byteLength(text)/Buffer.byteLength(full))*100),text});
  }
  console.log('Preset protocol sizes (bytes, not tokenizer counts): ' + JSON.stringify(report));
});

test('defaults are omitted; manifest contract is pinned', () => {
  const p = {nodes:catalog.map(c=>makeNode(c.id)),links:[],group:'all'};
  const compact = protocol.encode(p,catalog);
  assert.equal(Object.keys(compact.n).length,28);
  assert.ok(Object.values(compact.n).every(x=>Object.keys(x).length===0));
  const copy = json(catalog);
  copy[0].args[0].def='CHANGED';
  assert.throws(()=>protocol.encode(p,copy),/manifest 已变化/);
  assert.throws(()=>protocol.decode({v:8,n:{}},catalog),/协议版本/);
});

test('literal @ values, custom sizes, manual grouping, and affixes survive round-trip', () => {
  const p = {nodes:[makeNode('eastmoney.quote',{size:'1x1',card:'市场'}),
    makeNode('google.news',{size:'2x2',card:'资讯'}),makeNode('arxiv.search',{args:{query:'@@example.company'},size:'2x1'})],
    links:[{from:'eastmoney.quote',field:'company',to:'google.news',param:'keyword',prefix:'Latest ',suffix:' earnings'}],group:'manual'};
  const compact=protocol.encode(p,catalog);
  assert.equal(compact.n['ax.search'].query,'@@@example.company');
  assert.deepEqual(json(compact.n.news.keyword),{ref:'@em.quote.company',pre:'Latest ',post:' earnings'});
  const replay=protocol.decode(compact,catalog);
  assert.equal(replay.nodes[2].args.query,'@@example.company');
  assert.equal(replay.nodes[0].card,'市场');
  assert.equal(replay.nodes[1].size,'2x2');
  assert.equal(replay.group,'manual');
  assert.deepEqual(json(protocol.encode(replay,catalog)),json(compact));
  for(const group of ['all','links','separate','manual']) {
    p.group=group;
    assert.equal(protocol.decode(protocol.encode(p,catalog),catalog).group,group);
  }
});

test('all nominal type rules match host and disallow incorrect transforms', () => {
  const good={v:1,n:{'rail.search':{},weather:{location:'@rail.search.to'}}};
  assert.equal(protocol.decode(good,catalog).links[0].field,'to');
  const casts={v:1,n:{'yf.quote':{},'em.quote':{symbols:'@yf.quote.symbol'},news:{keyword:'@yf.quote.symbol'}}};
  assert.equal(protocol.decode(casts,catalog).links.length,2);
  assert.throws(()=>protocol.decode({v:1,n:{'em.quote':{},news:{keyword:'@em.quote.price'}}},catalog),/类型不兼容/);
  assert.throws(()=>protocol.decode({v:1,n:{'em.quote':{},'em.kline':{symbol:{ref:'@em.quote.symbol',post:' earning'}}}},catalog),/前后缀只允许/);
  assert.throws(()=>protocol.decode({v:1,n:{'douban.search':{},'imdb.title':{id:'@douban.search.id'}}},catalog),/类型不兼容/);
});

test('reject unknown commands, keys, fields, malformed values, cycles, and duplicate inputs', () => {
  const invalid=[
    {v:1,n:{terminal:{command:'anything'}}},
    {v:1,n:{news:{unknown:'x'}}},
    {v:1,n:{news:{keyword:'@em.quote.company'}}},
    {v:1,n:{'em.quote':{},news:{keyword:'@em.quote.missing'}}},
    {v:1,n:{news:{$s:'3x3'}}},
    {v:1,n:{news:{$s:null}}},
    {v:1,n:{news:{$c:null}}},
    {v:1,n:{news:{$c:''}}},
    {v:1,n:{news:{keyword:42}}},
    {v:1,n:{news:{keyword:['x']}}},
    {v:1,n:{news:{keyword:{command:'eval'}}}},
    {v:1,n:{news:{keyword:{ref:'@bbc.title',script:'alert(1)'}},bbc:{}}},
    {v:1,n:{news:{keyword:'@hn.search.title'},'hn.search':{query:'@news.title'}}},
    {v:1,n:{news:{keyword:'@news.title'}}},
    {v:1,n:{},g:null},
    {v:1,n:{},x:1},
    {v:1,n:[]},
    {v:1,n:{news:null}},
    {v:1,n:{news:[]}}
  ];
  for(const p of invalid) assert.throws(()=>protocol.decode(p,catalog),undefined,JSON.stringify(p));
  assert.throws(()=>protocol.decode('{"v":1,"n":{"news":{"keyword":"first","keyword":"second"}}}',catalog),/重复字段/);
  assert.throws(()=>protocol.decode('{"v":1,"n":{"news":{},"news":{}}}',catalog),/重复字段/);
  assert.throws(()=>protocol.decode('{"v":1,"n":{"__proto__":{}}}',catalog),/未知命令/);
  assert.throws(()=>protocol.decode('{"v":1,"n":{"news":{}}} trailing',catalog),/多余内容/);
});

test('duplicate full-plan bindings and missing upstream fail without mutation', () => {
  const link={from:'eastmoney.quote',field:'company',to:'google.news',param:'keyword',prefix:'',suffix:''};
  const p={nodes:[makeNode('eastmoney.quote'),makeNode('google.news')],links:[link,link]};
  const snapshot=JSON.stringify(p);
  assert.throws(()=>protocol.encode(p,catalog),/多个输入/);
  assert.equal(JSON.stringify(p),snapshot);
  p.links=[{...link,from:'bbc.news',field:'title'}];
  assert.throws(()=>protocol.encode(p,catalog),/未选中/);
});

test('data strings are not executed; invalid JSON and injected shapes stay isolated', () => {
  const html='<img src=x onerror="globalThis.executed=true">';
  const out=protocol.decode({v:1,n:{news:{keyword:html}}},catalog);
  assert.equal(out.nodes[0].args.keyword,html);
  assert.equal(host.executed,undefined);
  for(const text of ['undefined','NaN','{"v":1,"n":{},}','{"v":1,"n":{"news":{"keyword":"bad\\x12"}}}',
    '{"v":1,"n":{"news":{"keyword":{"ref":"@bbc.title","__proto__":{}}},"bbc":{}}}']) {
    assert.throws(()=>protocol.decode(text,catalog));
  }
  assert.throws(()=>protocol.decode(' '.repeat(65537),catalog),/长度/);
});

test('220 generated typed DAG plans round-trip deterministically', () => {
  let seed=20261125;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const sizes=['1x1','1x2','2x1','2x2'];
  const groups=['all','links','separate','manual'];
  for(let run=0;run<220;run++){
    const count=1+Math.floor(random()*28);
    const selected=[...catalog].sort(()=>random()-.5).slice(0,count);
    const nodes=selected.map((c,i)=>makeNode(c.id,{size:sizes[Math.floor(random()*4)],card:'ABC'[Math.floor(random()*3)]}));
    const links=[];
    for(let i=0;i<nodes.length;i++) for(const arg of selected[i].args){
      const choices=[];
      for(let j=0;j<i;j++) for(const field of selected[j].fields) if(protocol.compatible(field.type,arg.type)) choices.push({from:nodes[j].id,field:field.name});
      if(choices.length&&random()<.5){
        const c=choices[Math.floor(random()*choices.length)];
        links.push({...c,to:nodes[i].id,param:arg.name,prefix:arg.type==='query'&&random()<.2?'看看 ':'' ,suffix:arg.type==='query'&&random()<.2?' 最新':''});
      }else if(random()<.4)nodes[i].args[arg.name]=(random()<.2?'@':'')+'case '+run+' / '+i;
    }
    const p={nodes,links,group:groups[run%4]};
    const snapshot=JSON.stringify(p);
    const text=protocol.stringify(p,catalog);
    const replay=protocol.decode(text,catalog);
    assert.equal(protocol.stringify(replay,catalog),text,'stable encode for case '+run);
    assert.equal(replay.nodes.length,nodes.length);
    assert.equal(replay.links.length,links.length);
    assert.equal(JSON.stringify(p),snapshot,'input remains unchanged');
  }
});

test('dictionary and host prompt name the exact fixed defaults and legal variants', () => {
  const dictionary=protocol.dictionary(catalog);
  assert.equal(dictionary.length,28);
  assert.equal(new Set(dictionary.map(x=>x.alias)).size,28);
  assert.equal(dictionary.find(x=>x.alias==='news').args[0].def,'NVIDIA');
  const text=protocol.schemaText(catalog);
  assert.match(text,/atomic28-1/);
  assert.match(text,/1x1\/1x2\/2x1\/2x2/);
  assert.match(text,/坐标/);
});

test('Wikipedia recipes use v2 and old plans still encode as v1', () => {
  const raw={v:2,n:{'wiki.search':{},'wiki.summary':{title:'@wiki.search.title'}}};
  assert.deepEqual(json(protocol.encode(protocol.decode(raw,allCatalog),allCatalog)),raw);
  assert.throws(()=>protocol.decode({...raw,v:1},allCatalog),/v:2/);
  assert.equal(protocol.encode(protocol.decode({v:1,n:{news:{}}},allCatalog),allCatalog).v,1);
});

test('v4 public tools round-trip independently and bind IDs only within a compatible source',()=>{
  for(const c of json(protocol.publicTools())){
    const raw={v:4,n:{[c.id]:{}}};
    assert.deepEqual(json(protocol.encode(protocol.decode(raw,allCatalog),allCatalog)),raw);
    assert.throws(()=>protocol.decode({...raw,v:3},allCatalog),/v:4/);
  }
  const nodes={'tvmaze.search':{},'tvmaze.show':{id:'@tvmaze.search.id'}};
  assert.equal(protocol.decode({v:4,n:nodes},allCatalog).links[0].field,'id');
  assert.throws(()=>protocol.decode({v:4,n:{'tvmaze.search':{},'nuget.package':{id:'@tvmaze.search.id'}}},allCatalog),/不兼容/);
});
