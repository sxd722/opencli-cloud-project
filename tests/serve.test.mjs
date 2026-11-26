import test from 'node:test';
import assert from 'node:assert/strict';
import {createPreviewServer} from '../scripts/serve.mjs';

test('portable server serves current app, rejects writes and confines files to dist',async t=>{
  const server=await createPreviewServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  const page=await fetch(base+'/');
  assert.equal(page.status,200);assert.match(await page.text(),/OpenCLI · Glass Composer/);
  const js=await fetch(base+'/atomic-layout.js');
  assert.match(js.headers.get('content-type'),/javascript/);assert.match(await js.text(),/AtomicLayout/);
  const head=await fetch(base+'/atomic-host.js',{method:'HEAD'});
  assert.equal(head.status,200);assert.equal(await head.text(),'');
  const health=await fetch(base+'/healthz');assert.equal(await health.text(),'ok\n');
  const missing=await fetch(base+'/missing.js');assert.equal(missing.status,404);await missing.text();
  const outside=await fetch(base+'/%2e%2e%2fREADME.md');assert.equal(outside.status,403);await outside.text();
  const dot=await fetch(base+'/.env');assert.equal(dot.status,403);await dot.text();
  const write=await fetch(base+'/',{method:'POST',body:'x'});assert.equal(write.status,405);await write.text();
});

