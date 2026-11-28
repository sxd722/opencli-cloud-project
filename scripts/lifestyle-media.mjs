import {mkdtemp,readdir,stat,rm} from 'node:fs/promises';
import {createReadStream,rmSync} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {join,extname} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';

const formats={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.gif':'image/gif','.avif':'image/avif','.mp4':'video/mp4','.webm':'video/webm','.mov':'video/quicktime','.m4a':'audio/mp4','.aac':'audio/aac','.ogg':'audio/ogg','.mp3':'audio/mpeg'};
export const downloads=new Set(['bilibili.download','xiaohongshu.download','xiaoyuzhou.download']);
const files=new Map(),directories=new Set();
process.once('exit',()=>{for(const dir of directories){try{rmSync(dir,{recursive:true,force:true})}catch{}}});
export async function collectDownload(run){
  const dir=await mkdtemp(join(tmpdir(),'composer-media-'));
  directories.add(dir);
  const tokens=[];
  const cleanup=async()=>{for(const token of tokens)files.delete(token);await rm(dir,{recursive:true,force:true});directories.delete(dir)};
  try{
    const {stdout}=await run(dir);
    const records=JSON.parse(stdout);
    const rows=[];
    const entries=await readdir(dir,{recursive:true,withFileTypes:true});
    entries.sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
    for(const file of entries){
      const type=formats[extname(file.name).toLowerCase()];
      if(!file.isFile()||!type)continue;
      const path=join(file.parentPath,file.name),size=(await stat(path)).size;
      if(!size)continue;
      const token=randomUUID();tokens.push(token);files.set(token,{path,type,size});
      const key=type.startsWith('image/')?'thumbnail':type.startsWith('audio/')?'audio_url':'video_url';
      const label=type.startsWith('image/')?'图片':type.startsWith('audio/')?'音频':'视频';
      rows.push({title:records[0]?.title||label+' '+(rows.length+1),size,[key]:'/api/opencli/media/'+token});
    }
    if(!rows.length)throw Error('下载未返回可预览的媒体文件：'+String(records[0]?.status||'无文件').slice(0,80));
    setTimeout(()=>cleanup().catch(()=>{}),60*60*1000).unref();
    return rows;
  }catch(e){await cleanup();throw e}
}
export async function serveMedia(req,res){
  const file=files.get(req.url.slice('/api/opencli/media/'.length));
  if(!file){res.writeHead(404).end();return}
  let start=0,end=file.size-1;
  const range=req.headers.range;
  if(range){
    const match=/^bytes=(\d*)-(\d*)$/.exec(range);
    if(match&&(match[1]||match[2])){
      if(match[1]){start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]))}
      else start=Math.max(0,file.size-Number(match[2]));
    }else start=file.size;
    if(start>end||start>=file.size){res.writeHead(416,{'Content-Range':'bytes */'+file.size}).end();return}
  }
  const headers={'Content-Type':file.type,'X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=300','Accept-Ranges':'bytes','Content-Length':end-start+1};
  if(range)headers['Content-Range']=`bytes ${start}-${end}/${file.size}`;
  res.writeHead(range?206:200,headers);
  if(req.method==='HEAD')res.end();
  else await pipeline(createReadStream(file.path,{start,end}),res).catch(()=>res.destroy());
}
