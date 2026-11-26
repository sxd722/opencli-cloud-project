/* Atomic plan v1: immutable 28-command manifest; data and layout stay in the host. */
(function (root, factory) {
  'use strict';
  const api = factory();
  root.AtomicProtocol = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = 1;
  const MANIFEST_NAME = 'atomic28-1';
  const MAX_TEXT = 65536;
  const SIZES = Object.freeze(['1x1', '1x2', '2x1', '2x2']);
  const GROUPS = Object.freeze(['all', 'links', 'separate', 'manual']);
  const ALIASES = Object.freeze({
    'npm.search':'npm.search', 'npm.package':'npm.package', 'npm.downloads':'npm.downloads',
    'crates.search':'crates.search', 'crates.crate':'crates.crate',
    'em.quote': 'eastmoney.quote', 'em.index': 'eastmoney.index-board',
    'em.kline': 'eastmoney.kline', 'yf.quote': 'yahoo-finance.quote',
    'wiki.search':'wikipedia.search','wiki.summary':'wikipedia.summary', news: 'google.news', bbc: 'bbc.news', 'bbc.topic': 'bbc.topic',
    'ax.search': 'arxiv.search', 'ax.paper': 'arxiv.paper',
    'ax.recent': 'arxiv.recent', 'ax.author': 'arxiv.author',
    'rail.search': '12306.trains', 'rail.price': '12306.price',
    'rail.stations': '12306.stations', 'rail.stops': '12306.train',
    weather: 'wttr.current', forecast: 'wttr.forecast',
    'hn.top': 'hackernews.top', 'hn.search': 'hackernews.search',
    'gh.trending': 'github-trending.repos',
    'bili.search': 'bilibili.search', 'bili.video': 'bilibili.video',
    'xhs.search': 'xiaohongshu.search', 'xhs.note': 'xiaohongshu.note',
    'douban.search': 'douban.search', 'douban.subject': 'douban.subject',
    'imdb.search': 'imdb.search', 'imdb.title': 'imdb.title'
  });
  const BY_ID = Object.freeze(Object.fromEntries(Object.entries(ALIASES).map(([alias, id]) => [id, alias])));
  // Pinned at implementation time. Defaults/types/aliases must not silently change under v:1.
  const CONTRACT_V1 = [{"id":"eastmoney.quote","command":"eastmoney quote","size":"2x2","args":[{"name":"symbols","type":"securityList","def":"NVDA,GOOG,AVGO"}],"fields":[{"name":"symbol","type":"security"},{"name":"company","type":"query"},{"name":"name","type":"query"},{"name":"price","type":"number"}]},{"id":"eastmoney.index-board","command":"eastmoney index-board","size":"1x2","args":[{"name":"group","type":"marketGroup","def":"us"}],"fields":[{"name":"code","type":"query"},{"name":"name","type":"query"},{"name":"price","type":"number"}]},{"id":"eastmoney.kline","command":"eastmoney kline","size":"2x2","args":[{"name":"symbol","type":"security","def":"NVDA"}],"fields":[{"name":"symbol","type":"security"},{"name":"close","type":"number"}]},{"id":"yahoo-finance.quote","command":"yahoo-finance quote","size":"1x2","args":[{"name":"symbol","type":"security","def":"NVDA"}],"fields":[{"name":"symbol","type":"security"},{"name":"company","type":"query"},{"name":"name","type":"query"},{"name":"price","type":"number"}]},{"id":"google.news","command":"google news","size":"1x2","args":[{"name":"keyword","type":"query","def":"NVIDIA"}],"fields":[{"name":"title","type":"query"},{"name":"source","type":"query"},{"name":"url","type":"url"}]},{"id":"bbc.news","command":"bbc news","size":"1x2","args":[],"fields":[{"name":"title","type":"query"},{"name":"source","type":"query"},{"name":"url","type":"url"}]},{"id":"bbc.topic","command":"bbc topic","size":"1x2","args":[{"name":"topic","type":"bbcTopic","def":"technology"}],"fields":[{"name":"title","type":"query"},{"name":"source","type":"query"},{"name":"url","type":"url"}]},{"id":"arxiv.search","command":"arxiv search","size":"2x2","args":[{"name":"query","type":"query","def":"Generative UI"}],"fields":[{"name":"id","type":"paperId"},{"name":"title","type":"query"},{"name":"author","type":"author"}]},{"id":"arxiv.paper","command":"arxiv paper","size":"2x2","args":[{"name":"id","type":"paperId","def":"demo-paper-01"}],"fields":[{"name":"id","type":"paperId"},{"name":"title","type":"query"},{"name":"author","type":"author"}]},{"id":"arxiv.recent","command":"arxiv recent","size":"1x2","args":[{"name":"category","type":"category","def":"cs.HC"}],"fields":[{"name":"id","type":"paperId"},{"name":"title","type":"query"},{"name":"author","type":"author"}]},{"id":"arxiv.author","command":"arxiv author","size":"1x2","args":[{"name":"author","type":"author","def":"A. Chen"}],"fields":[{"name":"id","type":"paperId"},{"name":"title","type":"query"},{"name":"author","type":"author"}]},{"id":"12306.trains","command":"12306 trains","size":"2x2","args":[{"name":"from","type":"station","def":"上海虹桥"},{"name":"to","type":"station","def":"杭州东"},{"name":"date","type":"date","def":"2026-12-01"}],"fields":[{"name":"train_no","type":"trainId"},{"name":"code","type":"trainCode"},{"name":"from","type":"station"},{"name":"to","type":"station"},{"name":"date","type":"date"}]},{"id":"12306.price","command":"12306 price","size":"1x2","args":[{"name":"train-no","type":"trainId","def":"DEMO000G7351"},{"name":"from","type":"station","def":"上海虹桥"},{"name":"to","type":"station","def":"杭州东"},{"name":"date","type":"date","def":"2026-12-01"}],"fields":[{"name":"seat","type":"query"},{"name":"price","type":"number"}]},{"id":"12306.stations","command":"12306 stations","size":"1x2","args":[{"name":"query","type":"query","def":"杭州"}],"fields":[{"name":"name","type":"station"},{"name":"city","type":"location"},{"name":"code","type":"query"}]},{"id":"12306.train","command":"12306 train","size":"2x2","args":[{"name":"train-no","type":"trainId","def":"DEMO000G7351"},{"name":"from","type":"station","def":"上海虹桥"},{"name":"to","type":"station","def":"杭州东"},{"name":"date","type":"date","def":"2026-12-01"}],"fields":[{"name":"station","type":"station"},{"name":"time","type":"query"}]},{"id":"wttr.current","command":"wttr current","size":"1x2","args":[{"name":"location","type":"location","def":"杭州"}],"fields":[{"name":"location","type":"location"},{"name":"temperature","type":"number"}]},{"id":"wttr.forecast","command":"wttr forecast","size":"2x2","args":[{"name":"location","type":"location","def":"杭州"}],"fields":[{"name":"location","type":"location"},{"name":"date","type":"date"}]},{"id":"hackernews.top","command":"hackernews top","size":"1x2","args":[],"fields":[{"name":"title","type":"query"},{"name":"source","type":"query"},{"name":"url","type":"url"}]},{"id":"hackernews.search","command":"hackernews search","size":"1x2","args":[{"name":"query","type":"query","def":"Generative UI"}],"fields":[{"name":"title","type":"query"},{"name":"source","type":"query"},{"name":"url","type":"url"}]},{"id":"github-trending.repos","command":"github-trending repos","size":"2x2","args":[{"name":"language","type":"query","def":"TypeScript"}],"fields":[{"name":"title","type":"query"},{"name":"url","type":"url"},{"name":"stars","type":"number"}]},{"id":"bilibili.search","command":"bilibili search","size":"2x2","args":[{"name":"keyword","type":"query","def":"沙丘"}],"fields":[{"name":"id","type":"videoId"},{"name":"title","type":"query"},{"name":"url","type":"url"}]},{"id":"bilibili.video","command":"bilibili video","size":"2x2","args":[{"name":"id","type":"videoId","def":"DEMO-BV-01"}],"fields":[{"name":"id","type":"videoId"},{"name":"title","type":"query"},{"name":"url","type":"url"}]},{"id":"xiaohongshu.search","command":"xiaohongshu search","size":"2x2","args":[{"name":"keyword","type":"query","def":"沙丘"}],"fields":[{"name":"id","type":"noteId"},{"name":"title","type":"query"},{"name":"url","type":"url"}]},{"id":"xiaohongshu.note","command":"xiaohongshu note","size":"2x2","args":[{"name":"id","type":"noteId","def":"DEMO-XHS-01"}],"fields":[{"name":"id","type":"noteId"},{"name":"title","type":"query"},{"name":"url","type":"url"}]},{"id":"douban.search","command":"douban search","size":"2x2","args":[{"name":"query","type":"query","def":"沙丘"}],"fields":[{"name":"title","type":"query"},{"name":"id","type":"filmId"},{"name":"imdbId","type":"imdbId"},{"name":"doubanId","type":"doubanId"}]},{"id":"douban.subject","command":"douban subject","size":"2x2","args":[{"name":"id","type":"doubanId","def":"DEMO-DB-01"}],"fields":[{"name":"title","type":"query"},{"name":"id","type":"filmId"},{"name":"imdbId","type":"imdbId"},{"name":"doubanId","type":"doubanId"}]},{"id":"imdb.search","command":"imdb search","size":"2x2","args":[{"name":"query","type":"query","def":"Dune"}],"fields":[{"name":"title","type":"query"},{"name":"id","type":"filmId"},{"name":"imdbId","type":"imdbId"},{"name":"doubanId","type":"doubanId"}]},{"id":"imdb.title","command":"imdb title","size":"2x2","args":[{"name":"id","type":"imdbId","def":"DEMO-TT-01"}],"fields":[{"name":"title","type":"query"},{"name":"id","type":"filmId"},{"name":"imdbId","type":"imdbId"},{"name":"doubanId","type":"doubanId"}]}];
  const WIKI_V2 = [{"id":"wikipedia.search","command":"wikipedia search","size":"2x2","args":[{"name":"query","type":"query","def":"月球"},{"name":"lang","type":"language","def":"en"}],"fields":[{"name":"title","type":"query"},{"name":"url","type":"url"}]},{"id":"wikipedia.summary","command":"wikipedia summary","size":"2x2","args":[{"name":"title","type":"query","def":"月球"},{"name":"lang","type":"language","def":"en"}],"fields":[{"name":"title","type":"query"},{"name":"url","type":"url"}]}];
  function packageContract(id,inputs,outputs){
    return {id,command:id.replace('.', ' '),size:'2x2',
      args:inputs.map(([name,type,def])=>({name,type,def})),
      fields:outputs.map(([name,type])=>({name,type}))};
  }
  const npmName=['name','npmName'],crateName=['name','crateName'];
  const PACKAGE_V3=[
    packageContract('npm.search',[['query','query','markdown']],[npmName,['version','query'],['url','url']]),
    packageContract('npm.package',[[...npmName,'marked']],[npmName,['latestVersion','query'],['license','query'],['url','url']]),
    packageContract('npm.downloads',[[...npmName,'marked'],['period','period','last-week']],[['package','npmName'],['day','date'],['downloads','number']]),
    packageContract('crates.search',[['query','query','csv']],[crateName,['latestVersion','query'],['url','url']]),
    packageContract('crates.crate',[[...crateName,'csv']],[crateName,['latestVersion','query'],['license','query'],['url','url']])
  ];
  const manifest=()=>copy([...CONTRACT_V1,...WIKI_V2,...PACKAGE_V3]);
  function versionFor(id) {
    if(PACKAGE_V3.some(c=>c.id===id))return 3;
    return WIKI_V2.some(c=>c.id===id)?2:1;
  }
  const CONTRACTS = new Map([...CONTRACT_V1,...WIKI_V2,...PACKAGE_V3].map(c => [c.id, JSON.stringify(c)]));
  const owns = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const copy = value => JSON.parse(JSON.stringify(value));
  const fail = message => { throw new Error(message); };

  function object(value, label) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) fail(label + ' 必须是 JSON 对象');
    const proto = Object.getPrototypeOf(value);
    if (proto !== null && Object.getPrototypeOf(proto) !== null) fail(label + ' 不能包含自定义原型');
    return value;
  }

  function keys(value, allowed, label) {
    object(value, label);
    for (const k of Object.keys(value)) if (!allowed.includes(k)) fail(label + ' 含未知字段：' + k);
  }

  function string(value, label, max = 4096) {
    if (typeof value !== 'string' || value.length > max) fail(label + ' 必须是长度不超过 ' + max + ' 的字符串');
    return value;
  }

  // Reject duplicate keys before JSON.parse would silently discard an earlier value.
  // This is a data parser only; no eval, generated functions, or shell interpretation.
  function parseStrict(text) {
    string(text, '模型输出', MAX_TEXT);
    let i = 0;
    const white = () => { while (/\s/.test(text[i] || '') && i < text.length) i++; };
    function quoted() {
      const m = text.slice(i).match(/^"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/);
      if (!m) fail('JSON 字符串格式错误（位置 ' + i + '）');
      i += m[0].length;
      return JSON.parse(m[0]);
    }
    function value(depth) {
      if (depth > 8) fail('模型输出嵌套过深');
      white();
      if (text[i] === '"') return quoted();
      if (text[i] === '{') {
        i++; white();
        const out = Object.create(null), seen = new Set();
        if (text[i] === '}') { i++; return out; }
        while (i < text.length) {
          white();
          if (text[i] !== '"') fail('JSON 对象的键需要双引号');
          const k = quoted();
          if (seen.has(k)) fail('重复字段：' + k);
          seen.add(k); white();
          if (text[i++] !== ':') fail('JSON 缺少冒号');
          out[k] = value(depth + 1); white();
          const end = text[i++];
          if (end === '}') return out;
          if (end !== ',') fail('JSON 对象格式错误');
        }
        fail('JSON 对象未结束');
      }
      if (text[i] === '[') fail('精简计划不使用数组；请使用命令 alias 对象');
      const token = text.slice(i).match(/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
      if (!token) fail('JSON 值格式错误（位置 ' + i + '）');
      i += token[0].length;
      return JSON.parse(token[0]);
    }
    const result = value(0); white();
    if (i !== text.length) fail('JSON 后存在多余内容');
    return result;
  }

  function contract(c) {
    return {id: c.id, command: c.command, size: c.size,
      args: c.args.map(a => ({name: a.name, type: a.type, def: a.def})),
      fields: c.fields.map(f => ({name: f.name, type: f.type}))};
  }

  function table(catalog) {
    const rows = Array.isArray(catalog) ? catalog : Object.values(object(catalog, 'catalog'));
    const byId = new Map();
    for (const c of rows) {
      if (!c || !owns(BY_ID, c.id) || byId.has(c.id)) fail('v1 manifest 命令不存在或重复：' + c?.id);
      if (JSON.stringify(contract(c)) !== CONTRACTS.get(c.id)) fail('v1 manifest 已变化：' + c.id + '；请升级协议版本');
      byId.set(c.id, c);
    }
    return byId;
  }

  function compatible(from, to) {
    return from === to || to === 'query' && ['query', 'author', 'station', 'location', 'security', 'trainCode'].includes(from)
      || from === 'security' && to === 'securityList' || from === 'station' && to === 'location';
  }

  function literal(value, arg, label) {
    if (typeof arg.def === 'string') return string(value, label);
    if (typeof arg.def === 'number' && typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof arg.def === 'boolean' && typeof value === 'boolean') return value;
    fail(label + ' 的值类型错误');
  }

  function validatePlan(plan, byId) {
    object(plan, '计划');
    if (!Array.isArray(plan.nodes) || !Array.isArray(plan.links)) fail('宿主计划需要 nodes / links 数组');
    if (plan.nodes.length > CONTRACTS.size || plan.links.length > 128) fail('计划超过 manifest 容量');
    const ids = new Set(), nodes = [];
    for (const node of plan.nodes) {
      object(node, '节点');
      const c = byId.get(node.id);
      if (!c || ids.has(node.id)) fail('命令不存在或重复：' + node.id);
      ids.add(node.id);
      const input = node.args ?? {};
      keys(input, c.args.map(a => a.name), c.id + ' 参数');
      const args = Object.fromEntries(c.args.map(a => [a.name, owns(input, a.name) ? literal(input[a.name], a, c.id + '.' + a.name) : a.def]));
      const size = node.size ?? c.size;
      if (!SIZES.includes(size)) fail('未知尺寸：' + size);
      const card = node.card ?? 'A';
      string(card, '卡片分组', 64);
      if (!card.trim()) fail('卡片分组不能为空');
      nodes.push({id: c.id, size, args, state: 'ready', selected: 0, card});
    }
    const links = [], seen = new Set(), incoming = new Map(nodes.map(n => [n.id, 0])), next = new Map(nodes.map(n => [n.id, []]));
    for (const link of plan.links) {
      keys(link, ['from', 'field', 'to', 'param', 'prefix', 'suffix'], '连接');
      if (!ids.has(link.from) || !ids.has(link.to)) fail('引用了未选中的上游或下游命令');
      const source = byId.get(link.from).fields.find(f => f.name === link.field);
      const target = byId.get(link.to).args.find(a => a.name === link.param);
      if (!source || !target || !compatible(source.type, target.type)) fail('字段类型不兼容：' + link.from + '.' + link.field + ' → ' + link.to + '.' + link.param);
      const key = link.to + ':' + link.param;
      if (seen.has(key)) fail('同一参数不能有多个输入：' + key);
      seen.add(key);
      const prefix = link.prefix ?? '', suffix = link.suffix ?? '';
      string(prefix, '前缀', 512); string(suffix, '后缀', 512);
      if ((prefix || suffix) && target.type !== 'query') fail('前后缀只允许用于 query 参数');
      links.push({from: link.from, field: link.field, to: link.to, param: link.param, prefix, suffix});
      incoming.set(link.to, incoming.get(link.to) + 1); next.get(link.from).push(link.to);
    }
    const queue = nodes.filter(n => incoming.get(n.id) === 0).map(n => n.id);
    let visited = 0;
    while (queue.length) {
      const id = queue.shift(); visited++;
      for (const target of next.get(id)) {
        incoming.set(target, incoming.get(target) - 1);
        if (incoming.get(target) === 0) queue.push(target);
      }
    }
    if (visited !== nodes.length) fail('禁止循环依赖');
    const group = plan.group ?? 'all';
    if (!GROUPS.includes(group)) fail('未知融合方式：' + group);
    return {nodes, links, group, preset: ''};
  }

  function encode(plan, catalog) {
    const byId = table(catalog), p = validatePlan(plan, byId);
    const n = {};
    const incoming = new Map(p.links.map(e => [e.to + ':' + e.param, e]));
    for (const node of p.nodes) {
      const c = byId.get(node.id), spec = {};
      for (const arg of c.args) {
        const e = incoming.get(node.id + ':' + arg.name);
        if (e) {
          const ref = '@' + BY_ID[e.from] + '.' + e.field;
          if (e.prefix || e.suffix) {
            const binding = {ref};
            if (e.prefix) binding.pre = e.prefix;
            if (e.suffix) binding.post = e.suffix;
            spec[arg.name] = binding;
          } else spec[arg.name] = ref;
        } else if (node.args[arg.name] !== arg.def) {
          const val = node.args[arg.name];
          spec[arg.name] = typeof val === 'string' && val.startsWith('@') ? '@' + val : val;
        }
      }
      if (node.size !== c.size) spec.$s = node.size;
      if (node.card !== 'A') spec.$c = node.card;
      n[BY_ID[node.id]] = spec;
    }
    const result = {v: Math.max(VERSION,...p.nodes.map(node=>versionFor(node.id))), n};
    if (p.group !== 'all') result.g = p.group;
    return result;
  }

  function decode(input, catalog) {
    const byId = table(catalog);
    const p = typeof input === 'string' ? parseStrict(input) : input;
    keys(p, ['v', 'n', 'g'], '模型输出');
    if (![1,2,3].includes(p.v)) fail('不支持的协议版本；本宿主接受 v:1、v:2、v:3');
    if (owns(p, 'g') && !GROUPS.includes(p.g)) fail('未知融合方式：' + p.g);
    object(p.n, 'n');
    if (Object.keys(p.n).length > ([0,28,30,CONTRACTS.size][p.v])) fail('命令数量超过此版本容量');
    const nodes = [], links = [];
    for (const [alias, spec] of Object.entries(p.n)) {
      if (versionFor(ALIASES[alias])>p.v) fail('此能力需要协议版本 v:'+versionFor(ALIASES[alias]));
      if (!owns(ALIASES, alias) || !byId.has(ALIASES[alias])) fail('未知命令 alias：' + alias);
      const c = byId.get(ALIASES[alias]);
      keys(spec, ['$s', '$c', ...c.args.map(a => a.name)], alias);
      if (owns(spec, '$s') && !SIZES.includes(spec.$s)) fail('未知尺寸：' + spec.$s);
      if (owns(spec, '$c')) string(spec.$c, '卡片分组', 64);
      const args = Object.fromEntries(c.args.map(a => [a.name, a.def]));
      for (const arg of c.args) {
        if (!owns(spec, arg.name)) continue;
        let val = spec[arg.name], ref, prefix = '', suffix = '';
        if (typeof val === 'string' && val.startsWith('@@')) val = val.slice(1);
        else if (typeof val === 'string' && val.startsWith('@')) ref = val;
        else if (val !== null && typeof val === 'object') {
          keys(val, ['ref', 'pre', 'post'], alias + '.' + arg.name);
          ref = string(val.ref, 'ref', 256);
          prefix = owns(val, 'pre') ? string(val.pre, 'pre', 512) : '';
          suffix = owns(val, 'post') ? string(val.post, 'post', 512) : '';
        }
        if (ref !== undefined) {
          if (!ref.startsWith('@') || ref.startsWith('@@')) fail('引用必须是 @alias.field');
          const dot = ref.lastIndexOf('.');
          const upstream = ref.slice(1, dot), field = ref.slice(dot + 1);
          if (dot < 2 || !owns(ALIASES, upstream) || !owns(p.n, upstream)) fail('引用了未选中的命令：' + ref);
          links.push({from: ALIASES[upstream], field, to: c.id, param: arg.name, prefix, suffix});
        } else args[arg.name] = literal(val, arg, alias + '.' + arg.name);
      }
      nodes.push({id: c.id, size: owns(spec, '$s') ? spec.$s : c.size, args,
        state: 'ready', selected: 0, card: owns(spec, '$c') ? spec.$c : 'A'});
    }
    return validatePlan({nodes, links, group: owns(p, 'g') ? p.g : 'all'}, byId);
  }

  function dictionary(catalog) {
    const byId = table(catalog);
    return [...byId.values()].map(c => ({alias: BY_ID[c.id], id: c.id, command: c.command,
      label: c.label || c.command, size: c.size, args: copy(c.args), fields: copy(c.fields)}));
  }

  function schemaText(catalog) {
    const intro = [
      '只输出 JSON：{"v":1,"n":{"alias":{参数:值}}}。v1 固定对应 atomic28-1 manifest；维基百科节点至少使用 v:2，包仓库节点使用 v:3；每条命令最多一个节点。',
      '省略参数与 $s 时使用下列默认值。$s 可为 1x1/1x2/2x1/2x2（高×宽）。',
      '参数引用上游选中记录用 "@alias.field"；字面量以 @ 开头时前加一个 @。',
      '仅 query 可用 {"ref":"@alias.field","pre":"前缀","post":"后缀"}；省略空前后缀。',
      '默认融合到一张卡，宿主自动排布/分页。g 可为 links/separate/manual；manual 用节点 $c 标识卡片，默认 A。',
      '禁止环与不存在的引用；不输出坐标、CSS、响应数据、主题、运行状态或解释。',
      '类型允许同类型；author/station/location/security/trainCode 可到 query，security 可到 securityList，station 可到 location。'
    ].join('\n');
    return intro + '\n\n' + dictionary(catalog).map(c => c.alias + ' = ' + c.command + ' | 默认 ' + c.size
      + ' | 输入 ' + (c.args.map(a => a.name + ':' + a.type + '=' + JSON.stringify(a.def)).join(', ') || '无')
      + ' | 输出 ' + c.fields.map(f => f.name + ':' + f.type).join(', ')).join('\n');
  }

  function stringify(plan, catalog, pretty = false) {
    return JSON.stringify(encode(plan, catalog), null, pretty ? 2 : 0);
  }

  return Object.freeze({VERSION, MANIFEST_NAME, manifest, aliases: ALIASES, encode, decode, stringify, dictionary, schemaText, compatible});
});
