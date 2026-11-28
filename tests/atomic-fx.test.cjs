const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
require('../dist/atomic-protocol.js');

test('FX converter uses the base amount, the quoted direction and the live source rate',()=>{
 const scope=vm.createContext({S:{},cliToolId:globalThis.AtomicProtocol.toolId,fusionIntent:new WeakMap(),esc:String,
  document:{addEventListener(){}},$:()=>({addEventListener(){}})});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/atomic-live.js'),'utf8'),scope);
 vm.runInContext('liveMode=true',scope);
 const node={id:'yahoo-finance.quote'},row={symbol:'CNYCAD=X',currency:'CAD',price:0.21};
 for(const [text,amount,result] of [['人民币换多少加元','1','0.21'],['1,000人民币兑加元','1000','210'],['人民币2万元兑CAD','20000','4,200']]){
  scope.fusionIntent.set(scope.S,text);
  const html=scope.fxCalculator(node,row);
  assert.ok(html.includes('value="'+amount+'"'));
  assert.ok(html.includes('≈ '+result+' CAD'));
 }
 assert.equal(scope.fxCalculator(node,{...row,currency:'CNY'}),'');
 assert.equal(scope.fxCalculator(node,{...row,symbol:'NVDA'}),'');
 assert.ok(!scope.fxCalculator(node,{...row,price:0}).includes('data-fx-amount'));
 assert.equal(scope.fxResult('',.21,'CAD'),'—');
 assert.equal(scope.fxResult('-1',.21,'CAD'),'—');
});
