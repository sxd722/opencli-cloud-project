const fold=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
function terms(place){
  const name=place.name.normalize('NFKC');
  const branch=name.match(/\(([^)]+)\)/)?.[1]?.replace(/(?:分店|店)$/,'')||'';
  const base=name.split('(')[0].trim();
  const latin=base.match(/^[A-Za-z][A-Za-z0-9·&'.-]{3,}/)?.[0];
  const brand=latin&&!/^(coffee|cafe|hotel|restaurant|bakery|bar)$/i.test(latin)?latin:base;
  const road=branch.match(/[\p{Script=Han}]{2,}(?:路|街|巷|广场|中心)/u)?.[0];
  return {brand,branch:road||branch};
}
export function noteQuery(place){
  const {brand,branch}=terms(place);
  return [place.city,brand,branch].filter(Boolean).join(' ');
}
export function noteMatch(place,text){
  const {brand,branch}=terms(place),hay=fold(text);
  const named=hay.includes(fold(brand))||hay.includes(fold(place.name));
  if(!named)return 0;
  if(branch&&!hay.includes(fold(branch)))return 1;
  return 2;
}
export async function rankPlaceNotes(place,rows,readNote){
  const scored=rows.map((row,index)=>({row,index,score:noteMatch(place,row.title)}));
  // Descriptions often carry the POI label when the headline doesn't. Keep the
  // lookup bounded and reuse the same native detail cache as an opened note.
  for(const item of scored.slice(0,3)){
    if(scored.some(x=>x.score===2))break;
    if(!item.row.id)continue;
    const note=await readNote(item.row.id).catch(()=>null);
    if(note)item.score=Math.max(item.score,noteMatch(place,[note.title,note.content].join(' ')));
  }
  return scored.sort((a,b)=>b.score-a.score||a.index-b.index).map(({row,score})=>({...row,
    matchLevel:score===2?'name':score===1?'brand':'candidate',
    matchLabel:place.name+' · '+(score===2?'笔记提及店名'+(terms(place).branch?'与分店线索':''):score===1?'品牌相符，具体分店待核实':'搜索候选，门店待核实')}));
}

// Use locality to discover candidates. Only a venue name and an independently
// corroborated branch/address in the note can identify a named branch.
function locationHints(place){
  const {branch}=terms(place);
  const area=String(place.district||'').replace(/商圈$/,'');
  const street=String(place.address||'').normalize('NFKC').split(/街道|[市区镇乡村]/).at(-1)
    .match(/[\p{Script=Han}A-Za-z0-9]+?(?:大道|大街|公路|路|街|巷|弄)(?:\d+号)?/u)?.[0]||'';
  const areaBase=area.replace(/(?:镇|街道)$/,'');
  const branchHint=areaBase&&branch.startsWith(areaBase)?branch.slice(areaBase.length):branch;
  const streetName=street.replace(/\d+号$/,'');
  return {area,street,streetName,branchHint};
}
const offTopic=/招聘|招人|岗位招募|诚聘|校招|社招|求职|招租|招商加盟|简历投递|hiring|job vacancy/i;
const visit=/探店|打卡|路过|到店|到访|店[内里外面]|门[店口头]|现场|实拍|环境|装修|座位|坐坐|拍[照摄]|咖啡馆|点了|喝[了杯]|吃了|风景|取景|逛|visited|interior|storefront/i;
function photoEvidence(place,row,note){
  if(!note?.content||offTopic.test(row.title+' '+note.title)||offTopic.test(note.content.slice(0,100)))return;
  const body=[row.title,note.title,note.content].join(' '),hay=fold(body);
  if(!visit.test(body)||!hay.includes(fold(terms(place).brand)))return;
  const {area,street,streetName,branchHint}=locationHints(place);
  const clues=[street,streetName,branchHint,area].filter(s=>s&&s.length>=2);
  if(street!==streetName&&hay.includes(fold(streetName))&&!hay.includes(fold(street))&&
    hay.split(fold(streetName)).slice(1).some(t=>/^\d+号/.test(t)))return;
  const clue=clues.find(s=>hay.includes(fold(s)));
  if(terms(place).branch&&(!clue||clue===area&&clue!==branchHint&&clue!==streetName))return;
  // A brand may have several outlets in the same city even if its listing has
  // no branch suffix. City-level agreement alone cannot verify that outlet.
  return clue;
}
export async function verifyPlacePhotos(place,firstRows,{readNote,readPlace,search}){
  const notes=new Map(),queries=[noteQuery(place)];
  let checked=0,failed=0;
  async function verify(rows,limit){
    const hints=locationHints(place);
    const score=row=>noteMatch(place,row.title)*2+[hints.area,hints.streetName,hints.branchHint].filter(x=>x&&fold(row.title).includes(fold(x))).length;
    const candidates=rows.filter(r=>r.id&&!offTopic.test(r.title)).sort((a,b)=>score(b)-score(a));
    const verified=[];
    for(const row of candidates.slice(0,limit)){
      if(!notes.has(row.id)){
        checked++;
        try{notes.set(row.id,await readNote(row.id))}catch{failed++;notes.set(row.id,null)}
      }
      const note=notes.get(row.id);
      const clue=photoEvidence(place,row,note);
      if(clue)verified.push({...row,matchLevel:'name',matchLabel:place.name+' · 探店笔记提及店名及'+clue,matchEvidence:clue});
    }
    return verified;
  }
  let rows=await verify(firstRows,firstRows.some(r=>noteMatch(place,r.title)===2)?2:1);
  if(!rows.length){
    if(!place.address&&place.shopId){
      const detail=await readPlace(place.shopId).catch(()=>null);
      if(detail?.address)place={...place,address:detail.address};
    }
    const {area,street,branchHint}=locationHints(place);
    const location=[area,street||branchHint].filter(Boolean).join(' ');
    if(location){
      const query=[location,terms(place).brand,'探店'].join(' ');
      queries.push(query);
      // A newly obtained street address can corroborate previously read notes.
      const retryRows=await search(query);
      rows=await verify(retryRows,3);
      if(!rows.length&&street)rows=await verify(firstRows.filter(r=>notes.has(r.id)),notes.size);
    }
  }
  return {rows,verification:{queries,checked,failed,address:place.address||'',district:place.district||''},
    scopeLabel:rows.length?undefined:place.name+' · '+(checked&&failed===checked?'笔记正文暂不可读，未能核实分店实拍':'未找到可核实的分店实拍')};
}
