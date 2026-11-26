import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const dist=join(root,'dist');
let html=await readFile(join(dist,'index.html'),'utf8');
for(const file of ['atomic-base.css','atomic-material.css']){
  const css=await readFile(join(dist,file),'utf8');
  html=html.replace('<link rel="stylesheet" href="'+file+'">',()=>'<style>\n'+css+'\n</style>');
}
for(const file of ['atomic-layout.js','atomic-protocol.js','atomic-app.js','atomic-live.js','atomic-host.js']){
  const js=(await readFile(join(dist,file),'utf8')).replace(/<\/script/gi,'<\\/script');
  html=html.replace('<script src="'+file+'"></script>',()=>'<script>\n'+js+'\n</script>');
}
const output=join(dist,'OpenCLI-Atomic-Composer.html');
await writeFile(output,html);
console.log(JSON.stringify({file:output,bytes:Buffer.byteLength(html),selfContained:true}));
