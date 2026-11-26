import {writeFile} from 'node:fs/promises';
import {discover} from './discovery.mjs';
process.loadEnvFile('.env');
const cases=[
  ['想查 macOS 上用 brew 装的命令行软件 jq 的版本和许可证',['homebrew.formula']],
  ['找一部叫 Sherlock 的电视剧，读剧情简介',['tvmaze.search','tvmaze.show']],
  ['找一份英文单词 light 的释义和例句',['dictionary.search','dictionary.examples']],
  ['查 Java 库 gson 的 Maven 坐标和最新版本',['maven.search','maven.artifact']],
  ['看看最近有什么热门播客，每档节目都有哪些单集',['apple-podcasts.top','apple-podcasts.episodes']],
  ['在 Linux 应用商店找音乐播放器，看看都用什么许可证',['flathub.search','flathub.app']],
  ['我想看 V2EX 上最新的话题和对应的回复',['v2ex.latest','v2ex.replies']],
  ['帮我找 Rust 的 csv 库，看一下它的包详情',['crates.search','crates.crate']]
];
const results=[];
for(const [prompt,expected] of cases){
  const {ranked}=await discover(prompt);
  const ranks=expected.map(id=>ranked.findIndex(r=>r.id===id)+1);
  results.push({prompt,expected,ranks,allAt14:ranks.every(n=>n>0&&n<=14),candidates:ranked.slice(0,14).map(r=>r.id)});
}
await writeFile('docs/public-catalog-validation/recall.json',JSON.stringify(results,null,2)+'\n');
console.log(results.map(r=>r.ranks.join('/')).join(' · '));
