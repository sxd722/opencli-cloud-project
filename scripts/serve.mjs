import {handlePlanner} from './planner.mjs';
import http from 'node:http';
import {handleOpencli} from './opencli.mjs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve, dirname, join, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
try { process.loadEnvFile(join(projectRoot,'.env')); }
catch (e) { if(e.code!=='ENOENT')throw e; }
const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8',
  '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg',
  '.webm':'video/webm', '.ico':'image/x-icon'
};

export async function createPreviewServer(directory = join(projectRoot,'dist')) {
  const root = await realpath(directory);
  const inside = path => path === root || path.startsWith(root + sep);
  return http.createServer(async (req,res) => {
    if(req.url==='/api/planner/plan'||req.url==='/api/planner/intent')return handlePlanner(req,res);
    if (req.url.startsWith('/api/opencli/')) return handleOpencli(req,res);
    const send = (code,message) => {
      res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});
      res.end(req.method==='HEAD' ? undefined : message);
    };
    if (!['GET','HEAD'].includes(req.method)) {
      res.setHeader('Allow','GET, HEAD'); return send(405,'Method not allowed\n');
    }
    let pathname;
    try { pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname); }
    catch { return send(400,'Bad request\n'); }
    if (pathname.includes('\0')) return send(400,'Bad request\n');
    if (pathname==='/healthz') return send(200,'ok\n');
    if (pathname.split('/').some(part=>part.startsWith('.')&&part!=='')) return send(403,'Forbidden\n');
    let file=resolve(root,'.'+pathname);
    if (!inside(file)) return send(403,'Forbidden\n');
    try {
      file=await realpath(file);
      if (!inside(file)) return send(403,'Forbidden\n');
      let info=await stat(file);
      if(info.isDirectory()){file=await realpath(join(file,'index.html'));info=await stat(file);}
      if(!inside(file)||!info.isFile())return send(403,'Forbidden\n');
      const data=await readFile(file);
      res.writeHead(200,{
        'Content-Type':types[extname(file).toLowerCase()]||'application/octet-stream',
        'Content-Length':data.length,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'
      });
      res.end(req.method==='HEAD'?undefined:data);
    } catch(error) {
      if(['ENOENT','ENOTDIR'].includes(error.code))return send(404,'Not found\n');
      if(error.code==='EACCES')return send(403,'Forbidden\n');
      return send(500,'Internal server error\n');
    }
  });
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||8080),host=process.env.HOST||'127.0.0.1';
  if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT must be an integer from 1 to 65535');
  const server=await createPreviewServer();
  server.listen(port,host,()=>console.log('OpenCLI preview: http://'+host+':'+port));
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>process.exit(0)));
}

