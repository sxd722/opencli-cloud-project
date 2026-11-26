import {tool} from './gateway.mjs';

export const bestEffort='优先交付能推进用户主要目标的真实只读卡片。附加字段、精确排序、数量、摘要风格或显示形式缺失时，执行可用部分，把缺项告诉用户，无需先询问是否接受。关键词候选可供用户选择，但不能声称它是严格作者过滤或完整列表。保留目标实体和明确的硬条件（如“仅限”“缺了就不要”）；禁止替换成无关来源、虚构 ID、字段、排序或已执行的操作。缺少启动核心读取所需的信息才 clarify，核心目标无只读能力或要求写入则 unsupported。';
export const reviewInstruction=bestEffort+' 独立核对实体、来源、时间与联动语义。完整支持返回 approved；核心可用、次要条件缺失或有近似时返回 partial，理由只写卡片实际提供的内容和用户要求的具体缺项。比较已批准图的真实输入与动作：有输出字段不等于能筛选或排序。例如用户想看某个博主的视频，图仅将人名当关键词搜索，未按账号或作者过滤，则必须判 partial 并提示候选可能含其他作者。';
export const reviewTool=tool('review','判断核心可执行性及覆盖范围',{status:'复核决定',reason:'简短中文，指出实际提供的结果与具体缺项'},{status:['approved','partial','clarify','unsupported']});
export function reviewDecision({status,reason},plan){
  if(!['approved','partial','clarify','unsupported'].includes(status)||typeof reason!=='string'||!reason.trim())throw Error('复核结果无效');
  if(status==='partial'||status==='approved')return {status:'approved',coverage:status==='partial'?'partial':'full',reason,plan};
  return {status,reason};
}
