import {discoverBySite} from './discovery.mjs';
import {explicitNeeds,outputCandidates,missingOutputs} from './tool-outputs.mjs';
import {journeys} from './site-journeys.mjs';
import {analyzeIntent} from './web-intent.mjs';

const preparedReads=new WeakMap();
const rounded=x=>Number(x.toFixed(3));
export function trialDecision(text,trial){
  const [top,second]=trial.journeyRanks[0], tools=trial.results[0].ranked;
  const tool=tools[0], toolScore=tool?.score??0, gap=toolScore-(tools[1]?.score??0);
  const score=top?.score??0,margin=score-(second?.score??0);
  const agreement=top?Math.max(0,...tools.filter(t=>journeys[top.id].tools.includes(t.id)).map(t=>t.score)):0;
  const groups=outputCandidates(explicitNeeds(text),tools.map(t=>t.id));
  const cujStrong=(score>=0.52||score>=0.43&&margin>=0.15)&&!missingOutputs(groups,journeys[top?.id]?.tools||[]).length&&margin>=0.045&&agreement>=0.32&&trial.namedSites.every(s=>s===top.site);
  const toolStrong=!missingOutputs(groups,[tool?.id]).length&&toolScore>=0.60&&gap>=0.09&&trial.namedSites.every(s=>tool.id.startsWith(s+'.'));
  // A single strong match cannot establish coverage of additional goals or exclusions.
  const mixed=trial.namedSites.length>1||/顺便|另外|除此之外|同时还|再找|不要|排除|支付|下单|预订|\bas well as\b|\bwithout\b|\bpay for\b/i.test(text);
  const direct=!mixed&&(cujStrong||toolStrong);
  return {route:direct?'direct':'reason',reason:mixed?'单一命中不足以解释附加条件':cujStrong?'流程语义和工具召回一致':toolStrong?'原子工具有明确领先':'语义分数、领先幅度或工具支持不足',
    preferredJourney:direct&&cujStrong?top.id:undefined,tool:tool?.id,toolScore:rounded(toolScore),toolMargin:rounded(gap),cuj:top?.id,cujScore:rounded(score),cujMargin:rounded(margin),toolAgreement:rounded(agreement),
    tools:tools.slice(0,5).map(({id,score})=>({id,score:rounded(score)})),cujs:trial.cujs};
}
export async function recallForAnalysis(text,analysis,retrieve=discoverBySite){
  const saved=preparedReads.get(analysis);
  if(saved)return saved;
  const needs=analysis.photoSubject==='selected-place'?[...(analysis.needs||[]),{kind:'place',site:'any'}]:analysis.needs;
  const result=await retrieve([text,...analysis.queries],needs,analysis.questions);
  preparedReads.set(analysis,result);return result;
}
export async function prepareRecall(text,signal,{retrieve=discoverBySite,infer=analyzeIntent}={}){
  const start=performance.now(),needs=explicitNeeds(text),trial=await retrieve([text],needs);
  signal.throwIfAborted();
  const preflight={...trialDecision(text,trial),trialMs:Math.round(performance.now()-start)};
  let analysis;
  if(preflight.route==='direct'){
    analysis={intent:text,objects:'',uses:'',questions:[],queries:[],needs,sources:[],query:'',searchMs:0};
    preparedReads.set(analysis,trial);
  }else{
    analysis=await infer(text,signal,preflight);
    await recallForAnalysis(text,analysis,retrieve);
  }
  analysis.preflight=preflight;analysis.analysisMs=Math.round(performance.now()-start);return analysis;
}
