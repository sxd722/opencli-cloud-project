import '../dist/atomic-protocol.js';
import '../dist/atomic-flow.js';
import '../dist/atomic-mindstorms.js';
const quote=JSON.stringify;
export const instructions='生成只读 Flow v2。每行 alias = op(args)，只允许已披露的 CLI。普通 tool(a) 跟随所选一行；要比较多条的详情必须 enrich(a, site.command, 6)，可在上限后补工具的其余字符串参数。enrich 输出继承父行字段。filter(t, .field == "text")、map(t, newcol = .price * scalar)、sort(t, .price, asc)、reduce(t, count)、reduce(t, mean, .downloads)、argmin(t, .price)、argmax(t, .price)。input.number("预算", 600) 是可捕获标量。只用披露的列和之前声明的别名。逐行字段以点开头。最便宜的记录用 argmin，最低价格用 reduce/min。末行是最终结果。不承诺全站覆盖。读取函数返回多行表。可独立使用 npm.downloads("包名", "last-week") 获取每一天的原始下载量，或用 s = npm.search("检索词") 后用 p = enrich(s, npm.package, 3) 逐个读取前三个包的全部元数据。enrich 的第三项是严格的行数上限，结果自带父行字段。程序例：d = npm.downloads("example", "last-month")，下一行 r = argmax(d, .downloads)。最多四个读取和八个本地操作。必需参数缺失要追问。';
export const templates={
  exchange:{ids:['yahoo-finance.quote'],label:'两种货币按报价和可调整金额换算',slots:{base:'起始币种 ISO 三字母',target:'目标币种 ISO 三字母',amount:'初始金额，未给时为1'},flow:a=>{
    if(!/^[A-Z]{3}$/.test(a.base)||!/^[A-Z]{3}$/.test(a.target)||!String(a.amount??'').trim()||!Number.isFinite(Number(a.amount)))throw Error('需要币种和有效金额');
    return 'q = yahoo-finance.quote('+quote(a.base+a.target+'=X')+')\nn = input.number('+quote(a.base+' 金额')+', '+Number(a.amount)+')\nr = map(q, converted = .price * n)';
  }},
  licensed:{ids:['npm.search','npm.package'],label:'搜索 npm 包，逐个查授权后按许可证精确过滤',slots:{query:'npm 检索词',license:'明确的许可证'},flow:a=>'s = npm.search('+quote(a.query)+')\np = enrich(s, npm.package, 6)\nr = filter(p, .license == '+quote(a.license)+')'},
  cheapest:{ids:['12306.trains','12306.price'],label:'同席别按可调整预算找最低价车次',slots:{from:'起点',to:'终点',date:'实际日期 YYYY-MM-DD',seat:'指定席别',budget:'用户给出的数值上限'},flow:a=>{
    if(!a.budget?.trim()||!Number.isFinite(Number(a.budget)))throw Error('缺少预算');
    return 't = 12306.trains('+[a.from,a.to,a.date].map(v=>quote(v)).join(', ')+')\nb = input.number("单人预算（元）", '+Number(a.budget)+')\np = enrich(t, 12306.price, 6)\nf = filter(p, .seat == '+quote(a.seat)+' and .price <= b)\nr = argmin(f, .price)';
  }},
  daily:{ids:['npm.downloads'],label:'计算指定包在一个时间窗内已读日下载量的均值',slots:{name:'npm 包名',period:'last-week 或 last-month'},flow:a=>'d = npm.downloads('+quote(a.name)+', '+quote(a.period)+')\nr = reduce(d, mean, .downloads)'}
};
