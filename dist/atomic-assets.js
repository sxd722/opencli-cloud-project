'use strict';

// Keep the actual decoded image or buffered player when innerHTML replaces a card.
// Simultaneous surfaces may display the same URL, so a connected element is never moved.
const mediaAssets=new Set();
function trimAssets(){
  let imageBytes=0,images=0,players=0;
  for(const asset of [...mediaAssets].reverse()){
    const image=asset.tagName==='IMG';
    if(image){images++;imageBytes+=asset.naturalWidth*asset.naturalHeight*4}else players++;
    if((image?(images>32||imageBytes>48*1024*1024):players>3)&&!asset.isConnected){
      mediaAssets.delete(asset);
      if(!image){asset.removeAttribute('src');asset.load()}
    }
  }
}
function installAsset(slot){
  const url=slot.getAttribute('data-pending-src');
  slot.removeAttribute('data-pending-src');
  const old=[...mediaAssets].find(el=>el.tagName===slot.tagName&&el.getAttribute('src')===url&&!el.isConnected);
  if(old){
    mediaAssets.delete(old);mediaAssets.add(old);
    old.className=slot.className;
    if(old.tagName==='IMG')old.alt=slot.alt;
    slot.replaceWith(old);
    return;
  }
  mediaAssets.add(slot);
  slot.addEventListener('error',()=>mediaAssets.delete(slot),{once:true});
  if(slot.tagName==='IMG')slot.addEventListener('load',trimAssets,{once:true});
  slot.src=url;
}
new MutationObserver(changes=>{
  let changed=false;
  for(const change of changes){
    for(const node of change.addedNodes){
      if(node.nodeType!==1||!node.isConnected)continue;
      if(node.hasAttribute('data-pending-src')){installAsset(node);changed=true}
      node.querySelectorAll('[data-pending-src]').forEach(slot=>{installAsset(slot);changed=true});
    }
  }
  for(const asset of mediaAssets)if(asset.tagName!=='IMG'&&!asset.isConnected&&!asset.paused)asset.pause();
  if(changed)trimAssets();
}).observe(document.body,{childList:true,subtree:true});
function assetURL(value){
  if(typeof value!=='string')return null;
  if(/^\/api\/opencli\/media\/[a-f0-9-]{36}$/.test(value))return URL.parse(value,location.origin);
  return URL.parse(value);
}
function playableAsset(row){
  for(const [tag,values] of [['video',[row.video_url,row.videoUrl]],['audio',[row.audio_url,row.audioUrl]]]){
    for(const value of values){
      if(typeof value!=='string')continue;
      const u=assetURL(value);
      if(u&&['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)
        return '<'+tag+' controls playsinline preload="metadata" class="fu-player" data-pending-src="'+esc(u.href)+'"></'+tag+'>';
    }
  }
  let embed;
  if(/^[A-Za-z0-9_-]{11}$/.test(row.youtubeId||''))embed='https://www.youtube-nocookie.com/embed/'+row.youtubeId;
  else if(/^BV[A-Za-z0-9]{10}$/.test(row.bvid||''))embed='https://player.bilibili.com/player.html?autoplay=0&bvid='+row.bvid;
  else if(/^[A-Za-z0-9]{22}$/.test(row.spotifyId||''))embed='https://open.spotify.com/embed/track/'+row.spotifyId;
  if(!embed)return '';
  const cover=artworkURL(row);
  return '<button type="button" class="live-embed" data-media-embed="'+esc(embed)+'">'+(cover?'<img data-pending-src="'+esc(cover)+'" referrerpolicy="no-referrer" alt="">':'')+'<span>▶ '+(row.spotifyId?'试听歌曲':'播放视频')+'</span></button>';
}
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-media-embed]');
  if(!button)return;
  const url=URL.parse(button.dataset.mediaEmbed);
  if(!url||url.protocol!=='https:'||!['player.bilibili.com','www.youtube-nocookie.com','open.spotify.com'].includes(url.hostname))return;
  event.stopPropagation();
  const frame=document.createElement('iframe');
  frame.className='live-embed';frame.title=button.textContent.trim();frame.allowFullscreen=true;
  frame.allow='encrypted-media; fullscreen; picture-in-picture';frame.src=url.href;
  button.replaceWith(frame);
},true);
