// Capabilities describe what the host can actually display from each read.
const outputs=new Map(Object.entries({
  'dianping.search':['place'],
  'ctrip.search':['place'],
  'xiaohongshu.download':['photos','video'],
  'bilibili.video':['cover','video'],
  'youtube.video':['cover','video'],
  'douban.photos':['photos'],
  'spotify.search':['audio'],
  'xiaoyuzhou.download':['audio'],
  'huodongxing.local-events':['dated-local-events']
}));
// Only explicit output requests are inferred on the local fast path.
export function explicitNeeds(text){
  const markers={photos:/原图|图集|实拍照片|实拍图|original (?:photos|images)|photo gallery/i,
    audio:/试听|播放音频|audio preview/i,cover:/视频封面|video thumbnail/i};
  return Object.entries(markers).filter(([,pattern])=>pattern.test(text)).map(([kind])=>({kind,site:'any'}));
}
export function outputCandidates(needs,available){
  const availableIds=new Set(available);
  return (needs||[]).map(({kind,site})=>({
    kind,site,ids:[...outputs].filter(([id,kinds])=>availableIds.has(id)&&kinds.includes(kind)&&(!site||site==='any'||id.split('.')[0]===site)).map(([id])=>id)
  })).filter(n=>n.ids.length);
}
export function missingOutputs(groups,selected){
  return groups.filter(n=>!n.ids.some(id=>selected.includes(id)));
}
