// Recipes expand to existing native tool IDs and ordinary selected-record links.
export const siteComponents={
  xhs_read:{label:'小红书搜笔记，点选阅读正文',tools:['xiaohongshu.search','xiaohongshu.note'],slots:{keyword:'笔记关键词'},example:['在小红书翻徒步笔记读正文','徒步']},
  xhs_media:{label:'小红书搜笔记，点选下载原图或视频',tools:['xiaohongshu.search','xiaohongshu.download'],slots:{keyword:'笔记关键词'},example:['找陶艺作品并看原图','陶艺作品']},
  bili_watch:{label:'B 站搜视频，点选看详情、封面或使用官方播放器',tools:['bilibili.search','bilibili.video'],slots:{keyword:'视频关键词'},example:['在 B 站找露营视频看详情','露营']}
};
export function expandComponents(ids,available,definitions=siteComponents){
  return Array.isArray(ids)?[...new Set(ids.flatMap(id=>available.includes(id)?definitions[id].tools:[id]))]:[];
}
