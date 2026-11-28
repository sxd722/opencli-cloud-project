export async function askLocal(system,input,functions,signal){
  const url=new URL(process.env.LOCAL_MODEL_BASE.replace(/\/$/,'')+'/chat/completions');
  if(!['http:','https:'].includes(url.protocol))throw Error('本地模型地址无效');
  const model=process.env.LOCAL_MODEL_ID||'Qwen3.8-27B-4bit';
  const choices=functions.map(t=>({name:t.function.name,description:t.function.description,slots:t.function.parameters.properties}));
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model,temperature:0,max_tokens:1000,messages:[
    {role:'system',content:system+' 只输出一个 JSON 对象 {"name":"构造器名","args":{...}}，program 的 args.source 为 Flow 字符串。'},
    {role:'user',content:JSON.stringify({...input,choices})}
  ]}),signal:AbortSignal.any([signal,AbortSignal.timeout(60000)])});
  if(!res.ok)throw Error('本地模型 HTTP '+res.status);
  const data=await res.json(),raw=data.choices?.[0]?.message?.content||'';
  const result=JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/g,''));
  if(!functions.some(t=>t.function.name===result.name)||!result.args||typeof result.args!=='object')throw Error('本地模型决策格式错误');
  return {...result,model:data.model||model,usage:data.usage};
}
