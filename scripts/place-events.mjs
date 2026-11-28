// Location evidence is carried by the selected row. Never geocode a note title as a venue.
function coords(r){
  const lat=r.lat??r.latitude,lon=r.lon??r.longitude;
  if(lat==null||lon==null||lat===''||lon==='')return;
  if(Number.isFinite(+lat)&&Math.abs(+lat)<=90&&Number.isFinite(+lon)&&Math.abs(+lon)<=180)return {lat:+lat,lon:+lon};
}
export function placeField(row,city){
  const name=String(row.name||'').split(/[,，]/)[0].trim();
  city=String(row.cityName||city||'').trim();
  if(!city||!name)return;
  return JSON.stringify({name,city,district:row.district||'',address:row.address||'',...(row.shop_id?{shopId:row.shop_id}:{}),...coords(row)});
}
export function parsePlace(value){
  let p;try{p=JSON.parse(value)}catch{throw Error('活动需要所选地点的位置信息')}
  if(!p||typeof p.name!=='string'||!p.name||typeof p.city!=='string'||!p.city||p.city.length>60||/^\s*-|[\x00-\x1f]/.test(p.city))throw Error('城市或地点无效');
  return p;
}
export function dateRange(date,end){
  for(const s of [date,end]){const d=new Date(s+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==s)throw Error('活动日期无效')}
  if(end<date)throw Error('活动结束日期早于开始日期');
}
function km(a,b){
  const rad=Math.PI/180,half=x=>Math.sin(x*rad/2)**2;
  return 12742*Math.asin(Math.min(1,Math.sqrt(half(b.lat-a.lat)+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*half(b.lon-a.lon))));
}
export function localEvents(rows,p,date,end){
  const city=p.city.replace(/市$/,''),point=coords(p);
  const candidates=rows.filter(r=>!(/online|线上|在线|直播/i.test([r.eventType,r.location].join(' ')))&&
    (r.city===p.city||String(r.location||r.city||'').startsWith(city)));
  const nearby=point?candidates.map(r=>[r,coords(r)]).filter(([,c])=>c).map(([r,c])=>({...r,distanceKm:Math.round(km(point,c)*100)/100})).filter(r=>r.distanceKm<=3).sort((a,b)=>a.distanceKm-b.distanceKm):[];
  // Some sources return a business district, others an administrative area. Only match
  // an explicit area in the address or an identical district, never an arbitrary prefix.
  const areaRows=candidates.filter(r=>{
    const area=String(r.district||String(r.location||'').replace(city,'').replace(/^市/,'')).trim().replace(/区$/,'');
    return area.length>=2&&(String(p.district||'').replace(/区$/,'')===area||String(p.address||'').includes(area+'区'));
  });
  const scope=nearby.length?'nearby':areaRows.length?'district':'city';
  const reason=scope==='nearby'?'3 公里内':scope==='district'?'同区 · 距离未核实':'同城 · 未核实同区或距离';
  const label=p.name+' · '+reason+' · '+date+' 至 '+end;
  return {scope,label,rows:(nearby.length?nearby:areaRows.length?areaRows:candidates).slice(0,12).map(r=>({...r,scope,scopeLabel:label,description:[r.time,r.location,label].filter(Boolean).join(' · '),displayTitle:r.title}))};
}
