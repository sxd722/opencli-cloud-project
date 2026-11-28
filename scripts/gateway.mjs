import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export function tool(name,description,slots,enums={}){
  const properties=Object.fromEntries(Object.entries(slots).map(([key,description])=>[key,{type:'string',description,...(enums[key]?{enum:enums[key]}:{})}]));
  return {type:'function',function:{name,description,strict:true,parameters:{type:'object',properties,required:Object.keys(slots),additionalProperties:false}}};
}
const gateway='https://st8tp3ajl0df3n8b8l8qu.apigateway-cn-beijing.volceapi.com/v1';
async function gatewayKey(){
  if(process.env.PLANNER_PROVIDER!=='intelligentui'||!process.env.INTELLIGENTUI_ROOT||process.env.INTELLIGENTUI_MODEL_BASE!==gateway)throw Error('需要配置已授权的 intelligentUI 网关');
  const {loadApiKey}=await import(pathToFileURL(join(process.env.INTELLIGENTUI_ROOT,'server/env.mjs')));
  const key=(await loadApiKey()).value;
  if(!key)throw Error('网关凭据未配置');
  return key;
}
export async function ask(system,input,tools,signal,maxTokens=320){
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(45000)]);
  const request={method:'POST',redirect:'error',signal:deadline,
    headers:{Authorization:'Bearer '+await gatewayKey(),'Content-Type':'application/json'},
    body:JSON.stringify({model:'volcengine/deepseek-v4.1-flash',thinking:{type:'disabled'},temperature:0,max_tokens:maxTokens,
      messages:[{role:'system',content:system},{role:'user',content:JSON.stringify(input)}],tools,tool_choice:'required',parallel_tool_calls:false})};
  const send=()=>fetch(gateway+'/chat/completions',request);
  let response;
  try{response=await send()}catch(e){
    if(deadline.aborted||e.message!=='fetch failed')throw e;
    response=await send();
  }
  if(!response.ok)throw Error('DeepSeek 网关返回 HTTP '+response.status);
  const data=await response.json(),calls=data.choices?.[0]?.message?.tool_calls;
  if(calls?.length!==1)throw Error('模型未返回单一决策');
  const {name,arguments:raw}=calls[0].function;
  if(!tools.some(t=>t.function.name===name))throw Error('模型返回未披露的工具');
  return {name,args:JSON.parse(raw),model:data.model};
}
