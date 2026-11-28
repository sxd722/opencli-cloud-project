/* Shared by the planner, local benchmark and browser. No host code evaluation. */
(()=>{
'use strict';
const contracts=new Map(AtomicProtocol.manifest().map(c=>[c.id,c]));
const families={
  'npm.search':['npm.package','npm.downloads'],
  '12306.trains':['12306.price','12306.train'],
  'arxiv.search':['arxiv.paper'],
  'crates.search':['crates.crate'],
  'douban.search':['douban.subject'],
  'eastmoney.quote':['eastmoney.kline'],
  'yahoo-finance.quote':[]
};
const tools=[...new Set(Object.entries(families).flatMap(([id,children])=>[id,...children]))];
const fail=m=>{throw Error(m)};
const safe=s=>/^[a-zA-Z_]\w{0,39}$/.test(s)&&!Object.hasOwn(Object.prototype,s)&&!['prototype','then'].includes(s);
const numeric=x=>typeof x==='number'?Number.isFinite(x)?x:null:typeof x==='string'&&/^-?\d+(?:\.\d+)?$/.test(x.trim())?Number(x):null;
function fields(id){
  return new Map(contracts.get(id).fields.map(f=>[f.name,f.type==='number'?'number':'string']));
}
function argsOf(raw){
  const parts=[];let depth=0,start=0,quoted=false;
  for(let i=0;i<raw.length;i++){
    const c=raw[i];
    if(quoted&&c==='\\'){i++;continue}
    if(c==='"')quoted=!quoted;
    if(quoted)continue;
    if(c==='(')depth++;
    if(c===')'&&--depth<0)fail('多余右括号');
    if(!depth&&c===','){parts.push(raw.slice(start,i).trim());start=i+1}
  }
  if(quoted||depth)fail('引号或括号未闭合');
  return raw.trim()?[...parts,raw.slice(start).trim()]:[];
}
const precedence={'or':1,'and':2,'==':3,'!=':3,'>':4,'<':4,'>=':4,'<=':4,'+':5,'-':5,'*':6,'/':6,'%':6};
function expression(raw,schema,declarations){
  const scan=/"(?:\\.|[^"\\])*"|\.[a-zA-Z_]\w*|\d+(?:\.\d+)?|[a-zA-Z_]\w*|==|!=|>=|<=|[()+\-*/%<>]/gy;
  let i=0;const tokens=[];
  while(i<raw.length){
    if(/\s/.test(raw[i])){i++;continue}
    scan.lastIndex=i;const match=scan.exec(raw);
    if(!match||tokens.length>=96)fail('不支持的表达式');tokens.push(match[0]);i=scan.lastIndex;
  }
  let at=0;
  function parse(min){
    const t=tokens[at++];let node;
    if(t==='('){node=parse(1);if(tokens[at++]!==')')fail('缺少右括号')}
    else if(t==='-'){const arg=parse(7);if(arg.type!=='number')fail('负号需要数值');node={op:'neg',arg,type:'number'}}
    else if(t?.startsWith('.')){const field=t.slice(1);if(!schema.has(field))fail('此表没有字段 '+field+'；可用 '+[...schema.keys()].join(', '));node={field,type:schema.get(field)}}
    else if(t?.startsWith('"'))node={literal:JSON.parse(t),type:'string'};
    else if(t&&/^\d/.test(t))node={literal:Number(t),type:'number'};
    else if(declarations.get(t)?.kind==='scalar')node={ref:t,type:declarations.get(t).type};
    else fail('未知行字段或标量 '+String(t));
    while(Object.hasOwn(precedence,tokens[at])&&precedence[tokens[at]]>=min){
      const op=tokens[at++],right=parse(precedence[op]+1),logic=['and','or'].includes(op),compare=['==','!=','<','>','<=','>='].includes(op);
      if(node.type!==right.type||logic&&node.type!=='boolean'||!logic&&!compare&&node.type!=='number')fail('运算类型不匹配 '+op);
      node={op,left:node,right,type:logic||compare?'boolean':'number'};
    }
    return node;
  }
  const ast=parse(1);if(at!==tokens.length)fail('表达式含多余内容');return ast;
}
function value(ast,row,env){
  if(Object.hasOwn(ast,'literal'))return ast.literal;
  if(ast.ref)return env.get(ast.ref);
  if(ast.field){const v=row[ast.field];return ast.type==='number'?numeric(v):v==null?null:String(v)}
  if(ast.op==='neg'){const v=value(ast.arg,row,env);return v===null?null:-v}
  const a=value(ast.left,row,env),b=value(ast.right,row,env);
  if(a==null||b==null)return null;
  switch(ast.op){
    case '==':return a===b;case '!=':return a!==b;case '>=':return a>=b;case '<=':return a<=b;case '>':return a>b;case '<':return a<b;
    case 'and':return a&&b;case 'or':return a||b;
    case '+':return numeric(a+b);case '-':return numeric(a-b);case '*':return numeric(a*b);case '/':return numeric(a/b);case '%':return numeric(a%b);
  }
}
function compile(source,allowed=tools){
  if(typeof source!=='string'||source.length>6000)fail('Flow 无效或过长');
  const declarations=new Map(),steps=[];let reads=0,locals=0;
  for(const line of source.trim().split(/\r?\n/).filter(l=>l.trim())){
    try{
      const m=/^\s*(\w+)\s*=\s*([\w.-]+)\((.*)\)\s*$/.exec(line);
      if(!m||!safe(m[1])||declarations.has(m[1]))fail('需要唯一别名和单行调用');
      const [,alias,op,raw]=m,args=argsOf(raw),parent=declarations.get(args[0]);
      const step={alias,op,kind:'table',schema:new Map(),parent:args[0]};
      function arity(n){if(args.length!==n)fail(op+' 需要 '+n+' 项参数')}
      function read(id,upstream,literals){
        if(!allowed.includes(id)||!tools.includes(id))fail('未披露的读取 '+id);
        const contract=contracts.get(id);
        let edges=[];
        if(upstream){
          if(!families[upstream.entity]?.includes(id))fail('当前表不能绑定 '+id);
          edges=AtomicFlow.entityBindings(contracts.get(upstream.entity),contract);
          if(!edges.length)fail('没有实体绑定');
        }
        const slots=contract.args.filter(a=>!edges.some(e=>e.param===a.name));
        if(literals.length!==slots.length)fail(id+' 还需 '+slots.map(s=>s.name).join(', '));
        const params={};
        slots.forEach((s,i)=>{
          const v=JSON.parse(literals[i]);
          if(typeof v!=='string'||!v.trim()||v.length>160||/^\s*-|[\u0000-\u001f]/.test(v))fail('读取参数需要非空字符串');
          if(s.name==='period'&&!['last-week','last-month'].includes(v))fail('下载时间窗无效');
          if(s.type==='date'&&(!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))fail('日期无效');
          params[s.name]=v;
        });
        Object.assign(step,{id,params,edges,entity:id,schema:fields(id)});
      }
      if(tools.includes(op)){reads++;read(op,parent,parent?args.slice(1):args);step.parent=parent?.alias}
      else if(op==='enrich'){
        reads++;if(!parent||parent.kind!=='table'||!(/^[1-6]$/).test(args[2]))fail('enrich 需要表、目标工具、1–6 的上限');
        read(args[1],parent,args.slice(3));step.limit=Number(args[2]);step.schema=new Map([...parent.schema,...step.schema]);
      }else if(op==='input.number'){
        locals++;arity(2);Object.assign(step,{kind:'scalar',type:'number',label:JSON.parse(args[0]),initial:JSON.parse(args[1])});
        if(typeof step.label!=='string'||typeof step.initial!=='number'||!Number.isFinite(step.initial))fail('输入标签或数值无效');
      }else{
        locals++;if(parent?.kind!=='table')fail('第一个参数需要已声明的表');
        step.entity=parent.entity;step.schema=new Map(parent.schema);
        if(op==='reduce'){
          step.method=args[1];if(!['count','sum','mean','min','max'].includes(step.method))fail('未知归约器');
          arity(step.method==='count'?2:3);step.kind='scalar';step.type='number';
          if(args[2])step.expr=expression(args[2],step.schema,declarations);
          if(step.expr&&step.expr.type!=='number')fail('归约需要数值列');
        }else if(op==='map'){
          arity(2);const col=/^(\w+)\s*=\s*(.+)$/.exec(args[1]);
          if(!col||!safe(col[1])||step.schema.has(col[1]))fail('map 需要新的列名');
          step.expr=expression(col[2],step.schema,declarations);step.column=col[1];step.schema.set(col[1],step.expr.type);
        }else if(['filter','sort','argmin','argmax'].includes(op)){
          arity(op==='sort'?3:2);step.expr=expression(args[1],step.schema,declarations);step.order=args[2];
          if(op==='filter'&&step.expr.type!=='boolean')fail('筛选需要布尔表达式');
          if(op==='sort'&&!['asc','desc'].includes(step.order))fail('排序方向为 asc 或 desc');
          if(op.startsWith('arg')&&step.expr.type!=='number')fail('极值需要数值');
        }else fail('未知操作 '+op);
      }
      if(reads>4||locals>8)fail('最多四个读取、八个本地步骤');
      declarations.set(alias,step);steps.push(step);
    }catch(e){fail('第 '+(steps.length+1)+' 行：'+e.message)}
  }
  if(!reads)fail('需要至少一个读取');return steps;
}
const keyOf=(row,i)=>JSON.stringify(row.train_no?[row.train_no,row.from,row.to,row.date]:[row.id??row.symbol??row.day??row.seat??row.name??row.title??i]);
async function evaluate(steps,{read,inputs={},selection={},signal,previous=new Map()}){
  const env=new Map(),coverage=[],unknown=new Set();
  for(const s of steps){
    signal?.throwIfAborted();
    const rows=env.get(s.parent)||[],prior=previous.get(s);
    const depends=[];
    if(s.parent&&env.has(s.parent)){
      if(s.id&&s.op!=='enrich')depends.push(rows.find(r=>r.key===selection[s.parent])||rows[0]);
      else depends.push(env.get(s.parent));
      depends.push(unknown.has(s.parent));
    }
    if(s.op==='input.number')depends.push(inputs[s.alias]);
    function capture(ast){if(!ast)return;if(ast.ref)depends.push(env.get(ast.ref));capture(ast.left);capture(ast.right);capture(ast.arg)}
    capture(s.expr);
    if(prior&&prior.depends.length===depends.length&&prior.depends.every((v,i)=>Object.is(v,depends[i]))){
      env.set(s.alias,prior.out);if(prior.coverage)coverage.push(prior.coverage);if(prior.unknown)unknown.add(s.alias);continue;
    }
    if(unknown.has(s.parent))unknown.add(s.alias);
    if(s.id){
      const selected=rows.find?.(r=>r.key===selection[s.parent])||rows[0];
      const parents=s.op==='enrich'?rows.slice(0,s.limit):s.parent?(selected?[selected]:[]):[{key:'',data:{}}];
      let done=0,next=0;const batches=[],errors=[];
      async function worker(){
        while(next<parents.length){
          signal?.throwIfAborted();const i=next++,p=parents[i],args={...s.params};
          try{
            for(const edge of s.edges){
              const v=p.data[edge.field];if(v==null||v==='')fail('来源缺少 '+edge.field);args[edge.param]=String(v);
            }
            const result=await read(s.id,args,signal);signal?.throwIfAborted();
            batches[i]=result.map((data,j)=>({key:p.key+'/'+keyOf(data,j),data:s.op==='enrich'?{...p.data,...data}:data}));done++;
          }catch(e){signal?.throwIfAborted();errors.push(e.message);batches[i]=[]}
        }
      }
      await Promise.all([worker(),worker()]);env.set(s.alias,batches.flat());
      if(!done&&errors.length)unknown.add(s.alias);
      coverage.push({alias:s.alias,id:s.id,done,total:parents.length,available:s.parent?rows.length:null,rows:batches.flat().length,errors});
    }else if(s.op==='input.number'){const n=numeric(Object.hasOwn(inputs,s.alias)?inputs[s.alias]:s.initial);env.set(s.alias,n)}
    else{
      const pairs=rows.map(r=>({r,v:s.expr?value(s.expr,r.data,env):null}));
      const numbers=pairs.filter(x=>x.v!=null),values=numbers.map(x=>x.v);
      if(s.expr?.type==='number'&&['reduce','sort','argmin','argmax'].includes(s.op)&&new Set(numbers.map(x=>x.r.data.currency).filter(Boolean)).size>1)fail('不同币种不能直接比较或汇总');
      const extreme=values.length?(s.op==='argmax'||s.method==='max'?Math.max(...values):Math.min(...values)):null;
      let out;
      switch(s.op){
        case 'map':out=pairs.map(({r,v})=>({...r,data:{...r.data,[s.column]:v}}));break;
        case 'filter':out=pairs.filter(x=>x.v===true).map(x=>x.r);break;
        case 'sort':out=pairs.sort((a,b)=>a.v==null?Number(b.v!=null):b.v==null?-1:(a.v<b.v?-1:a.v>b.v?1:0)*(s.order==='desc'?-1:1)).map(x=>x.r);break;
        case 'argmin':case 'argmax':out=numbers.filter(x=>x.v===extreme).map(x=>x.r);break;
        case 'reduce':out=s.method==='count'?rows.length:!values.length?null:['min','max'].includes(s.method)?extreme:values.reduce((a,b)=>a+b,0)/(s.method==='mean'?values.length:1);break;
      }
      env.set(s.alias,s.kind==='scalar'&&unknown.has(s.alias)&&!rows.length?null:out);
    }
    previous.set(s,{depends,out:env.get(s.alias),coverage:s.id?coverage.at(-1):null,unknown:unknown.has(s.alias)});
  }
  return {env,coverage};
}
globalThis.Mindstorms={tools,families,compile,evaluate,fields};
})();
