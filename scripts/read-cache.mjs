// Shared only within this local service. A disconnected tab may rejoin its original read.
export function readLifetime(id){
  if(/^(eastmoney|yahoo-finance)\.|^12306\.(trains|price)$/.test(id))return 10_000;
  if(/\.(video|paper|summary|subject|title|note|package|crate)$/.test(id))return 300_000;
  return 60_000;
}
export function createReadCache(now=Date.now){
  const ready=new Map(),pending=new Map();
  const budget=16*1024*1024;
  let bytes=0;
  function remove(key){
    const entry=ready.get(key);
    if(entry){bytes-=entry.size;ready.delete(key)}
  }
  return async function read(key,lifetime,refresh,execute){
    const hit=ready.get(key);
    if(hit&&!refresh&&hit.until>now()){
      ready.delete(key);ready.set(key,hit);
      return {...hit.value,cache:'hit'};
    }
    remove(key);
    if(pending.has(key))return {...await pending.get(key),cache:'joined'};
    const job=Promise.resolve().then(execute).then(value=>{
      const size=Buffer.byteLength(JSON.stringify(value));
      if(size<=budget&&value.rows.length){
        while(ready.size>=128||bytes+size>budget)remove(ready.keys().next().value);
        ready.set(key,{value,size,until:now()+lifetime});bytes+=size;
      }
      return value;
    }).finally(()=>pending.delete(key));
    pending.set(key,job);
    return {...await job,cache:'miss'};
  };
}
