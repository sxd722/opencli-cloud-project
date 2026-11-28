import {ask,tool} from './gateway.mjs';

function emptySearch(error){
  const message=[error.stdout,error.stderr].join('\n').replace(/\x1b\[[0-9;]*m/g,'');
  return /code:\s*EMPTY_RESULT\b/.test(message)||
    (/code:\s*NOT_FOUND\b/.test(message)&&/no (?:news |matching )?(?:articles|results|records|items|matches|videos|notes) (?:were )?found/i.test(message));
}
async function rewrite(id,query){
  const response=await ask('这个只读站内检索刚刚返回零条。生成一个更简短的同义查询。保留专有名词、产品型号和对象。英文新闻与英文站点用简短英文关键词；中文社区用自然中文。删掉过窄的限定，不能更换对象。',
    {tool:id,emptyQuery:query},[tool('rewrite','重试一次站内搜索',{query:'新的关键词'})],AbortSignal.timeout(12000),120);
  return response.args.query;
}
export async function readSearch(id,args,field,read,rephrase=rewrite){
  const query=args[field];
  async function attempt(params){
    try{return await read(params)}catch(e){
      if(!emptySearch(e))throw e;
      return {source:id,rows:[],fetchedAt:new Date().toISOString()};
    }
  }
  const first=await attempt(args);
  if(first.rows.length)return first;
  const searchAttempts=[{query,count:0}];
  let next;
  try{next=(await rephrase(id,query))?.trim()}catch{return {...first,searchAttempts,rewriteWarning:'改写服务暂不可用'}}
  if(!next||next.length>160||/^[-]|[\u0000-\u001f]/.test(next)||next.toLowerCase()===query.trim().toLowerCase())return {...first,searchAttempts,rewriteWarning:'未生成不同的有效检索词'};
  try{
    const result=await attempt({...args,[field]:next});
    searchAttempts.push({query:next,count:result.rows.length});
    return {...result,searchAttempts};
  }catch(e){e.searchAttempts=[...searchAttempts,{query:next,error:true}];throw e}
}
