import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const dist=join(root,'dist');
const scenarioDir = join(root, 'examples/everyday');
const plans = {};
for (const name of (await readdir(scenarioDir)).filter(name => name.endsWith('.json')).sort()) {
  plans[name.slice(0, -5)] = JSON.parse(await readFile(join(scenarioDir, name), 'utf8'));
}
await writeFile(join(dist, 'everyday-plans.js'), '// Generated from examples/everyday.\nconst everydayPlans = '+JSON.stringify(plans,null,2)+';\n');
let html=await readFile(join(dist,'index.html'),'utf8');
for(const file of ['atomic-base.css','atomic-mindstorms.css','atomic-material.css','atomic-fusion.css','atomic-personas.css']){
  const css=await readFile(join(dist,file),'utf8');
  html=html.replace('<link rel="stylesheet" href="'+file+'">',()=>'<style>\n'+css+'\n</style>');
}
for(const file of ['atomic-layout.js','atomic-protocol.js','atomic-flow.js','atomic-mindstorms.js','atomic-app.js','atomic-assets.js','atomic-live.js','everyday-plans.js','atomic-fusion.js','atomic-personas.js','atomic-persona-effects.js','atomic-mindstorms-host.js','atomic-host.js']){
  const js=(await readFile(join(dist,file),'utf8')).replace(/<\/script/gi,'<\\/script');
  html=html.replace('<script src="'+file+'"></script>',()=>'<script>\n'+js+'\n</script>');
}
const output=join(dist,'OpenCLI-Atomic-Composer.html');
await writeFile(output,html);
console.log(JSON.stringify({file:output,bytes:Buffer.byteLength(html),selfContained:true}));
