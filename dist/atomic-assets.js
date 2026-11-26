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
function playableAsset(row){
  for(const [tag,values] of [['video',[row.video_url,row.videoUrl]],['audio',[row.audio_url,row.audioUrl]]]){
    for(const value of values){
      if(typeof value!=='string')continue;
      const u=URL.parse(value);
      if(u&&['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)
        return '<'+tag+' controls playsinline preload="metadata" class="fu-player" data-pending-src="'+esc(u.href)+'"></'+tag+'>';
    }
  }
  return '';
}
